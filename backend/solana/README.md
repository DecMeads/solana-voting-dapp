# Solana Voting Program

Anchor-based Solana program implementing decentralized voting with Merkle tree architecture.

## Structure

- `programs/voting/src/lib.rs` - Main program logic
- `tests/` - Test suites
  - `voting.ts` - Original Anchor tests
  - `solana-layer.test.ts` - Isolated Solana layer tests
  - `integration.test.ts` - Full stack integration tests
- `Anchor.toml` - Anchor configuration

## Development

```bash
# Build
anchor build

# Deploy to localnet
anchor deploy

# Run all tests
anchor test

# Run specific test suite
anchor test tests/solana-layer.test.ts
anchor test tests/integration.test.ts
```

## Program Instructions

- `create_proposal` - Initialize a new voting proposal (creates proposal account and treasury)
- `pay_storage_fee` - Allows ICP authority to transfer SOL from proposal treasury to Bundlr
- `finalize_proposal` - Allows ICP authority to set final Merkle root and Arweave URI

## Architecture

- **All votes processed by ICP canister**: Votes are sent directly to the ICP canister, which computes Merkle trees
- **Solana stores only Merkle root**: The `voter_root` field stores the 32-byte Merkle root hash
- **Finalization**: ICP canister orchestrates Arweave upload and calls `finalize_proposal` to commit the root and URI to Solana

## Testing

### Test Suites

The Solana program includes comprehensive test suites that test the program in isolation and as part of the full stack:

#### 1. Solana Layer Tests (Isolated)

**File**: `tests/solana-layer.test.ts`

Tests the Solana program in complete isolation without ICP or Arweave dependencies. All tests use real localnet transactions - no mocking.

**Coverage**:
- Proposal creation with various configurations
- Treasury funding and management
- Storage fee payments
- Proposal finalization
- Authorization checks
- Edge cases (empty treasury, large funding, long strings)

**Run**:
```bash
anchor test tests/solana-layer.test.ts --skip-local-validator
```

#### 2. Integration Tests (Full Stack)

**File**: `tests/integration.test.ts`

Tests the complete flow across all layers:
1. Solana: Create proposal
2. ICP: Initialize proposal and process votes
3. ICP: Orchestrate (upload to Arweave)
4. Solana: Finalize proposal

**Prerequisites**:
- Solana validator running on localnet
- ICP replica running (`dfx start`)
- ArLocal running on http://localhost:1984
- All services deployed

**Run**:
```bash
anchor test tests/integration.test.ts --skip-local-validator
```

#### 3. Original Anchor Tests

**File**: `tests/voting.ts`

Original test suite covering basic functionality:
- Proposal creation
- Voting
- Double-vote prevention
- Multiple voters

**Run**:
```bash
anchor test tests/voting.ts
```

### Running All Tests

Use the comprehensive test runner from the project root:

```bash
./scripts/test-util/run-all-tests.sh
```

This will:
1. Check all prerequisites (Solana, ICP, ArLocal)
2. Run Solana layer tests
3. Run ICP layer tests
4. Run Arweave layer tests
5. Run integration tests
6. Run original Anchor tests
7. Provide a summary report

### Test Environment Setup

Before running tests, ensure:

1. **Solana Validator** is running:
   ```bash
   solana-test-validator
   ```

2. **Program is deployed**:
   ```bash
   anchor deploy
   ```

3. **Environment variables** are set (if needed):
   ```bash
   export ANCHOR_PROVIDER_URL=http://localhost:8899
   export ANCHOR_WALLET=~/.config/solana/voting-key-1.json
   ```

### Test Best Practices

- All tests use **real localnet transactions** - no mocking
- Tests are **isolated** - each test cleans up after itself
- Tests verify **both success and failure cases**
- Tests check **authorization and access control**
- Integration tests verify **data consistency across layers**

