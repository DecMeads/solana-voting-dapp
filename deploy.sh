#!/bin/bash

# Unified deployment script for Solana Voting DApp
# Usage: ./deploy.sh local

set -e

NETWORK=${1:-devnet}

if [ "$NETWORK" != "local" ] && [ "$NETWORK" != "devnet" ]; then
    echo "❌ Error: Network must be 'local' or 'devnet'"
    echo "Usage: ./deploy.sh [local|devnet]"
    exit 1
fi

# Map "local" to "localnet" for internal use
if [ "$NETWORK" = "local" ]; then
    INTERNAL_NETWORK="localnet"
    RPC_URL="http://localhost:8899"
else
    INTERNAL_NETWORK="devnet"
    RPC_URL="https://api.devnet.solana.com"
fi

echo "🚀 Deploying Solana Voting DApp to $INTERNAL_NETWORK..."
echo ""

# Check if we're in the right directory
if [ ! -d "backend/solana" ] || [ ! -d "frontend" ]; then
    echo "❌ Error: Must run from project root"
    exit 1
fi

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

# Check Node.js
if ! command -v node &> /dev/null; then
    echo "❌ Error: Node.js not found. Please install it first."
    exit 1
fi

# Step 1: Deploy Program
echo "📦 Step 1: Deploying program to $INTERNAL_NETWORK..."
cd backend/solana

# Set network
echo "🌐 Setting Solana CLI to $INTERNAL_NETWORK..."
solana config set --url "$RPC_URL"
export ANCHOR_PROVIDER_URL="$RPC_URL"

# Check wallet
WALLET=$(solana config get | grep "Keypair Path" | awk '{print $3}')
if [ ! -f "$WALLET" ]; then
    echo "❌ Error: Wallet not found at $WALLET"
    exit 1
fi
echo "💰 Using wallet: $WALLET"

# Check balance (only for devnet)
if [ "$INTERNAL_NETWORK" = "devnet" ]; then
    BALANCE=$(solana balance | awk '{print $1}')
    echo "💰 Current balance: $BALANCE SOL"
    
    BALANCE_NUM=$(echo "$BALANCE" | sed 's/ SOL//')
    if (( $(echo "$BALANCE_NUM < 1" | bc -l 2>/dev/null || echo "0") )); then
        echo "⚠️  Warning: Low balance. Requesting airdrop..."
        solana airdrop 2 || echo "⚠️  Airdrop failed, continuing anyway..."
        sleep 5
    fi
fi

# Build
echo "🔨 Building program..."
anchor build

# Deploy
echo "📤 Deploying program..."
anchor deploy

# Get program ID
PROGRAM_ID=$(solana address -k target/deploy/voting-keypair.json)
echo ""
echo "✅ Program deployed!"
echo "   Program ID: $PROGRAM_ID"
echo ""

# Step 2: Update IDL
echo "📋 Step 2: Updating IDL in frontend..."
cd ../..
cp backend/solana/target/idl/voting.json frontend/public/voting.json
if [ -d "frontend/dist" ]; then
    cp backend/solana/target/idl/voting.json frontend/dist/voting.json
fi
echo "✅ IDL updated"
echo ""

# Step 3: Update Frontend Config
echo "⚙️  Step 3: Updating frontend configuration..."
cd frontend

# Create or update .env file
if [ ! -f ".env" ]; then
    echo "📝 Creating .env file..."
    touch .env
fi

# Update PROGRAM_ID in .env
if grep -q "VITE_PROGRAM_ID" .env; then
    # Update existing
    if [[ "$OSTYPE" == "darwin"* ]]; then
        # macOS
        sed -i '' "s|VITE_PROGRAM_ID=.*|VITE_PROGRAM_ID=$PROGRAM_ID|" .env
    else
        # Linux
        sed -i "s|VITE_PROGRAM_ID=.*|VITE_PROGRAM_ID=$PROGRAM_ID|" .env
    fi
else
    # Add new
    echo "VITE_PROGRAM_ID=$PROGRAM_ID" >> .env
fi

# Update NETWORK in .env
if grep -q "VITE_NETWORK" .env; then
    if [[ "$OSTYPE" == "darwin"* ]]; then
        sed -i '' "s|VITE_NETWORK=.*|VITE_NETWORK=$INTERNAL_NETWORK|" .env
    else
        sed -i "s|VITE_NETWORK=.*|VITE_NETWORK=$INTERNAL_NETWORK|" .env
    fi
else
    echo "VITE_NETWORK=$INTERNAL_NETWORK" >> .env
fi

echo "✅ Frontend configuration updated"
echo "   VITE_PROGRAM_ID=$PROGRAM_ID"
echo "   VITE_NETWORK=$INTERNAL_NETWORK"
echo ""

# Step 4: Build Frontend
echo "🔨 Step 4: Building frontend..."
npm install --silent
npm run build

echo ""
echo "✅ Frontend built successfully!"
echo ""

# Summary
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "✅ Deployment Complete!"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

cd frontend && npm run dev

