#!/bin/bash
set -e

# Colors
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Get script directory and project root
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

# Function to perform full teardown
full_teardown() {
    echo -e "${YELLOW}🧹 Performing full teardown...${NC}"
    
    # Stop ArLocal
    echo -e "${YELLOW}  Stopping ArLocal...${NC}"
    if lsof -ti:1984 > /dev/null 2>&1; then
        kill $(lsof -ti:1984) 2>/dev/null || true
        sleep 1
    fi
    pkill -f "arlocal" 2>/dev/null || true
    
    # Stop Solana validator
    echo -e "${YELLOW}  Stopping Solana validator...${NC}"
    pkill -f "solana-test-validator" 2>/dev/null || true
    if lsof -ti:8899 > /dev/null 2>&1; then
        kill $(lsof -ti:8899) 2>/dev/null || true
        sleep 1
    fi
    
    # Stop DFX/ICP
    echo -e "${YELLOW}  Stopping ICP replica...${NC}"
    cd "$PROJECT_ROOT/backend/icp" 2>/dev/null && dfx stop 2>/dev/null || true
    pkill -f "dfx" 2>/dev/null || true
    if lsof -ti:8080 > /dev/null 2>&1; then
        kill $(lsof -ti:8080) 2>/dev/null || true
        sleep 1
    fi
    if lsof -ti:4943 > /dev/null 2>&1; then
        kill $(lsof -ti:4943) 2>/dev/null || true
        sleep 1
    fi
    
    # Clean up test-ledger if it exists
    if [ -d "$PROJECT_ROOT/test-ledger" ]; then
        echo -e "${YELLOW}  Cleaning test-ledger...${NC}"
        rm -rf "$PROJECT_ROOT/test-ledger"
    fi
    
    # Clean up ICP state
    if [ -d "$PROJECT_ROOT/backend/icp/.dfx/local" ]; then
        echo -e "${YELLOW}  Cleaning ICP local state...${NC}"
        rm -rf "$PROJECT_ROOT/backend/icp/.dfx/local"
    fi
    
    sleep 2
    echo -e "${GREEN}  ✅ Teardown complete${NC}"
}

# ============================================
# START: Full Teardown
# ============================================
echo -e "${BLUE}🚀 Starting Full Stack Deployment (Solana + ICP + Arweave)${NC}"
echo -e "${YELLOW}⚠️  This will tear down all existing services and start fresh${NC}"
full_teardown

# Check dependencies
echo -e "${YELLOW}🔍 Checking dependencies...${NC}"
if ! command -v anchor &> /dev/null; then
    echo "❌ Anchor not found. Please install Anchor."
    exit 1
fi
if ! command -v dfx &> /dev/null; then
    echo "❌ DFX not found. Please install DFX (Internet Computer SDK)."
    exit 1
fi
if ! command -v node &> /dev/null; then
    echo "❌ Node.js not found. Please install Node.js to run ArLocal."
    exit 1
fi
if ! command -v npm &> /dev/null; then
    echo "❌ npm not found. Please install npm."
    exit 1
fi

# ============================================
# 0. Setup ArLocal
# ============================================
echo -e "${YELLOW}0️⃣  Setting up ArLocal (Local Arweave Gateway)...${NC}"
cd "$PROJECT_ROOT/backend/arweave"

# Install ArLocal if not already installed
if [ ! -d "node_modules/arlocal" ]; then
    echo "Installing ArLocal..."
    npm install
fi

# Start ArLocal (fresh start)
echo "Starting ArLocal..."
chmod +x start-arlocal.sh 2>/dev/null || true
./start-arlocal.sh 2>/dev/null || npx arlocal > /dev/null 2>&1 &
sleep 3

# Verify ArLocal is running
if ! curl -s http://localhost:1984/info > /dev/null 2>&1; then
    echo -e "${RED}❌ Failed to start ArLocal${NC}"
    exit 1
fi
echo -e "${GREEN}✅ ArLocal running on http://localhost:1984${NC}"

cd "$PROJECT_ROOT"

# ============================================
# 1. Start Local Solana Validator (from project root)
# ============================================
echo -e "${YELLOW}1️⃣  Starting Local Solana Validator (from project root)...${NC}"

# Ensure we're in project root
cd "$PROJECT_ROOT"

# Start validator with --reset to clear all state
echo "Starting validator with --reset (clears all localnet state)..."
solana-test-validator \
    --reset \
    --quiet \
    --ledger "$PROJECT_ROOT/test-ledger" \
    > /dev/null 2>&1 &

