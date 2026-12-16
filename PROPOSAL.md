# Proposal summary

Public summary of the QinBoss proposal for Filecoin Public Goods Funding R&D RFP 3. This repository is the working prototype evidence.

### Title

The operational half of UCAN for AI agents: scoped spend limits, revocation, replay protection, and auditable receipts

### RFP

RFP 3: Bridging UCAN to Mainstream Web3, On-Chain Execution and AI Agents

### Summary

AI agents are starting to pay for storage, move funds, and call contracts on behalf of wallet owners. In practice that still means handing an agent a private key or an unlimited approval, because UCAN delegation is not yet signable as readable EIP-712 typed data in the wallets people already use, the Receipt specification that proves what an invocation did is unfinished, and the JS, Rust, and Go libraries have no shared test vectors to keep them in agreement.

We propose a three-month, milestone-based project on the operational half of that problem. Spec work for UCAN varsig is already under way in the ecosystem, and we do not propose to duplicate it. We propose to build, test, and document the part that decides whether wallet owners actually trust an agent with money: cumulative spend-limit enforcement, expiry and revocation that take effect immediately, replay protection, clear rejection reasons, and auditable receipts a wallet owner can re-verify after the fact. We will consume the emerging EIP-712 varsig spec and test vectors where they are available, contribute operational test vectors back, and report implementation feedback upstream, so the spec and a real agent deployment harden each other instead of drifting apart.

A local prototype already runs: 16/16 automated tests pass, and a demo delegation of 5 USDFC for 7 days pays 1.25 USDFC for storage, then rejects an overspend, a nonce replay, and any invocation after revocation, with a JSON audit receipt for every outcome and 9 deterministic test vectors.

Everything is open source and verifiable by running tests, not by trusting our claims. Total request: **42,000 USDC over 3 months**, paid per milestone after review.

### The problem, from operating an agent with real limits

QinBoss is a small builder operation from Indonesia. We run AI agents that act with small, real budgets, and the hard part is never the model. The hard part is authority: how much may the agent spend, on what, until when, who can revoke it, and how do we prove afterwards what it actually did. Today we enforce that with a separate limited signer wallet, hard gates, and an audit journal. It works, but it is a workaround. The wallet owner cannot read and sign a narrow delegation in MetaMask, there is no standard receipt an independent service can verify, and there is no shared test suite that tells us whether another UCAN implementation would accept or reject the same delegation.

That is the gap this RFP names, and it will only get wider as agents pay for storage and services by default. UCAN already has the right shape: capability-based, attenuable, time-bound delegation. What is missing is the mainstream signing experience, the closed execution loop, and interop discipline.

### Differentiation & Complementarity

We are aware that other public work on this RFP has already started from the specification side, including a ucan-varsig repository with spec milestones and an initial vector set. That work is necessary, and this proposal is deliberately complementary to it rather than a second copy of it. We have not copied that work; our prototype was built independently from the RFP text, and where the emerging spec and vectors become available we intend to consume them, run them against a real agent flow, and contribute findings back.

| Layer | Likely covered by spec-focused work | What QinBoss will do |
|---|---|---|
| Varsig format and EIP-712 codec design | Spec text, codec design, canonical examples | Implement against the spec as a consumer; report where readable typed data, attenuation, or error cases are ambiguous in practice |
| Receipt specification | Field definitions and finalisation with maintainers | Produce receipts from a running agent service, including rejection receipts, and test whether a wallet owner can actually audit them |
| Interop test vectors | Canonical valid/invalid vectors across libraries | Contribute operational vectors: cumulative spend limit across invocations, revoke-then-invoke, nonce replay, widened attenuation, audience mismatch, tampered delegation |
| WebAuthn in varsig | Varsig support design | Exercise passkey-signed delegation in the agent flow where available; document browser/authenticator edge cases honestly |
| AI-agent adoption | Reference examples at spec level | Runnable reference flow with hard gates: per-delegation cap, expiry, immediate revocation, replay protection, reason-coded rejections, re-verifiable audit log, operator documentation |

Interoperability points, concretely:

