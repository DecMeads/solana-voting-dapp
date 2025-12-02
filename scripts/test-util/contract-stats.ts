import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { Voting } from "../../backend/solana/target/types/voting";
import { PublicKey } from "@solana/web3.js";

/**
 * Get contract statistics
 * 
 * Usage:
 *   ts-node scripts/test-util/contract-stats.ts
 */

async function main() {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  
  const program = anchor.workspace.Voting as Program<Voting>;
  const connection = provider.connection;

  console.log("📊 Contract Statistics");
  console.log(`   Network: ${connection.rpcEndpoint}`);
  console.log(`   Program ID: ${program.programId.toBase58()}`);
  console.log("");

  try {
    // Fetch all proposals
    const proposals = await (program.account as any).proposal.all();
    
    // Fetch all votes
    const allVotes = await (program.account as any).voteAccount.all();

    console.log("📈 Overview:");
    console.log(`   Total Proposals: ${proposals.length}`);
    console.log(`   Total Votes: ${allVotes.length}`);
    console.log("");

    if (proposals.length > 0) {
      console.log("📋 Proposals:");
      proposals.forEach((proposal: any, index: number) => {
        const account = proposal.account;
        const createdAt = new Date(account.createdAt.toNumber() * 1000);
        
        // Count votes for this proposal
        const proposalVotes = allVotes.filter(
          (v: any) => v.account.proposal.toBase58() === proposal.publicKey.toBase58()
        );
        const yesCount = proposalVotes.filter((v: any) => v.account.option === 1).length;
        const noCount = proposalVotes.filter((v: any) => v.account.option === 0).length;
        
        console.log(`   ${index + 1}. ${account.title}`);
        console.log(`      Address: ${proposal.publicKey.toBase58()}`);
        console.log(`      Created: ${createdAt.toISOString()}`);
        console.log(`      Votes: ${proposalVotes.length} (Yes: ${yesCount}, No: ${noCount})`);
        console.log("");
      });
    }

    // Vote statistics
    if (allVotes.length > 0) {
      const yesVotes = allVotes.filter((v: any) => v.account.option === 1).length;
      const noVotes = allVotes.filter((v: any) => v.account.option === 0).length;
      
      console.log("🗳️  Vote Statistics:");
      console.log(`   Total Votes: ${allVotes.length}`);
      console.log(`   Yes Votes: ${yesVotes} (${((yesVotes / allVotes.length) * 100).toFixed(1)}%)`);
      console.log(`   No Votes: ${noVotes} (${((noVotes / allVotes.length) * 100).toFixed(1)}%)`);
      console.log("");

      // Unique voters
      const uniqueVoters = new Set(
        allVotes.map((v: any) => v.account.voter.toBase58())
      );
      console.log(`   Unique Voters: ${uniqueVoters.size}`);
    }

    // Program account info
    const programInfo = await connection.getAccountInfo(program.programId);
    if (programInfo) {
      console.log("💾 Program Account:");
      console.log(`   Owner: ${programInfo.owner.toBase58()}`);
      console.log(`   Executable: ${programInfo.executable}`);
      console.log(`   Lamports: ${programInfo.lamports / 1e9} SOL`);
    }
  } catch (error: any) {
    console.error("Error:", error.message || error);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});

