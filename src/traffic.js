// The tram, the buses and the cars. Models first, then the road graph, then the driving.
// Vehicles are built facing +z, y up, so their left (the kerb side in Britain) is +x. A heading h points along (sin h, cos h).
import * as THREE from 'three';
import { thin, breathe } from './slim.js';
import { cityLight } from './world.js';
import { makeCars, CAR_TYPES, CAR_SIZE, CAR_COLOURS, LIVERIES, glassMaterial, streetShine } from './cars.js';
import roads from './roads.json';                                        // made from OpenStreetMap by dev/roads.py

export const rng = s => () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const { sin, cos, abs, min, max, sqrt, hypot, floor, atan2, PI, sign } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------- can the rider see that spot? (so that nothing pops up in view)
let sightCache;
export function sight(W) {
  if (sightCache) return sightCache;
  const { x0, z0, w, h } = W.meta, C = 2, nx = w / C, nz = h / C, top = new Float32Array(nx * nz).fill(-99), f = new THREE.Vector3(), eye = new THREE.Vector3(); let half = 1;
  for (const b of W.buildings) {
    if (b.y1 - b.g < 4 || b.y0 - b.g > 3) continue; const p = b.p, m = b.n[0] || p.length / 2; let a = 1e9, c = -1e9; for (let i = 0; i < m; i++) { a = min(a, p[i * 2 + 1]); c = max(c, p[i * 2 + 1]); }
    for (let j = max(0, floor((a - z0) / C)); j <= min(nz - 1, floor((c - z0) / C)); j++) {
      const z = z0 + (j + .5) * C, xs = []; for (let i = 0, k = m - 1; i < m; k = i++) { const zi = p[i * 2 + 1], zk = p[k * 2 + 1]; if (zi > z !== zk > z) xs.push(p[i * 2] + (z - zi) / (zk - zi) * (p[k * 2] - p[i * 2])); }
      xs.sort((u, v) => u - v); for (let q = 0; q + 1 < xs.length; q += 2) for (let i = max(0, Math.ceil((xs[q] - x0) / C - .5)); i <= min(nx - 1, floor((xs[q + 1] - x0) / C - .5)); i++) top[j * nx + i] = max(top[j * nx + i], b.y1);
    }
  }
  const clear = (ax, ay, az, bx, by, bz) => { const n = Math.ceil(hypot(bx - ax, bz - az) / 1.6); for (let k = 1; k < n; k++) { const t = k / n, i = (ax + (bx - ax) * t - x0) / C | 0, j = (az + (bz - az) * t - z0) / C | 0; if (i >= 0 && j >= 0 && i < nx && j < nz && top[j * nx + i] > ay + (by - ay) * t) return false; } return true; };
  return sightCache = {
    clear, look(cam) { cam.getWorldPosition(eye); cam.getWorldDirection(f); const l = hypot(f.x, f.z) || 1; f.x /= l; f.z /= l; half = Math.atan(Math.tan(cam.fov * PI / 360) * cam.aspect) + .12; },
    /** true if a thing h metres tall at x, z is on the screen now; near = metres within which it counts as seen even behind your back */
    seen(x, z, h, near = 25) { const dx = x - eye.x, dz = z - eye.z, d = hypot(dx, dz); if (d < near) return true; if (d > 520 || Math.acos(clamp((dx * f.x + dz * f.z) / d, -1, 1)) > half) return false; return clear(eye.x, eye.y, eye.z, x, W.ground(x, z) + h, z); },
    /** in the picture or close enough to throw a shadow into it */
    draw(x, z, r) { const dx = x - eye.x, dz = z - eye.z, d = hypot(dx, dz); return d < 45 + r || d < 420 && dx * f.x + dz * f.z > d * cos(min(3.1, half + r / d)); }, eye
  };
}

// ---------------------------------------------------------------- model kit
const _c = new THREE.Color(), rgb = (hex, k = 1) => { _c.set(hex); return [_c.r * k, _c.g * k, _c.b * k]; };
const v3 = (a, b, c) => [a, b, c], cross = (a, b, c) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = hypot(...n) || 1; return n.map(q => q / l); };
export class Kit {                                                       // named heaps of coloured quads
  constructor() { this.h = {}; }
  heap(k) { return this.h[k] ??= { p: [], n: [], c: [], i: [] }; }
  quad(k, a, b, c, d, col, ns) { const h = this.heap(k), o = h.p.length / 3, n = ns ? null : cross(a, b, c); [a, b, c, d].forEach((q, i) => { h.p.push(...q); h.n.push(...(ns ? ns[i] : n)); h.c.push(...(Array.isArray(col[0]) ? col[i] : col)); }); h.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  box(k, x0, x1, y0, y1, z0, z1, col, skip = '') {
    const P = (x, y, z) => [x, y, z], q = (s, ...a) => skip.includes(s) || this.quad(k, ...a, col);
    q('r', P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0)); q('l', P(x1, y0, z1), P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1)); q('t', P(x0, y1, z1), P(x1, y1, z1), P(x1, y1, z0), P(x0, y1, z0)); q('b', P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1)); q('f', P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)); q('k', P(x1, y0, z0), P(x0, y0, z0), P(x0, y1, z0), P(x1, y1, z0));
  }
  /** rings of points joined into a skin; each ring is a list of [x, y, z] */
  loft(k, rings, col, close = true, cap = true) { const n = rings[0].length; for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i < (close ? n : n - 1); i++) { const b = (i + 1) % n; this.quad(k, rings[j][i], rings[j][b], rings[j + 1][b], rings[j + 1][i], typeof col === 'function' ? col(j, i) : col); } if (cap) for (const r of [[...rings[0]].reverse(), rings.at(-1)]) for (let i = 1; i + 1 < n; i += 2) this.quad(k, r[0], r[i], r[i + 1], r[(i + 2) % n], typeof col === 'function' ? col(0, 0) : col); }
  /** the long sides of a body: prof = [[y, half width], ...] from skirt to the middle of the roof, zs = cuts from front to back */
  sides(prof, zs, cell, arch) {
    const N = prof.map((p, j) => { const a = prof[max(j - 1, 0)], b = prof[min(j + 1, prof.length - 1)], dy = b[0] - a[0], dx = b[1] - a[1], l = hypot(dx, dy); return [dy / l, -dx / l]; });
    for (const s of [1, -1]) for (let k = 0; k + 1 < zs.length; k++) for (let j = 0; j + 1 < prof.length; j++) {
      const r = cell(j, (zs[k] + zs[k + 1]) / 2, s, zs[k], zs[k + 1]); if (!r) continue; const z1 = zs[k], z0 = zs[k + 1], Y = (y, z) => max(y, arch ? arch(z, (z0 + z1) / 2) : 0), [y0, x0] = prof[j], [y1, x1] = prof[j + 1];
      const a = [s * x0, Y(y0, z1), z1], b = [s * x0, Y(y0, z0), z0], c = [s * x1, Y(y1, z0), z0], d = [s * x1, Y(y1, z1), z1], n0 = [s * N[j][0], N[j][1], 0], n1 = [s * N[j + 1][0], N[j + 1][1], 0];
      s > 0 ? this.quad(r[0], a, b, c, d, r[1], [n0, n0, n1, n1]) : this.quad(r[0], b, a, d, c, r[1], [n0, n0, n1, n1]);
    }
  }
  /** a rounded end. zf(y) = where its middle stands, z0 = where it meets the sides, n = squareness, dir = 1 front, -1 back */
  end(prof, zf, z0, n, fs, cell, dir = 1) {
    const at = (j, f) => { const [y, x] = prof[j], d = (zf(y) - z0) * dir; return [x * f, y, z0 + dir * d * (1 - abs(f) ** n) ** (1 / n)]; };
    const nor = (j, f) => { if (abs(f) > .9995) { const s = sign(f); return [s, 0, 0]; } const e = .004, a = at(j, max(-1, f - e)), b = at(j, min(1, f + e)), c = at(max(j - 1, 0), f), d = at(min(j + 1, prof.length - 1), f), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - c[0], d[1] - c[1], d[2] - c[2]]; let q = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = hypot(...q); if (l < 1e-7) return [0, 1, 0]; q = q.map(t => t / l * dir); if (q[2] * dir < -.2) q = q.map(t => -t); return q; };
    for (let j = 0; j + 1 < prof.length; j++) for (let i = 0; i + 1 < fs.length; i++) {
      const r = cell(j, (fs[i] + fs[i + 1]) / 2); if (!r) continue; const [f, g] = [fs[i], fs[i + 1]], P = [at(j, f), at(j, g), at(j + 1, g), at(j + 1, f)], Q = [nor(j, f), nor(j, g), nor(j + 1, g), nor(j + 1, f)];
      dir > 0 ? this.quad(r[0], ...P, r[1], Q) : this.quad(r[0], P[1], P[0], P[3], P[2], r[1], [Q[1], Q[0], Q[3], Q[2]]);
    }
  }
  /** a passenger on a seat at x, y (seat top), z, looking along dir */
  sitter(k, x, y, z, dir, R, stand = false) {
    const skin = rgb([0xc99a7c, 0x8a5a3c, 0x5c3a28, 0xd9ab8e, 0xa87450][R() * 5 | 0]), top = rgb([0x2c3440, 0x6a2f2c, 0x4a5a48, 0x8c8a84, 0x23242a, 0x3f5878, 0xa89068, 0x574a60][R() * 8 | 0]), leg = rgb([0x20242c, 0x2f3e58, 0x3a352f][R() * 3 | 0]), hair = rgb([0x14100e, 0x2b1d14, 0x5a4026, 0x8a8580, 0x1b1512][R() * 5 | 0]), w = .9 + R() * .22, Z = q => z + dir * q, ring = (cx, cy, cz, rx, rz, n = 8) => Array.from({ length: n }, (_, i) => { const a = i / n * 2 * PI; return [cx + cos(a) * rx, cy, cz - sin(a) * rz]; });
    const b = y + (stand ? .42 : 0), T = [[0, .17, .12], [.18, .165, .115], [.36, .2, .12], [.48, .205, .11], [.56, .12, .08], [.6, .055, .055]]; this.loft(k, T.map(([h, rx, rz]) => ring(x, b + h, Z(-.02 * h), rx * w, rz * w)), top);
    this.loft(k, [[.58, .05, .05], [.64, .06, .065], [.7, .074, .088], [.76, .076, .096], [.82, .06, .078], [.85, .02, .03]].map(([h, rx, rz]) => ring(x, b + h, Z(.015), rx, rz)), skin);
    this.loft(k, [[.7, .06, .06], [.74, .084, .092], [.8, .082, .096], [.86, .055, .07], [.875, .01, .01]].map(([h, rx, rz]) => ring(x, b + h, Z(-.022), rx, rz)), hair);
    for (const s of [-1, 1]) { stand ? this.box(k, x + s * .09 - .065, x + s * .09 + .065, y - .45, b + .02, z - .07, z + .07, leg) : (this.box(k, x + s * .09 - .07, x + s * .09 + .07, y, y + .14, min(z, Z(.42)), max(z, Z(.42)), leg), this.box(k, x + s * .09 - .055, x + s * .09 + .055, y - .42, y + .02, min(Z(.32), Z(.43)), max(Z(.32), Z(.43)), leg)); this.box(k, x + s * .22 * w - .045, x + s * .22 * w + .045, b + .12, b + .5, z - .05, z + .06, top); }
  }
  geometry(k) { const h = this.h[k], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(h.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(h.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(h.c, 3)); g.setIndex(h.i); return g; }
}
/** cuts along a side: [from, to, kind] stretches, joined by pillars. Returns the sorted cut list and a lookup z -> kind. */
function panes(list, ...more) { const zs = [...new Set([...list.flatMap(p => [p[0], p[1]]), ...more].map(v => +v.toFixed(3)))].sort((a, b) => b - a); return [zs, z => list.find(p => z < p[0] && z > p[1])?.[2]]; }
const FS = [-1, -.996, -.98, -.95, -.9, -.8, -.62, -.4, -.2, 0, .2, .4, .62, .8, .9, .95, .98, .996, 1], BLACK = rgb(0x0b0c0e), TAR = rgb(0x050506), GLASS = rgb(0x101619), LAMP = [9, 9, 8.2], RED = [1.6, .03, .02], AMBER = [1.5, .5, .02];

