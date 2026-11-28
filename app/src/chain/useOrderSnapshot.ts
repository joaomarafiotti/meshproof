import { PublicKey } from '@solana/web3.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { connection } from './connection.ts';
import { explainError } from './errors.ts';
import { fetchOrderSnapshot, type OrderSnapshot } from './meshproof.ts';

export type SnapshotState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; snapshot: OrderSnapshot; readAt: number }
  | { status: 'error'; message: string };

/**
 * License, deposit and balances for one offer and wallet, re-read every few
 * seconds. A failed read is reported as such: an earlier answer is never
 * shown as if it were current.
 */
export function useOrderSnapshot(offer: PublicKey | null, wallet: PublicKey | null, intervalMs = 10_000) {
  const [state, setState] = useState<SnapshotState>({ status: 'idle' });
  const request = useRef(0);
  const offerKey = offer?.toBase58() ?? null;
  const walletKey = wallet?.toBase58() ?? null;

  const refresh = useCallback(
    async (quiet = false): Promise<void> => {
      if (!offerKey || !walletKey) {
        setState({ status: 'idle' });
        return;
      }
      const id = ++request.current;
      if (!quiet) setState({ status: 'loading' });
      try {
        const snapshot = await fetchOrderSnapshot(connection, new PublicKey(offerKey), new PublicKey(walletKey));
        if (id === request.current) setState({ status: 'ready', snapshot, readAt: Date.now() });
      } catch (error) {
        if (id === request.current) setState({ status: 'error', message: explainError(error) });
      }
    },
    [offerKey, walletKey],
  );

  useEffect(() => {
    void refresh();
    if (!offerKey || !walletKey) return;
    const timer = window.setInterval(() => void refresh(true), intervalMs);
    return () => window.clearInterval(timer);
  }, [refresh, offerKey, walletKey, intervalMs]);

  return { state, refresh };
}
