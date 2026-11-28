// D1: sends one real `register_offer` transaction and prints its evidence.
//
//   node scripts/d1-register-offer.ts [offer-id] [price-in-base-units]
//
// Network: Devnet only. The script checks the cluster's genesis hash before
// signing anything. The wallet is read from ANCHOR_WALLET or the project's
// development keypair outside the repository; its contents are never printed.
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
const IS_LOCAL = /^https?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(RPC_URL);

const offerId = process.argv[2] ?? 'd1-smoke-1';
const FIXTURE = 'bracket-original.stl';
// Placeholder used only for this proof. The real terms text ships with the app.
const PLACEHOLDER_TERMS = 'MeshProof D1 smoke test. Placeholder terms, not a licence.';
// Test value in USDC base units (6 decimals). Default: 5 USDC.
const PRICE_BASE_UNITS = Number(process.argv[3] ?? 5_000_000);
if (!Number.isSafeInteger(PRICE_BASE_UNITS) || PRICE_BASE_UNITS <= 0) {
  throw new Error('price must be a positive integer in base units');
}

const connection = new Connection(RPC_URL, 'confirmed');
const genesis = await connection.getGenesisHash();
if (!IS_LOCAL && genesis !== DEVNET_GENESIS) {
  throw new Error(`Refusing to run: ${RPC_URL} is not Solana Devnet (genesis ${genesis}).`);
}

const idl = JSON.parse(readFileSync(new URL('../target/idl/meshproof.json', import.meta.url), 'utf8'));
const issuer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(WALLET_PATH, 'utf8'))));
const provider = new anchor.AnchorProvider(connection, new anchor.Wallet(issuer), {
  commitment: 'confirmed',
});
const program = new anchor.Program(idl, provider);

const fixture = new Uint8Array(readFileSync(new URL(`../fixtures/${FIXTURE}`, import.meta.url)));
const fingerprint = await fingerprintStl(fixture);
const termsHash = createHash('sha256').update(PLACEHOLDER_TERMS, 'utf8').digest('hex');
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
    termsVersion: 1,
    price: new anchor.BN(PRICE_BASE_UNITS),
  })
  .accountsStrict({ issuer: issuer.publicKey, offer, systemProgram: SystemProgram.programId })
  .rpc();

const latest = await connection.getLatestBlockhash('finalized');
await connection.confirmTransaction({ signature, ...latest }, 'finalized');

const cluster = IS_LOCAL ? `custom&customUrl=${encodeURIComponent(RPC_URL)}` : 'devnet';
console.log(
  JSON.stringify(
    {
      cluster: IS_LOCAL ? 'local test validator' : 'devnet',
      genesisHash: genesis,
      programId: program.programId.toBase58(),
      issuer: issuer.publicKey.toBase58(),
      offerId,
      offer: offer.toBase58(),
      signature,
      commitment: 'finalized',
      sent: {
        fixture: FIXTURE,
        rawSha256: fingerprint.rawSha256,
        geometryDigest: fingerprint.geometryDigest,
        geometryVersion: GEOMETRY_VERSION,
        termsHash,
        termsVersion: 1,
        price: PRICE_BASE_UNITS,
      },
      explorer: {
        transaction: `https://explorer.solana.com/tx/${signature}?cluster=${cluster}`,
        offer: `https://explorer.solana.com/address/${offer.toBase58()}?cluster=${cluster}`,
        program: `https://explorer.solana.com/address/${program.programId.toBase58()}?cluster=${cluster}`,
      },
    },
    null,
    2,
  ),
);
