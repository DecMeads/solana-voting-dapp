import { useEffect, useState } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { AnchorProvider } from '@coral-xyz/anchor';
import { ProposalCard } from './ProposalCard';
import type { Proposal } from '../lib/proposals';
import { fetchAllProposals } from '../lib/proposals';
import { getConnection } from '../lib/solana';
import { config } from '../lib/config';

export function ProposalList() {
  const { connection: walletConnection } = useConnection();
  const wallet = useWallet();
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadProposals() {
      if (!wallet.publicKey) {
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError(null);
        
        // Always use fresh connection from config to ensure correct network
        // walletConnection might be stale if ConnectionProvider hasn't updated
        const connectionToUse = getConnection();
        
        // Log for debugging
        console.log('Fetching proposals from:', connectionToUse.rpcEndpoint);
        console.log('Network:', config.network);
        console.log('Wallet connection endpoint:', walletConnection?.rpcEndpoint);
        
        const provider = new AnchorProvider(
          connectionToUse,
          wallet as any,
          { commitment: 'confirmed' }
        );

        const allProposals = await fetchAllProposals(provider);
        // Sort by creation date, newest first
        allProposals.sort((a, b) => b.createdAt - a.createdAt);
        setProposals(allProposals);
      } catch (err: any) {
        console.error('Error fetching proposals:', err);
        setError(err.message || 'Failed to load proposals');
      } finally {
        setLoading(false);
      }
    }

    loadProposals();
  }, [wallet.publicKey, walletConnection]);

  if (!wallet.publicKey) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="bg-slate-800 rounded-lg p-6 text-center">
          <p className="text-slate-400">Please connect your wallet to view proposals</p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="text-center text-slate-400">Loading proposals...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="bg-red-900/20 border border-red-700 rounded-lg p-6 text-center">
          <p className="text-red-400">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="mb-8">
        <div className="flex justify-between items-center mb-2">
          <h2 className="text-3xl font-bold">All Proposals</h2>
          <span className="text-xs text-slate-500 bg-slate-800 px-2 py-1 rounded">
            {config.network.toUpperCase()}
          </span>
        </div>
        <p className="text-slate-400">
          {proposals.length} proposal{proposals.length !== 1 ? 's' : ''} found on {config.network}
        </p>
      </div>

      {proposals.length === 0 ? (
        <div className="bg-slate-800 rounded-lg p-8 text-center">
          <p className="text-slate-400 mb-4">No proposals yet</p>
          <p className="text-slate-500 text-sm">Be the first to create one!</p>
        </div>
      ) : (
        <div className="grid gap-4">
          {proposals.map((proposal) => (
            <ProposalCard key={proposal.publicKey.toBase58()} proposal={proposal} />
          ))}
        </div>
      )}
    </div>
  );
}

