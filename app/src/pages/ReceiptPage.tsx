// Public receipt for one offer and one wallet, laid out as a certificate that
// can be sent to a client or a marketplace. It needs no wallet and no sign-in:
// everything shown is read from Solana Devnet when the page opens.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { TERMS, isPollarFeePayer } from '../catalog.ts';
import { connection } from '../chain/connection.ts';
import { explainError } from '../chain/errors.ts';
import {
  fetchLicenseEvents,
  fetchOffer,
  fetchOrderSnapshot,
  type LicenseEvent,
  type OfferAccount,
  type OrderSnapshot,
} from '../chain/meshproof.ts';
import { depositedThroughPollar } from '../chain/usePollarPayment.ts';
import { TermsLine, modelName, useTermsCheck } from '../components/terms.tsx';
import { Address, CopyButton, Disclosure, Field, Hash, Icon, Kicker, Notice, Spinner, TxLink, type IconName, type Tone } from '../components/ui.tsx';
import { PROGRAM_ID, licenseAddress } from '../config.ts';
import { useReportFlow } from '../flow.tsx';
import { dateTime, parseAddress, usdc } from '../format.ts';

type ReceiptState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'no-offer' }
  | { status: 'ready'; offer: OfferAccount; snapshot: OrderSnapshot; readAt: number };

type EventsState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; events: LicenseEvent[] };

interface Standing {
  tone: Tone;
  icon: IconName;
  label: string;
  headline: string;
}

function standingOf(snapshot: OrderSnapshot): Standing {
  if (snapshot.license?.status === 'active') {
    return {
      tone: 'good',
      icon: 'check',
      label: 'Active commercial license',
      headline: 'This wallet is authorized to sell physical prints of this design.',
    };
  }
  if (snapshot.license?.status === 'pending') {
    return {
      tone: 'warn',
      icon: 'pending',
      label: 'Payment pending',
      headline: 'This wallet opened an order that is not settled yet.',
    };
  }
  return {
    tone: 'neutral',
    icon: 'minus',
    label: 'No license for this wallet',
    headline: 'This wallet holds no license for this design.',
  };
}

function describeEvent(event: LicenseEvent, snapshot: OrderSnapshot): { title: string; text: string } {
  switch (event.kind) {
    case 'order-opened':
      return { title: 'Order opened', text: 'The holder’s wallet opened an order for this offer.' };
    case 'deposit': {
      const amount = event.amount !== null ? usdc(event.amount) : 'USDC';
      // "Through Pollar" is stated only when the fee was paid by a Pollar wallet.
      return isPollarFeePayer(event.feePayer)
        ? {
            title: 'USDC paid through Pollar',
            text: `${amount} reached the order’s deposit account. Pollar built and submitted the payment and paid its network fee.`,
          }
        : { title: 'USDC deposited into the order', text: `${amount} reached the order’s deposit account.` };
    }
    case 'settled':
      return {
        title: 'Designer paid + license activated',
        text:
          snapshot.license?.status === 'active'
            ? `The program moved ${usdc(snapshot.license.paidAmount)} to the designer and activated the license in one transaction.`
            : 'The program paid the designer and activated the license in one transaction.',
      };
    case 'purchased':
      return {
        title: 'Designer paid + license activated',
        text: 'Paid from the holder’s own USDC and activated in one transaction.',
      };
    case 'recovered':
      return { title: 'Deposit returned to the holder', text: 'The holder took the order’s deposit back.' };
    case 'manual-grant':
      return { title: 'License granted by the designer', text: 'Signed by the issuer, without payment.' };
    default:
      return { title: 'Other transaction on this account', text: 'A transaction that touched the license account.' };
  }
}

