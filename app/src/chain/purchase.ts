// Purchase path A, driven only by on-chain state so it can be resumed:
//   1. the holder opens an order (MeshProof program, signed in the wallet);
//   2. USDC reaches the order's deposit account through a Pollar payment;
//   3. anyone settles: the program pays the issuer and activates the license.
// A payment is never repeated automatically.
import { Connection, PublicKey, type TransactionInstruction } from '@solana/web3.js';
import { licenseAddress } from '../config.ts';
import { usdc } from '../format.ts';
import type { WalletSession } from '../wallet/session.tsx';
import { UserFacingError, explainError } from './errors.ts';
import {
  fetchOrderSnapshot,
  fromBase64,
  openOrderInstruction,
  recoverInstruction,
  settleInstruction,
  unsignedTransaction,
  type OfferAccount,
  type OrderSnapshot,
} from './meshproof.ts';

export type PurchaseStep = 'open' | 'pay' | 'settle';

export interface PurchaseProgress {
  step: PurchaseStep | 'recover';
  message: string;
}

/** Which step comes next for this snapshot, or null when the license is active. */
export function nextStep(snapshot: OrderSnapshot, price: bigint): PurchaseStep | null {
  if (!snapshot.license) return 'open';
  if (snapshot.license.status === 'active') return null;
  return (snapshot.deposit ?? 0n) >= price ? 'settle' : 'pay';
}

const paymentKey = (license: PublicKey): string => `meshproof:payment:${license.toBase58()}`;

interface RememberedPayment {
  hash: string;
  at: number;
}

function rememberedPayment(license: PublicKey): RememberedPayment | null {
  try {
    const raw = window.localStorage.getItem(paymentKey(license));
    return raw ? (JSON.parse(raw) as RememberedPayment) : null;
  } catch {
    return null;
  }
}

function rememberPayment(license: PublicKey, hash: string | null): void {
  try {
    if (hash) window.localStorage.setItem(paymentKey(license), JSON.stringify({ hash, at: Date.now() }));
    else window.localStorage.removeItem(paymentKey(license));
  } catch {
    // Storage is a convenience; the chain is the source of truth.
  }
}

async function waitFor(
  connection: Connection,
  offer: PublicKey,
  holder: PublicKey,
  done: (snapshot: OrderSnapshot) => boolean,
  timeoutMs = 45_000,
): Promise<OrderSnapshot> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    try {
      const snapshot = await fetchOrderSnapshot(connection, offer, holder);
      if (done(snapshot)) return snapshot;
    } catch {
      // Keep polling until the deadline.
    }
    if (Date.now() > deadline) {
      throw new UserFacingError(
        'The network has not shown the change yet. Press “Refresh” and check the state before trying again.',
      );
    }
    await new Promise((resolve) => window.setTimeout(resolve, 1500));
  }
}

/** Signs in the user's wallet, sends through RPC and waits for confirmation. */
async function sendProgramTransaction(
  connection: Connection,
  session: WalletSession,
  holder: PublicKey,
  instructions: TransactionInstruction[],
): Promise<string> {
  const unsigned = await unsignedTransaction(connection, holder, instructions);
  const signed = await session.signTransaction(unsigned.base64);
  const signature = await connection.sendRawTransaction(fromBase64(signed));
  try {
    const result = await connection.confirmTransaction(
      { signature, blockhash: unsigned.blockhash, lastValidBlockHeight: unsigned.lastValidBlockHeight },
      'confirmed',
    );
    if (result.value.err) {
      throw new UserFacingError(explainError(JSON.stringify(result.value.err)), signature);
    }
  } catch (error) {
    if (error instanceof UserFacingError) throw error;
    // Confirmation timed out: look the signature up before reporting a failure.
    const status = (await connection.getSignatureStatuses([signature], { searchTransactionHistory: true })).value[0];
    if (status?.err) throw new UserFacingError(explainError(JSON.stringify(status.err)), signature);
    if (!status) {
      throw new UserFacingError(
        'The transaction was sent but is not confirmed yet. Check the state before trying again.',
        signature,
      );
    }
  }
  return signature;
}

