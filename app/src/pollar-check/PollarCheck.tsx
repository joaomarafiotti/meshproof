// Temporary validation page for the Pollar transport proof (specification,
// section 2). It is not the product UI. With real SDK calls it checks that:
//   1. the SDK initialises with the publishable key (Test mode);
//   2. a Solana wallet signs in through Sign In With Solana;
//   3. path A: the holder opens an order, a USDC payment built and submitted
//      by Pollar reaches the order's program-owned deposit account, and the
//      program settles it into an active licence;
//   4. path B (fallback): an atomic purchase signed through the same session.
import '@pollar/react/styles.css';
import { POLLAR_CORE_VERSION, type SubmitOutcome } from '@pollar/core';
import { PollarProvider, usePollar } from '@pollar/react';
import { solanaWalletStandardAdapters } from '@pollar/solana-wallet-standard-adapter';
import { Connection, PublicKey, type TransactionInstruction } from '@solana/web3.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  fetchLicense,
  fetchOffer,
  fromBase64,
  openOrderInstruction,
  purchaseInstruction,
  recoverInstruction,
  settleInstruction,
  unsignedTransaction,
  type LicenseAccount,
  type OfferAccount,
} from '../chain/meshproof.ts';
import {
  POLLAR_PUBLISHABLE_KEY,
  RPC_URL,
  USDC_MINT,
  associatedTokenAddress,
  explorerAddress,
  explorerTx,
  licenseAddress,
  offerAddress,
} from '../config.ts';

// Test offer registered for this proof (issuer: the project's development wallet).
const PROOF_ISSUER = new PublicKey('D8xBRDh2su6tZgB6jSpeezW2boEyNRes4mBvBhmkWvA');
const PROOF_OFFER = offerAddress(PROOF_ISSUER, 'pollar-proof-1');
const CONTROL_AMOUNT = '10000'; // 0.01 USDC in base units

const solanaAdapters = solanaWalletStandardAdapters();
const connection = new Connection(RPC_URL, 'confirmed');

function report(kind: string, data: unknown): void {
  void fetch('/__diag', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ kind, data }),
  }).catch(() => undefined);
}

/** Keeps structure, drops anything that looks like a credential. */
function redact(value: unknown, depth = 0): unknown {
  if (depth > 6) return '[depth]';
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'string') return value.length > 200 ? `${value.slice(0, 200)}…` : value;
  if (value instanceof PublicKey) return value.toBase58();
  if (Array.isArray(value)) return value.slice(0, 30).map((v) => redact(v, depth + 1));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(value)) {
      out[key] = /key|secret|token|password|credential/i.test(key) ? '[redacted]' : redact(v, depth + 1);
    }
    return out;
  }
  return value;
}

function describeError(error: unknown): Record<string, unknown> {
  if (error instanceof Error) {
    const extra = error as Error & { code?: unknown; status?: unknown; details?: unknown; logs?: unknown };
    return {
      name: error.name,
      message: error.message,
      code: extra.code,
      status: extra.status,
      details: redact(extra.details),
      logs: redact(extra.logs),
    };
  }
  return { value: String(error) };
}

interface ChainState {
  sol: number;
  usdc: string | null;
  orderUsdc: string | null;
  license: LicenseAccount | null;
}

async function tokenBalance(account: PublicKey): Promise<string | null> {
  try {
    return (await connection.getTokenAccountBalance(account)).value.uiAmountString ?? null;
  } catch {
    return null; // the token account does not exist
  }
}

const usdcText = (baseUnits: bigint): string => `${(Number(baseUnits) / 1e6).toString()} USDC`;
const button = { padding: '0.55rem 1.1rem', fontSize: '1rem' } as const;

