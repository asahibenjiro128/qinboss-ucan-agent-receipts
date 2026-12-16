// UCAN-like delegation / invocation schemas as EIP-712 typed data.
//
// Design intent (prototype, not final UCAN): every field a wallet owner
// must see before signing is a plain typed-data field, so MetaMask-style
// wallets render capability, limit, audience, and expiry readably.
// Amounts are integer micro-units (6 decimals assumed for USDFC in this
// prototype; the assumption is documented in README/GAP-NOTES).

export const DOMAIN = {
  name: 'QinBoss UCAN Prototype',
  version: '0.1.0',
  // Filecoin calibration testnet chain id is used as a placeholder domain
  // separator value. Nothing is sent on-chain; verification is off-chain,
  // exactly as the RFP describes. Final varsig work must align domain
  // fields with maintainer guidance.
  chainId: 314159,
  verifyingContract: '0x0000000000000000000000000000000000000000',
};

export const TYPES = {
  Delegation: [
    { name: 'issuer', type: 'address' }, // wallet owner granting authority
    { name: 'audience', type: 'address' }, // agent receiving authority
    { name: 'capabilityResource', type: 'string' }, // e.g. "filecoin-pay:storage"
    { name: 'capabilityAction', type: 'string' }, // e.g. "spend"
    { name: 'spendLimit', type: 'uint256' }, // micro-USDFC, cumulative cap
    { name: 'expiry', type: 'uint256' }, // unix seconds
    { name: 'nonce', type: 'uint256' },
    { name: 'revocationId', type: 'string' }, // checked against revocation set
  ],
  Invocation: [
    { name: 'delegationId', type: 'bytes32' }, // EIP-712 digest of delegation
    { name: 'invoker', type: 'address' }, // must equal delegation audience
    { name: 'resource', type: 'string' },
    { name: 'action', type: 'string' },
    { name: 'amount', type: 'uint256' }, // micro-USDFC
    { name: 'nonce', type: 'uint256' }, // replay protection per delegation
    { name: 'issuedAt', type: 'uint256' }, // unix seconds
  ],
};

export const MICRO = 1_000_000n;
export const usdfc = (whole) => BigInt(Math.round(whole * 1_000_000));
