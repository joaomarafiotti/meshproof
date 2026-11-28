// License text shipped with the app. It is shown as "matching" only after its
// SHA-256 was recomputed here and equals the hash fixed in the on-chain offer.
import { useEffect, useState } from 'react';
import { TERMS, KNOWN_MODELS } from '../catalog.ts';
import type { OfferAccount } from '../chain/meshproof.ts';
import { sha256Hex } from '../format.ts';
import { Icon } from './ui.tsx';

export type TermsCheck = 'checking' | 'match' | 'mismatch' | 'unreachable' | 'unknown';

/** Fetches the bundled text and compares its hash with the on-chain value. */
export function useTermsCheck(termsHash: string): TermsCheck {
  const document = TERMS[termsHash];
  const [state, setState] = useState<TermsCheck>('checking');

  useEffect(() => {
    if (!document) return;
    let cancelled = false;
    setState('checking');
    fetch(document.url)
      .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error('not found'))))
      .then(sha256Hex)
      .then((actual) => {
        if (!cancelled) setState(actual === termsHash ? 'match' : 'mismatch');
      })
      .catch(() => {
        if (!cancelled) setState('unreachable');
      });
    return () => {
      cancelled = true;
    };
  }, [document, termsHash]);

  return document ? state : 'unknown';
}

const CHECK_TEXT: Record<TermsCheck, string> = {
  match: 'text matches the on-chain hash',
  checking: 'checking the text against the on-chain hash…',
  mismatch: 'the text served here does NOT match the on-chain hash',
  unreachable: 'the text could not be loaded to check its hash',
  unknown: 'the text for this hash is not shipped with this app',
};

/** Link to the full terms plus the result of the hash check, on one line. */
export function TermsLine({ offer, check, label }: { offer: OfferAccount; check: TermsCheck; label?: string }) {
  const document = TERMS[offer.termsHash];
  return (
    <p className={`terms-line terms-${check}`}>
      {document ? (
        <a href={document.url} target="_blank" rel="noreferrer">
          {label ?? `${document.title} v${offer.termsVersion}`}
          <Icon name="external" size={12} />
        </a>
      ) : (
        <span>License terms v{offer.termsVersion}</span>
      )}
      <span className="terms-check">
        <Icon name={check === 'match' ? 'check' : check === 'checking' ? 'pending' : 'alert'} size={13} />
        {CHECK_TEXT[check]}
      </span>
    </p>
  );
}

export function modelName(geometryDigest: string): string {
  return KNOWN_MODELS[geometryDigest]?.name ?? 'Unnamed design';
}
