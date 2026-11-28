// Wallet session backed by the Pollar SDK. Reading and verifying never needs
// it: without a publishable key, or if Pollar cannot be reached, the app
// still identifies files and shows licenses, and only purchasing is disabled.
import '@pollar/react/styles.css';
import type { SubmitOutcome } from '@pollar/core';
import { PollarProvider, usePollar } from '@pollar/react';
import { solanaWalletStandardAdapters } from '@pollar/solana-wallet-standard-adapter';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { POLLAR_PUBLISHABLE_KEY, USDC_MINT } from '../config.ts';

export interface WalletSession {
  /** A publishable key is configured for this build. */
  configured: boolean;
  /** Pollar's app configuration: needed before signing in. */
  status: 'loading' | 'ready' | 'error';
  walletsDetected: number;
  signedIn: boolean;
  /** The user's own Solana wallet in this session, when there is one. */
  address: string | null;
  signIn: () => void;
  signOut: () => void;
  /** USDC payment built and submitted by Pollar, signed in the user's wallet. */
  pay: (destination: string, baseUnits: bigint) => Promise<SubmitOutcome>;
  /** Signs a serialised transaction (base64) in the user's wallet. */
  signTransaction: (base64: string) => Promise<string>;
}

const unavailable = (): never => {
  throw new Error('Wallet sign-in is not available in this build.');
};

const DISABLED: WalletSession = {
  configured: false,
  status: 'error',
  walletsDetected: 0,
  signedIn: false,
  address: null,
  signIn: () => undefined,
  signOut: () => undefined,
  pay: unavailable,
  signTransaction: unavailable,
};

const SessionContext = createContext<WalletSession>(DISABLED);

export const useSession = (): WalletSession => useContext(SessionContext);

// Wallet discovery only lists installed wallets; it opens no prompt.
const solanaAdapters = solanaWalletStandardAdapters();

function PollarSession({ children }: { children: ReactNode }) {
  const { wallets, isAuthenticated, configStatus, openLoginModal, logout, sendPayment, getClient } = usePollar();

  const address = useMemo(
    () => wallets.find((w) => w.chain === 'SOLANA' && w.custody === 'external')?.address ?? null,
    [wallets],
  );

  const session = useMemo<WalletSession>(
    () => ({
      configured: true,
      status: configStatus,
      walletsDetected: solanaAdapters.length,
      signedIn: isAuthenticated,
      address,
      signIn: openLoginModal,
      signOut: logout,
      pay: (destination, baseUnits) =>
        sendPayment({
          chain: 'SOLANA',
          destination,
          amount: baseUnits.toString(),
          mint: USDC_MINT.toBase58(),
        }),
      signTransaction: (base64) => getClient().signSolanaTransaction(base64),
    }),
    [configStatus, isAuthenticated, address, openLoginModal, logout, sendPayment, getClient],
  );

  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  if (!POLLAR_PUBLISHABLE_KEY) {
    return <SessionContext.Provider value={DISABLED}>{children}</SessionContext.Provider>;
  }
  return (
    <PollarProvider client={{ apiKey: POLLAR_PUBLISHABLE_KEY, walletAdapters: solanaAdapters }}>
      <PollarSession>{children}</PollarSession>
    </PollarProvider>
  );
}