function busModel(R) {
  const K = new Kit(), red = rgb(0x7d1016), dirt = rgb(0x5a1214), cream = rgb(0xd9cba8), roof = rgb(0xc9c5b8), floor = rgb(0x3a3d42), wall = rgb(0x9a9890), seat = rgb(0x26407a), pole = rgb(0xc98a12);
  const prof = [[.3, 1.235], [.6, 1.262], [.7, 1.266], [.9, 1.27], [1.02, 1.273], [1.12, 1.275], [2.2, 1.272], [2.36, 1.272], [2.62, 1.27], [2.86, 1.268], [3.84, 1.245], [4.04, 1.215], [4.2, 1.13], [4.3, .93], [4.34, .5], [4.35, 0]], zone = j => j < 1 ? 0 : j < 5 ? 1 : j - 3;    // four thin rows for the lamps, then one per band
  const FW = 2.72, BW = -3.08, r = .57, arch = (z, mid) => { for (const c of [FW, BW]) if (abs(mid - c) < r) return .47 + sqrt(max(0, r * r - (z - c) ** 2)); return 0; }, cuts = [FW, BW].flatMap(c => [1, .92, .75, .5, .25, 0, -.25, -.5, -.75, -.92, -1].map(k => c + k * r));
  const low = [[4.86, 3.72, 'door'], [3.6, 2.2, 'w'], [2.12, .72, 'w'], [.64, -.76, 'w'], [-.84, -2.24, 'w'], [-2.32, -3.6, 'w']], up = [[4.86, 3.5, 'w'], [3.42, 2.02, 'w'], [1.94, .54, 'w'], [.46, -.94, 'w'], [-1.02, -2.42, 'w'], [-2.5, -3.9, 'w'], [-3.98, -4.84, 'w']], offl = [[4.7, 3.72, 'w'], ...low.slice(1)];
  const [zs, L] = panes(low, ...up.flat().filter(v => typeof v === 'number'), 4.95, -4.95, ...offl.flat().filter(v => typeof v === 'number'), ...cuts), U = z => up.some(p => z < p[0] && z > p[1]), O = z => offl.some(p => z < p[0] && z > p[1]);
  K.sides(prof, zs, (j, z, s) => {
    j = zone(j); const k = s > 0 ? L(z) : O(z) && 'w'; if (k === 'door' && s > 0 && j < 3) return z < 4.32 && z > 4.26 ? ['paint', BLACK] : ['glass', GLASS];
    if (j === 2) return k ? ['glass', GLASS] : z > -4.4 ? ['paint', BLACK] : ['paint', red]; if (j === 6) return U(z) ? ['glass', GLASS] : ['paint', BLACK];
    return ['paint', j === 0 ? dirt : j < 2 ? red : j < 4 ? cream : j === 4 ? red : j === 5 ? red : j < 9 ? red : roof];
  }, arch);
  const zf = y => y < 1.12 ? 5.42 + .05 * (y - .3) / .82 : y < 2.62 ? 5.47 - .1 * ((y - 1.12) / 1.5) ** 2 : y < 3.84 ? 5.37 - .13 * (y - 2.62) / 1.22 : 5.24 - .26 * ((y - 3.84) / .51) ** 2, fs = [...FS, -.72, .72, -.5, .5].sort((a, b) => a - b);
  K.end(prof, zf, 4.95, 3.2, fs, (row, f) => { const a = abs(f), j = zone(row); return j === 0 ? ['paint', a > .62 && a < .8 ? rgb(0x3a3d40) : rgb(0x17181a)] : j === 1 ? (row === 2 || row === 3) && a > .62 && a < .95 ? row === 2 ? a < .9 ? ['lit', LAMP] : ['lit', AMBER] : ['paint', BLACK] : ['paint', red] : j === 2 ? a < .95 ? ['glass', GLASS] : ['paint', BLACK] : j === 3 || j === 4 ? ['paint', a < .95 ? BLACK : cream] : j === 5 ? ['paint', a < .8 ? BLACK : red] : j === 6 ? a < .95 ? ['glass', GLASS] : ['paint', BLACK] : ['paint', j < 9 ? red : roof]; });
  K.end(prof, y => -5.45 + (y > 3.8 ? .3 * ((y - 3.8) / .55) ** 2 : 0), -4.95, 4, fs, (row, f) => { const a = abs(f), j = zone(row); return j === 0 ? ['paint', rgb(0x1a1b1d)] : j === 1 ? row > 1 && a > .8 && a < .95 ? row === 3 ? ['lit', AMBER] : ['lit', RED] : a < .62 ? ['paint', row % 2 ? BLACK : rgb(0x1c1d1f)] : ['paint', red] : j === 6 ? a < .8 ? ['glass', GLASS] : ['paint', red] : ['paint', j === 3 ? cream : j < 9 ? red : roof]; }, -1);
  // inside: floors, linings, seats, stairs, driver, rails
  const I = 'lit', x = 1.2; K.box(I, -x, x, .34, .38, -4.95, 5.2, floor); K.box(I, -x, x, 2.32, 2.46, -5.2, 5.1, rgb(0xb5b2a8)); K.box(I, -1.1, 1.1, 4.1, 4.14, -5, 4.9, rgb(0xb8b6ae)); K.box(I, -x, x, .38, 2.32, -4.2, -4.12, wall);
  for (const s of [-1, 1]) { K.box(I, s > 0 ? 1.19 : -1.22, s > 0 ? 1.22 : -1.19, 2.46, 2.84, -5, 4.9, wall); for (const [a, b] of [[-4.2, BW - r], [BW + r, FW - r], [FW + r, s > 0 ? 3.65 : 4.8]]) K.box(I, s > 0 ? 1.19 : -1.22, s > 0 ? 1.22 : -1.19, .38, 1.1, a, b, wall); for (const c of [FW, BW]) { K.box(I, s > 0 ? .74 : -.77, s > 0 ? .77 : -.74, .38, 1.1, c - r, c + r, wall); K.box(I, min(s * .74, s * 1.22), max(s * .74, s * 1.22), 1.07, 1.1, c - r, c + r, wall); } for (const y of [2.3, 4.08]) K.box(I, s * .55 - .05, s * .55 + .05, y, y + .015, -4, 4.4, [2.6, 2.6, 2.4], 'tlrfk'); }
  K.box(I, -1.2, -.5, .38, 2.32, 1.75, 1.8, wall); K.box(I, -1.2, -.45, .4, 1.25, 3.7, 3.76, rgb(0x55585c)); K.box(I, -.5, -.45, .4, 1.3, 3.76, 4.9, rgb(0x55585c)); K.box(I, -1.15, .6, .95, 1.1, 4.9, 5.25, rgb(0x1c1d20)); K.sitter(I, -.82, .98, 4.12, 1, () => .1); K.box(I, -1.05, -.6, .4, .98, 3.95, 4.3, rgb(0x222428)); K.box(I, -1.05, -.6, .95, 1.6, 3.84, 3.93, rgb(0x222428));
  { const ring = Array.from({ length: 14 }, (_, i) => i / 14 * 2 * PI); for (let i = 0; i < 14; i++) { const a = ring[i], b = ring[(i + 1) % 14], p = (t, q) => [-.82 + cos(t) * q, 1.22 + sin(t) * q * .55, 4.72 + sin(t) * q * .8]; K.quad(I, p(a, .2), p(a, .235), p(b, .235), p(b, .2), BLACK); K.quad(I, p(b, .2), p(b, .235), p(a, .235), p(a, .2), BLACK); } }
  for (const [y, z0, z1, busy] of [[.38, -3.9, 1.4, .5], [2.46, -4.7, 4.1, .42]]) for (let z = z0; z < z1; z += .84) for (const s of [-1, 1]) {
    if (y < 1 && s < 0 && z > .6 || y > 1 && s < 0 && z > .4 && z < 2.4) continue; const a = s > 0 ? .34 : -1.16, b = a + .82, h = y + (y < 1 && abs(z - BW) < .8 ? .3 : .06); K.box(I, a, b, h, h + .4, z - .1, z + .34, rgb(0x2a2c30)); K.box(I, a, b, h + .38, h + .46, z - .1, z + .36, seat); K.box(I, a, b, h + .4, h + 1.02, z - .16, z - .08, seat); K.box(I, a + .02, b - .02, h + 1.02, h + 1.06, z - .16, z - .09, pole);
    for (const q of [.21, .61]) if (R() < busy) K.sitter(I, a + q, h + .46, z + .02, 1, R);
  }
  for (const [px, pz, y0, y1] of [[.32, 3.5, .38, 2.32], [-.32, 1.6, .38, 2.32], [.32, -.5, .38, 2.32], [-.32, -1.6, .38, 2.32], [-.3, 2.4, 2.46, 4.1]]) K.box(I, px - .017, px + .017, y0, y1, pz - .017, pz + .017, pole);
  // arches, underside, mirrors, door frame, wipers, bumper
  K.box('paint', -1.15, 1.15, .26, .3, -5.2, 5.1, BLACK); for (const c of [FW, BW]) for (const s of [-1, 1]) for (let i = 0; i < 10; i++) { const p = q => { const t = q / 10 * PI; return [cos(t) * r, .47 + sin(t) * r]; }, [a, h] = p(i), [b, g] = p(i + 1), X = s * 1.262, Y = s * .8; s < 0 ? K.quad('lit', [X, h, c + a], [Y, h, c + a], [Y, g, c + b], [X, g, c + b], TAR) : K.quad('lit', [Y, h, c + a], [X, h, c + a], [X, g, c + b], [Y, g, c + b], TAR); }
  for (const c of [FW, BW]) for (const s of [-1, 1]) K.box('lit', s > 0 ? .78 : -.8, s > 0 ? .8 : -.78, .3, 1.05, c - r, c + r, TAR)
  for (const s of [-1, 1]) { K.box('paint', s * 1.36 - .11, s * 1.36 + .11, 2.0, 2.42, 5.42, 5.52, BLACK); K.box('paint', min(s * .9, s * 1.34), max(s * .9, s * 1.34), 2.42, 2.47, 5.22, 5.5, BLACK); K.box('paint', s * .5 - .02, s * .5 + .02, 1.13, 1.95, 5.46, 5.475, BLACK); }
  for (const z of [4.86, 4.29, 3.72]) K.box('paint', 1.255, 1.285, .36, 2.2, z - .035, z + .035, BLACK); K.box('paint', 1.26, 1.282, .34, .42, 3.72, 4.86, BLACK); K.box('paint', -.35, .35, .5, .62, -5.475, -5.44, rgb(0xc9a80c)); K.box('paint', -.26, .26, .42, .53, 5.455, 5.485, rgb(0xd8d8d2));
  return { K, wheels: [[1.1, FW, 1], [-1.1, FW, 1], [1.1, BW, 0], [-1.1, BW, 0]] };
}

