import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { Voting } from "../../backend/solana/target/types/voting";
import { PublicKey } from "@solana/web3.js";

/**
 * List all proposals on the contract
 * 
 * Usage:
 *   ts-node scripts/test-util/list-proposals.ts
 */

async function main() {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  
  const program = anchor.workspace.Voting as Program<Voting>;
  const connection = provider.connection;

  console.log("🔍 Fetching all proposals...");
  console.log(`   Network: ${connection.rpcEndpoint}`);
  console.log(`   Program ID: ${program.programId.toBase58()}`);
  console.log("");

  try {
    const proposals = await (program.account as any).proposal.all();
    
    if (proposals.length === 0) {
      console.log("No proposals found.");
      return;
    }

    console.log(`Found ${proposals.length} proposal(s):\n`);
    
    proposals.forEach((proposal: any, index: number) => {
      const account = proposal.account;
      const createdAt = new Date(account.createdAt.toNumber() * 1000);
      
      console.log(`${index + 1}. ${account.title}`);
      console.log(`   Address: ${proposal.publicKey.toBase58()}`);
      console.log(`   Authority: ${account.authority.toBase58()}`);
      console.log(`   Created: ${createdAt.toISOString()}`);
      console.log(`   Description: ${account.description.substring(0, 100)}${account.description.length > 100 ? '...' : ''}`);
      console.log("");
    });

    // Summary
    console.log("📊 Summary:");
    console.log(`   Total proposals: ${proposals.length}`);
  } catch (error: any) {
    console.error("Error fetching proposals:", error.message);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});

