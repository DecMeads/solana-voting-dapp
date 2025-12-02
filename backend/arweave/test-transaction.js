#!/usr/bin/env node
/**
 * Helper script to create and test Arweave transactions
 * Called from deploy-arlocal.sh
 */

const Arweave = require('arweave');

const ARLOCAL_HOST = "localhost";
const ARLOCAL_PORT = 1984;

async function createTestTransaction() {
  try {
    // Initialize Arweave client
    const arweave = Arweave.init({
      host: ARLOCAL_HOST,
      port: ARLOCAL_PORT,
      protocol: "http",
    });

    // Generate test wallet
    const wallet = await arweave.wallets.generate();
    const address = await arweave.wallets.jwkToAddress(wallet);

    // Mint test AR
    const mintAmount = "100000000000000000"; // 100 AR
    await arweave.api.get(`/mint/${address}/${mintAmount}`);
    const balance = await arweave.wallets.getBalance(address);
    const balanceAR = arweave.ar.winstonToAr(balance);

    // Create test data
    const timestamp = Date.now();
    const testData = {
      test: "data",
      timestamp: timestamp,
      message: "ArLocal integration test"
    };
    const testDataJSON = JSON.stringify(testData);

    // Create transaction
    const tx = await arweave.createTransaction(
      {
        data: testDataJSON,
      },
      wallet
    );

    // Sign transaction
    await arweave.transactions.sign(tx, wallet);

    // Submit transaction
    const submitResponse = await arweave.transactions.post(tx);
    
    if (submitResponse.status !== 200) {
      throw new Error(`Transaction submission failed: ${submitResponse.status} ${submitResponse.statusText}`);
    }

    // Mine block
    await arweave.api.get("/mine");

    // Wait a moment for confirmation
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Verify transaction
    const txStatus = await arweave.transactions.getStatus(tx.id);
    const retrievedData = await arweave.transactions.getData(tx.id, {
      decode: true,
      string: true,
    });

    // Output results as JSON for bash script to parse
    console.log(JSON.stringify({
      success: true,
      txId: tx.id,
      walletAddress: address,
      balance: balanceAR,
      dataSize: tx.data_size,
      status: txStatus.status,
      retrievedData: retrievedData,
      testData: testDataJSON
    }));

  } catch (error) {
    console.error(JSON.stringify({
      success: false,
      error: error.message,
      stack: error.stack
    }));
    process.exit(1);
  }
}

createTestTransaction();

