use anchor_lang::prelude::*;
use anchor_lang::solana_program::system_instruction;

declare_id!("DzFmfVRbzhHwd8CBnDCxvunJ3AqDk7aM6Ni2XL7q4HCd");

#[program]
pub mod voting {
    use super::*;

    pub fn create_proposal(
        ctx: Context<CreateProposal>,
        title: String,
        description: String,
        voters_pay_fee: bool,
        icp_authority: Pubkey,
        initial_treasury_funding: u64,
    ) -> Result<()> {
        let proposal = &mut ctx.accounts.proposal;
        let authority = &ctx.accounts.authority;
        
        // Constants
        const ICP_CREATION_FEE: u64 = 10_000_000; // 0.01 SOL
        
        // Collect ICP fee from creator (always required)
        let fee_ix = system_instruction::transfer(
            &authority.key(),
            &ctx.accounts.icp_treasury.key(),
            ICP_CREATION_FEE,
        );
        
        anchor_lang::solana_program::program::invoke(
            &fee_ix,
            &[
                authority.to_account_info(),
                ctx.accounts.icp_treasury.to_account_info(),
                ctx.accounts.system_program.to_account_info(),
            ],
        )?;
        
        // Fund proposal treasury if amount > 0
        if initial_treasury_funding > 0 {
            let funding_ix = system_instruction::transfer(
                &authority.key(),
                &ctx.accounts.proposal_treasury.key(),
                initial_treasury_funding,
            );

            anchor_lang::solana_program::program::invoke(
                &funding_ix,
                &[
                    authority.to_account_info(),
                    ctx.accounts.proposal_treasury.to_account_info(),
                    ctx.accounts.system_program.to_account_info(),
                ],
            )?;
            
            msg!("Proposal treasury funded with {} lamports", initial_treasury_funding);
        }
        
        // Initialize proposal
        proposal.authority = authority.key();
        proposal.icp_authority = icp_authority;
        proposal.title = title;
        proposal.description = description;
        proposal.created_at = Clock::get()?.unix_timestamp;
        proposal.yes_votes = 0;
        proposal.no_votes = 0;
        proposal.voter_root = [0u8; 32];
        proposal.storage_uri = String::new();
        proposal.finalized = false;
        proposal.voters_pay_fee = voters_pay_fee;
        proposal.icp_fee_paid = true;
        proposal.icp_fee_amount = ICP_CREATION_FEE;
        proposal.proposal_treasury = ctx.accounts.proposal_treasury.key();
        
        msg!("Proposal created: {} by {} (Fee model: {}, Treasury: {} lamports)", 
             proposal.title, 
             proposal.authority,
             if voters_pay_fee { "Paid Votes" } else { "Free Votes" },
             initial_treasury_funding);
        Ok(())
    }

    pub fn pay_storage_fee(
        ctx: Context<PayStorageFee>,
        amount: u64,
    ) -> Result<()> {
        let proposal = &ctx.accounts.proposal;
        
        // Verify that the signer is the designated ICP authority for this proposal
        require!(
            proposal.icp_authority == ctx.accounts.icp_authority.key(),
            ErrorCode::Unauthorized
        );
        
        // Transfer from Proposal Treasury to Recipient (Bundlr/Arweave)
        let proposal_key = proposal.key();
        let seeds = &[
            b"proposal_treasury",
            proposal_key.as_ref(),
            &[ctx.bumps.proposal_treasury],
        ];
        let signer_seeds = &[&seeds[..]];

        let transfer_ix = system_instruction::transfer(
            &ctx.accounts.proposal_treasury.key(),
            &ctx.accounts.recipient.key(),
            amount,
        );

        anchor_lang::solana_program::program::invoke_signed(
            &transfer_ix,
            &[
                ctx.accounts.proposal_treasury.to_account_info(),
                ctx.accounts.recipient.to_account_info(),
                ctx.accounts.system_program.to_account_info(),
            ],
            signer_seeds,
        )?;
        
        msg!("Storage fee paid: {} lamports to {}", amount, ctx.accounts.recipient.key());
        Ok(())
    }

