import { Program, AnchorProvider } from '@coral-xyz/anchor';
import type { Idl } from '@coral-xyz/anchor';
import { PublicKey } from '@solana/web3.js';
import { getProgramId } from './config';

// Load IDL directly - cached after first load
let cachedIdl: any = null;

async function loadIdl(): Promise<any> {
  // Return cached IDL if available
  if (cachedIdl) return cachedIdl;
  
  // Add cache busting to ensure we get the latest IDL after deployment
  const cacheBuster = new Date().getTime();
  const response = await fetch(`/voting.json?t=${cacheBuster}`);
  if (!response.ok) {
    throw new Error(`Failed to load IDL: ${response.statusText}`);
  }
  const idl = await response.json();
  cachedIdl = idl; // Cache it for this session
  return idl;
}

export async function getProgram(provider: AnchorProvider): Promise<Program<Idl>> {
  const idl = await loadIdl();
  
  // Anchor's Program constructor signature is: new Program(idl, provider)
  // It automatically extracts the programId from idl.address
  // So we just pass the IDL with the address field intact!
  const program = new Program(idl, provider) as Program<Idl>;
  
  return program;
}

// Type helper for proposal account
export interface ProposalAccount {
  authority: PublicKey;
  title: string;
  description: string;
  createdAt: any; // BN that needs toNumber()
}

export function findProposalPDA(authority: PublicKey, title: string): [PublicKey, number] {
  const programIdStr = getProgramId();
  if (!programIdStr) {
    throw new Error('Program ID not configured');
  }
  const programId = new PublicKey(programIdStr);
  // Note: Title is truncated to 32 bytes to comply with Solana's seed length limit
  const titleBytes = Buffer.from(title, 'utf8');
  const truncatedTitle = titleBytes.slice(0, 32);
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from('proposal'),
      authority.toBuffer(),
      truncatedTitle,
    ],
    programId
  );
}

export function findVotePDA(proposal: PublicKey, voter: PublicKey): [PublicKey, number] {
  const programIdStr = getProgramId();
  if (!programIdStr) {
    throw new Error('Program ID not configured');
  }
  const programId = new PublicKey(programIdStr);
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from('vote'),
      proposal.toBuffer(),
      voter.toBuffer(),
    ],
    programId
  );
}

