#!/bin/bash
# scripts/stop-arlocal.sh - Stop ArLocal

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
ARWEAVE_DIR="$PROJECT_ROOT/backend/arweave"

cd "$ARWEAVE_DIR"

if [ -f "stop-arlocal.sh" ]; then
    chmod +x stop-arlocal.sh
    ./stop-arlocal.sh
else
    # Fallback: kill by port
    if lsof -ti:1984 > /dev/null 2>&1; then
        kill $(lsof -ti:1984)
        echo "✅ ArLocal stopped"
    else
        echo "ℹ️  ArLocal not running"
    fi
fi
