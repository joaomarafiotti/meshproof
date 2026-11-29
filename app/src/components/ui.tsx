// Shared visual pieces. Every state is carried by text and an icon, never by
// colour alone.
import { useId, useState, type ReactNode } from 'react';
import { KNOWN_WALLETS } from '../catalog.ts';
import { explorerAddress, explorerTx } from '../config.ts';
import { shortAddress, shortHash } from '../format.ts';

export type Tone = 'good' | 'info' | 'warn' | 'bad' | 'neutral';

const ICONS = {
  check: <path d="M4 10.5l4 4 8-9" />,
  cross: <path d="M5 5l10 10M15 5L5 15" />,
  equal: <path d="M4 7.5h12M4 12.5h12" />,
  notEqual: (
    <>
      <path d="M4 7.5h12M4 12.5h12" />
      <path d="M13.5 3.5l-7 13" />
    </>
  ),
  approx: <path d="M3.5 8c2.2-2.2 4.3-2.2 6.5 0s4.3 2.2 6.5 0M3.5 13c2.2-2.2 4.3-2.2 6.5 0s4.3 2.2 6.5 0" />,
  minus: <path d="M5 10h10" />,
  plus: <path d="M10 4.5v11M4.5 10h11" />,
  arrow: <path d="M4 10h12M11 5l5 5-5 5" />,
  external: <path d="M8.5 4.5H5v10.5h10.5V11.5M11.5 4.5h4v4M15.5 4.5l-6.5 6.5" />,
  copy: (
    <>
      <rect x="7.5" y="7.5" width="8.5" height="8.5" rx="1.5" />
      <path d="M12.5 7.5v-2A1.5 1.5 0 0011 4H5.5A1.5 1.5 0 004 5.5V11a1.5 1.5 0 001.5 1.5h2" />
    </>
  ),
  lock: (
    <>
      <rect x="4.5" y="9" width="11" height="7.5" rx="1.5" />
      <path d="M7 9V6.5a3 3 0 016 0V9" />
    </>
  ),
  upload: <path d="M10 13V4M6.2 7.6L10 3.8l3.8 3.8M4 13v2.5A1.5 1.5 0 005.5 17h9a1.5 1.5 0 001.5-1.5V13" />,
  chevron: <path d="M6 8l4 4 4-4" />,
  wallet: (
    <>
      <rect x="3" y="5.5" width="14" height="10" rx="2" />
      <path d="M13 10.5h1.5" />
    </>
  ),
  cube: <path d="M10 2.8l6.2 3.6v7.2L10 17.2l-6.2-3.6V6.4L10 2.8zM3.8 6.4L10 10l6.2-3.6M10 10v7.2" />,
  refresh: <path d="M16 10a6 6 0 11-1.8-4.3M16.2 3.8v3.6h-3.6" />,
  info: (
    <>
      <circle cx="10" cy="10" r="7" />
      <path d="M10 9.2v4.3M10 6.4v.2" />
    </>
  ),
  alert: <path d="M10 3.6l7 12.2H3l7-12.2zM10 8.6v3.4M10 14.1v.2" />,
  pending: (
    <>
      <circle cx="10" cy="10" r="7" />
      <path d="M10 6.2V10l2.6 1.8" />
    </>
  ),
  file: <path d="M6 3.5h5.5L15 7v9.5H6V3.5zM11.5 3.5V7H15" />,
  bolt: <path d="M11.2 2.8L4.8 11.4h4.6l-.9 5.8 6.7-8.9h-4.8l.8-5.5z" />,
  link: <path d="M8.5 11.5a3 3 0 004.2 0l2.3-2.3a3 3 0 00-4.2-4.2l-.8.8M11.5 8.5a3 3 0 00-4.2 0L5 10.8A3 3 0 009.2 15l.8-.8" />,
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 16, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      width={size}
      height={size}
      className={className ? `icon ${className}` : 'icon'}
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {ICONS[name]}
    </svg>
  );
}

