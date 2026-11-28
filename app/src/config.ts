// Single source of network configuration for the web app. Devnet only.
import { PublicKey } from '@solana/web3.js';

const env = import.meta.env;

export const CLUSTER = 'devnet' as const;
export const RPC_URL: string = env.VITE_SOLANA_RPC_URL || 'https://api.devnet.solana.com';

export const PROGRAM_ID = new PublicKey(
  env.VITE_PROGRAM_ID || 'H8A2WFQTKEtX3oEd8FzctaVzAH9kSUDVfpHBy5cf2uhW',
);

/** USDC on Solana Devnet, as published by Circle. */
export const USDC_MINT = new PublicKey(
  env.VITE_USDC_MINT || '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU',
);
export const USDC_DECIMALS = 6;

/** Publishable key only. It is public by design; secrets never belong here. */
export const POLLAR_PUBLISHABLE_KEY: string | undefined = env.VITE_POLLAR_PUBLISHABLE_KEY || undefined;

export const TOKEN_PROGRAM_ID = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
export const ASSOCIATED_TOKEN_PROGRAM_ID = new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL');

const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text);

export function offerAddress(issuer: PublicKey, offerId: string): PublicKey {
  return PublicKey.findProgramAddressSync(
    [utf8('offer'), issuer.toBytes(), utf8(offerId)],
    PROGRAM_ID,
  )[0];
}

/** One licence per offer and holder. */
export function licenseAddress(offer: PublicKey, holder: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [utf8('license'), offer.toBytes(), holder.toBytes()],
    PROGRAM_ID,
  )[0];
}

/** Canonical associated token account; the owner may be a program address. */
export function associatedTokenAddress(owner: PublicKey, mint: PublicKey = USDC_MINT): PublicKey {
  return PublicKey.findProgramAddressSync(
    [owner.toBytes(), TOKEN_PROGRAM_ID.toBytes(), mint.toBytes()],
    ASSOCIATED_TOKEN_PROGRAM_ID,
  )[0];
}

export const explorerTx = (signature: string): string =>
  `https://explorer.solana.com/tx/${signature}?cluster=${CLUSTER}`;
export const explorerAddress = (address: string): string =>
  `https://explorer.solana.com/address/${address}?cluster=${CLUSTER}`;
