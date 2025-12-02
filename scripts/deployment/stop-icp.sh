#!/bin/bash
# scripts/stop-icp.sh - Stop ICP replica
# Don't use set -e - we want to continue even if some kills fail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
ICP_DIR="$PROJECT_ROOT/backend/icp"

cd "$ICP_DIR"

echo "🛑 Stopping ICP replica..."

# Stop DFX gracefully first
dfx stop 2>/dev/null || true
sleep 2

# Kill all dfx processes
pkill -f "dfx" 2>/dev/null || true
sleep 1
if pgrep -f "dfx" > /dev/null; then
    echo "  Force killing DFX processes..."
    pkill -9 -f "dfx" 2>/dev/null || true
    sleep 1
fi

# Kill by ports
if lsof -ti:4943 > /dev/null 2>&1; then
    echo "  Freeing port 4943..."
    kill $(lsof -ti:4943) 2>/dev/null || true
    sleep 1
    if lsof -ti:4943 > /dev/null 2>&1; then
        kill -9 $(lsof -ti:4943) 2>/dev/null || true
    fi
fi
if lsof -ti:8080 > /dev/null 2>&1; then
    echo "  Freeing port 8080..."
    kill $(lsof -ti:8080) 2>/dev/null || true
    sleep 1
    if lsof -ti:8080 > /dev/null 2>&1; then
        kill -9 $(lsof -ti:8080) 2>/dev/null || true
    fi
fi

# Verify stopped
sleep 1
if pgrep -f "dfx" > /dev/null; then
    echo "⚠️  DFX process still running"
else
    echo "✅ ICP replica stopped"
fi

