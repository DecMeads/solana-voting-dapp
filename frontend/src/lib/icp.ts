import { Actor, HttpAgent } from '@dfinity/agent';

// ICP Canister configuration
// For local development: use dfx canister id
// For mainnet: use deployed canister id
const CANISTER_ID = import.meta.env.VITE_ICP_CANISTER_ID || '';
const IC_HOST = import.meta.env.VITE_IC_HOST || 'https://ic0.app';

// IDL interface (simplified - will be generated from canister)
// ICP returns Result<MerkleRoot, Text>
export type ICPResult<T, E> = { ok: T } | { err: E };

export interface ProposalState {
  merkleRoot: Uint8Array;
  voteCount: bigint;
  yesVotes: bigint;
  noVotes: bigint;
  isFinalized: boolean;
  storageUri: string;
}

export interface OrchestrationResult {
  root: Uint8Array;
  uri: string;
  yes: bigint;
  no: bigint;
}

export interface VotingCanister {
  initializeProposal: (proposalId: string) => Promise<ICPResult<string, string>>;
  processVote: (
    proposalId: string,
    voter: string,
    option: number
  ) => Promise<ICPResult<Uint8Array, string>>;
  getMerkleRoot: (proposalId: string) => Promise<Uint8Array | null>;
  getProposalState: (proposalId: string) => Promise<ProposalState | null>;
  verifyVote: (
    proposalId: string,
    voter: string
  ) => Promise<boolean>;
  orchestrate: (proposalId: string) => Promise<ICPResult<OrchestrationResult, string>>;
  health: () => Promise<string>;
}

// Simplified IDL factory (will be replaced with generated one)
function createIDLFactory(): any {
  return {
    initializeProposal: {
      inputs: [{ name: 'proposalId', type: { text: null } }],
      outputs: [{ type: { variant: { ok: { text: null }, err: { text: null } } } }],
    },
    processVote: {
      inputs: [
        { name: 'proposalId', type: { text: null } },
        { name: 'voter', type: { text: null } },
        { name: 'option', type: { nat: null } },
      ],
      outputs: [{ type: { variant: { ok: { vec: { nat8: null } }, err: { text: null } } } }],
    },
    getMerkleRoot: {
      inputs: [{ name: 'proposalId', type: { text: null } }],
      outputs: [{ type: { opt: { vec: { nat8: null } } } }],
    },
    getProposalState: {
      inputs: [{ name: 'proposalId', type: { text: null } }],
      outputs: [{ type: { opt: { record: {
        merkleRoot: { vec: { nat8: null } },
        voteCount: { nat: null },
        yesVotes: { nat: null },
        noVotes: { nat: null },
        isFinalized: { bool: null },
        storageUri: { text: null }
      } } } }],
    },
    orchestrate: {
      inputs: [{ name: 'proposalId', type: { text: null } }],
      outputs: [{ type: { variant: { ok: { record: { 
        root: { vec: { nat8: null } }, 
        uri: { text: null },
        yes: { nat: null },
        no: { nat: null } 
      } }, err: { text: null } } } }],
    },
  };
}

/**
 * Get ICP canister actor
 * Returns null if canister ID is not configured
 */
export async function getICPCanister(): Promise<VotingCanister | null> {
  if (!CANISTER_ID) {
    console.warn('ICP canister ID not configured. Set VITE_ICP_CANISTER_ID in .env');
    console.warn('Current env vars:', {
      VITE_ICP_CANISTER_ID: import.meta.env.VITE_ICP_CANISTER_ID,
      VITE_IC_HOST: import.meta.env.VITE_IC_HOST
    });
    return null;
  }

  try {
    console.log('Creating ICP agent with:', { host: IC_HOST, canisterId: CANISTER_ID });
    const agent = new HttpAgent({ host: IC_HOST });
    
    // For local development, fetch root key
    if (IC_HOST.includes('localhost') || IC_HOST.includes('127.0.0.1') || IC_HOST.includes('4943')) {
      console.log('Fetching root key for local development...');
      await agent.fetchRootKey();
      console.log('Root key fetched successfully');
    }
    
    // Create actor with simplified IDL
    // In production, use generated IDL from dfx generate
    console.log('Creating actor...');
    const actor = Actor.createActor(createIDLFactory(), {
      agent,
      canisterId: CANISTER_ID,
    }) as any as VotingCanister;
    
    // Test connection with health check if available
    try {
      const health = await actor.health();
      console.log('ICP canister health check:', health);
    } catch (healthError) {
      console.warn('Health check failed (may be OK if not implemented):', healthError);
    }
    
    console.log('ICP canister actor created successfully');
    return actor;
  } catch (error: any) {
    console.error('Error creating ICP canister actor:', error);
    console.error('Error details:', {
      message: error?.message,
      stack: error?.stack,
      name: error?.name,
      code: error?.code
    });
    return null;
  }
}

/**
 * Process a vote on ICP canister and get Merkle root
 */
export async function processVoteOnICP(
  proposalId: string,
  voter: string,
  option: number
): Promise<Uint8Array> {
  const canister = await getICPCanister();
  
  if (!canister) {
    throw new Error('ICP canister not available');
  }
  
  try {
    const result = await canister.processVote(proposalId, voter, option);
    
    // Handle Result type from ICP
    if ('ok' in result) {
      return result.ok;
    } else {
      throw new Error(result.err || 'Unknown error from ICP canister');
    }
  } catch (error: any) {
    console.error('Error processing vote on ICP:', error);
    throw new Error(`Failed to process vote on ICP: ${error.message || error}`);
  }
}

/**
 * Initialize a proposal on ICP canister
 */
export async function initializeProposalOnICP(
  proposalId: string
): Promise<string> {
  console.log('initializeProposalOnICP called with proposalId:', proposalId);
  
  const canister = await getICPCanister();
  
  if (!canister) {
    const errorMsg = `ICP canister not available. CANISTER_ID: "${CANISTER_ID}", IC_HOST: "${IC_HOST}"`;
    console.error(errorMsg);
    throw new Error(errorMsg);
  }
  
  console.log('Calling canister.initializeProposal...');
  try {
    const result = await canister.initializeProposal(proposalId);
    console.log('ICP canister response:', result);
    
    if ('ok' in result) {
      console.log('Proposal initialized successfully:', result.ok);
      return result.ok;
    } else {
      const errorMsg = result.err || 'Unknown error from ICP canister';
      console.error('ICP canister returned error:', errorMsg);
      throw new Error(errorMsg);
    }
  } catch (error: any) {
    console.error('Error initializing proposal on ICP:', error);
    console.error('Error type:', error?.constructor?.name);
    console.error('Error details:', {
      message: error?.message,
      stack: error?.stack,
      name: error?.name,
      cause: error?.cause,
      code: error?.code
    });
    
    // Provide more helpful error messages
    if (error?.message?.includes('fetch')) {
      throw new Error(`Network error connecting to ICP canister. Make sure:\n1. ICP replica is running (dfx start)\n2. VITE_IC_HOST is set to http://127.0.0.1:4943 for local dev\n3. No CORS issues\n\nOriginal error: ${error.message}`);
    }
    
    throw new Error(`Failed to initialize proposal on ICP: ${error.message || error}`);
  }
}

/**
 * Get current Merkle root for a proposal
 */
export async function getMerkleRootFromICP(
  proposalId: string
): Promise<Uint8Array | null> {
  const canister = await getICPCanister();
  
  if (!canister) {
    return null;
  }
  
  try {
    return await canister.getMerkleRoot(proposalId);
  } catch (error) {
    console.error('Error getting Merkle root from ICP:', error);
    return null;
  }
}
