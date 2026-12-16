// Generate deterministic test vectors (vectors/test-vectors.json).
//
// Keys are well-known throwaway test values (private key 1 = owner,
// 2 = agent, 3 = attacker). They are public, hold nothing, and must
// never be used for real funds. Signatures use RFC 6979 deterministic
// nonces, so re-running this script reproduces the file byte-for-byte.
// Other implementations (JS/Rust/Go) can consume these vectors to check
// they accept/reject exactly the same cases with the same reason codes.

import { writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { privateKeyToAddress } from '../src/secp256k1.js';
import { DOMAIN, TYPES, usdfc } from '../src/schemas.js';
import { delegationId, signDelegation, signInvocation } from '../src/verifier.js';
import { MockFilecoinPayService } from '../src/service.js';

const OWNER_KEY = 1n;
const AGENT_KEY = 2n;
const ATTACKER_KEY = 3n;
const OWNER = privateKeyToAddress(OWNER_KEY);
const AGENT = privateKeyToAddress(AGENT_KEY);
const NOW = 1_800_000_000;

const delegation = {
  issuer: OWNER,
  audience: AGENT,
  capabilityResource: 'filecoin-pay:storage',
  capabilityAction: 'spend',
  spendLimit: usdfc(5),
  expiry: NOW + 7 * 24 * 60 * 60,
  nonce: 1,
  revocationId: 'vector-delegation-1',
};
const delegationSignature = signDelegation(OWNER_KEY, delegation);
const chain = [{ delegation, signature: delegationSignature }];

function invocation(overrides = {}) {
  return {
    delegationId: delegationId(delegation),
    invoker: AGENT,
    resource: 'filecoin-pay:storage',
    action: 'spend',
    amount: usdfc(1.25),
    nonce: 1,
    issuedAt: NOW,
    ...overrides,
  };
}

// Each case runs against a fresh service unless `setup` says otherwise,
// so expected outcomes are independent and reproducible.
const cases = [];
function addCase(name, { inv, invKey = AGENT_KEY, setup, chainOverride, signatureOverride }) {
  const service = new MockFilecoinPayService();
  if (setup) setup(service);
  const signature = signatureOverride ?? signInvocation(invKey, inv);
  const receipt = service.process(chainOverride ?? chain, inv, signature, { now: NOW });
  cases.push({
    name,
    invocation: serialize(inv),
    invocationSignature: signature,
    expectedStatus: receipt.status,
    expectedReason: receipt.reason,
    expectedRemainingLimitMicroUsdfc: receipt.remainingLimitMicroUsdfc,
  });
}

function serialize(obj) {
  return Object.fromEntries(
    Object.entries(obj).map(([k, v]) => [k, typeof v === 'bigint' ? String(v) : v]),
  );
}

addCase('valid-invocation', { inv: invocation() });
addCase('expired-delegation', {
  inv: invocation(),
  chainOverride: [
    {
      delegation: { ...delegation, expiry: NOW - 1 },
      signature: signDelegation(OWNER_KEY, { ...delegation, expiry: NOW - 1 }),
    },
  ],
});
addCase('revoked-delegation', {
  inv: invocation(),
  setup: (s) => s.revoke(delegation.revocationId),
});
addCase('over-spend-limit', { inv: invocation({ amount: usdfc(5.01) }) });
addCase('capability-mismatch', {
  inv: invocation({ resource: 'filecoin-pay:compute' }),
});
addCase('audience-mismatch', {
  inv: invocation({ invoker: privateKeyToAddress(ATTACKER_KEY) }),
  invKey: ATTACKER_KEY,
});
addCase('forged-invocation-signature', {
  inv: invocation(),
  invKey: ATTACKER_KEY,
});
addCase('tampered-delegation', {
  inv: invocation({
    delegationId: delegationId({ ...delegation, spendLimit: usdfc(500) }),
  }),
  chainOverride: [
    { delegation: { ...delegation, spendLimit: usdfc(500) }, signature: delegationSignature },
  ],
});
addCase('nonce-replay', {
  inv: invocation(),
  setup: (service) => {
    const first = invocation();
    service.process(chain, first, signInvocation(AGENT_KEY, first), { now: NOW });
  },
});

const vectors = {
  description:
    'Deterministic UCAN-like delegation test vectors, QinBoss prototype 0.1.0. ' +
    'Test keys are public throwaway values (owner=1, agent=2, attacker=3); never use for real funds.',
  domain: DOMAIN,
  types: TYPES,
  now: NOW,
  owner: OWNER,
  agent: AGENT,
  delegation: serialize(delegation),
  delegationId: delegationId(delegation),
  delegationSignature,
  cases,
};

const here = dirname(fileURLToPath(import.meta.url));
writeFileSync(`${here}/test-vectors.json`, JSON.stringify(vectors, null, 2) + '\n');
console.log(`Wrote ${cases.length} test vectors to vectors/test-vectors.json`);
for (const c of cases) {
  console.log(`  ${c.name}: ${c.expectedStatus} (${c.expectedReason})`);
}