function wheelModel() {
  const K = new Kit(), N = 26, tyre = rgb(0x141414), rim = rgb(0x5d6063), hub = rgb(0x44474a), ring = (x, r) => Array.from({ length: N }, (_, i) => { const a = i / N * 2 * PI; return [x, cos(a) * r, sin(a) * r]; });
  for (const s of [1, -1]) { const L = [[.0, .47, tyre], [.1, .47, tyre], [.135, .44, tyre], [.14, .33, tyre], [.125, .3, rim], [.05, .27, rim], [.045, .17, hub], [.1, .13, hub], [.105, 0, hub]]; for (let j = 0; j + 1 < L.length; j++) { const a = ring(L[j][0] * s, L[j][1]), b = ring(L[j + 1][0] * s, L[j + 1][1]); for (let i = 0; i < N; i++) { const k = (i + 1) % N, col = L[j + 1][2], sh = j === 5 && i % 3 === 0 ? BLACK : col; s > 0 ? K.quad('paint', a[i], a[k], b[k], b[i], sh) : K.quad('paint', a[k], a[i], b[i], b[k], sh); } } }
  return K.geometry('paint');
}

function tramModel(R) {
  const blue = rgb(0x0d2148), deep = rgb(0x0a1833), light = rgb(0xc3ccd2), roof = rgb(0x6f767c), grey = rgb(0x8b9095), floor = rgb(0x4c4f54), lining = rgb(0xb4b6b4), seat = rgb(0x2b5a86), pole = rgb(0xd3a11a);
  const prof = [[.2, 1.24], [.42, 1.29], [.54, 1.3], [.68, 1.31], [.86, 1.32], [1.0, 1.325], [2.3, 1.31], [2.42, 1.3], [2.66, 1.255], [2.9, 1.16], [3.04, .98], [3.1, .6], [3.12, 0]], zone = j => j < 2 ? j : j < 4 ? 1 : j - 2, paintOf = j => j === 0 ? deep : j === 1 ? blue : j === 2 ? light : j < 5 ? BLACK : j === 5 ? blue : j === 6 ? light : roof;
  const inside = (K, a, b, seats, lay) => { const I = 'lit'; K.box(I, -1.24, 1.24, .32, .36, b, a, floor); K.box(I, -1.2, 1.2, 2.52, 2.56, b, a, lining); for (const s of [-1, 1]) { K.box(I, s * .62 - .06, s * .62 + .06, 2.5, 2.52, b + .1, a - .1, [3.4, 3.4, 3.2], 'tlrfk'); }
    for (const [z, s, d] of seats) { const c = s * .78; K.box(I, c - .42, c + .42, .36, .74, z - .2, z + .22, rgb(0x33363a)); K.box(I, c - .43, c + .43, .74, .82, z - .22, z + .24, seat); K.box(I, c - .43, c + .43, .8, 1.42, d > 0 ? z - .28 : z + .2, d > 0 ? z - .2 : z + .28, seat); for (const q of [-.21, .21]) if (R() < lay) K.sitter(I, c + q, .82, z, d, R); } };
  const body = (K, a, b, wins, door) => { const [zs, at] = panes([...wins.map(w => [...w, 'w']), ...door.map(d => [...d, 'd'])], a, b); K.sides(prof, zs, (row, z, s) => { const j = zone(row), k = at(z); if (k === 'd' && s > 0 && j < 5) return null; if (k === 'd' && j < 5) return j === 3 ? ['glass', GLASS] : j === 0 ? ['paint', deep] : ['paint', j === 4 ? BLACK : j === 2 ? light : blue]; if (j === 3) return k ? ['glass', GLASS] : ['paint', BLACK]; return ['paint', paintOf(j)]; });
    for (const s of [-1, 1]) for (const [p, q] of wins) K.box('lit', s > 0 ? 1.19 : -1.23, s > 0 ? 1.23 : -1.19, .38, .98, q, p, lining); for (const [p, q] of door) { K.box('paint', 1.2, 1.3, .22, .33, q, p, rgb(0x9a8a20)); for (const z of [p, q]) K.box('paint', 1.22, 1.322, .3, 2.42, z - .03, z + .03, BLACK); for (const z of [p, q]) K.box('lit', .82, .856, .36, 2.52, z - .1, z - .064, pole); }
    for (const s of [-1, 1]) K.box('paint', s * 1.02 - .06, s * 1.02 + .06, 2.95, 3.27, b + .02, a - .02, light); };
  const cab = new Kit(); { const K = cab, z0 = 2.55, a = z0, b = -4; body(K, a, b, [[2.2, 1.0], [.9, -.75], [-.85, -2.35]], [[-2.45, -3.7]]);
    const zf = y => y < 1 ? 3.72 + .18 * sin(clamp((y - .2) / .8, 0, 1) * PI / 2) : 3.9 - 1.02 * ((y - 1) / 2.12) ** 1.55, fs = [...FS, -.7, .7].sort((p, q) => p - q);
    K.end(prof, zf, z0, 2.5, fs, (row, f) => { const q = abs(f), j = zone(row); if (row === 2 && q > .62 && q < .95) return q < .8 ? ['lit', LAMP] : q < .9 ? ['paint', BLACK] : ['lit', RED]; if (j === 3) return q < .97 ? ['glass', GLASS] : ['paint', BLACK]; if (j === 4 || j === 5) return ['paint', BLACK]; if (j === 6) return ['paint', q < .8 ? BLACK : light]; return ['paint', j === 2 ? light : paintOf(j)]; });
    inside(K, 1.5, b, [[.75, 1, 1], [.75, -1, 1], [-.35, 1, -1], [-.35, -1, -1], [-1.4, -1, 1], [-1.4, 1, 1]], .55); K.box('lit', -1.24, 1.24, .32, .36, 1.5, 3.5, floor); K.box('lit', -1.25, 1.25, .36, 2.52, 1.42, 1.48, rgb(0x3d4650)); K.box('lit', -1.05, 1.05, .8, 1.02, 2.85, 3.45, rgb(0x17181b)); K.sitter('lit', 0, .86, 2.05, 1, () => .3); K.box('lit', -.25, .25, .36, .86, 1.85, 2.25, rgb(0x222428)); K.box('lit', -.24, .24, .86, 1.6, 1.74, 1.82, rgb(0x222428));
    for (const s of [-1, 1]) { K.box('paint', s * 1.42 - .05, s * 1.42 + .05, 1.72, 2.02, 2.56, 2.66, BLACK); K.box('paint', min(s * 1.28, s * 1.44), max(s * 1.28, s * 1.44), 2.0, 2.04, 2.58, 2.64, BLACK); } K.box('paint', -.85, .85, 3.1, 3.42, -3.9, -.9, grey); K.box('paint', -.03, .03, 1.02, 2.0, 3.78, 3.795, BLACK); }
  const hang = new Kit(); { const K = hang; body(K, 3, -3, [[2.9, 1.9], [1.8, .78], [-.78, -1.8], [-1.9, -2.9]], [[.68, -.68]]); inside(K, 3.6, -3.6, [[2.6, 1, -1], [2.6, -1, -1], [1.5, 1, 1], [1.5, -1, 1], [-1.4, 1, -1], [-1.4, -1, -1], [-2.5, 1, 1], [-2.5, -1, 1]], .45); K.sitter('lit', .1, .82, .3, 1, R, true); K.box('paint', -.85, .85, 3.1, 3.46, -2.4, 2.2, grey);
    for (const e of [1, -1]) for (let i = 0; i < 7; i++) { const z = e * (2.98 + i * .11), k = i % 2 ? .93 : .97, z2 = e * (2.98 + (i + 1) * .11), k2 = i % 2 ? .97 : .93; for (const s of [1, -1]) for (let j = 0; j + 1 < prof.length; j++) { const P = (q, zz, kk) => [s * prof[q][1] * kk, prof[q][0] * (kk + .03) + .02, zz], A = [P(j, z, k), P(j, z2, k2), P(j + 1, z2, k2), P(j + 1, z, k)]; K.quad('paint', ...(s * e < 0 ? A : A.reverse()), rgb(i % 2 ? 0x1b1c1e : 0x26282a)); } } }
  const mid = new Kit(); { const K = mid; body(K, 1.8, -1.8, [[1.68, .05], [-.05, -1.68]], []); inside(K, 2, -2, [[1.1, 1, -1], [1.1, -1, -1], [-.9, 1, 1], [-.9, -1, 1]], .5); K.box('paint', -.8, .8, 3.1, 3.3, -1.7, 1.7, grey); for (const s of [-1, 1]) { K.box('paint', s * .45 - .025, s * .45 + .025, 3.42, 3.47, -1.3, 1.1, rgb(0x33363a)); K.box('paint', s * .3 - .02, s * .3 + .02, 3.5, 3.54, -1.1, .9, rgb(0x33363a)); } K.box('paint', -.85, .85, 3.54, 3.58, .75, .85, rgb(0x222222)); K.box('paint', -.85, .85, 3.54, 3.58, .45, .55, rgb(0x222222)); }
  const leaf = new Kit(); { const K = leaf; K.box('paint', -.03, .03, .34, .86, -.32, .32, blue); K.box('paint', -.03, .03, .86, .98, -.32, .32, light); K.box('paint', -.03, .03, 2.3, 2.42, -.32, .32, BLACK); for (const s of [-1, 1]) K.box('paint', -.03, .03, .98, 2.3, s * .295 - .03, s * .295 + .03, BLACK); K.quad('glass', [.02, .98, .27], [.02, .98, -.27], [.02, 2.3, -.27], [.02, 2.3, .27], GLASS); }
  for (const K of [cab, hang, mid]) { const [a, b] = K === cab ? [3.4, -4] : K === hang ? [3, -3] : [1.8, -1.8]; K.box('paint', -1.1, 1.1, .16, .3, b, a, rgb(0x141517)); }
  return { cab, hang, mid, leaf };
}

