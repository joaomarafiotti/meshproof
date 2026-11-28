#!/usr/bin/env node
// Deterministic generator for the MeshProof demo fixtures.
//
// Produces an original part designed for this project ("MP-01 mounting
// bracket": a 100 x 40 x 5 mm plate with two different through-holes and a
// chamfered orientation corner) plus variants used to test the geometry
// fingerprint. It deliberately does NOT import the fingerprint code: fixtures
// must not depend on the algorithm under test.
//
// Usage: node scripts/generate-fixtures.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures');

// The part is modelled on a 0.001 mm grid.
const snap = (v) => Math.round(v * 1000) / 1000;

const THICKNESS = 5;
const SPLIT_X = 60; // internal seam between the two annular regions

// ---------------------------------------------------------------- 2D helpers

/** Points from a (inclusive) to b (exclusive), split into n equal segments. */
function edgePoints(a, b, n) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const t = i / n;
    pts.push([snap(a[0] + (b[0] - a[0]) * t), snap(a[1] + (b[1] - a[1]) * t)]);
  }
  return pts;
}

/** Closed CCW loop from corners; segs[i] subdivides corner i -> corner i+1. */
function loop(corners, segs) {
  const pts = [];
  for (let i = 0; i < corners.length; i++) {
    pts.push(...edgePoints(corners[i], corners[(i + 1) % corners.length], segs[i]));
  }
  return pts;
}

function circle([cx, cy], r, n) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (2 * Math.PI * i) / n;
    pts.push([snap(cx + r * Math.cos(a)), snap(cy + r * Math.sin(a))]);
  }
  return pts;
}

const signedArea2 = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);

function polygonArea(pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
}

/**
 * Triangulates the region between two CCW loops that are both star-shaped
 * around `center` by walking them in order of polar angle.
 */
function annulus(outer, inner, center) {
  const angle = ([x, y]) => {
    const a = Math.atan2(y - center[1], x - center[0]);
    return a < 0 ? a + 2 * Math.PI : a;
  };
  const rotateToMinAngle = (pts) => {
    let k = 0;
    for (let i = 1; i < pts.length; i++) if (angle(pts[i]) < angle(pts[k])) k = i;
    return pts.slice(k).concat(pts.slice(0, k));
  };
  const O = rotateToMinAngle(outer);
  const I = rotateToMinAngle(inner);
  const m = O.length;
  const n = I.length;
  const outerAngle = (i) => (i < m ? angle(O[i]) : angle(O[i - m]) + 2 * Math.PI);
  const innerAngle = (j) => (j < n ? angle(I[j]) : angle(I[j - n]) + 2 * Math.PI);

  const tris = [];
  let i = 0;
  let j = 0;
  while (i < m || j < n) {
    const advanceOuter = j >= n || (i < m && outerAngle(i + 1) <= innerAngle(j + 1));
    if (advanceOuter) {
      tris.push([O[i], O[(i + 1) % m], I[j % n]]);
      i++;
    } else {
      tris.push([O[i % m], I[(j + 1) % n], I[j]]);
      j++;
    }
  }

  let area = 0;
  for (const [a, b, c] of tris) {
    const s = signedArea2(a, b, c);
    if (!(s > 0)) throw new Error('annulus: degenerate or inverted triangle');
    area += s / 2;
  }
  const expected = polygonArea(outer) - polygonArea(inner);
  if (Math.abs(area - expected) > 1e-6) {
    throw new Error(`annulus: area mismatch ${area} vs ${expected}`);
  }
  return tris;
}

// ------------------------------------------------------------------ the part

/**
 * @param {{holeB?: [number, number], segmentsA?: number, segmentsB?: number}} [options]
 * @returns {number[][][]} triangles, each [[x,y,z],[x,y,z],[x,y,z]], outward winding
 */
function buildBracket({ holeB = [80, 14], segmentsA = 48, segmentsB = 32 } = {}) {
  const holeA = [28, 20];

  // Left region: chamfered corner at the top-left marks the orientation.
  const outerA = loop(
    [[0, 0], [SPLIT_X, 0], [SPLIT_X, 40], [10, 40], [0, 30]],
    [12, 8, 10, 2, 6],
  );
  const outerB = loop(
    [[SPLIT_X, 0], [100, 0], [100, 40], [SPLIT_X, 40]],
    [8, 8, 8, 8],
  );
  const innerA = circle(holeA, 6.5, segmentsA); // 13 mm clearance hole
  const innerB = circle(holeB, 3.2, segmentsB); // 6.4 mm clearance hole

  const top2d = [...annulus(outerA, innerA, holeA), ...annulus(outerB, innerB, holeB)];

  const tris = [];
  const at = (p, z) => [p[0], p[1], z];

  for (const [a, b, c] of top2d) {
    tris.push([at(a, THICKNESS), at(b, THICKNESS), at(c, THICKNESS)]);
    tris.push([at(a, 0), at(c, 0), at(b, 0)]);
  }

  const wall = (a, b) => {
    tris.push([at(a, 0), at(b, 0), at(b, THICKNESS)]);
    tris.push([at(a, 0), at(b, THICKNESS), at(a, THICKNESS)]);
  };
  for (const outer of [outerA, outerB]) {
    for (let i = 0; i < outer.length; i++) {
      const a = outer[i];
      const b = outer[(i + 1) % outer.length];
      if (a[0] === SPLIT_X && b[0] === SPLIT_X) continue; // internal seam, no wall
      wall(a, b);
    }
  }
  for (const inner of [innerA, innerB]) {
    for (let i = 0; i < inner.length; i++) {
      wall(inner[(i + 1) % inner.length], inner[i]); // faces into the hole
    }
  }

  assertClosedManifold(tris);
  return tris;
}

