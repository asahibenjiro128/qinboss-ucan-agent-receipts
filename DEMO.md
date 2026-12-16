# Demo: operational UCAN delegation for an AI agent

Reproduce locally (Node.js >= 20, zero dependencies):

```bash
npm test
npm run demo
```

## What happens

1. The wallet owner delegates **spend up to 5 USDFC on
   filecoin-pay:storage** to the agent for 7 days, signed as readable
   EIP-712 typed data.
2. The agent pays **1.25 USDFC** for storage: **accepted**, remaining
   limit 3.75 USDFC, receipt recorded.
3. The agent tries to spend 4.0 USDFC more (cumulative over limit):
   **rejected `OVER_SPEND_LIMIT`**, receipt recorded.
4. The agent replays the first invocation nonce:
   **rejected `NONCE_REPLAY`**.
5. The owner revokes the delegation; the next invocation is
   **rejected `REVOKED`**.

Every outcome, accepted or rejected, produces a JSON receipt binding
delegation id, invocation hash, amount, remaining limit, timestamp,
status, and reason. See `examples/receipt.example.json` and
`examples/audit-log.example.json`.

This is a local mock of the off-chain validation boundary. No real
wallet, secret, mainnet, or funds are involved. Demo keys are ephemeral;
test keys 1/2/3 are public throwaway values that hold nothing.

## Recorded test run

```text
> qinboss-ucan-agent-receipts@0.1.0 test
> node --test test/prototype.test.js

✔ keccak256 matches published vectors (4.475333ms)
✔ secp256k1 address for private key 1 matches known value (0.397476ms)
✔ sign + recover roundtrip, deterministic signature (397.447047ms)
✔ EIP-712 encodeType renders delegation readably (0.408382ms)
✔ valid invocation accepted, receipt records remaining limit (601.580466ms)
✔ expired delegation rejected (404.433877ms)
✔ revoked delegation rejected (392.744684ms)
✔ over spend limit rejected, cumulative across invocations (1060.148454ms)
✔ capability mismatch rejected (548.346956ms)
✔ audience mismatch: non-agent invoker rejected (366.436612ms)
✔ tampered delegation signature rejected (373.173347ms)
✔ forged invocation signature rejected (559.699926ms)
✔ garbage signature rejected, not crashed (277.202752ms)
✔ nonce replay rejected (931.630448ms)
✔ delegation chain: narrowed redelegation accepted (567.871272ms)
✔ delegation chain: widened attenuation rejected (539.510792ms)
ℹ tests 16
ℹ suites 0
ℹ pass 16
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 7243.6909
```

## Recorded demo run

```text
> qinboss-ucan-agent-receipts@0.1.0 demo
> node demo.js

=== QinBoss UCAN prototype: agent reference flow (mock) ===
Owner (ephemeral test key): 0xf511b0e43f1a0de6eb7e4cdc015010b30d528bfc
Agent (ephemeral test key): 0x7e529382832d24f66f416e4c9703fe08061a8fe3

Delegation signed as EIP-712 typed data:
  capability : spend up to 5 USDFC on filecoin-pay:storage
  audience   : 0x7e529382832d24f66f416e4c9703fe08061a8fe3
  expiry     : 2026-12-23T15:11:17.000Z
  delegationId: 0x02d18312cf13e54470460b3a9a8481badd97df20f2d3740dacd7d44262b5e84f

Agent pays for storage: 1.25 USDFC -> accepted (OK), remaining limit 3.75 USDFC

Agent tries to overspend (1.25 + 4.0 > 5): 4 USDFC -> rejected (OVER_SPEND_LIMIT), remaining limit 3.75 USDFC

Agent replays nonce 1: 1.25 USDFC -> rejected (NONCE_REPLAY), remaining limit 3.75 USDFC

After owner revokes delegation: 0.5 USDFC -> rejected (REVOKED), remaining limit 3.75 USDFC

Accepted receipt (examples/receipt.example.json):
{
  "receiptVersion": "qinboss-prototype-0.1.0",
  "delegationId": "0x02d18312cf13e54470460b3a9a8481badd97df20f2d3740dacd7d44262b5e84f",
  "invocationHash": "0x6915fd3574da80b8007f497bfa9f01d9b662fd480f7cdfddea0d25928f5ab65a",
  "issuer": "0xf511b0e43f1a0de6eb7e4cdc015010b30d528bfc",
  "invoker": "0x7e529382832d24f66f416e4c9703fe08061a8fe3",
  "resource": "filecoin-pay:storage",
  "action": "spend",
  "amountMicroUsdfc": "1250000",
  "remainingLimitMicroUsdfc": "3750000",
  "timestamp": 1797433877,
  "status": "accepted",
  "reason": "OK",
  "receiptId": "0x8981b88243d0d241527c65c535a14e6b2487f292945ed1333f8649d075725d19"
}

Full audit log written to examples/audit-log.example.json
```