VALIDATOR_PID=$!
sleep 8  # Give validator time to initialize

# Verify validator is running
if ! curl -s http://localhost:8899 > /dev/null 2>&1; then
    echo -e "${RED}❌ Failed to start Solana validator${NC}"
    exit 1
fi
echo -e "${GREEN}✅ Solana validator running on http://localhost:8899${NC}"

# Set Solana config to localnet
solana config set --url http://localhost:8899 > /dev/null 2>&1

# Airdrop SOL to default wallet for deployment
echo "Airdropping SOL to default wallet..."
solana airdrop 10 > /dev/null 2>&1 || sleep 2 && solana airdrop 10 > /dev/null 2>&1

# ============================================
# 2. Build & Deploy Solana Program
# ============================================
echo -e "${YELLOW}2️⃣  Building & Deploying Solana Program...${NC}"
cd "$PROJECT_ROOT/backend/solana"

echo "Building..."
anchor build

echo "Deploying..."
PROGRAM_ID=$(anchor keys list | grep voting | awk '{print $2}')
echo "Program ID: $PROGRAM_ID"

anchor deploy

# Copy IDL
echo "Copying IDL to frontend..."
cp target/idl/voting.json "$PROJECT_ROOT/frontend/public/voting.json" 2>/dev/null || true

cd "$PROJECT_ROOT"

# ============================================
# 3. Start Local ICP Replica
# ============================================
echo -e "${YELLOW}3️⃣  Starting Local ICP Replica...${NC}"
cd "$PROJECT_ROOT/backend/icp"

# Ensure port 4943 is free (standard DFX port)
if lsof -ti:4943 > /dev/null 2>&1; then
    echo "Freeing port 4943..."
    kill $(lsof -ti:4943) 2>/dev/null || true
    sleep 2
fi

# Start fresh replica with --clean to reset state
echo "Starting ICP replica with --clean (resets all state)..."
dfx start --background --clean
sleep 8  # Give replica time to initialize

# Verify replica is running
if ! curl -s http://localhost:4943/api/v2/status > /dev/null 2>&1; then
    echo -e "${RED}❌ Failed to start ICP replica${NC}"
    exit 1
fi
echo -e "${GREEN}✅ ICP replica running on http://localhost:4943${NC}"

# ============================================
# 4. Deploy ICP Canister
# ============================================
echo -e "${YELLOW}4️⃣  Deploying ICP Canister...${NC}"
dfx deploy

# Get Canister ID
CANISTER_ID=$(dfx canister id voting_canister)
echo -e "${GREEN}✅ ICP Canister Deployed: $CANISTER_ID${NC}"

cd "$PROJECT_ROOT"

# ============================================
# 5. Update Frontend Config
# ============================================
echo -e "${YELLOW}5️⃣  Updating Frontend Configuration...${NC}"
cat > "$PROJECT_ROOT/frontend/.env.local" <<EOF
VITE_SOLANA_NETWORK=localnet
VITE_SOLANA_RPC_HOST=http://127.0.0.1:8899
VITE_ICP_CANISTER_ID=$CANISTER_ID
VITE_IC_HOST=http://127.0.0.1:4943
EOF

# ============================================
# Summary
# ============================================
echo ""
echo -e "${GREEN}✨ Deployment Complete!${NC}"
echo -e "   ArLocal: http://localhost:1984"
echo -e "   Solana Program: $PROGRAM_ID"
echo -e "   ICP Canister: $CANISTER_ID"
echo -e "   Frontend Configured: frontend/.env.local"
echo ""
echo -e "${BLUE}Services Running:${NC}"
echo -e "   - ArLocal: http://localhost:1984 (Arweave gateway)"
echo -e "   - Solana: http://localhost:8899 (ledger: test-ledger/)"
echo -e "   - ICP: http://localhost:4943"
echo ""
echo -e "${BLUE}To start frontend:${NC}"
echo -e "cd frontend && npm run dev"
echo ""
echo -e "${BLUE}To stop all services:${NC}"
echo -e "./scripts/deployment/undeploy.sh"
echo ""
echo -e "${YELLOW}💡 Note: All services are running with fresh/reset state${NC}"

# ============================================
# END: Optional Teardown (commented out by default)
# ============================================
# Uncomment the line below if you want automatic teardown at end
# full_teardown
