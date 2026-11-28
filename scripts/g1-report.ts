// Prints the real hashes and fingerprints of every fixture and how each one
// classifies against the registered original.
//
//   node scripts/g1-report.ts            print the report
//   node scripts/g1-report.ts --write    also rewrite fixtures/vectors.json
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { GEOMETRY_ALGORITHM, GRID_SCALE, classifyMatch, fingerprintStl } from '../app/src/geometry/index.ts';

const FIXTURES = new URL('../fixtures/', import.meta.url);
const REFERENCE = 'bracket-original.stl';

const load = (name: string): Uint8Array => new Uint8Array(readFileSync(new URL(name, FIXTURES)));
const names = readdirSync(FIXTURES).filter((n) => n.endsWith('.stl')).sort();

const reference = await fingerprintStl(load(REFERENCE));
const files: Record<string, object> = {};

console.log(`algorithm: ${GEOMETRY_ALGORITHM} (grid scale ${GRID_SCALE})`);
console.log(`reference: ${REFERENCE}\n`);

for (const name of names) {
  const fp = await fingerprintStl(load(name));
  files[name] = {
    rawSha256: fp.rawSha256,
    geometryDigest: fp.geometryDigest,
    format: fp.format,
    triangleCount: fp.triangleCount,
    byteLength: fp.byteLength,
  };
  console.log(name);
  console.log(`  format / triangles / bytes : ${fp.format} / ${fp.triangleCount} / ${fp.byteLength}`);
  console.log(`  size (file units)          : ${fp.bounds.size.map((v) => Number(v.toFixed(4))).join(' x ')}`);
  console.log(`  raw SHA-256                : ${fp.rawSha256}`);
  console.log(`  geometry digest            : ${fp.geometryDigest}`);
  console.log(`  vs reference               : ${classifyMatch(fp, reference)}\n`);
}

// Observation: how far can a copy be moved before binary32 rounding in the
// file itself changes the quantised geometry? Not an assertion, a measurement.
console.log('precision observation (reference translated along x, stored as binary32):');
const original = load(REFERENCE);
for (const offset of [100, 1_000, 10_000, 100_000]) {
  const moved = original.slice();
  const view = new DataView(moved.buffer);
  const count = view.getUint32(80, true);
  for (let i = 0; i < count; i++) {
    for (let v = 0; v < 3; v++) {
      const at = 84 + i * 50 + 12 + v * 12;
      view.setFloat32(at, view.getFloat32(at, true) + offset, true);
    }
  }
  const fp = await fingerprintStl(moved);
  console.log(`  +${String(offset).padEnd(7)} file units -> ${classifyMatch(fp, reference)}`);
}

// Observation: the demo part sits on a 0.001 mm grid at 100 mm, so every
// coordinate lands in the middle of a quantisation cell. A model with
// arbitrary coordinates has values near cell boundaries, where binary32
// rounding after a transformation can change the digest. Measure it: stretch
// the reference by a different arbitrary factor per axis (a uniform factor
// would be normalised away) to get an off-grid "registered" model, then apply
// the same mm -> inch + translation used for bracket-transformed.stl.
const mapVertices = (
  source: Uint8Array,
  fn: (value: number, axis: number) => number,
): Uint8Array => {
  const out = source.slice();
  const view = new DataView(out.buffer);
  const count = view.getUint32(80, true);
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 9; k++) {
      const at = 84 + i * 50 + 12 + k * 4;
      view.setFloat32(at, fn(view.getFloat32(at, true), k % 3), true);
    }
  }
  return out;
};
const INCH = 1 / 25.4;
const SHIFT = [4, -2.5, 1.25];
console.log('\noff-grid observation (reference stretched per axis, then mm -> inch + translation):');
let offGridMatches = 0;
const stretches = [
  [1.0737, 0.9113, 1.2345],
  [0.737, 1.7, 2.2931],
  [1.3171, 1.0457, 0.8329],
  [0.6113, 0.9871, 1.4449],
  [1.9093, 1.1237, 0.7919],
  [1.0291, 1.3333, 1.6181],
  [0.8647, 0.7213, 1.1069],
  [1.2501, 0.5557, 0.9433],
];
for (const stretch of stretches) {
  const registered = mapVertices(original, (v, axis) => v * stretch[axis]!);
  const candidate = mapVertices(registered, (v, axis) => v * INCH + SHIFT[axis]!);
  const result = classifyMatch(await fingerprintStl(candidate), await fingerprintStl(registered));
  if (result === 'matching-geometry') offGridMatches++;
  console.log(`  stretch ${stretch.join(' / ').padEnd(26)} -> ${result}`);
}
console.log(`  ${offGridMatches} of ${stretches.length} off-grid cases matched`);

// Timing of the default example on this machine (Node, not a browser).
const runs: number[] = [];
for (let i = 0; i < 20; i++) {
  const start = performance.now();
  await fingerprintStl(original);
  runs.push(performance.now() - start);
}
runs.sort((a, b) => a - b);
console.log(
  `\ntiming for ${REFERENCE}, 20 runs in Node ${process.version}: ` +
    `median ${runs[10]!.toFixed(2)} ms, max ${runs[19]!.toFixed(2)} ms`,
);

if (process.argv.includes('--write')) {
  const body = { algorithm: GEOMETRY_ALGORITHM, gridScale: GRID_SCALE, reference: REFERENCE, files };
  writeFileSync(new URL('vectors.json', FIXTURES), `${JSON.stringify(body, null, 2)}\n`);
  console.log('\nwrote fixtures/vectors.json');
}
