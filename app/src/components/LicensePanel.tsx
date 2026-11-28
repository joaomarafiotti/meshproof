// License state for one offer and one wallet, and the purchase flow for the
// signed-in wallet. Looking a wallet up never needs a sign-in.
import { PublicKey } from '@solana/web3.js';
import { useMemo, useState } from 'react';
import { connection } from '../chain/connection.ts';
import { explainError, UserFacingError } from '../chain/errors.ts';
import type { OfferAccount, OrderSnapshot } from '../chain/meshproof.ts';
import { continuePurchase, nextStep, recoverDeposit, type PurchaseProgress, type PurchaseStep } from '../chain/purchase.ts';
import { useOrderSnapshot } from '../chain/useOrderSnapshot.ts';
import { parseAddress, shortAddress, sol, usdc } from '../format.ts';
import { useSession } from '../wallet/session.tsx';
import { Address, Badge, Field, Notice, Spinner, TxLink, type Tone } from './ui.tsx';

/** Fees and rent for opening an order and settling it, with some margin. */
const MIN_LAMPORTS = 6_000_000n;

const STEPS: { id: PurchaseStep; title: string; detail: string }[] = [
  { id: 'open', title: 'Open order', detail: 'Your wallet signs an order for this offer.' },
  { id: 'pay', title: 'Pay through Pollar', detail: 'Pollar builds and submits the USDC payment; your wallet signs it.' },
  { id: 'settle', title: 'Activate', detail: 'The program pays the issuer and activates the license together.' },
];

export function licenseBadge(snapshot: OrderSnapshot): { tone: Tone; label: string } {
  if (snapshot.license?.status === 'active') return { tone: 'good', label: 'Active license' };
  if (snapshot.license?.status === 'pending') return { tone: 'warn', label: 'Payment pending' };
  return { tone: 'neutral', label: 'No license for this wallet' };
}

export function receiptHref(offer: PublicKey, wallet: PublicKey): string {
  return `#/license/${offer.toBase58()}/${wallet.toBase58()}`;
}

