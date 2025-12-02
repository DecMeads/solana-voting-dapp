#!/bin/bash

# Deployment script for Solana Voting DApp Frontend
# This script builds the frontend and prepares it for deployment

set -e

echo "🚀 Starting frontend deployment process..."

# Get script directory and project root
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

# Navigate to frontend
if [ ! -d "$PROJECT_ROOT/frontend" ]; then
    echo "❌ Error: Frontend directory not found at $PROJECT_ROOT/frontend"
    exit 1
fi

cd "$PROJECT_ROOT/frontend"

# Check Node.js version
NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
    echo "❌ Error: Node.js 18+ required. Current version: $(node -v)"
    exit 1
fi

echo "✅ Node.js version: $(node -v)"

# Check if .env exists
if [ ! -f ".env" ]; then
    echo "⚠️  Warning: .env file not found. Creating from example..."
    if [ -f ".env.example" ]; then
        cp .env.example .env
        echo "📝 Please edit .env file with your configuration"
    else
        echo "VITE_PROGRAM_ID=DzFmfVRbzhHwd8CBnDCxvunJ3AqDk7aM6Ni2XL7q4HCd" > .env
        echo "VITE_NETWORK=devnet" >> .env
        echo "📝 Created .env file with defaults. Please verify configuration."
    fi
fi

# Check if IDL exists
if [ ! -f "public/voting.json" ]; then
    echo "⚠️  Warning: IDL file not found at public/voting.json"
    echo "📝 Attempting to copy from backend..."
    
    BACKEND_IDL="$PROJECT_ROOT/backend/solana/target/idl/voting.json"
    if [ -f "$BACKEND_IDL" ]; then
        cp "$BACKEND_IDL" public/voting.json
        echo "✅ IDL copied from backend"
    else
        echo "❌ Error: IDL not found. Please build and deploy the program first:"
        echo "   cd $PROJECT_ROOT/backend/solana && anchor build && anchor deploy"
        exit 1
    fi
fi

# Install dependencies
echo "📦 Installing dependencies..."
npm install

# Build
echo "🔨 Building frontend..."
npm run build

# Verify build
if [ ! -d "dist" ]; then
    echo "❌ Error: Build failed - dist directory not found"
    exit 1
fi

# Check if IDL is in dist
if [ ! -f "dist/voting.json" ]; then
    echo "⚠️  Warning: IDL not in dist. Copying..."
    cp public/voting.json dist/voting.json
fi

echo "✅ Build complete!"
echo ""
echo "📁 Build output: $(pwd)/dist"
echo ""
echo "Next steps:"
echo "1. Deploy dist/ directory to your web server"
echo "2. Configure Nginx"
echo "3. Set up SSL certificate"
echo "4. Test the application"
echo ""
echo "For VPS deployment, see README.md for detailed instructions."

