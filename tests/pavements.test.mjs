// npm test   No pavement, square or road may be so steep that it looks like a cliff: in the city centre and in every tile of the north.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { pieces, png } from './world.mjs';
const STEEP = .12, NEVER = .15, SPARE = 40;                    // 12 % is as steep as a hard street climb; a few square metres in the whole centre may reach 15 %
const lawn = png('data/lawn.png'), soft = (x, z) => lawn.d[Math.floor(z + 600) * lawn.w + Math.floor(x + 720)] > 127;     // lawns that are fenced off count as shut ground in the mask, but they may be banks
const NAME = ['shut ground', 'road', 'paving', 'grass', 'steps', 'water'], kindOf = (P, x, z, raised) => { const k = P.kind(x, z); return raised ? k === 1 ? 2 : k : 1; };
/** Every triangle of ground that is drawn, whether one can ride there or not: [slope, m2, x, z, kind] */
export function* triangles(P) {
  const { x, z, cl, ix } = P.mesh;
  for (let t = 0; t < ix.length; t += 3) {
    const a = ix[t], b = ix[t + 1], c = ix[t + 2], ux = x[b] - x[a], uz = z[b] - z[a], vx = x[c] - x[a], vz = z[c] - z[a], A = ux * vz - uz * vx, area = Math.abs(A) / 2; if (area < .05) continue;
    const g = P.ground(x[a], z[a]), u = P.ground(x[b], z[b]) - g, v = P.ground(x[c], z[c]) - g, X = (x[a] + x[b] + x[c]) / 3, Z = (z[a] + z[b] + z[c]) / 3;
    yield [Math.hypot((u * vz - v * uz) / A, (v * ux - u * vx) / A), area, X, Z, kindOf(P, X, Z, cl[a])];
  }
}
// in the north `hard` says a metre at a time what is paved; slivers under half a square metre that nobody can reach, between a wall and a lawn, do not count
export const steep = (P, over = STEEP) => [...triangles(P)].filter(q => q[0] > over && q[4] !== 3 && q[4] !== 5 && !(P.name === 'centre' && (q[4] === 0 || q[4] === 4) && soft(q[2], q[3])) && !(P.hard && q[4] === 0 && q[1] < .5) && !(P.hard && P.hard[Math.floor(q[3] - P.z0) * 240 + Math.floor(q[2] - P.x0)] !== 1 && q[4] !== 1));
const tell = L => L.sort((a, b) => b[0] - a[0]).slice(0, 12).map(q => `\n  ${(q[0] * 100).toFixed(0)} % ${NAME[q[4]]} at x ${q[2].toFixed(0)}, z ${q[3].toFixed(0)} (${q[1].toFixed(1)} m2)`).join('');
const all = [...pieces()], [centre, ...north] = all;
for (const P of [centre]) {
  test(P.name + ': no drawn pavement or road is a cliff', () => { const L = steep(P), m2 = L.reduce((s, q) => s + q[1], 0); assert.ok(!L.some(q => q[0] > NEVER), 'steeper than 15 %:' + tell(L)); assert.ok(m2 < SPARE, `${m2.toFixed(0)} m2 steeper than 12 %:` + tell(L)); });
}
if (north.length) test(`the north, ${north.length} tiles: no drawn pavement or road is a cliff`, () => { const L = north.flatMap(P => steep(P)), m2 = L.reduce((s, q) => s + q[1], 0); assert.ok(!L.some(q => q[0] > NEVER), 'steeper than 15 %:' + tell(L)); assert.ok(m2 < SPARE * 5, `${m2.toFixed(0)} m2 steeper than 12 %:` + tell(L)); });
test('where one can ride or walk, every half metre: no step up of more than 15 cm in a metre', () => {
  const bad = []; for (const P of all) { const { w, h, d } = P.mask; for (let j = 0; j < h - 2; j += 2) for (let i = 0; i < w - 2; i += 2) { const k = d[j * w + i]; if (k !== 1 && k !== 2) continue; const x = P.x0 + i / 2 + .25, z = P.z0 + j / 2 + .25, g = P.ground(x, z); for (const [a, b] of [[1, 0], [0, 1]]) { const q = d[(j + 2 * b) * w + i + 2 * a]; if (q !== 1 && q !== 2) continue; const s = Math.abs(P.ground(x + a, z + b) - g); if (s > .15) bad.push([s, 1, x, z, k]); } } }
  assert.ok(bad.length < 12, bad.length + ' places:' + tell(bad));
});
test('real steps: only in Victoria Square, and no steeper than a staircase', () => {
  const T = JSON.parse(fs.readFileSync('public/world/steps.json')); assert.ok(T.length > 600); for (let i = 0; i < T.length; i += 6) { const p = [0, 2, 4].map(q => [T[i + q] / 50 + centre.x0, T[i + q + 1] / 50 + centre.z0]), [a, b, c] = p; for (const [x, z] of p) assert.ok(x > -196 && x < -104 && z > 48 && z < 136, `steps at ${x}, ${z}`);
    const ux = b[0] - a[0], uz = b[1] - a[1], vx = c[0] - a[0], vz = c[1] - a[1], A = ux * vz - uz * vx; if (Math.abs(A) < .04) continue; const g = centre.ground(...a), u = centre.ground(...b) - g, v = centre.ground(...c) - g; assert.ok(Math.hypot((u * vz - v * uz) / A, (v * ux - u * vx) / A) < .62, `too steep for steps at ${a}`); }
});
test('tiles meet: no ledge where two pieces of the map join', () => {
  const at = new Map(north.map(P => [P.name, P])); let n = 0; for (const P of north) for (const [dx, dz] of [[240, 0], [0, 240]]) { const Q = north.find(q => q.x0 === P.x0 + dx && q.z0 === P.z0 + dz); if (!Q) continue; for (let s = 0; s <= 240; s += 3) { const x = P.x0 + (dx || s), z = P.z0 + (dz || s); n++; assert.ok(Math.abs(P.ground(x, z) - Q.ground(x, z)) < .02, `ledge between ${P.name} and ${Q.name} at ${x}, ${z}`); } }
  for (const P of north) for (let s = 0; s <= 240; s += 3) for (const [x, z] of [[P.x0 + s, P.z0 + 240], [P.x0, P.z0 + s]]) if (x >= -720 && x <= 720 && z >= -600 && z <= 600 && (z === -600 || x === 720)) { n++; assert.ok(Math.abs(P.ground(x, z) - centre.ground(x, z)) < .03, `ledge between the centre and ${P.name} at ${x}, ${z}`); }
});
test('the test itself: a pavement tilted on purpose is caught', () => {
  const i = 300, j = 120, { mesh: { x, z, cl, ix } } = centre; let t = 0; while (!(cl[ix[t]] && centre.kind(x[ix[t]], z[ix[t]]) === 2)) t += 3; const X = x[ix[t]], Z = z[ix[t]], k = Math.round((Z - centre.z0) / 3) * (centre.nx + 1) + Math.round((X - centre.x0) / 3), was = centre.H[k], before = steep(centre).length;
  centre.H[k] += 1.2; const after = steep(centre).length; centre.H[k] = was; assert.ok(after > before, 'a 1.2 m bump in a pavement went unnoticed');
});
// locks, weirs and the banks of narrow canals (a height every 3 m) keep some of it from being level
if (north.length) test('water lies flat', () => { let n = 0, bad = 0; for (const P of north) for (let j = 4; j < 476; j += 4) for (let i = 4; i < 476; i += 4) { const w = [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].every(([a, b]) => P.mask.d[(j + b) * 480 + i + a] === 5); if (!w) continue; const x = P.x0 + i / 2, z = P.z0 + j / 2; n++; if (Math.hypot(P.ground(x + 1, z) - P.ground(x - 1, z), P.ground(x, z + 1) - P.ground(x, z - 1)) / 2 > .08) bad++; } assert.ok(bad / n < .14, `${(bad / n * 100).toFixed(1)} % of the water slopes by more than 8 %`); });
