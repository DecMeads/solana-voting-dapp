#!/usr/bin/env bash
set -e

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ARWEAVE_DIR="$SCRIPT_DIR"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

cd "$ARWEAVE_DIR"

echo -e "${YELLOW}🚀 Starting ArLocal...${NC}"

# Check if ArLocal is already running
if curl -s http://localhost:1984/info > /dev/null 2>&1; then
    echo -e "${GREEN}✅ ArLocal is already running on http://localhost:1984${NC}"
    exit 0
fi

# Clean up any stale PID files or processes
if [ -f arlocal.pid ]; then
    OLD_PID=$(cat arlocal.pid 2>/dev/null || echo "")
    if [ -n "$OLD_PID" ] && ! ps -p "$OLD_PID" > /dev/null 2>&1; then
        # PID file exists but process is dead
        rm -f arlocal.pid
    fi
fi

# Check if arlocal is installed
if ! command -v npx &> /dev/null; then
    echo "❌ npx not found. Please install Node.js."
    exit 1
fi

# Start ArLocal in background
echo "Starting ArLocal on port 1984..."
npx arlocal > arlocal.log 2>&1 &
ARLOCAL_PID=$!
echo $ARLOCAL_PID > arlocal.pid

# Wait for ArLocal to be ready
echo "Waiting for ArLocal to start..."
for i in {1..30}; do
    if curl -s http://localhost:1984/info > /dev/null 2>&1; then
        echo -e "${GREEN}✅ ArLocal started successfully (PID: $ARLOCAL_PID)${NC}"
        echo "   API: http://localhost:1984"
        echo "   Logs: arlocal.log"
        exit 0
    fi
    sleep 1
done

echo -e "${YELLOW}⚠️  ArLocal may not be fully ready yet${NC}"
echo "   Check logs: tail -f arlocal.log"

