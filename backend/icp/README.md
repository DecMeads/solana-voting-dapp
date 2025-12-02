# ICP Voting Canister

ICP canister for managing Merkle trees and orchestrating Arweave storage for the Solana voting dApp.

## Architecture

The canister acts as a **trusted orchestrator** that:
1. Computes Merkle trees from vote data (in batches for efficiency)
2. Pays Bundlr from Proposal Treasury (via Solana transaction signed by canister's keypair)
3. Uploads Merkle tree blobs to Arweave via Bundlr
4. Finalizes proposals on Solana with Merkle root and Arweave URI

**Custody Model**: The canister holds a Solana keypair (via chain-key ECDSA) that is designated as `icp_authority` for each proposal. This allows it to execute `pay_storage_fee` and `finalize_proposal` instructions, but only within the constraints enforced by the Solana program.

## Setup

### Prerequisites

- Install [dfx](https://internetcomputer.org/docs/current/developer-docs/setup/install/): `sh -ci "$(curl -fsSL https://internetcomputer.org/install.sh)"`

### Local Development

```bash
# Start local replica
dfx start --background

# Deploy canister locally
dfx deploy --network local

# Get canister ID
dfx canister id voting_canister

# Test canister
dfx canister call voting_canister health
```

### Mainnet Deployment

```bash
# Make sure you have cycles
dfx wallet --network ic balance

# Deploy
dfx deploy --network ic

# Get canister ID
dfx canister id voting_canister --network ic
```

### Generate TypeScript Types

```bash
# Generate types after deployment
dfx generate voting_canister

# Copy to frontend
cp src/declarations/voting_canister/voting_canister.did.js ../frontend/src/lib/
```

## Environment Variables

Add to frontend `.env`:

```
VITE_ICP_CANISTER_ID=<your-canister-id>
VITE_IC_HOST=https://ic0.app  # or http://localhost:8080 for local
```

## API

- `processVote(proposalId, voter, option)` - Process a vote and return new Merkle root
- `getMerkleRoot(proposalId)` - Get current Merkle root for a proposal
- `getVoteCount(proposalId)` - Get vote count for a proposal
- `verifyVote(proposalId, voter)` - Check if voter has voted
- `orchestrate(proposalId)` - Orchestrate proposal finalization (uploads to ArLocal, returns storage URI)
- `getProposalState(proposalId)` - Get full proposal state (for debugging)
- `health()` - Health check

### Demo Usage

```bash
# Process a vote
dfx canister call voting_canister processVote '("proposal-123", "voter-456", 1)'

# Get Merkle root
dfx canister call voting_canister getMerkleRoot '("proposal-123")'

# Orchestrate (upload to ArLocal)
dfx canister call voting_canister orchestrate '("proposal-123")'

# Check proposal state
dfx canister call voting_canister getProposalState '("proposal-123")'
```

## Testing

### ICP Layer Tests (Isolated)

**File**: `tests/icp-layer.test.ts`

Tests the ICP canister in complete isolation without Solana or Arweave dependencies. All tests use real local ICP replica - no mocking.

**Prerequisites**:
- DFX must be installed and in PATH
- Local ICP replica must be running (`dfx start`)
- Canister must be deployed (`dfx deploy`)

**Coverage**:
- Proposal initialization
- Vote processing (Yes/No votes)
- Double-vote prevention
- Merkle root calculation
- Proposal state queries
- Orchestration (Arweave upload)
- Edge cases (empty proposals, large vote counts, concurrent operations)

**Run**:
```bash
cd backend/icp
npx ts-node tests/icp-layer.test.ts
```

**Test Examples**:
```bash
# Initialize a proposal
dfx canister call voting_canister initializeProposal '("test-proposal-123")'

# Process a vote
dfx canister call voting_canister processVote '("test-proposal-123", "voter-456", 1)'

# Get Merkle root
dfx canister call voting_canister getMerkleRoot '("test-proposal-123")'

# Get proposal state
dfx canister call voting_canister getProposalState '("test-proposal-123")'

# Orchestrate (upload to Arweave)
dfx canister call voting_canister orchestrate '("test-proposal-123")'
```

### Running All Tests

Use the comprehensive test runner from the project root:

```bash
./scripts/test-util/run-all-tests.sh
```

This will run all test suites including ICP layer tests.

## Current State

### ✅ Implemented (Local Stack Ready)
- Vote processing and Merkle root calculation (simplified XOR hash)
- State tracking for `storageUri` and `isFinalized`
- **Real Arweave integration** via HTTPS outcalls to local Arweave node
- HTTP requests to Arweave API (http://localhost:1984)
- Data serialization to JSON format
- Transaction ID generation (deterministic for local testing)
- Comprehensive test suite for isolated ICP layer testing

### ⚠️ Local vs. Production

**Local (Current - ArLocal)**:
- ArLocal: Direct HTTP calls to local Arweave gateway (no transaction signing)
  - Uses [arlocal](https://github.com/textury/arlocal) - lightweight Node.js gateway
  - No Docker required, minimal resource usage
  - Mint/Mine endpoints for instant transaction confirmation
- Transaction IDs: Deterministic hash-based IDs for testing
- Solana: No RPC calls yet (would need HTTPS outcalls)

**Production (Future)**:
- **HTTPS Outcalls**: Query Solana RPC to check proposal status and fetch votes
- **ECDSA Signing**: Sign Solana transactions using chain-key ECDSA (canister's Solana keypair)
- **Bundlr Integration**: Client library for SOL→AR conversion and uploads
- **Arweave Transactions**: Proper transaction signing and submission
- **Batch Merkle Computation**: Efficient SHA256-based Merkle trees for large vote sets
- **Error Handling**: Robust retry logic for network operations

## Notes

- Current Merkle tree implementation is simplified (XOR hash) - needs proper SHA256-based Merkle tree
- Proof validation will be implemented later
- The `orchestrate()` function is a placeholder - full implementation requires ICP's HTTPS outcalls and ECDSA features

