// Outlines and roofs that fit any footprint. Points are [x, z]; an outline runs left to right as seen from outside, so the outward normal of an edge (dx, dz) is (-dz, dx).
import { ShapeUtils, Vector2 } from 'three';
const { abs, min, max, hypot } = Math;
export const area = P => { let a = 0; for (let i = 0, n = P.length; i < n; i++) { const p = P[i], q = P[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };

/** The item's footprint about its anchor: edges { ax, az, bx, bz, dx, dz, nx, nz, L, front }. Points that lie on a straight wall (within 3 cm) go, so that windows can be set out along it. */
export function edges(p, front, X, Z) {
  let P = [], f = []; const n = p.length / 2; for (let i = 0; i < n; i++) { P.push([p[i * 2] - X, p[i * 2 + 1] - Z]); f.push(false); } for (const i of front || []) f[i] = true;
  if (area(P) > 0) { P.reverse(); f = f.map((_, k) => f[(2 * n - 2 - k) % n]); }
  for (let i = 0; P.length > 3 && i < P.length;) { const m = P.length, h = (i + m - 1) % m, a = P[h], b = P[i], c = P[(i + 1) % m], l = hypot(c[0] - a[0], c[1] - a[1]), d = l < .05 ? 0 : abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / l, on = (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) > 0; if (hypot(b[0] - a[0], b[1] - a[1]) < .04 || d < .03 && on) { f[h] = f[h] || f[i]; P.splice(i, 1); f.splice(i, 1); i = max(0, i - 1); } else i++; }
  return edgesOf(P, f);
}
export function edgesOf(P, f = []) { return P.map((a, i) => { const b = P[(i + 1) % P.length], x = b[0] - a[0], z = b[1] - a[1], L = hypot(x, z) || 1e-6; return { i, ax: a[0], az: a[1], bx: b[0], bz: b[1], dx: x / L, dz: z / L, nx: -z / L, nz: x / L, L, front: !!f[i] }; }); }
export const inside = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if (a[1] > z !== b[1] > z && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
/** Triangles of an outline, as triples of points. */
export function tris(P) { return ShapeUtils.triangulateShape(P.map(p => new Vector2(p[0], p[1])), []).map(t => { const q = t.map(i => P[i]); return area(q) > 0 ? q.reverse() : q; }); }

/** The parts of an outline (any shape) where (p - o).n <= 0. */
export function cut(P, ox, oz, nx, nz) {
  const n = P.length, d = P.map(p => (p[0] - ox) * nx + (p[1] - oz) * nz), ins = d.map(v => v <= 1e-5); if (ins.every(v => v)) return [P]; if (d.every(v => v > -1e-3)) return [];
  let s = 0; while (ins[s] || !ins[(s + 1) % n]) if (++s >= n) return [P]; const C = [], T = [], X = (i, j) => { const k = d[i] / (d[i] - d[j]), a = P[i], b = P[j]; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; }, par = q => -(q[0] - ox) * nz + (q[1] - oz) * nx; let c = null;
  for (let k = 0; k < n; k++) { const i = (s + k) % n, j = (i + 1) % n; if (!ins[i] && ins[j]) { const q = X(i, j); c = { pts: [q], t0: par(q) }; C.push(c); T.push([c.t0, c, 0]); c.pts.push(P[j]); } else if (ins[i] && ins[j]) c.pts.push(P[j]); else if (ins[i]) { const q = X(i, j); c.pts.push(q); T.push([par(q), c, 1]); } }
  T.sort((a, b) => a[0] - b[0]); const next = new Map(); for (let i = 0; i + 1 < T.length; i += 2) { const [a, b] = [T[i], T[i + 1]]; if (a[2] === b[2]) return [C.flatMap(q => q.pts)]; next.set(a[2] ? a[1] : b[1], a[2] ? b[1] : a[1]); }
  const out = []; for (const q of C) { if (q.used) continue; const r = []; for (let w = q; w && !w.used; w = next.get(w)) { w.used = true; r.push(...w.pts); } const e = r.filter((p, i) => { const b = r[(i + 1) % r.length]; return hypot(p[0] - b[0], p[1] - b[1]) > .01; }); if (e.length > 2 && abs(area(e)) > .05) out.push(e); } return out;
}
const bend = (P, i) => { const n = P.length, a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n], x = b[0] - a[0], z = b[1] - a[1], X = c[0] - b[0], Z = c[1] - b[1]; return (x * Z - z * X) / (hypot(x, z) * hypot(X, Z) + 1e-9); };
/** An outline as wings: the largest bulging shapes that fit into it, overlapping where they meet. Each gets a roof of its own and the valleys come by themselves. */
export function wings(P) {
  const all = []; if (P.filter((_, i) => bend(P, i) > .05).length > 7) return [];
  (function go(Q, deep) { let r = -1, w = .05; for (let i = 0; i < Q.length; i++) { const b = bend(Q, i); if (b > w) { w = b; r = i; } } if (r < 0 || deep > 7 || all.length > 60) { if (r < 0) all.push(Q); return; } const n = Q.length, v = Q[r]; for (const [a, b] of [[Q[(r + n - 1) % n], v], [v, Q[(r + 1) % n]]]) { const l = hypot(b[0] - a[0], b[1] - a[1]); for (const q of cut(Q, v[0], v[1], -(b[1] - a[1]) / l, (b[0] - a[0]) / l)) if (abs(area(q)) > 5) go(q, deep + 1); } })(P, 0);
  all.sort((a, b) => area(a) - area(b)); const out = []; for (const q of all) if (out.length < 6 && !out.some(o => { const E = edgesOf(o); return q.every(p => E.every(e => (p[0] - e.ax) * e.nx + (p[1] - e.az) * e.nz < .35)); })) out.push(q); return out;
}
// one side of a bulging shape: keep where f <= 0; every point remembers what the edge that starts there was cut by
function trim(P, f, tag) { const o = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], u = f(a), v = f(b); if (u <= 1e-6) o.push(a); if (u <= 1e-6 !== v <= 1e-6) { const k = u / (u - v), q = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, u <= 1e-6 ? tag : a[2]]; o.push(q); } } return o; }

