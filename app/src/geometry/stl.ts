// Strict STL reader for fingerprinting (binary and ASCII).
//
// This parser is independent from the viewer: it validates size and face
// count before allocating, and it only keeps vertex positions. Normals,
// headers and per-face attribute bytes are ignored.

/** Public input limits. Keep the file picker, parser and examples in sync. */
export const MAX_FILE_BYTES = 8 * 1024 * 1024; // 8 MiB
export const MAX_TRIANGLES = 50_000;

const BINARY_HEADER_BYTES = 80;
const BINARY_PREAMBLE_BYTES = BINARY_HEADER_BYTES + 4;
const BINARY_FACET_BYTES = 50;

export type StlErrorCode =
  | 'EMPTY'
  | 'FILE_TOO_LARGE'
  | 'TOO_MANY_TRIANGLES'
  | 'TRUNCATED'
  | 'MALFORMED'
  | 'NON_FINITE'
  | 'NO_SPATIAL_EXTENT';

export class StlError extends Error {
  readonly code: StlErrorCode;

  constructor(code: StlErrorCode, message: string) {
    super(message);
    this.name = 'StlError';
    this.code = code;
  }
}

export type StlFormat = 'binary' | 'ascii';

export interface ParsedStl {
  format: StlFormat;
  triangleCount: number;
  /**
   * Nine values per triangle (x, y, z for each of the three vertices), stored
   * as IEEE-754 binary32. ASCII coordinates are rounded to binary32 so that
   * equivalent binary and ASCII files yield identical positions.
   */
  positions: Float32Array;
}

