import { test } from 'node:test';
import assert from 'node:assert/strict';

import { keccak256Hex } from '../src/keccak.js';
import {
  privateKeyToAddress,
  recoverAddress,
  signDigest,
  signatureToHex,
} from '../src/secp256k1.js';
import { encodeType, typedDataDigest } from '../src/eip712.js';
import { DOMAIN, TYPES, usdfc } from '../src/schemas.js';
import {
  REASONS,
  delegationId,
  signDelegation,
  signInvocation,
  verifyChain,
} from '../src/verifier.js';
import { MockFilecoinPayService } from '../src/service.js';

// Well-known throwaway test keys (1, 2, 3). Public values, hold nothing,
// never use for real funds.
const OWNER_KEY = 1n;
const AGENT_KEY = 2n;
const ATTACKER_KEY = 3n;
const OWNER = privateKeyToAddress(OWNER_KEY);
const AGENT = privateKeyToAddress(AGENT_KEY);
const NOW = 1_800_000_000; // fixed clock for determinism

function makeDelegation(overrides = {}) {
  return {
    issuer: OWNER,
    audience: AGENT,
    capabilityResource: 'filecoin-pay:storage',
    capabilityAction: 'spend',
    spendLimit: usdfc(5),
    expiry: NOW + 7 * 24 * 60 * 60,
    nonce: 1,
    revocationId: 'test-delegation-1',
    ...overrides,
  };
}

