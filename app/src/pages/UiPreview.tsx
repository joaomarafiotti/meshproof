// Development only (`#/ui-preview`, not included in production builds).
// Draws the license card in each visual state with SAMPLE data so states that
// need a wallet can be reviewed. Nothing here is read from or sent to a chain.
import { PublicKey } from '@solana/web3.js';
import type { ReactNode } from 'react';
import type { LicenseAccount, OfferAccount, OrderSnapshot } from '../chain/meshproof.ts';
import { LicenseCardView, type LicenseCardViewProps } from '../components/LicenseCard.tsx';
import '../styles.css';

const OFFER: OfferAccount = {
  address: new PublicKey('43foaFjb82dWCtfL8PxBr8c5VZLfTVJDevB5daBbvCDi'),
  issuer: new PublicKey('D8xBRDh2su6tZgB6jSpeezW2boEyNRes4mBvBhmkWvA'),
  rawSha256: 'e36860e15c3284dbb8baf2718ec1f4618196658e896c2e1fd55423f34b542955',
  geometryDigest: '08f2dde002ef55437422f34ad1ccf44c12a85bb795b7645f07db109200aa9d8d',
  geometryVersion: 1,
  termsHash: 'df16a84528dd0cdea35b3d952c6213f79370be87bb97bc3ee5dffb5c009885ba',
  termsVersion: 1,
  price: 2_000_000n,
  mint: new PublicKey('4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU'),
  beneficiary: new PublicKey('D8xBRDh2su6tZgB6jSpeezW2boEyNRes4mBvBhmkWvA'),
  createdSlot: 1n,
  createdAt: 1795905589,
  offerId: 'mp01-bracket-v1',
};

const WALLET = 'AnSsFEfQJqCMZAbLyJYPnQ2NW84EgXz4FesaWLgVep5i';

const license = (status: LicenseAccount['status'], origin: LicenseAccount['origin'] = 'unset'): LicenseAccount => ({
  address: new PublicKey('7yzA62ikgcY5XG71bzkuvVwsVdAzZEAuT3nJyq8mzPJj'),
  offer: OFFER.address,
  holder: new PublicKey(WALLET),
  status,
  origin,
  openedSlot: 100n,
  activatedSlot: status === 'active' ? 160n : 0n,
  paidAmount: origin === 'paid' ? OFFER.price : 0n,
});

const snapshot = (over: Partial<OrderSnapshot>): OrderSnapshot => ({
  license: null,
  deposit: null,
  holderLamports: 90_000_000n,
  holderUsdc: 17_000_000n,
  ...over,
});

const base: LicenseCardViewProps = {
  offer: OFFER,
  designName: 'MP-01 mounting bracket',
  termsCheck: 'match',
  wallet: WALLET,
  ownWallet: true,
  sessionAddress: WALLET,
  read: { status: 'ready' },
  snapshot: snapshot({}),
  progress: null,
  notice: null,
  pollarPayment: null,
  fresh: false,
  signIn: { configured: true, status: 'ready', walletsDetected: 1, signedIn: true, onSignIn: () => undefined, onSignOut: () => undefined },
  lookup: { value: '', valid: false, onChange: () => undefined },
  onBuy: () => undefined,
  onRecover: () => undefined,
  onRefresh: () => undefined,
};

const signedOut: Partial<LicenseCardViewProps> = {
  wallet: null,
  ownWallet: false,
  sessionAddress: null,
  read: { status: 'idle' },
  snapshot: null,
  signIn: { ...base.signIn, signedIn: false },
};

const STATES: { title: string; props: Partial<LicenseCardViewProps> }[] = [
  { title: 'Not signed in', props: signedOut },
  { title: 'Signed in, no license', props: {} },
  {
    title: 'Purchase: opening the order',
    props: { progress: { step: 'open', message: 'Approve the order in your wallet…' } },
  },
  {
    title: 'Purchase: paying through Pollar',
    props: {
      snapshot: snapshot({ license: license('pending'), deposit: 0n }),
      progress: { step: 'pay', message: 'Confirm the 2 USDC payment with Pollar, then in your wallet…' },
    },
  },
  {
    title: 'Purchase: activating',
    props: {
      snapshot: snapshot({ license: license('pending'), deposit: 2_000_000n, holderUsdc: 15_000_000n }),
      progress: { step: 'settle', message: 'Approve the activation in your wallet…' },
    },
  },
  {
    title: 'Active license (paid, just purchased)',
    props: { snapshot: snapshot({ license: license('active', 'paid'), deposit: 0n, holderUsdc: 15_000_000n }), pollarPayment: true, fresh: true },
  },
  {
    title: 'Active license (paid, payment route not through Pollar)',
    props: { snapshot: snapshot({ license: license('active', 'paid'), deposit: 0n }), pollarPayment: false },
  },
  {
    title: 'Resumed: partial deposit',
    props: { snapshot: snapshot({ license: license('pending'), deposit: 500_000n }) },
  },
  {
    title: 'Request declined in the wallet',
    props: { notice: { tone: 'bad', text: 'The request was declined in the wallet. Nothing was sent.' } },
  },
  { title: 'Not enough test USDC', props: { snapshot: snapshot({ holderUsdc: 250_000n }) } },
  { title: 'Unable to verify', props: { read: { status: 'error', message: 'The Solana Devnet RPC did not answer. Nothing can be confirmed right now; try again in a moment.' }, snapshot: null } },
  {
    title: 'Checked address without a license',
    props: { ownWallet: false, sessionAddress: null, signIn: { ...base.signIn, signedIn: false }, lookup: { value: WALLET, valid: true, onChange: () => undefined } },
  },
  { title: 'Active license (manual grant)', props: { snapshot: snapshot({ license: license('active', 'manual'), deposit: 0n }) } },
];

function Frame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <figure className="preview-frame">
      <figcaption>{title}</figcaption>
      {children}
    </figure>
  );
}

export function UiPreview() {
  return (
    <div className="preview">
      <p className="preview-banner">UI preview · SAMPLE DATA · development only · nothing here is read from or sent to Solana or Pollar</p>
      <div className="preview-grid">
        {STATES.map((state) => (
          <Frame key={state.title} title={state.title}>
            <LicenseCardView {...base} {...state.props} />
          </Frame>
        ))}
      </div>
    </div>
  );
}