export function parseStl(bytes: Uint8Array): ParsedStl {
  if (bytes.byteLength === 0) {
    throw new StlError('EMPTY', 'The file is empty.');
  }
  if (bytes.byteLength > MAX_FILE_BYTES) {
    throw new StlError(
      'FILE_TOO_LARGE',
      `The file is larger than the ${MAX_FILE_BYTES / (1024 * 1024)} MiB limit.`,
    );
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // A binary STL is recognised by its length matching the declared face
  // count. This holds even when the 80-byte header starts with "solid".
  if (bytes.byteLength >= BINARY_PREAMBLE_BYTES) {
    const declared = view.getUint32(BINARY_HEADER_BYTES, true);
    if (BINARY_PREAMBLE_BYTES + declared * BINARY_FACET_BYTES === bytes.byteLength) {
      return parseBinary(view, declared);
    }
  }

  if (startsWithSolid(bytes)) {
    return parseAscii(bytes);
  }

  if (bytes.byteLength < BINARY_PREAMBLE_BYTES) {
    throw new StlError('TRUNCATED', 'The file is shorter than a binary STL header.');
  }
  // Neither a consistent binary file nor ASCII. A plausible face count with
  // missing bytes is reported as truncation; anything else is not an STL.
  const declared = view.getUint32(BINARY_HEADER_BYTES, true);
  const expected = BINARY_PREAMBLE_BYTES + declared * BINARY_FACET_BYTES;
  if (declared > 0 && declared <= MAX_TRIANGLES && bytes.byteLength < expected) {
    throw new StlError(
      'TRUNCATED',
      `The file declares ${declared} triangles but ends after ${bytes.byteLength} of ${expected} bytes.`,
    );
  }
  throw new StlError(
    'MALFORMED',
    'The file is not a valid STL: its length does not match the declared triangle count.',
  );
}

function parseBinary(view: DataView, count: number): ParsedStl {
  if (count === 0) {
    throw new StlError('EMPTY', 'The file contains no triangles.');
  }
  if (count > MAX_TRIANGLES) {
    throw new StlError(
      'TOO_MANY_TRIANGLES',
      `The file has ${count} triangles; the limit is ${MAX_TRIANGLES}.`,
    );
  }

  const positions = new Float32Array(count * 9);
  let out = 0;
  for (let i = 0; i < count; i++) {
    // Skip the 12-byte normal; read 3 vertices; skip the 2-byte attribute.
    let offset = BINARY_PREAMBLE_BYTES + i * BINARY_FACET_BYTES + 12;
    for (let k = 0; k < 9; k++) {
      const value = view.getFloat32(offset, true);
      if (!Number.isFinite(value)) {
        throw new StlError('NON_FINITE', `Triangle ${i + 1} has a non-finite coordinate.`);
      }
      positions[out++] = value;
      offset += 4;
    }
  }
  return { format: 'binary', triangleCount: count, positions };
}

function startsWithSolid(bytes: Uint8Array): boolean {
  let i = 0;
  while (i < bytes.byteLength && isWhitespace(bytes[i]!)) i++;
  const word = 'solid';
  if (bytes.byteLength - i < word.length) return false;
  for (let k = 0; k < word.length; k++) {
    if ((bytes[i + k]! | 0x20) !== word.charCodeAt(k)) return false;
  }
  return true;
}

function isWhitespace(byte: number): boolean {
  return byte === 0x20 || (byte >= 0x09 && byte <= 0x0d);
}

const NUMBER_SYNTAX = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
const NON_FINITE_SYNTAX = /^[+-]?(?:nan|inf(?:inity)?)$/i;

function parseAscii(bytes: Uint8Array): ParsedStl {
  const text = new TextDecoder('utf-8').decode(bytes);
  const tokens = /\S+/g;

  const next = (): string | null => {
    const match = tokens.exec(text);
    return match ? match[0] : null;
  };
  const expectKeyword = (keyword: string): void => {
    const token = next();
    if (token === null) {
      throw new StlError('TRUNCATED', `The file ends where "${keyword}" was expected.`);
    }
    if (token.toLowerCase() !== keyword) {
      throw new StlError('MALFORMED', `Expected "${keyword}" but found "${clip(token)}".`);
    }
  };
  const expectCoordinate = (): number => {
    const token = next();
    if (token === null) {
      throw new StlError('TRUNCATED', 'The file ends in the middle of a vertex.');
    }
    if (NON_FINITE_SYNTAX.test(token)) {
      throw new StlError('NON_FINITE', `A vertex coordinate is not finite ("${clip(token)}").`);
    }
    if (!NUMBER_SYNTAX.test(token)) {
      throw new StlError('MALFORMED', `Expected a number but found "${clip(token)}".`);
    }
    const value = Math.fround(Number(token));
    if (!Number.isFinite(value)) {
      throw new StlError('NON_FINITE', `A vertex coordinate is out of range ("${clip(token)}").`);
    }
    return value;
  };

  const positions: number[] = [];
  let count = 0;

  expectKeyword('solid');
  let token = next();
  for (;;) {
    // Skip the free-form solid name until the first structural keyword.
    while (token !== null && !isKeyword(token, 'facet') && !isKeyword(token, 'endsolid')) {
      token = next();
    }
    // Facets of the current solid.
    while (token !== null && isKeyword(token, 'facet')) {
      if (count === MAX_TRIANGLES) {
        throw new StlError(
          'TOO_MANY_TRIANGLES',
          `The file has more than ${MAX_TRIANGLES} triangles.`,
        );
      }
      expectKeyword('normal');
      for (let k = 0; k < 3; k++) {
        if (next() === null) {
          throw new StlError('TRUNCATED', 'The file ends in the middle of a facet normal.');
        }
      }
      expectKeyword('outer');
      expectKeyword('loop');
      for (let v = 0; v < 3; v++) {
        expectKeyword('vertex');
        positions.push(expectCoordinate(), expectCoordinate(), expectCoordinate());
      }
      expectKeyword('endloop');
      expectKeyword('endfacet');
      count++;
      token = next();
    }
    if (token === null) {
      throw new StlError('TRUNCATED', 'The file ends before "endsolid".');
    }
    if (!isKeyword(token, 'endsolid')) {
      throw new StlError('MALFORMED', `Expected "facet" or "endsolid" but found "${clip(token)}".`);
    }
    // Skip the optional name after endsolid; another solid may follow.
    token = next();
    while (token !== null && !isKeyword(token, 'solid')) token = next();
    if (token === null) break;
    token = next();
  }

  if (count === 0) {
    throw new StlError('EMPTY', 'The file contains no triangles.');
  }
  return { format: 'ascii', triangleCount: count, positions: Float32Array.from(positions) };
}

function isKeyword(token: string, keyword: string): boolean {
  return token.length === keyword.length && token.toLowerCase() === keyword;
}

function clip(token: string): string {
  return token.length > 24 ? `${token.slice(0, 24)}…` : token;
}