export function LicensePanel({ offer }: { offer: OfferAccount }) {
  const session = useSession();
  const [typed, setTyped] = useState('');
  const typedKey = useMemo(() => parseAddress(typed), [typed]);
  const sessionKey = useMemo(() => (session.address ? parseAddress(session.address) : null), [session.address]);

  // A typed address takes precedence, so any wallet can be checked while signed in.
  const wallet = typedKey ?? sessionKey;
  const isOwnWallet = wallet !== null && sessionKey !== null && wallet.equals(sessionKey);

  const { state, refresh } = useOrderSnapshot(offer.address, wallet);
  const [progress, setProgress] = useState<PurchaseProgress | null>(null);
  const [notice, setNotice] = useState<{ tone: Tone; text: string; signature?: string } | null>(null);

  const snapshot = state.status === 'ready' ? state.snapshot : null;
  const step = snapshot ? nextStep(snapshot, offer.price) : null;
  const deposit = snapshot?.deposit ?? 0n;
  const isIssuer = wallet !== null && (wallet.equals(offer.issuer) || wallet.equals(offer.beneficiary));

  const run = async (action: 'buy' | 'recover') => {
    if (!sessionKey) return;
    setNotice(null);
    try {
      const result =
        action === 'buy'
          ? await continuePurchase(connection, session, offer, sessionKey, setProgress)
          : await recoverDeposit(connection, session, offer, sessionKey, setProgress);
      if (action === 'buy' && result.license?.status === 'active') {
        setNotice({ tone: 'good', text: 'License active. The payment was settled to the issuer on Solana Devnet.' });
      } else if (action === 'recover') {
        setNotice({ tone: 'good', text: 'The deposit was returned to your wallet.' });
      }
    } catch (error) {
      setNotice({
        tone: 'bad',
        text: explainError(error),
        ...(error instanceof UserFacingError && error.signature ? { signature: error.signature } : {}),
      });
    } finally {
      setProgress(null);
      void refresh(true);
    }
  };

  const needsSol = snapshot !== null && step !== null && snapshot.holderLamports < MIN_LAMPORTS;
  const due = step === 'settle' || step === null ? 0n : offer.price - deposit;
  const needsUsdc = snapshot !== null && due > 0n && (snapshot.holderUsdc ?? 0n) < due;
  const busy = progress !== null;

  return (
    <div className="license">
      <label className="input-label" htmlFor="wallet-input">
        Wallet to check
      </label>
      <div className="input-row">
        <input
          id="wallet-input"
          type="text"
          inputMode="text"
          autoComplete="off"
          spellCheck={false}
          placeholder={sessionKey ? `Signed in: ${shortAddress(sessionKey.toBase58(), 6)}` : 'Paste a Solana wallet address'}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          aria-describedby="wallet-hint"
          aria-invalid={typed.trim().length > 0 && !typedKey}
        />
        {typed.length > 0 && (
          <button type="button" className="button button-quiet" onClick={() => setTyped('')}>
            Clear
          </button>
        )}
      </div>
      <p id="wallet-hint" className="hint">
        {typed.trim().length > 0 && !typedKey
          ? 'This is not a valid Solana address.'
          : 'A public address shows the state of that address only. It does not identify a person.'}
      </p>

      {!wallet && (
        <div className="license-empty">
          <Badge tone="neutral">No wallet selected</Badge>
          <p className="hint">Paste an address to check it, or sign in with your wallet to buy this license.</p>
          <SignInButton />
        </div>
      )}

      {wallet && state.status === 'loading' && <Spinner label="Reading the license from Solana Devnet…" />}

      {wallet && state.status === 'error' && (
        <div className="license-empty">
          <Badge tone="bad">Unable to verify</Badge>
          <Notice tone="bad">{state.message}</Notice>
          <button type="button" className="button" onClick={() => void refresh()}>
            Try again
          </button>
        </div>
      )}

      {wallet && snapshot && (
        <>
          <div className="status-line">
            <Badge tone={licenseBadge(snapshot).tone}>{licenseBadge(snapshot).label}</Badge>
            <button type="button" className="link-button" onClick={() => void refresh()}>
              Refresh
            </button>
          </div>

          <dl className="fields">
            <Field label="Wallet">
              <Address value={wallet.toBase58()} />
            </Field>
            {snapshot.license?.status === 'active' && (
              <>
                <Field label="Origin">
                  {snapshot.license.origin === 'paid'
                    ? `Paid ${usdc(snapshot.license.paidAmount)}, settled by the program`
                    : 'Manual grant signed by the issuer'}
                </Field>
                <Field label="License account">
                  <Address value={snapshot.license.address.toBase58()} />
                </Field>
              </>
            )}
            {snapshot.license?.status === 'pending' && (
              <Field label="Order deposit">
                {deposit === 0n
                  ? `Nothing deposited yet (price ${usdc(offer.price)})`
                  : deposit < offer.price
                    ? `Partial: ${usdc(deposit)} of ${usdc(offer.price)}`
                    : `${usdc(deposit)} deposited, ready to activate`}
              </Field>
            )}
          </dl>

          {snapshot.license && (
            <a className="button button-quiet" href={receiptHref(offer.address, wallet)}>
              Open public receipt
            </a>
          )}

          {!isOwnWallet && snapshot.license?.status !== 'active' && (
            <div className="license-empty">
              <p className="hint">
                {sessionKey
                  ? 'You are checking another address. Clear the field to continue with your own wallet.'
                  : 'To buy this license, sign in with the wallet that should hold it.'}
              </p>
              {!sessionKey && <SignInButton />}
            </div>
          )}

          {isOwnWallet && isIssuer && (
            <Notice tone="neutral">This wallet issued the offer. An issuer cannot buy its own license.</Notice>
          )}

          {isOwnWallet && !isIssuer && step !== null && (
            <section className="checkout" aria-label="Buy this license">
              <h4>Buy this license</h4>
              <dl className="fields">
                <Field label="Price">{usdc(offer.price)} (test USDC on Solana Devnet)</Field>
                <Field label="Paid to">
                  <Address value={offer.beneficiary.toBase58()} />
                </Field>
                <Field label="License holder">
                  <Address value={wallet.toBase58()} />
                </Field>
                <Field label="Your balance">
                  {snapshot.holderUsdc === null ? 'No USDC account' : usdc(snapshot.holderUsdc)} · {sol(snapshot.holderLamports)}
                </Field>
              </dl>

              <ol className="steps">
                {STEPS.map((item, index) => {
                  const position = STEPS.findIndex((s) => s.id === step);
                  const stateName = index < position ? 'done' : index === position ? 'current' : 'todo';
                  return (
                    <li key={item.id} className={`step step-${stateName}`}>
                      <span className="step-mark" aria-hidden="true">
                        {stateName === 'done' ? '✓' : index + 1}
                      </span>
                      <span>
                        <strong>{item.title}</strong>
                        <span className="sr-only"> ({stateName === 'done' ? 'done' : stateName === 'current' ? 'next' : 'later'})</span>
                        <br />
                        <span className="hint">{item.detail}</span>
                      </span>
                    </li>
                  );
                })}
              </ol>

              {needsSol && (
                <Notice tone="warn">
                  This wallet needs a little Devnet SOL for network fees. Get test SOL at{' '}
                  <a href="https://faucet.solana.com" target="_blank" rel="noreferrer">faucet.solana.com</a>.
                </Notice>
              )}
              {needsUsdc && (
                <Notice tone="warn">
                  This wallet needs {usdc(due)} of test USDC. Circle’s faucet gives Devnet USDC at{' '}
                  <a href="https://faucet.circle.com" target="_blank" rel="noreferrer">faucet.circle.com</a>.
                </Notice>
              )}

              <div className="actions">
                <button
                  type="button"
                  className="button button-primary"
                  disabled={busy || needsSol || needsUsdc}
                  onClick={() => void run('buy')}
                >
                  {step === 'open'
                    ? `Buy license · ${usdc(offer.price)}`
                    : step === 'pay'
                      ? `Continue: pay ${usdc(due)} through Pollar`
                      : 'Continue: activate license'}
                </button>
                {deposit > 0n && (
                  <button type="button" className="button button-quiet" disabled={busy} onClick={() => void run('recover')}>
                    Recover deposit ({usdc(deposit)})
                  </button>
                )}
              </div>
              <p className="hint">
                Payment and activation are two transactions. If you stop in between, the order stays open and you can
                continue or take the deposit back.
              </p>
            </section>
          )}

          {isOwnWallet && step === null && deposit > 0n && (
            <div className="actions">
              <button type="button" className="button button-quiet" disabled={busy} onClick={() => void run('recover')}>
                Recover extra deposit ({usdc(deposit)})
              </button>
            </div>
          )}

          {progress && <Spinner label={progress.message} />}
          {notice && (
            <Notice tone={notice.tone}>
              {notice.text}
              {notice.signature && (
                <>
                  {' '}
                  Transaction: <TxLink signature={notice.signature} />
                </>
              )}
            </Notice>
          )}
        </>
      )}
    </div>
  );
}

function SignInButton() {
  const session = useSession();
  if (!session.configured) {
    return <p className="hint">Wallet sign-in is not configured in this build. Checking licenses still works.</p>;
  }
  if (session.signedIn && !session.address) {
    return (
      <p className="hint">
        This session has no Solana wallet of your own. <button type="button" className="link-button" onClick={session.signOut}>Sign out</button> and
        choose “Solana Wallet” to continue.
      </p>
    );
  }
  return (
    <>
      <button type="button" className="button button-primary" disabled={session.status !== 'ready'} onClick={session.signIn}>
        {session.status === 'loading' ? 'Preparing sign-in…' : 'Sign in with your Solana wallet'}
      </button>
      {session.status === 'error' && <p className="hint">Sign-in is unavailable right now. Checking licenses still works.</p>}
      {session.status === 'ready' && session.walletsDetected === 0 && (
        <p className="hint">No Solana wallet extension was detected in this browser.</p>
      )}
    </>
  );
}
