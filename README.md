# QinBoss UCAN Agent Receipts

Scoped, revocable delegation for AI agents, signed as EIP-712 typed data,
verified off-chain, with a receipt for every invocation.

This is a proof-of-work prototype for Filecoin Public Goods Funding R&D
RFP 3 ("Bridging UCAN to Mainstream Web3, On-Chain Execution and AI
Agents"). It is **not** a final UCAN implementation. See
[GAP-NOTES.md](GAP-NOTES.md) for exactly what is and is not claimed.

## Ringkasan Bahasa Indonesia

Prototype ini membuktikan alur inti RFP: pemilik wallet memberi izin
sempit ke AI agent ("boleh belanja maksimal 5 USDFC untuk storage
Filecoin Pay selama 7 hari"), izin ditandatangani sebagai EIP-712 typed
data yang terbaca di wallet, agent membayar 1,25 USDFC dan diterima,
percobaan overspend / replay nonce / sesudah revoke ditolak, dan setiap
hasil tercatat sebagai receipt audit. Semua lokal/mock: tidak ada chain,
tidak ada uang asli, tidak ada wallet asli. Key demo dibuat sekali pakai
di memori; key test adalah nilai publik 1/2/3 yang tidak memegang apa pun.

## Run it

Requires Node.js >= 20. Zero dependencies.

```bash
npm test      # 16 automated tests
npm run demo  # end-to-end agent reference flow (mock Filecoin Pay)
npm run vectors  # regenerate deterministic test vectors
```

## What the demo shows

1. Owner delegates `spend up to 5 USDFC on filecoin-pay:storage`,
   audience = agent address, expiry = 7 days, with a revocation id.
   The delegation is signed as EIP-712 typed data, so a wallet can show
   capability, limit, audience, and expiry before signing.
2. Agent invokes a 1.25 USDFC storage payment. The mock service
   validates the delegation chain off-chain and accepts. Receipt
   records amount and remaining limit (3.75 USDFC).
3. Agent tries to spend 4.0 USDFC more (cumulative over limit):
   rejected `OVER_SPEND_LIMIT`, receipt recorded.
4. Agent replays the first invocation nonce: rejected `NONCE_REPLAY`.
5. Owner revokes the delegation; next invocation rejected `REVOKED`.

Example outputs are written to `examples/receipt.example.json` and
`examples/audit-log.example.json`.

## What the verifier rejects

Each rejection carries a stable reason code, recorded in the receipt:

| Reason | Meaning |
|---|---|
| `INVALID_DELEGATION_SIGNATURE` | Delegation not signed by its issuer (incl. tampered fields) |
| `INVALID_INVOCATION_SIGNATURE` | Invocation not signed by its invoker (incl. garbage signatures) |
| `DELEGATION_ID_MISMATCH` | Invocation points at a different delegation |
| `EXPIRED` | Delegation expiry has passed |
| `REVOKED` | Revocation id is in the service revocation set |
| `AUDIENCE_MISMATCH` | Invoker is not the delegation audience |
| `CAPABILITY_MISMATCH` | Resource/action outside the delegated capability |
| `OVER_SPEND_LIMIT` | Cumulative spend would exceed the delegation cap |
| `NONCE_REPLAY` | Invocation nonce already used for this delegation |
| `CHAIN_LINK_MISMATCH` | Redelegation issuer is not the previous audience |
| `ATTENUATION_WIDENED` | Redelegation widens capability, limit, or expiry |

Delegation chains are supported: owner -> agent -> sub-agent, where each
hop may only narrow authority (same capability, limit and expiry never
increase).

## Layout

- `src/schemas.js` — EIP-712 domain and Delegation/Invocation typed-data schemas
- `src/eip712.js` — EIP-712 encodeType/hashStruct/domainSeparator/digest
- `src/verifier.js` — delegation-chain and invocation verification
- `src/service.js` — mock Filecoin Pay service, spent/nonce/revocation
  state, receipt generation and audit log
- `src/keccak.js`, `src/secp256k1.js` — zero-dependency crypto for the
  prototype (Keccak-256, ECDSA sign/recover with RFC 6979 deterministic
  nonces). Verified against published vectors in tests. Production code
  should use audited libraries and a real wallet.
- `demo.js` — runnable reference flow with ephemeral keys
- `test/prototype.test.js` — 16 tests: crypto vectors, valid flow, and
  every rejection path above
- `vectors/test-vectors.json` — 9 deterministic cases (valid, expired,
  revoked, over-limit, capability/audience mismatch, forged/tampered
  signatures, nonce replay) for other implementations to consume
- `GAP-NOTES.md` — honest gap analysis against the UCAN/varsig specs

## Security notes

- Test keys 1/2/3 are public throwaway values. Never fund them.
- Demo keys are generated in memory per run and never persisted.
- No real wallet, secret, mainnet, or transaction is involved anywhere.
- Amounts are integer micro-units; 6-decimal USDFC is an explicit
  prototype assumption to confirm against Filecoin Pay.
- The hand-rolled crypto is for readability and zero-dependency review,
  not production use. It is also slow (affine BigInt point math);
  that is acceptable for a prototype and documented as such.

## Licence

MIT. See [LICENSE](LICENSE).

## Proposal and demo

- [PROPOSAL.md](PROPOSAL.md) — public proposal summary (42,000 USDC, 3 milestones)
- [DEMO.md](DEMO.md) — recorded demo transcript and how to reproduce it
- [GAP-NOTES.md](GAP-NOTES.md) — honest gaps, what is not claimed
