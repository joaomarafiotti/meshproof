// The commercial license for one offer: what it allows, what it costs, who is
// paid, who holds it, and the purchase itself.
//
// `LicenseCardView` only draws the state it is given. `LicenseCard` connects
// it to the wallet session and to the on-chain purchase flow (path A: open
// order → USDC payment through Pollar → settlement by the program).
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { TERMS } from '../catalog.ts';
import { connection } from '../chain/connection.ts';
import { explainError, UserFacingError } from '../chain/errors.ts';
import type { OfferAccount, OrderSnapshot } from '../chain/meshproof.ts';
import { continuePurchase, nextStep, recoverDeposit, type PurchaseProgress, type PurchaseStep } from '../chain/purchase.ts';
import { useOrderSnapshot } from '../chain/useOrderSnapshot.ts';
import { usePollarPayment } from '../chain/usePollarPayment.ts';
import { parseAddress, shortAddress, sol, usdc, usdcAmount } from '../format.ts';
import { receiptHref } from '../routes.ts';
import { useSession } from '../wallet/session.tsx';
import { TermsLine, useTermsCheck, type TermsCheck } from './terms.tsx';
import { Address, Badge, Disclosure, Field, Icon, Kicker, Notice, Spinner, TxLink, type Tone } from './ui.tsx';

/** Fees and rent for opening an order and settling it, with some margin. */
const MIN_LAMPORTS = 6_000_000n;

export type LicenseStanding = 'unknown' | 'none' | 'pending' | 'active';

