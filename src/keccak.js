// Pure-JS Keccak-256 (original Keccak padding 0x01, NOT NIST SHA3-256).
// Prototype only: no dependencies, so reviewers can run it anywhere Node runs.
// Verified against published vectors in test/prototype.test.js
// (keccak256("") and keccak256("abc")).

const MASK64 = (1n << 64n) - 1n;

const ROUND_CONSTANTS = [
  0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an,
  0x8000000080008000n, 0x000000000000808bn, 0x0000000080000001n,
  0x8000000080008081n, 0x8000000000008009n, 0x000000000000008an,
  0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an,
  0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n,
  0x8000000000008003n, 0x8000000000008002n, 0x8000000000000080n,
  0x000000000000800an, 0x800000008000000an, 0x8000000080008081n,
  0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n,
];

// Rotation offsets r[x][y], flattened index x + 5*y.
const ROTATION = [
  0, 1, 62, 28, 27,
  36, 44, 6, 55, 20,
  3, 10, 43, 25, 39,
  41, 45, 15, 21, 8,
  18, 2, 61, 56, 14,
];

// Pi permutation target lane for lane (x, y): (y, (2x + 3y) mod 5).
const PI = new Array(25);
for (let x = 0; x < 5; x++) {
  for (let y = 0; y < 5; y++) {
    PI[x + 5 * y] = y + 5 * ((2 * x + 3 * y) % 5);
  }
}

function rotl(v, n) {
  if (n === 0) return v;
  const b = BigInt(n);
  return ((v << b) | (v >> (64n - b))) & MASK64;
}

function keccakF1600(state) {
  for (let round = 0; round < 24; round++) {
    // Theta
    const c = new Array(5);
    for (let x = 0; x < 5; x++) {
      c[x] = state[x] ^ state[x + 5] ^ state[x + 10] ^ state[x + 15] ^ state[x + 20];
    }
    const d = new Array(5);
    for (let x = 0; x < 5; x++) {
      d[x] = c[(x + 4) % 5] ^ rotl(c[(x + 1) % 5], 1);
    }
    for (let x = 0; x < 5; x++) {
      for (let y = 0; y < 5; y++) state[x + 5 * y] ^= d[x];
    }
    // Rho + Pi
    const b = new Array(25);
    for (let i = 0; i < 25; i++) b[PI[i]] = rotl(state[i], ROTATION[i]);
    // Chi
    for (let x = 0; x < 5; x++) {
      for (let y = 0; y < 5; y++) {
        state[x + 5 * y] =
          b[x + 5 * y] ^
          (~b[((x + 1) % 5) + 5 * y] & MASK64 & b[((x + 2) % 5) + 5 * y]);
      }
    }
    // Iota
    state[0] ^= ROUND_CONSTANTS[round];
  }
}

const RATE = 136; // bytes, for 256-bit output (capacity 512)

export function keccak256(data) {
  const input = Buffer.isBuffer(data) ? data : Buffer.from(data);
  const state = new Array(25).fill(0n);

  // Pad10*1 with Keccak domain suffix 0x01.
  const paddedLength = Math.ceil((input.length + 1) / RATE) * RATE;
  const padded = Buffer.alloc(paddedLength, 0);
  input.copy(padded);
  padded[input.length] ^= 0x01;
  padded[paddedLength - 1] ^= 0x80;

  for (let offset = 0; offset < paddedLength; offset += RATE) {
    for (let i = 0; i < RATE / 8; i++) {
      state[i] ^= padded.readBigUInt64LE(offset + i * 8);
    }
    keccakF1600(state);
  }

  const out = Buffer.alloc(32);
  for (let i = 0; i < 4; i++) out.writeBigUInt64LE(state[i], i * 8);
  return out;
}

export function keccak256Hex(data) {
  return '0x' + keccak256(data).toString('hex');
}
