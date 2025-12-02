import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { Voting } from "../../backend/solana/target/types/voting";
import {
  PublicKey,
  SystemProgram,
  Keypair,
  Connection,
  LAMPORTS_PER_SOL,
  Transaction,
} from "@solana/web3.js";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";

/**
 * Stress test script for the voting program
 * 
 * Usage:
 *   ts-node scripts/test-util/stress-test.ts <PROPOSAL_ADDRESS> [NUM_VOTES] [YES_PERCENTAGE]
 * 
 * Example:
 *   ts-node scripts/test-util/stress-test.ts DzFmfVRbzhHwd8CBnDCxvunJ3AqDk7aM6Ni2XL7q4HCd 100 50
 * 
 * This will:
 * - Generate 100 wallets
 * - Fund them with SOL (via airdrop on devnet)
 * - Submit votes (50% yes, 50% no by default)
 * - Show progress and results
 */

const DEFAULT_NUM_VOTES = 100;
const DEFAULT_YES_PERCENTAGE = 50;
const SOL_PER_WALLET = 0.1; // 0.1 SOL per wallet (enough for many transactions)
const BATCH_SIZE = 10; // Process votes in batches to avoid rate limits

async function airdropSol(connection: Connection, address: PublicKey, amount: number) {
  const signature = await connection.requestAirdrop(address, amount * LAMPORTS_PER_SOL);
  await connection.confirmTransaction(signature, "confirmed");
  return signature;
}

async function fundWallet(connection: Connection, wallet: Keypair, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      await airdropSol(connection, wallet.publicKey, SOL_PER_WALLET);
      return true;
    } catch (error: any) {
      console.warn(`Airdrop attempt ${i + 1} failed for ${wallet.publicKey.toBase58()}:`, error.message || error);
      if (i < retries - 1) {
        await new Promise((resolve) => setTimeout(resolve, 2000)); // Wait 2s before retry
      }
    }
  }
  return false;
}

/**
 * Fund wallets from a source wallet instead of airdrops
 * Useful when airdrops are rate-limited
 */
async function fundWalletFromSource(
  connection: Connection,
  sourceWallet: Keypair,
  targetWallet: Keypair,
  amount: number
): Promise<boolean> {
  try {
    const transaction = new Transaction().add(
      SystemProgram.transfer({
        fromPubkey: sourceWallet.publicKey,
        toPubkey: targetWallet.publicKey,
        lamports: amount * LAMPORTS_PER_SOL,
      })
    );

    // Get recent blockhash
    const { blockhash } = await connection.getLatestBlockhash("confirmed");
    transaction.recentBlockhash = blockhash;
    transaction.feePayer = sourceWallet.publicKey;

    const signature = await connection.sendTransaction(transaction, [sourceWallet]);
    
    // Wait for confirmation
    const confirmation = await connection.confirmTransaction(signature, "confirmed");
    if (confirmation.value.err) {
      throw new Error(`Transaction failed: ${JSON.stringify(confirmation.value.err)}`);
    }
    
    return true;
  } catch (error: any) {
    console.warn(`Failed to fund ${targetWallet.publicKey.toBase58()} from source:`, error.message || error);
    return false;
  }
}

async function submitVote(
  program: Program<Voting>,
  connection: Connection,
  proposalPubkey: PublicKey,
  voter: Keypair,
  option: number
): Promise<string | null> {
  try {
    const tx = await program.methods
      .vote(option, null) // option: u8, merkle_root: Option<[u8; 32]>
      .accounts({
        proposal: proposalPubkey,
        voter: voter.publicKey,
        icpTreasury: null, // Not needed for free votes
        systemProgram: SystemProgram.programId,
      } as any)
      .signers([voter])
      .rpc();

    return tx;
  } catch (error: any) {
    console.error(`Failed to submit vote from ${voter.publicKey.toBase58()}:`, error.message);
    return null;
  }
}

