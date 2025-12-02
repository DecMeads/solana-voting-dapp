import { Connection, PublicKey } from '@solana/web3.js';
import { config } from './config';

// Create connection dynamically to always use current config
export const getConnection = (): Connection => {
  return new Connection(config.rpcUrl, 'confirmed');
};

// Keep for backward compatibility, but it will use current config
export const connection = getConnection();

export const getProgramId = (): PublicKey | null => {
  if (!config.programId) return null;
  try {
    return new PublicKey(config.programId);
  } catch {
    return null;
  }
};

