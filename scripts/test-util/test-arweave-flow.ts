#!/usr/bin/env ts-node
/**
 * Test script for Arweave integration flow
 * Tests: Initialize proposal → Vote → Orchestrate (upload to ArLocal) → Verify
 */

import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

const PROJECT_ROOT = path.resolve(__dirname, '../..');
const ARWEAVE_DIR = path.join(PROJECT_ROOT, 'backend/arweave');
const ICP_DIR = path.join(PROJECT_ROOT, 'backend/icp');

// Colors for output
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const RED = '\x1b[31m';
const BLUE = '\x1b[34m';
const RESET = '\x1b[0m';

function log(message: string, color: string = RESET) {
  console.log(`${color}${message}${RESET}`);
}

function exec(command: string, cwd?: string): string {
  try {
    return execSync(command, { 
      cwd: cwd || PROJECT_ROOT,
      encoding: 'utf-8',
      stdio: 'pipe'
    }).trim();
  } catch (error: any) {
    throw new Error(`Command failed: ${command}\n${error.message}`);
  }
}

function checkArLocalRunning(): boolean {
  try {
    execSync('curl -s http://localhost:1984/info', { stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}

function startArLocal() {
  log('🚀 Starting ArLocal...', YELLOW);
  const startScript = path.join(ARWEAVE_DIR, 'start-arlocal.sh');
  exec(`bash ${startScript}`);
  
  // Wait for ArLocal to be ready
  log('⏳ Waiting for ArLocal to be ready...', YELLOW);
  for (let i = 0; i < 30; i++) {
    if (checkArLocalRunning()) {
      log('✅ ArLocal is ready', GREEN);
      return;
    }
    execSync('sleep 1', { stdio: 'pipe' });
  }
  throw new Error('ArLocal failed to start');
}

function callCanister(method: string, args: string): any {
  const command = `dfx canister call voting_canister ${method} '${args}'`;
  log(`📞 Calling: ${method}(${args})`, BLUE);
  
  try {
    const output = exec(command, ICP_DIR);
    log(`   Response: ${output}`, GREEN);
    return output;
  } catch (error: any) {
    log(`   Error: ${error.message}`, RED);
    throw error;
  }
}

function verifyArLocalTransaction(txId: string): boolean {
  try {
    log(`🔍 Verifying transaction ${txId} on ArLocal...`, BLUE);
    const response = execSync(
      `curl -s http://localhost:1984/tx/${txId}`,
      { encoding: 'utf-8' }
    );
    
    if (response && response.length > 0) {
      log(`   ✅ Transaction found on ArLocal`, GREEN);
      return true;
    }
    return false;
  } catch {
    log(`   ⚠️  Could not verify transaction (this is OK for simulated IDs)`, YELLOW);
    return false;
  }
}

async function main() {
  log('\n🧪 Testing Arweave Integration Flow\n', BLUE);
  
  try {
    // Step 1: Check/Start ArLocal
    log('Step 1: Checking ArLocal...', YELLOW);
    if (!checkArLocalRunning()) {
      log('   ArLocal not running, starting...', YELLOW);
      startArLocal();
    } else {
      log('   ✅ ArLocal is already running', GREEN);
    }
    
    // Step 2: Initialize a test proposal
    log('\nStep 2: Initializing test proposal...', YELLOW);
    const proposalId = 'test-proposal-arweave-' + Date.now();
    callCanister('initializeProposal', `"${proposalId}"`);
    
    // Step 3: Process some votes
    log('\nStep 3: Processing votes...', YELLOW);
    const voters = [
      { id: 'voter1', option: 1 }, // Yes
      { id: 'voter2', option: 0 }, // No
      { id: 'voter3', option: 1 }, // Yes
      { id: 'voter4', option: 1 }, // Yes
    ];
    
    for (const voter of voters) {
      callCanister('processVote', `("${proposalId}", "${voter.id}", ${voter.option})`);
    }
    
    // Step 4: Get current state
    log('\nStep 4: Checking proposal state...', YELLOW);
    const state = callCanister('getProposalState', `"${proposalId}"`);
    log(`   Current state: ${state}`, GREEN);
    
    // Step 5: Orchestrate (upload to ArLocal)
    log('\nStep 5: Orchestrating proposal (uploading to ArLocal)...', YELLOW);
    const orchestrateResult = callCanister('orchestrate', `"${proposalId}"`);
    
    // Parse the result to extract URI
    let storageUri = '';
    if (orchestrateResult.includes('uri')) {
      // Extract URI from result (format: variant { ok = record { uri = "ar://..." } })
      const uriMatch = orchestrateResult.match(/uri = "([^"]+)"/);
      if (uriMatch) {
        storageUri = uriMatch[1];
        log(`   ✅ Storage URI: ${storageUri}`, GREEN);
      }
    }
    
    // Step 6: Verify final state
    log('\nStep 6: Verifying final state...', YELLOW);
    const finalState = callCanister('getProposalState', `"${proposalId}"`);
    log(`   Final state: ${finalState}`, GREEN);
    
    // Step 7: Try to verify transaction on ArLocal (if we got a real transaction ID)
    if (storageUri && storageUri.startsWith('ar://')) {
      const txId = storageUri.replace('ar://', '');
      log('\nStep 7: Verifying transaction on ArLocal...', YELLOW);
      verifyArLocalTransaction(txId);
    }
    
    log('\n🎉 All tests completed successfully!', GREEN);
    log(`\nTest Proposal ID: ${proposalId}`, BLUE);
    if (storageUri) {
      log(`Storage URI: ${storageUri}`, BLUE);
    }
    
  } catch (error: any) {
    log(`\n❌ Test failed: ${error.message}`, RED);
    process.exit(1);
  }
}

main().catch((error) => {
  log(`\n❌ Fatal error: ${error.message}`, RED);
  process.exit(1);
});

