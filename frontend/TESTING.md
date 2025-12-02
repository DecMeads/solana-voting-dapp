# Testing Setup

## Current Testing Approach

For now, we're using the existing Anchor test suite in `backend/solana/tests/voting.ts`. These tests verify:
- Proposal creation
- Voting functionality
- Double-vote prevention
- Multiple voters/proposals

## Running Backend Tests

```bash
cd backend/solana
anchor test
```

## Frontend Testing (Future)

For frontend testing, we can set up:

1. **Vitest** - Fast unit tests for utilities
   ```bash
   npm install -D vitest @vitest/ui
   ```

2. **React Testing Library** - Component tests
   ```bash
   npm install -D @testing-library/react @testing-library/jest-dom
   ```

3. **Cypress** - E2E tests (optional, for full integration)
   ```bash
   npm install -D cypress
   ```

## Manual Testing Checklist

- [ ] Connect wallet
- [ ] View dashboard (should show proposals if any exist)
- [ ] Create a new proposal
- [ ] View all proposals
- [ ] View individual proposal
- [ ] Cast a vote (when voting UI is added)

## Debugging

Check browser console for:
- IDL loading errors
- Program initialization errors
- Transaction errors
- Account fetch errors

