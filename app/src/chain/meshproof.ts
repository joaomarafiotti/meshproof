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
  createdSlot: bigint;
  /** Unix seconds from the cluster clock at registration. */
  createdAt: number;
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

const OFFER_ACCOUNT_BYTES = 266;
const LICENSE_ACCOUNT_BYTES = 100;
const TOKEN_ACCOUNT_BYTES = 165;

function decodeOffer(address: PublicKey, data: Uint8Array): OfferAccount {
  const d = new Uint8Array(data);
  const v = view(d);
  const idLength = Math.min(v.getUint32(230, true), 32);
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
    createdSlot: v.getBigUint64(214, true),
    createdAt: Number(v.getBigInt64(222, true)),
    offerId: new TextDecoder().decode(d.slice(234, 234 + idLength)),
  };
}

function decodeLicense(address: PublicKey, data: Uint8Array): LicenseAccount {
  const d = new Uint8Array(data);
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

/** Returns null when the account does not exist or is not owned by the program. */
export async function fetchOffer(connection: Connection, address: PublicKey): Promise<OfferAccount | null> {
  const info = await connection.getAccountInfo(address, 'confirmed');
  if (!info || !info.owner.equals(PROGRAM_ID) || info.data.length !== OFFER_ACCOUNT_BYTES) return null;
  return decodeOffer(address, info.data);
}

/**
 * Offers whose raw file hash or geometry digest equals `digestHex`, read from
 * the program's accounts with a `memcmp` filter. Order is by registration
 * slot; the first one is not presumed to be the author.
 */
export async function findOffers(
  connection: Connection,
  field: 'rawSha256' | 'geometryDigest',
  digestHex: string,
): Promise<OfferAccount[]> {
  const bytes = Uint8Array.from(digestHex.match(/../g)!.map((pair) => parseInt(pair, 16)));
  const accounts = await connection.getProgramAccounts(PROGRAM_ID, {
    commitment: 'confirmed',
    filters: [
      { dataSize: OFFER_ACCOUNT_BYTES },
      // A 32-byte value has the same base58 form as a public key.
      { memcmp: { offset: field === 'rawSha256' ? 42 : 74, bytes: new PublicKey(bytes).toBase58() } },
    ],
  });
  return accounts
    .map(({ pubkey, account }) => decodeOffer(pubkey, account.data))
    .sort((a, b) => (a.createdSlot < b.createdSlot ? -1 : a.createdSlot > b.createdSlot ? 1 : 0));
}

/** Returns null when no licence account exists for this offer and holder. */
export async function fetchLicense(
  connection: Connection,
  offer: PublicKey,
  holder: PublicKey,
): Promise<LicenseAccount | null> {
  const address = licenseAddress(offer, holder);
  const info = await connection.getAccountInfo(address, 'confirmed');
  if (!info || !info.owner.equals(PROGRAM_ID) || info.data.length !== LICENSE_ACCOUNT_BYTES) return null;
  return decodeLicense(address, info.data);
}

/** One consistent snapshot of everything a purchase needs to know. */
export interface OrderSnapshot {
  license: LicenseAccount | null;
  /** USDC base units in the order's deposit account; null when it does not exist. */
  deposit: bigint | null;
  /** Lamports held by the wallet. */
  holderLamports: bigint;
  /** USDC base units in the wallet's own account; null when it has none. */
  holderUsdc: bigint | null;
}

function tokenAmount(info: { owner: PublicKey; data: Uint8Array } | null): bigint | null {
  if (!info || !info.owner.equals(TOKEN_PROGRAM_ID) || info.data.length !== TOKEN_ACCOUNT_BYTES) return null;
  return view(new Uint8Array(info.data)).getBigUint64(64, true);
}

/** Reads licence, deposit and wallet balances in a single RPC request. */
export async function fetchOrderSnapshot(
  connection: Connection,
  offer: PublicKey,
  holder: PublicKey,
): Promise<OrderSnapshot> {
  const license = licenseAddress(offer, holder);
  const [licenseInfo, depositInfo, holderInfo, holderUsdcInfo] = await connection.getMultipleAccountsInfo(
    [license, associatedTokenAddress(license), holder, associatedTokenAddress(holder)],
    'confirmed',
  );
  const isLicense =
    licenseInfo && licenseInfo.owner.equals(PROGRAM_ID) && licenseInfo.data.length === LICENSE_ACCOUNT_BYTES;
  return {
    license: isLicense ? decodeLicense(license, licenseInfo.data) : null,
    deposit: tokenAmount(depositInfo ?? null),
    holderLamports: BigInt(holderInfo?.lamports ?? 0),
    holderUsdc: tokenAmount(holderUsdcInfo ?? null),
  };
}

export type LicenseEventKind =
  | 'order-opened'
  | 'deposit'
  | 'settled'
  | 'recovered'
  | 'purchased'
  | 'manual-grant'
  | 'other';

export interface LicenseEvent {
  signature: string;
  kind: LicenseEventKind;
  slot: number;
  /** Unix seconds, when the RPC node reports it. */
  blockTime: number | null;
  failed: boolean;
  feePayer: string | null;
  /** USDC base units that entered the order's deposit account, for a deposit. */
  amount: bigint | null;
}

const LOG_KINDS: [string, LicenseEventKind][] = [
  ['Instruction: OpenOrder', 'order-opened'],
  ['Instruction: Settle', 'settled'],
  ['Instruction: Recover', 'recovered'],
  ['Instruction: Purchase', 'purchased'],
  ['Instruction: GrantManual', 'manual-grant'],
];

/**
 * Transactions that touched a licence account, oldest first, labelled from
 * the program's own log lines. A transaction without a MeshProof instruction
 * that changes the order's deposit is labelled as a deposit.
 */
export async function fetchLicenseEvents(connection: Connection, license: PublicKey): Promise<LicenseEvent[]> {
  const signatures = await connection.getSignaturesForAddress(license, { limit: 20 }, 'confirmed');
  const deposit = associatedTokenAddress(license).toBase58();
  const events: LicenseEvent[] = [];
  for (const entry of signatures.reverse()) {
    let kind: LicenseEventKind = 'other';
    let feePayer: string | null = null;
    let amount: bigint | null = null;
    try {
      const tx = await connection.getTransaction(entry.signature, {
        commitment: 'confirmed',
        maxSupportedTransactionVersion: 0,
      });
      const logs = tx?.meta?.logMessages ?? [];
      const keys = tx?.transaction.message.staticAccountKeys ?? [];
      feePayer = keys[0]?.toBase58() ?? null;
      const fromLog = LOG_KINDS.find(([needle]) => logs.some((line) => line.includes(needle)));
      if (fromLog) {
        kind = fromLog[1];
      } else {
        const index = keys.findIndex((key) => key.toBase58() === deposit);
        const before = tx?.meta?.preTokenBalances?.find((b) => b.accountIndex === index)?.uiTokenAmount.amount ?? '0';
        const after = tx?.meta?.postTokenBalances?.find((b) => b.accountIndex === index)?.uiTokenAmount.amount;
        if (index >= 0 && after !== undefined && BigInt(after) > BigInt(before)) {
          kind = 'deposit';
          amount = BigInt(after) - BigInt(before);
        }
      }
    } catch {
      // Keep the signature even when its details cannot be read right now.
    }
    events.push({
      signature: entry.signature,
      kind,
      slot: entry.slot,
      blockTime: entry.blockTime ?? null,
      failed: entry.err !== null,
      feePayer,
      amount,
    });
  }
  return events;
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
