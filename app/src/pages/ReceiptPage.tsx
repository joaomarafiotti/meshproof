// Public receipt for one offer and one wallet. It needs no wallet and no
// sign-in: everything shown is read from Solana Devnet when the page opens.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { connection } from '../chain/connection.ts';
import { explainError } from '../chain/errors.ts';
import {
  fetchLicenseEvents,
  fetchOffer,
  fetchOrderSnapshot,
  type LicenseEvent,
  type LicenseEventKind,
  type OfferAccount,
  type OrderSnapshot,
} from '../chain/meshproof.ts';
import { licenseBadge } from '../components/LicensePanel.tsx';
import { TermsSummary, modelName } from '../components/OfferDetails.tsx';
import { Address, Badge, CopyButton, Field, Hash, Notice, Spinner, TxLink } from '../components/ui.tsx';
import { PROGRAM_ID, licenseAddress } from '../config.ts';
import { dateTime, parseAddress, usdc } from '../format.ts';

type ReceiptState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'no-offer' }
  | { status: 'ready'; offer: OfferAccount; snapshot: OrderSnapshot; readAt: number };

type EventsState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; events: LicenseEvent[] };

const EVENT_LABEL: Record<LicenseEventKind, string> = {
  'order-opened': 'Order opened by the holder',
  deposit: 'USDC deposited into the order',
  settled: 'Settled: issuer paid and license activated',
  recovered: 'Deposit returned to the holder',
  purchased: 'Purchased: issuer paid and license activated',
  'manual-grant': 'Granted by the issuer without charge',
  other: 'Other transaction on this account',
};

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

  if (!offerKey || !walletKey) {
    return (
      <div className="receipt">
        <section className="card">
          <Badge tone="bad">Invalid link</Badge>
          <p>This receipt link does not contain a valid offer and wallet address.</p>
          <a className="button" href="#/">Go to the verifier</a>
        </section>
      </div>
    );
  }

  const license = licenseAddress(offerKey, walletKey);
  const link = `${window.location.origin}${window.location.pathname}#/license/${offerKey.toBase58()}/${walletKey.toBase58()}`;

  return (
    <div className="receipt">
      <section className="card receipt-head">
        <p className="eyebrow">License receipt · Solana Devnet</p>
        {state.status === 'loading' && <Spinner label="Reading the license from Solana Devnet…" />}
        {state.status === 'error' && (
          <>
            <Badge tone="bad">Unable to verify</Badge>
            <Notice tone="bad">{state.message}</Notice>
            <p className="hint">Nothing is shown as confirmed until the network answers.</p>
            <button type="button" className="button" onClick={() => void load()}>
              Try again
            </button>
          </>
        )}
        {state.status === 'no-offer' && (
          <>
            <Badge tone="bad">Offer not found</Badge>
            <p>
              No MeshProof offer exists at <Address value={offerKey.toBase58()} full /> on Solana Devnet.
            </p>
          </>
        )}
        {state.status === 'ready' && (
          <>
            <div className="receipt-status">
              <Badge tone={licenseBadge(state.snapshot).tone}>{licenseBadge(state.snapshot).label}</Badge>
              <button type="button" className="link-button" onClick={() => void load()}>
                Read again
              </button>
            </div>
            <h1>
              {state.snapshot.license?.status === 'active'
                ? 'This wallet holds a license to sell physical prints of this design.'
                : state.snapshot.license?.status === 'pending'
                  ? 'This wallet opened an order that is not settled yet.'
                  : 'This wallet holds no license for this design.'}
            </h1>
            <p className="hint">
              Read from the MeshProof program at {new Date(state.readAt).toISOString().replace('T', ' ').slice(0, 19)} UTC.
              No wallet is needed to check it.
            </p>
          </>
        )}
      </section>

      {state.status === 'ready' && (
        <>
          <section className="card">
            <h2>License</h2>
            <dl className="fields">
              <Field label="Holder">
                <Address value={walletKey.toBase58()} full />
              </Field>
              <Field label="Issued by">
                <Address value={state.offer.issuer.toBase58()} full />
              </Field>
              <Field label="Status">
                {state.snapshot.license?.status === 'active'
                  ? `Active since slot ${state.snapshot.license.activatedSlot}`
                  : state.snapshot.license?.status === 'pending'
                    ? `Payment pending: ${usdc(state.snapshot.deposit ?? 0n)} of ${usdc(state.offer.price)} deposited`
                    : 'No license account exists for this wallet and offer'}
              </Field>
              {state.snapshot.license?.status === 'active' && (
                <Field label="Origin">
                  {state.snapshot.license.origin === 'paid'
                    ? `Paid: ${usdc(state.snapshot.license.paidAmount)} settled to the issuer by the program`
                    : 'Manual grant: signed by the issuer, no payment'}
                </Field>
              )}
              <Field label="License account">
                <Address value={license.toBase58()} full />
              </Field>
              <Field label="Network">Solana Devnet · program <Address value={PROGRAM_ID.toBase58()} /></Field>
            </dl>
          </section>

          <section className="card">
            <h2>Design and terms</h2>
            <dl className="fields">
              <Field label="Design">{modelName(state.offer.geometryDigest)}</Field>
              <Field label="Offer">
                <code>{state.offer.offerId}</code> · <Address value={state.offer.address.toBase58()} full />
              </Field>
              <Field label="File hash">
                <Hash value={state.offer.rawSha256} label="file SHA-256" /> <span className="hint">SHA-256 of the registered file</span>
              </Field>
              <Field label="Geometry">
                <Hash value={state.offer.geometryDigest} label="geometry fingerprint" />{' '}
                <span className="hint">fingerprint v{state.offer.geometryVersion}</span>
              </Field>
              <Field label="Terms">
                <TermsSummary offer={state.offer} />
              </Field>
              <Field label="Price">{usdc(state.offer.price)} (test USDC, Devnet)</Field>
              <Field label="Registered">{dateTime(state.offer.createdAt)}</Field>
            </dl>
          </section>

          <section className="card">
            <h2>Transactions</h2>
            {events.status === 'loading' && <Spinner label="Reading transactions…" />}
            {events.status === 'error' && (
              <Notice tone="warn">The transaction list could not be read right now. The license state above is unaffected.</Notice>
            )}
            {events.status === 'ready' && events.events.length === 0 && (
              <p className="hint">No transaction has touched a license account for this wallet and offer.</p>
            )}
            {events.status === 'ready' && events.events.length > 0 && (
              <ol className="events">
                {events.events.map((event) => (
                  <li key={event.signature}>
                    <span>
                      <strong>{EVENT_LABEL[event.kind]}</strong>
                      {event.failed && <span className="tag">failed</span>}
                      <br />
                      <span className="hint">
                        {dateTime(event.blockTime)} · slot {event.slot}
                        {event.feePayer && (
                          <>
                            {' '}
                            · fee paid by <Address value={event.feePayer} />
                          </>
                        )}
                      </span>
                    </span>
                    <TxLink signature={event.signature} />
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section className="card">
            <h2>Check another wallet</h2>
            <p className="hint">The answer belongs to one address. Another address can give a different result.</p>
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

          <section className="card">
            <h2>What this receipt shows</h2>
            <ul className="plain">
              <li>Which wallet declared the design, which wallet issued the license and which wallet received it.</li>
              <li>The exact file hash, geometry fingerprint, terms and price fixed in the offer.</li>
              <li>It is not proof of intellectual-property ownership and does not link a wallet to a legal identity.</li>
              <li>MeshProof does not monitor sales, count prints or protect files. Devnet assets have no monetary value.</li>
            </ul>
            <p className="share">
              <code>{link}</code> <CopyButton value={link} label="receipt link" />
            </p>
          </section>
        </>
      )}
    </div>
  );
}
