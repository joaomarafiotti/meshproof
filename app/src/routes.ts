import type { PublicKey } from '@solana/web3.js';

/** Public receipt for one offer and one wallet. */
export function receiptHref(offer: PublicKey | string, wallet: PublicKey | string): string {
  const text = (value: PublicKey | string): string => (typeof value === 'string' ? value : value.toBase58());
  return `#/license/${text(offer)}/${text(wallet)}`;
}
