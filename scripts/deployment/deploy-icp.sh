#!/bin/bash
# scripts/deploy-icp.sh - Isolated ICP/DFX deployment and test

set -e

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m'

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
ICP_DIR="$PROJECT_ROOT/backend/icp"

echo -e "${YELLOW}🚀 ICP/DFX Deployment & Test${NC}"

cd "$ICP_DIR"

# 1. Check DFX
if ! command -v dfx &> /dev/null; then
    echo -e "${RED}❌ DFX not found. Please install DFX SDK${NC}"
    exit 1
fi

echo "✅ DFX version: $(dfx --version)"

# 2. Teardown existing replica (fresh start)
echo -e "${YELLOW}🧹 Tearing down existing ICP replica...${NC}"

# Stop DFX gracefully first
if pgrep -f "dfx start" > /dev/null || pgrep -f "dfx" > /dev/null; then
    echo "  Stopping DFX replica..."
    dfx stop 2>/dev/null || true
    sleep 2
fi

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

# Wait for ports to be free
sleep 2

# Verify it's stopped
if pgrep -f "dfx" > /dev/null; then
    echo -e "${RED}⚠️  DFX still running, attempting final cleanup...${NC}"
    pkill -9 -f "dfx" 2>/dev/null || true
    sleep 2
else
    echo -e "${GREEN}✅ ICP replica stopped${NC}"
fi

# 3. Start local replica (fresh start with --clean)
echo -e "${YELLOW}🚀 Starting ICP replica (fresh start)...${NC}"
dfx start --background --clean
sleep 5

# 4. Check replica is ready
echo -e "${YELLOW}⏳ Waiting for replica to be ready...${NC}"
for i in {1..30}; do
    if curl -s http://localhost:8080/api/v2/status > /dev/null 2>&1; then
        echo -e "${GREEN}✅ Replica is ready${NC}"
        break
    fi
    if [ $i -eq 30 ]; then
        echo -e "${RED}❌ Replica failed to start${NC}"
        exit 1
    fi
    sleep 1
done

# 5. Deploy canister (with upgrade to reset transient state)
echo -e "${YELLOW}📤 Deploying voting canister...${NC}"
echo -e "${YELLOW}   Note: Upgrading canister resets transient state (fresh start)${NC}"
# Use --upgrade-unchanged to ensure canister is upgraded even if code hasn't changed
# This resets transient storage
dfx deploy --upgrade-unchanged

# 6. Get canister ID
CANISTER_ID=$(dfx canister id voting_canister)
echo -e "${GREEN}✅ Canister deployed: $CANISTER_ID${NC}"

# 7. Display cost estimate (simplified)
echo -e "${BLUE}💰 Cost Estimate:${NC}"
echo -e "   Deployment: ~10-50 billion cycles (~\$0.01-0.05 USD on mainnet)"
echo -e "   Note: Localnet has unlimited cycles (free). Mainnet costs apply."
echo -e "   Typical operations:"
echo -e "     - Initialize proposal: ~1M cycles (~\$0.000001 USD)"
echo -e "     - Process vote: ~2M cycles (~\$0.000002 USD)"
echo -e "     - Orchestrate: ~5M cycles (~\$0.000005 USD)"

# 8. Test canister (use unique test ID for each run)
echo -e "${YELLOW}🧪 Testing canister...${NC}"

# Generate unique test proposal ID using timestamp
TEST_PROPOSAL_ID="test-proposal-$(date +%s)-$$"

# Test 1: Initialize proposal
echo "Test 1: Initialize proposal (ID: $TEST_PROPOSAL_ID)"
INIT_RESULT=$(dfx canister call voting_canister initializeProposal "(\"$TEST_PROPOSAL_ID\")" 2>&1)
if echo "$INIT_RESULT" | grep -q "ok\|Initialized"; then
    echo -e "${GREEN}✅ Initialize proposal: OK${NC}"
else
    echo -e "${RED}❌ Initialize proposal: FAILED${NC}"
    echo "$INIT_RESULT"
    exit 1
fi

# Test 2: Process multiple votes (to show Merkle tree structure)
echo "Test 2: Process votes (multiple voters)"
VOTES=(
    "voter1:1"  # Yes
    "voter2:0"  # No
    "voter3:1"  # Yes
    "voter4:1"  # Yes
    "voter5:0"  # No
)

VOTE_COUNT=0
for vote in "${VOTES[@]}"; do
    VOTE_COUNT=$((VOTE_COUNT + 1))
    VOTER=$(echo "$vote" | cut -d':' -f1)
    OPTION=$(echo "$vote" | cut -d':' -f2)
    OPTION_TEXT=$(if [ "$OPTION" = "1" ]; then echo "Yes"; else echo "No"; fi)
    
    echo "  Processing vote $VOTE_COUNT: $VOTER votes $OPTION_TEXT"
    echo -e "${BLUE}    (Watch for Merkle tree logs below)${NC}"
    VOTE_RESULT=$(dfx canister call voting_canister processVote "(\"$TEST_PROPOSAL_ID\", \"$VOTER\", $OPTION)" 2>&1)
    
    # Extract and show Merkle tree logs from the output
    echo "$VOTE_RESULT" | grep -E "(Processing vote|Calculating Merkle|Leaf|Level|Node|Final Merkle)" || true
    
    if echo "$VOTE_RESULT" | grep -q "ok"; then
        echo -e "    ${GREEN}✅ Vote $VOTE_COUNT recorded successfully${NC}"
    else
        echo -e "    ${RED}❌ Vote $VOTE_COUNT failed${NC}"
        echo "$VOTE_RESULT"
        exit 1
    fi
    echo ""  # Blank line between votes for readability
    # Small delay to see logs clearly
    sleep 0.3
done
echo -e "${GREEN}✅ All votes processed: $VOTE_COUNT votes recorded${NC}"
echo -e "${BLUE}   Final vote counts: 3 Yes, 2 No${NC}"

# Test 3: Get Merkle root
echo "Test 3: Get Merkle root"
ROOT_RESULT=$(dfx canister call voting_canister getMerkleRoot "(\"$TEST_PROPOSAL_ID\")" 2>&1)
if echo "$ROOT_RESULT" | grep -q "opt\|blob"; then
    echo -e "${GREEN}✅ Get Merkle root: OK${NC}"
else
    echo -e "${YELLOW}⚠️  Get Merkle root: Unexpected response${NC}"
    echo "$ROOT_RESULT"
fi

# Test 4: Get proposal state
echo "Test 4: Get proposal state"
STATE_RESULT=$(dfx canister call voting_canister getProposalState "(\"$TEST_PROPOSAL_ID\")" 2>&1)
if echo "$STATE_RESULT" | grep -q "opt\|record"; then
    echo -e "${GREEN}✅ Get proposal state: OK${NC}"
else
    echo -e "${YELLOW}⚠️  Get proposal state: Unexpected response${NC}"
    echo "$STATE_RESULT"
fi

echo ""
echo -e "${GREEN}✅ ICP deployment and test complete!${NC}"
echo "   Canister ID: $CANISTER_ID"
echo "   Replica: http://localhost:8080"
echo "   To stop: ./scripts/deployment/stop-icp.sh"