/**
 * Runs the remaining steps from the current on-chain state. Stops at the
 * first failure or declined request; calling it again resumes from the state
 * found at that moment.
 */
export async function continuePurchase(
  connection: Connection,
  session: WalletSession,
  offer: OfferAccount,
  holder: PublicKey,
  onProgress: (progress: PurchaseProgress) => void,
): Promise<OrderSnapshot> {
  const license = licenseAddress(offer.address, holder);
  let snapshot = await fetchOrderSnapshot(connection, offer.address, holder);

  if (!snapshot.license) {
    onProgress({ step: 'open', message: 'Approve the order in your wallet…' });
    await sendProgramTransaction(connection, session, holder, [openOrderInstruction(offer.address, holder)]);
    snapshot = await waitFor(connection, offer.address, holder, (s) => s.license !== null);
  }

  if (snapshot.license?.status === 'pending' && (snapshot.deposit ?? 0n) < offer.price) {
    // Never pay twice: resolve an earlier payment of this order first.
    const earlier = rememberedPayment(license);
    if (earlier) {
      const status = (await connection.getSignatureStatuses([earlier.hash], { searchTransactionHistory: true })).value[0];
      if (status && !status.err) {
        snapshot = await waitFor(connection, offer.address, holder, (s) => (s.deposit ?? 0n) >= offer.price);
      } else if (!status && Date.now() - earlier.at < 180_000) {
        throw new UserFacingError(
          'A payment for this order was submitted a moment ago and is still being confirmed. Wait and press “Refresh”.',
          earlier.hash,
        );
      } else {
        rememberPayment(license, null);
      }
    }
  }

  if (snapshot.license?.status === 'pending' && (snapshot.deposit ?? 0n) < offer.price) {
    const due = offer.price - (snapshot.deposit ?? 0n);
    onProgress({ step: 'pay', message: `Confirm the ${usdc(due)} payment with Pollar, then in your wallet…` });
    const outcome = await session.pay(license.toBase58(), due);
    if (outcome.status === 'success' || outcome.status === 'pending') {
      rememberPayment(license, outcome.hash);
      onProgress({ step: 'pay', message: 'Payment submitted. Waiting for it to reach the order on Devnet…' });
      snapshot = await waitFor(connection, offer.address, holder, (s) => (s.deposit ?? 0n) >= offer.price, 90_000);
    } else if (outcome.status === 'error') {
      throw new UserFacingError(
        `Pollar did not complete the payment: ${outcome.message ?? outcome.details ?? outcome.code ?? 'no reason given'}. No license was activated.`,
        outcome.hash,
      );
    } else {
      throw new UserFacingError('This wallet needs an extra approval step that this app does not support.');
    }
  }

  if (snapshot.license?.status === 'pending' && (snapshot.deposit ?? 0n) >= offer.price) {
    rememberPayment(license, null);
    onProgress({ step: 'settle', message: 'Approve the activation in your wallet…' });
    await sendProgramTransaction(connection, session, holder, [settleInstruction(offer, holder, holder)]);
    snapshot = await waitFor(connection, offer.address, holder, (s) => s.license?.status === 'active');
  }

  return snapshot;
}

/** Returns whatever sits in the order's deposit account to the holder. */
export async function recoverDeposit(
  connection: Connection,
  session: WalletSession,
  offer: OfferAccount,
  holder: PublicKey,
  onProgress: (progress: PurchaseProgress) => void,
): Promise<OrderSnapshot> {
  onProgress({ step: 'recover', message: 'Approve the recovery in your wallet…' });
  await sendProgramTransaction(connection, session, holder, [recoverInstruction(offer.address, holder)]);
  rememberPayment(licenseAddress(offer.address, holder), null);
  return waitFor(connection, offer.address, holder, (s) => (s.deposit ?? 0n) === 0n);
}
