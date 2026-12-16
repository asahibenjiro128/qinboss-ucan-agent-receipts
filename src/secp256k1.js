// Minimal secp256k1 ECDSA sign / recover with BigInt + Node crypto HMAC.
// PROTOTYPE ONLY. This exists so the demo runs with zero dependencies and
// reviewers can read every line. Production code should use an audited
// library (viem/ethers/noble-curves) and a real wallet for signing.
//
// Test keys used by tests/demo/vectors are well-known throwaway values
// (private key 1, 2, 3). They are public, hold nothing, and must never
// be used for real funds. No real wallet key is ever read by this code.

import { createHmac, randomBytes } from 'node:crypto';
import { keccak256 } from './keccak.js';

const P = 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn;
const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const G = {
  x: 0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n,
  y: 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n,
};

const mod = (a, m = P) => ((a % m) + m) % m;

function modPow(base, exp, m) {
  let result = 1n;
  let b = mod(base, m);
  let e = exp;
  while (e > 0n) {
    if (e & 1n) result = (result * b) % m;
    b = (b * b) % m;
    e >>= 1n;
  }
  return result;
}

const modInv = (a, m = P) => modPow(a, m - 2n, m);

function pointAdd(p1, p2) {
  if (p1 === null) return p2;
  if (p2 === null) return p1;
  if (p1.x === p2.x && mod(p1.y + p2.y) === 0n) return null;
  let lambda;
  if (p1.x === p2.x && p1.y === p2.y) {
    lambda = mod(3n * p1.x * p1.x * modInv(2n * p1.y));
  } else {
    lambda = mod((p2.y - p1.y) * modInv(p2.x - p1.x));
  }
  const x = mod(lambda * lambda - p1.x - p2.x);
  const y = mod(lambda * (p1.x - x) - p1.y);
  return { x, y };
}

function pointMul(k, point = G) {
  let result = null;
  let addend = point;
  let scalar = mod(k, N);
  while (scalar > 0n) {
    if (scalar & 1n) result = pointAdd(result, addend);
    addend = pointAdd(addend, addend);
    scalar >>= 1n;
  }
  return result;
}

export function privateKeyToAddress(privateKey) {
  const pub = pointMul(privateKey);
  const buf = Buffer.concat([
    Buffer.from(pub.x.toString(16).padStart(64, '0'), 'hex'),
    Buffer.from(pub.y.toString(16).padStart(64, '0'), 'hex'),
  ]);
  return '0x' + keccak256(buf).subarray(12).toString('hex');
}

// RFC 6979 deterministic nonce generation (HMAC-SHA256), so test vectors
// are reproducible byte-for-byte.
function deterministicK(privateKey, digest) {
  const x = Buffer.from(privateKey.toString(16).padStart(64, '0'), 'hex');
  let h1 = Buffer.from(digest);
  const z = BigInt('0x' + h1.toString('hex'));
  if (z >= N) {
    h1 = Buffer.from((z - N).toString(16).padStart(64, '0'), 'hex');
  }
  let v = Buffer.alloc(32, 0x01);
  let k = Buffer.alloc(32, 0x00);
  const hmac = (key, data) => createHmac('sha256', key).update(data).digest();
  k = hmac(k, Buffer.concat([v, Buffer.from([0x00]), x, h1]));
  v = hmac(k, v);
  k = hmac(k, Buffer.concat([v, Buffer.from([0x01]), x, h1]));
  v = hmac(k, v);
  for (;;) {
    v = hmac(k, v);
    const candidate = BigInt('0x' + v.toString('hex'));
    if (candidate >= 1n && candidate < N) return candidate;
    k = hmac(k, Buffer.concat([v, Buffer.from([0x00])]));
    v = hmac(k, v);
  }
}

// Sign a 32-byte digest. Returns { r, s, v } with low-s normalisation,
// v in {27, 28} (Ethereum convention).
export function signDigest(privateKey, digest) {
  const z = BigInt('0x' + Buffer.from(digest).toString('hex'));
  const k = deterministicK(privateKey, digest);
  const point = pointMul(k);
  const r = mod(point.x, N);
  let s = mod(modInv(k, N) * (z + r * privateKey), N);
  let recoveryId = Number(point.y & 1n) | (point.x >= N ? 2 : 0);
  if (s > N / 2n) {
    s = N - s;
    recoveryId ^= 1;
  }
  return { r, s, v: 27 + recoveryId };
}

export function signatureToHex({ r, s, v }) {
  return (
    '0x' +
    r.toString(16).padStart(64, '0') +
    s.toString(16).padStart(64, '0') +
    v.toString(16).padStart(2, '0')
  );
}

export function parseSignature(hex) {
  if (typeof hex !== 'string' || !/^0x[0-9a-fA-F]{130}$/.test(hex)) return null;
  const r = BigInt('0x' + hex.slice(2, 66));
  const s = BigInt('0x' + hex.slice(66, 130));
  const v = parseInt(hex.slice(130, 132), 16);
  if (r === 0n || r >= N || s === 0n || s >= N) return null;
  if (v !== 27 && v !== 28) return null;
  return { r, s, v };
}

// Recover signer address from digest + signature, or null if invalid.
export function recoverAddress(digest, signatureHex) {
  const sig = parseSignature(signatureHex);
  if (!sig) return null;
  const { r, s, v } = sig;
  const recoveryId = v - 27;
  const x = r + BigInt(recoveryId >> 1) * N;
  if (x >= P) return null;
  // y^2 = x^3 + 7 (mod p); p % 4 == 3 so sqrt = a^((p+1)/4)
  const alpha = mod(x * x * x + 7n);
  let y = modPow(alpha, (P + 1n) / 4n, P);
  if (mod(y * y) !== alpha) return null;
  if (Number(y & 1n) !== (recoveryId & 1)) y = P - y;
  const pointR = { x, y };
  // Q = r^-1 (sR - zG)
  const z = BigInt('0x' + Buffer.from(digest).toString('hex'));
  const rInv = modInv(r, N);
  const sR = pointMul(mod(s * rInv, N), pointR);
  const zG = pointMul(mod(z * rInv, N));
  const negZG = zG === null ? null : { x: zG.x, y: mod(-zG.y) };
  const q = pointAdd(sR, negZG);
  if (q === null) return null;
  const buf = Buffer.concat([
    Buffer.from(q.x.toString(16).padStart(64, '0'), 'hex'),
    Buffer.from(q.y.toString(16).padStart(64, '0'), 'hex'),
  ]);
  return '0x' + keccak256(buf).subarray(12).toString('hex');
}

// Ephemeral throwaway key for demos. Never persisted, never funded.
export function ephemeralKey() {
  for (;;) {
    const candidate = BigInt('0x' + randomBytes(32).toString('hex'));
    if (candidate >= 1n && candidate < N) return candidate;
  }
}