    pub fn finalize_proposal(
        ctx: Context<FinalizeProposal>,
        merkle_root: [u8; 32],
        storage_uri: String,
        yes_votes: u64,
        no_votes: u64,
    ) -> Result<()> {
        let proposal = &mut ctx.accounts.proposal;
        
        // Verify that the signer is the designated ICP authority
        require!(
            proposal.icp_authority == ctx.accounts.icp_authority.key(),
            ErrorCode::Unauthorized
        );
        
        // Update proposal state
        proposal.voter_root = merkle_root;
        proposal.storage_uri = storage_uri;
        proposal.yes_votes = yes_votes;
        proposal.no_votes = no_votes;
        proposal.finalized = true;
        
        msg!("Proposal finalized. Root: {:?}, URI: {}, Votes: {}/{}", 
             merkle_root, proposal.storage_uri, yes_votes, no_votes);
        Ok(())
    }
}

#[derive(Accounts)]
#[instruction(title: String, description: String, voters_pay_fee: bool, icp_authority: Pubkey, initial_treasury_funding: u64)]
pub struct CreateProposal<'info> {
    #[account(
        init,
        payer = authority,
        space = 8 + Proposal::LEN,
        seeds = [b"proposal", authority.key().as_ref(), &title.as_bytes()[..title.as_bytes().len().min(32)]],
        bump
    )]
    pub proposal: Account<'info, Proposal>,
    
    /// CHECK: Proposal treasury PDA (will be funded if initial_treasury_funding > 0)
    #[account(
        mut,
        seeds = [b"proposal_treasury", proposal.key().as_ref()],
        bump
    )]
    pub proposal_treasury: SystemAccount<'info>,

    #[account(mut)]
    pub authority: Signer<'info>,
    
    /// CHECK: ICP treasury PDA for fee collection
    #[account(
        mut,
        seeds = [b"icp_treasury"],
        bump
    )]
    pub icp_treasury: AccountInfo<'info>,
    
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct PayStorageFee<'info> {
    #[account(mut)]
    pub proposal: Account<'info, Proposal>,
    
    #[account(
        mut,
        seeds = [b"proposal_treasury", proposal.key().as_ref()],
        bump
    )]
    pub proposal_treasury: SystemAccount<'info>,

    pub icp_authority: Signer<'info>,
    
    /// CHECK: Recipient of the payment (Bundlr/Arweave node)
    #[account(mut)]
    pub recipient: AccountInfo<'info>,
    
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct FinalizeProposal<'info> {
    #[account(mut)]
    pub proposal: Account<'info, Proposal>,
    
    pub icp_authority: Signer<'info>,
}

#[account]
pub struct Proposal {
    pub authority: Pubkey,
    pub icp_authority: Pubkey,
    pub title: String,
    pub description: String,
    pub created_at: i64,
    pub yes_votes: u64,
    pub no_votes: u64,
    // Merkle mode: root hash of Merkle tree
    pub voter_root: [u8; 32],
    pub storage_uri: String,
    pub finalized: bool,
    // Fee model: if true, voters pay fee; if false, creator pays all
    pub voters_pay_fee: bool,
    // ICP fee tracking
    pub icp_fee_paid: bool,
    pub icp_fee_amount: u64,
    // Proposal Treasury
    pub proposal_treasury: Pubkey,
}

impl Proposal {
    pub const LEN: usize = 32 + // authority
        32 + // icp_authority
        4 + 200 + // title (max 200 chars)
        4 + 500 + // description (max 500 chars)
        8 + // created_at
        8 + // yes_votes
        8 + // no_votes
        32 + // voter_root
        4 + 100 + // storage_uri (max 100 chars)
        1 + // finalized (bool)
        1 + // voters_pay_fee (bool)
        1 + // icp_fee_paid (bool)
        8 + // icp_fee_amount (u64)
        32; // proposal_treasury
}

#[error_code]
pub enum ErrorCode {
    #[msg("Unauthorized: Only designated authority can perform this action")]
    Unauthorized,
}
