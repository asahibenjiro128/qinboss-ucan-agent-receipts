// End-to-end agent reference flow (local mock, no chain, no real funds).
//
// Owner delegates "spend up to 5 USDFC on Filecoin Pay storage for 7 days"
// to an agent. The agent pays 1.25 USDFC for storage (accepted, receipt),
// tries to overspend (rejected, receipt), replays a nonce (rejected),
// and after revocation is rejected again. Every outcome is receipted.
//
// Keys are ephemeral throwaway keys generated in memory for this run.
// They are never persisted and hold nothing.

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ephemeralKey, privateKeyToAddress } from './src/secp256k1.js';
import { usdfc } from './src/schemas.js';
import { delegationId, signDelegation, signInvocation } from './src/verifier.js';
import { MockFilecoinPayService } from './src/service.js';

const now = Math.floor(Date.now() / 1000);
const ownerKey = ephemeralKey();
const agentKey = ephemeralKey();
const owner = privateKeyToAddress(ownerKey);
const agent = privateKeyToAddress(agentKey);

console.log('=== QinBoss UCAN prototype: agent reference flow (mock) ===');
console.log('Owner (ephemeral test key):', owner);
console.log('Agent (ephemeral test key):', agent);

const delegation = {
  issuer: owner,
  audience: agent,
  capabilityResource: 'filecoin-pay:storage',
  capabilityAction: 'spend',
  spendLimit: usdfc(5),
  expiry: now + 7 * 24 * 60 * 60,
  nonce: 1,
  revocationId: 'qinboss-demo-delegation-1',
};
const chain = [{ delegation, signature: signDelegation(ownerKey, delegation) }];
console.log('\nDelegation signed as EIP-712 typed data:');
console.log('  capability : spend up to 5 USDFC on filecoin-pay:storage');
console.log('  audience   :', agent);
console.log('  expiry     :', new Date(delegation.expiry * 1000).toISOString());
console.log('  delegationId:', delegationId(delegation));

const service = new MockFilecoinPayService();
const receipts = [];

function invoke(amountUsdfc, nonce, label) {
  const invocation = {
    delegationId: delegationId(delegation),
    invoker: agent,
    resource: 'filecoin-pay:storage',
    action: 'spend',
    amount: usdfc(amountUsdfc),
    nonce,
    issuedAt: now,
  };
  const receipt = service.process(chain, invocation, signInvocation(agentKey, invocation), { now });
  receipts.push(receipt);
  console.log(
    `\n${label}: ${amountUsdfc} USDFC -> ${receipt.status} (${receipt.reason}), ` +
      `remaining limit ${Number(receipt.remainingLimitMicroUsdfc) / 1e6} USDFC`,
  );
  return receipt;
}

invoke(1.25, 1, 'Agent pays for storage');
invoke(4.0, 2, 'Agent tries to overspend (1.25 + 4.0 > 5)');
invoke(1.25, 1, 'Agent replays nonce 1');
service.revoke(delegation.revocationId);
invoke(0.5, 3, 'After owner revokes delegation');

const here = dirname(fileURLToPath(import.meta.url));
mkdirSync(`${here}/examples`, { recursive: true });
writeFileSync(
  `${here}/examples/receipt.example.json`,
  JSON.stringify(receipts[0], null, 2) + '\n',
);
writeFileSync(
  `${here}/examples/audit-log.example.json`,
  JSON.stringify(receipts, null, 2) + '\n',
);

console.log('\nAccepted receipt (examples/receipt.example.json):');
console.log(JSON.stringify(receipts[0], null, 2));
console.log('\nFull audit log written to examples/audit-log.example.json');
