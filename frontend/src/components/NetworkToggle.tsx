import { config, setNetwork } from '../lib/config';

export function NetworkToggle() {
  const currentNetwork = config.network;

  const handleNetworkChange = (newNetwork: 'localnet' | 'devnet') => {
    if (newNetwork !== currentNetwork) {
      if (newNetwork === 'localnet') {
        const message = `Switch to localnet?\n\n⚠️ IMPORTANT: For Phantom wallet to work with localnet, you need to:\n1. Open Phantom settings\n2. Go to "Developer Settings"\n3. Add Custom RPC: http://localhost:8899\n4. Select it as your network\n\nContinue?`;
        if (confirm(message)) {
          setNetwork(newNetwork);
        }
      } else {
        if (confirm(`Switch to devnet? This will reload the page.`)) {
          setNetwork(newNetwork);
        }
      }
    }
  };

  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-slate-400">Network:</span>
      <div className="flex gap-1 bg-slate-800 rounded-lg p-1 border border-slate-700">
        <button
          onClick={() => handleNetworkChange('localnet')}
          className={`px-3 py-1 text-xs rounded transition-colors ${
            currentNetwork === 'localnet'
              ? 'bg-blue-600 text-white'
              : 'text-slate-400 hover:text-slate-300'
          }`}
          title="Local validator (http://localhost:8899)"
        >
          Local
        </button>
        <button
          onClick={() => handleNetworkChange('devnet')}
          className={`px-3 py-1 text-xs rounded transition-colors ${
            currentNetwork === 'devnet'
              ? 'bg-blue-600 text-white'
              : 'text-slate-400 hover:text-slate-300'
          }`}
          title="Solana Devnet"
        >
          Devnet
        </button>
      </div>
      {currentNetwork === 'localnet' && (
        <span className="text-xs text-yellow-400" title="Make sure Phantom is configured for localnet">
          ⚠️
        </span>
      )}
    </div>
  );
}

