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
 * shown as if it were current, and an answer for one wallet is never shown
 * for another.
 */
export function useOrderSnapshot(offer: PublicKey | null, wallet: PublicKey | null, intervalMs = 10_000) {
  const offerKey = offer?.toBase58() ?? null;
  const walletKey = wallet?.toBase58() ?? null;
  const key = offerKey && walletKey ? `${offerKey}/${walletKey}` : null;

  const [stored, setStored] = useState<{ key: string | null; state: SnapshotState }>({ key: null, state: { status: 'idle' } });
  const request = useRef(0);

  const refresh = useCallback(
    async (quiet = false): Promise<void> => {
      const id = ++request.current;
      if (!offerKey || !walletKey || !key) {
        setStored({ key: null, state: { status: 'idle' } });
        return;
      }
      if (!quiet) setStored({ key, state: { status: 'loading' } });
      // The public RPC drops a request now and then: try twice before
      // reporting that the state cannot be verified.
      for (let attempt = 1; ; attempt++) {
        try {
          const snapshot = await fetchOrderSnapshot(connection, new PublicKey(offerKey), new PublicKey(walletKey));
          if (id === request.current) setStored({ key, state: { status: 'ready', snapshot, readAt: Date.now() } });
          return;
        } catch (error) {
          if (id !== request.current) return;
          if (attempt >= 2) {
            setStored({ key, state: { status: 'error', message: explainError(error) } });
            return;
          }
          await new Promise((resolve) => window.setTimeout(resolve, 1200));
        }
      }
    },
    [offerKey, walletKey, key],
  );

  useEffect(() => {
    void refresh();
    if (!key) return;
    const timer = window.setInterval(() => void refresh(true), intervalMs);
    return () => window.clearInterval(timer);
  }, [refresh, key, intervalMs]);

  // Until the read for the current offer and wallet has started, report loading.
  const state: SnapshotState = !key ? { status: 'idle' } : stored.key === key ? stored.state : { status: 'loading' };
  return { state, refresh };
}
