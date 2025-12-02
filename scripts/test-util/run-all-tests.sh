#!/bin/bash
set -e

# Default configuration
NUM_VOTES=5

# Parse arguments
while [[ "$#" -gt 0 ]]; do
    case $1 in
        -n|--num-votes) NUM_VOTES="$2"; shift ;;
        *) echo "Unknown parameter passed: $1"; exit 1 ;;
    esac
    shift
done

export NUM_VOTES

# Colors
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Get script directory and project root
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

echo -e "${BLUE}🧪 Running Comprehensive Test Suite${NC}"
echo -e "${BLUE}   Votes to process: ${NUM_VOTES}${NC}\n"

# Track test results
TESTS_PASSED=0
TESTS_FAILED=0

# Helper to get ICP cycles
get_icp_cycles() {
    cd "$PROJECT_ROOT/backend/icp"
    dfx canister status voting_canister 2>/dev/null | grep "Balance" | sed 's/[^0-9]//g' || echo "0"
    cd "$PROJECT_ROOT"
}

# Capture initial state
echo -e "${BLUE}📊 Snapshotting Initial State...${NC}"
CYCLES_BEFORE=$(get_icp_cycles)

# Function to run a test and track results
run_test() {
    local test_name="$1"
    local test_command="$2"
    
    echo -e "${YELLOW}Running: ${test_name}${NC}"
    if eval "$test_command"; then
        echo -e "${GREEN}✅ ${test_name} passed${NC}\n"
        TESTS_PASSED=$((TESTS_PASSED+1))
        return 0
    else
        echo -e "${RED}❌ ${test_name} failed${NC}\n"
        TESTS_FAILED=$((TESTS_FAILED+1))
        return 1
    fi
}

# Check prerequisites
echo -e "${BLUE}📋 Checking Prerequisites...${NC}"

# Check Solana validator (use -f to match full command line, and verify port is listening)
if pgrep -f "solana-test-validator" > /dev/null || curl -s http://localhost:8899 > /dev/null 2>&1; then
    echo -e "${GREEN}✅ Solana validator is running${NC}"
else
    echo -e "${RED}❌ Solana validator not running${NC}"
    echo -e "${YELLOW}   Start with: ./scripts/deployment/deploy-all.sh${NC}"
    exit 1
fi

# Check ICP replica
if pgrep -f "dfx start" > /dev/null || pgrep -f "replica" > /dev/null; then
    echo -e "${GREEN}✅ ICP replica is running${NC}"
else
    echo -e "${RED}❌ ICP replica not running${NC}"
    echo -e "${YELLOW}   Start with: cd backend/icp && dfx start${NC}"
    exit 1
fi

# Check ICP canister (need to be in ICP directory for dfx commands)
cd "$PROJECT_ROOT/backend/icp" 2>/dev/null || {
    echo -e "${RED}❌ Cannot access backend/icp directory${NC}"
    exit 1
}
if dfx canister id voting_canister > /dev/null 2>&1; then
    echo -e "${GREEN}✅ ICP canister is deployed${NC}"
else
    echo -e "${RED}❌ ICP canister not deployed${NC}"
    echo -e "${YELLOW}   Deploy with: ./scripts/deployment/deploy-all.sh${NC}"
    exit 1
fi
cd "$PROJECT_ROOT"

# Check ArLocal
if curl -s http://localhost:1984/info > /dev/null 2>&1; then
    echo -e "${GREEN}✅ ArLocal is running${NC}"
else
    echo -e "${RED}❌ ArLocal not running${NC}"
    echo -e "${YELLOW}   Start with: cd backend/arweave && npm run arlocal:start${NC}"
    exit 1
fi

echo -e "\n${BLUE}🚀 Starting Test Execution...${NC}\n"

# 1. Solana Layer Tests (Isolated)
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${BLUE}1️⃣  Solana Layer Tests (Isolated)${NC}"
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}\n"

cd "$PROJECT_ROOT/backend/solana"
run_test "Solana Layer Tests" \
    "ANCHOR_PROVIDER_URL=http://localhost:8899 ANCHOR_WALLET=~/.config/solana/voting-key-1.json anchor test --skip-local-validator --skip-build tests/solana-layer.test.ts"