1. **Consume, don't fork.** When the varsig spec and vectors are published, our reference flow will implement against them and run their vectors in CI, with per-vector pass/fail reported publicly.
2. **Contribute operational vectors upstream.** The cases that only appear when an agent spends repeatedly against a limit — cumulative cap accounting, revocation freshness, replay windows, attenuation widening — will be proposed as additional shared vectors, not kept as a private test suite.
3. **Implementation feedback loop.** Ambiguities found while enforcing spend limits and auditing receipts will be filed as concrete issues/PRs with failing examples, so spec authors get deployment evidence instead of opinions.
4. **No competing finalisation claim.** Receipt and varsig finalisation remain maintainer decisions. Our deliverable is deployment evidence, examples, and vectors that make finalisation safer.

**Positioning, in one paragraph:** QinBoss is not proposing a second UCAN specification; we are proposing the operational proof that UCAN delegation is safe to hand to an AI agent. While spec-focused work defines how delegations and receipts are encoded, we will build and open-source the enforcement and audit layer wallet owners actually feel — cumulative spend limits, immediate revocation, replay protection, clear rejection reasons, and re-verifiable receipts — consuming the emerging spec and vectors, contributing operational test vectors and implementation feedback upstream, and delivering in three small, publicly verifiable milestones for 42,000 USDC. The result closes the adoption gap between a correct spec and an agent a wallet owner can trust with a budget.

### What we will deliver

1. **Operational delegation enforcement on readable EIP-712 signing**: implement the emerging EIP-712 varsig spec/schemas as a consumer (contributing fixes upstream where needed), so a wallet owner sees the capability, cumulative limit, audience, and expiry before signing, and the service enforces exactly what was signed.
2. **WebAuthn support in varsig**, so the same delegation can be signed with a passkey, with positive and negative test cases in a modern browser.
3. **Auditable receipts from a running service**: receipts for accepted and rejected invocations, generated by the reference flow and re-verifiable by the wallet owner, contributed as worked examples and validation feedback to the Receipt specification effort. Finalisation remains a maintainer decision; we supply deployment evidence, not a competing spec.
4. **Operational interop test vectors**: cumulative spend-limit accounting, revoke-then-invoke, nonce replay, widened attenuation, audience mismatch, and tampered delegations, proposed upstream as shared vectors and run in a harness against available JS/Rust/Go implementations with honest per-vector reporting.
5. **Core spec refinement**: a tracked list of ambiguities found while implementing, each turned into a concrete editorial or technical proposal to the spec repository, with status recorded.
6. **AI-agent reference flow**: a runnable demo where a wallet owner delegates "spend up to X USDFC on Filecoin Pay for 7 days" to an agent, the agent invokes within the limit, the receiving service validates the delegation chain off-chain, an over-limit, expired, or revoked invocation is rejected with a clear reason, and a UCAN Receipt records each outcome in an audit log that can be re-verified.

Out of scope, as the RFP states: no production agent framework or wallet product, no new signature schemes beyond EIP-712 and WebAuthn, and no on-chain UCAN verification or on-chain storage of delegations, invocations, or receipts.

### Milestones, budget, and verification

**Milestone 1 (Month 1) — Operational enforcement core, published and verifiable: 12,000 USDC**

- Public repository of the working prototype, hardened: scoped delegation with cumulative spend limit, expiry, immediate revocation, nonce replay protection, attenuation checks, and reason-coded rejections.
- EIP-712 typed-data signing aligned with the emerging varsig spec where available; deviations documented and reported upstream.
- Worked examples and operational test vectors: valid, expired, revoked, cumulative over-limit, replay, widened attenuation, tampered signature.

Verification: public repository; automated tests pass in CI; a reviewer can sign the example delegation as EIP-712 typed data in an EVM wallet, see the limit and expiry before signing, and verify it with the reference verifier; negative cases are rejected with documented reasons.

**Milestone 2 (Month 2) — Auditable receipts, operational vectors, and interop feedback: 14,000 USDC**

- Receipt generation for accepted and rejected invocations, with a re-verifiable audit log and wallet-owner audit tooling; examples and validation feedback contributed to the Receipt spec effort.
- Operational test-vector suite proposed upstream, plus a harness consuming published spec vectors and running operational vectors against available implementations with a per-vector report.
- WebAuthn/passkey-signed delegation exercised in the agent flow where varsig support is available, with browser edge cases documented honestly.

