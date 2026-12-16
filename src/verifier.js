// Off-chain delegation-chain verifier.
//
// A receiving service keeps three pieces of state per delegation:
// revoked revocationIds, cumulative spent amount, and used invocation
// nonces. Everything else is checked from the signed typed data itself.
// Every rejection carries a stable machine-readable reason code so the
// receipt audit log can record exactly why an invocation failed.

import { typedDataDigest } from './eip712.js';
import { DOMAIN, TYPES } from './schemas.js';
import { recoverAddress, signDigest, signatureToHex } from './secp256k1.js';

export const REASONS = {
  OK: 'OK',
  INVALID_DELEGATION_SIGNATURE: 'INVALID_DELEGATION_SIGNATURE',
  INVALID_INVOCATION_SIGNATURE: 'INVALID_INVOCATION_SIGNATURE',
  DELEGATION_ID_MISMATCH: 'DELEGATION_ID_MISMATCH',
  EXPIRED: 'EXPIRED',
  REVOKED: 'REVOKED',
  AUDIENCE_MISMATCH: 'AUDIENCE_MISMATCH',
  CAPABILITY_MISMATCH: 'CAPABILITY_MISMATCH',
  OVER_SPEND_LIMIT: 'OVER_SPEND_LIMIT',
  NONCE_REPLAY: 'NONCE_REPLAY',
  CHAIN_LINK_MISMATCH: 'CHAIN_LINK_MISMATCH',
  ATTENUATION_WIDENED: 'ATTENUATION_WIDENED',
};

const lower = (a) => String(a).toLowerCase();

export function delegationDigest(delegation) {
  return typedDataDigest(DOMAIN, 'Delegation', delegation, TYPES);
}

export function delegationId(delegation) {
  return '0x' + delegationDigest(delegation).toString('hex');
}

export function invocationDigest(invocation) {
  return typedDataDigest(DOMAIN, 'Invocation', invocation, TYPES);
}

export function signDelegation(privateKey, delegation) {
  return signatureToHex(signDigest(privateKey, delegationDigest(delegation)));
}

export function signInvocation(privateKey, invocation) {
  return signatureToHex(signDigest(privateKey, invocationDigest(invocation)));
}

// Verify one delegation's signature, expiry, and revocation status.
// `now` is unix seconds, injected so tests are deterministic.
export function verifyDelegation(delegation, signature, { now, revokedIds = new Set() }) {
  const signer = recoverAddress(delegationDigest(delegation), signature);
  if (!signer || lower(signer) !== lower(delegation.issuer)) {
    return { ok: false, reason: REASONS.INVALID_DELEGATION_SIGNATURE };
  }
  if (BigInt(now) >= BigInt(delegation.expiry)) {
    return { ok: false, reason: REASONS.EXPIRED };
  }
  if (revokedIds.has(delegation.revocationId)) {
    return { ok: false, reason: REASONS.REVOKED };
  }
  return { ok: true, reason: REASONS.OK };
}

// Verify a chain of delegations (owner -> agent -> sub-agent ...).
// Each link must be issued by the previous audience and may only narrow
// authority: same capability, spend limit and expiry never increase.
export function verifyChain(chain, { now, revokedIds = new Set() }) {
  for (let i = 0; i < chain.length; i++) {
    const { delegation, signature } = chain[i];
    const check = verifyDelegation(delegation, signature, { now, revokedIds });
    if (!check.ok) return { ...check, link: i };
    if (i > 0) {
      const prev = chain[i - 1].delegation;
      if (lower(delegation.issuer) !== lower(prev.audience)) {
        return { ok: false, reason: REASONS.CHAIN_LINK_MISMATCH, link: i };
      }
      const widened =
        delegation.capabilityResource !== prev.capabilityResource ||
        delegation.capabilityAction !== prev.capabilityAction ||
        BigInt(delegation.spendLimit) > BigInt(prev.spendLimit) ||
        BigInt(delegation.expiry) > BigInt(prev.expiry);
      if (widened) {
        return { ok: false, reason: REASONS.ATTENUATION_WIDENED, link: i };
      }
    }
  }
  return { ok: true, reason: REASONS.OK };
}

// Verify an invocation against the final delegation in a chain plus the
// service-side state { spent, usedNonces }. Does not mutate state; the
// service commits spent/nonce only for accepted invocations.
export function verifyInvocation(chain, invocation, invocationSignature, state, { now, revokedIds = new Set() }) {
  const chainCheck = verifyChain(chain, { now, revokedIds });
  if (!chainCheck.ok) return chainCheck;

  const delegation = chain[chain.length - 1].delegation;

  if (lower(invocation.delegationId) !== lower(delegationId(delegation))) {
    return { ok: false, reason: REASONS.DELEGATION_ID_MISMATCH };
  }
  if (lower(invocation.invoker) !== lower(delegation.audience)) {
    return { ok: false, reason: REASONS.AUDIENCE_MISMATCH };
  }
  const signer = recoverAddress(invocationDigest(invocation), invocationSignature);
  if (!signer || lower(signer) !== lower(invocation.invoker)) {
    return { ok: false, reason: REASONS.INVALID_INVOCATION_SIGNATURE };
  }
  if (
    invocation.resource !== delegation.capabilityResource ||
    invocation.action !== delegation.capabilityAction
  ) {
    return { ok: false, reason: REASONS.CAPABILITY_MISMATCH };
  }
  const nonceKey = `${lower(invocation.delegationId)}:${invocation.nonce}`;
  if (state.usedNonces.has(nonceKey)) {
    return { ok: false, reason: REASONS.NONCE_REPLAY };
  }
  const amount = BigInt(invocation.amount);
  const spent = BigInt(state.spent);
  const limit = BigInt(delegation.spendLimit);
  if (amount <= 0n || spent + amount > limit) {
    return { ok: false, reason: REASONS.OVER_SPEND_LIMIT };
  }
  return {
    ok: true,
    reason: REASONS.OK,
    remainingLimit: limit - spent - amount,
    nonceKey,
  };
}