/** Every directed edge must appear once and be matched by its reverse. */
function assertClosedManifold(tris) {
  const key = (p) => p.join(',');
  const edges = new Map();
  for (const t of tris) {
    for (let i = 0; i < 3; i++) {
      const e = `${key(t[i])}|${key(t[(i + 1) % 3])}`;
      edges.set(e, (edges.get(e) ?? 0) + 1);
    }
  }
  for (const [e, count] of edges) {
    const [a, b] = e.split('|');
    if (count !== 1 || edges.get(`${b}|${a}`) !== 1) {
      throw new Error(`mesh is not a closed manifold at edge ${e}`);
    }
  }
}

// ----------------------------------------------------------------- variants

/** Small deterministic PRNG (mulberry32). */
function prng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(tris, seed) {
  const out = tris.slice();
  const rand = prng(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Cyclic rotation of the vertices inside each triangle; winding is preserved. */
const rotatedVertices = (tris) =>
  tris.map((t, i) => [t[i % 3], t[(i + 1) % 3], t[(i + 2) % 3]]);

const mapped = (tris, fn) => tris.map((t) => t.map(fn));

// ------------------------------------------------------------------ writers

function normalOf([a, b, c]) {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const len = Math.hypot(n[0], n[1], n[2]) || 1;
  return n.map((x) => x / len);
}

/** Coordinates as they are stored in a binary STL (IEEE-754 binary32). */
const asFloat32 = (tris) => mapped(tris, (p) => p.map(Math.fround));

function writeBinary(name, header, tris) {
  const f32 = asFloat32(tris);
  const buf = Buffer.alloc(84 + 50 * f32.length);
  buf.write(header.slice(0, 80), 0, 'ascii');
  buf.writeUInt32LE(f32.length, 80);
  let o = 84;
  for (const t of f32) {
    for (const x of normalOf(t)) o = buf.writeFloatLE(x, o);
    for (const p of t) for (const x of p) o = buf.writeFloatLE(x, o);
    o = buf.writeUInt16LE(0, o);
  }
  writeFileSync(join(OUT_DIR, name), buf);
  return { name, bytes: buf.length, triangles: f32.length };
}

function writeAscii(name, solidName, tris) {
  const f32 = asFloat32(tris);
  const num = (x) => String(Object.is(x, -0) ? 0 : x);
  const lines = [`solid ${solidName}`];
  for (const t of f32) {
    lines.push(`  facet normal ${normalOf(t).map((x) => num(Math.fround(x))).join(' ')}`);
    lines.push('    outer loop');
    for (const p of t) lines.push(`      vertex ${p.map(num).join(' ')}`);
    lines.push('    endloop');
    lines.push('  endfacet');
  }
  lines.push(`endsolid ${solidName}`, '');
  const text = lines.join('\n');
  writeFileSync(join(OUT_DIR, name), text, 'ascii');
  return { name, bytes: Buffer.byteLength(text), triangles: f32.length };
}

// --------------------------------------------------------------------- main

mkdirSync(OUT_DIR, { recursive: true });

const original = buildBracket();
const INCH = 1 / 25.4;

const written = [
  writeBinary('bracket-original.stl', 'MeshProof MP-01 mounting bracket | original | units: mm', original),

  // Same triangles and order, ASCII encoding.
  writeAscii('bracket-original-ascii.stl', 'meshproof_mp01_bracket', original),

  // Same coordinates; faces reversed, vertices rotated inside each face, new header.
  writeBinary(
    'bracket-reordered.stl',
    're-saved copy with a different header and face order',
    rotatedVertices(original.slice().reverse()),
  ),

  // Supported transformation: mm -> inch (uniform scale), translation, shuffle.
  writeBinary(
    'bracket-transformed.stl',
    'exported by another tool | units: inch | moved on the build plate',
    rotatedVertices(
      shuffled(
        mapped(original, ([x, y, z]) => [x * INCH + 4, y * INCH - 2.5, z * INCH + 1.25]),
        0x4d455348,
      ),
    ),
  ),

  // Control that must be rejected: small hole moved 0.5 mm, same bounding box.
  writeBinary(
    'bracket-near-identical.stl',
    'MeshProof MP-01 look-alike | small hole shifted 0.5 mm',
    buildBracket({ holeB: [80.5, 14] }),
  ),

  // Control that must be rejected: non-uniform scale (x stretched by 10%).
  writeBinary(
    'bracket-stretched.stl',
    'MeshProof MP-01 stretched 10% along x',
    mapped(original, ([x, y, z]) => [x * 1.1, y, z]),
  ),

  // Same design re-tessellated with more segments per hole (observation only).
  writeBinary(
    'bracket-remeshed.stl',
    'MeshProof MP-01 re-tessellated (64/48 segments per hole)',
    buildBracket({ segmentsA: 64, segmentsB: 48 }),
  ),
];

for (const f of written) {
  console.log(`${f.name.padEnd(30)} ${String(f.triangles).padStart(5)} triangles ${String(f.bytes).padStart(7)} bytes`);
}
