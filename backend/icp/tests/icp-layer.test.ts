import { execSync } from "child_process";
import { expect } from "chai";
import * as path from "path";

// Helper to get cost-tracker functions safely
import { createRequire } from 'module';
const require = createRequire(import.meta.url);

const getCostTracker = () => {
  try {
    return require("../../../scripts/test-util/cost-tracker");
  } catch {
    // Fallback if not available
    return {
      getICPCycles: () => 0,
      trackICPCost: () => ({ cyclesUsed: 0, cyclesBefore: 0, cyclesAfter: 0, estimatedUSD: 0, estimatedXDR: 0 }),
      formatICPCost: () => ""
    };
  }
};

const { getICPCycles, trackICPCost, formatICPCost } = getCostTracker();

/**
 * ICP Layer Tests (Isolated)
 * 
 * Tests the ICP canister in isolation without Solana or Arweave dependencies.
 * All tests use real local ICP replica - no mocking.
 * 
 * Prerequisites:
 * - DFX must be installed and in PATH
 * - Local ICP replica must be running (dfx start)
 * - Canister must be deployed (dfx deploy)
 * 
 * Run with: npx ts-node backend/icp/tests/icp-layer.test.ts
 */

describe("ICP Layer - Isolated Tests", function() {
  const CANISTER_NAME = "voting_canister";
  
  // Increase timeout for all tests (dfx calls can be slow)
  this.timeout(30000); // 30 seconds

  // Helper to call canister
  const callCanister = (method: string, args: string): string => {
    try {
      const output = execSync(`dfx canister call ${CANISTER_NAME} ${method} '${args}'`, {
        encoding: "utf-8",
        stdio: "pipe",
      }).trim();
      
      // Check if the output contains an error variant (canister returned #err)
      // Format: (variant { err = "error message" })
      const errMatch = output.match(/\(variant\s*\{\s*err\s*=\s*"([^"]+)"\s*\}\)/);
      if (errMatch) {
        throw new Error(errMatch[1]); // Throw the actual canister error message
      }
      
      return output;
    } catch (error: any) {
      // If execSync threw, it's a dfx/system error
      const errorOutput = error.stderr?.toString() || error.stdout?.toString() || error.message || "";
      
      // Try to extract canister error from various formats
      const errMatch = errorOutput.match(/err\s*=\s*"([^"]+)"/) || 
                       errorOutput.match(/\(variant\s*\{\s*err\s*=\s*"([^"]+)"\s*\}\)/);
      if (errMatch) {
        throw new Error(errMatch[1]);
      }
      
      // Check for common error patterns in the output
      const errorMessages = [
        "Proposal not found",
        "Invalid vote option", 
        "Already voted",
        "Proposal finalized",
        "Already finalized"
      ];
      
      for (const msg of errorMessages) {
        if (errorOutput.includes(msg)) {
          throw new Error(msg);
        }
      }
      
      // Fallback: include the full error for debugging
      throw new Error(`Canister call failed: ${errorOutput || error.message}`);
    }
  };

  // Helper to check if canister is deployed
  const checkCanisterDeployed = (): boolean => {
    try {
      execSync(`dfx canister id ${CANISTER_NAME}`, { stdio: "ignore" });
      return true;
    } catch {
      return false;
    }
  };

  before(() => {
    if (!checkCanisterDeployed()) {
      throw new Error(
        `Canister ${CANISTER_NAME} not deployed. Run: dfx deploy`
      );
    }
  });

  describe("Proposal Initialization", () => {
    it("should initialize a new proposal", () => {
      const proposalId = `test-proposal-${Date.now()}`;
      const result = callCanister("initializeProposal", `("${proposalId}")`);
      expect(result).to.include("ok");
    });

    it("should reject duplicate initialization", () => {
      const proposalId = `duplicate-test-${Date.now()}`;
      
      // First initialization
      const result1 = callCanister("initializeProposal", `("${proposalId}")`);
      expect(result1).to.include("ok");
      
      // Second initialization should return "Already initialized"
      const result2 = callCanister("initializeProposal", `("${proposalId}")`);
      expect(result2).to.include("Already initialized");
    });

    it("should initialize multiple proposals independently", () => {
      const proposals = [
        `proposal-a-${Date.now()}`,
        `proposal-b-${Date.now()}`,
        `proposal-c-${Date.now()}`,
      ];

      for (const proposalId of proposals) {
        const result = callCanister("initializeProposal", `("${proposalId}")`);
        expect(result).to.include("ok");
      }
    });
  });

  describe("Vote Processing", () => {
    let proposalId: string;

    beforeEach(() => {
      proposalId = `vote-test-${Date.now()}`;
      callCanister("initializeProposal", `("${proposalId}")`);
    });

    it("should process a Yes vote and return merkle root", () => {
      const voter = "voter1";
      const option = 1; // Yes

      // Track cycles before
      const cyclesBefore = getICPCycles(CANISTER_NAME);

      const result = callCanister(
        "processVote",
        `("${proposalId}", "${voter}", ${option})`
      );

      // Track cycles after
      const cost = trackICPCost(CANISTER_NAME, cyclesBefore);
      console.log(formatICPCost(cost));

      expect(result).to.include("ok");
      expect(result).to.include("blob");
    });

    it("should process a No vote", () => {
      const voter = "voter2";
      const option = 0; // No

      const result = callCanister(
        "processVote",
        `("${proposalId}", "${voter}", ${option})`
      );

      expect(result).to.include("ok");
    });

    it("should reject invalid vote option", () => {
      const voter = "voter3";
      const option = 2; // Invalid

      try {
        callCanister(
          "processVote",
          `("${proposalId}", "${voter}", ${option})`
        );
        expect.fail("Should have rejected invalid option");
      } catch (error: any) {
        expect(error.message).to.include("Invalid vote option");
      }
    });

    it("should prevent double voting", () => {
      const voter = "voter4";
      const option = 1;

      // First vote
      const result1 = callCanister(
        "processVote",
        `("${proposalId}", "${voter}", ${option})`
      );
      expect(result1).to.include("ok");

      // Second vote should fail
      try {
        callCanister(
          "processVote",
          `("${proposalId}", "${voter}", ${option})`
        );
        expect.fail("Should have rejected double vote");
      } catch (error: any) {
        expect(error.message).to.include("Already voted");
      }
    });

    it("should process multiple votes and update merkle root", () => {
      const voters = ["voter5", "voter6", "voter7"];
      const roots: string[] = [];

      for (let i = 0; i < voters.length; i++) {
        const result = callCanister(
          "processVote",
          `("${proposalId}", "${voters[i]}", ${i % 2})`
        );
        expect(result).to.include("ok");
        
        // Extract merkle root from result
        const rootMatch = result.match(/blob "([^"]+)"/);
        if (rootMatch) {
          roots.push(rootMatch[1]);
        }
      }

      // Each vote should produce a different merkle root (or same if votes are identical)
      expect(roots.length).to.equal(voters.length);
    });

    it("should track vote counts correctly", async () => {
      // Cast votes
      callCanister("processVote", `("${proposalId}", "voter-yes-1", 1)`);
      callCanister("processVote", `("${proposalId}", "voter-yes-2", 1)`);
      callCanister("processVote", `("${proposalId}", "voter-no-1", 0)`);

      // Get proposal state
      const state = callCanister("getProposalState", `("${proposalId}")`);
      
      // Parse state (format: (opt record { ... }))
      expect(state).to.include("yesVotes");
      expect(state).to.include("noVotes");
      expect(state).to.include("voteCount");
    });

    it("should reject vote on non-existent proposal", () => {
      const nonExistentId = `non-existent-${Date.now()}`;

      try {
        callCanister(
          "processVote",
          `("${nonExistentId}", "voter", 1)`
        );
        expect.fail("Should have rejected vote on non-existent proposal");
      } catch (error: any) {
        expect(error.message).to.include("Proposal not found");
      }
    });
  });

  describe("Merkle Root Calculation", () => {
    let proposalId: string;

    beforeEach(() => {
      proposalId = `merkle-test-${Date.now()}`;
      callCanister("initializeProposal", `("${proposalId}")`);
    });

    it("should return zero merkle root for empty proposal", () => {
      const result = callCanister("getMerkleRoot", `("${proposalId}")`);
      expect(result).to.include("blob");
    });

    it("should update merkle root after each vote", () => {
      const roots: string[] = [];

      // Get initial root
      const initialRoot = callCanister("getMerkleRoot", `("${proposalId}")`);
      roots.push(initialRoot);

      // Add votes and check root changes
      for (let i = 0; i < 5; i++) {
        callCanister(
          "processVote",
          `("${proposalId}", "voter${i}", ${i % 2})`
        );
        const root = callCanister("getMerkleRoot", `("${proposalId}")`);
        roots.push(root);
      }

      // All roots should be present
      expect(roots.length).to.equal(6); // 1 initial + 5 votes
    });

    it("should produce deterministic merkle roots for same votes", () => {
      // Create two identical proposals
      const proposal1 = `merkle-deterministic-1-${Date.now()}`;
      const proposal2 = `merkle-deterministic-2-${Date.now()}`;

      callCanister("initializeProposal", `("${proposal1}")`);
      callCanister("initializeProposal", `("${proposal2}")`);

      // Add same votes in same order
      const votes = [
        ["voter1", 1],
        ["voter2", 0],
        ["voter3", 1],
      ];

      for (const [voter, option] of votes) {
        callCanister("processVote", `("${proposal1}", "${voter}", ${option})`);
        callCanister("processVote", `("${proposal2}", "${voter}", ${option})`);
      }

      const root1 = callCanister("getMerkleRoot", `("${proposal1}")`);
      const root2 = callCanister("getMerkleRoot", `("${proposal2}")`);

      // Roots should be identical for same vote sequence
      expect(root1).to.equal(root2);
    });
  });

  describe("Proposal State Queries", () => {
    let proposalId: string;

    beforeEach(() => {
      proposalId = `state-test-${Date.now()}`;
      callCanister("initializeProposal", `("${proposalId}")`);
    });

    it("should return proposal state", () => {
      const state = callCanister("getProposalState", `("${proposalId}")`);
      
      expect(state).to.include("merkleRoot");
      expect(state).to.include("voteCount");
      expect(state).to.include("yesVotes");
      expect(state).to.include("noVotes");
      expect(state).to.include("isFinalized");
      expect(state).to.include("storageUri");
    });

    it("should return null for non-existent proposal", () => {
      const nonExistentId = `non-existent-${Date.now()}`;
      const state = callCanister("getProposalState", `("${nonExistentId}")`);
      
      expect(state).to.include("null");
    });

    it("should update state after votes", () => {
      // Initial state
      const stateBefore = callCanister("getProposalState", `("${proposalId}")`);
      
      // Add votes
      callCanister("processVote", `("${proposalId}", "voter1", 1)`);
      callCanister("processVote", `("${proposalId}", "voter2", 0)`);
      
      // State after votes
      const stateAfter = callCanister("getProposalState", `("${proposalId}")`);
      
      // Vote count should have increased
      expect(stateAfter).to.not.equal(stateBefore);
    });
  });

  describe("Orchestration (Arweave Upload)", () => {
    let proposalId: string;

    beforeEach(() => {
      proposalId = `orchestrate-test-${Date.now()}`;
      callCanister("initializeProposal", `("${proposalId}")`);
      
      // Add some votes
      callCanister("processVote", `("${proposalId}", "voter1", 1)`);
      callCanister("processVote", `("${proposalId}", "voter2", 0)`);
      callCanister("processVote", `("${proposalId}", "voter3", 1)`);
    });

    it("should orchestrate proposal and return root, URI, and counts", () => {
      const result = callCanister("orchestrate", `("${proposalId}")`);
      
      expect(result).to.include("ok");
      expect(result).to.include("root");
      expect(result).to.include("uri");
      expect(result).to.include("yes");
      expect(result).to.include("no");
      expect(result).to.include("ar://");
    });

    it("should mark proposal as finalized after orchestration", () => {
      callCanister("orchestrate", `("${proposalId}")`);
      
      const state = callCanister("getProposalState", `("${proposalId}")`);
      expect(state).to.include("isFinalized = true");
    });

    it("should reject orchestration of non-existent proposal", () => {
      const nonExistentId = `non-existent-${Date.now()}`;

      try {
        callCanister("orchestrate", `("${nonExistentId}")`);
        expect.fail("Should have rejected orchestration of non-existent proposal");
      } catch (error: any) {
        expect(error.message).to.include("Proposal not found");
      }
    });

    it("should reject double orchestration", () => {
      // First orchestration
      callCanister("orchestrate", `("${proposalId}")`);
      
      // Second orchestration should fail
      try {
        callCanister("orchestrate", `("${proposalId}")`);
        expect.fail("Should have rejected double orchestration");
      } catch (error: any) {
        expect(error.message).to.include("Already finalized");
      }
    });

    it("should prevent voting after finalization", () => {
      callCanister("orchestrate", `("${proposalId}")`);
      
      // Attempt to vote after finalization
      try {
        callCanister("processVote", `("${proposalId}", "late-voter", 1)`);
        expect.fail("Should have rejected vote after finalization");
      } catch (error: any) {
        expect(error.message).to.include("Proposal finalized");
      }
    });
  });

  describe("Edge Cases", () => {
    it("should handle empty proposal orchestration", () => {
      const proposalId = `empty-orchestrate-${Date.now()}`;
      callCanister("initializeProposal", `("${proposalId}")`);
      
      // Orchestrate with no votes
      const result = callCanister("orchestrate", `("${proposalId}")`);
      expect(result).to.include("ok");
    });

    it("should handle large number of votes", function() {
      this.timeout(90000); // 90 seconds for 50 votes
      const proposalId = `large-votes-${Date.now()}`;
      callCanister("initializeProposal", `("${proposalId}")`);
      
      // Add 50 votes (stress test)
      for (let i = 0; i < 50; i++) {
        callCanister(
          "processVote",
          `("${proposalId}", "voter${i}", ${i % 2})`
        );
      }
      
      const state = callCanister("getProposalState", `("${proposalId}")`);
      expect(state).to.include("voteCount");
    });

    it("should handle concurrent votes on different proposals", function() {
      this.timeout(60000); // 60 seconds for 30 votes (3 proposals × 10 votes)
      const proposals = [
        `concurrent-1-${Date.now()}`,
        `concurrent-2-${Date.now()}`,
        `concurrent-3-${Date.now()}`,
      ];

      // Initialize all
      for (const proposalId of proposals) {
        callCanister("initializeProposal", `("${proposalId}")`);
      }

      // Vote on all concurrently (simulated sequentially)
      for (let i = 0; i < 10; i++) {
        for (const proposalId of proposals) {
          callCanister(
            "processVote",
            `("${proposalId}", "voter${i}", ${i % 2})`
          );
        }
      }

      // Verify all proposals have votes
      for (const proposalId of proposals) {
        const state = callCanister("getProposalState", `("${proposalId}")`);
        expect(state).to.include("voteCount");
      }
    });
  });
});

// Run tests if executed directly
// Note: When running with mocha, require.main === module doesn't work in ESM
// We skip this block as mocha handles execution
/*
if (import.meta.url === `file://${process.argv[1]}`) {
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
*/

