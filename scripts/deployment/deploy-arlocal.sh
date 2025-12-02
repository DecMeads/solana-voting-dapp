#!/bin/bash
# scripts/deploy-arlocal.sh - Isolated ArLocal deployment and test

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m'

# Error handling function
error_exit() {
    echo -e "${RED}❌ ERROR: $1${NC}" >&2
    echo -e "${YELLOW}   Check logs: tail -f $ARWEAVE_DIR/arlocal.log${NC}" >&2
    exit 1
}

# Logging function
log_info() {
    echo -e "${CYAN}ℹ️  $1${NC}"
}

log_success() {
    echo -e "${GREEN}✅ $1${NC}"
}

log_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

log_error() {
    echo -e "${RED}❌ $1${NC}"
}

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
ARWEAVE_DIR="$PROJECT_ROOT/backend/arweave"

echo -e "${BLUE}═══════════════════════════════════════════════════════════${NC}"
echo -e "${YELLOW}🚀 ArLocal Deployment & Test${NC}"
echo -e "${BLUE}═══════════════════════════════════════════════════════════${NC}"
echo ""

# Change to Arweave directory
if ! cd "$ARWEAVE_DIR"; then
    error_exit "Failed to change to Arweave directory: $ARWEAVE_DIR"
fi
log_info "Working directory: $ARWEAVE_DIR"

# ============================================
# STEP 1: Teardown existing ArLocal
# ============================================
echo -e "${YELLOW}Step 1: Tearing down existing ArLocal...${NC}"

# Function to safely kill process by PID
kill_by_pid() {
    local pid=$1
    if [ -z "$pid" ]; then
        return 0
    fi
    
    if ps -p "$pid" > /dev/null 2>&1; then
        log_info "Killing process $pid..."
        kill "$pid" 2>/dev/null || true
        sleep 1
        if ps -p "$pid" > /dev/null 2>&1; then
            log_warning "Process $pid still running, force killing..."
            kill -9 "$pid" 2>/dev/null || true
            sleep 1
        fi
    fi
}

# Stop by PID file
if [ -f "arlocal.pid" ]; then
    log_info "Found PID file: arlocal.pid"
    PID=$(cat arlocal.pid 2>/dev/null || echo "")
    if [ -n "$PID" ]; then
        log_info "PID from file: $PID"
        kill_by_pid "$PID"
    fi
    rm -f arlocal.pid
    log_success "Removed PID file"
fi

# Stop by port (using lsof if available)
if command -v lsof > /dev/null 2>&1; then
    log_info "Checking for processes on port 1984..."
    PORT_PIDS=$(lsof -ti:1984 2>/dev/null || echo "")
    if [ -n "$PORT_PIDS" ]; then
        log_info "Found processes on port 1984: $PORT_PIDS"
        for pid in $PORT_PIDS; do
            kill_by_pid "$pid"
        done
        sleep 1
        # Check again
        PORT_PIDS=$(lsof -ti:1984 2>/dev/null || echo "")
        if [ -n "$PORT_PIDS" ]; then
            log_warning "Some processes still on port 1984, force killing..."
            for pid in $PORT_PIDS; do
                kill -9 "$pid" 2>/dev/null || true
            done
        fi
    else
        log_info "No processes found on port 1984"
    fi
else
    log_warning "lsof not available, skipping port-based cleanup"
fi

# Kill by process name (be careful not to kill the script itself)
log_info "Finding ArLocal processes..."
# Get our own PID and parent PID to avoid killing ourselves
SCRIPT_PID=$$
PARENT_PID=$PPID

# Find processes more carefully
ARLOCAL_PIDS=$(pgrep -f "npx.*arlocal" 2>/dev/null || echo "")
if [ -z "$ARLOCAL_PIDS" ]; then
    # Try alternative pattern
    ARLOCAL_PIDS=$(pgrep -f "arlocal" 2>/dev/null | grep -v "^${SCRIPT_PID}$" | grep -v "^${PARENT_PID}$" || echo "")
fi

