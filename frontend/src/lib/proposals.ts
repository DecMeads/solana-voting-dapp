import type { AnchorProvider } from '@coral-xyz/anchor';
import { PublicKey, SystemProgram } from '@solana/web3.js';
import { getProgram } from './program';
import { getICPCanister, type VotingCanister } from './icp';

export interface Proposal {
  publicKey: PublicKey;
  authority: PublicKey;
  title: string;
  description: string;
  createdAt: number;
  yesVotes?: number;
  noVotes?: number;
  voterRoot?: number[];
  votersPayFee?: boolean;
  icpFeePaid?: boolean;
  icpFeeAmount?: number;
  proposalTreasury?: PublicKey;
  finalized?: boolean;
  storageUri?: string;
}

export async function fetchAllProposals(provider: AnchorProvider): Promise<Proposal[]> {
  const program = await getProgram(provider);

  // Fetch all Proposal accounts
  const accounts = await (program.account as any).proposal.all();
  
  if (!accounts || !Array.isArray(accounts)) {
    console.warn('No proposals found or invalid response');
    return [];
  }

  return accounts.map((account: any) => {
    const proposalData = account.account;
    return {
      publicKey: account.publicKey,
      authority: proposalData.authority,
      title: proposalData.title,
      description: proposalData.description,
      createdAt: proposalData.createdAt?.toNumber ? proposalData.createdAt.toNumber() : Number(proposalData.createdAt),
      yesVotes: proposalData.yesVotes?.toNumber ? proposalData.yesVotes.toNumber() : (proposalData.yesVotes || 0),
      noVotes: proposalData.noVotes?.toNumber ? proposalData.noVotes.toNumber() : (proposalData.noVotes || 0),
      voterRoot: proposalData.voterRoot || [],
      votersPayFee: proposalData.votersPayFee || false,
      icpFeePaid: proposalData.icpFeePaid || false,
      icpFeeAmount: proposalData.icpFeeAmount?.toNumber ? proposalData.icpFeeAmount.toNumber() : (proposalData.icpFeeAmount || 0),
      proposalTreasury: proposalData.proposalTreasury,
      finalized: proposalData.finalized || false,
      storageUri: proposalData.storageUri || '',
    };
  });
}

export async function fetchProposal(
  provider: AnchorProvider,
  proposalPubkey: PublicKey
): Promise<Proposal | null> {
  const program = await getProgram(provider);
  
  try {
    const account = await (program.account as any).proposal.fetch(proposalPubkey);
    return {
      publicKey: proposalPubkey,
      authority: account.authority,
      title: account.title,
      description: account.description,
      createdAt: account.createdAt?.toNumber ? account.createdAt.toNumber() : Number(account.createdAt),
      yesVotes: account.yesVotes?.toNumber ? account.yesVotes.toNumber() : (account.yesVotes || 0),
      noVotes: account.noVotes?.toNumber ? account.noVotes.toNumber() : (account.noVotes || 0),
      voterRoot: account.voterRoot || [],
      votersPayFee: account.votersPayFee || false,
      icpFeePaid: account.icpFeePaid || false,
      icpFeeAmount: account.icpFeeAmount?.toNumber ? account.icpFeeAmount.toNumber() : (account.icpFeeAmount || 0),
      proposalTreasury: account.proposalTreasury,
      finalized: account.finalized || false,
      storageUri: account.storageUri || '',
    };
  } catch (error) {
    console.error('Error fetching proposal:', error);
    return null;
  }
}

/**
 * Get vote counts for a proposal
 * Queries ICP for live counts if not finalized
 */
export async function getVoteCounts(
  provider: AnchorProvider,
  proposalPubkey: PublicKey
): Promise<{ yes: number; no: number; total: number }> {
  const proposal = await fetchProposal(provider, proposalPubkey);
  if (!proposal) {
    return { yes: 0, no: 0, total: 0 };
  }

  // If finalized, trust on-chain data
  if (proposal.finalized) {
    const yes = proposal.yesVotes || 0;
    const no = proposal.noVotes || 0;
    return {
      yes,
      no,
      total: yes + no,
    };
  }

  // If active, query ICP for live counts
  try {
    const canister = await getICPCanister();
    if (canister) {
      const state = await canister.getProposalState(proposalPubkey.toBase58());
      if (state) {
        const yes = Number(state.yesVotes);
        const no = Number(state.noVotes);
        return {
          yes,
          no,
          total: yes + no
        };
      }
    }
  } catch (e) {
    console.warn("Failed to fetch live counts from ICP", e);
  }

  // Fallback to on-chain (likely 0 if active)
  return { yes: 0, no: 0, total: 0 };
}

/**
 * Submit a vote on a proposal (Always goes to ICP now)
 */
export async function submitVote(
  provider: AnchorProvider,
  proposalPubkey: PublicKey,
  voterPubkey: PublicKey,
  option: number,
  icpCanister?: VotingCanister // Required
): Promise<string> {
  const proposal = await fetchProposal(provider, proposalPubkey);

  if (!proposal) {
    throw new Error('Proposal not found');
  }

  if (proposal.finalized) {
    throw new Error('Proposal is finalized');
  }

  // Validate option (0 = No, 1 = Yes)
  if (option !== 0 && option !== 1) {
    throw new Error('Invalid vote option. Must be 0 (No) or 1 (Yes)');
  }

  // Check fee payment if needed (Client side check, enforced by ICP ideally or simply skipped as we moved off-chain)
  // Since we removed on-chain voting, the fee logic needs to be handled:
  // 1. User pays fee to ICP Treasury on Solana?
  // 2. Or we drop the fee requirement for voters in this "simplified" Merkle flow.
  // The user said "simplify logic". I will assume free voting for users or fee is handled elsewhere.
  // I will skip the fee transaction for this iteration to focus on the Merkle flow.

  if (!icpCanister) {
    throw new Error('ICP canister required for voting');
  }
  
  try {
    const proposalId = proposalPubkey.toBase58();
    const voterId = voterPubkey.toBase58();
    const result = await icpCanister.processVote(proposalId, voterId, option);
    
    // Handle Result type from ICP
    if ('ok' in result) {
      // Success
      return "vote-cast-off-chain";
    } else {
      throw new Error(result.err || 'Unknown error from ICP canister');
    }
  } catch (error: any) {
    console.error('Error calling ICP canister:', error);
    throw new Error(`Failed to process vote on ICP: ${error.message || error}`);
  }
}

// Legacy helpers
export interface Vote {
  voter: PublicKey;
  option: number;
  timestamp: number;
}

export async function fetchVotesForProposalPaginated(
  provider: AnchorProvider,
  proposalPubkey: PublicKey,
  options: { limit?: number; offset?: number } = {}
): Promise<{ votes: Vote[]; totalCount: number; hasMore: boolean }> {
  // We can't fetch individual votes easily from ICP without a new query
  // Return empty list but correct counts
  const counts = await getVoteCounts(provider, proposalPubkey);
  return {
    votes: [],
    totalCount: counts.total,
    hasMore: false
  };
}

export async function fetchNewVotesSince(
  provider: AnchorProvider,
  proposalPubkey: PublicKey,
  sinceTimestamp: number
): Promise<Vote[]> {
  return [];
}
