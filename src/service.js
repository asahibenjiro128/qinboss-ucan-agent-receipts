// Mock Filecoin Pay receiving service + receipt audit log.
//
// This models the exact boundary the RFP describes: the service validates
// the delegation chain off-chain, then records a receipt for every
// invocation, accepted or rejected. No chain, no real funds, no network.
// The receipt shape here is a prototype proposal, not the final UCAN
// Receipt specification.

import { keccak256Hex } from './keccak.js';
import { delegationId, invocationDigest, verifyInvocation } from './verifier.js';

export class MockFilecoinPayService {
  constructor() {
    this.revokedIds = new Set();
    this.spentByDelegation = new Map(); // delegationId -> BigInt micro-USDFC
    this.usedNonces = new Set();
    this.receipts = [];
  }

  revoke(revocationId) {
    this.revokedIds.add(revocationId);
  }

  spent(delegation) {
    return this.spentByDelegation.get(delegationId(delegation)) ?? 0n;
  }

  // Process one invocation. Always returns (and stores) a receipt.
  process(chain, invocation, invocationSignature, { now }) {
    const delegation = chain[chain.length - 1].delegation;
    const id = delegationId(delegation);
    const state = {
      spent: this.spentByDelegation.get(id) ?? 0n,
      usedNonces: this.usedNonces,
    };
    const result = verifyInvocation(chain, invocation, invocationSignature, state, {
      now,
      revokedIds: this.revokedIds,
    });

    let remainingLimit;
    if (result.ok) {
      this.spentByDelegation.set(id, state.spent + BigInt(invocation.amount));
      this.usedNonces.add(result.nonceKey);
      remainingLimit = result.remainingLimit;
    } else {
      remainingLimit = BigInt(delegation.spendLimit) - state.spent;
      if (remainingLimit < 0n) remainingLimit = 0n;
    }

    const invocationHash = '0x' + invocationDigest(invocation).toString('hex');
    const receipt = {
      receiptVersion: 'qinboss-prototype-0.1.0',
      delegationId: id,
      invocationHash,
      issuer: delegation.issuer,
      invoker: invocation.invoker,
      resource: invocation.resource,
      action: invocation.action,
      amountMicroUsdfc: String(invocation.amount),
      remainingLimitMicroUsdfc: String(remainingLimit),
      timestamp: now,
      status: result.ok ? 'accepted' : 'rejected',
      reason: result.reason,
    };
    receipt.receiptId = keccak256Hex(
      Buffer.from(JSON.stringify(receipt), 'utf8'),
    );
    this.receipts.push(receipt);
    return receipt;
  }
}