Verification: receipts and audit log re-verify from a clean clone; operational vectors and harness are public with per-vector results; upstream issues/PRs are linked with status; any unsupported case is listed explicitly with the reason.

**Milestone 3 (Month 3) — AI-agent reference flow, operator docs, and upstream refinement feedback: 16,000 USDC**

- Runnable reference flow: narrow USDFC/Filecoin Pay delegation (7-day expiry), agent invocation within limit, off-chain delegation-chain validation by the receiving service, rejection of over-limit/expired/revoked invocations, and UCAN Receipts recorded in a re-verifiable audit log. The service side starts as a faithful mock of the validation boundary the RFP describes and connects to Filecoin Pay testnet/calibnet where available.
- Core spec refinement proposals submitted and tracked to response.
- Documentation: integration guide for app and agent builders, threat notes (replay, attenuation bypass, clock skew, revocation freshness), and a short demo recording.

Verification: a reviewer can clone the repository, run the demo end to end, watch an in-limit invocation succeed with a receipt, watch out-of-limit invocations fail, and re-verify the audit log; spec proposals are linked with their status; documentation is published.

**Budget breakdown (total 42,000 USDC)**

| Item | USDC |
|---|---:|
| Milestone 1: Operational enforcement core, EIP-712 alignment, tests, vectors | 12,000 |
| Milestone 2: Auditable receipts, operational vectors, interop harness + feedback | 14,000 |
| Milestone 3: Agent reference flow, operator docs, demo, upstream refinement | 16,000 |
| **Total** | **42,000** |

The request is deliberately well under the general 100,000 USDC cap. It covers one lead builder full-time for three months plus part-time review and testing help, infrastructure, and testnet costs. No token purchases, no marketing spend, no production hosting. Payment per milestone after review, with KYC and invoicing completed as required if approved.

### Team

QinBoss, led by Deden Kasep, a builder from Indonesia.

Relevant, verifiable work:

- **QinBoss AgentPay**: an agent payment build on Stellar testnet, submitted to DoraHacks, demonstrating an end-to-end agent payment flow.
- **Limited agent signer in daily operation**: agents act through a separate limited wallet with hard gates (per-trade caps, stop rules, security checks) and a written audit journal for every action. This is the operational problem UCAN delegation and receipts are meant to solve properly.
- **Operator panel and security-audit skills**: internal tooling for tracking agent actions, wallets, and outcomes, and clean-room security audit playbooks for outside code before it is trusted.

Honest gaps: we do not claim prior Filecoin, FEVM, or UCAN production experience, and we have no prior Protocol Labs or ProPGF funding. That is exactly why this proposal is structured around public artefacts and per-milestone verification, why the first milestone is small and quickly checkable, and why we will build a public prototype and seek maintainer feedback before submitting. If the prototype shows the scope is beyond us, we will not submit.

### Open source

All code, schemas, test vectors, harness, documentation, and demo material produced under this grant will be open source under a permissive licence (MIT or Apache-2.0, aligned with the repositories we contribute to). Spec changes will be proposed upstream rather than kept in a fork.

### Risks and mitigations

- **Maintainer review latency for Receipt/varsig finalisation.** Mitigation: finalisation is not our deliverable to declare; done means receipts, examples, operational vectors, and feedback submitted upstream and tracked publicly, with maintainers engaged early.
- **Library drift across JS, Rust, and Go.** Mitigation: the harness reports per-vector, per-language results including unsupported cases; vectors are the deliverable, not a promise that every library passes on day one.
- **WebAuthn edge cases across browsers and authenticators.** Mitigation: scope to varsig support with documented browser test matrix and negative cases; no new signature schemes.
- **Filecoin Pay integration unknowns.** Mitigation: the RFP places delegation validation off-chain; we build that boundary faithfully first, then connect testnet/calibnet, and document any gap between mock and live service.
- **Small-team capacity.** Mitigation: three sequential milestones, no parallel production commitments, weekly public progress notes, and a budget sized for focus rather than headcount.

### Why now

Agents are being given keys and unlimited approvals today because the readable, revocable alternative is not finished. Closing the EIP-712 signing gap, the Receipt loop, and the interop vector gap turns UCAN from a good design into the practical default for delegating to apps and agents, including paying for Filecoin storage and services. We would rather help finish that than keep building workarounds.
