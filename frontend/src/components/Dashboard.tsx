import { useEffect, useState } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { AnchorProvider } from '@coral-xyz/anchor';
import { Link } from 'react-router-dom';
import { ProposalCard } from './ProposalCard';
import type { Proposal } from '../lib/proposals';
import { fetchAllProposals } from '../lib/proposals';
import { getConnection } from '../lib/solana';
import { config } from '../lib/config';

export function Dashboard() {
  const { publicKey } = useWallet();
  const { connection: walletConnection } = useConnection();
  const wallet = useWallet();
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function loadProposals() {
      if (!publicKey) {
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        // Always use fresh connection from config to ensure correct network
        const connectionToUse = getConnection();
        console.log('Dashboard: Fetching from', connectionToUse.rpcEndpoint, 'Network:', config.network);
        
        const provider = new AnchorProvider(
          connectionToUse,
          wallet as any,
          { commitment: 'confirmed' }
        );

        const allProposals = await fetchAllProposals(provider);
        // Sort by creation date, newest first, limit to 5 for dashboard
        allProposals.sort((a, b) => b.createdAt - a.createdAt);
        setProposals(allProposals.slice(0, 5));
      } catch (err) {
        console.error('Error fetching proposals:', err);
        // Don't show error to user, just log it
      } finally {
        setLoading(false);
      }
    }

    loadProposals();
  }, [publicKey, walletConnection]);

  if (!publicKey) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12">
        <div className="bg-slate-800 rounded-lg shadow-lg p-8 text-center">
          <h2 className="text-2xl font-bold mb-4">Connect Your Wallet</h2>
          <p className="text-slate-400 mb-6">
            Connect your Solana wallet to create proposals and vote
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="mb-8">
        <h2 className="text-3xl font-bold mb-2">Dashboard</h2>
        <p className="text-slate-400">
          Create new proposals or view existing ones
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2 mb-8">
        <Link
          to="/create"
          className="bg-slate-800 hover:bg-slate-700 rounded-lg p-6 border border-slate-700 hover:border-blue-500 transition-colors"
        >
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-blue-600 rounded-lg flex items-center justify-center">
              <svg
                className="w-6 h-6"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 4v16m8-8H4"
                />
              </svg>
            </div>
            <div>
              <h3 className="text-xl font-semibold mb-1">Create Vote</h3>
              <p className="text-slate-400 text-sm">
                Start a new voting proposal
              </p>
            </div>
          </div>
        </Link>

        <Link
          to="/proposals"
          className="bg-slate-800 hover:bg-slate-700 rounded-lg p-6 border border-slate-700 hover:border-blue-500 transition-colors"
        >
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-green-600 rounded-lg flex items-center justify-center">
              <svg
                className="w-6 h-6"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                />
              </svg>
            </div>
            <div>
              <h3 className="text-xl font-semibold mb-1">View All Proposals</h3>
              <p className="text-slate-400 text-sm">
                Browse all voting proposals
              </p>
            </div>
          </div>
        </Link>
      </div>

      {/* Recent Proposals */}
      <div className="mt-8">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-xl font-semibold">Recent Proposals</h3>
          {proposals.length > 0 && (
            <Link
              to="/proposals"
              className="text-blue-400 hover:text-blue-300 text-sm"
            >
              View all →
            </Link>
          )}
        </div>

        {loading ? (
          <div className="text-center text-slate-400 py-8">Loading proposals...</div>
        ) : proposals.length === 0 ? (
          <div className="bg-slate-800 rounded-lg p-8 text-center">
            <p className="text-slate-400 mb-2">No proposals yet</p>
            <p className="text-slate-500 text-sm">Create the first one!</p>
          </div>
        ) : (
          <div className="grid gap-4">
            {proposals.map((proposal) => (
              <ProposalCard key={proposal.publicKey.toBase58()} proposal={proposal} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

