import { lazy, Suspense, useEffect, useState } from 'react';
import { REPOSITORY_URL } from './catalog.ts';
import { Address, Icon } from './components/ui.tsx';
import { PROGRAM_ID } from './config.ts';
import { FlowBar, FlowProvider } from './flow.tsx';
import { shortAddress } from './format.ts';
import { ReceiptPage } from './pages/ReceiptPage.tsx';
import { VerifyPage } from './pages/VerifyPage.tsx';
import { SessionProvider, useSession } from './wallet/session.tsx';

// Internal page kept from the Pollar transport proof. Not part of the product UI.
const PollarCheck = lazy(() => import('./pollar-check/PollarCheck.tsx').then((m) => ({ default: m.PollarCheck })));

// Development only: visual states of the license card with sample data.
const UiPreview = import.meta.env.DEV
  ? lazy(() => import('./pages/UiPreview.tsx').then((m) => ({ default: m.UiPreview })))
  : null;

function useRoute(): string[] {
  const read = () => window.location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const [parts, setParts] = useState(read);
  useEffect(() => {
    const onChange = () => {
      setParts(read());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return parts;
}

function WalletChip() {
  const session = useSession();
  if (!session.configured) return null;
  if (session.signedIn) {
    return (
      <span className="wallet-chip">
        <span className="wallet-dot" aria-hidden="true" />
        <span title={session.address ?? undefined}>{session.address ? shortAddress(session.address, 4) : 'Signed in'}</span>
        <button type="button" className="link-button" onClick={session.signOut}>
          Sign out
        </button>
      </span>
    );
  }
  return (
    <button type="button" className="button button-quiet button-small" disabled={session.status !== 'ready'} onClick={session.signIn}>
      <Icon name="wallet" size={15} />
      Sign in
    </button>
  );
}

function Shell({ parts }: { parts: string[] }) {
  const receipt = parts[0] === 'license' && parts[1] && parts[2] ? { offer: parts[1], wallet: parts[2] } : null;
  return (
    <>
      <header className="topbar">
        <a className="brand" href="#/" aria-label="MeshProof, go to the verifier">
          <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">
            <path d="M16 3l11 6.5v13L16 29 5 22.5v-13L16 3z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
            <path d="M5 9.5l11 6.5 11-6.5M16 16v13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" opacity="0.45" />
            <path d="M11 17.8l3.4 3.4 6.6-7.4" fill="none" stroke="var(--accent)" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>MeshProof</span>
        </a>
        <nav className="topbar-flow" aria-label="Progress">
          <FlowBar />
        </nav>
        <div className="topbar-right">
          <span className="network" title="All data and payments use Solana Devnet and test assets.">
            <span className="network-dot" aria-hidden="true" />
            Solana Devnet · test assets
          </span>
          <WalletChip />
        </div>
      </header>

      <main id="main">
        {receipt ? <ReceiptPage key={`${receipt.offer}/${receipt.wallet}`} offer={receipt.offer} wallet={receipt.wallet} /> : <VerifyPage />}
      </main>

      <footer className="statusbar">
        <span className="statusbar-side">Hackathon demo · Solana Devnet · test assets with no monetary value</span>
        <span className="statusbar-mid">A registration is a declaration by a wallet, not proof of authorship</span>
        <span>
          Program <Address value={PROGRAM_ID.toBase58()} edge={4} tag={false} /> ·{' '}
          <a href={REPOSITORY_URL} target="_blank" rel="noreferrer">
            Source
          </a>
        </span>
      </footer>
    </>
  );
}

export function App() {
  const parts = useRoute();

  if (parts[0] === 'pollar-check') {
    return (
      <Suspense fallback={<p style={{ padding: '2rem' }}>Loading…</p>}>
        <PollarCheck />
      </Suspense>
    );
  }
  if (parts[0] === 'ui-preview' && UiPreview) {
    return (
      <Suspense fallback={<p style={{ padding: '2rem' }}>Loading…</p>}>
        <UiPreview />
      </Suspense>
    );
  }
  return (
    <SessionProvider>
      <FlowProvider>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <Shell parts={parts} />
      </FlowProvider>
    </SessionProvider>
  );
}
