import type { Principal } from '@dfinity/principal';
import type { ActorMethod } from '@dfinity/agent';
import type { IDL } from '@dfinity/candid';

export type MerkleRoot = Uint8Array | number[];
export type ProposalId = string;
export type Result = { 'ok' : MerkleRoot } |
  { 'err' : string };
export type Result_1 = {
    'ok' : {
      'no' : bigint,
      'uri' : string,
      'yes' : bigint,
      'root' : MerkleRoot,
    }
  } |
  { 'err' : string };
export type Result_2 = { 'ok' : string } |
  { 'err' : string };
export type VoteOption = bigint;
export type VoterId = string;
export interface _SERVICE {
  'getMerkleRoot' : ActorMethod<[ProposalId], [] | [MerkleRoot]>,
  'getProposalState' : ActorMethod<
    [ProposalId],
    [] | [
      {
        'noVotes' : bigint,
        'voteCount' : bigint,
        'yesVotes' : bigint,
        'isFinalized' : boolean,
        'merkleRoot' : MerkleRoot,
        'storageUri' : string,
      }
    ]
  >,
  'initializeProposal' : ActorMethod<[ProposalId], Result_2>,
  'orchestrate' : ActorMethod<[ProposalId], Result_1>,
  'processVote' : ActorMethod<[ProposalId, VoterId, VoteOption], Result>,
}
export declare const idlFactory: IDL.InterfaceFactory;
export declare const init: (args: { IDL: typeof IDL }) => IDL.Type[];
