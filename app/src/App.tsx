import { lazy, Suspense, useEffect, useState } from 'react';
import { Address } from './components/ui.tsx';
import { REPOSITORY_URL } from './catalog.ts';
import { PROGRAM_ID } from './config.ts';
import { shortAddress } from './format.ts';
import { ReceiptPage } from './pages/ReceiptPage.tsx';
import { VerifyPage } from './pages/VerifyPage.tsx';
import { SessionProvider, useSession } from './wallet/session.tsx';

// Internal page kept from the Pollar transport proof. Not part of the product UI.
const PollarCheck = lazy(() => import('./pollar-check/PollarCheck.tsx').then((m) => ({ default: m.PollarCheck })));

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
        {session.address ? shortAddress(session.address, 4) : 'Signed in'}
        <button type="button" className="link-button" onClick={session.signOut}>
          Sign out
        </button>
      </span>
    );
  }
  return (
    <button type="button" className="button button-quiet" disabled={session.status !== 'ready'} onClick={session.signIn}>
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
          <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
            <path d="M16 3l11 6.5v13L16 29 5 22.5v-13L16 3z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
            <path d="M5 9.5l11 6.5 11-6.5M16 16v13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
            <path d="M11 17.8l3.4 3.4 6.6-7.4" fill="none" stroke="var(--accent)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>MeshProof</span>
        </a>
        <p className="tagline">
          Drop a 3D print file. Match it to a registered design and verify who can sell physical prints.
        </p>
        <div className="topbar-right">
          <span className="network" title="All data and payments use Solana Devnet and test assets.">
            Solana Devnet · test assets
          </span>
          <WalletChip />
        </div>
      </header>

      <main id="main">
        {receipt ? <ReceiptPage key={`${receipt.offer}/${receipt.wallet}`} offer={receipt.offer} wallet={receipt.wallet} /> : <VerifyPage />}
      </main>

      <footer className="footer">
        <span>
          Hackathon demonstration on Solana Devnet. Not legal advice. A registration is a declaration by a wallet, not
          proof of authorship.
        </span>
        <span>
          Program <Address value={PROGRAM_ID.toBase58()} /> ·{' '}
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
  return (
    <SessionProvider>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Shell parts={parts} />
    </SessionProvider>
  );
}
