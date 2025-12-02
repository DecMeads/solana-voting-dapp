# Motoko Cheat Sheet & Voting Canister Guide

## What This Canister Does

The **Voting Canister** is an ICP (Internet Computer) smart contract that:

1. **Stores Voting Data**: Maintains proposal state and vote entries in memory
2. **Computes Merkle Trees**: Builds cryptographic Merkle trees from vote data for efficient verification
3. **Orchestrates Storage**: Uploads finalized vote data to Arweave (via ArLocal in dev) and generates storage URIs
4. **Prevents Double Voting**: Validates that each voter can only vote once per proposal
5. **Tracks Vote Counts**: Maintains separate counters for Yes/No votes

### Architecture Role

This canister is the **primary vote processor** for the voting system:
- **All votes**: Processed directly by this ICP canister (no inline mode)
- **Real-time Merkle trees**: Merkle root computed incrementally with each vote
- **On Finalization**: Canister uploads all votes to Arweave and returns Merkle root + storage URI
- **Solana Integration**: Solana stores only the final Merkle root (32 bytes) for efficient on-chain verification

## What's in the Canister

### Types

```motoko
type ProposalId = Text;           // Unique proposal identifier
type VoterId = Text;              // Voter's public key/address
type VoteOption = Nat;             // 0 = No, 1 = Yes
type MerkleRoot = [Nat8];         // 32-byte Merkle root hash

type VoteEntry = {
  voter: VoterId;
  option: VoteOption;
  timestamp: Time.Time;
};

type ProposalState = {
  proposalId: ProposalId;
  merkleRoot: MerkleRoot;          // Current Merkle root
  voteCount: Nat;                  // Total votes
  createdAt: Time.Time;
  votes: [VoteEntry];             // All vote entries
  storageUri: Text;                // Arweave URI (ar://...)
  isFinalized: Bool;              // Finalization status
  yesVotes: Nat;
  noVotes: Nat;
  treasuryAddress: Text;           // Solana treasury address
};
```

### Public Functions

1. **`initializeProposal(proposalId)`**: Creates a new proposal state
2. **`processVote(proposalId, voter, option)`**: Records a vote and updates Merkle root
3. **`orchestrate(proposalId)`**: Finalizes proposal, uploads to Arweave, returns root + URI
4. **`getProposalState(proposalId)`**: Query function to get proposal status
5. **`getMerkleRoot(proposalId)`**: Query function to get current Merkle root

### Private Functions

- **`calculateMerkleRoot(votes)`**: Builds Merkle tree from vote array
- **`simulatedHash(text)`**: Hash function for leaf nodes
- **`simulatedHashBlob(bytes)`**: Hash function for internal nodes
- **`hash32ToBytes(hash)`**: Converts Nat32 hash to 32-byte array
- **`serializeVotes(votes)`**: Converts votes to JSON string
- **`uploadToArLocal(data)`**: Uploads data to ArLocal (local Arweave gateway)

### Storage

```motoko
private transient var proposals = HashMap.HashMap<ProposalId, ProposalState>(...);
```

- **`transient`**: Data is NOT persisted across canister upgrades (will be lost on upgrade)
- **HashMap**: Key-value store mapping proposal IDs to their state
- Uses `Text.equal` and `Text.hash` for key comparison

## What's Required

### Dependencies

All imports from `mo:base/*`:
- `HashMap`: Key-value storage
- `Text`: String operations
- `Time`: Timestamp functions
- `Array`: Array operations (freeze, append, etc.)
- `Blob`: Binary data handling
- `Nat/Nat8/Nat32`: Unsigned integer types
- `Int`: Signed integer type (for Time conversion)
- `Result`: Success/error handling
- `Option`: Optional value handling
- `Debug`: Print debugging

### DFX Configuration

```json
{
  "canisters": {
    "voting_canister": {
      "main": "src/voting_canister/main.mo",
      "type": "motoko"
    }
  }
}
```

### Deployment

```bash
dfx start          # Start local replica
dfx deploy         # Deploy canister
dfx canister call voting_canister initializeProposal '("proposal-123")'
```

