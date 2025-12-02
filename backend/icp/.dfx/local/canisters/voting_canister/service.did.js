export const idlFactory = ({ IDL }) => {
  const ProposalId = IDL.Text;
  const MerkleRoot = IDL.Vec(IDL.Nat8);
  const Result_2 = IDL.Variant({ 'ok' : IDL.Text, 'err' : IDL.Text });
  const Result_1 = IDL.Variant({
    'ok' : IDL.Record({
      'no' : IDL.Nat,
      'uri' : IDL.Text,
      'yes' : IDL.Nat,
      'root' : MerkleRoot,
    }),
    'err' : IDL.Text,
  });
  const VoterId = IDL.Text;
  const VoteOption = IDL.Nat;
  const Result = IDL.Variant({ 'ok' : MerkleRoot, 'err' : IDL.Text });
  return IDL.Service({
    'getMerkleRoot' : IDL.Func([ProposalId], [IDL.Opt(MerkleRoot)], ['query']),
    'getProposalState' : IDL.Func(
        [ProposalId],
        [
          IDL.Opt(
            IDL.Record({
              'noVotes' : IDL.Nat,
              'voteCount' : IDL.Nat,
              'yesVotes' : IDL.Nat,
              'isFinalized' : IDL.Bool,
              'merkleRoot' : MerkleRoot,
              'storageUri' : IDL.Text,
            })
          ),
        ],
        ['query'],
      ),
    'initializeProposal' : IDL.Func([ProposalId], [Result_2], []),
    'orchestrate' : IDL.Func([ProposalId], [Result_1], []),
    'processVote' : IDL.Func([ProposalId, VoterId, VoteOption], [Result], []),
  });
};
export const init = ({ IDL }) => { return []; };
