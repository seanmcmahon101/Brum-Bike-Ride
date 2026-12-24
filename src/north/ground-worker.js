// Fetches one tile of the north and does everything that takes long, away from the main thread: unzip, pictures, the ground mesh in two sizes, kerbs, and the items for the kits. See dev/NORTH-DATA.md.
import { kerbChains, smoothEdge, kerbMeshes } from '../kerbs.js';
import { KERB, laid } from '../world.js';
import { marks } from './marks.js';
const T = 240, N = 80, ROW = N + 1, SIDE = 480, HEAL = 120, SKIRT = 3;
let rim, base;                                                              // rim: heights of the centre's edge, { x0, z0, x1, z1, n, s, w, e } with a value every 3 m

/** Any tile height file and the centre were rounded differently: near the centre the tile gives way, over 120 m, so that nobody rides over a step. */
function heal(H, X, Z) {
  const { x0, z0, x1, z1 } = rim, cl = (v, a, b) => v < a ? a : v > b ? b : v; if (X > x1 || X + T < x0 || Z > z1 || Z + T < z0) return 0;
  const edge = (x, z) => z <= z0 ? rim.n[(x - x0) / 3] : z >= z1 ? rim.s[(x - x0) / 3] : x <= x0 ? rim.w[(z - z0) / 3] : rim.e[(z - z0) / 3], old = H.slice(); let worst = 0;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const x = X + i * 3, z = Z + j * 3, a = cl(x, x0, x1), b = cl(z, z0, z1), d = Math.hypot(x - a, z - b) / HEAL; if (d >= 1) continue; const off = edge(a, b) - old[(b - Z) / 3 * ROW + (a - X) / 3]; worst = Math.max(worst, Math.abs(off)); H[j * ROW + i] += off * (1 - d * d * (3 - 2 * d)); }
  return worst;
}
const grid = H => (x, z) => { let a = x / 3, b = z / 3; a = a < 0 ? 0 : a > N - 1e-4 ? N - 1e-4 : a; b = b < 0 ? 0 : b > N - 1e-4 ? N - 1e-4 : b; const i = a | 0, j = b | 0, u = a - i, v = b - j, k = j * ROW + i, p = H[k], q = H[k + 1], r = H[k + ROW], s = H[k + ROW + 1]; return u > v ? p + u * (q - p) + v * (s - q) : p + v * (r - p) + u * (s - r); };

/** The kerb finder takes the cut at the tile's border for a kerb: break the chains there. */
function trim(edge, qx, qz) {
  const M = T * 50, rand = (a, b) => qx[a] === qx[b] && (qx[a] === 0 || qx[a] === M) || qz[a] === qz[b] && (qz[a] === 0 || qz[a] === M), out = [];
  for (const { v, loop } of edge.chains) {
    const parts = [[v[0]]]; for (let i = 1; i < v.length; i++) rand(v[i - 1], v[i]) ? parts.push([v[i]]) : parts.at(-1).push(v[i]);
    if (parts.length === 1) { out.push({ v, loop }); continue; } if (loop) { const last = parts.pop(); parts[0] = last.concat(parts[0].slice(1)); } for (const p of parts) if (p.length > 1) out.push({ v: p, loop: false });
  }
  edge.chains = out;
}

const SUTTON = [5200, -9230, 260];
/** What the footways of a street are made of, as a byte: 0 stone (the middle of Sutton), 85 slabs 60 x 60 cm, 170 slabs 90 x 60, 255 tarmac. The same in every tile. */
const footway = ([st, c], x, z) => { if (Math.hypot(x - SUTTON[0], z - SUTTON[1]) < SUTTON[2]) return 0; let h = Math.imul(st + 77, 0x9e3779b1); h = Math.imul(h ^ h >>> 15, 0x85ebca6b); h = ((h ^ h >>> 13) >>> 0) / 4294967296; return st < 0 || h < .5 ? 212 : h < .72 ? 44 : 128; };
/** What its road is made of, 0..39, added to the byte of the footway: 8 kinds of surface (ground.js), each in 5 shades. */
const YARD = 8, tarmac = ([st, c]) => { if (st < 0) return 5 + c % 5; let h = Math.imul(st + 1234567, 0x9e3779b1); h = Math.imul(h ^ h >>> 15, 0x85ebca6b); h = Math.imul(h ^ h >>> 13, 0xc2b2ae35); h = (h ^ h >>> 16) >>> 0; return h % 8 * 5 + (h >>> 8) % 5; };

