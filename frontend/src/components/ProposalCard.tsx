import { Link } from 'react-router-dom';
import type { Proposal } from '../lib/proposals';

interface ProposalCardProps {
  proposal: Proposal;
}

export function ProposalCard({ proposal }: ProposalCardProps) {
  const date = new Date(proposal.createdAt * 1000);
  const shortAddress = `${proposal.publicKey.toBase58().slice(0, 4)}...${proposal.publicKey.toBase58().slice(-4)}`;

  return (
    <Link
      to={`/proposal/${proposal.publicKey.toBase58()}`}
      className="bg-slate-800 hover:bg-slate-700 rounded-lg p-6 border border-slate-700 hover:border-blue-500 transition-colors block"
    >
      <div className="flex justify-between items-start mb-3">
        <h3 className="text-xl font-semibold text-white">{proposal.title}</h3>
        <span className="text-xs text-slate-400 bg-slate-700 px-2 py-1 rounded">
          {shortAddress}
        </span>
      </div>
      <p className="text-slate-400 text-sm mb-4 line-clamp-2">
        {proposal.description}
      </p>
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>Created {date.toLocaleDateString()}</span>
        <span className="text-blue-400 hover:text-blue-300">
          View proposal →
        </span>
      </div>
    </Link>
  );
}

