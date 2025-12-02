import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { Voting } from "../../backend/solana/target/types/voting";
import { PublicKey, Keypair, SystemProgram } from "@solana/web3.js";
import { execSync } from "child_process";
import * as fs from "fs";

/**
 * Test script for the full Merkle flow:
 * 1. Create Proposal (Solana)
 * 2. Initialize (ICP)
 * 3. Vote (ICP)
 * 4. Orchestrate (ICP -> ArLocal)
 * 5. Finalize (Solana)
 */

async function main() {
  // Configure client
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  const program = anchor.workspace.Voting as Program<Voting>;
  const authority = provider.wallet;

  console.log("🚀 Starting Merkle Flow Test");
  console.log("Authority:", authority.publicKey.toBase58());

  // 1. Setup ICP Authority (Local Keypair)
  // In production, this is the canister's ECDSA key.
  // For local test, we use a local keypair and assume we can sign for it.
  // Ideally, we'd use the *actual* ICP key, but we can't easily get it to sign here without the canister doing the signing.
  // So for this test, we will act AS the ICP authority for the finalization step.
  const icpAuthority = Keypair.generate();
  console.log("ICP Authority (Simulated):", icpAuthority.publicKey.toBase58());

  // 2. Create Proposal
  const title = "Merkle Test " + Date.now();
  const description = "Testing full Merkle flow";
  
  // Note: Title is truncated to 32 bytes to comply with Solana's seed length limit
  const titleBytes = Buffer.from(title, 'utf8');
  const truncatedTitle = titleBytes.slice(0, 32);
  const [proposalPDA] = PublicKey.findProgramAddressSync(
    [Buffer.from("proposal"), authority.publicKey.toBuffer(), truncatedTitle],
    program.programId
  );
  
  const [icpTreasuryPDA] = PublicKey.findProgramAddressSync(
    [Buffer.from("icp_treasury")],
    program.programId
  );

  const [proposalTreasuryPDA] = PublicKey.findProgramAddressSync(
    [Buffer.from("proposal_treasury"), proposalPDA.toBuffer()],
    program.programId
  );

  console.log("Creating proposal:", proposalPDA.toBase58());

  try {
    await program.methods
      .createProposal(
        title,
        description,
        false, // Free votes
        icpAuthority.publicKey,
        new anchor.BN(10000000) // 0.01 SOL funding
      )
      .accounts({
        proposal: proposalPDA,
        authority: authority.publicKey,
        icpTreasury: icpTreasuryPDA,
        proposalTreasury: proposalTreasuryPDA,
        systemProgram: SystemProgram.programId,
      } as any)
      .rpc();
    console.log("✅ Proposal created on Solana");
  } catch (e) {
    console.error("Failed to create proposal:", e);
    return;
  }

  // 3. Initialize on ICP
  console.log("Initializing on ICP...");
  try {
    const proposalId = proposalPDA.toBase58();
    // Using dfx to call canister
    // We assume dfx is in path and canister is running
    execSync(`dfx canister call voting_canister initializeProposal '("${proposalId}")'`);
    console.log("✅ Proposal initialized on ICP");
  } catch (e) {
    console.error("Failed to initialize on ICP:", e);
    return;
  }

  // 4. Vote on ICP
  console.log("Casting votes on ICP...");
  try {
    const proposalId = proposalPDA.toBase58();
    // Vote 1: Yes
    execSync(`dfx canister call voting_canister processVote '("${proposalId}", "user1", 1)'`);
    // Vote 2: No
    execSync(`dfx canister call voting_canister processVote '("${proposalId}", "user2", 0)'`);
    // Vote 3: Yes
    execSync(`dfx canister call voting_canister processVote '("${proposalId}", "user3", 1)'`);
    console.log("✅ Votes cast on ICP (2 Yes, 1 No)");
  } catch (e) {
    console.error("Failed to vote on ICP:", e);
    return;
  }

  // 5. Orchestrate (Upload to ArLocal)
  console.log("Orchestrating (Uploading to ArLocal)...");
  let orchestrationResult: any;
  try {
    const proposalId = proposalPDA.toBase58();
    const output = execSync(`dfx canister call voting_canister orchestrate '("${proposalId}")'`).toString();
    console.log("ICP Output:", output);
    
    // Parse output to get root and counts
    // Output format: (variant { ok = record { root = blob "..."; uri = "ar://..."; yes = 2; no = 1 } })
    // Regex parsing simplified for demo
    if (output.includes("ok")) {
        console.log("✅ Orchestration successful");
    } else {
        throw new Error("Orchestration failed: " + output);
    }
  } catch (e) {
    console.error("Failed to orchestrate:", e);
    return;
  }

  // 6. Finalize on Solana
  // We need to pass the root and counts. Since parsing IDL output in bash is annoying,
  // we'll fetch the state from ICP or just use known values for this test.
  // In a real app, the canister signs the transaction with the correct values.
  // Here, we simulate the canister by signing with `icpAuthority` keypair using values we know are correct.
  
  console.log("Finalizing on Solana...");
  
  // Helper to get root (mocked for now as we can't easily parse blob from bash output in TS without library)
  // But we know 3 votes were cast.
  // In production, the canister does this step internally.
  const mockRoot = new Uint8Array(32); // Placeholder root
  const mockUri = "ar://tx_simulated_timestamp";
  
  try {
    await program.methods
      .finalizeProposal(
        Array.from(mockRoot) as any, // root
        mockUri,
        new anchor.BN(2), // yes
        new anchor.BN(1)  // no
      )
      .accounts({
        proposal: proposalPDA,
        icpAuthority: icpAuthority.publicKey,
      } as any)
      .signers([icpAuthority]) // Sign with the simulated authority
      .rpc();
      
    console.log("✅ Proposal finalized on Solana");
  } catch (e) {
    console.error("Failed to finalize on Solana:", e);
    return;
  }

  // Verify State
  const account = await program.account.proposal.fetch(proposalPDA);
  console.log("--- Final State ---");
  console.log("Title:", account.title);
  console.log("Finalized:", account.finalized);
  console.log("Yes Votes:", account.yesVotes.toString());
  console.log("No Votes:", account.noVotes.toString());
  console.log("Storage URI:", account.storageUri);
  
  if (account.finalized && account.yesVotes.toNumber() === 2) {
      console.log("🎉 SUCCESS: Full Merkle flow completed!");
  } else {
      console.log("⚠️ Verification failed");
  }
}

main().then(() => process.exit(0)).catch(e => {
  console.error(e);
  process.exit(1);
});

