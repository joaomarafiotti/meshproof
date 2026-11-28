// Thin client for the MeshProof program: instruction building from the IDL
// and decoding of Offer and License accounts read through RPC.
import {
  Connection,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from '@solana/web3.js';
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  USDC_MINT,
  associatedTokenAddress,
  licenseAddress,
} from '../config.ts';
import idl from '../idl/meshproof.json';

interface IdlAccount {
  name: string;
  writable?: boolean;
  signer?: boolean;
}
interface IdlInstruction {
  name: string;
  discriminator: number[];
  accounts: IdlAccount[];
}

if (idl.address !== PROGRAM_ID.toBase58()) {
  throw new Error('The bundled IDL belongs to a different program id.');
}

function instruction(name: string, accounts: Record<string, PublicKey>): TransactionInstruction {
  const spec = (idl.instructions as IdlInstruction[]).find((i) => i.name === name);
  if (!spec) throw new Error(`Unknown instruction ${name}`);
  return new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: spec.accounts.map((account) => {
      const pubkey = accounts[account.name];
      if (!pubkey) throw new Error(`Missing account ${account.name} for ${name}`);
      return { pubkey, isSigner: account.signer === true, isWritable: account.writable === true };
    }),
    // None of the licence instructions takes arguments.
    data: Uint8Array.from(spec.discriminator) as unknown as Buffer,
  });
}

const programs = {
  mint: USDC_MINT,
  token_program: TOKEN_PROGRAM_ID,
  associated_token_program: ASSOCIATED_TOKEN_PROGRAM_ID,
  system_program: SystemProgram.programId,
};

export interface OfferAccount {
  address: PublicKey;
  issuer: PublicKey;
  rawSha256: string;
  geometryDigest: string;
  geometryVersion: number;
  termsHash: string;
  termsVersion: number;
  price: bigint;
  mint: PublicKey;
  beneficiary: PublicKey;
  offerId: string;
}

export type LicenseStatus = 'pending' | 'active';
export type LicenseOrigin = 'unset' | 'paid' | 'manual';

export interface LicenseAccount {
  address: PublicKey;
  offer: PublicKey;
  holder: PublicKey;
  status: LicenseStatus;
  origin: LicenseOrigin;
  openedSlot: bigint;
  activatedSlot: bigint;
  paidAmount: bigint;
}

const hex = (bytes: Uint8Array): string =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

function view(data: Uint8Array): DataView {
  return new DataView(data.buffer, data.byteOffset, data.byteLength);
}

/** Returns null when the account does not exist or is not owned by the program. */
export async function fetchOffer(connection: Connection, address: PublicKey): Promise<OfferAccount | null> {
  const info = await connection.getAccountInfo(address, 'confirmed');
  if (!info || !info.owner.equals(PROGRAM_ID) || info.data.length < 234) return null;
  const d = new Uint8Array(info.data);
  const v = view(d);
  const idLength = v.getUint32(230, true);
  return {
    address,
    issuer: new PublicKey(d.slice(10, 42)),
    rawSha256: hex(d.slice(42, 74)),
    geometryDigest: hex(d.slice(74, 106)),
    geometryVersion: v.getUint16(106, true),
    termsHash: hex(d.slice(108, 140)),
    termsVersion: v.getUint16(140, true),
    price: v.getBigUint64(142, true),
    mint: new PublicKey(d.slice(150, 182)),
    beneficiary: new PublicKey(d.slice(182, 214)),
    offerId: new TextDecoder().decode(d.slice(234, 234 + idLength)),
  };
}

/** Returns null when no licence account exists for this offer and holder. */
export async function fetchLicense(
  connection: Connection,
  offer: PublicKey,
  holder: PublicKey,
): Promise<LicenseAccount | null> {
  const address = licenseAddress(offer, holder);
  const info = await connection.getAccountInfo(address, 'confirmed');
  if (!info || !info.owner.equals(PROGRAM_ID) || info.data.length < 100) return null;
  const d = new Uint8Array(info.data);
  const v = view(d);
  return {
    address,
    offer: new PublicKey(d.slice(10, 42)),
    holder: new PublicKey(d.slice(42, 74)),
    status: d[74] === 1 ? 'active' : 'pending',
    origin: d[75] === 1 ? 'paid' : d[75] === 2 ? 'manual' : 'unset',
    openedSlot: v.getBigUint64(76, true),
    activatedSlot: v.getBigUint64(84, true),
    paidAmount: v.getBigUint64(92, true),
  };
}

export function openOrderInstruction(offer: PublicKey, holder: PublicKey): TransactionInstruction {
  const license = licenseAddress(offer, holder);
  return instruction('open_order', {
    holder,
    offer,
    license,
    order_token: associatedTokenAddress(license),
    ...programs,
  });
}

export function settleInstruction(offer: OfferAccount, holder: PublicKey, payer: PublicKey): TransactionInstruction {
  const license = licenseAddress(offer.address, holder);
  return instruction('settle', {
    payer,
    offer: offer.address,
    license,
    order_token: associatedTokenAddress(license),
    beneficiary: offer.beneficiary,
    beneficiary_token: associatedTokenAddress(offer.beneficiary),
    ...programs,
  });
}

export function recoverInstruction(offer: PublicKey, holder: PublicKey): TransactionInstruction {
  const license = licenseAddress(offer, holder);
  return instruction('recover', {
    holder,
    offer,
    license,
    order_token: associatedTokenAddress(license),
    holder_token: associatedTokenAddress(holder),
    ...programs,
  });
}

export function purchaseInstruction(offer: OfferAccount, holder: PublicKey): TransactionInstruction {
  return instruction('purchase', {
    holder,
    offer: offer.address,
    license: licenseAddress(offer.address, holder),
    holder_token: associatedTokenAddress(holder),
    beneficiary: offer.beneficiary,
    beneficiary_token: associatedTokenAddress(offer.beneficiary),
    ...programs,
  });
}

/** Unsigned legacy transaction, serialised as base64 for a wallet to sign. */
export async function unsignedTransaction(
  connection: Connection,
  feePayer: PublicKey,
  instructions: TransactionInstruction[],
): Promise<{ base64: string; blockhash: string; lastValidBlockHeight: number }> {
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
  const tx = new Transaction({ feePayer, blockhash, lastValidBlockHeight }).add(...instructions);
  const bytes = tx.serialize({ requireAllSignatures: false, verifySignatures: false });
  return { base64: toBase64(bytes), blockhash, lastValidBlockHeight };
}

export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

export function fromBase64(text: string): Uint8Array {
  return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
}