// ---------------------------------------------------------------- paths
/** a polyline with a point about every metre, softened over +-soft points so that nothing turns in a corner */
export function track(pts, soft = 3, step = 1) {
  const c = [0]; for (let i = 2; i < pts.length; i += 2) c.push(c.at(-1) + hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1])); const len0 = c.at(-1), n = max(2, Math.ceil(len0 / step) + 1), a = new Float32Array(n), b = new Float32Array(n);
  for (let k = 0, i = 0; k < n; k++) { const s = k / (n - 1) * len0; while (i < c.length - 2 && c[i + 1] < s) i++; const t = (s - c[i]) / (c[i + 1] - c[i] || 1); a[k] = lerp(pts[i * 2], pts[i * 2 + 2], t); b[k] = lerp(pts[i * 2 + 1], pts[i * 2 + 3], t); }
  const x = new Float32Array(n), z = new Float32Array(n); for (let k = 0; k < n; k++) { const m = min(soft, k, n - 1 - k); let p = 0, q = 0; for (let j = -m; j <= m; j++) { p += a[k + j]; q += b[k + j]; } x[k] = p / (2 * m + 1); z[k] = q / (2 * m + 1); }
  let len = 0; for (let k = 1; k < n; k++) len += hypot(x[k] - x[k - 1], z[k] - z[k - 1]); return { x, z, n, len, d: len / (n - 1) };
}
const along = (t, s, o) => { let k = clamp(s / t.d, 0, t.n - 1.0001); const i = k | 0; k -= i; o.x = lerp(t.x[i], t.x[i + 1], k); o.z = lerp(t.z[i], t.z[i + 1], k); return o; };
/** the speed each point of a path allows for a given sideways push */
function limits(t, top, push) { const v = new Float32Array(t.n).fill(top); for (let i = 2; i + 2 < t.n; i++) { const a = atan2(t.x[i] - t.x[i - 2], t.z[i] - t.z[i - 2]), b = atan2(t.x[i + 2] - t.x[i], t.z[i + 2] - t.z[i]); let d = abs(b - a); if (d > PI) d = 2 * PI - d; v[i] = min(top, sqrt(push * 2 * t.d / max(d, 1e-4))); } for (let i = 0; i < 2; i++) { v[i] = min(v[i], v[2] ?? top); v[t.n - 1 - i] = min(v[t.n - 1 - i], v[t.n - 3] ?? top); } return v; }

// how busy: [cars, buses]; any other street gets [.4, 0]
const BUSY = { 'Colmore Row': [4, 3], 'Newhall Street': [3, 1.5], 'Great Charles Street Queensway': [2.5, 1], 'Edmund Street': [1.6, .2], 'Church Street': [1.4, .3], 'Cornwall Street': [1, 0], 'Livery Street': [1.4, .8], 'Suffolk Street Queensway': [2.2, 1], 'Navigation Street': [1.5, 1.5], 'Hill Street': [1.4, 1], 'Colmore Circus Queensway': [2.4, 4], 'The Priory Queensway': [1.6, 4], 'Moor Street Queensway': [1.6, 4], 'Snow Hill Queensway': [1.6, 3], 'Steelhouse Lane': [1.2, 1], 'Waterloo Street': [1, 0], 'Temple Row': [.8, 0], 'Temple Row West': [1, 0], "Bennett's Hill": [1.2, 0], 'New Street': [.8, 0], 'Temple Street': [.8, 0], 'Barwick Street': [.4, 0], 'Margaret Street': [.7, 0] };
const FAST = /Great Charles|Suffolk|Queensway$/, NEVER = /^(Stephenson Street|Queensway Tunnel|Lancaster Circus Flyover|)$/, CAR = 1, BUS = 2;

