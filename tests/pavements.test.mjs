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
  for (const P of north) for (let s = 0; s <= 240; s += 3) for (const [x, z] of [[P.x0 + s, P.z0 + 240], [P.x0, P.z0 + s]]) if (x >= -720 && x <= 720 && z >= -600 && z <= 600 && (Math.abs(z) === 600 || Math.abs(x) === 720)) { n++; assert.ok(Math.abs(P.ground(x, z) - centre.ground(x, z)) < .03, `ledge between the centre and ${P.name} at ${x}, ${z}`); }
});
test('the test itself: a pavement tilted on purpose is caught', () => {
  const i = 300, j = 120, { mesh: { x, z, cl, ix } } = centre; let t = 0; while (!(cl[ix[t]] && centre.kind(x[ix[t]], z[ix[t]]) === 2)) t += 3; const X = x[ix[t]], Z = z[ix[t]], k = Math.round((Z - centre.z0) / 3) * (centre.nx + 1) + Math.round((X - centre.x0) / 3), was = centre.H[k], before = steep(centre).length;
  centre.H[k] += 1.2; const after = steep(centre).length; centre.H[k] = was; assert.ok(after > before, 'a 1.2 m bump in a pavement went unnoticed');
});
const tileAt = new Map(north.map(P => [P.x0 + ',' + P.z0, P])), pieceAt = (x, z) => x >= -720 && x < 720 && z >= -600 && z < 600 ? centre : tileAt.get(-720 + Math.floor((x + 720) / 240) * 240 + ',' + (-600 + Math.floor((z + 600) / 240) * 240));
const list = L => L.sort((a, b) => b[0] - a[0]).filter((q, i, A) => A.findIndex(o => Math.hypot(o[1] - q[1], o[2] - q[2]) < 25) === i).slice(0, 12).map(q => `\n  ${q[0].toFixed(2)} at x ${q[1].toFixed(0)}, z ${q[2].toFixed(0)}`).join('');
// Heights stand every 3 m, so water is level only if every square it touches is. The pipeline gives each canal one height from lock to lock (a lock is full), each lake one, and rivers a height that only falls;
// where a street, a path or a lower stretch of canal needs another height within those 3 m, the strip between is bank or wall and not water. That turns 3 % of the mapped water (10,909 of 336,127 m2) into wall or bank; with locks at their true width the tiles now draw 126,986 m2 of water, before 143,054,
// most of it at the lower gates of locks and at the foot of road bridges: there a sloping wall 3 to 6 m long stands where really a gate or an abutment is upright. Before, a towpath and its canal shared a square and
// the water was pulled up with the path: 12.9 % sloped. What still does (1 of 24,227 places) is a corner by a path near x 1930, z -3278. Streams narrower than 3 m are too thin for this test; they may fall by up to 12 %.
if (north.length) test('water lies flat', () => { let n = 0, bad = 0; for (const P of north) for (let j = 4; j < 476; j += 4) for (let i = 4; i < 476; i += 4) { const w = [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].every(([a, b]) => P.mask.d[(j + b) * 480 + i + a] === 5); if (!w) continue; const x = P.x0 + i / 2, z = P.z0 + j / 2; n++; if (Math.hypot(P.ground(x + 1, z) - P.ground(x - 1, z), P.ground(x, z + 1) - P.ground(x, z - 1)) / 2 > .08) bad++; } assert.ok(n > 15000, `only ${n} places with water`); assert.ok(bad / n < .005, `${(bad / n * 100).toFixed(2)} % of the water slopes by more than 8 %`); });
// Level water is easy if one leaves the water out: these canals, pools and rivers must be there, wet from bank to bank in the middle
if (north.length) test('the water is still there', () => { const gone = [['Aston top pound', 333, -883], ['Digbeth Branch', 977, -817], ['below Ashted Tunnel', 1178, -512], ['Aston, between locks 3 and 4', 937, -1229], ['between 4 and 5', 983, -1289], ['between 6 and 7', 1097, -1440], ['between 8 and 9', 1365, -1790], ['between 9 and 10', 1662, -2137], ['between 10 and 11', 1888, -2392], ['below lock 11', 2282, -2887], ['Salford Junction', 2745, -3136], ['Tame Valley Canal by the motorway', 2598, -3237], ['Tame Valley Canal', 2366, -3414], ['Tame Valley Canal by the works', 2095, -3620], ['Grand Union Canal', 2829, -2957], ['River Tame', 2620, -3150], ['Aston Reservoir', 2258, -3150]].filter(([, x, z]) => { for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) { const P = pieceAt(x + a, z + b); if (P?.kind(x + a, z + b) === 5 && P.kind(x + a + 1, z + b) === 5 && P.kind(x + a, z + b + 1) === 5) return false; } return true; }); assert.deepEqual(gone, []); });
// 57 m2 do, by 20 to 23 cm (60 m2, up to 28 cm, before the water was levelled)
if (north.length) test('hardly any street or path lies lower than the water beside it', () => {
  const bad = []; for (const P of north) for (let j = 1; j < 480; j += 2) for (let i = 1; i < 480; i += 2) { const k = P.mask.d[j * 480 + i]; if (k !== 1 && k !== 2) continue; const x = P.x0 + i / 2 + .25, z = P.z0 + j / 2 + .25, y = P.ground(x, z); for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [0, -2], [1.4, 1.4], [1.4, -1.4], [-1.4, 1.4], [-1.4, -1.4]]) { const Q = pieceAt(x + a, z + b); if (Q?.kind(x + a, z + b) === 5 && Q.ground(x + a, z + b) - y > .2) { bad.push([Q.ground(x + a, z + b) - y, x, z]); break; } } }
  assert.ok(bad.length < 65, `${bad.length} m2 of paving more than 20 cm below water 2 m away:` + list(bad));
});
// At 18 m/s (40 mph) a wheel leaves the ground when the slope drops away by g * 4 m / v^2 = 0.12 within 4 m, and a dip that sharp bottoms the bike out. Taken along the middle of every street, a metre at a time, 4 m back and 4 m ahead, where the street runs straight on (nobody takes a corner at that speed); motorways are decks and not land
// 7 places are left of 86, the worst 0.15 at x 4827, z -9044: hollows where a round bottom would need more than the 8 % a street may have beside it
if (north.length) test('hardly a bump or dip in a street would throw a bike at 18 m/s', () => {
  const bad = []; let n = 0, last = 0; for (const P of north) for (const [, cls, , , l] of P.roads) { if (cls === 5) continue; const p = []; for (let k = 0; k + 3 < l.length; k += 2) { const L = Math.hypot(l[k + 2] - l[k], l[k + 3] - l[k + 1]); for (let s = 0; s < L; s++) p.push([P.x0 + l[k] + (l[k + 2] - l[k]) * s / L, P.z0 + l[k + 1] + (l[k + 3] - l[k + 1]) * s / L]); }
    const y = p.map(([x, z]) => pieceAt(x, z)?.ground(x, z) ?? NaN); for (let k = 4; k + 4 < p.length; k++) { const a = Math.hypot(p[k][0] - p[k - 4][0], p[k][1] - p[k - 4][1]), b = Math.hypot(p[k + 4][0] - p[k][0], p[k + 4][1] - p[k][1]); if (Math.hypot(p[k + 4][0] - p[k - 4][0], p[k + 4][1] - p[k - 4][1]) < 7.8 || pieceAt(...p[k])?.kind(...p[k]) !== 1) continue; n++; const d = Math.abs((y[k + 4] - y[k]) / b - (y[k] - y[k - 4]) / a); if (d > .12) bad.push([d, ...p[k]]); } }
  assert.ok(n > 100000, n + ' metres of street'); const spots = []; for (const q of bad.sort((a, b) => b[0] - a[0])) if (!spots.some(o => Math.hypot(o[1] - q[1], o[2] - q[2]) < 40)) spots.push(q);   // one hump counts once, however many streets and metres of it are measured
  assert.ok(spots.length <= 5 && spots.every(q => q[0] < .17), `${spots.length} places in ${n} m:` + list(spots));
});
