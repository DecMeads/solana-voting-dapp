#!/usr/bin/env ts-node
/**
 * Quick Health Check Script
 * 
 * Verifies:
 * - Solana validator is running
 * - Program is deployed
 * - ICP canister is accessible
 * 
 * Usage:
 *   cd solana-voting-dapp
 *   ANCHOR_PROVIDER_URL="http://localhost:8899" npx ts-node scripts/test-util/health-check.ts
 */

import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { Voting } from "../../backend/solana/target/types/voting";
import { Connection, PublicKey } from "@solana/web3.js";
import { execSync } from "child_process";

async function checkSolana() {
  console.log("🔍 Checking Solana...");
  try {
    const provider = anchor.AnchorProvider.env();
    const connection = provider.connection;
    
    const version = await connection.getVersion();
    console.log(`   ✅ Validator running (${version['solana-core']})`);
    
    const programId = new PublicKey("DzFmfVRbzhHwd8CBnDCxvunJ3AqDk7aM6Ni2XL7q4HCd");
    const programInfo = await connection.getAccountInfo(programId);
    
    if (programInfo) {
      console.log(`   ✅ Program deployed: ${programId.toBase58()}`);
    } else {
      console.log(`   ❌ Program not found at ${programId.toBase58()}`);
      return false;
    }
    
    return true;
  } catch (error: any) {
    console.log(`   ❌ Solana check failed: ${error.message}`);
    return false;
  }
}

async function checkICP() {
  console.log("\n🔍 Checking ICP...");
  try {
    // Check if dfx is running
    try {
      execSync("dfx ping", { stdio: 'ignore' });
    } catch {
      console.log("   ❌ DFX replica not running. Run: dfx start");
      return false;
    }

    // Get canister ID
    let canisterId: string;
    try {
      canisterId = execSync("dfx canister id voting_canister", { encoding: 'utf-8' }).trim();
      console.log(`   ✅ Canister ID: ${canisterId}`);
    } catch {
      console.log("   ❌ Canister not deployed. Run: dfx deploy");
      return false;
    }

    // Test health endpoint
    try {
      const result = execSync(`dfx canister call voting_canister health`, { encoding: 'utf-8' });
      if (result.includes('OK') || result.includes('"OK"')) {
        console.log(`   ✅ Canister health check passed`);
      } else {
        console.log(`   ⚠️  Unexpected health response: ${result}`);
      }
    } catch (error: any) {
      console.log(`   ⚠️  Health check failed: ${error.message}`);
    }

    return true;
  } catch (error: any) {
    console.log(`   ❌ ICP check failed: ${error.message}`);
    return false;
  }
}

async function main() {
  console.log("🏥 Health Check\n");

  const solanaOk = await checkSolana();
  const icpOk = await checkICP();

  console.log("\n📊 Summary:");
  console.log(`   Solana: ${solanaOk ? '✅ Ready' : '❌ Not Ready'}`);
  console.log(`   ICP: ${icpOk ? '✅ Ready' : '❌ Not Ready'}`);

  if (solanaOk && icpOk) {
    console.log("\n✨ All systems ready!");
    console.log("\nNext steps:");
    console.log("1. Create a proposal via frontend");
    console.log("2. Test ICP voting: dfx canister call voting_canister processVote '(\"proposal-id\", \"voter-address\", 1)'");
    console.log("3. Get proposal state: dfx canister call voting_canister getProposalState '(\"proposal-id\")'");
  } else {
    console.log("\n⚠️  Some systems not ready. Please fix the issues above.");
    process.exit(1);
  }
}

main().catch(console.error);