## Motoko Cheat Sheet

### 1. Mutable vs Immutable Arrays

**Problem**: `Array.init<T>(size, value)` returns `[var T]` (mutable), but most functions expect `[T]` (immutable).

**Solution**: Use `Array.freeze()` to convert:

```motoko
// ❌ Wrong - returns [var Nat8]
let root = Array.init<Nat8>(32, 0);

// ✅ Correct - returns [Nat8]
let root = Array.freeze(Array.init<Nat8>(32, 0));
```

**Key Points**:
- `[var T]`: Mutable array (can modify elements)
- `[T]`: Immutable array (read-only)
- `Array.freeze()`: Converts mutable → immutable
- Most type signatures expect immutable arrays

### 2. Array Concatenation

**Problem**: The `#` operator is **only for Text**, not arrays.

**Solution**: Use `Array.append()`:

```motoko
// ❌ Wrong - # is for Text only
let combined = left # right;

// ✅ Correct - use Array.append
let combined = Array.append(left, right);
```

**Key Points**:
- `#`: Text concatenation only (`"hello" # "world"`)
- `Array.append<T>(a, b)`: Concatenates two arrays
- Returns new array (doesn't modify originals)

### 3. Time Type Conversion

**Problem**: `Time.now()` returns `Time.Time` (which is `Int`), but `Nat.toText()` expects `Nat`.

**Solution**: Convert via `Int`:

```motoko
// ❌ Wrong - Time.Time is Int, not Nat
let txId = "tx_" # Nat.toText(Time.now());

// ✅ Correct - convert Int to Nat or use Int.toText
let txId = "tx_" # Int.toText(Int.abs(Time.now()));
// OR
let txId = "tx_" # Nat.toText(Nat.fromIntWrap(Int.abs(Time.now())));
```

**Key Points**:
- `Time.Time` = `Int` (signed 64-bit integer)
- `Nat` = Unsigned integer (0+)
- Use `Int.abs()` to get absolute value
- Use `Int.toText()` or convert to `Nat` first

### 4. Transient Storage

**Problem**: Motoko requires explicit `transient` keyword for non-stable data structures.

**Solution**: Mark HashMap as `transient`:

```motoko
// ❌ Wrong - implicitly transient (compiler error)
private var proposals = HashMap.HashMap<...>(...);

// ✅ Correct - explicitly transient
private transient var proposals = HashMap.HashMap<...>(...);
```

**Key Points**:
- **`transient`**: Data lost on canister upgrade
- **`stable`**: Data persisted across upgrades (requires serialization)
- HashMap is transient by default, but must be explicit
- Use `stable var` for data that should survive upgrades

### 5. Option Pattern Matching

```motoko
switch (proposals.get(proposalId)) {
  case null { /* not found */ };
  case (?p) { /* found, p is ProposalState */ };
};

// Check if Option is Some
if (Option.isSome(maybeValue)) { ... };
```

### 6. Result Pattern Matching

```motoko
public func processVote(...) : async Result.Result<MerkleRoot, Text> {
  if (error) {
    return #err("Error message");
  };
  #ok(merkleRoot)
};

// Caller handles Result
switch (await processVote(...)) {
  case (#ok(root)) { /* success */ };
  case (#err(msg)) { /* error */ };
};
```

### 7. Array Operations

```motoko
// Create empty array
let arr : [Nat8] = [];

// Append element
let newArr = Array.append(arr, [element]);

// Find element
let found = Array.find<T>(arr, func(x: T) : Bool { x == target });

// Map
let mapped = Array.map<T, U>(arr, func(x: T) : U { transform(x) });

// Size
let size = Array.size(arr);

// Iterate
for (x in arr.vals()) { ... };
```

### 8. Text Operations

```motoko
// Concatenate
let combined = text1 # text2;

// Convert to/from
let text = Nat.toText(123);
let text = Int.toText(-456);
let num = Text.hash(text);  // Returns Nat32
```

### 9. Type Aliases

```motoko
type ProposalId = Text;
type MerkleRoot = [Nat8];

// Use like normal types
let id : ProposalId = "proposal-123";
```

### 10. Actor Functions

```motoko
actor MyCanister {
  // Public async (can modify state)
  public func update() : async Result.Result<Text, Text> { ... };
  
  // Public query (read-only, faster)
  public query func read() : async ?Text { ... };
  
  // Private (internal only)
  private func helper() : Nat { ... };
}
```

## Lessons Learned from These Errors

### 1. **Type System Strictness**
Motoko has a **very strict type system** with no implicit conversions. You must explicitly:
- Convert mutable to immutable (`Array.freeze`)
- Convert signed to unsigned (`Int.abs`, `Nat.fromIntWrap`)
- Use correct operators for each type (`#` for Text, `Array.append` for arrays)

### 2. **Operator Overloading Doesn't Exist**
Unlike many languages, Motoko **doesn't overload operators**:
- `#` is **only** for Text concatenation
- Arrays need explicit functions (`Array.append`, `Array.map`, etc.)
- This prevents ambiguity but requires more verbose code

### 3. **Storage Persistence is Explicit**
Motoko requires you to think about data persistence:
- `transient`: Lost on upgrade (faster, simpler)
- `stable`: Persisted across upgrades (requires serialization)
- Must be explicit - compiler won't guess

### 4. **Time is Signed, Counts are Unsigned**
- `Time.Time` = `Int` (can be negative, represents nanoseconds since epoch)
- `Nat` = Unsigned (0+)
- Always convert when mixing: `Int.abs(Time.now())` or `Nat.fromIntWrap(...)`

### 5. **Array Mutability is Visible in Types**
- `[var T]`: Mutable (can modify)
- `[T]`: Immutable (read-only)
- Type system prevents accidental mutations
- Use `Array.freeze()` when you need immutable

## Common Patterns

### Pattern 1: Initialize with Defaults

```motoko
let state = {
  field1 = defaultValue;
  field2 = Array.freeze(Array.init<Nat8>(32, 0));
  field3 = [];
  field4 = "";
};
```

### Pattern 2: Update State

```motoko
let updated = {
  proposalId = old.proposalId;  // Copy all fields
  merkleRoot = newRoot;         // Update changed fields
  voteCount = old.voteCount + 1;
  // ... rest of fields
};
proposals.put(id, updated);
```

### Pattern 3: Error Handling

```motoko
let proposal = switch (proposals.get(id)) {
  case null { return #err("Not found"); };
  case (?p) {
    if (p.isFinalized) { return #err("Finalized"); };
    p;
  };
};
```

### Pattern 4: Build Merkle Tree

```motoko
// 1. Create leaves from data
var leaves = [];
for (item in items.vals()) {
  leaves := Array.append(leaves, [hash(item)]);
};

// 2. Combine pairs until one root remains
var current = leaves;
while (Array.size(current) > 1) {
  var next = [];
  var i = 0;
  while (i < Array.size(current)) {
    let left = current[i];
    let right = if (i+1 < Array.size(current)) current[i+1] else left;
    next := Array.append(next, [hashPair(left, right)]);
    i := i + 2;
  };
  current := next;
};
current[0]  // Final root
```

## Testing Your Canister

```bash
# Deploy
dfx deploy

# Initialize proposal
dfx canister call voting_canister initializeProposal '("prop-1")'

# Process vote
dfx canister call voting_canister processVote '("prop-1", "voter-1", 1)'

# Get state
dfx canister call voting_canister getProposalState '("prop-1")'

# Orchestrate (finalize)
dfx canister call voting_canister orchestrate '("prop-1")'
```

## Resources

- [Motoko Language Reference](https://internetcomputer.org/docs/current/motoko/main/motoko)
- [Motoko Base Library](https://internetcomputer.org/docs/current/motoko/main/base)
- [DFX Documentation](https://internetcomputer.org/docs/current/developer-docs/setup/install)
- [ICP Developer Docs](https://internetcomputer.org/docs/current/developer-docs/)

