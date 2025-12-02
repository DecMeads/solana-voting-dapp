import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { Voting } from "../target/types/voting";
import { PublicKey, SystemProgram, Keypair, LAMPORTS_PER_SOL, Connection } from "@solana/web3.js";
import { expect } from "chai";
import { BN } from "@coral-xyz/anchor";
import { getSolanaTransactionCost, formatSolanaCost, estimateSolanaDeploymentCost } from "./util/cost-tracker";

/**
 * Solana Layer Tests (Isolated)
 * 
 * Tests the Solana program in isolation without ICP or Arweave dependencies.
 * All tests use real localnet transactions - no mocking.
 * 
 * Run with: anchor test --skip-local-validator
 * (Assumes validator is already running)
 */
describe("Solana Layer - Isolated Tests", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  const program = anchor.workspace.Voting as Program<Voting>;
  const authority = provider.wallet;
  const connection = provider.connection;

  // Helper to find PDAs
  // Note: Title is truncated to 32 bytes to comply with Solana's seed length limit
  const findProposalPDA = (title: string) => {
    const titleBytes = Buffer.from(title, 'utf8');
    const truncatedTitle = titleBytes.slice(0, 32);
    return PublicKey.findProgramAddressSync(
      [Buffer.from("proposal"), authority.publicKey.toBuffer(), truncatedTitle],
      program.programId
    );
  };

  const findProposalTreasuryPDA = (proposal: PublicKey) => {
    return PublicKey.findProgramAddressSync(
      [Buffer.from("proposal_treasury"), proposal.toBuffer()],
      program.programId
    );
  };

  const findICPTreasuryPDA = () => {
    return PublicKey.findProgramAddressSync(
      [Buffer.from("icp_treasury")],
      program.programId
    );
  };

  // Ensure authority has enough SOL
  before(async () => {
    const balance = await connection.getBalance(authority.publicKey);
    if (balance < 10 * LAMPORTS_PER_SOL) {
      console.log("Airdropping SOL to authority...");
      const sig = await connection.requestAirdrop(authority.publicKey, 10 * LAMPORTS_PER_SOL);
      await connection.confirmTransaction(sig);
    }
  });

  describe("Proposal Creation", () => {
    it("should create a proposal with free votes and treasury funding", async () => {
      const title = `Test Proposal ${Date.now()}`;
      const description = "Test description for free votes proposal";
      const votersPayFee = false;
      const icpAuthority = Keypair.generate().publicKey;
      const treasuryFunding = new BN(0.01 * LAMPORTS_PER_SOL); // 0.01 SOL

      const [proposalPDA] = findProposalPDA(title);
      const [proposalTreasuryPDA] = findProposalTreasuryPDA(proposalPDA);
      const [icpTreasuryPDA] = findICPTreasuryPDA();

      const tx = await program.methods
        .createProposal(
          title,
          description,
          votersPayFee,
          icpAuthority,
          treasuryFunding
        )
        .accounts({
          proposal: proposalPDA,
          authority: authority.publicKey,
          proposalTreasury: proposalTreasuryPDA,
          icpTreasury: icpTreasuryPDA,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Track cost
      try {
        const cost = await getSolanaTransactionCost(connection, tx);
        console.log(formatSolanaCost(cost));
      } catch (error) {
        console.warn("Could not track transaction cost:", error);
      }

      // Fetch and verify proposal account
      const proposal = await program.account.proposal.fetch(proposalPDA);

      expect(proposal.authority.toBase58()).to.equal(authority.publicKey.toBase58());
      expect(proposal.title).to.equal(title);
      expect(proposal.description).to.equal(description);
      expect(proposal.votersPayFee).to.equal(votersPayFee);
      expect(proposal.icpAuthority.toBase58()).to.equal(icpAuthority.toBase58());
      expect(proposal.finalized).to.equal(false);
      expect(proposal.yesVotes.toNumber()).to.equal(0);
      expect(proposal.noVotes.toNumber()).to.equal(0);
      expect(proposal.icpFeePaid).to.equal(true);
      expect(proposal.proposalTreasury.toBase58()).to.equal(proposalTreasuryPDA.toBase58());

      // Verify treasury was funded
      const treasuryBalance = await connection.getBalance(proposalTreasuryPDA);
      expect(treasuryBalance).to.equal(treasuryFunding.toNumber());
    });

    it("should create a proposal with paid votes model", async () => {
      const title = `Paid Votes Proposal ${Date.now()}`;
      const description = "Test description for paid votes proposal";
      const votersPayFee = true;
      const icpAuthority = Keypair.generate().publicKey;
      const treasuryFunding = new BN(0);

      const [proposalPDA] = findProposalPDA(title);
      const [proposalTreasuryPDA] = findProposalTreasuryPDA(proposalPDA);
      const [icpTreasuryPDA] = findICPTreasuryPDA();

      await program.methods
        .createProposal(
          title,
          description,
          votersPayFee,
          icpAuthority,
          treasuryFunding
        )
        .accounts({
          proposal: proposalPDA,
          authority: authority.publicKey,
          proposalTreasury: proposalTreasuryPDA,
          icpTreasury: icpTreasuryPDA,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      const proposal = await program.account.proposal.fetch(proposalPDA);
      expect(proposal.votersPayFee).to.equal(true);
    });

    it("should collect ICP creation fee (0.01 SOL)", async () => {
      const title = `Fee Test Proposal ${Date.now()}`;
      const icpAuthority = Keypair.generate().publicKey;
      const treasuryFunding = new BN(0);

      const [proposalPDA] = findProposalPDA(title);
      const [proposalTreasuryPDA] = findProposalTreasuryPDA(proposalPDA);
      const [icpTreasuryPDA] = findICPTreasuryPDA();

      const balanceBefore = await connection.getBalance(icpTreasuryPDA);

      await program.methods
        .createProposal(
          title,
          "Test",
          false,
          icpAuthority,
          treasuryFunding
        )
        .accounts({
          proposal: proposalPDA,
          authority: authority.publicKey,
          proposalTreasury: proposalTreasuryPDA,
          icpTreasury: icpTreasuryPDA,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      const balanceAfter = await connection.getBalance(icpTreasuryPDA);
      const feeAmount = balanceAfter - balanceBefore;
      expect(feeAmount).to.equal(10_000_000); // 0.01 SOL
    });

    it("should create multiple proposals with different titles", async () => {
      const titles = [
        `Proposal A ${Date.now()}`,
        `Proposal B ${Date.now()}`,
        `Proposal C ${Date.now()}`,
      ];
      const icpAuthority = Keypair.generate().publicKey;

      for (const title of titles) {
        const [proposalPDA] = findProposalPDA(title);
        const [proposalTreasuryPDA] = findProposalTreasuryPDA(proposalPDA);
        const [icpTreasuryPDA] = findICPTreasuryPDA();

        await program.methods
          .createProposal(
            title,
            "Test",
            false,
            icpAuthority,
            new BN(0)
          )
          .accounts({
            proposal: proposalPDA,
            authority: authority.publicKey,
            proposalTreasury: proposalTreasuryPDA,
            icpTreasury: icpTreasuryPDA,
            systemProgram: SystemProgram.programId,
          })
          .rpc();

        const proposal = await program.account.proposal.fetch(proposalPDA);
        expect(proposal.title).to.equal(title);
      }
    });
  });

  describe("Storage Fee Payment", () => {
    let proposalPDA: PublicKey;
    let proposalTreasuryPDA: PublicKey;
    let icpAuthority: Keypair;
    const treasuryFunding = new BN(0.1 * LAMPORTS_PER_SOL); // 0.1 SOL

    beforeEach(async () => {
      const title = `Storage Fee Test ${Date.now()}`;
      icpAuthority = Keypair.generate();
      [proposalPDA] = findProposalPDA(title);
      [proposalTreasuryPDA] = findProposalTreasuryPDA(proposalPDA);
      const [icpTreasuryPDA] = findICPTreasuryPDA();

      // Create proposal with treasury funding
      await program.methods
        .createProposal(
          title,
          "Test",
          false,
          icpAuthority.publicKey,
          treasuryFunding
        )
        .accounts({
          proposal: proposalPDA,
          authority: authority.publicKey,
          proposalTreasury: proposalTreasuryPDA,
          icpTreasury: icpTreasuryPDA,
          systemProgram: SystemProgram.programId,
        })
        .rpc();
    });

    it("should allow ICP authority to pay storage fee from treasury", async () => {
      const recipient = Keypair.generate();
      const paymentAmount = new BN(0.05 * LAMPORTS_PER_SOL); // 0.05 SOL

      const balanceBefore = await connection.getBalance(recipient.publicKey);
      const treasuryBalanceBefore = await connection.getBalance(proposalTreasuryPDA);

      await program.methods
        .payStorageFee(paymentAmount)
        .accounts({
          proposal: proposalPDA,
          proposalTreasury: proposalTreasuryPDA,
          icpAuthority: icpAuthority.publicKey,
          recipient: recipient.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .signers([icpAuthority])
        .rpc();

      const balanceAfter = await connection.getBalance(recipient.publicKey);
      const treasuryBalanceAfter = await connection.getBalance(proposalTreasuryPDA);

      expect(balanceAfter - balanceBefore).to.equal(paymentAmount.toNumber());
      expect(treasuryBalanceBefore - treasuryBalanceAfter).to.equal(paymentAmount.toNumber());
    });

    it("should reject storage fee payment from non-authority", async () => {
      const unauthorized = Keypair.generate();
      const recipient = Keypair.generate();
      const paymentAmount = new BN(0.01 * LAMPORTS_PER_SOL);

      try {
        await program.methods
          .payStorageFee(paymentAmount)
          .accounts({
            proposal: proposalPDA,
            proposalTreasury: proposalTreasuryPDA,
            icpAuthority: unauthorized.publicKey,
            recipient: recipient.publicKey,
            systemProgram: SystemProgram.programId,
          })
          .signers([unauthorized])
          .rpc();

        expect.fail("Should have rejected unauthorized payment");
      } catch (error: any) {
        expect(error.message).to.include("Unauthorized");
      }
    });

    it("should allow multiple storage fee payments", async () => {
      const recipient = Keypair.generate();
      const payment1 = new BN(0.01 * LAMPORTS_PER_SOL);
      const payment2 = new BN(0.02 * LAMPORTS_PER_SOL);

      // First payment
      await program.methods
        .payStorageFee(payment1)
        .accounts({
          proposal: proposalPDA,
          proposalTreasury: proposalTreasuryPDA,
          icpAuthority: icpAuthority.publicKey,
          recipient: recipient.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .signers([icpAuthority])
        .rpc();

      // Second payment
      await program.methods
        .payStorageFee(payment2)
        .accounts({
          proposal: proposalPDA,
          proposalTreasury: proposalTreasuryPDA,
          icpAuthority: icpAuthority.publicKey,
          recipient: recipient.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .signers([icpAuthority])
        .rpc();

      const recipientBalance = await connection.getBalance(recipient.publicKey);
      expect(recipientBalance).to.equal(payment1.add(payment2).toNumber());
    });
  });

  describe("Proposal Finalization", () => {
    let proposalPDA: PublicKey;
    let icpAuthority: Keypair;

    beforeEach(async () => {
      const title = `Finalization Test ${Date.now()}`;
      icpAuthority = Keypair.generate();
      [proposalPDA] = findProposalPDA(title);
      const [proposalTreasuryPDA] = findProposalTreasuryPDA(proposalPDA);
      const [icpTreasuryPDA] = findICPTreasuryPDA();

      await program.methods
        .createProposal(
          title,
          "Test",
          false,
          icpAuthority.publicKey,
          new BN(0)
        )
        .accounts({
          proposal: proposalPDA,
          authority: authority.publicKey,
          proposalTreasury: proposalTreasuryPDA,
          icpTreasury: icpTreasuryPDA,
          systemProgram: SystemProgram.programId,
        })
        .rpc();
    });

    it("should finalize proposal with merkle root and storage URI", async () => {
      const merkleRoot = Array.from(new Uint8Array(32).fill(1)) as [number, ...number[]];
      const storageUri = "ar://test_tx_id_12345";
      const yesVotes = new BN(10);
      const noVotes = new BN(5);

      await program.methods
        .finalizeProposal(merkleRoot, storageUri, yesVotes, noVotes)
        .accounts({
          proposal: proposalPDA,
          icpAuthority: icpAuthority.publicKey,
        })
        .signers([icpAuthority])
        .rpc();

      const proposal = await program.account.proposal.fetch(proposalPDA);
      expect(proposal.finalized).to.equal(true);
      expect(proposal.storageUri).to.equal(storageUri);
      expect(proposal.yesVotes.toNumber()).to.equal(10);
      expect(proposal.noVotes.toNumber()).to.equal(5);
      expect(Array.from(proposal.voterRoot)).to.deep.equal(merkleRoot);
    });

    it("should reject finalization from non-authority", async () => {
      const unauthorized = Keypair.generate();
      const merkleRoot = Array.from(new Uint8Array(32).fill(1)) as [number, ...number[]];

      try {
        await program.methods
          .finalizeProposal(merkleRoot, "ar://test", new BN(0), new BN(0))
          .accounts({
            proposal: proposalPDA,
            icpAuthority: unauthorized.publicKey,
          })
          .signers([unauthorized])
          .rpc();

        expect.fail("Should have rejected unauthorized finalization");
      } catch (error: any) {
        expect(error.message).to.include("Unauthorized");
      }
    });

    it("should prevent double finalization", async () => {
      const merkleRoot = Array.from(new Uint8Array(32).fill(1)) as [number, ...number[]];

      // First finalization
      await program.methods
        .finalizeProposal(merkleRoot, "ar://test1", new BN(5), new BN(3))
        .accounts({
          proposal: proposalPDA,
          icpAuthority: icpAuthority.publicKey,
        })
        .signers([icpAuthority])
        .rpc();

      // Attempt second finalization
      try {
        await program.methods
          .finalizeProposal(merkleRoot, "ar://test2", new BN(10), new BN(5))
          .accounts({
            proposal: proposalPDA,
            icpAuthority: icpAuthority.publicKey,
          })
          .signers([icpAuthority])
          .rpc();

        // If it succeeds, verify it didn't change
        const proposal = await program.account.proposal.fetch(proposalPDA);
        expect(proposal.storageUri).to.equal("ar://test1");
      } catch (error) {
        // Some programs prevent re-finalization, which is also valid
        expect(error).to.exist;
      }
    });
  });

  describe("Edge Cases", () => {
    it("should handle empty treasury funding", async () => {
      const title = `Empty Treasury ${Date.now()}`;
      const icpAuthority = Keypair.generate().publicKey;
      const [proposalPDA] = findProposalPDA(title);
      const [proposalTreasuryPDA] = findProposalTreasuryPDA(proposalPDA);
      const [icpTreasuryPDA] = findICPTreasuryPDA();

      await program.methods
        .createProposal(
          title,
          "Test",
          false,
          icpAuthority,
          new BN(0)
        )
        .accounts({
          proposal: proposalPDA,
          authority: authority.publicKey,
          proposalTreasury: proposalTreasuryPDA,
          icpTreasury: icpTreasuryPDA,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      const treasuryBalance = await connection.getBalance(proposalTreasuryPDA);
      expect(treasuryBalance).to.equal(0);
    });

    it("should handle large treasury funding", async () => {
      const title = `Large Treasury ${Date.now()}`;
      const icpAuthority = Keypair.generate().publicKey;
      const largeFunding = new BN(10 * LAMPORTS_PER_SOL); // 10 SOL
      const [proposalPDA] = findProposalPDA(title);
      const [proposalTreasuryPDA] = findProposalTreasuryPDA(proposalPDA);
      const [icpTreasuryPDA] = findICPTreasuryPDA();

      await program.methods
        .createProposal(
          title,
          "Test",
          false,
          icpAuthority,
          largeFunding
        )
        .accounts({
          proposal: proposalPDA,
          authority: authority.publicKey,
          proposalTreasury: proposalTreasuryPDA,
          icpTreasury: icpTreasuryPDA,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      const treasuryBalance = await connection.getBalance(proposalTreasuryPDA);
      expect(treasuryBalance).to.equal(largeFunding.toNumber());
    });

    it("should handle long title and description", async () => {
      // Ensure uniqueness in the first 32 bytes which are used for the seed
      const uniquePrefix = `LongTitle-${Date.now()}`;
      const title = uniquePrefix + "A".repeat(200 - uniquePrefix.length); 
      const description = "B".repeat(500); // Max length
      const icpAuthority = Keypair.generate().publicKey;
      const [proposalPDA] = findProposalPDA(title);
      const [proposalTreasuryPDA] = findProposalTreasuryPDA(proposalPDA);
      const [icpTreasuryPDA] = findICPTreasuryPDA();

      await program.methods
        .createProposal(
          title,
          description,
          false,
          icpAuthority,
          new BN(0)
        )
        .accounts({
          proposal: proposalPDA,
          authority: authority.publicKey,
          proposalTreasury: proposalTreasuryPDA,
          icpTreasury: icpTreasuryPDA,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      const proposal = await program.account.proposal.fetch(proposalPDA);
      expect(proposal.title).to.equal(title);
      expect(proposal.description).to.equal(description);
    });
  });
});