# 2. ICP Layer Tests (Isolated)
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${BLUE}2️⃣  ICP Layer Tests (Isolated)${NC}"
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}\n"

cd "$PROJECT_ROOT/backend/icp"
if [ -f "tests/icp-layer.test.ts" ]; then
    run_test "ICP Layer Tests" \
        "npx ts-mocha -t 30000 tests/icp-layer.test.ts"
else
    echo -e "${YELLOW}⚠️  ICP layer tests not found, skipping...${NC}\n"
fi

# 3. Arweave/ArLocal Tests (Isolated)
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${BLUE}3️⃣  Arweave/ArLocal Tests (Isolated)${NC}"
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}\n"

cd "$PROJECT_ROOT/backend/arweave"
if [ -f "tests/arweave-layer.test.ts" ]; then
    run_test "Arweave Layer Tests" \
        "npm test"
else
    echo -e "${YELLOW}⚠️  Arweave layer tests not found, skipping...${NC}\n"
fi

# 4. Integration Tests (Full Stack)
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${BLUE}4️⃣  Integration Tests (Full Stack)${NC}"
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}\n"

cd "$PROJECT_ROOT/backend/solana"
run_test "Integration Tests" \
    "NUM_VOTES=$NUM_VOTES ANCHOR_PROVIDER_URL=http://localhost:8899 ANCHOR_WALLET=~/.config/solana/voting-key-1.json anchor test --skip-local-validator --skip-build tests/integration.test.ts"

# 5. Original Anchor Tests
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${BLUE}5️⃣  Original Anchor Tests${NC}"
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}\n"

cd "$PROJECT_ROOT/backend/solana"
run_test "Original Voting Tests" \
    "ANCHOR_PROVIDER_URL=http://localhost:8899 ANCHOR_WALLET=~/.config/solana/voting-key-1.json anchor test --skip-local-validator --skip-build tests/voting.ts"

# Calculate final stats
CYCLES_AFTER=$(get_icp_cycles)
CYCLES_USED=$((CYCLES_BEFORE - CYCLES_AFTER))
# Handle negative values if something reset (unlikely but possible in local dev)
if [ $CYCLES_USED -lt 0 ]; then CYCLES_USED=0; fi

# Summary
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${BLUE}📊 Final Cost & Performance Report${NC}"
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}\n"

echo -e "${GREEN}✅ Test Execution Summary:${NC}"
echo -e "   Total Votes Processed: ${NUM_VOTES}"
echo -e "   Tests Passed: ${TESTS_PASSED}"
if [ $TESTS_FAILED -gt 0 ]; then
    echo -e "   ${RED}Tests Failed: ${TESTS_FAILED}${NC}"
fi

echo -e "\n${YELLOW}💰 ICP Layer Costs:${NC}"
echo -e "   Cycles Start:  $(printf "%'d" $CYCLES_BEFORE)"
echo -e "   Cycles End:    $(printf "%'d" $CYCLES_AFTER)"
echo -e "   Cycles Burnt:  $(printf "%'d" $CYCLES_USED)"
# Simple conversion (1T cycles = 1 SDR ~= 1.3 USD)
# Using python if available for float math, else skip
if command -v python3 &> /dev/null; then
    COST=$(python3 -c "print(f'{${CYCLES_USED} * 0.0000000000013:.6f}')")
    echo -e "   Est. Cost:     ~$COST USD"
fi

echo -e "\n${YELLOW}💰 Solana Layer Costs:${NC}"
echo -e "   See 'Solana Cost' logs above for precise per-transaction fees."
echo -e "   Typical Create Proposal: ~0.027 SOL"
echo -e "   Typical Finalize:        ~0.000005 SOL"

echo -e "\n${YELLOW}📦 Arweave Storage:${NC}"
echo -e "   Data Stored:   ~$(($NUM_VOTES * 50)) bytes (Estimate)"
echo -e "   Transaction:   Logged in Orchestration step"

if [ $TESTS_FAILED -gt 0 ]; then
    exit 1
else
    exit 0
fi
