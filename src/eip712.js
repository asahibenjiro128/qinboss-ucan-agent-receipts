// EIP-712 typed-data hashing for the field types this prototype uses:
// address, uint256, string, bytes32, bool, and nested structs.
// Follows EIP-712 encodeType / encodeData / hashStruct / domainSeparator.

import { keccak256 } from './keccak.js';

function dependencies(primaryType, types, found = new Set()) {
  if (found.has(primaryType)) return found;
  found.add(primaryType);
  for (const field of types[primaryType] ?? []) {
    const base = field.type.replace(/\[\]$/, '');
    if (types[base]) dependencies(base, types, found);
  }
  return found;
}

export function encodeType(primaryType, types) {
  const deps = [...dependencies(primaryType, types)]
    .filter((t) => t !== primaryType)
    .sort();
  return [primaryType, ...deps]
    .map(
      (t) =>
        `${t}(${types[t].map((f) => `${f.type} ${f.name}`).join(',')})`,
    )
    .join('');
}

export function typeHash(primaryType, types) {
  return keccak256(Buffer.from(encodeType(primaryType, types), 'utf8'));
}

function encodeValue(type, value, types) {
  if (types[type]) return hashStruct(type, value, types);
  switch (type) {
    case 'address': {
      const hex = String(value).toLowerCase().replace(/^0x/, '');
      if (!/^[0-9a-f]{40}$/.test(hex)) throw new Error(`bad address: ${value}`);
      return Buffer.from(hex.padStart(64, '0'), 'hex');
    }
    case 'uint256': {
      const n = BigInt(value);
      if (n < 0n || n >= 1n << 256n) throw new Error(`uint256 out of range: ${value}`);
      return Buffer.from(n.toString(16).padStart(64, '0'), 'hex');
    }
    case 'bool':
      return Buffer.from((value ? 1n : 0n).toString(16).padStart(64, '0'), 'hex');
    case 'string':
      return keccak256(Buffer.from(String(value), 'utf8'));
    case 'bytes32': {
      const hex = String(value).toLowerCase().replace(/^0x/, '');
      if (!/^[0-9a-f]{64}$/.test(hex)) throw new Error(`bad bytes32: ${value}`);
      return Buffer.from(hex, 'hex');
    }
    default:
      throw new Error(`unsupported EIP-712 type in prototype: ${type}`);
  }
}

export function hashStruct(primaryType, data, types) {
  const parts = [typeHash(primaryType, types)];
  for (const field of types[primaryType]) {
    parts.push(encodeValue(field.type, data[field.name], types));
  }
  return keccak256(Buffer.concat(parts));
}

export const DOMAIN_TYPES = {
  EIP712Domain: [
    { name: 'name', type: 'string' },
    { name: 'version', type: 'string' },
    { name: 'chainId', type: 'uint256' },
    { name: 'verifyingContract', type: 'address' },
  ],
};

export function domainSeparator(domain) {
  return hashStruct('EIP712Domain', domain, DOMAIN_TYPES);
}

// The digest a wallet signs for eth_signTypedData_v4.
export function typedDataDigest(domain, primaryType, data, types) {
  return keccak256(
    Buffer.concat([
      Buffer.from([0x19, 0x01]),
      domainSeparator(domain),
      hashStruct(primaryType, data, types),
    ]),
  );
}
