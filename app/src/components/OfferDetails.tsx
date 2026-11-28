// What an offer says, read from its on-chain account, plus the license text
// shipped with the app when its SHA-256 equals the hash fixed in the offer.
import { useEffect, useState } from 'react';
import type { OfferAccount } from '../chain/meshproof.ts';
import { KNOWN_MODELS, TERMS } from '../catalog.ts';
import { dateTime, sha256Hex, usdc } from '../format.ts';
import { Address, Field, Hash } from './ui.tsx';

type TermsCheck = 'checking' | 'match' | 'mismatch' | 'unreachable';

/** Fetches the bundled text and compares its hash with the on-chain value. */
export function useTermsCheck(termsHash: string): TermsCheck | 'unknown' {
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

export function TermsSummary({ offer }: { offer: OfferAccount }) {
  const document = TERMS[offer.termsHash];
  const check = useTermsCheck(offer.termsHash);

  if (!document) {
    return (
      <>
        Version {offer.termsVersion}. The text for this hash is not shipped with this app.
        <br />
        <Hash value={offer.termsHash} label="terms hash" />
      </>
    );
  }
  return (
    <>
      <a href={document.url} target="_blank" rel="noreferrer">
        {document.title}, version {offer.termsVersion}
      </a>
      <br />
      <span className="hint">{document.summary}</span>
      <br />
      <span className="hint">
        {check === 'match' && '✓ The full text matches the hash fixed in the offer.'}
        {check === 'checking' && 'Checking the text against the on-chain hash…'}
        {check === 'mismatch' && '✕ The text served here does NOT match the hash fixed in the offer.'}
        {check === 'unreachable' && 'The text could not be loaded to check its hash.'}
      </span>
    </>
  );
}

export function modelName(geometryDigest: string): string {
  return KNOWN_MODELS[geometryDigest]?.name ?? 'Unnamed design';
}

export function OfferDetails({ offer }: { offer: OfferAccount }) {
  const model = KNOWN_MODELS[offer.geometryDigest];
  return (
    <dl className="fields">
      <Field label="Design">
        {modelName(offer.geometryDigest)}
        {model && (
          <>
            <br />
            <span className="hint">{model.note}</span>
          </>
        )}
      </Field>
      <Field label="Declared by">
        <Address value={offer.issuer.toBase58()} />
      </Field>
      <Field label="Price">{usdc(offer.price)} (test USDC, Devnet)</Field>
      <Field label="License terms">
        <TermsSummary offer={offer} />
      </Field>
      <Field label="Offer">
        <code>{offer.offerId}</code> · <Address value={offer.address.toBase58()} />
      </Field>
      <Field label="Registered">{dateTime(offer.createdAt)}</Field>
    </dl>
  );
}
