import { PublicKey } from '@solana/web3.js';
import { USDC_DECIMALS } from './config.ts';

export function shortAddress(address: string, edge = 4): string {
  return address.length <= edge * 2 + 1 ? address : `${address.slice(0, edge)}…${address.slice(-edge)}`;
}

export function shortHash(hash: string, edge = 8): string {
  return hash.length <= edge * 2 + 1 ? hash : `${hash.slice(0, edge)}…${hash.slice(-edge)}`;
}

/** Base units to a decimal string, without floating point. */
export function usdcAmount(baseUnits: bigint): string {
  const scale = 10n ** BigInt(USDC_DECIMALS);
  const whole = baseUnits / scale;
  const fraction = (baseUnits % scale).toString().padStart(USDC_DECIMALS, '0').replace(/0+$/, '');
  return fraction.length === 0 ? `${whole}` : `${whole}.${fraction}`;
}

export const usdc = (baseUnits: bigint): string => `${usdcAmount(baseUnits)} USDC`;

export function sol(lamports: bigint): string {
  return `${(Number(lamports) / 1e9).toFixed(4)} SOL`;
}

export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

export function dimensions(size: readonly [number, number, number]): string {
  return size.map((v) => Number(v.toPrecision(5)).toString()).join(' × ');
}

export function dateTime(unixSeconds: number | null): string {
  if (!unixSeconds) return 'time unavailable';
  return `${new Date(unixSeconds * 1000).toISOString().replace('T', ' ').slice(0, 19)} UTC`;
}

export function parseAddress(text: string): PublicKey | null {
  const trimmed = text.trim();
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(trimmed)) return null;
  try {
    return new PublicKey(trimmed);
  } catch {
    return null;
  }
}

export async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
