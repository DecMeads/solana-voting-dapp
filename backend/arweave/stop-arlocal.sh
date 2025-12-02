#!/usr/bin/env bash
# Don't use set -e - we want to continue even if some kills fail

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ARWEAVE_DIR="$SCRIPT_DIR"

cd "$ARWEAVE_DIR"

echo -e "${YELLOW}🛑 Stopping ArLocal...${NC}"

# Stop by PID file
if [ -f arlocal.pid ]; then
    PID=$(cat arlocal.pid 2>/dev/null || echo "")
    if [ -n "$PID" ] && ps -p "$PID" > /dev/null 2>&1; then
        echo "  Stopping ArLocal (PID: $PID)..."
        kill "$PID" 2>/dev/null || true
        sleep 1
        # Force kill if still running
        if ps -p "$PID" > /dev/null 2>&1; then
            kill -9 "$PID" 2>/dev/null || true
        fi
        echo -e "${GREEN}✅ ArLocal stopped (PID: $PID)${NC}"
    else
        echo "  ArLocal process not found (may have already stopped)"
    fi
    rm -f arlocal.pid
fi

# Stop by port
if lsof -ti:1984 > /dev/null 2>&1; then
    echo "  Stopping ArLocal on port 1984..."
    kill $(lsof -ti:1984) 2>/dev/null || true
    sleep 1
    if lsof -ti:1984 > /dev/null 2>&1; then
        kill -9 $(lsof -ti:1984) 2>/dev/null || true
    fi
fi

# Stop by process name
pkill -f "arlocal" 2>/dev/null || true
pkill -f "npx arlocal" 2>/dev/null || true

# Clean up log file
rm -f arlocal.log

# Verify it's stopped
sleep 1
if curl -s http://localhost:1984/info > /dev/null 2>&1; then
    echo -e "${RED}⚠️  ArLocal still running${NC}"
else
    echo -e "${GREEN}✅ ArLocal stopped${NC}"
fi

