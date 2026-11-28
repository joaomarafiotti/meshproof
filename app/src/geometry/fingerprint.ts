// MeshProof geometry fingerprint, version 1.
//
// Every convention below is part of the version. Changing any of them
// requires a new algorithm identifier.
//
//  1. Input: the three vertex positions of each triangle, as IEEE-754
//     binary32 values. Normals, headers and attribute bytes are ignored.
//  2. Bounding box per axis over all vertices. centre = (min + max) / 2 per
//     axis; extent = the largest of the three axis sizes (one divisor for all
//     axes, so only uniform scale is normalised).
//  3. Quantisation, in IEEE-754 binary64 and in this operation order:
//        q = floor(((v - centre) / extent) * GRID_SCALE + 0.5)
//     giving integers in [-GRID_SCALE / 2, GRID_SCALE / 2].
//  4. Inside each triangle the three quantised vertices are sorted
//     lexicographically by (x, y, z). Triangles are then sorted
//     lexicographically by their nine integers. Duplicates are preserved.
//  5. Serialisation: the ASCII bytes of GEOMETRY_ALGORITHM followed by "\n",
//     GRID_SCALE as u32 little-endian, the triangle count as u32
//     little-endian, then nine i32 little-endian per triangle.
//  6. Digest: SHA-256 of that byte string.

import { parseStl, StlError, type StlFormat } from './stl.ts';

export const GEOMETRY_ALGORITHM = 'meshproof-geometry-v1';
export const GEOMETRY_VERSION = 1;
export const GRID_SCALE = 100_000;

export interface StlFingerprint {
  algorithm: typeof GEOMETRY_ALGORITHM;
  /** SHA-256 of the original file bytes, lowercase hex. */
  rawSha256: string;
  /** SHA-256 of the canonical geometry serialisation, lowercase hex. */
  geometryDigest: string;
  format: StlFormat;
  triangleCount: number;
  byteLength: number;
  /** Bounding box in file units. STL does not record a physical unit. */
  bounds: {
    min: [number, number, number];
    max: [number, number, number];
    size: [number, number, number];
  };
}

export type MatchKind = 'exact-file' | 'matching-geometry' | 'no-match';

export async function fingerprintStl(bytes: Uint8Array): Promise<StlFingerprint> {
  return (await analyzeStl(bytes)).fingerprint;
}

export interface StlAnalysis {
  fingerprint: StlFingerprint;
  /** Vertex positions as read from the file, nine values per triangle. */
  positions: Float32Array;
}

/** Fingerprint plus the parsed positions, so a viewer need not parse again. */
export async function analyzeStl(bytes: Uint8Array): Promise<StlAnalysis> {
  const parsed = parseStl(bytes);
  const { positions, triangleCount } = parsed;

  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i++) {
    const axis = i % 3;
    const value = positions[i]!;
    if (value < min[axis]!) min[axis] = value;
    if (value > max[axis]!) max[axis] = value;
  }
  const size: [number, number, number] = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  const extent = Math.max(size[0], size[1], size[2]);
  if (!(extent > 0) || !Number.isFinite(extent)) {
    throw new StlError('NO_SPATIAL_EXTENT', 'The model has no spatial extent.');
  }
  const centre = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];

  const quantised = new Int32Array(positions.length);
  for (let i = 0; i < positions.length; i++) {
    const normalised = (positions[i]! - centre[i % 3]!) / extent;
    quantised[i] = Math.floor(normalised * GRID_SCALE + 0.5);
  }

  for (let t = 0; t < triangleCount; t++) {
    sortTriangleVertices(quantised, t * 9);
  }

  const order = new Uint32Array(triangleCount);
  for (let t = 0; t < triangleCount; t++) order[t] = t;
  order.sort((a, b) => {
    const oa = a * 9;
    const ob = b * 9;
    for (let k = 0; k < 9; k++) {
      const d = quantised[oa + k]! - quantised[ob + k]!;
      if (d !== 0) return d;
    }
    return 0;
  });

  const prefix = new TextEncoder().encode(`${GEOMETRY_ALGORITHM}\n`);
  const canonical = new Uint8Array(prefix.length + 8 + triangleCount * 36);
  canonical.set(prefix, 0);
  const view = new DataView(canonical.buffer);
  let offset = prefix.length;
  view.setUint32(offset, GRID_SCALE, true);
  view.setUint32(offset + 4, triangleCount, true);
  offset += 8;
  for (let t = 0; t < triangleCount; t++) {
    const base = order[t]! * 9;
    for (let k = 0; k < 9; k++) {
      view.setInt32(offset, quantised[base + k]!, true);
      offset += 4;
    }
  }

  const [rawSha256, geometryDigest] = await Promise.all([sha256Hex(bytes), sha256Hex(canonical)]);

  return {
    fingerprint: {
      algorithm: GEOMETRY_ALGORITHM,
      rawSha256,
      geometryDigest,
      format: parsed.format,
      triangleCount,
      byteLength: bytes.byteLength,
      bounds: { min, max, size },
    },
    positions,
  };
}

/** Exact file first, compatible geometry second. Never implies authorship. */
export function classifyMatch(
  candidate: Pick<StlFingerprint, 'rawSha256' | 'geometryDigest' | 'algorithm'>,
  registered: Pick<StlFingerprint, 'rawSha256' | 'geometryDigest' | 'algorithm'>,
): MatchKind {
  if (candidate.rawSha256 === registered.rawSha256) return 'exact-file';
  if (
    candidate.algorithm === registered.algorithm &&
    candidate.geometryDigest === registered.geometryDigest
  ) {
    return 'matching-geometry';
  }
  return 'no-match';
}

/** Sorts the three (x, y, z) vertices stored at `base` lexicographically. */
function sortTriangleVertices(q: Int32Array, base: number): void {
  const less = (a: number, b: number): boolean => {
    for (let k = 0; k < 3; k++) {
      const d = q[a + k]! - q[b + k]!;
      if (d !== 0) return d < 0;
    }
    return false;
  };
  const swap = (a: number, b: number): void => {
    for (let k = 0; k < 3; k++) {
      const tmp = q[a + k]!;
      q[a + k] = q[b + k]!;
      q[b + k] = tmp;
    }
  };
  const v0 = base;
  const v1 = base + 3;
  const v2 = base + 6;
  if (less(v1, v0)) swap(v0, v1);
  if (less(v2, v1)) swap(v1, v2);
  if (less(v1, v0)) swap(v0, v1);
}

async function sha256Hex(data: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', data as BufferSource);
  let hex = '';
  for (const byte of new Uint8Array(digest)) hex += byte.toString(16).padStart(2, '0');
  return hex;
}
