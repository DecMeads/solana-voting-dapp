// Get network from localStorage or env var (defaults to devnet)
// This function reads from localStorage each time to get current value
export const getNetwork = (): 'localnet' | 'devnet' => {
  const stored = localStorage.getItem('solana-network');
  if (stored === 'localnet' || stored === 'devnet') {
    return stored;
  }
  return (import.meta.env.VITE_NETWORK as 'localnet' | 'devnet') || 'devnet';
};

// Get RPC URL - reads network dynamically each time
export const getRpcUrl = (): string => {
  // If VITE_SOLANA_RPC_URL is explicitly set, use it (but allow network override)
  // Only use env var if network hasn't been explicitly set in localStorage
  const storedNetwork = localStorage.getItem('solana-network');
  
  if (storedNetwork === 'localnet') {
    // User explicitly chose localnet, always use localhost
    return 'http://localhost:8899';
  }
  
  if (storedNetwork === 'devnet') {
    // User explicitly chose devnet, always use devnet
    return 'https://api.devnet.solana.com';
  }
  
  // No explicit choice, check env var or default
  if (import.meta.env.VITE_SOLANA_RPC_URL) {
    return import.meta.env.VITE_SOLANA_RPC_URL;
  }
  
  // Default to devnet
  return 'https://api.devnet.solana.com';
};

// Config object with getters that read dynamically
export const config = {
  get rpcUrl() {
    return getRpcUrl();
  },
  get network() {
    return getNetwork();
  },
  programId: import.meta.env.VITE_PROGRAM_ID || '',
} as const;

export const setNetwork = (newNetwork: 'localnet' | 'devnet') => {
  localStorage.setItem('solana-network', newNetwork);
  // Reload page to apply changes
  window.location.reload();
};

export const getProgramId = (): string | null => {
  return config.programId || null;
};

