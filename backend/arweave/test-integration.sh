#!/bin/bash
# Comprehensive Arweave Integration Test
# Shows how Arweave stores voting data and integrates with the system

set -e

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m'

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
ARWEAVE_DIR="$SCRIPT_DIR"

cd "$ARWEAVE_DIR"

echo -e "${BLUE}═══════════════════════════════════════════════════════════${NC}"
echo -e "${BLUE}🧪 Arweave Integration Test - Voting Data Storage${NC}"
echo -e "${BLUE}═══════════════════════════════════════════════════════════${NC}"
echo ""

# Check if ArLocal is running
echo -e "${YELLOW}Step 1: Checking ArLocal status...${NC}"
if ! curl -s http://localhost:1984/info > /dev/null 2>&1; then
    echo -e "${RED}❌ ArLocal is not running${NC}"
    echo "   Please start it first: ./scripts/deployment/deploy-arlocal.sh"
    exit 1
fi

ARLOCAL_INFO=$(curl -s http://localhost:1984/info)
echo -e "${GREEN}✅ ArLocal is running${NC}"
echo -e "${CYAN}   Info: ${ARLOCAL_INFO}${NC}"
echo ""

# Check if Node.js and arweave package are available
echo -e "${YELLOW}Step 2: Checking dependencies...${NC}"
if ! command -v node &> /dev/null; then
    echo -e "${RED}❌ Node.js not found${NC}"
    exit 1
fi

if [ ! -d "node_modules" ]; then
    echo -e "${YELLOW}   Installing dependencies...${NC}"
    npm install
fi
echo -e "${GREEN}✅ Dependencies ready${NC}"
echo ""

# Create comprehensive test script
cat > /tmp/test-arweave-integration.js <<'EOF'
const Arweave = require('arweave');

const ARLOCAL_HOST = "localhost";
const ARLOCAL_PORT = 1984;

async function testArweaveIntegration() {
  console.log('\n📦 Step 3: Initializing Arweave client...');
  const arweave = Arweave.init({
    host: ARLOCAL_HOST,
    port: ARLOCAL_PORT,
    protocol: "http",
  });
  console.log('   ✅ Arweave client initialized');
  console.log(`   📍 Connecting to: http://${ARLOCAL_HOST}:${ARLOCAL_PORT}\n`);

  // Generate wallet
  console.log('👛 Step 4: Generating test wallet...');
  const wallet = await arweave.wallets.generate();
  const walletAddress = await arweave.wallets.jwkToAddress(wallet);
  console.log(`   ✅ Wallet address: ${walletAddress}\n`);

  // Mint AR
  console.log('💰 Step 5: Minting test AR tokens...');
  const mintAmount = "100000000000000000"; // 100 AR
  await arweave.api.get(`/mint/${walletAddress}/${mintAmount}`);
  const balance = await arweave.wallets.getBalance(walletAddress);
  const balanceAR = arweave.ar.winstonToAr(balance);
  console.log(`   ✅ Minted: ${balanceAR} AR`);
  console.log(`   📊 Balance: ${balance} Winston\n`);

  // Simulate voting data (as it would come from ICP canister)
  console.log('🗳️  Step 6: Creating voting data (simulating ICP canister output)...');
  const proposalId = `proposal-${Date.now()}`;
  const voteData = {
    proposalId: proposalId,
    merkleRoot: "0x" + Array.from({length: 32}, () => Math.floor(Math.random() * 256).toString(16).padStart(2, '0')).join(''),
    voteCount: 5,
    createdAt: new Date().toISOString(),
    votes: [
      { voter: "DzFmfVRbzhHwd8CBnDCxvunJ3AqDk7aM6Ni2XL7q4HCd", option: 1, timestamp: Date.now() - 10000 },
      { voter: "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU", option: 0, timestamp: Date.now() - 8000 },
      { voter: "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM", option: 1, timestamp: Date.now() - 6000 },
      { voter: "5Q544fKrFoe6tsEbDfS8utxM6xKXtg2CW87d97TXJSDp", option: 1, timestamp: Date.now() - 4000 },
      { voter: "8xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU", option: 0, timestamp: Date.now() - 2000 },
    ],
    yesVotes: 3,
    noVotes: 2,
    treasuryAddress: "So11111111111111111111111111111111111111112",
    isFinalized: true,
  };

  const voteDataJSON = JSON.stringify(voteData, null, 2);
  console.log('   📄 Vote data structure:');
  console.log('   ' + JSON.stringify(voteData, null, 2).split('\n').join('\n   '));
  console.log(`   📊 Data size: ${voteDataJSON.length} bytes\n`);

  // Create transaction
  console.log('📝 Step 7: Creating Arweave transaction...');
  const tx = await arweave.createTransaction(
    {
      data: voteDataJSON,
    },
    wallet
  );
  console.log(`   ✅ Transaction created`);
  console.log(`   🆔 Transaction ID: ${tx.id}`);
  console.log(`   📏 Transaction size: ${tx.data_size} bytes\n`);

  // Sign transaction
  console.log('✍️  Step 8: Signing transaction...');
  await arweave.transactions.sign(tx, wallet);
  console.log(`   ✅ Transaction signed`);
  console.log(`   🔐 Signature: ${tx.signature.substring(0, 64)}...\n`);

  // Submit transaction
  console.log('📤 Step 9: Submitting transaction to ArLocal...');
  const submitResponse = await arweave.transactions.post(tx);
  console.log(`   ✅ Transaction submitted`);
  console.log(`   📡 Response status: ${submitResponse.status}`);
  console.log(`   📋 Response: ${JSON.stringify(submitResponse.statusText || 'OK')}\n`);

  // Mine block
  console.log('⛏️  Step 10: Mining block to confirm transaction...');
  const mineResponse = await arweave.api.get("/mine");
  console.log(`   ✅ Block mined`);
  console.log(`   📦 Block info: ${JSON.stringify(mineResponse)}\n`);

  // Wait a moment for transaction to be confirmed
  await new Promise(resolve => setTimeout(resolve, 1000));

  // Verify transaction
  console.log('🔍 Step 11: Verifying transaction on Arweave...');
  const txStatus = await arweave.transactions.getStatus(tx.id);
  console.log(`   ✅ Transaction status: ${txStatus.status}`);
  console.log(`   📊 Status details: ${JSON.stringify(txStatus, null, 2).split('\n').join('\n   ')}\n`);

  // Retrieve transaction data
  console.log('📥 Step 12: Retrieving stored data from Arweave...');
  const retrievedData = await arweave.transactions.getData(tx.id, {
    decode: true,
    string: true,
  });
  const parsedData = JSON.parse(retrievedData);
  console.log(`   ✅ Data retrieved successfully`);
  console.log(`   📄 Retrieved data:`);
  console.log('   ' + JSON.stringify(parsedData, null, 2).split('\n').join('\n   '));
  console.log(`   ✅ Data matches: ${JSON.stringify(parsedData) === JSON.stringify(voteData)}\n`);

  // Generate Arweave URI (as used in the system)
  console.log('🔗 Step 13: Generating Arweave URI (as stored on Solana)...');
  const arweaveURI = `ar://${tx.id}`;
  console.log(`   ✅ Arweave URI: ${arweaveURI}`);
  console.log(`   📝 This URI would be stored on Solana in the proposal account`);
  console.log(`   🌐 Access via: http://localhost:1984/tx/${tx.id}\n`);

  // Show integration flow
  console.log('🔄 Step 14: Integration Flow Summary...');
  console.log('   ┌─────────────────────────────────────────────────────────┐');
  console.log('   │ 1. ICP Canister processes votes → builds Merkle tree     │');
  console.log('   │ 2. ICP serializes all vote data to JSON                │');
  console.log('   │ 3. ICP uploads JSON to Arweave (via Bundlr)            │');
  console.log('   │ 4. Arweave returns transaction ID                      │');
  console.log('   │ 5. ICP generates URI: ar://<txid>                       │');
  console.log('   │ 6. Solana stores: Merkle root + ar:// URI               │');
  console.log('   │ 7. Anyone can verify by:                                │');
  console.log('   │    - Check Merkle root on Solana                        │');
  console.log('   │    - Download full data from Arweave                     │');
  console.log('   │    - Verify Merkle tree matches stored root             │');
  console.log('   └─────────────────────────────────────────────────────────┘\n');

  // Final summary
  console.log('═══════════════════════════════════════════════════════════');
  console.log('✅ Arweave Integration Test Complete!');
  console.log('═══════════════════════════════════════════════════════════');
  console.log(`\n📊 Test Results:`);
  console.log(`   Transaction ID: ${tx.id}`);
  console.log(`   Arweave URI: ${arweaveURI}`);
  console.log(`   Data Size: ${voteDataJSON.length} bytes`);
  console.log(`   Votes Stored: ${voteData.votes.length}`);
  console.log(`   Merkle Root: ${voteData.merkleRoot}`);
  console.log(`\n🌐 Access your data:`);
  console.log(`   ArLocal API: http://localhost:1984`);
  console.log(`   Transaction: http://localhost:1984/tx/${tx.id}`);
  console.log(`   Arweave URI: ${arweaveURI}\n`);
}

testArweaveIntegration().catch((error) => {
  console.error('❌ Test failed:', error);
  process.exit(1);
});
EOF

echo -e "${YELLOW}Running comprehensive Arweave integration test...${NC}"
echo ""

node /tmp/test-arweave-integration.js

# Cleanup
rm -f /tmp/test-arweave-integration.js

echo -e "${GREEN}✅ Test script completed${NC}"

