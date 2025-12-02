# Backend Architecture

The backend consists of three primary components working in tandem: a **Solana Program** for high-speed transactions and on-chain state, an **Internet Computer (ICP) Canister** for scalable data processing and orchestration, and **ArLocal** for local Arweave testing.

## Structure

```
backend/
├── solana/          # Solana Anchor Program
│   ├── programs/
│   ├── tests/
│   └── README.md
├── icp/             # ICP Motoko Canister
│   ├── src/
│   ├── dfx.json
│   └── README.md
└── arweave/         # ArLocal Setup (Local Arweave Gateway)
    ├── package.json
    ├── start-arlocal.sh
    ├── stop-arlocal.sh
    ├── test-arlocal.js
    └── README.md
```

## Components

### 1. Solana Program (`solana/`)

Built with **Anchor Framework**, handles core governance logic, proposal creation, and stores only Merkle roots on-chain. All vote processing is handled by the ICP canister.

See `solana/README.md` for details.

### 2. ICP Canister (`icp/`)

Written in **Motoko**, acts as the primary vote processor and orchestrator. Handles all vote processing, Merkle tree construction in real-time, and orchestrates ArLocal/Arweave uploads for finalization.

See `icp/README.md` for details.

### 3. ArLocal (`arweave/`)

Node.js-based local Arweave gateway for testing. Provides Arweave-compatible API without requiring Docker or real AR tokens.

See `arweave/README.md` for details.

## Integration Flow

1. **Proposal Creation**: 
   - Frontend creates proposal on Solana (stores metadata, treasury, ICP authority)
   - Frontend initializes proposal on ICP canister (creates empty state)

2. **Voting**: 
   - All votes are sent directly to ICP canister via `processVote()`
   - ICP computes Merkle tree incrementally with each vote
   - Merkle root updates in real-time and can be queried

3. **Finalization**: 
   - When proposal closes, ICP orchestrates:
     a. Computes final Merkle root from all votes
     b. Serializes all vote data to JSON
     c. Mint test AR to wallet (ArLocal: `GET /mint/{address}/{amount}`)
     d. Upload vote data to ArLocal (`POST /tx`)
     e. Mine block to confirm (`GET /mine`)
     f. Generate storage URI (`ar://{txid}`)
     g. Finalize on Solana with root and URI (via `finalize_proposal` instruction)

## Quick Start

See root `README.md` for full deployment instructions using `scripts/deployment/deploy-all.sh`.