async function roadNet(W, trackAt) {
  const N = roads.n.map(v => v / 10), S = W.surface, ok = (x, z) => S(x, z) === 1, deg = new Uint8Array(N.length / 2), wide = new Float32Array(N.length / 2), edges = [], segs = [], into = N.map(() => []), from = N.map(() => []);
  for (const [a, b, w, one, n, bus, name, mid] of roads.e) { if (a === b || NEVER.test(roads.names[name])) continue; const e = { a, b, w: w / 10, one, n, name: roads.names[name], p: [N[a * 2], N[a * 2 + 1], ...mid.map(v => v / 10), N[b * 2], N[b * 2 + 1]] }; edges.push(e); deg[a]++; deg[b]++; wide[a] = max(wide[a], e.w); wide[b] = max(wide[b], e.w); }
  // junctions closer together than a bus is long count as one
  const root = [...deg.keys()], find = i => root[i] === i ? i : root[i] = find(root[i]); for (const e of edges) { e.t = track(e.p, 1); if (deg[e.a] > 2 && deg[e.b] > 2 && e.t.len < 19) root[find(e.a)] = find(e.b); }
  const fits = (t, r) => { for (let i = 0; i < t.n; i++) { const j = min(i + 1, t.n - 1), k = max(i - 1, 0), dx = t.x[j] - t.x[k], dz = t.z[j] - t.z[k], l = hypot(dx, dz) || 1; if (!ok(t.x[i], t.z[i]) || !ok(t.x[i] + dz / l * r, t.z[i] - dx / l * r) || !ok(t.x[i] - dz / l * r, t.z[i] + dx / l * r)) return false; } return true; };
  /** pushes a lane sideways, away from kerbs and parked cars, until something r wide each way fits */
  const nudge = (t, r) => { const o = new Float32Array(t.n), ux = new Float32Array(t.n), uz = new Float32Array(t.n); for (let i = 0; i < t.n; i++) { const j = min(i + 1, t.n - 1), k = max(i - 1, 0), dx = t.x[j] - t.x[k], dz = t.z[j] - t.z[k], l = hypot(dx, dz) || 1; ux[i] = dz / l; uz[i] = -dx / l; }
    const bx = t.x.slice(), bz = t.z.slice(); for (let round = 0; round < 14; round++) { let bad = 0; for (let i = 0; i < t.n; i++) { const L = ok(bx[i] + ux[i] * (o[i] + r), bz[i] + uz[i] * (o[i] + r)), R = ok(bx[i] + ux[i] * (o[i] - r), bz[i] + uz[i] * (o[i] - r)); if (L !== R) { bad++; const d = L ? .16 : -.16; for (let j = max(0, i - 4); j <= min(t.n - 1, i + 4); j++) o[j] += d * (1 - abs(j - i) / 5) * .6; } } if (!bad) break; }
    for (let i = 0; i < t.n; i++) { t.x[i] = bx[i] + ux[i] * o[i]; t.z[i] = bz[i] + uz[i] * o[i]; } return t; };
  const add = (t, o) => { const s = { id: segs.length, t, len: t.len, next: [], cluster: -1, stops: [], trams: [], ...o }; segs.push(s); let run = 0; if (trackAt) for (let i = 0; i < t.n; i++) { const h = trackAt(t.x[i], t.z[i]); if (h) { run++; const l = s.trams.at(-1); if (l && i * t.d - l.b < 3 && l.r === h.r) { l.b = i * t.d; l.s = max(l.s, h.s); l.s0 = min(l.s0, h.s); } else s.trams.push({ a: i * t.d, b: i * t.d, r: h.r, s: h.s, s0: h.s }); } } s.shared = run * t.d; if (s.shared > 26) s.fit = 0; return s; };
  for (const e of edges) {
    await breathe(); const { t } = e, cut = i => deg[i] > 2 ? clamp(wide[i] / 2 + 2.6, 4.5, 9) : deg[i] === 2 ? 1 : 0; let c0 = cut(e.a), c1 = cut(e.b); const m = max(0, t.len - 3); if (c0 + c1 > m) { const k = m / (c0 + c1); c0 *= k; c1 *= k; }
    const i0 = Math.ceil(c0 / t.d), i1 = floor((t.len - c1) / t.d); if (i1 - i0 < 2) continue; const L = [], M = [];
    for (let i = i0; i <= i1; i++) { const j = min(i + 1, t.n - 1), k = max(i - 1, 0); let dx = t.x[j] - t.x[k], dz = t.z[j] - t.z[k]; const l = hypot(dx, dz) || 1; dx /= l; dz /= l; let best = -1, lo = 0, hi = 0, a = null; const R = e.w / 2 + .5; for (let q = -R; q <= R + .13; q += .25) { const g = q <= R && ok(t.x[i] + dz * q, t.z[i] - dx * q); if (g && a === null) a = q; if (!g && a !== null) { if (q - .25 - a > best) { best = q - .25 - a; lo = a; hi = q - .25; } a = null; } } L.push([lo, hi, dx, dz, t.x[i], t.z[i]]); M.push(best); }
    const width = [...M].sort((a, b) => a - b)[M.length * .1 | 0], two = !e.one, slim = two && width * .48 < 2.1, lanes = slim ? [[.5, 1], [.5, -1]] : two ? [[.74, 1], [.26, -1]] : e.n > 1 && width > 5.7 ? [[.73, 1], [.27, 1]] : [[.5, 1]], gap = width * .48;
    for (const [f, d] of lanes) { let q = L.flatMap(([lo, hi, dx, dz, x, z]) => { const o = lerp(lo, hi, f); return [x + dz * o, z - dx * o]; }); if (d < 0) q = q.reduce((r, _, i) => i % 2 ? r : [q[i], q[i + 1], ...r], []); const T = nudge(track(q, 4), lanes.length < 2 || slim || gap > 2.72 ? 1.3 : .96), fit = lanes.length > 1 && !slim && gap < 2.1 ? 0 : fits(T, 1.27) && (lanes.length < 2 || slim || gap > 2.72) ? CAR | BUS : fits(T, .93) ? CAR : 0;
      const [a, b] = d > 0 ? [e.a, e.b] : [e.b, e.a], s = add(T, { fit, name: e.name, lane: lanes.length > 1 && !two ? f > .5 ? 1 : 2 : 0, top: FAST.test(e.name) ? 11 : 8, w: BUSY[e.name] ?? [.4, 0], a, b, e, slim: slim ? e.name : '' }); if (deg[a] > 2 && deg[b] > 2 && find(a) === find(b)) s.cluster = find(a); into[b].push(s); from[a].push(s); }
  }
  // how to get from lane to lane across a node
  const dir = (t, end) => { const i = end ? t.n - 1 : 0, k = end ? max(0, i - 3) : min(3, t.n - 1), dx = (t.x[i] - t.x[k]) * (end ? 1 : -1), dz = (t.z[i] - t.z[k]) * (end ? 1 : -1), l = hypot(dx, dz) || 1; return [dx / l, dz / l]; };
  for (let n = 0; n < deg.length; n++) for (const p of into[n]) for (const q of from[n]) {
    await breathe();
    if (p.e === q.e || !p.fit || !q.fit) continue; const [ax, az] = [p.t.x[p.t.n - 1], p.t.z[p.t.n - 1]], [bx, bz] = [q.t.x[0], q.t.z[0]], u = dir(p.t, 1), v = dir(q.t, 0), D = hypot(bx - ax, bz - az), c = u[0] * v[0] + u[1] * v[1], left = u[0] * v[1] - u[1] * v[0] < 0; if (c < -.75) continue; if (p.lane && c < .7 && left !== (p.lane === 1)) continue; if (p.lane && q.lane && c > .7 && p.lane !== q.lane) continue;
    let got; for (const k of [.42, .34, .5, .58, .26]) { const h = D * k, pts = []; for (let i = 0; i <= 14; i++) { const s = i / 14, r = 1 - s, A = r * r * r, B = 3 * r * r * s, C = 3 * r * s * s, E = s * s * s; pts.push(A * ax + B * (ax + u[0] * h) + C * (bx - v[0] * h) + E * bx, A * az + B * (az + u[1] * h) + C * (bz - v[1] * h) + E * bz); } const T = track(pts, 0, .8), fit = min(p.fit & BUS && q.fit & BUS && fits(T, 1.15) ? 3 : 0 || fits(T, .85) ? 1 : 0, 3); if (fit > (got?.fit ?? 0)) got = { T, fit }; if (got?.fit === 3) break; }
    if (got) { const s = add(got.T, { fit: got.fit, name: '', top: min(p.top, q.top), w: q.w, cluster: deg[n] > 2 ? find(n) : -1, link: 1, into: p, to: q, straight: c > .8 ? 2.2 : c < 0 ? .6 : 1 }); s.next = [q]; p.next.push(s); s.w = q.w; }
  }
  // drop everything that leads nowhere. Streets that leave the map (1), or run on where the map has a hole (2), count as going somewhere: cars leave there once nobody looks.
  const live = () => { let n = 0; for (const [kind, key] of [[CAR, 'car'], [BUS, 'bus']]) { for (const s of segs) { s[key] = !!(s.fit & kind) && !s.off; if (!s.link && s.exit === undefined) { const e = s.t.n - 1; s.exit = max(abs(s.t.x[e]) - 712, abs(s.t.z[e]) - 592) > -8 ? 1 : s.len > 14 && !s.next.length && from[s.b].some(q => q.e !== s.e) ? 2 : 0; } } for (let go = true; go;) { go = false; for (const s of segs) if (s[key] && !s.exit && !s.next.some(n => n[key])) { s[key] = false; go = true; } } for (const s of segs) if (s[key] && !s.link) n += s.len * (s.w[0] + .1); } return n; };
  // too narrow for two cars to pass between the parked ones: make the street one-way, the way that keeps most of the net alive
  const slim = new Map(); for (const s of segs) if (s.slim && s.fit) { let l = slim.get(s.slim); if (!l) slim.set(s.slim, l = { ax: dir(s.t, 0), on: [[], []] }); const d = dir(s.t, 0); l.on[d[0] * l.ax[0] + d[1] * l.ax[1] > 0 ? 0 : 1].push(s); }
  for (let round = 0; round < 2; round++) for (const l of slim.values()) { await breathe(); const score = [0, 1].map(k => { l.on[k].forEach(s => s.off = false); l.on[1 - k].forEach(s => s.off = true); return live(); }), k = score[1] > score[0] ? 1 : 0; l.on[k].forEach(s => s.off = false); l.on[1 - k].forEach(s => s.off = true); } live();
  for (const s of segs) if (s.car || s.bus) s.v = limits(s.t, s.top, 2);
  // signals at crossings: the stop line stands 3.4 m before the middle
  for (const [cx, cz, kind] of roads.c) if (kind === 1) for (const s of segs) if (!s.link && s.car) { let b = 1e9, k = 0; for (let i = 0; i < s.t.n; i++) { const d = hypot(s.t.x[i] - cx / 10, s.t.z[i] - cz / 10); if (d < b) { b = d; k = i; } } if (b > (k === s.t.n - 1 ? 7 : s.e.w / 2 + 1)) continue; const at = k === s.t.n - 1 ? s.len - .4 : k * s.t.d - 3.4; if (at > 2) s.stops.push({ s: at, off: ((floor(cx / 300) * 7.3 + floor(cz / 300) * 11.9) % 36 + 36) % 36 }); }
  const memo = new Map(), clash = (a, b) => { if (a === b || a.link && b.link && a.into === b.into) return false; const k = min(a.id, b.id) * 8192 + max(a.id, b.id); let r = memo.get(k); if (r === undefined) { r = false; for (let i = 0; i < a.t.n && !r; i += 2) for (let j = 0; j < b.t.n; j += 2) if ((a.t.x[i] - b.t.x[j]) ** 2 + (a.t.z[i] - b.t.z[j]) ** 2 < 8.4) { r = true; break; } memo.set(k, r); } return r; };
  return { segs, clash };
}
const red = (off, t) => (t + off) % 36 < 10;

// ---------------------------------------------------------------- signs
const DEST = ['Edgbaston Village', 'Wolverhampton', '24  Harborne', '50  Kings Heath', '82  Bearwood', '61  Frankley', '74  Dudley', '16  Hamstead', '24', '50', '82', '61', '74', '16'];
function signs(phone) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 64 * DEST.length; const g = c.getContext('2d'); g.fillStyle = '#050505'; g.fillRect(0, 0, c.width, c.height); g.textBaseline = 'middle'; g.textAlign = 'center';
  DEST.forEach((t, i) => { g.font = '600 46px "Arial Narrow", Arial, sans-serif'; g.fillStyle = '#ffb52e'; g.fillText(t, 256, i * 64 + 34, 490); }); g.fillStyle = 'rgba(0,0,0,.42)'; for (let i = 0; i < 512; i += 4) g.fillRect(i, 0, 1, c.height); for (let i = 0; i < c.height; i += 4) g.fillRect(0, i, 512, 1);
  const t = new THREE.CanvasTexture(thin(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = phone ? 2 : 8; const m = new THREE.MeshBasicMaterial({ map: t, color: 0xffffff }); m.color.multiplyScalar(1.7);
  m.onBeforeCompile = s => { s.vertexShader = 'attribute vec4 part;\n' + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = part.xy + uv * part.zw;'); }; return m;
}
function materials(W) {
  const paint = cityLight(streetShine(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .45, clearcoat: .8, clearcoatRoughness: .06 }), .3), W);
  const lit = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 }); lit.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * (max(vColor.r, max(vColor.g, vColor.b)) > 1.2 ? 1. : .2);').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= .5; reflectedLight.indirectSpecular *= .2;'); };
  const glass = glassMaterial(.4, W, 0x070a0c);
  return { paint, lit, glass };
}