async function main() {
  const args = process.argv.slice(2);

  if (args.length < 1) {
    console.error("Usage: ts-node scripts/test-util/stress-test.ts <PROPOSAL_ADDRESS> [NUM_VOTES] [YES_PERCENTAGE]");
    console.error("\nExample:");
    console.error("  ts-node scripts/test-util/stress-test.ts DzFmfVRbzhHwd8CBnDCxvunJ3AqDk7aM6Ni2XL7q4HCd 100 50");
    process.exit(1);
  }

  const proposalAddress = args[0];
  const numVotes = args[1] ? parseInt(args[1], 10) : DEFAULT_NUM_VOTES;
  const yesPercentage = args[2] ? parseInt(args[2], 10) : DEFAULT_YES_PERCENTAGE;

  if (isNaN(numVotes) || numVotes <= 0) {
    console.error("Error: NUM_VOTES must be a positive number");
    process.exit(1);
  }

  if (isNaN(yesPercentage) || yesPercentage < 0 || yesPercentage > 100) {
    console.error("Error: YES_PERCENTAGE must be between 0 and 100");
    process.exit(1);
  }

  console.log("🚀 Starting stress test...");
  console.log(`   Proposal: ${proposalAddress}`);
  console.log(`   Number of votes: ${numVotes}`);
  console.log(`   Yes percentage: ${yesPercentage}%`);
  console.log(`   No percentage: ${100 - yesPercentage}%`);
  console.log("");

  // Setup
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  
  // Load program from workspace (Anchor sets this up automatically)
  const program = anchor.workspace.Voting as Program<Voting>;
  
  const connection = provider.connection;

  let proposalPubkey: PublicKey;
  try {
    proposalPubkey = new PublicKey(proposalAddress);
  } catch (error) {
    console.error("Error: Invalid proposal address");
    process.exit(1);
  }

  // Verify proposal exists
  try {
    await program.account.proposal.fetch(proposalPubkey);
    console.log("✅ Proposal found");
  } catch (error) {
    console.error("Error: Proposal not found. Make sure the address is correct.");
    process.exit(1);
  }

  // Generate wallets
  console.log(`\n📝 Generating ${numVotes} wallets...`);
  const wallets: Keypair[] = [];
  for (let i = 0; i < numVotes; i++) {
    wallets.push(Keypair.generate());
  }
  console.log("✅ Wallets generated");

  // Fund wallets
  console.log(`\n💰 Funding wallets with ${SOL_PER_WALLET} SOL each...`);
  console.log(`   Using ${connection.rpcEndpoint.includes('localhost') || connection.rpcEndpoint.includes('127.0.0.1') ? 'localnet' : 'devnet'} - ${connection.rpcEndpoint.includes('localhost') || connection.rpcEndpoint.includes('127.0.0.1') ? 'airdrops should work' : 'may hit rate limits'}`);
  
  let fundedCount = 0;
  const isLocalnet = connection.rpcEndpoint.includes('localhost') || connection.rpcEndpoint.includes('127.0.0.1');
  
  // On localnet, always use airdrops (they work perfectly)
  // On devnet with 50+ votes, use source wallet funding to avoid rate limits
  const useSourceFunding = !isLocalnet && wallets.length > 50;
  let sourceKeypair: Keypair | null = null;
  
  if (useSourceFunding) {
    console.log(`   Using source wallet funding (better for large batches on devnet)...`);
    
    // Load the source wallet keypair from file
    const walletPath = process.env.ANCHOR_WALLET || "~/.config/solana/voting-key-1.json";
    const expandedPath = walletPath.startsWith("~") 
      ? walletPath.replace("~", os.homedir())
      : walletPath;
    
    try {
      const walletData = JSON.parse(fs.readFileSync(expandedPath, "utf-8"));
      sourceKeypair = Keypair.fromSecretKey(Uint8Array.from(walletData));
    } catch (error: any) {
      console.error(`Failed to load source wallet from ${expandedPath}:`, error.message);
      console.log("   Falling back to airdrops...");
    }
    
    if (sourceKeypair) {
      // Fund source wallet first if needed
      const sourceBalance = await connection.getBalance(sourceKeypair.publicKey);
      const neededBalance = wallets.length * SOL_PER_WALLET * LAMPORTS_PER_SOL;
      if (sourceBalance < neededBalance) {
        console.log(`   Funding source wallet with ${(neededBalance / LAMPORTS_PER_SOL).toFixed(2)} SOL...`);
        await fundWallet(connection, sourceKeypair, 5);
      }
      
      for (let i = 0; i < wallets.length; i++) {
        const wallet = wallets[i];
        process.stdout.write(`\r   Funding wallet ${i + 1}/${wallets.length}...`);
        
        const success = await fundWalletFromSource(
          connection,
          sourceKeypair,
          wallet,
          SOL_PER_WALLET
        );
        if (success) {
          fundedCount++;
        } else {
          console.warn(`\n   ⚠️  Failed to fund wallet ${wallet.publicKey.toBase58()}`);
        }
      }
    }
  }
  
  if (!useSourceFunding || fundedCount === 0) {
    // Use airdrops (works well on localnet, may be rate-limited on devnet)
    for (let i = 0; i < wallets.length; i++) {
      const wallet = wallets[i];
      process.stdout.write(`\r   Funding wallet ${i + 1}/${wallets.length}...`);
      
      const success = await fundWallet(connection, wallet);
      if (success) {
        fundedCount++;
      } else {
        console.warn(`\n   ⚠️  Failed to fund wallet ${wallet.publicKey.toBase58()}`);
      }

      // Small delay to avoid rate limiting (only on devnet)
      if (!connection.rpcEndpoint.includes('localhost') && !connection.rpcEndpoint.includes('127.0.0.1')) {
        if (i < wallets.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, 500));
        }
      }
    }
  }
  console.log(`\n✅ Funded ${fundedCount}/${wallets.length} wallets`);

  if (fundedCount === 0) {
    console.error("Error: No wallets were funded. Cannot proceed.");
    process.exit(1);
  }

  // Determine vote options
  const numYes = Math.floor((fundedCount * yesPercentage) / 100);
  const numNo = fundedCount - numYes;
  const voteOptions: number[] = [];
  for (let i = 0; i < numYes; i++) voteOptions.push(1); // Yes
  for (let i = 0; i < numNo; i++) voteOptions.push(0); // No
  // Shuffle
  for (let i = voteOptions.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [voteOptions[i], voteOptions[j]] = [voteOptions[j], voteOptions[i]];
  }

  // Submit votes in batches
  console.log(`\n🗳️  Submitting votes...`);
  console.log(`   Expected: ${numYes} Yes, ${numNo} No`);
  console.log("");

  let successCount = 0;
  let failCount = 0;
  const transactions: string[] = [];

  for (let i = 0; i < fundedCount; i++) {
    const wallet = wallets[i];
    const option = voteOptions[i];

    process.stdout.write(
      `\r   Progress: ${i + 1}/${fundedCount} | ✅ ${successCount} | ❌ ${failCount}`
    );

    const tx = await submitVote(program, connection, proposalPubkey, wallet, option);
    if (tx) {
      successCount++;
      transactions.push(tx);
    } else {
      failCount++;
    }

    // Process in batches with delay
    if ((i + 1) % BATCH_SIZE === 0 && i < fundedCount - 1) {
      await new Promise((resolve) => setTimeout(resolve, 1000)); // 1s delay between batches
    }
  }

  console.log(`\n\n📊 Results:`);
  console.log(`   Total wallets: ${numVotes}`);
  console.log(`   Funded: ${fundedCount}`);
  console.log(`   Successful votes: ${successCount}`);
  console.log(`   Failed votes: ${failCount}`);
  console.log(`   Success rate: ${((successCount / fundedCount) * 100).toFixed(1)}%`);

  if (transactions.length > 0) {
    console.log(`\n🔗 Sample transactions (first 5):`);
    transactions.slice(0, 5).forEach((tx, idx) => {
      console.log(`   ${idx + 1}. https://explorer.solana.com/tx/${tx}?cluster=devnet`);
    });
  }

  console.log("\n✅ Stress test complete!");
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});

