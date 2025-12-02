# Scripts Directory Structure

All scripts have been reorganized into subdirectories for better organization.

## Directory Structure

```
scripts/
├── deployment/          # Deployment and service management scripts
│   ├── deploy-all.sh           # Full stack deployment (Solana + ICP + Arweave)
│   ├── deploy-arlocal.sh       # Isolated ArLocal deployment and test
│   ├── deploy-icp.sh           # Isolated ICP/DFX deployment and test
│   ├── deploy-program.sh       # Solana program deployment
│   ├── deploy-frontend.sh      # Frontend build and deployment
│   ├── stop-arlocal.sh         # Stop ArLocal service
│   ├── stop-icp.sh              # Stop ICP replica
│   ├── undeploy.sh              # Stop all services
│   ├── update-idl.sh            # Update IDL in frontend
│   └── check-deploy.sh          # Check running services
│
└── test-util/           # Testing and utility scripts
    ├── stress-test.ts           # Stress test with multiple votes
    ├── test-merkle-flow.ts      # Test full Merkle flow
    ├── get-proposal.ts          # Get proposal details
    ├── list-proposals.ts        # List all proposals
    ├── list-votes.ts            # List votes for a proposal
    ├── contract-stats.ts         # Contract statistics
    └── health-check.ts          # Health check for all services
```

## Updated Path References

All scripts and documentation have been updated to use the new paths:

### Deployment Scripts
- `./scripts/deployment/deploy-all.sh` - Full stack deployment
- `./scripts/deployment/deploy-arlocal.sh` - ArLocal only
- `./scripts/deployment/deploy-icp.sh` - ICP only
- `./scripts/deployment/deploy-program.sh` - Solana only
- `./scripts/deployment/undeploy.sh` - Stop all services

### Test Scripts
- `npx ts-node scripts/test-util/stress-test.ts <PROPOSAL>`
- `npx ts-node scripts/test-util/get-proposal.ts <PROPOSAL>`
- `npx ts-node scripts/test-util/list-proposals.ts`
- etc.

### Backend Paths
- Updated all references from `backend/voting` to `backend/solana`
- All scripts now use proper `PROJECT_ROOT` calculation for portability

## Quick Reference

### Deploy Everything
```bash
./scripts/deployment/deploy-all.sh
```

### Deploy Individual Services
```bash
./scripts/deployment/deploy-arlocal.sh    # ArLocal
./scripts/deployment/deploy-icp.sh        # ICP
./scripts/deployment/deploy-program.sh localnet  # Solana
```

### Stop Services
```bash
./scripts/deployment/undeploy.sh          # Stop all
./scripts/deployment/stop-arlocal.sh      # Stop ArLocal only
./scripts/deployment/stop-icp.sh          # Stop ICP only
```

### Run Tests
```bash
npx ts-node scripts/test-util/health-check.ts
npx ts-node scripts/test-util/stress-test.ts <PROPOSAL_ADDRESS> 100
```

