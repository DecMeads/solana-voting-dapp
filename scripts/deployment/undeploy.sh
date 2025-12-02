#!/bin/bash
# Don't use set -e here - we want to continue even if some kills fail

# Colors
RED='\033[0;31m'
YELLOW='\033[1;33m'
GREEN='\033[0;32m'
NC='\033[0m' # No Color

# Get script directory and project root
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

echo -e "${YELLOW}🛑 Performing full teardown of all services...${NC}"

# Stop ArLocal
echo -e "${YELLOW}  Stopping ArLocal...${NC}"
# Stop by PID file
if [ -f "$PROJECT_ROOT/backend/arweave/arlocal.pid" ]; then
    PID=$(cat "$PROJECT_ROOT/backend/arweave/arlocal.pid" 2>/dev/null || echo "")
    if [ -n "$PID" ] && ps -p "$PID" > /dev/null 2>&1; then
        kill "$PID" 2>/dev/null || true
        sleep 1
        if ps -p "$PID" > /dev/null 2>&1; then
            kill -9 "$PID" 2>/dev/null || true
        fi
    fi
    rm -f "$PROJECT_ROOT/backend/arweave/arlocal.pid"
fi
# Stop by port
if lsof -ti:1984 > /dev/null 2>&1; then
    kill $(lsof -ti:1984) 2>/dev/null || true
    sleep 1
    if lsof -ti:1984 > /dev/null 2>&1; then
        kill -9 $(lsof -ti:1984) 2>/dev/null || true
    fi
fi
# Stop by process name
pkill -f "arlocal" 2>/dev/null || true
pkill -f "npx arlocal" 2>/dev/null || true

# Stop Solana validator
echo -e "${YELLOW}  Stopping Solana validator...${NC}"
pkill -f "solana-test-validator" 2>/dev/null || true
sleep 1
if pgrep -f "solana-test-validator" > /dev/null; then
    pkill -9 -f "solana-test-validator" 2>/dev/null || true
fi
if lsof -ti:8899 > /dev/null 2>&1; then
    kill $(lsof -ti:8899) 2>/dev/null || true
    sleep 1
    if lsof -ti:8899 > /dev/null 2>&1; then
        kill -9 $(lsof -ti:8899) 2>/dev/null || true
    fi
fi

# Stop DFX/ICP
echo -e "${YELLOW}  Stopping ICP replica...${NC}"
cd "$PROJECT_ROOT/backend/icp" 2>/dev/null && dfx stop 2>/dev/null || true
sleep 2
# Kill all dfx processes
pkill -f "dfx" 2>/dev/null || true
sleep 1
if pgrep -f "dfx" > /dev/null; then
    pkill -9 -f "dfx" 2>/dev/null || true
fi
# Kill by ports
if lsof -ti:4943 > /dev/null 2>&1; then
    kill $(lsof -ti:4943) 2>/dev/null || true
    sleep 1
    if lsof -ti:4943 > /dev/null 2>&1; then
        kill -9 $(lsof -ti:4943) 2>/dev/null || true
    fi
fi
if lsof -ti:8080 > /dev/null 2>&1; then
    kill $(lsof -ti:8080) 2>/dev/null || true
    sleep 1
    if lsof -ti:8080 > /dev/null 2>&1; then
        kill -9 $(lsof -ti:8080) 2>/dev/null || true
    fi
fi

# Clean up test-ledger
if [ -d "$PROJECT_ROOT/test-ledger" ]; then
    echo -e "${YELLOW}  Removing test-ledger...${NC}"
    rm -rf "$PROJECT_ROOT/test-ledger" 2>/dev/null || true
fi

# Clean up ArLocal logs
if [ -f "$PROJECT_ROOT/backend/arweave/arlocal.log" ]; then
    rm -f "$PROJECT_ROOT/backend/arweave/arlocal.log" 2>/dev/null || true
fi

# Clean up ICP local state (optional - comment out if you want to keep state)
# if [ -d "$PROJECT_ROOT/backend/icp/.dfx/local" ]; then
#     echo -e "${YELLOW}  Removing ICP local state...${NC}"
#     rm -rf "$PROJECT_ROOT/backend/icp/.dfx/local" 2>/dev/null || true
# fi

sleep 2

echo -e "${GREEN}✅ All services stopped and cleaned up${NC}"

# Verify nothing is running
echo -e "${YELLOW}Verifying services are stopped...${NC}"
if pgrep -f "solana-test-validator" > /dev/null; then
    echo -e "${RED}⚠️  Solana validator still running${NC}"
else
    echo -e "${GREEN}  ✅ Solana validator stopped${NC}"
fi
if pgrep -f "dfx" > /dev/null; then
    echo -e "${RED}⚠️  ICP replica still running${NC}"
else
    echo -e "${GREEN}  ✅ ICP replica stopped${NC}"
fi
if curl -s http://localhost:1984/info > /dev/null 2>&1; then
    echo -e "${RED}⚠️  ArLocal still running${NC}"
else
    echo -e "${GREEN}  ✅ ArLocal stopped${NC}"
fi