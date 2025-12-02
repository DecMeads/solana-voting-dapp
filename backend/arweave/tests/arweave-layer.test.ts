import Arweave from "arweave";
import { expect } from "chai";

/**
 * Arweave/ArLocal Layer Tests (Isolated)
 * 
 * Tests ArLocal (local Arweave gateway) in isolation.
 * All tests use real ArLocal instance - no mocking.
 * 
 * Prerequisites:
 * - ArLocal must be running on http://localhost:1984
 * - Run: cd backend/arweave && npm run arlocal:start
 * 
 * Run with: npx ts-node backend/arweave/tests/arweave-layer.test.ts
 */

const ARLOCAL_HOST = "localhost";
const ARLOCAL_PORT = 1984;
const ARLOCAL_URL = `http://${ARLOCAL_HOST}:${ARLOCAL_PORT}`;

describe("Arweave/ArLocal Layer - Isolated Tests", () => {
  let arweave: Arweave;
  let wallet: any;
  let walletAddress: string;

  before(async () => {
    // Initialize Arweave client pointing to ArLocal
    arweave = Arweave.init({
      host: ARLOCAL_HOST,
      port: ARLOCAL_PORT,
      protocol: "http",
    });

    // Check if ArLocal is running
    try {
      const info = await arweave.api.get("/info");
      console.log("✅ ArLocal is running:", info);
    } catch (error) {
      throw new Error(
        `ArLocal is not running on ${ARLOCAL_URL}. Start it with: cd backend/arweave && npm run arlocal:start`
      );
    }

    // Generate test wallet
    wallet = await arweave.wallets.generate();
    walletAddress = await arweave.wallets.jwkToAddress(wallet);
    console.log(`✅ Test wallet address: ${walletAddress}`);
  });

  describe("Wallet Operations", () => {
    it("should generate a wallet", async () => {
      const newWallet = await arweave.wallets.generate();
      const address = await arweave.wallets.jwkToAddress(newWallet);
      
      expect(newWallet).to.exist;
      expect(address).to.be.a("string");
      expect(address.length).to.be.greaterThan(0);
    });

    it("should get wallet address from JWK", async () => {
      const address = await arweave.wallets.jwkToAddress(wallet);
      expect(address).to.equal(walletAddress);
    });
  });

  describe("Minting Test AR", () => {
    it("should mint AR to wallet", async () => {
      const mintAmount = "100000000000000000"; // 100 AR in Winston
      
      const response = await arweave.api.get(`/mint/${walletAddress}/${mintAmount}`);
      expect(response.status).to.equal(200);
      
      // Mine a block to ensure balance update (sometimes needed)
      await arweave.api.get("/mine");
      
      const balance = await arweave.wallets.getBalance(walletAddress);
      const balanceAR = arweave.ar.winstonToAr(balance);
      
      expect(parseFloat(balanceAR)).to.be.greaterThan(0);
    });

    it("should allow multiple mints", async () => {
      const initialBalance = await arweave.wallets.getBalance(walletAddress);
      
      const mintAmount = "50000000000000000"; // 50 AR
      await arweave.api.get(`/mint/${walletAddress}/${mintAmount}`);
      await arweave.api.get("/mine");
      
      const newBalance = await arweave.wallets.getBalance(walletAddress);
      expect(parseInt(newBalance)).to.be.greaterThan(parseInt(initialBalance));
    });
  });

  describe("Transaction Creation", () => {
    it("should create a data transaction", async () => {
      // Mint AR first
      await arweave.api.get(`/mint/${walletAddress}/100000000000000000`);
      
      const data = "Hello, Arweave!";
      const tx = await arweave.createTransaction(
        {
          data: data,
        },
        wallet
      );

      expect(tx).to.exist;
      expect(tx.id).to.be.a("string");
    });

    it("should create a transaction with JSON data", async () => {
      await arweave.api.get(`/mint/${walletAddress}/100000000000000000`);
      
      const jsonData = {
        votes: [
          { voter: "voter1", option: 1 },
          { voter: "voter2", option: 0 },
        ],
      };
      
      const tx = await arweave.createTransaction(
        {
          data: JSON.stringify(jsonData),
        },
        wallet
      );

      expect(tx).to.exist;
      expect(tx.id).to.be.a("string");
    });

    it("should sign a transaction", async () => {
      await arweave.api.get(`/mint/${walletAddress}/100000000000000000`);
      
      const tx = await arweave.createTransaction(
        {
          data: "Test data",
        },
        wallet
      );

      await arweave.transactions.sign(tx, wallet);
      
      expect(tx.signature).to.exist;
    });
  });

  describe("Transaction Submission", () => {
    it("should submit a transaction to ArLocal", async () => {
      await arweave.api.get(`/mint/${walletAddress}/100000000000000000`);
      
      const tx = await arweave.createTransaction(
        {
          data: "Test submission",
        },
        wallet
      );
      await arweave.transactions.sign(tx, wallet);

      const response = await arweave.transactions.post(tx);
      
      expect(response.status).to.equal(200);
    });

    it("should mine a block to confirm transaction", async () => {
      await arweave.api.get(`/mint/${walletAddress}/100000000000000000`);
      
      const tx = await arweave.createTransaction(
        {
          data: "Test mining",
        },
        wallet
      );
      await arweave.transactions.sign(tx, wallet);
      await arweave.transactions.post(tx);

      // Mine block
      const mineResponse = await arweave.api.get("/mine");
      
      expect(mineResponse).to.exist;
    });

    it("should retrieve transaction after mining", async () => {
      await arweave.api.get(`/mint/${walletAddress}/100000000000000000`);
      
      const data = "Retrieval test";
      const tx = await arweave.createTransaction(
        {
          data: data,
        },
        wallet
      );
      await arweave.transactions.sign(tx, wallet);
      await arweave.transactions.post(tx);
      await arweave.api.get("/mine");

      const txStatus = await arweave.transactions.getStatus(tx.id);
      expect(txStatus.status).to.equal(200);
    });
  });

  describe("Data Retrieval", () => {
    it("should retrieve transaction data", async () => {
      await arweave.api.get(`/mint/${walletAddress}/100000000000000000`);
      
      const originalData = "Retrieval test data";
      const tx = await arweave.createTransaction(
        {
          data: originalData,
        },
        wallet
      );
      await arweave.transactions.sign(tx, wallet);
      await arweave.transactions.post(tx);
      await arweave.api.get("/mine");

      const retrievedData = await arweave.transactions.getData(tx.id, {
        decode: true,
        string: true,
      });

      expect(retrievedData).to.equal(originalData);
    });

    it("should retrieve JSON data", async () => {
      await arweave.api.get(`/mint/${walletAddress}/100000000000000000`);
      
      const jsonData = {
        votes: [
          { voter: "voter1", option: 1, timestamp: Date.now() },
          { voter: "voter2", option: 0, timestamp: Date.now() },
        ],
      };
      
      const tx = await arweave.createTransaction(
        {
          data: JSON.stringify(jsonData),
        },
        wallet
      );
      await arweave.transactions.sign(tx, wallet);
      await arweave.transactions.post(tx);
      await arweave.api.get("/mine");

      const retrievedData = await arweave.transactions.getData(tx.id, {
        decode: true,
        string: true,
      });
      const parsed = JSON.parse(retrievedData as string);

      expect(parsed.votes).to.be.an("array");
      expect(parsed.votes.length).to.equal(2);
    });
  });

  describe("Vote Data Format", () => {
    it("should store vote data in expected format", async () => {
      await arweave.api.get(`/mint/${walletAddress}/100000000000000000`);
      
      const voteData = {
        votes: [
          { voter: "DzFmfVRbzhHwd8CBnDCxvunJ3AqDk7aM6Ni2XL7q4HCd", option: 1 },
          { voter: "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU", option: 0 },
          { voter: "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM", option: 1 },
        ],
      };
      
      const tx = await arweave.createTransaction(
        {
          data: JSON.stringify(voteData),
        },
        wallet
      );
      await arweave.transactions.sign(tx, wallet);
      await arweave.transactions.post(tx);
      await arweave.api.get("/mine");

      const retrievedData = await arweave.transactions.getData(tx.id, {
        decode: true,
        string: true,
      });
      const parsed = JSON.parse(retrievedData as string);

      expect(parsed.votes).to.be.an("array");
      expect(parsed.votes.length).to.equal(3);
      expect(parsed.votes[0]).to.have.property("voter");
      expect(parsed.votes[0]).to.have.property("option");
    });

    it("should generate ar:// URI format", () => {
      const txId = "test_transaction_id_12345";
      const uri = `ar://${txId}`;
      
      expect(uri).to.equal("ar://test_transaction_id_12345");
      expect(uri.startsWith("ar://")).to.be.true;
    });
  });

  describe("Edge Cases", () => {
    it("should handle large data transactions", async () => {
      await arweave.api.get(`/mint/${walletAddress}/100000000000000000`);
      
      // Create large JSON with many votes
      const votes = Array.from({ length: 100 }, (_, i) => ({
        voter: `voter${i}`,
        option: i % 2,
        timestamp: Date.now() + i,
      }));
      
      const largeData = { votes };
      const tx = await arweave.createTransaction(
        {
          data: JSON.stringify(largeData),
        },
        wallet
      );
      await arweave.transactions.sign(tx, wallet);
      await arweave.transactions.post(tx);
      await arweave.api.get("/mine");

      const retrievedData = await arweave.transactions.getData(tx.id, {
        decode: true,
        string: true,
      });
      const parsed = JSON.parse(retrievedData as string);

      expect(parsed.votes.length).to.equal(100);
    });

    it("should handle empty data validation", async () => {
      await arweave.api.get(`/mint/${walletAddress}/100000000000000000`);
      
      try {
        await arweave.createTransaction(
          {
            data: "",
          },
          wallet
        );
        // Should not reach here
        expect.fail("Should have thrown error for empty data");
      } catch (error: any) {
        expect(error.message).to.contain("must have a 'data' value");
      }
    });
  });
});

// Run tests if executed directly
if (require.main === module) {
  try {
    const Mocha = require("mocha");
    const mocha = new Mocha({
      timeout: 30000,
      reporter: "spec",
    });

    mocha.addFile(__filename);
    mocha.run((failures: number) => {
      process.exit(failures ? 1 : 0);
    });
  } catch (error) {
    console.error("Error running tests. Make sure mocha is installed:");
    console.error("  npm install --save-dev mocha chai @types/mocha @types/chai");
    process.exit(1);
  }
}

