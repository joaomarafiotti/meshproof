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
  fileName: string;
  description: string;
  url: string;
}

/** Example files created for this project. The first one loads on arrival. */
export const SAMPLES: Sample[] = [
  {
    id: 'original',
    label: 'Registered file',
    fileName: 'bracket-original.stl',
    description: 'The exact file the designer registered.',
    url: originalUrl,
  },
  {
    id: 'transformed',
    label: 'Re-exported copy',
    fileName: 'bracket-transformed.stl',
    description: 'Same part converted to inches, moved and re-ordered. Different file hash.',
    url: transformedUrl,
  },
  {
    id: 'look-alike',
    label: 'Look-alike',
    fileName: 'bracket-near-identical.stl',
    description: 'One mounting hole moved by 0.5 mm. Same size, same triangle count.',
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
  url: string;
}

/** License texts shipped with the app, keyed by their SHA-256. */
export const TERMS: Record<string, TermsDocument> = {
  df16a84528dd0cdea35b3d952c6213f79370be87bb97bc3ee5dffb5c009885ba: {
    title: 'MeshProof Print License',
    summary:
      'Non-exclusive permission for the holder to make and sell physical prints of this design version. Redistributing the digital file is not included.',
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
  D8xBRDh2su6tZgB6jSpeezW2boEyNRes4mBvBhmkWvA: 'Demo designer wallet',
};

export const REPOSITORY_URL = 'https://github.com/joaomarafiotti/meshproof';
