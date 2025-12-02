import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import { ConnectWallet } from './components/ConnectWallet';
import { Dashboard } from './components/Dashboard';
import { CreateProposalForm } from './components/CreateProposalForm';
import { ProposalList } from './components/ProposalList';
import { ProposalView } from './components/ProposalView';
import { NetworkToggle } from './components/NetworkToggle';
import { getProgramId } from './lib/config';

function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-slate-900">
        <header className="bg-slate-800 border-b border-slate-700">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
            <div className="flex justify-between items-center">
              <Link to="/" className="text-2xl font-bold text-white hover:text-blue-400 transition-colors">
                Solana Voting DApp
              </Link>
              <div className="flex items-center gap-4">
                {getProgramId() && (
                  <div className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-slate-700 rounded-lg border border-slate-600 hover:border-blue-500 transition-colors group">
                    <span className="text-xs text-slate-400">Program:</span>
                    <code 
                      className="text-xs text-blue-400 font-mono cursor-pointer hover:text-blue-300 transition-colors break-all"
                      onClick={async (e) => {
                        const programId = getProgramId()!;
                        try {
                          await navigator.clipboard.writeText(programId);
                          // Visual feedback
                          const code = e.currentTarget;
                          const originalText = code.textContent;
                          code.textContent = 'Copied!';
                          code.className = 'text-xs text-green-400 font-mono cursor-pointer transition-colors break-all';
                          setTimeout(() => {
                            code.textContent = originalText;
                            code.className = 'text-xs text-blue-400 font-mono cursor-pointer hover:text-blue-300 transition-colors break-all';
                          }, 2000);
                        } catch (err) {
                          console.error('Failed to copy:', err);
                        }
                      }}
                      title={`Click to copy: ${getProgramId()}`}
                    >
                      {getProgramId()!}
                    </code>
                  </div>
                )}
                <NetworkToggle />
                <ConnectWallet />
              </div>
            </div>
          </div>
        </header>

        <main>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/create" element={<CreateProposalForm />} />
            <Route path="/proposals" element={<ProposalList />} />
            <Route path="/proposal/:id" element={<ProposalView />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}

export default App;
