// Demonstration data that is not stored on-chain: example files, display
// names for known designs and the license texts shipped with the app.
// Everything here is checked against on-chain values before it is shown as
// matching (digests for models, SHA-256 for terms).
import originalUrl from '../../fixtures/bracket-original.stl?url';
import transformedUrl from '../../fixtures/bracket-transformed.stl?url';
import lookAlikeUrl from '../../fixtures/bracket-near-identical.stl?url';

export interface Sample {
  id: string;
  label: string;
  /** One line under the label: what this example is. */
  caption: string;
  fileName: string;
  /** Plain explanation shown next to the result for this example. */
  note: string;
  url: string;
}

/** Example files created for this project. The first one loads on arrival. */
export const SAMPLES: Sample[] = [
  {
    id: 'original',
    label: 'Registered file',
    caption: 'Designer’s original',
    fileName: 'bracket-original.stl',
    note: 'The file the designer registered.',
    url: originalUrl,
  },
  {
    id: 'transformed',
    label: 'Re-exported copy',
    caption: 'Same part, new file',
    fileName: 'bracket-transformed.stl',
    note: 'Every byte changed; the shape did not.',
    url: transformedUrl,
  },
  {
    id: 'look-alike',
    label: 'Look-alike',
    caption: 'Hole moved 0.5 mm',
    fileName: 'bracket-near-identical.stl',
    note: 'One mounting hole moved 0.5 mm, so the fingerprint is different.',
    url: lookAlikeUrl,
  },
];

export interface KnownModel {
  name: string;
  note: string;
}

/** Display names keyed by the `meshproof-geometry-v1` digest. */
export const KNOWN_MODELS: Record<string, KnownModel> = {
  '08f2dde002ef55437422f34ad1ccf44c12a85bb795b7645f07db109200aa9d8d': {
    name: 'MP-01 mounting bracket',
    note: 'Example part created for the MeshProof demo.',
  },
};

export interface TermsDocument {
  title: string;
  summary: string;
  /** Short reading of the text: what the holder may and may not do. */
  highlights: { allowed: boolean; text: string }[];
  url: string;
}

/** License texts shipped with the app, keyed by their SHA-256. */
export const TERMS: Record<string, TermsDocument> = {
  df16a84528dd0cdea35b3d952c6213f79370be87bb97bc3ee5dffb5c009885ba: {
    title: 'MeshProof Print License',
    summary:
      'Non-exclusive permission for the holder to make and sell physical prints of this design version. Redistributing the digital file is not included.',
    highlights: [
      { allowed: true, text: 'Make and sell physical prints of this design version' },
      { allowed: true, text: 'Any quantity · non-exclusive · tied to one wallet' },
      { allowed: false, text: 'Redistributing or selling the digital file' },
    ],
    url: `${import.meta.env.BASE_URL}terms/meshproof-print-license-v1.txt`,
  },
};

/**
 * Engineering test registrations made by this project's own development
 * wallet while proving the deployment and the payment flow. They carry
 * placeholder terms and are left out of file identification. They remain
 * readable on-chain and by direct receipt link.
 */
export const HIDDEN_TEST_OFFERS = new Set<string>([
  'HuysgJiABUSNM9fvNxQ7n5nMxUvwdjwmwmcaL3ZVmxqD', // d1-smoke-1
  'EjfFkyaXqX8DKtj5miHpJn15EygbZekz9UocGC1VgY2Z', // pollar-proof-1
]);

/** Labels for wallets used in the demonstration. */
export const KNOWN_WALLETS: Record<string, string> = {
  D8xBRDh2su6tZgB6jSpeezW2boEyNRes4mBvBhmkWvA: 'Demo designer',
};

/**
 * Fee payer observed in every payment this project sent through the Pollar
 * SDK in Test mode. A deposit whose fee was paid by one of these wallets is
 * labelled "paid through Pollar" on receipts; any other deposit is not.
 */
export const POLLAR_FEE_PAYERS = new Set<string>(['3Ge1hbRke3qr6zo5JhZALwGRUR1mVDUr185QavaFAHmF']);

/** True when a transaction's fee payer is one of the observed Pollar wallets. */
export const isPollarFeePayer = (feePayer: string | null): boolean => feePayer !== null && POLLAR_FEE_PAYERS.has(feePayer);

export const REPOSITORY_URL = 'https://github.com/joaomarafiotti/meshproof';
