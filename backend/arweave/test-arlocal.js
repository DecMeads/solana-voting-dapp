#!/usr/bin/env node
/**
 * Test script to verify ArLocal setup
 * Tests: mint AR, create transaction, mine block
 */

const ArLocal = require("arlocal").default || require("arlocal");
const Arweave = require("arweave");

async function testArLocal() {
  console.log("🧪 Testing ArLocal integration...\n");

  // Start ArLocal
  console.log("1. Starting ArLocal...");
  const arLocal = new ArLocal(1984, false);
  await arLocal.start();
  console.log("   ✅ ArLocal started on http://localhost:1984\n");

  // Initialize Arweave client
  console.log("2. Initializing Arweave client...");
  const arweave = Arweave.init({
    host: "localhost",
    port: 1984,
    protocol: "http",
  });
  console.log("   ✅ Arweave client initialized\n");

  // Generate test wallet
  console.log("3. Generating test wallet...");
  const wallet = await arweave.wallets.generate();
  const address = await arweave.wallets.jwkToAddress(wallet);
  console.log(`   ✅ Wallet address: ${address}\n`);

  // Mint test AR
  console.log("4. Minting test AR (100 AR)...");
  const mintAmount = "100000000000000000"; // 100 AR in Winston
  await arweave.api.get(`/mint/${address}/${mintAmount}`);
  const balance = await arweave.wallets.getBalance(address);
  console.log(`   ✅ Balance: ${arweave.ar.winstonToAr(balance)} AR\n`);

  // Create a test transaction
  console.log("5. Creating test transaction...");
  const tx = await arweave.createTransaction(
    {
      data: "Hello, ArLocal!",
    },
    wallet
  );
  await arweave.transactions.sign(tx, wallet);
  console.log(`   ✅ Transaction created: ${tx.id}\n`);

  // Submit transaction
  console.log("6. Submitting transaction...");
  await arweave.transactions.post(tx);
  console.log("   ✅ Transaction submitted\n");

  // Mine block to confirm
  console.log("7. Mining block to confirm transaction...");
  await arweave.api.get("/mine");
  console.log("   ✅ Block mined\n");

  // Verify transaction
  console.log("8. Verifying transaction...");
  const txStatus = await arweave.transactions.getStatus(tx.id);
  console.log(`   ✅ Transaction status: ${txStatus.status}\n`);

  // Retrieve data
  console.log("9. Retrieving transaction data...");
  const data = await arweave.transactions.getData(tx.id, {
    decode: true,
    string: true,
  });
  console.log(`   ✅ Data: "${data}"\n`);

  // Stop ArLocal
  console.log("10. Stopping ArLocal...");
  await arLocal.stop();
  console.log("   ✅ ArLocal stopped\n");

  console.log("🎉 All tests passed! ArLocal is working correctly.");
}

testArLocal().catch((error) => {
  console.error("❌ Test failed:", error);
  process.exit(1);
});