export interface SignInState {
  configured: boolean;
  status: 'loading' | 'ready' | 'error';
  walletsDetected: number;
  signedIn: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

export interface CardNotice {
  tone: Tone;
  text: string;
  signature?: string;
}

export interface LicenseCardViewProps {
  offer: OfferAccount;
  designName: string;
  termsCheck: TermsCheck;
  /** Wallet whose license is shown: the signed-in one or a looked-up address. */
  wallet: string | null;
  ownWallet: boolean;
  sessionAddress: string | null;
  read: { status: 'idle' | 'loading' | 'ready' | 'error'; message?: string };
  snapshot: OrderSnapshot | null;
  progress: PurchaseProgress | null;
  notice: CardNotice | null;
  /**
   * For an active, paid license: whether its USDC arrived through Pollar
   * (true), did not (false), or is still being read (null).
   */
  pollarPayment: boolean | null;
  /** The purchase completed a moment ago, in this session. */
  fresh: boolean;
  signIn: SignInState;
  lookup: { value: string; valid: boolean; onChange: (value: string) => void };
  onBuy: () => void;
  onRecover: () => void;
  onRefresh: () => void;
  rootRef?: RefObject<HTMLElement | null>;
}

/** One purchase, three on-chain steps, drawn as a single progress line. */
function PurchaseTrack({ next, working, price }: { next: PurchaseStep | null; working: boolean; price: bigint }) {
  const steps: { id: PurchaseStep; title: string; detail: ReactNode }[] = [
    { id: 'open', title: 'Open order', detail: 'signed by your wallet' },
    {
      id: 'pay',
      title: `Pay ${usdc(price)}`,
      detail: (
        <>
          through <b>Pollar</b>
        </>
      ),
    },
    {
      id: 'settle',
      title: 'Activate license',
      detail: (
        <>
          settled on <b>Solana</b>
        </>
      ),
    },
  ];
  const position = next === null ? steps.length : steps.findIndex((item) => item.id === next);
  return (
    <ol className="track" aria-label="Purchase progress">
      {steps.map((item, index) => {
        const state = index < position ? 'done' : index === position ? (working ? 'working' : 'next') : 'todo';
        return (
          <li key={item.id} className={`track-step track-${state}`} aria-current={state === 'working' || state === 'next' ? 'step' : undefined}>
            <span className="track-node" aria-hidden="true">
              {state === 'done' ? <Icon name="check" size={12} /> : index + 1}
            </span>
            <span className="track-text">
              <strong>{item.title}</strong>
              <span>{item.detail}</span>
            </span>
            <span className="sr-only">{state === 'done' ? ' (done)' : state === 'working' ? ' (in progress)' : state === 'next' ? ' (next)' : ''}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** The two pieces of infrastructure a purchase runs on, stated plainly. */
function PoweredBy() {
  return (
    <p className="powered">
      <span className="rail rail-pollar">
        <Icon name="bolt" size={13} />
        Payment powered by <strong>Pollar</strong>
      </span>
      <span className="rail">
        <Icon name="link" size={13} />
        Settled on <strong>Solana</strong> Devnet
      </span>
    </p>
  );
}

function SignInCta({ signIn, label, after }: { signIn: SignInState; label: string; after?: ReactNode }) {
  if (!signIn.configured) {
    return <p className="hint">Wallet sign-in is not configured in this build. Checking licenses still works.</p>;
  }
  if (signIn.signedIn) {
    return (
      <p className="hint">
        This session has no Solana wallet of your own.{' '}
        <button type="button" className="link-button" onClick={signIn.onSignOut}>
          Sign out
        </button>{' '}
        and choose “Solana Wallet” to continue.
      </p>
    );
  }
  return (
    <>
      <button type="button" className="button button-primary button-block" disabled={signIn.status !== 'ready'} onClick={signIn.onSignIn}>
        <Icon name="wallet" size={16} />
        {signIn.status === 'loading' ? 'Preparing sign-in…' : label}
      </button>
      {after}
      {signIn.status === 'error' && <p className="hint">Sign-in is unavailable right now. Checking licenses still works.</p>}
      {signIn.status === 'ready' && signIn.walletsDetected === 0 && (
        <p className="hint">No Solana wallet extension was detected in this browser.</p>
      )}
    </>
  );
}

function Lookup({ lookup, sessionAddress }: Pick<LicenseCardViewProps, 'lookup' | 'sessionAddress'>) {
  const invalid = lookup.value.trim().length > 0 && !lookup.valid;
  return (
    <Disclosure summary="Check another wallet" open={lookup.value.length > 0}>
      <label className="sr-only" htmlFor="wallet-input">
        Wallet address to check
      </label>
      <div className="input-row">
        <input
          id="wallet-input"
          type="text"
          autoComplete="off"
          spellCheck={false}
          placeholder={sessionAddress ? `Signed in: ${shortAddress(sessionAddress, 6)}` : 'Paste a Solana wallet address'}
          value={lookup.value}
          onChange={(event) => lookup.onChange(event.target.value)}
          aria-describedby="wallet-hint"
          aria-invalid={invalid}
        />
        {lookup.value.length > 0 && (
          <button type="button" className="button button-quiet" onClick={() => lookup.onChange('')}>
            Clear
          </button>
        )}
      </div>
      <p id="wallet-hint" className="hint">
        {invalid
          ? 'This is not a valid Solana address.'
          : 'A public address shows the state of that address only. It does not identify a person.'}
      </p>
    </Disclosure>
  );
}

export function LicenseCardView(p: LicenseCardViewProps) {
  const { offer, snapshot, wallet } = p;
  const terms = TERMS[offer.termsHash] ?? null;
  const license = snapshot?.license ?? null;
  const active = license?.status === 'active';
  const deposit = snapshot?.deposit ?? 0n;
  const step = snapshot ? nextStep(snapshot, offer.price) : null;
  const busy = p.progress !== null;
  const isIssuer = wallet !== null && (wallet === offer.issuer.toBase58() || wallet === offer.beneficiary.toBase58());
  const due = step === 'settle' || step === null ? 0n : offer.price - deposit;
  const canBuy = p.ownWallet && snapshot !== null && !isIssuer && step !== null;
  const needsSol = canBuy && snapshot.holderLamports < MIN_LAMPORTS;
  const needsUsdc = canBuy && due > 0n && (snapshot.holderUsdc ?? 0n) < due;
  const failed = wallet !== null && p.read.status === 'error';

  const notice = p.notice && (
    <Notice tone={p.notice.tone}>
      {p.notice.text}
      {p.notice.signature && (
        <>
          {' '}
          <TxLink signature={p.notice.signature} />
        </>
      )}
    </Notice>
  );

  const chip = !wallet ? (
    <Badge tone="neutral" icon="wallet">
      No wallet connected
    </Badge>
  ) : failed ? (
    <Badge tone="bad">Unable to verify</Badge>
  ) : !snapshot ? (
    <Spinner label="Checking…" />
  ) : active ? (
    <Badge tone="good">Active license</Badge>
  ) : license ? (
    <Badge tone="warn">Payment pending</Badge>
  ) : (
    <Badge tone="neutral">No license for this wallet</Badge>
  );

  return (
    <section
      ref={p.rootRef}
      className={`card license-card${active && !failed ? ' license-active' : ''}${active && !failed && p.fresh ? ' license-fresh' : ''}`}
      aria-label="License"
    >
      <header className="card-top">
        <Kicker>License</Kicker>
        <span className="card-top-right">
          {chip}
          {wallet && snapshot && (
            <button type="button" className="icon-button" onClick={p.onRefresh} aria-label="Read the license again" title="Read again from Solana Devnet">
              <Icon name="refresh" size={14} />
            </button>
          )}
        </span>
      </header>

      {failed ? (
        <div className="stack">
          <Notice tone="bad">{p.read.message ?? 'The license could not be read.'}</Notice>
          <p className="hint">Nothing is shown as confirmed until Solana Devnet answers.</p>
          <button type="button" className="button" onClick={p.onRefresh}>
            Try again
          </button>
        </div>
      ) : active && wallet && license ? (
        <div className="success">
          <div className="success-head">
            <span className="seal" aria-hidden="true">
              <svg viewBox="0 0 48 48" width="48" height="48" fill="none">
                <path className="seal-ring" d="M24 3.5l17.8 10.25v20.5L24 44.5 6.2 34.25v-20.5L24 3.5z" />
                <path className="seal-check" d="M15.5 24.5l6 6 11.5-13" />
              </svg>
            </span>
            <div>
              <h3>Active commercial license</h3>
              <p>
                <Address value={wallet} tag={false} /> may sell physical prints of <strong>{p.designName}</strong>.
              </p>
            </div>
          </div>
          <ul className="facts">
            {license.origin === 'paid' ? (
              <>
                <li>
                  <Icon name="check" size={14} />
                  Paid {usdc(license.paidAmount)}
                </li>
                {/* Stated only once the payment was seen to go through Pollar. */}
                {p.pollarPayment === true ? (
                  <li className="fact-pollar">
                    <Icon name="check" size={14} />
                    <span>
                      USDC payment via <strong>Pollar</strong>
                    </span>
                  </li>
                ) : p.pollarPayment === null ? (
                  <li className="fact-wait">
                    <Icon name="pending" size={14} />
                    Reading the payment…
                  </li>
                ) : (
                  <li>
                    <Icon name="check" size={14} />
                    Test USDC on Devnet
                  </li>
                )}
                <li>
                  <Icon name="check" size={14} />
                  Settled to designer
                </li>
              </>
            ) : (
              <>
                <li>
                  <Icon name="check" size={14} />
                  Granted by the designer
                </li>
                <li>
                  <Icon name="check" size={14} />
                  No payment
                </li>
              </>
            )}
            <li title="Read from the license account of the MeshProof program on Solana Devnet">
              <Icon name="check" size={14} />
              Verified on Solana
            </li>
          </ul>
          <a className="button button-primary button-block" href={receiptHref(offer.address, wallet)}>
            Open public receipt
            <Icon name="arrow" size={16} />
          </a>
          <p className="next-hint">A public page anyone can verify · no wallet needed</p>
          {notice}
          {p.ownWallet && deposit > 0n && (
            <button type="button" className="button button-quiet" disabled={busy} onClick={p.onRecover}>
              Recover extra deposit ({usdc(deposit)})
            </button>
          )}
          <Disclosure summary="License details">
            <dl className="fields">
              <Field label="Holder">
                <Address value={wallet} edge={8} copy />
              </Field>
              <Field label="License account">
                <Address value={license.address.toBase58()} edge={8} copy />
              </Field>
              <Field label="Activated">Slot {license.activatedSlot.toString()}</Field>
              <Field label="Terms">
                <TermsLine offer={offer} check={p.termsCheck} />
              </Field>
            </dl>
          </Disclosure>
        </div>
      ) : (
        <div className="offer">
          <div className="offer-head">
            <div>
              <h3>Commercial print license</h3>
              <p className="offer-for">
                for <strong>{p.designName}</strong>
              </p>
            </div>
            <p className="price" aria-label={`Price: ${usdc(offer.price)}, test USDC on Solana Devnet`}>
              <span className="price-value">{usdcAmount(offer.price)}</span>
              <span className="price-unit">USDC</span>
              <span className="price-note">test USDC · Devnet</span>
            </p>
          </div>

          {terms && (
            <ul className="allows">
              {terms.highlights.map((item) => (
                <li key={item.text} className={item.allowed ? 'allow-yes' : 'allow-no'}>
                  <Icon name={item.allowed ? 'check' : 'cross'} size={14} />
                  <span>
                    {!item.allowed && <span className="sr-only">Not included: </span>}
                    {item.text}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <TermsLine offer={offer} check={p.termsCheck} />

          <dl className="parties">
            <div>
              <dt>Paid to</dt>
              <dd>
                <Address value={offer.beneficiary.toBase58()} />
              </dd>
            </div>
            <div>
              <dt>Licensed to</dt>
              <dd>
                {wallet ? (
                  <>
                    <Address value={wallet} tag={false} />
                    <span className="tag">{p.ownWallet ? 'Your wallet' : 'Checked address'}</span>
                  </>
                ) : (
                  <span className="muted">the wallet you sign in with</span>
                )}
              </dd>
            </div>
          </dl>

          {(license || busy) && p.ownWallet && <PurchaseTrack next={step} working={busy} price={offer.price} />}

          {license && !busy && (
            <p className="deposit-line">
              <Icon name="pending" size={14} />
              {deposit === 0n
                ? `Order open. Nothing deposited yet (price ${usdc(offer.price)}).`
                : deposit < offer.price
                  ? `Partial deposit: ${usdc(deposit)} of ${usdc(offer.price)}.`
                  : `${usdc(deposit)} deposited. Ready to activate.`}
            </p>
          )}

          {wallet && !snapshot && <Spinner label="Reading the license from Solana Devnet…" />}

          {wallet && snapshot && !p.ownWallet && p.sessionAddress && (
            <p className="hint">
              This is a checked address, not your wallet.{' '}
              <button type="button" className="link-button" onClick={() => p.lookup.onChange('')}>
                Use my wallet
              </button>
            </p>
          )}

          {p.ownWallet && isIssuer && <Notice tone="neutral">This wallet issued the offer. An issuer cannot buy its own license.</Notice>}

          {needsSol && (
            <Notice tone="warn">
              This wallet needs a little Devnet SOL for network fees ({sol(snapshot.holderLamports)} now). Get test SOL at{' '}
              <a href="https://faucet.solana.com" target="_blank" rel="noreferrer">
                faucet.solana.com
              </a>
              .
            </Notice>
          )}
          {needsUsdc && (
            <Notice tone="warn">
              This wallet needs {usdc(due)} of test USDC ({snapshot.holderUsdc === null ? 'no USDC account' : usdc(snapshot.holderUsdc)} now).
              Circle’s faucet gives Devnet USDC at{' '}
              <a href="https://faucet.circle.com" target="_blank" rel="noreferrer">
                faucet.circle.com
              </a>
              .
            </Notice>
          )}

          {canBuy && (
            <div className="cta">
              <button
                type="button"
                className={`button button-primary button-block${busy ? ' button-busy' : ''}`}
                disabled={busy || needsSol || needsUsdc}
                aria-busy={busy}
                onClick={p.onBuy}
              >
                {busy ? (
                  <>
                    <span className="spinner-dot" aria-hidden="true" />
                    Purchase in progress…
                  </>
                ) : step === 'open' ? (
                  `Buy commercial license · ${usdc(offer.price)}`
                ) : step === 'pay' ? (
                  `Continue purchase · pay ${usdc(due)} via Pollar`
                ) : (
                  'Continue purchase · activate license'
                )}
              </button>
              {p.progress && (
                <p className="progress-line" role="status">
                  {p.progress.message}
                </p>
              )}
              {deposit > 0n && !busy && (
                <button type="button" className="button button-quiet button-block" onClick={p.onRecover}>
                  Take the deposit back ({usdc(deposit)})
                </button>
              )}
              <PoweredBy />
            </div>
          )}

          {!p.sessionAddress && <SignInCta signIn={p.signIn} label={`Sign in to buy · ${usdc(offer.price)}`} after={<PoweredBy />} />}

          {!canBuy && p.progress && (
            <p className="progress-line" role="status">
              {p.progress.message}
            </p>
          )}
          {notice}

          {!canBuy && p.sessionAddress && <PoweredBy />}
        </div>
      )}

      {!failed && <Lookup lookup={p.lookup} sessionAddress={p.sessionAddress} />}
    </section>
  );
}

export function LicenseCard({
  offer,
  designName,
  initialLookup = '',
  onStanding,
}: {
  offer: OfferAccount;
  designName: string;
  initialLookup?: string;
  onStanding?: (standing: LicenseStanding, receipt: string | null) => void;
}) {
  const session = useSession();
  const [typed, setTyped] = useState(initialLookup);
  const typedKey = useMemo(() => parseAddress(typed), [typed]);
  const sessionKey = useMemo(() => (session.address ? parseAddress(session.address) : null), [session.address]);

  // A typed address takes precedence, so any wallet can be checked while signed in.
  const wallet = typedKey ?? sessionKey;
  const ownWallet = wallet !== null && sessionKey !== null && wallet.equals(sessionKey);

  const { state, refresh } = useOrderSnapshot(offer.address, wallet);
  const [progress, setProgress] = useState<PurchaseProgress | null>(null);
  const [notice, setNotice] = useState<CardNotice | null>(null);
  const [fresh, setFresh] = useState(false);
  // True once this session sent the payment through the Pollar SDK and the
  // same run ended with an active license.
  const [paidHere, setPaidHere] = useState(false);
  const termsCheck = useTermsCheck(offer.termsHash);
  const root = useRef<HTMLElement | null>(null);

  const walletText = wallet?.toBase58() ?? null;
  const snapshot = state.status === 'ready' ? state.snapshot : null;
  // Same evidence as the receipt: the fee payer of the deposit transaction.
  const verifiedPollar = usePollarPayment(snapshot?.license ?? null);

  const standing: LicenseStanding =
    !wallet || !snapshot ? 'unknown' : snapshot.license?.status === 'active' ? 'active' : snapshot.license ? 'pending' : 'none';
  const receipt = wallet && snapshot?.license ? receiptHref(offer.address, wallet) : null;
  useEffect(() => {
    onStanding?.(standing, receipt);
  }, [onStanding, standing, receipt]);

  // Keep the card in view while a purchase runs and when it completes.
  const working = progress !== null;
  const reveal = () => root.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  useEffect(() => {
    if (working) reveal();
  }, [working]);

  const run = async (action: 'buy' | 'recover') => {
    if (!sessionKey) return;
    setNotice(null);
    let payStep = false;
    const report = (next: PurchaseProgress) => {
      if (next.step === 'pay') payStep = true;
      setProgress(next);
    };
    try {
      const result =
        action === 'buy'
          ? await continuePurchase(connection, session, offer, sessionKey, report)
          : await recoverDeposit(connection, session, offer, sessionKey, report);
      if (action === 'recover') {
        setNotice({ tone: 'good', text: 'The deposit was returned to your wallet.' });
      } else if (result.license?.status !== 'active') {
        setNotice({ tone: 'warn', text: 'The purchase is not complete yet. Continue when you are ready.' });
      } else {
        setFresh(true);
        if (payStep) setPaidHere(true);
        window.setTimeout(reveal, 350);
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

  return (
    <LicenseCardView
      rootRef={root}
      offer={offer}
      designName={designName}
      termsCheck={termsCheck}
      wallet={walletText}
      ownWallet={ownWallet}
      sessionAddress={session.address}
      read={state.status === 'error' ? { status: 'error', message: state.message } : { status: state.status }}
      snapshot={snapshot}
      progress={progress}
      notice={notice}
      pollarPayment={paidHere && ownWallet ? true : verifiedPollar}
      fresh={fresh && ownWallet}
      signIn={{
        configured: session.configured,
        status: session.status,
        walletsDetected: session.walletsDetected,
        signedIn: session.signedIn,
        onSignIn: session.signIn,
        onSignOut: session.signOut,
      }}
      lookup={{ value: typed, valid: typedKey !== null, onChange: setTyped }}
      onBuy={() => void run('buy')}
      onRecover={() => void run('recover')}
      onRefresh={() => void refresh(true)}
    />
  );
}
