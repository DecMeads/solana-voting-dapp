/**
 * Cost Tracking Utilities
 * 
 * Tracks and estimates costs for Solana and ICP operations
 */

// Optional Solana imports - only needed for Solana-specific functions
let Connection: any;
let Transaction: any;
let LAMPORTS_PER_SOL: number = 1_000_000_000; // Default value

try {
  const solana = require("@solana/web3.js");
  Connection = solana.Connection;
  Transaction = solana.Transaction;
  LAMPORTS_PER_SOL = solana.LAMPORTS_PER_SOL;
} catch (e) {
  // @solana/web3.js not available - Solana functions will fail at runtime
  // This is OK for ICP-only usage
}

import { execSync } from "child_process";

// Cost constants (approximate, for mainnet estimates)
const SOLANA_BASE_FEE = 5000; // Base transaction fee in lamports (~0.000005 SOL)
const SOLANA_RENT_PER_BYTE = 0.00000000348; // SOL per byte per year (approximate)
const ICP_CYCLE_TO_USD = 1e-12; // 1 trillion cycles ≈ $1 USD (approximate)
const ICP_CYCLE_TO_XDR = 1e-12; // 1 trillion cycles ≈ 1 XDR (approximate)

export interface SolanaCost {
  transactionFee: number; // lamports
  rentExempt: number; // lamports (one-time)
  total: number; // lamports
  totalSOL: number; // SOL
  estimatedMainnetUSD: number; // USD (at ~$150/SOL)
}

export interface ICPCost {
  cyclesUsed: number;
  cyclesBefore: number;
  cyclesAfter: number;
  estimatedUSD: number;
  estimatedXDR: number;
}

/**
 * Get Solana transaction cost from transaction signature
 */
export async function getSolanaTransactionCost(
  connection: Connection,
  signature: string
): Promise<SolanaCost> {
  const tx = await connection.getTransaction(signature, {
    commitment: "confirmed",
    maxSupportedTransactionVersion: 0,
  });

  if (!tx) {
    throw new Error("Transaction not found");
  }

  const fee = tx.meta?.fee || 0;
  
  // Calculate rent exempt amounts for accounts created
  let rentExempt = 0;
  if (tx.meta?.postBalances && tx.meta?.preBalances) {
    for (let i = 0; i < tx.meta.postBalances.length; i++) {
      const preBalance = tx.meta.preBalances[i] || 0;
      const postBalance = tx.meta.postBalances[i] || 0;
      if (postBalance > preBalance) {
        // Account was created/funded
        rentExempt += postBalance - preBalance;
      }
    }
  }

  const total = fee + rentExempt;
  const totalSOL = total / LAMPORTS_PER_SOL;
  
  // Estimate mainnet cost (assuming ~$150/SOL)
  const estimatedMainnetUSD = totalSOL * 150;

  return {
    transactionFee: fee,
    rentExempt,
    total,
    totalSOL,
    estimatedMainnetUSD,
  };
}

/**
 * Get ICP canister cycles balance
 */
export function getICPCycles(canisterName: string): number {
  try {
    const output = execSync(`dfx canister status ${canisterName}`, {
      encoding: "utf-8",
      stdio: "pipe",
    });
    
    // Parse cycles from output (format: "Balance: 1_000_000_000_000 cycles")
    const match = output.match(/Balance:\s*([\d_]+)\s*cycles/);
    if (match) {
      return parseInt(match[1].replace(/_/g, ""), 10);
    }
    
    // Try alternative format
    const match2 = output.match(/([\d_]+)\s*cycles/);
    if (match2) {
      return parseInt(match2[1].replace(/_/g, ""), 10);
    }
    
    return 0;
  } catch (error) {
    console.warn("Could not get ICP cycles:", error);
    return 0;
  }
}

/**
 * Track ICP operation cost
 */
export function trackICPCost(
  canisterName: string,
  cyclesBefore: number
): ICPCost {
  const cyclesAfter = getICPCycles(canisterName);
  const cyclesUsed = cyclesBefore - cyclesAfter;
  
  // On localnet, cycles are unlimited, so we estimate based on operation
  // For mainnet estimates, use the actual cycles used
  const estimatedUSD = cyclesUsed * ICP_CYCLE_TO_USD;
  const estimatedXDR = cyclesUsed * ICP_CYCLE_TO_XDR;

  return {
    cyclesUsed,
    cyclesBefore,
    cyclesAfter,
    estimatedUSD,
    estimatedXDR,
  };
}

/**
 * Format Solana cost for display
 */
export function formatSolanaCost(cost: SolanaCost): string {
  return `
💰 Solana Cost:
   Transaction Fee: ${(cost.transactionFee / LAMPORTS_PER_SOL).toFixed(9)} SOL (${cost.transactionFee} lamports)
   Rent Exempt: ${(cost.rentExempt / LAMPORTS_PER_SOL).toFixed(9)} SOL (${cost.rentExempt} lamports)
   Total: ${cost.totalSOL.toFixed(9)} SOL (${cost.total} lamports)
   Estimated Mainnet Cost: ~$${cost.estimatedMainnetUSD.toFixed(6)} USD (at $150/SOL)`;
}

/**
 * Format ICP cost for display
 */
export function formatICPCost(cost: ICPCost): string {
  const cyclesFormatted = cost.cyclesUsed.toLocaleString();
  return `
💰 ICP Cost:
   Cycles Used: ${cyclesFormatted} cycles
   Cycles Before: ${cost.cyclesBefore.toLocaleString()}
   Cycles After: ${cost.cyclesAfter.toLocaleString()}
   Estimated Cost: ~$${cost.estimatedUSD.toFixed(6)} USD (${cost.estimatedXDR.toFixed(6)} XDR)
   Note: Localnet has unlimited cycles (free). Mainnet costs apply.`;
}

/**
 * Estimate Solana program deployment cost
 */
export function estimateSolanaDeploymentCost(programSize: number): SolanaCost {
  // Base transaction fee
  const transactionFee = SOLANA_BASE_FEE * 2; // Usually 2 transactions for deployment
  
  // Rent for program account (programs are rent-exempt but need initial funding)
  // Approximate: ~1.5 SOL for program account
  const rentExempt = 1.5 * LAMPORTS_PER_SOL;
  
  const total = transactionFee + rentExempt;
  const totalSOL = total / LAMPORTS_PER_SOL;
  const estimatedMainnetUSD = totalSOL * 150;

  return {
    transactionFee,
    rentExempt,
    total,
    totalSOL,
    estimatedMainnetUSD,
  };
}

/**
 * Estimate ICP canister deployment cost
 */
export function estimateICPDeploymentCost(wasmSize: number): ICPCost {
  // Approximate cycles for deployment
  // Small canister: ~10-20 billion cycles
  // Medium canister: ~50-100 billion cycles
  // Large canister: ~200+ billion cycles
  
  let cyclesUsed = 0;
  if (wasmSize < 100_000) {
    cyclesUsed = 10_000_000_000; // 10 billion
  } else if (wasmSize < 500_000) {
    cyclesUsed = 50_000_000_000; // 50 billion
  } else {
    cyclesUsed = 100_000_000_000; // 100 billion
  }

  const estimatedUSD = cyclesUsed * ICP_CYCLE_TO_USD;
  const estimatedXDR = cyclesUsed * ICP_CYCLE_TO_XDR;

  return {
    cyclesUsed,
    cyclesBefore: 0,
    cyclesAfter: 0,
    estimatedUSD,
    estimatedXDR,
  };
}