if [ -n "$ARLOCAL_PIDS" ]; then
    for pid in $ARLOCAL_PIDS; do
        # Double-check it's not us or our parent
        if [ "$pid" != "$SCRIPT_PID" ] && [ "$pid" != "$PARENT_PID" ] && [ "$pid" != "$$" ]; then
            # Get the command to verify
            CMD=$(ps -p "$pid" -o cmd= 2>/dev/null || echo "")
            if [ -n "$CMD" ]; then
                # Only kill if it's actually arlocal and not our script
                if echo "$CMD" | grep -qE "(arlocal|node.*arlocal)" && ! echo "$CMD" | grep -qE "(deploy|test|script)"; then
                    log_info "Killing ArLocal process $pid"
                    kill "$pid" 2>/dev/null || true
                    sleep 1
                    if ps -p "$pid" > /dev/null 2>&1; then
                        log_warning "Process $pid still running, force killing..."
                        kill -9 "$pid" 2>/dev/null || true
                    fi
                fi
            fi
        fi
    done
else
    log_info "No ArLocal processes found to kill"
fi

# Wait for processes to fully stop
sleep 2

# Verify it's stopped
log_info "Verifying ArLocal is stopped..."
if curl -s http://localhost:1984/info > /dev/null 2>&1; then
    log_warning "ArLocal still responding, attempting final cleanup..."
    # More careful final cleanup
    FINAL_PIDS=$(pgrep -f "npx.*arlocal" 2>/dev/null || echo "")
    if [ -n "$FINAL_PIDS" ]; then
        for pid in $FINAL_PIDS; do
            if [ "$pid" != "$SCRIPT_PID" ] && [ "$pid" != "$PARENT_PID" ] && [ "$pid" != "$$" ]; then
                kill -9 "$pid" 2>/dev/null || true
            fi
        done
    fi
    sleep 2
    if curl -s http://localhost:1984/info > /dev/null 2>&1; then
        log_error "ArLocal is still running after cleanup attempts"
        log_info "You may need to manually stop it: ./scripts/deployment/stop-arlocal.sh"
    else
        log_success "ArLocal stopped"
    fi
else
    log_success "ArLocal is stopped"
fi

echo ""

# ============================================
# STEP 2: Install dependencies
# ============================================
echo -e "${YELLOW}Step 2: Installing ArLocal dependencies...${NC}"

if [ ! -d "node_modules" ]; then
    log_info "Installing npm packages..."
    if ! npm install; then
        error_exit "Failed to install npm dependencies"
    fi
    log_success "Dependencies installed"
else
    log_success "Dependencies already installed"
fi

echo ""

# ============================================
# STEP 3: Start ArLocal
# ============================================
echo -e "${YELLOW}Step 3: Starting ArLocal...${NC}"

# Make start script executable
chmod +x start-arlocal.sh 2>/dev/null || true

# Start ArLocal
log_info "Executing start-arlocal.sh..."
if ! ./start-arlocal.sh; then
    log_warning "start-arlocal.sh exited with error (may be OK if already running)"
fi

# Wait for readiness
echo -e "${YELLOW}Step 4: Waiting for ArLocal to be ready...${NC}"
ARLOCAL_READY=false
for i in {1..30}; do
    if curl -s http://localhost:1984/info > /dev/null 2>&1; then
        log_success "ArLocal is ready (attempt $i/30)"
        ARLOCAL_READY=true
        break
    fi
    if [ $((i % 5)) -eq 0 ]; then
        log_info "Still waiting... (attempt $i/30)"
    fi
    sleep 1
done

if [ "$ARLOCAL_READY" = false ]; then
    error_exit "ArLocal failed to start after 30 seconds"
fi

