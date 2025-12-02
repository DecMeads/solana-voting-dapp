# Stress Test Script

This script generates multiple wallets and submits votes to test the voting program under load.

## Prerequisites

1. Make sure you have a funded wallet configured in your Anchor environment
2. The proposal must already exist on-chain
3. **For large tests (100+ votes)**: Use localnet (recommended) or ensure your source wallet has enough SOL

## Network Options

### Option 1: Localnet (Recommended for Stress Testing)

Localnet has no airdrop limits and is perfect for stress testing:

```bash
# Terminal 1: Start local validator
solana-test-validator --reset

# Terminal 2: Update Anchor.toml and deploy program to localnet
# Change cluster from "devnet" to "localnet" in Anchor.toml:
#   [provider]
#   cluster = "localnet"

export ANCHOR_PROVIDER_URL=http://localhost:8899
export ANCHOR_WALLET=~/.config/solana/voting-key-1.json
anchor build
anchor deploy

# Note: After deployment, check the program ID with: anchor keys list
# Update the [programs.localnet] section in Anchor.toml if needed

# Create a proposal on localnet first, then run stress test
npx ts-node scripts/test-util/stress-test.ts <PROPOSAL_ADDRESS> 100 50
```

### Option 2: Devnet (Limited)

Devnet has strict airdrop rate limits. For 50+ votes, the script will automatically:
- Use your source wallet to fund test wallets (instead of airdrops)
- Ensure your source wallet has enough SOL first

```bash
export ANCHOR_PROVIDER_URL=https://api.devnet.solana.com
export ANCHOR_WALLET=~/.config/solana/voting-key-1.json

# Make sure your wallet has enough SOL
solana airdrop 10 $(solana address -k ~/.config/solana/voting-key-1.json)

# Then run the stress test
npx ts-node scripts/test-util/stress-test.ts <PROPOSAL_ADDRESS> 100 50
```

## Usage

```bash
# Basic usage (100 votes, 50% yes, 50% no)
npx ts-node scripts/test-util/stress-test.ts <PROPOSAL_ADDRESS>

# Custom number of votes
npx ts-node scripts/test-util/stress-test.ts <PROPOSAL_ADDRESS> 200

# Custom vote distribution (70% yes, 30% no)
npx ts-node scripts/test-util/stress-test.ts <PROPOSAL_ADDRESS> 200 70
```

## Examples

```bash
# Test with 100 votes, 50/50 split
npx ts-node scripts/test-util/stress-test.ts DzFmfVRbzhHwd8CBnDCxvunJ3AqDk7aM6Ni2XL7q4HCd 100 50

# Test with 500 votes, 60% yes
npx ts-node scripts/test-util/stress-test.ts DzFmfVRbzhHwd8CBnDCxvunJ3AqDk7aM6Ni2XL7q4HCd 500 60
```

## How It Works

1. **Generates wallets**: Creates the specified number of keypairs
2. **Funds wallets**: 
   - On localnet: Uses airdrops (unlimited)
   - On devnet with 50+ votes: Transfers from source wallet (avoids rate limits)
   - On devnet with <50 votes: Uses airdrops (may hit rate limits)
3. **Submits votes**: Randomly distributes Yes (1) and No (0) votes based on the percentage
4. **Shows results**: Displays success/failure counts and sample transaction links

## Notes

- The script processes votes in batches of 10 to avoid rate limiting
- **For 50+ votes on devnet**: The script automatically uses source wallet funding instead of airdrops
- Each wallet gets 0.1 SOL which is enough for many transactions
- Failed votes are logged but don't stop the script
- **Localnet is recommended** for stress testing with hundreds/thousands of votes

## Environment Setup

Make sure your Anchor environment is configured:

```bash
export ANCHOR_PROVIDER_URL=https://api.devnet.solana.com
export ANCHOR_WALLET=~/.config/solana/voting-key-1.json
```

Or set these in your `.env` file if using dotenv.

## Utility Scripts

### List All Proposals

List all proposals on the contract:

```bash
npx ts-node scripts/test-util/list-proposals.ts
```

### Get Proposal Details

Get detailed information about a specific proposal:

```bash
npx ts-node scripts/test-util/get-proposal.ts <PROPOSAL_ADDRESS>
```

Example:
```bash
npx ts-node scripts/test-util/get-proposal.ts J9V1hKDh2ZDGAE2nDvjLNAFRBs6ThTffZGbXTM5cBWyP
```

### List Votes for a Proposal

List all votes for a specific proposal:

```bash
npx ts-node scripts/test-util/list-votes.ts <PROPOSAL_ADDRESS>
```

Example:
```bash
npx ts-node scripts/test-util/list-votes.ts J9V1hKDh2ZDGAE2nDvjLNAFRBs6ThTffZGbXTM5cBWyP
```

### Contract Statistics

Get overall contract statistics:

```bash
npx ts-node scripts/test-util/contract-stats.ts
```

This shows:
- Total proposals
- Total votes
- Vote breakdown per proposal
- Unique voters
- Program account info
