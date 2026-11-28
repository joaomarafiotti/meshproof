// Small shared pieces: status badges (always text plus icon), address links
// and labelled values.
import { useState, type ReactNode } from 'react';
import { KNOWN_WALLETS } from '../catalog.ts';
import { explorerAddress, explorerTx } from '../config.ts';
import { shortAddress, shortHash } from '../format.ts';

export type Tone = 'good' | 'info' | 'warn' | 'bad' | 'neutral';

const ICONS: Record<Tone, ReactNode> = {
  good: <path d="M4 10.5l4 4 8-9" />,
  info: <path d="M3 8h14M3 12h14" />,
  warn: <path d="M10 4v7M10 14.5v.5" />,
  bad: <path d="M5 5l10 10M15 5L5 15" />,
  neutral: <path d="M5 10h10" />,
};

export function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={`badge badge-${tone}`}>
      <svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        {ICONS[tone]}
      </svg>
      {children}
    </span>
  );
}

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="link-button"
      aria-label={`Copy ${label}`}
      onClick={() => {
        void navigator.clipboard?.writeText(value).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        });
      }}
    >
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
}

/** Wallet or account address with an Explorer link (cluster always explicit). */
export function Address({ value, full = false }: { value: string; full?: boolean }) {
  const label = KNOWN_WALLETS[value];
  return (
    <span className="address">
      <a href={explorerAddress(value)} target="_blank" rel="noreferrer" title={`${value} (opens Solana Explorer, Devnet)`}>
        <code>{full ? value : shortAddress(value, 6)}</code>
      </a>
      {label && <span className="tag">{label}</span>}
    </span>
  );
}

export function TxLink({ signature }: { signature: string }) {
  return (
    <a href={explorerTx(signature)} target="_blank" rel="noreferrer" title={`${signature} (opens Solana Explorer, Devnet)`}>
      <code>{shortHash(signature, 8)}</code>
    </a>
  );
}

export function Hash({ value, label }: { value: string; label: string }) {
  return (
    <span className="hash">
      <code title={value}>{shortHash(value, 10)}</code> <CopyButton value={value} label={label} />
    </span>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="field">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function Notice({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <p className={`notice notice-${tone}`} role={tone === 'bad' ? 'alert' : 'status'}>
      {children}
    </p>
  );
}

export function Spinner({ label }: { label: string }) {
  return (
    <span className="spinner" role="status">
      <span className="spinner-dot" aria-hidden="true" />
      {label}
    </span>
  );
}