// ---------------------------------------------------------------- the module
export async function create(ctx) {
  const { W, phone } = ctx, R = rng(2611), group = new THREE.Group(), eyes = sight(W), M = materials(W), MAXCARS = phone ? 12 : 23, MAXBUS = phone ? 2 : 6, obstacles = [], pool = [], _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _n = new THREE.Matrix4(), A = {}, B = {};

  // drawing: one instanced mesh per model part, refilled every frame with what can be seen
  const parts = {}; const part = (name, geo, mat, cap, cast) => { const m = new THREE.InstancedMesh(geo, mat, cap); m.frustumCulled = false; m.count = 0; m.castShadow = !!cast; m.receiveShadow = mat !== M.glass; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (mat === M.glass) m.renderOrder = 5; group.add(m); (parts[name] ??= []).push(m); return m; };
  const put = (name, m) => { for (const o of parts[name]) if (o.count < o.instanceMatrix.count) o.setMatrixAt(o.count++, m); };
  const bus = busModel(rng(77)), tram = tramModel(rng(5)); for (const k of ['paint', 'lit', 'glass']) part('bus', bus.K.geometry(k), M[k], MAXBUS, k === 'paint'); part('wheel', wheelModel(), M.paint, MAXBUS * 4, true);
  await breathe(); const TRAMS = phone ? 2 : 3; for (const n of ['cab', 'hang', 'mid']) for (const k of ['paint', 'lit', 'glass']) part(n, tram[n].geometry(k), M[k], TRAMS * (n === 'mid' ? 1 : 2), k === 'paint'); for (const k of ['paint', 'glass']) part('leaf', tram.leaf.geometry(k), M[k], TRAMS * 8, k === 'paint');
  const shade = new THREE.PlaneGeometry(1, 1, 3, 3).rotateX(-PI / 2); { const p = shade.attributes.position, c = []; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); if (abs(x) < .4) p.setX(i, sign(x) * .34); if (abs(z) < .4) p.setZ(i, sign(z) * .44); c.push(0, 0, 0, abs(x) > .4 || abs(z) > .4 ? 0 : .72); } shade.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); }
  part('shade', shade, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }), MAXBUS + TRAMS * 5, false); const dark = (m, w, l) => put('shade', _n.compose(_p.set(0, .02, 0), _q.identity(), _s.set(w, 1, l)).premultiply(m)) ?? _s.set(1, 1, 1);
  await breathe(); const board = part('board', new THREE.PlaneGeometry(1, 1), signs(phone), MAXBUS * 3 + TRAMS * 2, false), uvs = new THREE.InstancedBufferAttribute(new Float32Array((MAXBUS * 3 + TRAMS * 2) * 4), 4); board.geometry.setAttribute('part', uvs);
  const label = (base, x, y, z, yaw, pitch, w, h, row, u = 0, uw = 1) => { if (board.count >= uvs.count) return; _e.set(pitch, yaw, 0); _n.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s.set(w, h, 1)).premultiply(base); _s.set(1, 1, 1); uvs.setXYZW(board.count, u, 1 - (row + 1) / DEST.length, uw, 1 / DEST.length); put('board', _n); };

  const fleet = await makeCars(ctx, MAXCARS), size = k => ({ len: CAR_SIZE[k].length, hw: CAR_SIZE[k].width / 2, wb: CAR_SIZE[k].wheelbase, fo: CAR_SIZE[k].front - CAR_SIZE[k].wheelbase / 2, rim: CAR_SIZE[k].wheel }); group.add(fleet.group);

  // ---- tram lines: two routes, each made of runs that meet end to end
  const { runs, stops } = W.tram, all = [...runs, ...W.things.rails], meet = (a, b) => all.find(l => l.length < 90 && hypot(l[0] - a.at(-2), l[1] - a.at(-1)) < 1 && hypot(l.at(-2) - b[0], l.at(-1) - b[1]) < 1) ?? [], cell = new Map();
  const routes = [[runs[0], runs[3]], [runs[2], runs[1]]].map(([a, b], r) => { const t = track([...a, ...meet(a, b), ...b], 3); t.v = limits(t, 7.4, .85); t.y = new Float32Array(t.n); const h = new Float32Array(t.n); for (let i = 0; i < t.n; i++) { h[i] = W.y(t.x[i], t.z[i]); const x = t.x[i] / 4 | 0, z = t.z[i] / 4 | 0; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const k = (x + p) * 9973 + z + q; let l = cell.get(k); if (!l) cell.set(k, l = []); l.push(r, i); } } for (let i = 0; i < t.n; i++) { let s = 0, n = 0; for (let j = max(0, i - 4); j <= min(t.n - 1, i + 4); j++) { s += h[j]; n++; } t.y[i] = s / n; }
    t.stops = stops.map(([x, z]) => { let b = 1e9, k = 0; for (let i = 0; i < t.n; i++) { const d = hypot(t.x[i] - x, t.z[i] - z); if (d < b) { b = d; k = i; } } return b < 1.6 ? k * t.d + 16.5 : 0; }).filter(s => s > 40).sort((a, b) => a - b); t.row = r ? 0 : 1; return t; });
  const trackAt = (x, z, r = 2.6) => { const l = cell.get((x / 4 | 0) * 9973 + (z / 4 | 0)); if (!l) return null; let b = r * r, o = null; for (let i = 0; i < l.length; i += 2) { const t = routes[l[i]], k = l[i + 1], d = (t.x[k] - x) ** 2 + (t.z[k] - z) ** 2; if (d < b) { b = d; o = { r: l[i], s: k * t.d, d: 0 }; } } if (o) o.d = sqrt(b); return o; };
  await breathe(); const net = await roadNet(W, trackAt), { segs, clash } = net;

  // ---- trams
  const LEN = 33, trams = Array.from({ length: TRAMS }, (_, i) => ({ r: i % 2, s: 0, v: 0, wait: 0, door: 0, stop: 0, gong: 0, held: false, c: Array.from({ length: 26 }, () => ({ x: 0, z: 0, r: 1.4 })), on: false }));
  const nearest = (t, x, z) => { let b = 1e9, k = 0; for (let i = 0; i < t.n; i += 3) { const d = (t.x[i] - x) ** 2 + (t.z[i] - z) ** 2; if (d < b) { b = d; k = i; } } return [k * t.d, sqrt(b)]; };
  const tramSeen = (t, s) => { for (let d = 0; d <= LEN; d += 8) { along(routes[t], s - d, A); if (eyes.seen(A.x, A.z, 3.2, 40)) return true; } return false; };
  const setTram = (t, r, s) => { t.r = r; t.s = s; t.v = routes[r].v[clamp(s / routes[r].d | 0, 0, routes[r].n - 1)] * .8; t.wait = 0; t.door = 0; t.stop = routes[r].stops.findIndex(q => q > s + 1); if (t.stop < 0) t.stop = 99; };
  const freeTrack = (me, r, s, gap = 95) => trams.every(o => o === me || o.r !== r || abs(o.s - s) > gap);
  function driveTram(t, dt, time, pl, vehicles) {
    const T = routes[t.r]; let vt = T.v[clamp(t.s / T.d | 0, 0, T.n - 1)]; for (let d = 2; d < 34; d += 2) { const i = (t.s + d) / T.d | 0; if (i < T.n) vt = min(vt, sqrt(T.v[i] ** 2 + 1.8 * d)); }
    let hard = Infinity, block = false; const ahead = (x, z, r, room) => { for (let d = -1; d < 42; d += 1.2) { along(T, t.s + d, A); if ((A.x - x) ** 2 + (A.z - z) ** 2 < (1.45 + r) ** 2) { hard = min(hard, d - r - room); return true; } } return false; };
    along(T, t.s, B); if (hypot(pl.x - B.x, pl.z - B.z) < 46 && ahead(pl.x, pl.z, .75, 2.4)) block = true;
    for (const v of vehicles) if (v.on && hypot(v.x - B.x, v.z - B.z) < 46) for (const c of v.c) ahead(c.x, c.z, c.r - .3, 2.5);
    for (const o of trams) if (o !== t && o.r === t.r && o.s > t.s && o.s - LEN - t.s < 60) hard = min(hard, o.s - LEN - t.s - 12);
    const stop = T.stops[t.stop]; if (stop !== undefined) { const d = stop - t.s; if (d < .25 && t.wait <= 0) { t.wait = 14; t.v = 0; } else vt = min(vt, sqrt(1.7 * max(0, d))); }
    if (t.wait > 0) { t.wait -= dt; vt = 0; t.door = clamp(t.door + (t.wait > 2.2 ? dt : -dt) * .7, 0, 1); if (t.wait <= 0) { t.door = 0; t.stop++; } }
    if (hard < Infinity) vt = min(vt, sqrt(3.4 * max(0, hard))); const need = hard > .2 ? t.v * t.v / (2 * hard) : 9; t.v = t.v > vt ? max(vt, t.v - (hard < Infinity ? max(1.8, min(need * 1.2, 9)) : 1.7) * dt) : min(vt, t.v + .75 * dt); if (hard <= 0) t.v = 0; t.held = block && t.v < .2; t.s += t.v * dt;
    if (block && hard < 26 && time > t.gong) { t.gong = time + (t.v < .1 ? 5 : 2.6); gong(hypot(pl.x - B.x, pl.z - B.z)); }
  }
  function placeTram(t, pl, first) {                                      // out of sight, a tram jumps to where the rider will soon meet it
    const T = routes[t.r], end = t.s - LEN > T.len, [sp, dp] = nearest(T, pl.x, pl.z); if (!end && !first && (dp > 170 || t.s - LEN < sp + 170 && t.s > sp - 700)) return; if (!end && !first && tramSeen(t.r, t.s)) return;
    const i = trams.indexOf(t); for (let q = 0; q < 6; q++) { const r = first ? i % 2 : (R() < .5) ^ (trams.filter(o => o !== t && o.r === t.r).length > 1) ? t.r : 1 - t.r, [s0, d] = nearest(routes[r], pl.x, pl.z), s = d > 240 ? first ? 300 + i * 500 : 0 : clamp(s0 - (first ? [70, 40, 420][i] : 210 + R() * 230), 0, routes[r].len); if (freeTrack(t, r, s) && (first || !tramSeen(r, s))) { setTram(t, r, s); return; } } if (end) { t.s = T.len + LEN + 1; t.v = 0; }
  }
  const inMap = (x, z) => abs(x) < 716 && abs(z) < 596, bogie = (T, s, o) => { along(T, s + .9, A); along(T, s - .9, B); o.x = (A.x + B.x) / 2; o.z = (A.z + B.z) / 2; o.h = atan2(A.x - B.x, A.z - B.z); const k = clamp(s / T.d, 1, T.n - 2.001), i = k | 0; o.y = lerp(T.y[i], T.y[i + 1], k - i); o.p = atan2(T.y[min(i + 2, T.n - 1)] - T.y[max(i - 2, 0)], 4 * T.d); return o; };
  const b1 = {}, b2 = {}, b3 = {}, turnM = new THREE.Matrix4().makeRotationY(PI);
  const pose = (x, y, z, h, p) => _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(-p, h, 0)), _s), tip = (b, d) => [b.x + sin(b.h) * d, b.y + Math.tan(b.p) * d, b.z + cos(b.h) * d];
  function drawTram(t) {
    const T = routes[t.r]; bogie(T, t.s - 3.9, b1); bogie(T, t.s - 16.5, b2); bogie(T, t.s - 29.1, b3); let n = 0; t.on = false; const row = T.row, slide = t.door * t.door * (3 - 2 * t.door), out = min(1, t.door * 5) * .07;
    const leaves = (m, z0) => { for (const [k, s] of [[z0 + .32, 1], [z0 - .32, -1]]) { _n.makeTranslation(1.29 + out, 0, k + s * slide * .62).premultiply(m); put('leaf', _n); } };
    const show = (name, x, y, z, h, p, flip) => { if (!inMap(x, z)) return; t.on = true; if (!eyes.draw(x, z, 6)) return; const m = pose(x, y, z, h, p).clone(); if (flip) m.multiply(turnM); put(name, m); dark(m, 3.1, name === 'cab' ? 9 : name === 'hang' ? 7 : 4.6); if (name === 'cab') { label(m, 0, 2.47, 3.35, 0, -.55, 1.15, .2, row); if (!flip) leaves(m, -3.07); } if (name === 'hang') leaves(m, 0); };
    show('cab', b1.x, b1.y, b1.z, b1.h, b1.p); show('mid', b2.x, b2.y, b2.z, b2.h, b2.p); show('cab', b3.x, b3.y, b3.z, b3.h, b3.p, true);
    const J = [tip(b1, -4.2), tip(b2, 2), tip(b2, -2), tip(b3, 4.2)]; for (const k of [0, 2]) { const a = J[k], b = J[k + 1], h = atan2(a[0] - b[0], a[2] - b[2]); show('hang', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, h, atan2(a[1] - b[1], hypot(a[0] - b[0], a[2] - b[2]))); }
    for (let d = .9; n < 26; d += 1.25) { along(T, t.s - min(d, LEN - .9), A); const c = t.c[n++]; c.x = A.x; c.z = A.z; }
  }

  // ---- cars and buses
  const fleetOf = [], KINDS = ['hatch', 'hatch', 'hatch', 'city', 'estate', 'suv', 'suv', 'van', 'lwb', 'cab', 'cab'];
  for (let i = 0; i < MAXCARS + MAXBUS; i++) { const isBus = i >= MAXCARS, t = KINDS[R() * KINDS.length | 0], z = isBus ? { len: 10.9, hw: 1.275, wb: 5.8, fo: 2.72, rim: .47 } : size(t), n = isBus ? 6 : 3; fleetOf.push({ i, bus: isBus, type: isBus ? 'bus' : t, key: isBus ? 'bus' : 'car', ...z, livery: t === 'lwb' && !isBus ? 1 + i % 7 : 0, col: t === 'lwb' ? LIVERIES[i % 7][1] : t === 'cab' ? 0x101113 : CAR_COLOURS[R() * CAR_COLOURS.length | 0], brake: 0, row: 2 + i % 6, route: [], s: 0, v: 0, roll: 0, steer: 0, locks: new Set(), wait: 0, stuck: 0, on: false, x: 0, y: 0, z: 0, h: 0, p: 0, mood: .86 + R() * .24, c: Array.from({ length: n }, () => ({ x: 0, z: 0, r: isBus ? 1.36 : .98 })) }); }
  const total = v => { let l = 0; for (const s of v.route) l += s.len; return l; }, spot = (v, d, o) => { for (let i = 0; i < v.route.length; i++) { const s = v.route[i]; if (d <= s.len || i === v.route.length - 1) return along(s.t, d, o); d -= s.len; } return o; };
  const want = (n, v) => (n.w[v.bus ? 1 : 0] + (v.bus ? .005 : .05)) * n.straight * (n.to.exit ? .3 : 1);
  const pick = (s, v) => { let w = 0; for (const n of s.next) if (n[v.key]) w += s.link ? 1 : want(n, v); w *= R(); for (const n of s.next) if (n[v.key]) { w -= s.link ? 1 : want(n, v); if (w <= 0) return n; } return s.next.find(n => n[v.key]); };
  const grow = v => { let l = total(v), g = 0; while ((l < v.s + 62 || v.route.at(-1).cluster >= 0) && g++ < 40) { const n = pick(v.route.at(-1), v); if (!n) break; v.route.push(n); l += n.len; } return l; };
  function settle(v) {                                                    // both axles stand on the path, the body lies between them
    spot(v, v.s - v.fo, A); spot(v, v.s - v.fo - v.wb, B); const dx = A.x - B.x, dz = A.z - B.z, l = hypot(dx, dz) || 1, u = dx / l, w = dz / l, m = v.len / 2 - v.fo - v.wb / 2; v.x = (A.x + B.x) / 2 + u * 0; v.z = (A.z + B.z) / 2 + w * 0; v.h = atan2(u, w); v.ax = A.x; v.az = A.z; v.bx = B.x; v.bz = B.z;
    const ya = W.ground(A.x, A.z), yb = W.ground(B.x, B.z); v.y = (ya + yb) / 2; v.p = atan2(ya - yb, l); const n = v.c.length, e = v.len / 2 - v.c[0].r * .8, f = v.fo + v.wb / 2 - v.len / 2; for (let i = 0; i < n; i++) { const d = f + lerp(e, -e, i / (n - 1)); v.c[i].x = v.x + u * d; v.c[i].z = v.z + w * d; } spot(v, v.s - v.fo + 1.4, A); let k = atan2(A.x - v.ax, A.z - v.az) - v.h; k = atan2(sin(k), cos(k)); v.steer += (clamp(k * 1.4, -.6, .6) - v.steer) * .35;
  }
  const hiddenAt = v => !v.c.some((c, i) => (i === 0 || i === v.c.length - 1 || i === v.c.length >> 1) && eyes.seen(c.x, c.z, v.bus ? 4.1 : 1.4, 34));
  const lots = { car: [], bus: [] }; for (const k of ['car', 'bus']) for (const s of segs) if (s[k] && !s.link && s.len > (k === 'bus' ? 14 : 8) && s.cluster < 0 && s.w[k === 'bus' ? 1 : 0] > 0) lots[k].push(s);
  function placeCar(v, pl, first) {
    const L = lots[v.key], j = v.bus ? 1 : 0; let sum = 0; for (const s of L) { const i = s.t.n >> 1, d = hypot(s.t.x[i] - pl.x, s.t.z[i] - pl.z); s.pw = d < 330 ? s.w[j] * s.len * (d < 210 ? 1 : .35) : 0; sum += s.pw; } if (!sum) return false;
    for (let q = 0; q < (first ? 14 : 3); q++) { let w = R() * sum, s = L[0]; for (const o of L) if ((w -= o.pw) <= 0) { s = o; break; } v.route = [s]; v.s = lerp(v.bus ? 12 : 5.5, s.len - .5, R()); if (v.s > s.len || v.s < v.len) continue; if (s.trams.length && s.trams.some(z => v.s > z.a - 3 && v.s - v.len < z.b + 3)) continue; settle(v);
      if (v.c.some(c => hypot(c.x - pl.x, c.z - pl.z) < 9) || fleetOf.some(o => o !== v && o.on && hypot(o.x - v.x, o.z - v.z) < 30 && o.c.some(c => v.c.some(e => hypot(c.x - e.x, c.z - e.z) < 4.2)))) continue; if (!first && !hiddenAt(v)) continue;
      v.v = s.v[v.s / s.t.d | 0] * .6; v.on = true; v.stuck = 0; v.locks.clear(); grow(v); return true; }
    v.on = false; return false;
  }
  const PX = new Float32Array(40), PZ = new Float32Array(40), held = new Map();
  function drive(v, dt, time, pl, fx, fz) {
    grow(v); let base = 0, vt = 99; const brake = v.bus ? 1.7 : 2.3, look = min(46, v.v * v.v / (2 * brake) + v.v * .6 + 7), stopAt = d => { vt = min(vt, sqrt(2 * brake * max(0, d))); };
    let need = 0; const urgent = d => { need = max(need, v.v * v.v / (2 * max(.15, d))); };
    let waiting = false; for (let i = 0; i < v.route.length; i++) {        // what the road itself asks for
      const s = v.route[i], a = base - v.s, top = v.mood; if (a > look) break;
      for (let q = max(0, floor((v.s - base) / s.t.d)); q < s.t.n; q += 2) { const d = max(0, base + q * s.t.d - v.s); if (d > look) break; vt = min(vt, sqrt((s.v[q] * top) ** 2 + 2 * brake * d)); }
      if (s.cluster >= 0 && !v.locks.has(s.cluster) && a > -1.5) {         // ask for the junction: nobody inside whose way crosses mine, and room behind it
        const mine = []; let j = i, end = base; while (j < v.route.length && v.route[j].cluster === s.cluster) { mine.push(v.route[j]); end += v.route[j].len; j++; }
        let ok = true; for (const o of fleetOf) if (ok && o !== v && o.on && o.locks.has(s.cluster)) for (const x of o.route) if (x.cluster === s.cluster && mine.some(m => clash(m, x))) { ok = false; break; }
        if (ok) for (let d = 1; d < v.len + 2.5 && ok; d += 2) { spot(v, end + d, A); for (const o of fleetOf) if (o !== v && o.on && o.v < 2.2 && abs(o.x - A.x) < 9 && abs(o.z - A.z) < 9 && o.c.some(c => (c.x - A.x) ** 2 + (c.z - A.z) ** 2 < 3)) { ok = false; break; } }
        if (ok) v.locks.add(s.cluster); else { stopAt(a - .7); waiting = true; break; }
      }
      for (const z of s.trams) { const d = base + z.a - v.s; if (d < -.3 || d > look) continue; for (const t of trams) if (t.on && t.r === z.r && z.s > t.s - LEN - 4 && z.s0 < t.s + 9 + t.v * 6 && !t.held) { stopAt(d - 2.2); waiting = true; } }
      let gate = false; for (const g of s.stops) { const d = base + g.s - v.s; if (d > -.2 && d < look && red(g.off, time) && d > v.v * v.v / (2 * 3.4) - .5) { stopAt(d - .3); gate = waiting = true; } } if (gate) break; base += s.len;
    }
    if (v.route.at(-1).exit === 2) stopAt(total(v) - v.s - .6);
    v.waiting = waiting; const n = min(39, Math.ceil(look / 1.2)); for (let i = 0; i <= n; i++) { spot(v, v.s + i * 1.2 - .6, A); PX[i] = A.x; PZ[i] = A.z; } const ux = sin(v.h), uz = cos(v.h);
    const hit = (x, z, r) => { for (let i = 0; i <= n; i++) if ((PX[i] - x) ** 2 + (PZ[i] - z) ** 2 < r * r) return i * 1.2 - .6; return -1; };
    let blocker = null; for (const o of fleetOf) { if (o === v || !o.on || abs(o.x - v.x) > look + 14 || abs(o.z - v.z) > look + 14) continue; const c0 = ux * sin(o.h) + uz * cos(o.h), slack = c0 < -.6 || o.waiting ? -.12 : .14; for (const c of o.c) { if ((c.x - v.ax) * ux + (c.z - v.az) * uz < 0) continue; const d = hit(c.x, c.z, v.hw + c.r + slack); if (d < 0) continue; const g = d - 1.1 - (c0 > .5 ? .8 : .3), lead = max(0, o.v * c0); vt = min(vt, sqrt(lead * lead + 2 * brake * max(0, g))); if (lead < 1) urgent(g + .5); blocker = o; } }
    for (const t of trams) if (t.on) for (const c of t.c) if (abs(c.x - v.x) < look + 6 && abs(c.z - v.z) < look + 6 && (c.x - v.ax) * ux + (c.z - v.az) * uz > 0) { const d = hit(c.x, c.z, v.hw + 1.5); if (d >= 0) { stopAt(d - 1.4); urgent(d - .8); } }
    if (abs(pl.x - v.x) < look + 8 && abs(pl.z - v.z) < look + 8 && (pl.x - v.ax) * ux + (pl.z - v.az) * uz > -v.fo) { const d = hit(pl.x, pl.z, v.hw + .85); if (d >= 0) { const lead = max(0, (fx * ux + fz * uz) * ctx.player.speed), g = d - 1.7; vt = min(vt, sqrt(lead * lead * .9 + 2 * brake * max(0, g))); if (lead < 1.5) urgent(g + .6); if (g < .1 && lead < .5) vt = 0; } }
    for (const c of ctx.mods.people?.obstacles ?? []) if (abs(c.x - v.x) < look + 5 && abs(c.z - v.z) < look + 5) { const d = hit(c.x, c.z, v.hw + c.r); if (d >= 0) { stopAt(d - 1.2); urgent(d - .6); } }
    const was = v.v; v.v = v.v > vt ? max(vt, v.v - max(brake * 1.5, min(9, need * 1.15)) * dt) : min(vt, v.v + (v.bus ? .9 : 1.5) * dt); if (v.v < .03 && vt < .05) v.v = 0; v.s += v.v * dt; v.roll += v.v * dt / v.rim; v.brake += ((v.v < was - .3 * dt || v.v < .05 ? 1 : 0) - v.brake) * min(1, dt * 9); v.stuck = v.v < .1 ? v.stuck + dt : 0;
    while (v.route.length > 1 && v.route[0].len < v.s - v.len - 3) { v.s -= v.route[0].len; v.route.shift(); }
    if (v.locks.size) for (const k of v.locks) { let e = 0, keep = false; for (const s of v.route) { e += s.len; if (s.cluster === k && e > v.s - v.len - .6) { keep = true; break; } if (e - s.len > v.s + 25) break; } if (!keep) v.locks.delete(k); }
    settle(v);
  }

  // ---- the gong: two struck bars, a fourth apart
  function gong(d) {
    if (!ctx.player.started) return; try { const a = ctx.audio ??= new AudioContext(), t = a.currentTime + .02, out = a.createGain(); out.gain.value = .22 / (1 + d / 14); out.connect(a.destination); for (const [f, at] of [[698, 0], [523, .24]]) for (const [m, g, l] of [[1, 1, 1.3], [2.76, .35, .6], [5.4, .16, .25]]) { const o = a.createOscillator(), e = a.createGain(); o.frequency.value = f * m; e.gain.setValueAtTime(0, t + at); e.gain.linearRampToValueAtTime(g, t + at + .004); e.gain.exponentialRampToValueAtTime(.001, t + at + l); o.connect(e).connect(out); o.start(t + at); o.stop(t + at + l); } } catch { /* no sound, no harm */ }
  }

  let started = false, lx = 0, lz = 0, turn = 0;
  function update(dt, time) {
    const pl = ctx.player.pos, h = ctx.player.heading, fx = sin(h), fz = -cos(h); eyes.look(ctx.camera); const jump = !started || hypot(pl.x - lx, pl.z - lz) > 60; lx = pl.x; lz = pl.z;
    if (jump) { started = true; for (const v of fleetOf) v.on = false; for (const t of trams) t.s = -9999; for (const t of trams) placeTram(t, pl, true); for (const v of fleetOf) placeCar(v, pl, true); }
    for (const t of trams) { driveTram(t, dt, time, pl, fleetOf); placeTram(t, pl, false); }
    turn = (turn + 1) % fleetOf.length; const v0 = fleetOf[turn];           // one a frame: is it far away, stuck or gone?
    if (!v0.on) placeCar(v0, pl, false); else if (hypot(v0.x - pl.x, v0.z - pl.z) > 270 || v0.stuck > 45 && !v0.waiting || v0.stuck > 90 || v0.route.at(-1).exit && total(v0) - v0.s < 9) { if (hiddenAt(v0)) { v0.on = false; placeCar(v0, pl, false); } }
    for (const v of fleetOf) if (v.on) { drive(v, dt, time, pl, fx, fz); if (v.route.at(-1).exit === 1 && v.s > total(v) - 1) v.on = false; }
    // draw
    for (const k in parts) for (const m of parts[k]) m.count = 0; for (const t of trams) drawTram(t);
    for (const v of fleetOf) { if (!v.on || !eyes.draw(v.x, v.z, v.bus ? 6 : 3)) { if (!v.bus) fleet.hide(v.i); continue; } if (!v.bus) { fleet.set(v.i, v.type, v.x, v.y, v.z, v.h, v.p, v.col, v.roll, v.steer, v.brake, 0, v.livery); continue; }
      const off = v.fo + v.wb / 2 - v.len / 2, m = pose(v.x + sin(v.h) * off, v.y, v.z + cos(v.h) * off, v.h, v.p).clone(); put('bus', m); dark(m, 3.1, 11.8); for (const [x, z, front] of bus.wheels) { _e.set(v.roll, front ? v.steer : 0, 0); _n.compose(_p.set(x, .47, z), _q.setFromEuler(_e), _s).premultiply(m); put('wheel', _n); }
      label(m, 0, 2.6, 5.415, 0, -.05, 1.7, .36, v.row); label(m, 1.281, 2.5, 2.9, PI / 2, 0, 1.25, .2, v.row); label(m, .3, 2.5, -5.46, PI, 0, .5, .3, v.row + 6, .39, .22); }
    fleet.commit(); for (const k in parts) for (const m of parts[k]) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; } uvs.needsUpdate = true;
    // outlines for the bike and the walkers
    let n = 0; const give = c => { if (abs(c.x - pl.x) > 60 || abs(c.z - pl.z) > 60) return; const o = pool[n] ??= { x: 0, z: 0, r: 0 }; o.x = c.x; o.z = c.z; o.r = c.r; obstacles[n++] = o; }; for (const v of fleetOf) if (v.on) v.c.forEach(give); for (const t of trams) if (t.on) t.c.forEach(give); obstacles.length = n;
  }
  /** a tram within `sec` seconds of this spot? */
  const tramNear = (x, z, sec = 5) => { const h = trackAt(x, z, 2.4); if (!h) return false; for (const t of trams) if (t.on) for (const r of [0, 1]) { if (r !== t.r) continue; const k = r === h.r ? h.s : nearest(routes[r], x, z)[0]; if (k > t.s - LEN - 2 && k < t.s + 6 + t.v * sec) return true; } return false; };
  return { group, update, obstacles, vehicles: fleetOf, trams, routes, trackAt, tramNear, segs, isRed: (x, z, t) => { const c = roads.c.find(c => c[2] === 1 && hypot(c[0] / 10 - x, c[1] / 10 - z) < 14); return !!c && red(((floor(c[0] / 300) * 7.3 + floor(c[1] / 300) * 11.9) % 36 + 36) % 36, t); } };
}