function makeInvocation(delegation, overrides = {}) {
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

function signedChain(delegation = makeDelegation(), key = OWNER_KEY) {
  return [{ delegation, signature: signDelegation(key, delegation) }];
}

test('keccak256 matches published vectors', () => {
  assert.equal(
    keccak256Hex(Buffer.from('')),
    '0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470',
  );
  assert.equal(
    keccak256Hex(Buffer.from('abc')),
    '0x4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45',
  );
});

test('secp256k1 address for private key 1 matches known value', () => {
  assert.equal(OWNER, '0x7e5f4552091a69125d5dfcb7b8c2659029395bdf');
});

test('sign + recover roundtrip, deterministic signature', () => {
  const digest = typedDataDigest(DOMAIN, 'Delegation', makeDelegation(), TYPES);
  const sig1 = signatureToHex(signDigest(OWNER_KEY, digest));
  const sig2 = signatureToHex(signDigest(OWNER_KEY, digest));
  assert.equal(sig1, sig2); // RFC 6979 determinism -> stable test vectors
  assert.equal(recoverAddress(digest, sig1), OWNER);
});

test('EIP-712 encodeType renders delegation readably', () => {
  assert.equal(
    encodeType('Delegation', TYPES),
    'Delegation(address issuer,address audience,string capabilityResource,' +
      'string capabilityAction,uint256 spendLimit,uint256 expiry,' +
      'uint256 nonce,string revocationId)',
  );
});

test('valid invocation accepted, receipt records remaining limit', () => {
  const delegation = makeDelegation();
  const service = new MockFilecoinPayService();
  const invocation = makeInvocation(delegation);
  const receipt = service.process(
    signedChain(delegation),
    invocation,
    signInvocation(AGENT_KEY, invocation),
    { now: NOW },
  );
  assert.equal(receipt.status, 'accepted');
  assert.equal(receipt.reason, REASONS.OK);
  assert.equal(receipt.amountMicroUsdfc, String(usdfc(1.25)));
  assert.equal(receipt.remainingLimitMicroUsdfc, String(usdfc(3.75)));
  assert.equal(receipt.delegationId, delegationId(delegation));
  assert.match(receipt.receiptId, /^0x[0-9a-f]{64}$/);
});

test('expired delegation rejected', () => {
  const delegation = makeDelegation({ expiry: NOW - 1 });
  const service = new MockFilecoinPayService();
  const invocation = makeInvocation(delegation);
  const receipt = service.process(
    signedChain(delegation),
    invocation,
    signInvocation(AGENT_KEY, invocation),
    { now: NOW },
  );
  assert.equal(receipt.status, 'rejected');
  assert.equal(receipt.reason, REASONS.EXPIRED);
});

test('revoked delegation rejected', () => {
  const delegation = makeDelegation();
  const service = new MockFilecoinPayService();
  service.revoke(delegation.revocationId);
  const invocation = makeInvocation(delegation);
  const receipt = service.process(
    signedChain(delegation),
    invocation,
    signInvocation(AGENT_KEY, invocation),
    { now: NOW },
  );
  assert.equal(receipt.reason, REASONS.REVOKED);
});

test('over spend limit rejected, cumulative across invocations', () => {
  const delegation = makeDelegation();
  const chain = signedChain(delegation);
  const service = new MockFilecoinPayService();
  const first = makeInvocation(delegation, { amount: usdfc(4), nonce: 1 });
  assert.equal(
    service.process(chain, first, signInvocation(AGENT_KEY, first), { now: NOW }).status,
    'accepted',
  );
  const second = makeInvocation(delegation, { amount: usdfc(1.25), nonce: 2 });
  const receipt = service.process(chain, second, signInvocation(AGENT_KEY, second), { now: NOW });
  assert.equal(receipt.status, 'rejected');
  assert.equal(receipt.reason, REASONS.OVER_SPEND_LIMIT);
  assert.equal(receipt.remainingLimitMicroUsdfc, String(usdfc(1)));
});

test('capability mismatch rejected', () => {
  const delegation = makeDelegation();
  const service = new MockFilecoinPayService();
  const invocation = makeInvocation(delegation, { resource: 'filecoin-pay:compute' });
  const receipt = service.process(
    signedChain(delegation),
    invocation,
    signInvocation(AGENT_KEY, invocation),
    { now: NOW },
  );
  assert.equal(receipt.reason, REASONS.CAPABILITY_MISMATCH);
});

test('audience mismatch: non-agent invoker rejected', () => {
  const delegation = makeDelegation();
  const service = new MockFilecoinPayService();
  const invocation = makeInvocation(delegation, {
    invoker: privateKeyToAddress(ATTACKER_KEY),
  });
  const receipt = service.process(
    signedChain(delegation),
    invocation,
    signInvocation(ATTACKER_KEY, invocation),
    { now: NOW },
  );
  assert.equal(receipt.reason, REASONS.AUDIENCE_MISMATCH);
});

test('tampered delegation signature rejected', () => {
  const delegation = makeDelegation();
  const chain = signedChain(delegation);
  // Attacker raises the limit after the owner signed.
  const tampered = [{ delegation: { ...delegation, spendLimit: usdfc(500) }, signature: chain[0].signature }];
  const service = new MockFilecoinPayService();
  const invocation = makeInvocation(tampered[0].delegation);
  const receipt = service.process(
    tampered,
    invocation,
    signInvocation(AGENT_KEY, invocation),
    { now: NOW },
  );
  assert.equal(receipt.reason, REASONS.INVALID_DELEGATION_SIGNATURE);
});

test('forged invocation signature rejected', () => {
  const delegation = makeDelegation();
  const service = new MockFilecoinPayService();
  const invocation = makeInvocation(delegation);
  // Signed by attacker key while claiming to be the agent.
  const receipt = service.process(
    signedChain(delegation),
    invocation,
    signInvocation(ATTACKER_KEY, invocation),
    { now: NOW },
  );
  assert.equal(receipt.reason, REASONS.INVALID_INVOCATION_SIGNATURE);
});

test('garbage signature rejected, not crashed', () => {
  const delegation = makeDelegation();
  const service = new MockFilecoinPayService();
  const invocation = makeInvocation(delegation);
  const receipt = service.process(signedChain(delegation), invocation, '0xdeadbeef', { now: NOW });
  assert.equal(receipt.reason, REASONS.INVALID_INVOCATION_SIGNATURE);
});

test('nonce replay rejected', () => {
  const delegation = makeDelegation();
  const chain = signedChain(delegation);
  const service = new MockFilecoinPayService();
  const invocation = makeInvocation(delegation);
  const sig = signInvocation(AGENT_KEY, invocation);
  assert.equal(service.process(chain, invocation, sig, { now: NOW }).status, 'accepted');
  const replay = service.process(chain, invocation, sig, { now: NOW });
  assert.equal(replay.status, 'rejected');
  assert.equal(replay.reason, REASONS.NONCE_REPLAY);
});

test('delegation chain: narrowed redelegation accepted', () => {
  const subAgent = privateKeyToAddress(ATTACKER_KEY); // reuse as sub-agent test key
  const first = makeDelegation();
  const second = makeDelegation({
    issuer: AGENT,
    audience: subAgent,
    spendLimit: usdfc(2),
    expiry: NOW + 24 * 60 * 60,
    nonce: 2,
    revocationId: 'test-delegation-2',
  });
  const chain = [
    { delegation: first, signature: signDelegation(OWNER_KEY, first) },
    { delegation: second, signature: signDelegation(AGENT_KEY, second) },
  ];
  assert.equal(verifyChain(chain, { now: NOW }).ok, true);
});

test('delegation chain: widened attenuation rejected', () => {
  const subAgent = privateKeyToAddress(ATTACKER_KEY);
  const first = makeDelegation();
  const second = makeDelegation({
    issuer: AGENT,
    audience: subAgent,
    spendLimit: usdfc(50), // wider than parent 5 -> must reject
    nonce: 2,
    revocationId: 'test-delegation-2',
  });
  const chain = [
    { delegation: first, signature: signDelegation(OWNER_KEY, first) },
    { delegation: second, signature: signDelegation(AGENT_KEY, second) },
  ];
  const result = verifyChain(chain, { now: NOW });
  assert.equal(result.ok, false);
  assert.equal(result.reason, REASONS.ATTENUATION_WIDENED);
});
