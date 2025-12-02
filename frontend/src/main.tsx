import { StrictMode, useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import { ConnectionProvider, WalletProvider } from '@solana/wallet-adapter-react';
import { WalletModalProvider } from '@solana/wallet-adapter-react-ui';
import { PhantomWalletAdapter, SolflareWalletAdapter } from '@solana/wallet-adapter-wallets';
import './index.css'
import App from './App.tsx'
import { getNetwork, getRpcUrl } from './lib/config.ts';
import { ErrorBoundary } from './components/ErrorBoundary';

// Import wallet adapter CSS
import '@solana/wallet-adapter-react-ui/styles.css';

function WalletWrapper() {
  const wallets = useMemo(
    () => [
      new PhantomWalletAdapter(),
      new SolflareWalletAdapter(),
    ],
    []
  );

  // Use network as key to force re-initialization when network changes
  // Read config values directly to ensure we get current values
  const currentNetwork = getNetwork();
  const currentRpcUrl = getRpcUrl();
  
  console.log('ConnectionProvider: Initializing with', currentRpcUrl, 'Network:', currentNetwork);
  
  return (
    <ConnectionProvider 
      key={currentNetwork} 
      endpoint={currentRpcUrl}
    >
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>
          <App />
        </WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element not found');
}

createRoot(rootElement).render(
  <StrictMode>
    <ErrorBoundary>
      <WalletWrapper />
    </ErrorBoundary>
  </StrictMode>,
)