async function picture(bytes, look) {
  const b = await createImageBitmap(new Blob([bytes], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); if (!look) return [b];
  const c = new OffscreenCanvas(b.width, b.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0); return [b, g.getImageData(0, 0, b.width, b.height).data];
}

async function tile({ i, j }) {
  const r = await fetch(`${base}t/${i}_${j}.binz`); if (!r.ok) throw new Error(`tile ${i}_${j}: ${r.status}`); const buf = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), at = 4 + n, B = head.b, X = -720 + i * T, Z = -600 + j * T;
  const part = (k, A) => new A(buf.slice(at + B[k][0], at + B[k][0] + B[k][1])), H = Float32Array.from(part('h', Uint16Array), v => v / 200 - 50), healed = heal(H, X, Z), ground = grid(H), mask = part('mask', Uint8Array);
  const surface = (x, z) => { const a = Math.floor(x * 2), b = Math.floor(z * 2); return a < 0 || b < 0 || a >= SIDE || b >= SIDE ? 2 : mask[b * SIDE + a]; }, stand = (x, z) => ground(x, z) + (surface(x, z) === 1 ? 0 : KERB);
  const qx = part('qx', Uint16Array), qz = part('qz', Uint16Array), cl = part('cl', Uint8Array), ix = part('ix', Uint32Array), nv = cl.length;
  const [[a], [bb, light], [c, odd]] = await Promise.all([picture(part('a', Uint8Array)), picture(part('bb', Uint8Array), true), picture(part('c', Uint8Array), true)]); let any = false; for (let k = 0; k < odd.length && !any; k++) if (k % 4 < 3 && odd[k] > 40) any = true; if (!any) c.close();

  // ---- the ground near by: the mesh as it was cut, the dark under the houses, and a hem all round that hides hair cracks and steps between a fine and a coarse neighbour
  const M = 10, rimN = N * 4, total = nv + (M + 1) ** 2 + rimN * 4, pos = new Float32Array(total * 3), nor = new Int8Array(total * 4), cls = new Int8Array(total), idx = new Uint32Array(ix.length + M * M * 6 + rimN * 6); idx.set(ix); let v = nv, m = ix.length;
  const up = (k, x, z) => { const gx = (ground(x + 2, z) - ground(x - 2, z)) / (Math.min(x + 2, T) - Math.max(x - 2, 0)), gz = (ground(x, z + 2) - ground(x, z - 2)) / (Math.min(z + 2, T) - Math.max(z - 2, 0)), l = 127 / Math.hypot(gx, 1, gz); return [-gx * l, l, -gz * l]; };
  for (let k = 0; k < nv; k++) { const x = qx[k] / 50, z = qz[k] / 50; pos[k * 3] = x; pos[k * 3 + 1] = ground(x, z) + cl[k] * KERB; pos[k * 3 + 2] = z; cls[k] = cl[k]; nor.set(up(k, x, z), k * 4); }
  const flat = pos.slice(0, nv * 3), edge = kerbChains(flat, cl, ix, qx, qz, T * 50 + 1); trim(edge, qx, qz); smoothEdge(edge, flat, ground); pos.set(flat);
  const cell = T / M; for (let q = 0; q <= M; q++) for (let p = 0; p <= M; p++) { let y = 1e9; for (let s = -cell; s <= cell; s += 6) for (let t = -cell; t <= cell; t += 6) y = Math.min(y, ground(p * cell + s, q * cell + t)); const k = v + q * (M + 1) + p; pos.set([p * cell, y - 1.2, q * cell], k * 3); nor[k * 4 + 1] = 127; cls[k] = 2; if (p < M && q < M) { idx.set([k, k + M + 1, k + 1, k + 1, k + M + 1, k + M + 2], m); m += 6; } } v += (M + 1) ** 2;
  /** Walks round the border in steps of `step` metres and hangs the hem on it. */
  const hem = (step, put) => { const round = [[0, 0, 1, 0], [T, 0, 0, 1], [T, T, -1, 0], [0, T, 0, -1]]; for (const [x, z, dx, dz] of round) for (let s = 0; s < T; s += step) put(x + dx * s, z + dz * s, x + dx * (s + step), z + dz * (s + step)); };
  const sew = (P, Nn, C, I, step, auto) => (x, z, X2, Z2) => { const e = .02, inX = q => Math.min(Math.max(q, e), T - e), road = auto || surface(inX((x + X2) / 2), inX((z + Z2) / 2)) === 1, h = road ? 0 : KERB; [[x, z, 0], [X2, Z2, 0], [x, z, SKIRT], [X2, Z2, SKIRT]].forEach(([p, q, d], k) => { P.set([p, ground(p, q) + h - d, q], (v + k) * 3); Nn.set(up(0, p, q), (v + k) * 4); C[v + k] = auto ? -1 : road ? 0 : 1; }); I.set([v, v + 1, v + 2, v + 1, v + 3, v + 2], m); v += 4; m += 6; };
  hem(3, sew(pos, nor, cls, idx, 3, false));

  // ---- far away: a square every 12 m, road and lawn come from the pictures
  const F = 20, fs = T / F, fn = (F + 1) ** 2 + F * 16, fp = new Float32Array(fn * 3), fnor = new Int8Array(fn * 4), fc = new Int8Array(fn).fill(-1), fi = new Uint16Array(F * F * 6 + F * 24); v = 0; m = 0;
  for (let q = 0; q <= F; q++) for (let p = 0; p <= F; p++) { const k = q * (F + 1) + p; fp.set([p * fs, ground(p * fs, q * fs) + .06, q * fs], k * 3); fnor.set(up(0, p * fs, q * fs), k * 4); if (p < F && q < F) { fi.set([k, k + F + 1, k + F + 2, k, k + F + 2, k + 1], m); m += 6; } } v = (F + 1) ** 2;
  hem(fs, sew(fp, fnor, fc, fi, fs, true));

  // ---- kerbs; the yellow lines come with the rest of the paint
  const kerbs = [], yellow = () => false;
  if (edge.chains.length) { const g = kerbMeshes({ W: { ground } }, edge, pos, {}, yellow), by = new Map(); for (const o of g.children) { const l = by.get(o.material); l ? l.push(o) : by.set(o.material, [o]); }
    for (const l of by.values()) { const A = l[0].geometry.attributes, I = new Uint32Array(l.reduce((s, o) => s + o.geometry.index.count, 0)); let k = 0; for (const o of l) { I.set(o.geometry.index.array, k); k += o.geometry.index.count; } kerbs.push({ p: A.position.array, n: A.normal.array, k: A.aK.array, i: I }); } }

  // ---- what the kits get
  const R = (a, b, q) => { let h = Math.imul(Math.round((X + a) * 50) ^ 0x5bd1e995, 0x27d4eb2d) ^ Math.imul(Math.round((Z + b) * 50) + q * 7919, 0x165667b1); h = Math.imul(h ^ h >>> 15, 0x85ebca6b); return (h ^ h >>> 13) >>> 0; }, seed = (a, b) => R(a, b, 1) & 65535, world = p => { const o = new Array(p.length); for (let k = 0; k < p.length; k += 2) { o[k] = p[k] + X; o[k + 1] = p[k + 1] + Z; } return o; }, lowest = p => { let y = 1e9; for (let k = 0; k < p.length; k += 2) y = Math.min(y, stand(p[k], p[k + 1])); return y; };
  const mid = p => { let a = 0, b = 0; for (let k = 0; k < p.length; k += 2) { a += p[k]; b += p[k + 1]; } return [a * 2 / p.length, b * 2 / p.length]; };
  const items = { houses: (head.houses ?? []).map(([k, x, z, yaw, w, d, e, r, age, row, st, n, s]) => ({ k, x: x + X, y: stand(x, z), z: z + Z, yaw, w, d, e, r, age, row, st, n, s })), big: (head.big ?? []).map(b => { const lo = lowest(b.p); return { ...b, p: world(b.p), lo, y: Math.max(b.y ?? lo, lo) }; }), yards: [], greens: [], decks: [] };
  for (const [x, z, yaw, w, f, age, k, s] of head.plots ?? []) items.yards.push({ kind: 'plot', x: x + X, y: stand(x, z), z: z + Z, yaw, w, f, age, k, s });
  for (const [k, ...p] of head.lines ?? []) { const [x, z] = mid(p); items.yards.push({ kind: 'line', k, p: world(p), x: x + X, y: stand(x, z), z: z + Z, s: seed(p[0], p[1]) }); }
  for (const kind in head.things ?? {}) for (const [x, z, yaw = 0, r] of head.things[kind]) items.yards.push({ kind, x: x + X, y: stand(x, z), z: z + Z, yaw, s: r === undefined ? seed(x, z) : r <= 1 ? r * 65535 | 0 : r });
  for (const [x, z, h, form, s] of head.trees ?? []) items.greens.push({ kind: 'tree', x: x + X, y: stand(x, z), z: z + Z, h, form, s: s ?? seed(x, z) });
  for (const p of head.woods ?? []) { const [x, z] = mid(p); items.greens.push({ kind: 'wood', p: world(p), x: x + X, y: stand(x, z), z: z + Z, s: seed(p[0], p[1]) }); }
  for (const [k, w, l] of head.decks ?? []) if (l.length > 5) items.decks.push({ kind: 'deck', k, w, p: l.map((v, q) => q % 3 === 0 ? v + X : q % 3 === 2 ? v + Z : v), x: l[0] + X, y: l[1], z: l[2] + Z, s: seed(l[0], l[2]) });
  for (const p of head.rail ?? []) if (p.length > 3) items.decks.push({ kind: 'rail', p: world(p), x: p[0] + X, y: ground(p[0], p[1]), z: p[1] + Z, s: seed(p[0], p[1]) });
  const segs = []; for (const [st, c, w, , l] of head.roads ?? []) for (let k = 0; k + 3 < l.length; k += 2) segs.push(l[k] + X, l[k + 1] + Z, l[k + 2] + X, l[k + 3] + Z, st, c, w); let lo = 1e9, hi = -1e9; for (const y of H) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
  const rows = head.roads ?? [], dir = laid(rows.map(r => r[4]), 0, 0, T, T, rows.map(r => footway(r, r[4][0] + X, r[4][1] + Z) + tarmac(r))), t0 = performance.now(), paint = marks({ i, j, X, Z, H, mask, light, edge, pos, rows, cars: head.things?.car ?? [], tram: head.tram ?? [], KERB, real: /\/north\/$/.test(base) }), took = performance.now() - t0;
  const shade = v => v < 44 ? v : v < 128 ? v - 44 : v < 212 ? v - 128 : v - 212;
  // yards and car parks away from any street are tarmac: there two tiles would not agree on the nearest street
  const S = T / 2, by = new Uint8Array(S * S); for (const [, , , , l] of rows) for (let q = 2; q < l.length; q += 2) { const n = Math.ceil(Math.hypot(l[q] - l[q - 2], l[q + 1] - l[q - 1]) / 3) || 1; for (let e = 0; e <= n; e++) { const x = (l[q - 2] + (l[q] - l[q - 2]) * e / n) / 2 | 0, z = (l[q - 1] + (l[q + 1] - l[q - 1]) * e / n) / 2 | 0; for (let b = -6; b <= 6; b++) for (let a = -6; a <= 6; a++) if (a * a + b * b < 40 && x + a >= 0 && z + b >= 0 && x + a < S && z + b < S) by[(z + b) * S + x + a] = 1; } }
  for (let q = 0; q < by.length; q++) if (!by[q] && Math.hypot(X + q % S * 2 - SUTTON[0], Z + (q / S | 0) * 2 - SUTTON[1]) > SUTTON[2]) dir[q * 2 + 1] = 212 + YARD; for (const b of head.big ?? []) if (b.k === 'church') { const [x, z] = mid(b.p); for (let q = 0; q < T / 2; q++) for (let p = 0; p < T / 2; p++) if (Math.hypot(p * 2 + 1 - x, q * 2 + 1 - z) < 24) { const k = (q * T / 2 + p) * 2 + 1; dir[k] = shade(dir[k]); } }
  const out = { i, j, H, mask, lo, hi, healed, took, a, bb, c: any ? c : null, dir, marks: paint, near: { p: pos, n: nor, c: cls, i: idx }, far: { p: fp, n: fnor, c: fc, i: fi }, kerbs, items, roads: new Float64Array(segs), oneway: Uint8Array.from((head.roads ?? []).flatMap(([, , , o, l]) => Array(Math.max(0, l.length / 2 - 1)).fill(o ? 1 : 0))) };
  postMessage(out, [H.buffer, mask.buffer, a, bb, ...(any ? [c] : []), out.dir.buffer, ...[out.near, out.far, paint, ...kerbs].flatMap(g => [...new Set(Object.values(g).map(q => q.buffer))]), out.roads.buffer]);
}
onmessage = ({ data }) => { if (data.rim) { rim = data.rim; base = data.base; } else tile(data).catch(e => postMessage({ i: data.i, j: data.j, error: String(e.stack || e) })); };
