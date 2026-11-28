import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  GEOMETRY_ALGORITHM,
  MAX_FILE_BYTES,
  MAX_TRIANGLES,
  StlError,
  classifyMatch,
  fingerprintStl,
  type StlErrorCode,
} from './index.ts';

const FIXTURES = new URL('../../../fixtures/', import.meta.url);
const load = (name: string): Uint8Array => new Uint8Array(readFileSync(new URL(name, FIXTURES)));
const fingerprint = (name: string) => fingerprintStl(load(name));

interface Vector {
  rawSha256: string;
  geometryDigest: string;
  format: string;
  triangleCount: number;
  byteLength: number;
}
const vectors = JSON.parse(readFileSync(new URL('vectors.json', FIXTURES), 'utf8')) as {
  algorithm: string;
  files: Record<string, Vector>;
};

async function expectStlError(bytes: Uint8Array, code: StlErrorCode): Promise<void> {
  const error = await fingerprintStl(bytes).then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(StlError);
  expect((error as StlError).code).toBe(code);
}

/** Minimal valid binary STL with `count` copies of one triangle. */
function binaryStl(count: number, vertices = [0, 0, 0, 1, 0, 0, 0, 1, 0]): Uint8Array {
  const bytes = new Uint8Array(84 + count * 50);
  const view = new DataView(bytes.buffer);
  view.setUint32(80, count, true);
  for (let i = 0; i < count; i++) {
    vertices.forEach((v, k) => view.setFloat32(84 + i * 50 + 12 + k * 4, v, true));
  }
  return bytes;
}

const ascii = (text: string): Uint8Array => new TextEncoder().encode(text);
const FACET = `facet normal 0 0 1
  outer loop
    vertex 0 0 0
    vertex 1 0 0
    vertex 0 1 0
  endloop
endfacet
`;

describe('reference vectors', () => {
  it('uses the algorithm the vectors were recorded with', () => {
    expect(vectors.algorithm).toBe(GEOMETRY_ALGORITHM);
  });

  for (const [name, expected] of Object.entries(vectors.files)) {
    it(`reproduces ${name}`, async () => {
      const actual = await fingerprint(name);
      expect(actual.rawSha256).toBe(expected.rawSha256);
      expect(actual.geometryDigest).toBe(expected.geometryDigest);
      expect(actual.format).toBe(expected.format);
      expect(actual.triangleCount).toBe(expected.triangleCount);
      expect(actual.byteLength).toBe(expected.byteLength);
    });
  }
});

describe('G1: original, supported variants and near-identical control', () => {
  it('a) identifies the original file as an exact match', async () => {
    const registered = await fingerprint('bracket-original.stl');
    const candidate = await fingerprintStl(load('bracket-original.stl'));
    expect(classifyMatch(candidate, registered)).toBe('exact-file');
    expect(registered.format).toBe('binary');
    expect(registered.bounds.size).toEqual([100, 40, 5]);
  });

  it('b) matches the geometry of a scaled, translated and shuffled copy with a different SHA-256', async () => {
    const registered = await fingerprint('bracket-original.stl');
    const candidate = await fingerprint('bracket-transformed.stl');
    expect(candidate.rawSha256).not.toBe(registered.rawSha256);
    expect(candidate.geometryDigest).toBe(registered.geometryDigest);
    expect(classifyMatch(candidate, registered)).toBe('matching-geometry');
    // The copy is in different units and not at the origin.
    expect(candidate.bounds.size[0]).toBeCloseTo(100 / 25.4, 5);
    expect(candidate.bounds.min[0]).toBeCloseTo(4, 5);
  });

  it('b) matches a re-saved copy with reversed faces, rotated vertices and a new header', async () => {
    const registered = await fingerprint('bracket-original.stl');
    const candidate = await fingerprint('bracket-reordered.stl');
    expect(candidate.rawSha256).not.toBe(registered.rawSha256);
    expect(classifyMatch(candidate, registered)).toBe('matching-geometry');
  });

  it('b) matches the ASCII encoding of the same model', async () => {
    const registered = await fingerprint('bracket-original.stl');
    const candidate = await fingerprint('bracket-original-ascii.stl');
    expect(candidate.format).toBe('ascii');
    expect(candidate.rawSha256).not.toBe(registered.rawSha256);
    expect(classifyMatch(candidate, registered)).toBe('matching-geometry');
  });

  it('c) rejects the near-identical part (one hole moved 0.5 mm, same bounding box)', async () => {
    const registered = await fingerprint('bracket-original.stl');
    const candidate = await fingerprint('bracket-near-identical.stl');
    expect(candidate.bounds.size).toEqual(registered.bounds.size);
    expect(candidate.triangleCount).toBe(registered.triangleCount);
    expect(candidate.geometryDigest).not.toBe(registered.geometryDigest);
    expect(classifyMatch(candidate, registered)).toBe('no-match');
  });

  it('rejects a non-uniformly scaled copy', async () => {
    const registered = await fingerprint('bracket-original.stl');
    const candidate = await fingerprint('bracket-stretched.stl');
    expect(classifyMatch(candidate, registered)).toBe('no-match');
  });
});

