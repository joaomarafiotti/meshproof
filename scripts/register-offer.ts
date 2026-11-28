// Registers an offer on Solana Devnet for a fixture and a terms text.
//
//   node scripts/register-offer.ts <offer-id> <price-in-usdc-base-units> [fixture] [terms-file]
//
// Defaults: fixture `bracket-original.stl`, terms
// `app/public/terms/meshproof-print-license-v1.txt`. The terms hash is the
// SHA-256 of the exact bytes of that file, the same bytes the web app serves.
//
// Devnet only: the genesis hash is checked before anything is signed. The
// wallet comes from ANCHOR_WALLET or the project's development keypair outside
// the repository; its contents are never printed.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import anchor from '@anchor-lang/core';
import { Connection, Keypair, PublicKey, SystemProgram } from '@solana/web3.js';
import { GEOMETRY_VERSION, fingerprintStl } from '../app/src/geometry/index.ts';

const DEVNET_GENESIS = 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG';
const RPC_URL = process.env.ANCHOR_PROVIDER_URL || 'https://api.devnet.solana.com';
const WALLET_PATH =
  process.env.ANCHOR_WALLET || join(homedir(), '.config/solana/meshproof-devnet-keypair.json');

const [offerId, priceArg, fixtureArg, termsArg] = process.argv.slice(2);
const price = Number(priceArg);
if (!offerId || !Number.isSafeInteger(price) || price <= 0) {
  console.error('usage: node scripts/register-offer.ts <offer-id> <price-in-usdc-base-units> [fixture] [terms-file]');
  process.exit(2);
}
const fixtureName = fixtureArg ?? 'bracket-original.stl';
const termsUrl = termsArg
  ? new URL(termsArg, `file://${process.cwd()}/`)
  : new URL('../app/public/terms/meshproof-print-license-v1.txt', import.meta.url);
const TERMS_VERSION = 1;

const connection = new Connection(RPC_URL, 'confirmed');
const genesis = await connection.getGenesisHash();
if (genesis !== DEVNET_GENESIS) {
  throw new Error(`Refusing to run: ${RPC_URL} is not Solana Devnet (genesis ${genesis}).`);
}

const idl = JSON.parse(readFileSync(new URL('../target/idl/meshproof.json', import.meta.url), 'utf8'));
const issuer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(WALLET_PATH, 'utf8'))));
const provider = new anchor.AnchorProvider(connection, new anchor.Wallet(issuer), { commitment: 'confirmed' });
const program = new anchor.Program(idl, provider);

const fixture = new Uint8Array(readFileSync(new URL(`../fixtures/${fixtureName}`, import.meta.url)));
const fingerprint = await fingerprintStl(fixture);
const termsHash = createHash('sha256').update(readFileSync(termsUrl)).digest('hex');
const bytes32 = (hex: string): number[] => [...Buffer.from(hex, 'hex')];

const [offer] = PublicKey.findProgramAddressSync(
  [Buffer.from('offer'), issuer.publicKey.toBuffer(), Buffer.from(offerId)],
  program.programId,
);

// The IDL is loaded at runtime, so the method map is untyped here.
const signature = await program.methods
  .registerOffer!({
    offerId,
    rawSha256: bytes32(fingerprint.rawSha256),
    geometryDigest: bytes32(fingerprint.geometryDigest),
    geometryVersion: GEOMETRY_VERSION,
    termsHash: bytes32(termsHash),
    termsVersion: TERMS_VERSION,
    price: new anchor.BN(price),
  })
  .accountsStrict({ issuer: issuer.publicKey, offer, systemProgram: SystemProgram.programId })
  .rpc();

const latest = await connection.getLatestBlockhash('finalized');
await connection.confirmTransaction({ signature, ...latest }, 'finalized');

console.log(
  JSON.stringify(
    {
      cluster: 'devnet',
      programId: program.programId.toBase58(),
      issuer: issuer.publicKey.toBase58(),
      offerId,
      offer: offer.toBase58(),
      signature,
      fixture: fixtureName,
      rawSha256: fingerprint.rawSha256,
      geometryDigest: fingerprint.geometryDigest,
      termsHash,
      termsVersion: TERMS_VERSION,
      price,
      explorer: {
        transaction: `https://explorer.solana.com/tx/${signature}?cluster=devnet`,
        offer: `https://explorer.solana.com/address/${offer.toBase58()}?cluster=devnet`,
      },
    },
    null,
    2,
  ),
);
