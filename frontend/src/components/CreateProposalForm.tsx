import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWallet } from '@solana/wallet-adapter-react';
import { AnchorProvider } from '@coral-xyz/anchor';
import * as anchor from '@coral-xyz/anchor';
import { SystemProgram, PublicKey } from '@solana/web3.js';
import { getProgram, findProposalPDA } from '../lib/program';
import { getConnection } from '../lib/solana';
import { config } from '../lib/config';
import { initializeProposalOnICP } from '../lib/icp';

export function CreateProposalForm() {
  const navigate = useNavigate();
  const { publicKey } = useWallet();
  const wallet = useWallet();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feeModel, setFeeModel] = useState<'free' | 'paid'>('free');
  const [treasuryFunding, setTreasuryFunding] = useState('0.01'); // Default 0.01 SOL for Arweave storage
  
  const ICP_CREATION_FEE = 0.01; // SOL
  const VOTER_FEE = 0.001; // SOL

  if (!publicKey) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="bg-slate-800 rounded-lg p-6 text-center">
          <p className="text-slate-400 mb-4">Please connect your wallet to create a proposal</p>
        </div>
      </div>
    );
  }


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!publicKey || !title.trim() || !description.trim()) return;

    setIsSubmitting(true);

    try {
      // Always use fresh connection from config to ensure correct network
      const connectionToUse = getConnection();
      console.log('CreateProposal: Using', connectionToUse.rpcEndpoint, 'Network:', config.network);
      
      const provider = new AnchorProvider(
        connectionToUse,
        wallet as any,
        { commitment: 'confirmed' }
      );

      const program = await getProgram(provider);
      const [proposalPDA] = findProposalPDA(publicKey, title);
      
      // Check balance (will be checked again after parsing treasury funding)
      const balance = await connectionToUse.getBalance(publicKey);

      // Derive ICP treasury PDA (Anchor will validate the bump automatically)
      const [icpTreasuryPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from("icp_treasury")],
        program.programId
      );

      // Derive Proposal Treasury PDA
      const [proposalTreasuryPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from("proposal_treasury"), proposalPDA.toBuffer()],
        program.programId
      );

      // Get ICP Authority address (for local dev, use a placeholder or env var)
      // In production, this would be the ICP canister's Solana keypair address
      const ICP_AUTHORITY_ENV = import.meta.env.VITE_ICP_AUTHORITY;
      let icpAuthority: PublicKey;
      if (ICP_AUTHORITY_ENV) {
        icpAuthority = new PublicKey(ICP_AUTHORITY_ENV);
      } else {
        // For local dev, generate a deterministic address from program ID
        // In production, this should be the actual ICP canister's Solana address
        const [icpAuthorityPDA] = PublicKey.findProgramAddressSync(
          [Buffer.from("icp_authority")],
          program.programId
        );
        icpAuthority = icpAuthorityPDA;
        console.warn('Using placeholder ICP authority for local dev. Set VITE_ICP_AUTHORITY for production.');
      }

      // Parse treasury funding amount
      const treasuryFundingLamports = Math.floor(parseFloat(treasuryFunding) * 1e9);
      const totalRequired = ICP_CREATION_FEE * 1e9 + treasuryFundingLamports + 0.001 * 1e9; // Fee + treasury + rent

      // Check balance
      if (balance < totalRequired) {
        alert(`Insufficient balance. Need at least ${(totalRequired / 1e9).toFixed(3)} SOL (${ICP_CREATION_FEE} SOL fee + ${treasuryFunding} SOL treasury + rent).`);
        setIsSubmitting(false);
        return;
      }

      console.log('Creating proposal with:', {
        title,
        description,
        votersPayFee: feeModel === 'paid',
        proposalPDA: proposalPDA.toBase58(),
        icpTreasury: icpTreasuryPDA.toBase58(),
        proposalTreasury: proposalTreasuryPDA.toBase58(),
        icpAuthority: icpAuthority.toBase58(),
        treasuryFunding: treasuryFundingLamports
      });

      // Anchor automatically converts camelCase to snake_case for methods
      // But account names need to match IDL exactly (snake_case)
      const tx = await program.methods
        .createProposal(
          title, 
          description, 
          feeModel === 'paid',
          icpAuthority,
          new anchor.BN(treasuryFundingLamports)
        )
        .accounts({
          proposal: proposalPDA,
          authority: publicKey,
          icp_treasury: icpTreasuryPDA,  // Must match IDL exactly
          proposal_treasury: proposalTreasuryPDA, // New treasury
          system_program: SystemProgram.programId,
        } as any)
        .rpc();

      console.log('Proposal created on Solana! Transaction:', tx);
      
      // Wait for confirmation
      await provider.connection.confirmTransaction(tx, 'confirmed');

      // Initialize on ICP
      console.log('Initializing proposal on ICP...');
      console.log('Proposal ID:', proposalPDA.toBase58());
      console.log('ICP Config:', {
        canisterId: import.meta.env.VITE_ICP_CANISTER_ID,
        icHost: import.meta.env.VITE_IC_HOST
      });
      
      try {
        const result = await initializeProposalOnICP(proposalPDA.toBase58());
        console.log('Proposal initialized on ICP:', result);
      } catch (icpError: any) {
        console.error('Failed to initialize on ICP (but Solana creation succeeded):', icpError);
        console.error('Error details:', {
          message: icpError?.message,
          stack: icpError?.stack,
          name: icpError?.name,
          cause: icpError?.cause
        });
        
        const errorMsg = icpError?.message || 'Unknown error';
        alert(`Proposal created on Solana but failed to initialize on ICP.\n\nError: ${errorMsg}\n\nPlease check:\n1. ICP canister is running (dfx start)\n2. VITE_ICP_CANISTER_ID is set in .env.local\n3. VITE_IC_HOST is set to http://127.0.0.1:4943 for local dev\n\nCheck browser console for more details.`);
        // We still navigate to the proposal view, as it exists on-chain
      }

      // Navigate to the new proposal
      navigate(`/proposal/${proposalPDA.toBase58()}`);
    } catch (error: any) {
      console.error('Error creating proposal:', error);
      console.error('Full error details:', JSON.stringify(error, null, 2));
      
      // Log more details about Anchor errors
      if (error.logs) {
        console.error('Program logs:', error.logs);
      }
      if (error.error) {
        console.error('Error object:', error.error);
      }
      
      alert(`Failed to create proposal: ${error.message || 'Unknown error'}`);
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="mb-6">
        <button
          onClick={() => navigate('/')}
          className="text-blue-400 hover:text-blue-300 mb-4 flex items-center gap-2"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back to Dashboard
        </button>
        <h2 className="text-3xl font-bold mb-2">Create New Proposal</h2>
        <p className="text-slate-400">Fill out the form below to create a new voting proposal</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-slate-800 rounded-lg p-6 space-y-6">
        {/* Title */}
        <div>
          <label className="block text-sm font-medium mb-2">Title *</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            className="w-full bg-slate-700 border border-slate-600 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="Enter proposal title"
          />
        </div>

        {/* Description */}
        <div>
          <label className="block text-sm font-medium mb-2">Description *</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
            rows={4}
            className="w-full bg-slate-700 border border-slate-600 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="Describe your proposal..."
          />
        </div>

        {/* Fee Model Selection */}
        <div className="space-y-4">
          <h3 className="text-lg font-semibold">ICP Fee Model</h3>
          
          <div className="space-y-3">
            {/* Free Votes Option */}
            <label className="flex items-start p-4 bg-slate-700 rounded-lg cursor-pointer hover:bg-slate-600 transition-colors">
              <input
                type="radio"
                name="feeModel"
                value="free"
                checked={feeModel === 'free'}
                onChange={(e) => setFeeModel(e.target.value as 'free' | 'paid')}
                className="mt-1 mr-3"
              />
              <div className="flex-1">
                <div className="font-medium text-white">Free Votes (Creator Pays All)</div>
                <div className="text-sm text-slate-400 mt-1">
                  You pay {ICP_CREATION_FEE} SOL upfront. All votes are free for participants.
                  <br />
                  <span className="text-blue-400">Best for: Public proposals, community engagement</span>
                </div>
              </div>
            </label>

            {/* Paid Votes Option */}
            <label className="flex items-start p-4 bg-slate-700 rounded-lg cursor-pointer hover:bg-slate-600 transition-colors">
              <input
                type="radio"
                name="feeModel"
                value="paid"
                checked={feeModel === 'paid'}
                onChange={(e) => setFeeModel(e.target.value as 'free' | 'paid')}
                className="mt-1 mr-3"
              />
              <div className="flex-1">
                <div className="font-medium text-white">Paid Votes (Spam Prevention)</div>
                <div className="text-sm text-slate-400 mt-1">
                  You pay {ICP_CREATION_FEE} SOL + voters pay {VOTER_FEE} SOL per vote.
                  <br />
                  <span className="text-blue-400">Best for: High-value proposals, spam prevention</span>
                </div>
              </div>
            </label>
          </div>


          {/* Treasury Funding for Arweave Storage */}
          <div className="bg-slate-700/50 p-4 rounded-lg border border-slate-600">
            <label className="block text-sm font-medium mb-2">
              Proposal Treasury Funding (for Arweave Storage) *
            </label>
            <div className="text-xs text-slate-400 mb-2">
              Funds the proposal treasury for future Arweave storage payments. This will be used by the ICP canister to pay Bundlr when the proposal closes.
            </div>
            <input
              type="number"
              step="0.001"
              min="0"
              value={treasuryFunding}
              onChange={(e) => setTreasuryFunding(e.target.value)}
              required
              className="w-full bg-slate-800 border border-slate-600 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="0.01"
            />
            <div className="mt-1 text-xs text-slate-500">
              Recommended: 0.01 SOL (covers ~10,000 votes). More votes may require more funding.
            </div>
          </div>

          {/* Fee Summary */}
          <div className="bg-blue-900/20 border border-blue-700 rounded-lg p-4">
            <div className="text-sm">
              <div className="flex justify-between mb-2">
                <span className="text-blue-300">ICP Creation Fee:</span>
                <span className="font-medium text-white">{ICP_CREATION_FEE} SOL</span>
              </div>
              <div className="flex justify-between mb-2">
                <span className="text-blue-300">Treasury Funding:</span>
                <span className="font-medium text-white">{treasuryFunding} SOL</span>
              </div>
              {feeModel === 'paid' && (
                <div className="flex justify-between text-blue-300">
                  <span>Voter Fee (per vote):</span>
                  <span className="font-medium text-white">{VOTER_FEE} SOL</span>
                </div>
              )}
              <div className="mt-2 pt-2 border-t border-blue-800 text-xs text-blue-400">
                Treasury funds Arweave storage (one-time payment). ICP canister orchestrates the upload when proposal closes.
              </div>
            </div>
          </div>
        </div>

        {/* Submit */}
        <div className="flex gap-4 pt-4">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex-1 bg-slate-700 hover:bg-slate-600 px-6 py-3 rounded-lg font-medium transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-800 disabled:cursor-not-allowed px-6 py-3 rounded-lg font-medium transition-colors"
          >
            {isSubmitting ? 'Creating...' : 'Create Proposal'}
          </button>
        </div>
      </form>
    </div>
  );
}
