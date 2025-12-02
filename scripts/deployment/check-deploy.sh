#!/bin/bash
echo "🔍 Checking for running processes..."

# Check Solana
if pgrep -f "solana-test-validator" > /dev/null; then
    echo "⚠️  Solana test validator is running"
    ps aux | grep solana-test-validator | grep -v grep
else
    echo "✅ No Solana test validator running"
fi

# Check DFX
if pgrep -f "dfx start" > /dev/null; then
    echo "⚠️  DFX replica is running"
    ps aux | grep "dfx start" | grep -v grep
else
    echo "✅ No DFX replica running"
fi

# Check ports
echo ""
echo "🔍 Checking ports..."
if lsof -i :8899 > /dev/null 2>&1; then
    echo "⚠️  Port 8899 (Solana) is in use"
    lsof -i :8899
fi

if lsof -i :4943 > /dev/null 2>&1; then
    echo "⚠️  Port 4943 (DFX) is in use"
    lsof -i :4943
fi