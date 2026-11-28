#!/usr/bin/env node
// D1: reads an Offer account through plain JSON-RPC and decodes it by hand.
//
//   node scripts/d1-read-offer.mjs <offer-address> [transaction-signature]
//
// Deliberately independent from the Anchor client and from the app: no
// dependencies, only `fetch` and the documented account layout. It compares
// what is on chain with the reference vectors in fixtures/vectors.json.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const RPC_URL = process.env.ANCHOR_PROVIDER_URL || 'https://api.devnet.solana.com';
const PROGRAM_ID = 'H8A2WFQTKEtX3oEd8FzctaVzAH9kSUDVfpHBy5cf2uhW';
const FIXTURE = 'bracket-original.stl';

const [offerAddress, signature] = process.argv.slice(2);
if (!offerAddress) {
  console.error('usage: node scripts/d1-read-offer.mjs <offer-address> [transaction-signature]');
  process.exit(2);
}

async function rpc(method, params) {
  const response = await fetch(RPC_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  const body = await response.json();
  if (body.error) throw new Error(`${method}: ${JSON.stringify(body.error)}`);
  return body.result;
}

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function base58(bytes) {
  let n = 0n;
  for (const b of bytes) n = (n << 8n) | BigInt(b);
  let out = '';
  while (n > 0n) {
    out = ALPHABET[Number(n % 58n)] + out;
    n /= 58n;
  }
  for (const b of bytes) {
    if (b !== 0) break;
    out = '1' + out;
  }
  return out;
}
const hex = (bytes) => Buffer.from(bytes).toString('hex');

const genesisHash = await rpc('getGenesisHash', []);

const program = (await rpc('getAccountInfo', [PROGRAM_ID, { encoding: 'base64' }])).value;
const account = (await rpc('getAccountInfo', [offerAddress, { encoding: 'base64', commitment: 'finalized' }])).value;
if (!account) throw new Error(`Offer account ${offerAddress} not found on ${RPC_URL}`);

const data = Buffer.from(account.data[0], 'base64');
const discriminator = createHash('sha256').update('account:Offer').digest().subarray(0, 8);

// Layout: 8-byte discriminator, then the fields in declaration order.
let o = 8;
const take = (n) => data.subarray(o, (o += n));
const offer = {
  layoutVersion: take(1).readUInt8(0),
  bump: take(1).readUInt8(0),
  issuer: base58(take(32)),
  rawSha256: hex(take(32)),
  geometryDigest: hex(take(32)),
  geometryVersion: take(2).readUInt16LE(0),
  termsHash: hex(take(32)),
  termsVersion: take(2).readUInt16LE(0),
  price: take(8).readBigUInt64LE(0).toString(),
  mint: base58(take(32)),
  beneficiary: base58(take(32)),
  createdSlot: take(8).readBigUInt64LE(0).toString(),
  createdAt: new Date(Number(take(8).readBigInt64LE(0)) * 1000).toISOString(),
  offerId: (() => {
    const length = take(4).readUInt32LE(0);
    return take(length).toString('utf8');
  })(),
};

const vectors = JSON.parse(readFileSync(new URL('../fixtures/vectors.json', import.meta.url), 'utf8'));
const expected = vectors.files[FIXTURE];

const checks = {
  programIsExecutable: program?.executable === true,
  offerOwnedByProgram: account.owner === PROGRAM_ID,
  discriminatorMatches: data.subarray(0, 8).equals(discriminator),
  rawSha256MatchesFixture: offer.rawSha256 === expected.rawSha256,
  geometryDigestMatchesFixture: offer.geometryDigest === expected.geometryDigest,
  beneficiaryIsIssuer: offer.beneficiary === offer.issuer,
};

let transaction = null;
if (signature) {
  const tx = await rpc('getTransaction', [
    signature,
    { encoding: 'json', commitment: 'finalized', maxSupportedTransactionVersion: 0 },
  ]);
  if (!tx) throw new Error(`Transaction ${signature} not found (not finalized yet?)`);
  const keys = tx.transaction.message.accountKeys;
  transaction = {
    slot: tx.slot,
    blockTime: tx.blockTime ? new Date(tx.blockTime * 1000).toISOString() : null,
    error: tx.meta.err,
    feePayer: keys[0],
    fee: tx.meta.fee,
  };
  checks.transactionSucceeded = tx.meta.err === null;
  checks.transactionSignedByIssuer = keys[0] === offer.issuer;
  checks.transactionTouchesOffer = keys.includes(offerAddress);
  checks.transactionCallsProgram = keys.includes(PROGRAM_ID);
}

console.log(
  JSON.stringify(
    { rpc: RPC_URL, genesisHash, programId: PROGRAM_ID, offerAddress, dataLength: data.length, offer, transaction, checks },
    null,
    2,
  ),
);

if (Object.values(checks).some((ok) => ok !== true)) {
  console.error('FAIL: at least one check did not pass.');
  process.exit(1);
}
console.log('PASS: all checks passed.');