function Check() {
  const { wallets, wallet, isAuthenticated, verified, configStatus, openLoginModal, logout, sendPayment, getClient, openRampModal } =
    usePollar();

  const solanaWallet = useMemo(
    () => wallets.find((w) => w.chain === 'SOLANA') ?? (wallet?.chain === 'SOLANA' ? wallet : null),
    [wallets, wallet],
  );
  const holder = useMemo(() => {
    try {
      return solanaWallet ? new PublicKey(solanaWallet.address) : null;
    } catch {
      return null;
    }
  }, [solanaWallet]);
  const order = useMemo(() => (holder ? licenseAddress(PROOF_OFFER, holder) : null), [holder]);
  const orderAccount = useMemo(() => (order ? associatedTokenAddress(order) : null), [order]);

  const [offer, setOffer] = useState<OfferAccount | null>(null);
  const [chain, setChain] = useState<ChainState | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [results, setResults] = useState<{ label: string; outcome: unknown }[]>([]);

  useEffect(() => {
    fetchOffer(connection, PROOF_OFFER)
      .then((o) => {
        setOffer(o);
        report('offer', redact(o));
      })
      .catch((error: unknown) => report('offerError', describeError(error)));
  }, []);

  // Report every state change once.
  const lastState = useRef('');
  useEffect(() => {
    const state = {
      sdk: POLLAR_CORE_VERSION,
      keyMode: POLLAR_PUBLISHABLE_KEY?.startsWith('pub_test') ? 'test' : 'not-test',
      origin: window.location.origin,
      configStatus,
      detectedWallets: solanaAdapters.length,
      isAuthenticated,
      verified,
      wallets: wallets.map((w) => ({ chain: w.chain, custody: w.custody, provider: w.provider, address: w.address })),
      offer: PROOF_OFFER.toBase58(),
      order: order?.toBase58() ?? null,
      orderAccount: orderAccount?.toBase58() ?? null,
    };
    const serialised = JSON.stringify(state);
    if (serialised !== lastState.current) {
      lastState.current = serialised;
      report('state', state);
    }
  }, [configStatus, isAuthenticated, verified, wallets, order, orderAccount]);

  useEffect(() => {
    if (configStatus !== 'ready') return;
    getClient()
      .getAppConfig()
      .then((config) => report('appConfig', redact(config)))
      .catch((error: unknown) => report('appConfigError', describeError(error)));
  }, [configStatus, getClient]);

  const lastChain = useRef('');
  const refresh = useCallback(async () => {
    if (!holder || !orderAccount) return;
    try {
      const [lamports, usdc, orderUsdc, license] = await Promise.all([
        connection.getBalance(holder),
        tokenBalance(associatedTokenAddress(holder)),
        tokenBalance(orderAccount),
        fetchLicense(connection, PROOF_OFFER, holder),
      ]);
      const next: ChainState = { sol: lamports / 1e9, usdc, orderUsdc, license };
      setChain(next);
      const serialised = JSON.stringify(redact(next));
      if (serialised !== lastChain.current) {
        lastChain.current = serialised;
        report('chain', redact(next));
      }
    } catch (error) {
      report('chainError', describeError(error));
    }
  }, [holder, orderAccount]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 6000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const record = (label: string, outcome: unknown) => {
    const safe = redact(outcome);
    report('result', { label, outcome: safe });
    setResults((previous) => [{ label, outcome: safe }, ...previous]);
  };

  /** A payment built and submitted by Pollar, signed in the user's wallet. */
  const pay = async (label: string, destination: PublicKey, amount: string) => {
    setBusy(label);
    report('start', { label, via: 'pollar.sendPayment', destination: destination.toBase58(), amount, mint: USDC_MINT.toBase58() });
    let outcome: SubmitOutcome | { status: 'threw'; error: Record<string, unknown> };
    try {
      outcome = await sendPayment({ chain: 'SOLANA', destination: destination.toBase58(), amount, mint: USDC_MINT.toBase58() });
    } catch (error) {
      outcome = { status: 'threw', error: describeError(error) };
    }
    record(label, outcome);
    setBusy(null);
    void refresh();
  };

  /** A MeshProof instruction, signed through the Pollar session, sent by RPC. */
  const run = async (label: string, build: (holder: PublicKey) => TransactionInstruction) => {
    if (!holder) return;
    setBusy(label);
    report('start', { label, via: 'pollar.signSolanaTransaction + RPC' });
    try {
      const unsigned = await unsignedTransaction(connection, holder, [build(holder)]);
      const signed = await getClient().signSolanaTransaction(unsigned.base64);
      const signature = await connection.sendRawTransaction(fromBase64(signed));
      const confirmation = await connection.confirmTransaction(
        { signature, blockhash: unsigned.blockhash, lastValidBlockHeight: unsigned.lastValidBlockHeight },
        'confirmed',
      );
      record(label, { status: confirmation.value.err ? 'error' : 'success', hash: signature, err: confirmation.value.err });
    } catch (error) {
      record(label, { status: 'threw', error: describeError(error) });
    }
    setBusy(null);
    void refresh();
  };

  const license = chain?.license ?? null;
  const ready = isAuthenticated && holder !== null && order !== null && offer !== null;

  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', maxWidth: 820, margin: '2rem auto', padding: '0 1rem', lineHeight: 1.5 }}>
      <h1>MeshProof: Pollar validation</h1>
      <p>Internal check page. Solana Devnet, Pollar Test mode, test assets only.</p>

      <h2>1. SDK</h2>
      <ul>
        <li>@pollar/core version: <code>{POLLAR_CORE_VERSION}</code></li>
        <li>Key mode: <strong>{POLLAR_PUBLISHABLE_KEY?.startsWith('pub_test') ? 'Test mode key' : 'NOT a test key'}</strong></li>
        <li>App configuration from Pollar: <strong>{configStatus}</strong></li>
        <li>Solana wallets detected in this browser: <strong>{solanaAdapters.length}</strong></li>
      </ul>

      <h2>2. Sign in with your Solana wallet</h2>
      {!isAuthenticated ? (
        <button onClick={openLoginModal} style={button}>Log in</button>
      ) : (
        <>
          <p>
            Signed in ({verified ? 'verified' : 'not verified yet'}). <button onClick={logout}>Log out</button>
          </p>
          {wallets.length === 0 && <p>No wallet in this session yet.</p>}
          <ul>
            {wallets.map((w) => (
              <li key={`${w.chain}-${w.address}`}>
                {w.chain ?? 'unknown chain'} / {w.custody} / {String(w.provider)}: <code>{w.address}</code>
              </li>
            ))}
          </ul>
        </>
      )}

      {ready && holder && order && orderAccount && offer && (
        <>
          <h2>3. State on Devnet (read by RPC)</h2>
          <ul>
            <li>
              Test offer <code>{offer.offerId}</code>: price <strong>{usdcText(offer.price)}</strong>, issuer{' '}
              <code>{offer.issuer.toBase58()}</code>
            </li>
            <li>Your SOL: <strong>{chain?.sol ?? '…'}</strong></li>
            <li>Your USDC: <strong>{chain ? (chain.usdc ?? 'no USDC account yet') : '…'}</strong></li>
            <li>
              Licence / order address:{' '}
              <a href={explorerAddress(order.toBase58())} target="_blank" rel="noreferrer"><code>{order.toBase58()}</code></a>
            </li>
            <li>Order deposit: <strong>{chain ? (chain.orderUsdc === null ? 'no deposit account yet' : `${chain.orderUsdc} USDC`) : '…'}</strong></li>
            <li>
              Licence for your wallet:{' '}
              <strong>
                {chain
                  ? license
                    ? license.status === 'active'
                      ? `ACTIVE (origin: ${license.origin}, paid ${usdcText(license.paidAmount)})`
                      : 'Payment pending'
                    : 'No licence'
                  : '…'}
              </strong>
            </li>
          </ul>
          <p>
            <button disabled={busy !== null} onClick={openRampModal}>Get test USDC with the Pollar ramp</button>
          </p>

          <h2>4. Path A: order, payment through Pollar, settlement</h2>
          <p>
            <button style={button} disabled={busy !== null || license !== null} onClick={() => void run('A1 open order', (h) => openOrderInstruction(PROOF_OFFER, h))}>
              A1. Open order
            </button>{' '}
            <button style={button} disabled={busy !== null || license === null} onClick={() => void pay('A2 pay order through Pollar', order, offer.price.toString())}>
              A2. Pay {usdcText(offer.price)} through Pollar
            </button>{' '}
            <button style={button} disabled={busy !== null || license?.status !== 'pending'} onClick={() => void run('A3 settle', (h) => settleInstruction(offer, h, h))}>
              A3. Settle and activate
            </button>
          </p>
          <p>
            <button disabled={busy !== null || license === null} onClick={() => void run('recover deposit', (h) => recoverInstruction(PROOF_OFFER, h))}>
              Recover deposit
            </button>{' '}
            <button disabled={busy !== null} onClick={() => void pay('control payment to a regular wallet', PROOF_ISSUER, CONTROL_AMOUNT)}>
              Control: pay 0.01 USDC to a regular wallet through Pollar
            </button>
          </p>

          <h2>5. Path B (fallback): atomic purchase</h2>
          <p>
            <button disabled={busy !== null || license?.status === 'active'} onClick={() => void run('B atomic purchase', (h) => purchaseInstruction(offer, h))}>
              B. Buy with the USDC in this wallet
            </button>
          </p>
          {busy && <p><strong>Working on “{busy}”. Approve the request in your wallet…</strong></p>}
        </>
      )}

      {results.length > 0 && (
        <>
          <h2>Results</h2>
          {results.map((r, i) => {
            const hash = (r.outcome as { hash?: string }).hash;
            return (
              <div key={i} style={{ border: '1px solid #ccc', borderRadius: 6, padding: '0.5rem 0.75rem', marginBottom: '0.5rem' }}>
                <strong>{r.label}</strong>
                {hash && (
                  <>
                    {' '}
                    <a href={explorerTx(hash)} target="_blank" rel="noreferrer">view transaction</a>
                  </>
                )}
                <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all', margin: '0.25rem 0 0' }}>{JSON.stringify(r.outcome, null, 2)}</pre>
              </div>
            );
          })}
        </>
      )}
    </main>
  );
}

export function PollarCheck() {
  if (!POLLAR_PUBLISHABLE_KEY) {
    return (
      <main style={{ fontFamily: 'system-ui, sans-serif', maxWidth: 760, margin: '2rem auto', padding: '0 1rem' }}>
        <h1>MeshProof: Pollar validation</h1>
        <p>
          Set <code>VITE_POLLAR_PUBLISHABLE_KEY</code> in <code>app/.env.local</code> and restart the dev server.
        </p>
      </main>
    );
  }
  return (
    <PollarProvider client={{ apiKey: POLLAR_PUBLISHABLE_KEY, walletAdapters: solanaAdapters }}>
      <Check />
    </PollarProvider>
  );
}