function Certificate({
  offer,
  snapshot,
  wallet,
  readAt,
  throughPollar,
  onReload,
}: {
  offer: OfferAccount;
  snapshot: OrderSnapshot;
  wallet: string;
  readAt: number;
  /** Set once the timeline was read and shows a deposit sent through Pollar. */
  throughPollar: boolean;
  onReload: () => void;
}) {
  const standing = standingOf(snapshot);
  const termsCheck = useTermsCheck(offer.termsHash);
  const terms = TERMS[offer.termsHash];
  const license = snapshot.license;

  return (
    <article className={`certificate tone-${standing.tone}`}>
      <header className="cert-top">
        <span>MeshProof · License receipt</span>
        <span>Solana Devnet · test assets</span>
      </header>

      <div className="cert-main">
        <span className="cert-seal" aria-hidden="true">
          <svg viewBox="0 0 48 48" width="60" height="60" fill="none">
            <path className="seal-ring" d="M24 3.5l17.8 10.25v20.5L24 44.5 6.2 34.25v-20.5L24 3.5z" />
            {standing.tone === 'good' ? (
              <path className="seal-check" d="M15.5 24.5l6 6 11.5-13" />
            ) : standing.tone === 'warn' ? (
              <path className="seal-mark" d="M24 15v10l6 4" />
            ) : (
              <path className="seal-mark" d="M17 24h14" />
            )}
          </svg>
        </span>
        <div>
          <p className="cert-status">
            <Icon name={standing.icon} size={15} />
            {standing.label}
          </p>
          <h1>{standing.headline}</h1>
        </div>
      </div>

      <dl className="cert-grid">
        <div className="cert-cell">
          <dt>{license ? 'Holder' : 'Wallet checked'}</dt>
          <dd>
            <Address value={wallet} edge={8} copy tag={false} />
            <span className="cert-sub">
              {license?.status === 'active'
                ? 'Wallet that holds the license'
                : license
                  ? 'Wallet that opened the order'
                  : 'No license account exists for this wallet'}
            </span>
          </dd>
        </div>
        <div className="cert-cell">
          <dt>Designer / issuer</dt>
          <dd>
            <Address value={offer.issuer.toBase58()} edge={8} copy tag={false} />
            <span className="cert-sub">Wallet that declared the design and issues the license</span>
          </dd>
        </div>
        <div className="cert-cell">
          <dt>Design</dt>
          <dd>
            {modelName(offer.geometryDigest)}
            <span className="cert-sub">
              Offer <code>{offer.offerId}</code> · geometry fingerprint v{offer.geometryVersion}
            </span>
          </dd>
        </div>
        <div className="cert-cell">
          <dt>License terms</dt>
          <dd>
            {terms ? `${terms.title} v${offer.termsVersion}` : `Terms v${offer.termsVersion}`}
            <span className="cert-sub">
              <TermsLine offer={offer} check={termsCheck} label="Read the full text" />
            </span>
          </dd>
        </div>
        <div className="cert-cell">
          <dt>Payment</dt>
          <dd>
            {license?.status === 'active'
              ? license.origin === 'paid'
                ? `${usdc(license.paidAmount)} paid`
                : 'No payment'
              : license
                ? `${usdc(snapshot.deposit ?? 0n)} of ${usdc(offer.price)} deposited`
                : `Price ${usdc(offer.price)}`}
            <span className="cert-sub">
              {license?.status === 'active' ? (
                license.origin === 'paid' ? (
                  throughPollar ? (
                    <>
                      Paid through <strong>Pollar</strong> · settled to the designer by the program
                    </>
                  ) : (
                    'Settled to the designer by the program'
                  )
                ) : (
                  'Granted by the designer'
                )
              ) : license ? (
                'Not settled yet'
              ) : (
                'Nothing paid by this wallet'
              )}
            </span>
          </dd>
        </div>
        <div className="cert-cell">
          <dt>Network</dt>
          <dd>
            Solana Devnet
            <span className="cert-sub">
              MeshProof program <Address value={PROGRAM_ID.toBase58()} edge={4} tag={false} />
            </span>
          </dd>
        </div>
      </dl>

      <footer className="cert-verify">
        <span className="cert-verified">
          <Icon name="check" size={15} />
          Verified live against the MeshProof program on Solana Devnet
        </span>
        <span className="cert-read">
          read {new Date(readAt).toISOString().replace('T', ' ').slice(0, 19)} UTC
          <button type="button" className="link-button" onClick={onReload}>
            Read again
          </button>
        </span>
      </footer>
    </article>
  );
}

