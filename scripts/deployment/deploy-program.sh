#!/bin/bash

# Script to build and deploy the Solana voting program to devnet

set -e

NETWORK=${1:-devnet}

echo "🚀 Deploying Solana Voting Program to $NETWORK..."

# Get script directory and project root
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

# Check if we're in the right directory
if [ ! -d "$PROJECT_ROOT/backend/solana" ]; then
    echo "❌ Error: Must run from project root or scripts directory"
    exit 1
fi

cd "$PROJECT_ROOT/backend/solana"

# Check Solana CLI
if ! command -v solana &> /dev/null; then
    echo "❌ Error: Solana CLI not found. Please install it first."
    exit 1
fi

# Check Anchor
if ! command -v anchor &> /dev/null; then
    echo "❌ Error: Anchor CLI not found. Please install it first."
    exit 1
fi

# Set network
if [ "$NETWORK" = "devnet" ]; then
    echo "🌐 Setting network to devnet..."
    solana config set --url https://api.devnet.solana.com
    export ANCHOR_PROVIDER_URL=https://api.devnet.solana.com
elif [ "$NETWORK" = "localnet" ]; then
    echo "🌐 Setting network to localnet..."
    solana config set --url http://localhost:8899
    export ANCHOR_PROVIDER_URL=http://localhost:8899
else
    echo "❌ Error: Invalid network. Use 'devnet' or 'localnet'"
    exit 1
fi

# Check wallet
WALLET=$(solana config get | grep "Keypair Path" | awk '{print $3}')
if [ ! -f "$WALLET" ]; then
    echo "❌ Error: Wallet not found at $WALLET"
    exit 1
fi
echo "💰 Using wallet: $WALLET"

# Check balance before
BALANCE_BEFORE=$(solana balance | awk '{print $1}')
BALANCE_BEFORE_NUM=$(echo "$BALANCE_BEFORE" | sed 's/ SOL//')
echo "💰 Current balance: $BALANCE_BEFORE SOL"

if [ "$NETWORK" = "devnet" ]; then
    # Check if balance is too low
    BALANCE_NUM=$(echo "$BALANCE" | sed 's/ SOL//')
    if (( $(echo "$BALANCE_NUM < 1" | bc -l) )); then
        echo "⚠️  Warning: Low balance. Requesting airdrop..."
        solana airdrop 2
        sleep 5
    fi
fi

# Build
echo "🔨 Building program..."
anchor build

# Deploy
echo "📤 Deploying program..."
anchor deploy

# Get balance after
BALANCE_AFTER=$(solana balance | awk '{print $1}')
BALANCE_AFTER_NUM=$(echo "$BALANCE_AFTER" | sed 's/ SOL//')

# Calculate cost
if [ "$NETWORK" != "localnet" ]; then
    COST=$(echo "$BALANCE_BEFORE_NUM - $BALANCE_AFTER_NUM" | bc -l)
    ESTIMATED_USD=$(echo "$COST * 150" | bc -l)
    echo ""
    echo "💰 Deployment Cost:"
    echo "   Balance Before: $BALANCE_BEFORE SOL"
    echo "   Balance After: $BALANCE_AFTER SOL"
    echo "   Cost: ~$COST SOL"
    echo "   Estimated Cost: ~\$${ESTIMATED_USD} USD (at \$150/SOL)"
    echo "   Note: Includes transaction fees and rent for program account"
fi

# Get program ID
PROGRAM_ID=$(solana address -k target/deploy/voting-keypair.json)
echo ""
echo "✅ Deployment complete!"
echo ""
echo "📋 Program Details:"
echo "   Program ID: $PROGRAM_ID"
echo "   Network: $NETWORK"
echo "   IDL: target/idl/voting.json"
echo ""
echo "Next steps:"
echo "1. Update frontend .env with program ID: VITE_PROGRAM_ID=$PROGRAM_ID"
echo "2. Update IDL in frontend: ../../scripts/deployment/update-idl.sh"
echo "3. Rebuild frontend: cd ../../frontend && npm run build"

