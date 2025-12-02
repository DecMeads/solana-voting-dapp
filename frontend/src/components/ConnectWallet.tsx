import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';

export function ConnectWallet() {
  return (
    <div className="flex items-center gap-4">
      <WalletMultiButton className="!bg-blue-600 hover:!bg-blue-700 !rounded-lg !px-4 !py-2 !text-white !font-medium" />
    </div>
  );
}

