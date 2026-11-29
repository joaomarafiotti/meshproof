// Whether the USDC of an active, paid license arrived through Pollar.
//
// The evidence is the same one the public receipt uses: a deposit into the
// order whose fee was paid by a Pollar wallet. Until that is read from Solana
// Devnet the answer is `null`, and nothing is claimed.
import { useEffect, useState } from 'react';
import { isPollarFeePayer } from '../catalog.ts';
import { connection } from './connection.ts';
import { fetchLicenseEvents, type LicenseAccount, type LicenseEvent } from './meshproof.ts';

export function depositedThroughPollar(events: LicenseEvent[]): boolean {
  return events.some((event) => event.kind === 'deposit' && !event.failed && isPollarFeePayer(event.feePayer));
}

const RETRIES = 3;
const RETRY_MS = 2500;

export function usePollarPayment(license: LicenseAccount | null): boolean | null {
  const paid = license?.status === 'active' && license.origin === 'paid' ? license.address : null;
  const key = paid?.toBase58() ?? null;
  const [answer, setAnswer] = useState<{ key: string; value: boolean } | null>(null);

  useEffect(() => {
    if (!paid || !key) return;
    let cancelled = false;
    let timer = 0;
    let attempt = 0;
    const read = () => {
      fetchLicenseEvents(connection, paid)
        .then((events) => {
          if (cancelled) return;
          const through = depositedThroughPollar(events);
          // A transaction that could not be read yet is retried before answering "no".
          const unread = events.length === 0 || events.some((event) => event.kind === 'other');
          if (!through && unread && attempt < RETRIES) {
            attempt += 1;
            timer = window.setTimeout(read, RETRY_MS);
          } else {
            setAnswer({ key, value: through });
          }
        })
        .catch(() => {
          if (cancelled) return;
          if (attempt < RETRIES) {
            attempt += 1;
            timer = window.setTimeout(read, RETRY_MS);
          } else {
            setAnswer({ key, value: false });
          }
        });
    };
    read();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // `key` identifies the license account; the PublicKey object changes on every read.
  }, [key]);

  return answer && answer.key === key ? answer.value : null;
}
