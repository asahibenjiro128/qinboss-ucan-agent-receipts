# Gap notes: this prototype vs the UCAN / varsig specifications

Written 16 Dec 2026, before any submission. Purpose: state plainly what
this prototype proves, what it deliberately does not claim, and what the
grant milestones would still have to do.

## What this prototype proves

- A scoped spend delegation (capability, cumulative limit, audience,
  expiry, nonce, revocation id) can be expressed as EIP-712 typed data
  whose fields a wallet owner can read before signing.
- An off-chain verifier can validate the delegation chain and each
  invocation, rejecting expired, revoked, over-limit, wrong-capability,
  wrong-audience, forged/tampered-signature, and replayed invocations
  with stable reason codes.
- Redelegation can be constrained to attenuation only (capability,
  limit, expiry never widen).
- Every invocation outcome, accepted or rejected, can produce a receipt
  binding delegation id, invocation hash, amount, remaining limit,
  timestamp, status, and reason, suitable for an audit log.
- Deterministic test vectors for the valid and invalid cases can be
  published for other implementations to check against.

## What is NOT claimed

- **Not a UCAN implementation.** Real UCAN tokens use DIDs
  (`did:key`, and for EVM accounts presumably `did:pkh`), a varsig
  header naming the signature algorithm/encoding, DAG-CBOR canonical
  encoding, CID-addressed envelopes (`ucan/dlg@…`, `ucan/inv@…` tags),
  delegation payload fields such as `iss/aud/sub/cmd/pol/nonce/exp`,
  invocation fields such as `iss/sub/cmd/args/prf`, and proof chains
  referenced by CID. This prototype uses raw EVM addresses and a
  simplified field set instead. Mapping these fields to the real
  delegation/invocation payloads, policy (`pol`) caveats, command
  (`cmd`) paths, and proof (`prf`) chains is Milestone 1 work and needs
  maintainer input on where EIP-712 sits inside varsig.
- **Not a varsig codec.** No varsig header is produced or parsed. The
  EIP-712 digest here is signed directly (secp256k1, Ethereum `v`
  convention). How an EIP-712 encoding is identified inside varsig,
  and whether the signed payload is the typed-data digest or a
  DAG-CBOR payload with an EIP-712 rendering, is an open design
  question for maintainers, not something this prototype decides.
- **Not WebAuthn.** No passkey signing/verification is implemented.
  That is Milestone 2 scope.
- **Not interop.** Vectors are generated and consumed only by this
  JavaScript prototype. No Rust or Go library has run them. The
  harness and per-language reporting are Milestone 2 scope, and cases
  a library cannot express must be reported honestly.
- **Not the Receipt specification.** The receipt JSON here is a
  prototype proposal shape. Final fields, canonical encoding, and
  validation rules belong to the UCAN Receipt spec process; this
  prototype is prior art / a worked example, not a claim of finality.
- **Not Filecoin Pay integration.** The service is a local mock of the
  off-chain validation boundary the RFP describes. No calibnet/mainnet
  contract, USDFC token, or storage deal is touched. The 6-decimal
  micro-unit assumption, the calibration chain id in the EIP-712
  domain, and the zero verifying-contract address are placeholders to
  confirm against Filecoin Pay.
- **Not production crypto.** Keccak-256 and secp256k1 are hand-rolled
  for zero-dependency readability, checked against published vectors
  (keccak256 of "" and "abc", address of private key 1, sign/recover
  roundtrip). Production code must use audited libraries. The affine
  BigInt point math is slow (~0.4 s per sign/recover); fine for a
  prototype, not for a service.

## Open questions for maintainers (to ask before submitting)

1. Where should EIP-712 live in varsig: a new encoding identifier, a
   signature scheme entry, or a rendering of the DAG-CBOR payload?
2. Identity binding: `did:pkh` for EVM accounts, and how are audience /
   executor DIDs represented in typed data a wallet can display?
3. Capability representation: `cmd` path + `pol` caveats as typed-data
   fields, or canonical-JSON caveats bound by hash? The wallet must
   show the limit readably either way.
4. Receipt fields and canonical encoding the Receipt spec expects, and
   how rejection receipts should be represented.
5. Revocation freshness model expected by executors (list, expiry-only,
   or revocation tokens), and clock-skew tolerance for `exp`.
6. Which JS/Rust/Go libraries and fixture suites are the interop
   targets, and what counts as a passing vector run.

## Competitive landscape note (found after building, 16 Dec 2026)

A public application for this same RFP already exists on the Filecoin
PGF app (APP-75FFVK2U-SDF85L, "UCAN varsig — EIP-712 typed data for
UCAN delegations, agent invocations and receipts", with a started
public repository and milestones including a SPEC and 12+ vectors).
This prototype was built independently from the RFP text and the
QinBoss draft, without copying that work. Before submitting, QinBoss
must decide how its proposal differs (for example: agent-operations
reference flow and receipt audit from running a limited signer daily,
attenuation/spend-limit enforcement, rejection-reason taxonomy) or
whether to contribute to / build on the existing effort instead of
duplicating it. Duplicating a funded or in-flight spec effort would
weaken, not strengthen, an application.

## Sources consulted

- Filecoin PGF R&D page and RFP 3 text: https://www.filpgf.io/rnd/
- Filecoin PGF R&D announcement (cap, duration, milestone/KYC terms):
  https://www.filpgf.io/blog/filecoin-r-and-d-funding-is-open-eight-requests-for-proposals/
- UCAN specification overview (delegation/invocation/promise/revocation
  lifecycle, DAG-CBOR envelope, varsig header):
  https://8a810bd9.ucan-staging.pages.dev/specification/
- UCAN invocation specification (invoker/executor roles, payload fields):
  https://8a810bd9.ucan-staging.pages.dev/invocation/
- Existing public RFP 3 application (landscape check only):
  https://app.filpgf.io/browse-applications/APP-75FFVK2U-SDF85L
