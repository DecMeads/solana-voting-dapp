#!/bin/bash

# Script to update IDL from backend to frontend
# Run this after building/deploying the program

set -e

echo "🔄 Updating IDL files..."

# Get script directory and project root
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

# Check if backend IDL exists
BACKEND_IDL="$PROJECT_ROOT/backend/solana/target/idl/voting.json"
if [ ! -f "$BACKEND_IDL" ]; then
    echo "❌ Error: Backend IDL not found at $BACKEND_IDL"
    echo "   Please build the program first:"
    echo "   cd backend/solana && anchor build"
    exit 1
fi

# Copy to frontend public
FRONTEND_PUBLIC="$PROJECT_ROOT/frontend/public/voting.json"
if [ -f "$FRONTEND_PUBLIC" ]; then
    echo "📝 Updating $FRONTEND_PUBLIC..."
    cp "$BACKEND_IDL" "$FRONTEND_PUBLIC"
    echo "✅ Updated frontend/public/voting.json"
else
    echo "⚠️  Warning: frontend/public/voting.json not found, creating..."
    mkdir -p "$PROJECT_ROOT/frontend/public"
    cp "$BACKEND_IDL" "$FRONTEND_PUBLIC"
    echo "✅ Created frontend/public/voting.json"
fi

# Copy to frontend dist if it exists
FRONTEND_DIST="$PROJECT_ROOT/frontend/dist/voting.json"
if [ -d "$PROJECT_ROOT/frontend/dist" ]; then
    echo "📝 Updating $FRONTEND_DIST..."
    cp "$BACKEND_IDL" "$FRONTEND_DIST"
    echo "✅ Updated frontend/dist/voting.json"
fi

echo ""
echo "✅ IDL update complete!"
echo ""
echo "Next steps:"
echo "1. Rebuild frontend: cd frontend && npm run build"
echo "2. Test the application to ensure IDL compatibility"