/** A shop's front range keeps its ridge along the street; what runs further back starts behind that ridge. */
function ranges(W, m) { const d = p => -((p[0] - m.ax) * m.nx + (p[1] - m.az) * m.nz), t = p => p[0] * m.dx + p[1] * m.dz, wide = w => max(...w.map(t)) - min(...w.map(t)), M = W.reduce((a, w) => wide(w) * (min(...w.map(d)) < .5 ? 1 : .2) > wide(a) * (min(...a.map(d)) < .5 ? 1 : .2) + .3 ? w : a), h = (max(...M.map(d)) + min(...M.map(d))) / 2; return [M, ...W.filter(w => w !== M).flatMap(w => cut(w, m.ax - m.nx * h, m.az - m.nz * h, m.nx, m.nz)).map(w => { w.rear = true; return w; })]; }

/** A pitched roof on an outline. gable(edge, wing) says which edges stand up as gables, H = height of the ridge above the eaves, [lo, hi, nice] = pitches (rise over run) that suit the covering.
 *  Too wide for its height: the slopes stop at H and a flat top closes them, as on any big Victorian block. Returns { tan, faces: [{ e, pts: [x, z, h, tag] }], tops: [flat outlines at H], gables: [{ i, pts: [u, h] }], eaves: [{ i, u0, u1 }] }. */
