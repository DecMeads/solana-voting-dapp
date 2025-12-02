# Arweave Integration (ArLocal)

This directory contains the ArLocal setup for local Arweave testing. ArLocal is a lightweight Node.js-based gateway that simulates the Arweave network locally.

## Why ArLocal?

- **Lightweight**: No Docker required, minimal resource usage
- **Fast**: Instant transaction confirmation via `/mine` endpoint
- **Simple**: No real AR tokens needed, mint test AR on demand
- **Compatible**: Uses real Arweave API endpoints
- **Resettable**: Clean state on each restart (perfect for testing)

## Setup

### Installation

ArLocal is automatically installed when you run `./scripts/deployment/deploy-all.sh`, or manually:

```bash
npm install
```

### Starting ArLocal

**Option 1: Via deployment script (recommended)**
```bash
./scripts/deployment/deploy-all.sh
```

**Option 2: Manual start**
```bash
# Background mode
./start-arlocal.sh

# Or foreground mode
npm run arlocal:start
```

**Option 3: Programmatic (for tests)**
```javascript
const ArLocal = require("arlocal");
const arLocal = new ArLocal(1984, false);
await arLocal.start();
// ... your code ...
await arLocal.stop();
```

### Stopping ArLocal

```bash
./stop-arlocal.sh
# or
npm run arlocal:stop
```

## API Endpoints

ArLocal exposes the standard Arweave HTTP API:

- **Info**: `GET http://localhost:1984/info`
- **Mint AR**: `GET http://localhost:1984/mint/{address}/{amount}` (Winston units)
- **Mine Block**: `GET http://localhost:1984/mine`
- **Submit Transaction**: `POST http://localhost:1984/tx`
- **Get Transaction**: `GET http://localhost:1984/tx/{id}`
- **Get Transaction Data**: `GET http://localhost:1984/{id}`

## Usage in This Project

### ICP Canister Integration

The ICP canister makes HTTP calls to ArLocal:

1. **Mint test AR** to a wallet address (`/mint/{address}/{amount}`)
2. **Submit transaction** with vote data (`POST /tx`)
3. **Mine block** to confirm transaction (`GET /mine`)
4. **Return transaction ID** as storage URI

See `../icp/src/voting_canister/main.mo` for implementation.

### Testing

#### Quick Test

Run the test script to verify ArLocal setup:

```bash
npm run test:arlocal
```

This will:
- Start ArLocal
- Generate a test wallet
- Mint test AR
- Create and submit a transaction
- Mine a block
- Verify the transaction

#### Comprehensive Arweave Layer Tests

**File**: `tests/arweave-layer.test.ts`

Tests ArLocal (local Arweave gateway) in complete isolation. All tests use real ArLocal instance - no mocking.

**Prerequisites**:
- ArLocal must be running on http://localhost:1984
- Run: `npm run arlocal:start` or `./start-arlocal.sh`

**Coverage**:
- Wallet operations (generation, address derivation)
- Minting test AR
- Transaction creation and signing
- Transaction submission
- Block mining
- Data retrieval
- Vote data format validation
- Edge cases (large data, empty data)

**Run**:
```bash
cd backend/arweave
npx ts-node tests/arweave-layer.test.ts
```

**Test Examples**:
```javascript
const Arweave = require("arweave");
const arweave = Arweave.init({
  host: "localhost",
  port: 1984,
  protocol: "http",
});

// Generate wallet
const wallet = await arweave.wallets.generate();
const address = await arweave.wallets.jwkToAddress(wallet);

// Mint test AR
await arweave.api.get(`/mint/${address}/100000000000000000`);

// Create and submit transaction
const tx = await arweave.createTransaction({ data: "Hello!" }, wallet);
await arweave.transactions.sign(tx, wallet);
await arweave.transactions.post(tx);

// Mine block
await arweave.api.get("/mine");

// Retrieve data
const data = await arweave.transactions.getData(tx.id, { decode: true, string: true });
```

#### Running All Tests

Use the comprehensive test runner from the project root:

```bash
./scripts/test-util/run-all-tests.sh
```

This will run all test suites including Arweave layer tests.

## Workflow Example

```javascript
const Arweave = require("arweave");

// Initialize client
const arweave = Arweave.init({
  host: "localhost",
  port: 1984,
  protocol: "http",
});

// Generate wallet
const wallet = await arweave.wallets.generate();
const address = await arweave.wallets.jwkToAddress(wallet);

// Mint test AR (100 AR)
await arweave.api.get(`/mint/${address}/100000000000000000`);

// Create transaction
const tx = await arweave.createTransaction({ data: "Hello!" }, wallet);
await arweave.transactions.sign(tx, wallet);

// Submit
await arweave.transactions.post(tx);

// Mine to confirm
await arweave.api.get("/mine");

// Verify
const status = await arweave.transactions.getStatus(tx.id);
const data = await arweave.transactions.getData(tx.id, { decode: true, string: true });
```

## Production Migration

When moving to production:

1. **Replace ArLocal** with real Arweave network or Bundlr
2. **Update endpoint**: Change `localhost:1984` to production URL
3. **Implement proper signing**: Use real wallet keys (securely managed)
4. **Handle real economics**: Real AR fees, transaction confirmation times
5. **Add retry logic**: Network failures, rate limits, etc.

## Resources

- [ArLocal GitHub](https://github.com/textury/arlocal)
- [Arweave Docs - ArLocal](https://arweave_docs.ar.io/guides/testing/arlocal.html)
- [Arweave HTTP API](https://docs.arweave.org/developers/server/http-api)

