import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { Voting } from "../../backend/solana/target/types/voting";
import { PublicKey } from "@solana/web3.js";

/**
 * List all votes for a specific proposal
 * 
 * Usage:
 *   ts-node scripts/test-util/list-votes.ts <PROPOSAL_ADDRESS>
 * 
 * Example:
 *   ts-node scripts/test-util/list-votes.ts J9V1hKDh2ZDGAE2nDvjLNAFRBs6ThTffZGbXTM5cBWyP
 */

async function main() {
  const args = process.argv.slice(2);

  if (args.length < 1) {
    console.error("Usage: ts-node scripts/test-util/list-votes.ts <PROPOSAL_ADDRESS>");
    process.exit(1);
  }

  const proposalAddress = args[0];
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  
  const program = anchor.workspace.Voting as Program<Voting>;
  const connection = provider.connection;

  let proposalPubkey: PublicKey;
  try {
    proposalPubkey = new PublicKey(proposalAddress);
  } catch (error) {
    console.error("Error: Invalid proposal address");
    process.exit(1);
  }

  console.log("🔍 Fetching votes for proposal...");
  console.log(`   Proposal: ${proposalAddress}`);
  console.log(`   Network: ${connection.rpcEndpoint}`);
  console.log("");

  try {
    // Verify proposal exists
    const proposal = await program.account.proposal.fetch(proposalPubkey);
    console.log(`📋 Proposal: ${proposal.title}`);
    console.log(`   Description: ${proposal.description}`);
    console.log("");

    // Votes are stored on ICP canister, not on Solana
    // Query ICP canister for individual vote details
    const yesVotes = proposal.yesVotes.toNumber();
    const noVotes = proposal.noVotes.toNumber();
    const totalVotes = yesVotes + noVotes;

    if (totalVotes === 0) {
      console.log("No votes found for this proposal.");
      console.log("ℹ️  Note: Votes are stored on ICP canister. Query ICP for details:");
      console.log(`   dfx canister call voting_canister getProposalState '("${proposalAddress}")'`);
      return;
    }

    console.log(`Found ${totalVotes} vote(s):\n`);

    console.log(`📊 Vote Summary (from Solana - final counts only):`);
    console.log(`   Yes: ${yesVotes} (${totalVotes > 0 ? ((yesVotes / totalVotes) * 100).toFixed(1) : 0}%)`);
    console.log(`   No: ${noVotes} (${totalVotes > 0 ? ((noVotes / totalVotes) * 100).toFixed(1) : 0}%)`);
    console.log(`   Total: ${totalVotes}`);
    console.log("");
    
    if (proposal.voterRoot && proposal.voterRoot.some((b: number) => b !== 0)) {
      const rootHex = proposal.voterRoot.map((b: number) => b.toString(16).padStart(2, '0')).join('');
      console.log(`🌳 Merkle Root: ${rootHex}`);
      console.log("");
    }
    
    console.log("ℹ️  Note: Individual votes are stored on ICP canister, not on Solana.");
    console.log("   Query ICP for individual vote details:");
    console.log(`   dfx canister call voting_canister getProposalState '("${proposalAddress}")'`);
    
    if (proposal.storageUri && proposal.storageUri.length > 0) {
    } else if (proposal.scaleMode.chunked) {
       console.log("   (Chunked Mode: Voters stored in chunk accounts)");
    }
  } catch (error: any) {
    if (error.message?.includes("Account does not exist")) {
      console.error("Error: Proposal not found");
    } else {
      console.error("Error:", error.message || error);
    }
    process.exit(1);
  }
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});