const TONE_ICON: Record<Tone, IconName> = {
  good: 'check',
  info: 'approx',
  warn: 'pending',
  bad: 'cross',
  neutral: 'minus',
};

export function Badge({ tone, icon, children, size = 'md' }: { tone: Tone; icon?: IconName; children: ReactNode; size?: 'md' | 'lg' }) {
  return (
    <span className={`badge badge-${size} tone-${tone}`}>
      <Icon name={icon ?? TONE_ICON[tone]} size={size === 'lg' ? 16 : 14} />
      {children}
    </span>
  );
}

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={`icon-button${copied ? ' icon-button-done' : ''}`}
      aria-label={copied ? `${label} copied` : `Copy ${label}`}
      title={copied ? 'Copied' : `Copy ${label}`}
      onClick={() => {
        void navigator.clipboard?.writeText(value).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1400);
        });
      }}
    >
      <Icon name={copied ? 'check' : 'copy'} size={14} />
    </button>
  );
}

/**
 * Wallet or account address: truncated in the middle, full value on hover,
 * copy control, and a Solana Explorer link with the cluster always explicit.
 */
export function Address({ value, edge = 6, copy = false, tag = true }: { value: string; edge?: number; copy?: boolean; tag?: boolean }) {
  const label = KNOWN_WALLETS[value];
  return (
    <span className="address">
      <a href={explorerAddress(value)} target="_blank" rel="noreferrer" title={`${value}: open in Solana Explorer (Devnet)`}>
        <code>{edge === 0 ? value : shortAddress(value, edge)}</code>
        <Icon name="external" size={12} />
      </a>
      {copy && <CopyButton value={value} label="address" />}
      {tag && label && <span className="tag">{label}</span>}
    </span>
  );
}

export function TxLink({ signature, children }: { signature: string; children?: ReactNode }) {
  return (
    <a className="tx-link" href={explorerTx(signature)} target="_blank" rel="noreferrer" title={`${signature}: open in Solana Explorer (Devnet)`}>
      {children ?? <code>{shortHash(signature, 6)}</code>}
      <Icon name="external" size={12} />
    </a>
  );
}

export function Hash({ value, label, edge = 10 }: { value: string; label: string; edge?: number }) {
  return (
    <span className="hash">
      <code title={value}>{edge === 0 ? value : shortHash(value, edge)}</code>
      <CopyButton value={value} label={label} />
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
    <p className={`notice tone-${tone}`} role={tone === 'bad' ? 'alert' : 'status'}>
      <Icon name={tone === 'good' ? 'check' : tone === 'bad' || tone === 'warn' ? 'alert' : 'info'} size={15} />
      <span>{children}</span>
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

/** Subordinate details that stay available: native, keyboard-accessible. */
export function Disclosure({ summary, children, open = false }: { summary: ReactNode; children: ReactNode; open?: boolean }) {
  return (
    <details className="disclosure" open={open || undefined}>
      <summary>
        <Icon name="chevron" size={14} />
        <span>{summary}</span>
      </summary>
      <div className="disclosure-body">{children}</div>
    </details>
  );
}

/**
 * A disclosure whose button and panel sit in different places of a card
 * (a native `details` keeps them together).
 */
export interface DisclosureState {
  open: boolean;
  id: string;
  toggle: () => void;
}

export function useDisclosure(initial = false): DisclosureState {
  const [open, setOpen] = useState(initial);
  const id = useId();
  return { open, id, toggle: () => setOpen((value) => !value) };
}

export function DisclosureButton({ state, children }: { state: DisclosureState; children: ReactNode }) {
  return (
    <button type="button" className="toggle" aria-expanded={state.open} aria-controls={state.id} onClick={state.toggle}>
      <span>{children}</span>
      <Icon name="chevron" size={13} />
    </button>
  );
}

export function DisclosurePanel({ state, children }: { state: DisclosureState; children: ReactNode }) {
  return state.open ? (
    <div id={state.id} className="toggle-panel">
      {children}
    </div>
  ) : null;
}

export function Kicker({ children }: { children: ReactNode }) {
  return <span className="kicker">{children}</span>;
}