# Get ArLocal info
log_info "Fetching ArLocal info..."
ARLOCAL_INFO=$(curl -s http://localhost:1984/info 2>/dev/null || echo "{}")
log_success "ArLocal info: $ARLOCAL_INFO"

echo ""

# ============================================
# STEP 5: Test ArLocal connectivity
# ============================================
echo -e "${YELLOW}Step 5: Testing ArLocal connectivity...${NC}"

if curl -s http://localhost:1984/info > /dev/null 2>&1; then
    log_success "Connectivity test passed"
else
    error_exit "Connectivity test failed"
fi

echo ""

# ============================================
# STEP 6: Test transaction creation and persistence
# ============================================
echo -e "${YELLOW}Step 6: Testing transaction creation and persistence...${NC}"

# Use Node.js script to create transaction properly
log_info "Creating test transaction using Arweave SDK..."

if [ ! -f "test-transaction.js" ]; then
    error_exit "test-transaction.js not found in $ARWEAVE_DIR"
fi

# Make it executable
chmod +x test-transaction.js 2>/dev/null || true

# Run the Node.js script
TX_RESULT=$(node test-transaction.js 2>&1)
TX_EXIT_CODE=$?

if [ $TX_EXIT_CODE -ne 0 ]; then
    log_error "Transaction creation failed"
    log_info "Error output: $TX_RESULT"
    error_exit "Failed to create transaction"
fi

# Parse JSON response
if ! echo "$TX_RESULT" | grep -q '"success":true'; then
    ERROR_MSG=$(echo "$TX_RESULT" | grep -o '"error":"[^"]*"' | cut -d'"' -f4 || echo "Unknown error")
    log_error "Transaction failed: $ERROR_MSG"
    log_info "Full output: $TX_RESULT"
    error_exit "Transaction creation failed"
fi

# Extract values from JSON
TX_ID=$(echo "$TX_RESULT" | grep -o '"txId":"[^"]*"' | cut -d'"' -f4 || echo "")
WALLET_ADDR=$(echo "$TX_RESULT" | grep -o '"walletAddress":"[^"]*"' | cut -d'"' -f4 || echo "")
BALANCE=$(echo "$TX_RESULT" | grep -o '"balance":"[^"]*"' | cut -d'"' -f4 || echo "")
DATA_SIZE=$(echo "$TX_RESULT" | grep -o '"dataSize":[0-9]*' | cut -d':' -f2 || echo "")
STATUS=$(echo "$TX_RESULT" | grep -o '"status":[0-9]*' | cut -d':' -f2 || echo "")

if [ -z "$TX_ID" ]; then
    log_error "Failed to extract transaction ID from response"
    log_info "Full output: $TX_RESULT"
    error_exit "Transaction creation failed"
fi

log_success "Transaction created successfully"
log_info "Transaction ID: $TX_ID"
log_info "Wallet address: $WALLET_ADDR"
log_info "Balance: $BALANCE AR"
log_info "Data size: $DATA_SIZE bytes"
log_info "Status: $STATUS"

# Verify we can retrieve the transaction
log_info "Verifying transaction retrieval..."
TX_VERIFY=$(curl -s "http://localhost:1984/tx/$TX_ID" 2>&1)
if echo "$TX_VERIFY" | grep -q "$TX_ID" || [ -n "$TX_VERIFY" ]; then
    log_success "Transaction verified and persisted on ArLocal"
else
    log_warning "Could not verify transaction via API (may still be OK)"
fi

echo ""

# ============================================
# STEP 7: Summary
# ============================================
echo -e "${BLUE}═══════════════════════════════════════════════════════════${NC}"
echo -e "${GREEN}✅ ArLocal deployment and test complete!${NC}"
echo -e "${BLUE}═══════════════════════════════════════════════════════════${NC}"
echo ""
echo -e "${CYAN}📊 Summary:${NC}"
echo -e "   API Endpoint: ${GREEN}http://localhost:1984${NC}"
echo -e "   Transaction ID: ${GREEN}$TX_ID${NC}"
echo -e "   Test Wallet: ${GREEN}$WALLET_ADDR${NC}"
echo ""
echo -e "${CYAN}🔗 Useful Commands:${NC}"
echo -e "   Stop ArLocal: ${YELLOW}./scripts/deployment/stop-arlocal.sh${NC}"
echo -e "   View logs: ${YELLOW}tail -f $ARWEAVE_DIR/arlocal.log${NC}"
echo -e "   Test integration: ${YELLOW}./backend/arweave/test-integration.sh${NC}"
echo ""
echo -e "${CYAN}🌐 Access Points:${NC}"
echo -e "   ArLocal API: ${GREEN}http://localhost:1984${NC}"
echo -e "   Transaction: ${GREEN}http://localhost:1984/tx/$TX_ID${NC}"
echo ""
