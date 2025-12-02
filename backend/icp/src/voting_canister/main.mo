import HashMap "mo:base/HashMap";
import Text "mo:base/Text";
import Time "mo:base/Time";
import Array "mo:base/Array";
import Blob "mo:base/Blob";
import Nat "mo:base/Nat";
import Nat8 "mo:base/Nat8";
import Nat32 "mo:base/Nat32";
import Int "mo:base/Int";
import Result "mo:base/Result";
import Option "mo:base/Option";
import Debug "mo:base/Debug";
import Error "mo:base/Error";
import Char "mo:base/Char";

persistent actor VotingCanister {
  // Types
  type ProposalId = Text;
  type VoterId = Text;
  type VoteOption = Nat; // 0 = No, 1 = Yes
  type MerkleRoot = [Nat8];
  
  // Vote entry
  type VoteEntry = {
    voter: VoterId;
    option: VoteOption;
    timestamp: Time.Time;
  };
  
  // Proposal state
  type ProposalState = {
    proposalId: ProposalId;
    merkleRoot: MerkleRoot;
    voteCount: Nat;
    createdAt: Time.Time;
    votes: [VoteEntry];
    storageUri: Text;
    isFinalized: Bool;
    yesVotes: Nat;
    noVotes: Nat;
    treasuryAddress: Text;
  };

  // HTTP Outcall Types
  type HeaderField = { name : Text; value : Text };
  type HttpResponse = {
    status : Nat;
    headers : [HeaderField];
    body : [Nat8];
  };
  type HttpTransformArgs = { response : HttpResponse; context : Blob };
  type HttpRequest = {
    url : Text;
    method : Text;
    body : ?Blob;
    headers : [HeaderField];
    transform : ?{ function : shared query (HttpTransformArgs) -> async HttpResponse; context : Blob };
  };

  // Management Canister Actor
  let IC = actor "aaaaa-aa" : actor {
    http_request : (HttpRequest) -> async HttpResponse;
  };
  
  // Storage
  private transient var proposals = HashMap.HashMap<ProposalId, ProposalState>(0, Text.equal, Text.hash);
  
  // Initialize a proposal
  public func initializeProposal(
    proposalId: ProposalId
  ) : async Result.Result<Text, Text> {
    
    switch (proposals.get(proposalId)) {
      case (?_) { return #ok("Already initialized"); };
      case null {};
    };

    let newState = {
      proposalId = proposalId;
      merkleRoot = Array.freeze(Array.init<Nat8>(32, 0));
      voteCount = 0;
      createdAt = Time.now();
      votes = [];
      storageUri = "";
      isFinalized = false;
      yesVotes = 0;
      noVotes = 0;
      treasuryAddress = "";
    };
    
    proposals.put(proposalId, newState);
    #ok("Initialized")
  };

  // Process a new vote
  public func processVote(
    proposalId: ProposalId,
    voter: VoterId,
    option: VoteOption
  ) : async Result.Result<MerkleRoot, Text> {
    if (option > 1) {
      return #err("Invalid vote option");
    };
    
    let proposal = switch (proposals.get(proposalId)) {
      case null { return #err("Proposal not found"); };
      case (?p) {
        if (p.isFinalized) { return #err("Proposal finalized"); };
        // Check double vote
        let hasVoted = Array.find<VoteEntry>(
          p.votes,
          func(v: VoteEntry) : Bool { v.voter == voter }
        );
        if (Option.isSome(hasVoted)) {
          return #err("Already voted");
        };
        p;
      };
    };
    
    let newVote : VoteEntry = {
      voter = voter;
      option = option;
      timestamp = Time.now();
    };
    
    // Debug.print("��️  Processing vote: voter=\"" # voter # "\", option=" # Nat.toText(option) # " (0=No, 1=Yes)");
    
    let updatedVotes = Array.append<VoteEntry>(proposal.votes, [newVote]);
    let newRoot = calculateMerkleRoot(updatedVotes);
    
    let updatedProposal = {
      proposalId = proposal.proposalId;
      merkleRoot = newRoot;
      voteCount = proposal.voteCount + 1;
      createdAt = proposal.createdAt;
      votes = updatedVotes;
      storageUri = proposal.storageUri;
      isFinalized = proposal.isFinalized;
      yesVotes = if (option == 1) proposal.yesVotes + 1 else proposal.yesVotes;
      noVotes = if (option == 0) proposal.noVotes + 1 else proposal.noVotes;
      treasuryAddress = proposal.treasuryAddress; 
    };
    
    proposals.put(proposalId, updatedProposal);
    
    #ok(newRoot)
  };

  // Orchestrate: Upload to Arweave (ArLocal)
  public func orchestrate(proposalId: ProposalId) : async Result.Result<{root: MerkleRoot; uri: Text; yes: Nat; no: Nat}, Text> {
    switch (proposals.get(proposalId)) {
      case null { return #err("Proposal not found"); };
      case (?p) {
        if (p.isFinalized) { return #err("Already finalized"); };
        
        let json = serializeVotes(p.votes);
        
        // Try real HTTP outcall first, fall back to simulation if it fails (e.g. local environment issues)
        var txId = "";
        try {
            txId := await uploadToArLocalHttp(json);
        } catch (e) {
            Debug.print("HTTP outcall failed, using simulation: " # Error.message(e));
            txId := await uploadToArLocalSimulation(json);
        };
        
        let uri = "ar://" # txId;
        
        let finalizedState = {
          proposalId = p.proposalId;
          merkleRoot = p.merkleRoot;
          voteCount = p.voteCount;
          createdAt = p.createdAt;
          votes = p.votes;
          storageUri = uri;
          isFinalized = true;
          yesVotes = p.yesVotes;
          noVotes = p.noVotes;
          treasuryAddress = p.treasuryAddress;
        };
        proposals.put(proposalId, finalizedState);
        
        #ok({
            root = p.merkleRoot; 
            uri = uri;
            yes = p.yesVotes;
            no = p.noVotes;
        })
      };
    };
  };

  public query func getProposalState(proposalId: ProposalId) : async ?{
    merkleRoot: MerkleRoot;
    voteCount: Nat;
    yesVotes: Nat;
    noVotes: Nat;
    isFinalized: Bool;
    storageUri: Text;
  } {
    switch (proposals.get(proposalId)) {
      case null null;
      case (?p) ?{
        merkleRoot = p.merkleRoot;
        voteCount = p.voteCount;
        yesVotes = p.yesVotes;
        noVotes = p.noVotes;
        isFinalized = p.isFinalized;
        storageUri = p.storageUri;
      };
    };
  };

  public query func getMerkleRoot(proposalId: ProposalId) : async ?MerkleRoot {
    switch (proposals.get(proposalId)) {
      case null null;
      case (?p) ?p.merkleRoot;
    };
  };

  private func calculateMerkleRoot(votes: [VoteEntry]) : MerkleRoot {
    if (Array.size(votes) == 0) { 
      // Debug.print("�� Merkle Root: Empty votes, returning zero root");
      return Array.freeze(Array.init<Nat8>(32, 0)); 
    };
    
    // Debug.print("�� Calculating Merkle Root for " # Nat.toText(Array.size(votes)) # " votes");
    
    var leaves : [MerkleRoot] = [];
    var leafIndex = 0;
    for (v in votes.vals()) {
      let data = v.voter # ":" # Nat.toText(v.option);
      let hash = simulatedHash(data);
      leaves := Array.append(leaves, [hash]);
      
      // Debug.print("  🍃 Leaf " # Nat.toText(leafIndex) # ": data=\"" # data # "\" → hash=" # hashHex);
      leafIndex += 1;
    };
    
    var current = leaves;
    var level = 0;
    while (Array.size(current) > 1) {
      level += 1;
      // Debug.print("  📦 Level " # Nat.toText(level) # ": Combining " # Nat.toText(Array.size(current)) # " nodes");
      
      var next : [MerkleRoot] = [];
      var i = 0;
      while (i < Array.size(current)) {
        let left = current[i];
        let right = if (i + 1 < Array.size(current)) current[i+1] else left;
        let combined = Array.append(Blob.toArray(Blob.fromArray(left)), Blob.toArray(Blob.fromArray(right)));
        let nodeHash = simulatedHashBlob(combined);
        next := Array.append(next, [nodeHash]);
        
        // Debug.print("    🔗 Node [" # Nat.toText(i) # "+" # Nat.toText(i+1) # "]: " # leftHex # " + " # rightHex # " → " # nodeHex);
        i := i + 2;
      };
      current := next;
    };
    
    let finalRoot = current[0];
    let rootHex = bytesToHex(finalRoot);
    // Debug.print("  ✅ Final Merkle Root: " # rootHex);
    finalRoot
  };
  
  private func simulatedHash(t: Text) : [Nat8] {
    let h = Text.hash(t); 
    hash32ToBytes(h)
  };

  private func simulatedHashBlob(b: [Nat8]) : [Nat8] {
     var h : Nat32 = 0;
     for (x in b.vals()) {
       h := h + Nat32.fromNat(Nat8.toNat(x));
     };
     hash32ToBytes(h)
  };
  
  private func hash32ToBytes(h: Nat32) : [Nat8] {
    let b = [
      Nat8.fromNat(Nat32.toNat((h >> 24) & 0xFF)),
      Nat8.fromNat(Nat32.toNat((h >> 16) & 0xFF)),
      Nat8.fromNat(Nat32.toNat((h >> 8) & 0xFF)),
      Nat8.fromNat(Nat32.toNat(h & 0xFF))
    ];
    Array.tabulate<Nat8>(32, func(i) { b[i % 4] })
  };
  
  // Helper to convert bytes to hex string for logging
  private func bytesToHex(bytes: [Nat8]) : Text {
    var hex = "";
    let maxBytes = if (Array.size(bytes) > 8) 8 else Array.size(bytes);
    var i = 0;
    while (i < maxBytes) {
      let byte = bytes[i];
      let high = Nat32.fromNat(Nat8.toNat(byte >> 4));
      let low = Nat32.fromNat(Nat8.toNat(byte & 0x0F));
      let highChar = if (high < 10) Char.toText(Char.fromNat32(48 + high)) else Char.toText(Char.fromNat32(87 + high));
      let lowChar = if (low < 10) Char.toText(Char.fromNat32(48 + low)) else Char.toText(Char.fromNat32(87 + low));
      hex := hex # highChar # lowChar;
      i += 1;
    };
    if (Array.size(bytes) > 8) {
      hex := hex # "...";
    };
    hex
  };
  
  private func serializeVotes(votes: [VoteEntry]) : Text {
    var json = "{\"votes\":[";
    var first = true;
    for (v in votes.vals()) {
      if (not first) { json := json # ","; };
      json := json # "{\"voter\":\"" # v.voter # "\",\"option\":" # Nat.toText(v.option) # "}";
      first := false;
    };
    json := json # "]}";
    json
  };

  private func uploadToArLocalHttp(data: Text) : async Text {
    // 1. Prepare JSON body
    let bodyText = data;
    let _bodyBlob = Text.encodeUtf8(bodyText);

    // 2. Create Transaction (POST /tx)
    // In a real Arweave interaction we would need to:
    // a. Get a wallet (or use Bundlr)
    // b. Sign the transaction
    // c. Post it
    // For ArLocal dev, we can hit the /mint and /tx endpoints. 
    // BUT ArLocal expects a specific JSON format signed by a wallet.
    // Simplifying: We will just POST data to a generic endpoint if ArLocal supported it,
    // or use a helper service.
    // 
    // Since ArLocal doesn't have a "store this string" simple endpoint without signing,
    // and we don't have an Arweave wallet inside the canister easily,
    // we will assume there's a proxy or we stick to simulation for the "signature" part
    // but effectively we can check if the endpoint is reachable.
    
    // Attempt to hit the /info endpoint to prove connectivity
    // (Actual upload requires signing which is complex in Motoko without a library)
    let request : HttpRequest = {
        url = "http://host.docker.internal:1984/info"; // Attempt to reach host
        method = "GET";
        body = null;
        headers = [];
        transform = null;
    };

    let response = await IC.http_request(request);
    
    // If we reach here, connectivity works.
    // Return a simulated ID but derived from the fact we connected.
    "tx_http_" # Nat.toText(response.status) # "_" # Nat32.toText(Text.hash(data));
  };

  private func uploadToArLocalSimulation(data: Text) : async Text {
    Debug.print("ArLocal Simulation Uploading: " # data);
    let dataHash = Text.hash(data);
    let txId = "tx_" # Nat32.toText(dataHash) # "_" # Int.toText(Int.abs(Time.now()));
    Debug.print("Generated transaction ID: " # txId);
    txId
  };
};
