import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { AnchorProvider } from '@coral-xyz/anchor';
import { PublicKey } from '@solana/web3.js';
import { 
  fetchProposal, 
  getVoteCounts,
  submitVote, 
  type Vote,
  type Proposal
} from '../lib/proposals';
import { getConnection } from '../lib/solana';
import { config } from '../lib/config';
import { getICPCanister } from '../lib/icp';

export function ProposalView() {
  const { id } = useParams<{ id: string }>();
  const { connection: walletConnection } = useConnection();
  const wallet = useWallet();
  const { publicKey } = wallet;

  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [totalVoteCount, setTotalVoteCount] = useState(0);
  const [yesCount, setYesCount] = useState(0);
  const [noCount, setNoCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [userVote, setUserVote] = useState<Vote | null>(null);
  const [isExpired, setIsExpired] = useState(false);

  // Load proposal and counts
  const loadProposalData = async () => {
    if (!id || !publicKey) {
      setLoading(false);
      return;
    }

    try {
      const connectionToUse = getConnection();
      const provider = new AnchorProvider(
        connectionToUse,
        wallet as any,
        { commitment: 'confirmed' }
      );

      let proposalPubkey: PublicKey;
      try {
        proposalPubkey = new PublicKey(id);
      } catch {
        setError('Invalid proposal ID');
        setLoading(false);
        return;
      }

      const proposalData = await fetchProposal(provider, proposalPubkey);
      
      if (!proposalData) {
        setError('Proposal not found');
        setLoading(false);
        return;
      }
      setProposal(proposalData);

      // Fetch counts (from ICP or on-chain)
      const counts = await getVoteCounts(provider, proposalPubkey);
      setTotalVoteCount(counts.total);
      setYesCount(counts.yes);
      setNoCount(counts.no);
      
      // Since we can't easily query "has user voted" from ICP without a new endpoint,
      // we rely on local state or the user trying to vote again.
      // Ideally, we would save "voted_proposals" in localStorage as a weak check.
      const localVote = localStorage.getItem(`vote_${id}_${publicKey.toBase58()}`);
      if (localVote) {
        try {
            const parsed = JSON.parse(localVote);
            setUserVote(parsed);
        } catch { /* ignore */ }
      }
      
    } catch (err: any) {
      console.error('Error loading proposal:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProposalData();
    const interval = setInterval(loadProposalData, 5000); // Poll every 5s
    return () => clearInterval(interval);
  }, [id, publicKey]);

  const handleVote = async () => {
    if (!proposal || !publicKey || selectedOption === null) return;

    setIsSubmitting(true);

    try {
      const connectionToUse = getConnection();
      
      // Check balance if voters pay fee
      if (proposal.votersPayFee) {
        const balance = await connectionToUse.getBalance(publicKey);
        const VOTER_FEE = 0.001 * 1e9;
        const requiredBalance = VOTER_FEE + 0.0005 * 1e9;
        
        if (balance < requiredBalance) {
          alert(`Insufficient balance. Need at least ${VOTER_FEE / 1e9} SOL for vote fee.`);
          setIsSubmitting(false);
          return;
        }
      }
      
      const provider = new AnchorProvider(
        connectionToUse,
        wallet as any,
        { commitment: 'confirmed' }
      );

      // Get ICP canister (Always required now)
      const icpCanister = await getICPCanister();
      
      if (!icpCanister) {
        alert('ICP canister not available. Voting requires ICP integration.');
        setIsSubmitting(false);
        return;
      }

      const tx = await submitVote(provider, proposal.publicKey, publicKey, selectedOption, icpCanister);
      console.log('Vote submitted:', tx);

      // Optimistic update
      const voteData = {
        voter: publicKey,
        option: selectedOption,
        timestamp: Date.now() / 1000
      };
      setUserVote(voteData);
      
      // Save to local storage for persistence
      localStorage.setItem(`vote_${id}_${publicKey.toBase58()}`, JSON.stringify({
          ...voteData,
          voter: publicKey.toBase58() // Store as string for JSON
      }));

      // Refresh counts
      const counts = await getVoteCounts(provider, proposal.publicKey);
      setTotalVoteCount(counts.total);
      setYesCount(counts.yes);
      setNoCount(counts.no);

      setSelectedOption(null);
    } catch (error: any) {
      console.error('Error submitting vote:', error);
      if (error.message.includes("Already voted")) {
         alert("You have already voted on this proposal!");
         // Update state if we missed it
         setUserVote({
            voter: publicKey,
            option: -1, // Unknown
            timestamp: Date.now() / 1000
         });
      } else {
         alert(`Failed to submit vote: ${error.message || 'Unknown error'}`);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const getShortAddress = (address: PublicKey) => {
    const str = address.toBase58();
    return `${str.slice(0, 4)}...${str.slice(-4)}`;
  };

  if (!publicKey) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="bg-slate-800 rounded-lg p-6 text-center">
          <p className="text-slate-400 mb-4">Please connect your wallet to view proposals</p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="text-center text-slate-400">Loading proposal...</div>
      </div>
    );
  }

  if (error || !proposal) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="bg-red-900/20 border border-red-700 rounded-lg p-6 text-center">
          <p className="text-red-400">{error || 'Proposal not found'}</p>
          <Link
            to="/proposals"
            className="mt-4 inline-block text-blue-400 hover:text-blue-300"
          >
            ← Back to proposals
          </Link>
        </div>
      </div>
    );
  }

  const yesPercentage = totalVoteCount > 0 ? (yesCount / totalVoteCount) * 100 : 0;
  const noPercentage = totalVoteCount > 0 ? (noCount / totalVoteCount) * 100 : 0;

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <Link
        to="/proposals"
        className="text-blue-400 hover:text-blue-300 mb-6 flex items-center gap-2"
      >
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
        </svg>
        Back to Proposals
      </Link>

      <div className="bg-slate-800 rounded-lg p-6 mb-6 border border-slate-700">
        <div className="flex justify-between items-start mb-4">
          <h1 className="text-3xl font-bold text-white">{proposal.title}</h1>
          <span className="text-xs text-slate-400 bg-slate-700 px-2 py-1 rounded">
            {getShortAddress(proposal.publicKey)}
          </span>
        </div>
        <p className="text-slate-300 mb-4 whitespace-pre-wrap">{proposal.description}</p>
        <div className="flex items-center gap-4 text-sm text-slate-400">
          <span>Created {new Date(proposal.createdAt * 1000).toLocaleDateString()}</span>
          <span>•</span>
          <span>{totalVoteCount} vote{totalVoteCount !== 1 ? 's' : ''}</span>
          {proposal.finalized && <span className="text-green-400">• Finalized</span>}
        </div>
        {/* Treasury Info */}
        <div className="mt-4 pt-4 border-t border-slate-700 text-xs text-slate-500 flex gap-4">
           {proposal.proposalTreasury && (
             <span title={proposal.proposalTreasury.toBase58()}>
               🏛️ Proposal Treasury: {getShortAddress(proposal.proposalTreasury)}
             </span>
           )}
           <span className="text-blue-400">
               🌲 Fully Decentralized (Merkle + Arweave)
           </span>
        </div>
        
        {/* Results Bar */}
        <div className="mt-6">
            <div className="flex justify-between text-sm mb-2">
                <span className="text-green-400">Yes: {yesCount} ({yesPercentage.toFixed(1)}%)</span>
                <span className="text-red-400">No: {noCount} ({noPercentage.toFixed(1)}%)</span>
            </div>
            <div className="h-4 bg-slate-700 rounded-full overflow-hidden flex">
                <div style={{ width: `${yesPercentage}%` }} className="bg-green-500 h-full transition-all duration-500" />
                <div style={{ width: `${noPercentage}%` }} className="bg-red-500 h-full transition-all duration-500" />
            </div>
        </div>
      </div>

      {!isExpired && !proposal.finalized && (
        <div className="bg-slate-800 rounded-lg p-6 border border-slate-700">
          {userVote ? (
            <div className="text-center py-8">
              <div className="mb-4">
                <svg className="w-16 h-16 mx-auto text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <h3 className="text-xl font-semibold text-white mb-2">You've voted!</h3>
              <p className="text-slate-400 mb-4">
                Your vote has been recorded on the Merkle tree.
              </p>
            </div>
          ) : (
            <>
              <h3 className="text-xl font-semibold text-white mb-4">Cast Your Vote</h3>
              <div className="space-y-4">
                <button
                  onClick={() => setSelectedOption(1)}
                  className={`w-full p-4 rounded-lg border-2 transition-all text-left ${
                    selectedOption === 1
                      ? 'bg-green-900/30 border-green-500 text-green-100'
                      : 'bg-slate-700 border-slate-600 text-slate-300 hover:border-green-500/50'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center ${
                        selectedOption === 1 ? 'border-green-500 bg-green-500' : 'border-slate-500'
                      }`}
                    >
                      {selectedOption === 1 && (
                        <svg className="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                        </svg>
                      )}
                    </div>
                    <span className="text-lg font-medium">Yes</span>
                  </div>
                </button>

                <button
                  onClick={() => setSelectedOption(0)}
                  className={`w-full p-4 rounded-lg border-2 transition-all text-left ${
                    selectedOption === 0
                      ? 'bg-red-900/30 border-red-500 text-red-100'
                      : 'bg-slate-700 border-slate-600 text-slate-300 hover:border-red-500/50'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center ${
                        selectedOption === 0 ? 'border-red-500 bg-red-500' : 'border-slate-500'
                      }`}
                    >
                      {selectedOption === 0 && (
                        <svg className="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                        </svg>
                      )}
                    </div>
                    <span className="text-lg font-medium">No</span>
                  </div>
                </button>

                {proposal && (
                  <div className="bg-blue-900/20 border border-blue-700 rounded-lg p-4 mt-4">
                    <div className="text-sm space-y-2">
                      <div className="flex justify-between">
                        <span className="text-blue-300">Fee Model:</span>
                        <span className="font-medium text-white">
                          {proposal.votersPayFee ? 'Paid Votes' : 'Free Votes'}
                        </span>
                      </div>
                       <div className="text-xs text-blue-400 mt-1">
                          Votes are recorded off-chain on the Internet Computer for scalability, then anchored to Arweave.
                       </div>
                    </div>
                  </div>
                )}

                <button
                  onClick={handleVote}
                  disabled={selectedOption === null || isSubmitting}
                  className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-800 disabled:cursor-not-allowed px-6 py-3 rounded-lg font-medium transition-colors mt-4"
                >
                  {isSubmitting 
                    ? 'Submitting Vote...' 
                    : 'Submit Vote'
                  }
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