export function ReceiptPage({ offer, wallet }: { offer: string; wallet: string }) {
  const offerKey = useMemo(() => parseAddress(offer), [offer]);
  const walletKey = useMemo(() => parseAddress(wallet), [wallet]);
  const [state, setState] = useState<ReceiptState>({ status: 'loading' });
  const [events, setEvents] = useState<EventsState>({ status: 'loading' });
  const [other, setOther] = useState('');
  const otherKey = useMemo(() => parseAddress(other), [other]);

  const load = useCallback(async () => {
    if (!offerKey || !walletKey) return;
    setState({ status: 'loading' });
    setEvents({ status: 'loading' });
    try {
      const [offerAccount, snapshot] = await Promise.all([
        fetchOffer(connection, offerKey),
        fetchOrderSnapshot(connection, offerKey, walletKey),
      ]);
      if (!offerAccount) {
        setState({ status: 'no-offer' });
        return;
      }
      setState({ status: 'ready', offer: offerAccount, snapshot, readAt: Date.now() });
      if (snapshot.license) {
        fetchLicenseEvents(connection, snapshot.license.address)
          .then((list) => setEvents({ status: 'ready', events: list }))
          .catch(() => setEvents({ status: 'error' }));
      } else {
        setEvents({ status: 'ready', events: [] });
      }
    } catch (error) {
      setState({ status: 'error', message: explainError(error) });
    }
  }, [offerKey, walletKey]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const previous = document.title;
    document.title = 'License receipt · MeshProof';
    return () => {
      document.title = previous;
    };
  }, []);

  const ready = state.status === 'ready' ? state : null;
  const standing = ready?.snapshot.license?.status ?? null;
  useReportFlow({
    file: ready ? 'done' : 'todo',
    match: ready ? 'done' : 'todo',
    license: standing === 'active' ? 'done' : standing === 'pending' ? 'current' : 'todo',
    receipt: 'current',
    receiptHref: null,
  });

  if (!offerKey || !walletKey) {
    return (
      <div className="receipt">
        <section className="card">
          <Notice tone="bad">This receipt link does not contain a valid offer and wallet address.</Notice>
          <p>
            <a className="button" href="#/">
              Go to the verifier
            </a>
          </p>
        </section>
      </div>
    );
  }

  const link = `${window.location.origin}${window.location.pathname}#/license/${offerKey.toBase58()}/${walletKey.toBase58()}`;

  return (
    <div className="receipt">
      {state.status === 'loading' && (
        <section className="card receipt-wait">
          <Spinner label="Reading the license from Solana Devnet…" />
        </section>
      )}

      {state.status === 'error' && (
        <section className="card stack">
          <Kicker>License receipt</Kicker>
          <Notice tone="bad">{state.message}</Notice>
          <p className="hint">Nothing is shown as confirmed until Solana Devnet answers.</p>
          <button type="button" className="button" onClick={() => void load()}>
            Try again
          </button>
        </section>
      )}

      {state.status === 'no-offer' && (
        <section className="card stack">
          <Kicker>License receipt</Kicker>
          <Notice tone="bad">No MeshProof offer exists at this address on Solana Devnet.</Notice>
          <p>
            <Address value={offerKey.toBase58()} edge={0} copy />
          </p>
          <p>
            <a className="button" href="#/">
              Go to the verifier
            </a>
          </p>
        </section>
      )}

      {ready && (
        <>
          <Certificate
            offer={ready.offer}
            snapshot={ready.snapshot}
            wallet={walletKey.toBase58()}
            readAt={ready.readAt}
            throughPollar={events.status === 'ready' && depositedThroughPollar(events.events)}
            onReload={() => void load()}
          />

          <section className="card" aria-label="Transactions">
            <header className="card-top">
              <Kicker>On-chain timeline</Kicker>
              <span className="tag">Solana Explorer · Devnet</span>
            </header>
            {events.status === 'loading' && <Spinner label="Reading transactions…" />}
            {events.status === 'error' && (
              <Notice tone="warn">The transaction list could not be read right now. The license state above is unaffected.</Notice>
            )}
            {events.status === 'ready' && events.events.length === 0 && (
              <p className="hint">No transaction has touched a license account for this wallet and offer.</p>
            )}
            {events.status === 'ready' && events.events.length > 0 && (
              <ol className="timeline">
                {events.events.map((event, index) => {
                  const text = describeEvent(event, ready.snapshot);
                  return (
                    <li key={event.signature} className={`timeline-item${event.failed ? ' timeline-failed' : ''}`}>
                      <span className="timeline-node" aria-hidden="true">
                        {event.failed ? <Icon name="cross" size={13} /> : index + 1}
                      </span>
                      <div className="timeline-body">
                        <strong>
                          {text.title}
                          {event.failed && <span className="tag">failed</span>}
                        </strong>
                        <p>{text.text}</p>
                      </div>
                      <div className="timeline-side">
                        <TxLink signature={event.signature}>
                          <span>View transaction</span>
                        </TxLink>
                        <span className="timeline-time" title={`Slot ${event.slot}`}>
                          {dateTime(event.blockTime)}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          <div className="receipt-columns">
            <section className="card" aria-label="Verify another wallet">
              <header className="card-top">
                <Kicker>Verify another wallet</Kicker>
              </header>
              <p className="hint tight">The answer belongs to one address. Another address can give a different result.</p>
              <form
                className="input-row"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (otherKey) {
                    window.location.hash = `#/license/${offerKey.toBase58()}/${otherKey.toBase58()}`;
                    setOther('');
                  }
                }}
              >
                <label className="sr-only" htmlFor="other-wallet">
                  Wallet address
                </label>
                <input
                  id="other-wallet"
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="Paste a Solana wallet address"
                  value={other}
                  onChange={(event) => setOther(event.target.value)}
                  aria-invalid={other.trim().length > 0 && !otherKey}
                />
                <button type="submit" className="button" disabled={!otherKey}>
                  Check
                </button>
              </form>
            </section>

            <section className="card" aria-label="Share this receipt">
              <header className="card-top">
                <Kicker>Share this receipt</Kicker>
              </header>
              <p className="hint tight">Anyone with this link can check the license. No wallet is needed.</p>
              <p className="share">
                <code>{link}</code>
                <CopyButton value={link} label="receipt link" />
              </p>
            </section>
          </div>

          <section className="card" aria-label="Details">
            <Disclosure summary="Cryptographic details">
              <dl className="fields">
                <Field label="License account">
                  <Address value={licenseAddress(offerKey, walletKey).toBase58()} edge={0} copy />
                </Field>
                <Field label="Offer account">
                  <Address value={ready.offer.address.toBase58()} edge={0} copy />
                </Field>
                <Field label="File hash">
                  <Hash value={ready.offer.rawSha256} label="registered file SHA-256" edge={0} />
                </Field>
                <Field label="Geometry">
                  <Hash value={ready.offer.geometryDigest} label="geometry fingerprint" edge={0} />
                </Field>
                <Field label="Terms hash">
                  <Hash value={ready.offer.termsHash} label="terms SHA-256" edge={0} />
                </Field>
                <Field label="Registered">{dateTime(ready.offer.createdAt)}</Field>
                {ready.snapshot.license && (
                  <Field label="Slots">
                    opened {ready.snapshot.license.openedSlot.toString()}
                    {ready.snapshot.license.status === 'active' && ` · activated ${ready.snapshot.license.activatedSlot.toString()}`}
                  </Field>
                )}
              </dl>
            </Disclosure>
          </section>

          <section className="footnote" aria-label="What this receipt shows">
            <Kicker>What this receipt shows</Kicker>
            <ul className="shows">
              <li className="shows-yes">
                <Icon name="check" size={14} />
                Which wallet declared the design, which wallet issued the license and which wallet holds it.
              </li>
              <li className="shows-no">
                <Icon name="cross" size={14} />
                It is not proof of intellectual-property ownership and does not link a wallet to a legal identity.
              </li>
              <li className="shows-yes">
                <Icon name="check" size={14} />
                The exact file hash, geometry fingerprint, terms and price fixed in the offer.
              </li>
              <li className="shows-no">
                <Icon name="cross" size={14} />
                MeshProof does not monitor sales, count prints or protect files. Devnet assets have no monetary value.
              </li>
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