export function pitched(E, gable, H, lo, nice, street) {
  const P = E.map(e => [e.ax, e.az]); let W = wings(P); if (!W.length) return null; if (street) W = ranges(W, street); const R = { tan: 1, H, faces: [], tops: [], gables: [], eaves: [], inner: [] }, D = (e, p) => -((p[0] - e.ax) * e.nx + (p[1] - e.az) * e.nz); let top = 0; const work = [];
  for (const w of W) {
    const C = edgesOf(w); C.rear = w.rear; for (const c of C) { c.on = E.filter(e => e.nx * c.nx + e.nz * c.nz > .999 && abs((c.ax - e.ax) * e.nx + (c.az - e.az) * e.nz) < .08); c.src = c.on[0]; } for (const c of C) c.up = c.src ? gable(c.src, c, C) : true; let S = C.filter(c => !c.up);
    if (S.length < 2 || !S.some(a => S.some(b => a.dx * b.dx + a.dz * b.dz < -.7))) { for (const c of C) c.up = false; S = C; }
    const faces = S.map(e => { let q = w.map((p, i) => [p[0], p[1], C[i].up ? -2 - i : -1]); for (const o of S) if (o !== e && q.length) q = trim(q, p => D(e, p) - D(o, p), o.i); return { e, q }; }).filter(f => f.q.length > 2); let m = 0; for (const f of faces) for (const p of f.q) m = max(m, D(f.e, p)); top = max(top, m); work.push({ w, C, S, faces });
  }
  R.tan = H / max(top, .1); if (R.tan < lo) R.tan = nice; const cap = H / R.tan;
  for (const { w, C, S, faces } of work) {
    let m = 0; for (const { e, q } of faces) { for (const p of q) m = max(m, D(e, p)); const c = trim(q, p => D(e, p) - cap, -99); if (c.length > 2) R.faces.push({ e, pts: c.map(p => [p[0], p[1], D(e, p) * R.tan, p[2]]) }); }
    if (m > cap + .02) { let q = w.map(p => [p[0], p[1], 0]); for (const o of S) q = trim(q, p => cap - D(o, p), 0); if (q.length > 2) R.tops.push(q); }
    // an end that does not stand on an outer wall is closed too: every wing is a whole little roof
    for (const c of C) if (c.up && c.on.reduce((a, e) => { const u = (c.ax - e.ax) * e.dx + (c.az - e.az) * e.dz; return a + max(0, min(e.L, u + c.L) - max(0, u)); }, 0) < c.L - .1) { const pts = [0, .125, .25, .375, .5, .625, .75, .875, 1].map(k => { const p = [c.ax + c.dx * c.L * k, c.az + c.dz * c.L * k]; let h = H; for (const s of S) h = min(h, D(s, p) * R.tan); return [k * c.L, max(h, 0)]; }); R.inner.push({ e: c, pts }); }
    for (const c of C) for (const e of c.on) {
      const a = (c.ax - e.ax) * e.dx + (c.az - e.az) * e.dz, u0 = max(0, a), u1 = min(e.L, a + c.L); if (u1 - u0 < .05) continue; if (!c.up) { R.eaves.push({ i: e.i, u0, u1, whole: u1 - u0 > e.L - .1 }); continue; }
      const at = u => { const p = [e.ax + e.dx * u, e.az + e.dz * u]; let h = H; for (const s of S) h = min(h, D(s, p) * R.tan); return max(h, 0); }, us = [u0, u1], ln = S.map(s => { const f = u => D(s, [e.ax + e.dx * u, e.az + e.dz * u]) * R.tan, k = f(0); return [k, f(1) - k]; }); ln.push([H, 0]);
      for (let i = 0; i < ln.length; i++) for (let j = 0; j < i; j++) { const u = (ln[j][0] - ln[i][0]) / (ln[i][1] - ln[j][1]); if (u > u0 + .02 && u < u1 - .02) us.push(u); } us.sort((x, y) => x - y); const pts = us.filter((u, i) => !i || u - us[i - 1] > .005).map(u => [u, at(u)]).filter((p, i, A) => !i || i === A.length - 1 || abs((p[1] - A[i - 1][1]) * (A[i + 1][0] - p[0]) - (A[i + 1][1] - p[1]) * (p[0] - A[i - 1][0])) > .002); R.gables.push({ i: e.i, pts });
    }
  }
  return R;
}
/** A roof in parallel strips across (dx, dz): prof = [[t from, t to, h from, h to], ...] with t from 0 to 1 over a strip. For saw-teeth, rows of low gables and barrels. Returns { faces: [[x, z, h], ...], gables, walls: upright glass or sheet between strips [{ a, b, h0, h1, nx, nz }] }. */
export function strips(E, dx, dz, wide, prof, H) {
  const P = E.map(e => [e.ax, e.az]), t = p => p[0] * dx + p[1] * dz; let lo = 1e9, hi = -1e9; for (const p of P) { lo = min(lo, t(p)); hi = max(hi, t(p)); } const n = max(1, Math.round((hi - lo) / wide)), w = (hi - lo) / n, R = { faces: [], gables: [], walls: [], n, w }, cuts = [];
  for (let i = 0; i < n; i++) for (const [a, b, h0, h1] of prof) { const t0 = lo + (i + a) * w, t1 = lo + (i + b) * w; cuts.push([t0, t1, h0 * H, h1 * H]); const parts = cut(P, t0 * dx, t0 * dz, -dx, -dz).flatMap(q => cut(q, t1 * dx, t1 * dz, dx, dz)); for (const q of parts) { R.faces.push(q.map(p => [p[0], p[1], (h0 + (h1 - h0) * min(1, max(0, (t(p) - t0) / (t1 - t0)))) * H])); if (b === 1 && h1 > .3 && i < n - 1) for (let k = 0; k < q.length; k++) { const a = q[k], c = q[(k + 1) % q.length]; if (abs(t(a) - t1) < .02 && abs(t(c) - t1) < .02 && hypot(a[0] - c[0], a[1] - c[1]) > .3) R.walls.push({ a, b: c, h1: h1 * H }); } } }
  for (const e of E) { const k = e.dx * dx + e.dz * dz, t0 = t([e.ax, e.az]), pts = []; if (abs(k) < .02) { const c = cuts.find(c => t0 >= c[0] - .02 && t0 <= c[1] + .02) || cuts[0], h = c[2] + (c[3] - c[2]) * min(1, max(0, (t0 - c[0]) / (c[1] - c[0]))); if (h > .02) pts.push([0, h], [e.L, h]); } else { const S = k > 0 ? cuts : [...cuts].reverse(); for (const c of S) { let a = (c[0] - t0) / k, b = (c[1] - t0) / k, ha = c[2], hb = c[3]; if (a > b) { [a, b] = [b, a]; [ha, hb] = [hb, ha]; } const a1 = max(a, 0), b1 = min(b, e.L); if (b1 - a1 > .01) pts.push([a1, ha + (hb - ha) * (a1 - a) / (b - a)], [b1, ha + (hb - ha) * (b1 - a) / (b - a)]); } } if (pts.length) R.gables.push({ i: e.i, pts }); }
  return R;
}