describe('invalid and oversized input', () => {
  it('rejects an empty file', () => expectStlError(new Uint8Array(0), 'EMPTY'));

  it('rejects a file above the byte limit before parsing', () =>
    expectStlError(new Uint8Array(MAX_FILE_BYTES + 1), 'FILE_TOO_LARGE'));

  it('rejects a binary file above the triangle limit', () =>
    expectStlError(binaryStl(MAX_TRIANGLES + 1), 'TOO_MANY_TRIANGLES'));

  it('accepts a binary file exactly at the triangle limit', async () => {
    const result = await fingerprintStl(binaryStl(MAX_TRIANGLES));
    expect(result.triangleCount).toBe(MAX_TRIANGLES);
  });

  it('rejects a truncated binary file', () =>
    expectStlError(load('bracket-original.stl').slice(0, 5000), 'TRUNCATED'));

  it('rejects a binary file shorter than its header', () =>
    expectStlError(new Uint8Array(40).fill(1), 'TRUNCATED'));

  it('rejects a binary file with zero triangles', () => expectStlError(binaryStl(0), 'EMPTY'));

  it('rejects non-finite binary coordinates', () =>
    expectStlError(binaryStl(1, [0, 0, 0, NaN, 0, 0, 0, 1, 0]), 'NON_FINITE'));

  it('rejects a model with no spatial extent', () =>
    expectStlError(binaryStl(2, [1, 1, 1, 1, 1, 1, 1, 1, 1]), 'NO_SPATIAL_EXTENT'));

  it('reads a binary file whose header starts with "solid"', async () => {
    const bytes = binaryStl(1);
    bytes.set(new TextEncoder().encode('solid looks like ascii'), 0);
    expect((await fingerprintStl(bytes)).format).toBe('binary');
  });

  it('rejects a truncated ASCII file', () =>
    expectStlError(ascii(`solid part\n${FACET}`), 'TRUNCATED'));

  it('rejects an ASCII file cut inside a vertex', () =>
    expectStlError(ascii('solid part\nfacet normal 0 0 1\nouter loop\nvertex 0 0'), 'TRUNCATED'));

  it('rejects non-finite ASCII coordinates', () =>
    expectStlError(ascii(`solid part\n${FACET.replace('vertex 1 0 0', 'vertex nan 0 0')}endsolid part\n`), 'NON_FINITE'));

  it('rejects malformed ASCII coordinates', () =>
    expectStlError(ascii(`solid part\n${FACET.replace('vertex 1 0 0', 'vertex 1,5 0 0')}endsolid part\n`), 'MALFORMED'));

  it('rejects an ASCII file with no facets', () =>
    expectStlError(ascii('solid part\nendsolid part\n'), 'EMPTY'));

  it('rejects an ASCII file above the triangle limit while reading', () =>
    expectStlError(ascii(`solid big\n${FACET.repeat(MAX_TRIANGLES + 1)}endsolid big\n`), 'TOO_MANY_TRIANGLES'));

  it('rejects bytes that are not an STL', () =>
    expectStlError(new Uint8Array(200).fill(0xff), 'MALFORMED'));

  it('rejects a binary file with trailing bytes', () => {
    const bytes = new Uint8Array(84 + 50 + 7);
    bytes.set(binaryStl(1), 0);
    return expectStlError(bytes, 'MALFORMED');
  });
});
