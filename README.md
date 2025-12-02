# Decentralized Voting DApp

A **fully on-chain, self-custodial** voting application that uses **Solana**, **ICP (Internet Computer)**, and **Arweave** to create verifiable, trustless proofs of votes. All votes are cryptographically verifiable through Merkle trees, with permanent storage on Arweave and on-chain commitment on Solana.

## Project Overview

This full-stack Web3 application demonstrates **trustless, verifiable governance voting** with infinite scalability. Every vote is:
- **Verifiable**: Merkle tree proofs allow anyone to verify vote integrity
- **Trustless**: No trusted third parties; all logic enforced by smart contracts
- **Self-Custodial**: Users control their own funds; treasury payments are program-enforced
- **On-Chain**: Merkle roots committed to Solana blockchain for permanent verification
- **Permanently Stored**: Full vote data archived on Arweave (pay once, store forever)

### Core Principles

1. **Verifiable Proofs**: Every vote generates a Merkle tree proof that can be independently verified
2. **Self-Custody**: Users fund proposals; treasury payments are program-controlled, not custodial
3. **On-Chain Verification**: Merkle roots stored on Solana provide immutable proof of vote integrity
4. **Permanent Storage**: Full vote data archived on Arweave for complete transparency
5. **Trustless Architecture**: No single entity controls the system; all rules enforced by smart contracts

## Architecture

### Merkle Tree Voting System

All votes are processed through the ICP canister, which computes Merkle trees for efficient verification:

| Component | Storage | Cost | Query Speed |
|-----------|---------|------|-------------|
| Solana | Merkle root only (`[u8; 32]`) | Transaction fee | 1 RPC call |
| ICP Canister | All vote data (in-memory) | Negligible cycles | Real-time |
| Arweave | Permanent vote archive | One-time payment | HTTP request |

**Trustless Voting Flow:**

1.  **Proposal Creation** (Self-Custodial Funding):
    - Creator pays a one-time fee (0.01 SOL) to fund the **Proposal Treasury** (program-controlled PDA)
    - Creator specifies an **ICP Authority** address (the ICP canister's Solana keypair)
    - Treasury funds are locked in a program-controlled account; only the ICP authority can spend them for storage
    - Proposal is initialized on both Solana (on-chain) and ICP canister (for vote processing)

2.  **Voting** (Verifiable Merkle Proofs):
    - All votes are sent directly to the **ICP Canister** via `processVote()`
    - ICP computes a **Merkle Tree** incrementally with each vote
    - Each vote generates a **cryptographic proof** that can be independently verified
    - Merkle root updates in real-time and can be queried at any time
    - **No votes stored on Solana** - only the final Merkle root is committed on-chain

3.  **Finalization** (On-Chain Commitment + Permanent Storage):
    - When proposal closes, ICP orchestrates finalization:
      a. Computes final Merkle root from all votes (verifiable proof)
      b. Serializes all vote data to JSON (complete transparency)
      c. **Program-enforced payment**: Pays Bundlr from Proposal Treasury (via `pay_storage_fee` - only ICP authority can call)
      d. Uploads vote data to Arweave via Bundlr (permanent storage)
      e. **On-chain commitment**: Finalizes proposal on Solana with Merkle root and Arweave URI (via `finalize_proposal`)
    - **Solana stores**: Merkle Root (`voter_root` - 32 bytes) and storage URI (`ar://<txid>`) - **immutable on-chain proof**
    - **Arweave stores**: Complete vote data - **permanent archive for verification**

## Tech Stack

### Backend
- **Solana Program (Rust/Anchor)**: Manages proposals, treasuries, and enforces custody rules for Arweave payments. Stores only Merkle roots on-chain.
- **ICP Canister (Motoko)**: Handles all vote processing, Merkle tree construction, orchestrates Bundlr payments, and Arweave uploads.

### Frontend
- **React 18 / TypeScript / Vite**: Fast, type-safe UI.
- **Solana Wallet Adapter**: Connection for Phantom, Solflare, etc.
- **Anchor Client**: Interactions with Solana program.

## Project Structure

```
solana-voting-dapp/
├── backend/
│   ├── solana/              # Solana Anchor Program
│   │   ├── programs/        # Rust/Anchor program source
│   │   ├── tests/           # Program tests
│   │   └── README.md
│   ├── icp/                 # ICP Motoko Canister
│   │   ├── src/             # Motoko source code
│   │   ├── dfx.json         # DFX configuration
│   │   └── README.md
│   ├── arweave/             # ArLocal Setup (Local Arweave Gateway)
│   │   ├── package.json     # ArLocal dependencies
│   │   ├── start-arlocal.sh  # Start script
│   │   ├── stop-arlocal.sh  # Stop script
│   │   ├── test-arlocal.js  # Test script
│   │   └── README.md
│   └── README.md            # Backend overview
├── frontend/                # React Application
│   ├── src/                 # React source code
│   └── README.md            # Frontend docs
├── scripts/                 # Test & deployment scripts
│   ├── deploy-all.sh        # Full stack deployment
│   └── undeploy.sh          # Stop all services
└── README.md                # This file
```

## Quick Start

### Prerequisites
- Node.js 18+ & npm (for ArLocal)
- Rust 1.70+ & Solana CLI
- Anchor Framework
- DFX (Internet Computer SDK)

### Setup & Deploy

Use the unified deployment script to set up the local environment:

```bash
chmod +x scripts/deployment/deploy-all.sh
./scripts/deployment/deploy-all.sh
```

This will:
1. Install and start ArLocal (lightweight local Arweave gateway) using [arlocal](https://github.com/textury/arlocal).
2. Start a local Solana validator.
3. Build and deploy the Solana program.
4. Start a local ICP replica and deploy the canister.
5. Configure the frontend with the new addresses.

### Run Frontend

```bash
cd frontend
npm run dev
```

Open `http://localhost:5173` to start voting.

## Testing

The project includes a comprehensive test suite covering all layers (Solana, ICP, Arweave) in isolation and integration.

To run the full test suite:
```bash
./scripts/test-util/run-all-tests.sh
```

For a detailed log of a successful test execution, see [TESTS.md](TESTS.md).

### Isolated Tests
- **Solana**: `cd backend/solana && anchor test`
- **ICP**: `cd backend/icp && npm test`
- **Arweave**: `cd backend/arweave && npm test`

### Integration Tests
- **Full Stack**: `cd backend/solana && anchor test tests/integration.test.ts`

## Deployment

### Full Stack Deployment

The application runs a **complete decentralized stack** locally for end-to-end testing:

**Deployment Flow**: The `deploy-all.sh` script orchestrates three independent services:
1. **ArLocal** runs as a lightweight Node.js process using [arlocal](https://github.com/textury/arlocal), exposing an Arweave-compatible HTTP API on port 1984.
2. **Solana** starts a local validator on port 8899 where the voting program is deployed.
3. **ICP** runs a local replica on port 8080 hosting the voting canister.

## Cost Analysis (Self-Funded by Users)

- **Proposal Creation**: ~0.01 SOL (Rent + ICP fee) - **paid by proposal creator**
- **Voting**:
  - Transaction fee only (~0.000005 SOL) - **paid by each voter**
  - Negligible ICP cycles for Merkle tree computation
- **Storage** (Program-Controlled Treasury):
  - **On-chain (Solana)**: Only Merkle root stored (32 bytes) - minimal rent
  - **Arweave**: One-time payment from **Proposal Treasury** (funded by creator) to Bundlr
  - **Arweave**: Pay once, store forever (no recurring fees)
  - **All payments are program-enforced** - no custodial wallets, fully self-custodial

## License

MIT
