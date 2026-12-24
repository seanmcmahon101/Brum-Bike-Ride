// Where the north's traffic and walkers go: lanes and footways made from the road lines of the tiles that are loaded, a street at a time, and forgotten with them.
// tile(t, on) only notes the lines. work() turns them into chains (a street from junction to junction, across tile borders), each with its lanes, its ways across the junctions and a footway on both sides.
import { track } from '../traffic.js';
const { sin, cos, abs, min, max, sqrt, hypot, floor, ceil, round, atan2, PI } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
export const CAR = 1, BUS = 2;
const TOP = [0, 8, 10, 12, 13], BUSY = [[0, 0], [.3, 0], [1.1, .15], [2.4, .8], [4, 1.6]], WALK = [0, .8, 1, 1.1, 1.1], T = 240, WAIT = 6;   // by class: top speed (30 mph is 13.4 m/s), how much traffic and walking there is

/** the speed each point of a path allows for a given sideways push */
function limits(t, top, push) { const v = new Float32Array(t.n).fill(top); for (let i = 2; i + 2 < t.n; i++) { let d = abs(atan2(t.x[i + 2] - t.x[i], t.z[i + 2] - t.z[i]) - atan2(t.x[i] - t.x[i - 2], t.z[i] - t.z[i - 2])); if (d > PI) d = 2 * PI - d; v[i] = min(top, sqrt(push * 2 * t.d / max(d, 1e-4))); } for (let i = 0; i < 2; i++) { v[i] = min(v[i], v[2] ?? top); v[t.n - 1 - i] = min(v[t.n - 1 - i], v[t.n - 3] ?? top); } return v; }
/** unit vector along a path at point i, and at its start or end */
const way = (t, i, r = 1) => { const j = min(i + r, t.n - 1), k = max(i - r, 0), dx = t.x[j] - t.x[k], dz = t.z[j] - t.z[k], l = hypot(dx, dz) || 1; return [dx / l, dz / l]; }, tip = (t, end) => { const i = end ? t.n - 1 : 0, k = end ? max(0, i - 3) : min(3, i + t.n - 1), s = end ? 1 : -1, dx = (t.x[i] - t.x[k]) * s, dz = (t.z[i] - t.z[k]) * s, l = hypot(dx, dz) || 1; return [dx / l, dz / l]; };

export function roadNet(ctx) {
  const { W } = ctx, S = W.surface, ok = (x, z) => S(x, z) === 1, nodes = new Map(), tiles = new Map(), lanes = new Set(), feet = new Set(), queue = []; let dirty = false, version = 0, ids = 1;
  const key = (x, z) => (round(x * 10) + 2e5) * 4e5 + round(z * 10) + 2e5, tileKey = (x, z) => floor((x + 720) / T) * 4096 + floor((z + 600) / T);
  function node(x, z) { const k = key(x, z); for (let q = 0; q < 9; q++) { const n = nodes.get(k + [0, 1, -1, 4e5, -4e5, 4e5 + 1, 4e5 - 1, 1 - 4e5, -1 - 4e5][q]); if (n && hypot(n.x - x, n.z - z) < .12) return n; } const n = { k, x, z, s: [], inn: [], out: [], feet: [], cl: null }; n.cl = { n: [n] }; nodes.set(k, n); return n; }
  /** Does a line that stops here go on in a tile that is not here yet? */
  const wait = n => { const a = (n.x + 720) % T, b = (n.z + 600) % T; if (min(abs(a), abs(T - abs(a)), abs(b), abs(T - abs(b))) > .06) return false; for (const [p, q] of [[.3, 0], [-.3, 0], [0, .3], [0, -.3]]) { const x = n.x + p, z = n.z + q; if (W.inside(x, z) && !ctx.north?.centre?.(x, z) && !tiles.has(tileKey(x, z))) return true; } return false; };
  const edge = n => !W.inside(n.x + .5, n.z) || !W.inside(n.x - .5, n.z) || !W.inside(n.x, n.z + .5) || !W.inside(n.x, n.z - .5);

  // ---- lanes
  const fits = (t, r) => { for (let i = 0; i < t.n; i++) { const [dx, dz] = way(t, i), j = min(i + 1, t.n - 1); for (let q = 0; q < 1; q += .34) { const x = lerp(t.x[i], t.x[j], q), z = lerp(t.z[i], t.z[j], q); if (!ok(x, z) || !ok(x + dz * r, z - dx * r) || !ok(x - dz * r, z + dx * r)) return false; } } return true; };
  /** pushes a lane sideways, away from kerbs and parked cars, until something r wide each way fits */
  function nudge(t, r) {
    const n = t.n, o = new Float32Array(n), ux = new Float32Array(n), uz = new Float32Array(n), bx = t.x.slice(), bz = t.z.slice(); for (let i = 0; i < n; i++) { const [dx, dz] = way(t, i); ux[i] = dz; uz[i] = -dx; }
    for (let q = 0; q < 14; q++) { let bad = 0; for (let i = 0; i < n; i++) { const a = ok(bx[i] + ux[i] * (o[i] + r), bz[i] + uz[i] * (o[i] + r)), b = ok(bx[i] + ux[i] * (o[i] - r), bz[i] + uz[i] * (o[i] - r)); if (a !== b) { bad++; const d = a ? .16 : -.16; for (let j = max(0, i - 4); j <= min(n - 1, i + 4); j++) o[j] += d * (1 - abs(j - i) / 5) * .6; } } if (!bad) break; }
    for (let i = 0; i < n; i++) { t.x[i] = bx[i] + ux[i] * o[i]; t.z[i] = bz[i] + uz[i] * o[i]; } return t;
  }
  const lane = (t, o) => { const l = { id: ids++, t, len: t.len, next: [], red: -1, dead: false, car: false, bus: false, exit: 0, ...o }; l.v = limits(t, l.top, 2); lanes.add(l); return l; };
  /** a way from the end of lane p to the start of lane q */
  function link(p, q) {
    if (p.ch === q.ch || !p.fit || !q.fit) return; const e = p.t.n - 1, ax = p.t.x[e], az = p.t.z[e], bx = q.t.x[0], bz = q.t.z[0], u = tip(p.t, true), v = tip(q.t, false), D = hypot(bx - ax, bz - az), c = u[0] * v[0] + u[1] * v[1], left = u[0] * v[1] - u[1] * v[0] < 0; if (D > 45 || c < -.75) return; if (p.lane && c < .7 && left !== (p.lane === 1) || p.lane && q.lane && c > .7 && p.lane !== q.lane) return;
    let got = null; for (const k of [.42, .34, .5, .58, .26]) { const h = D * k, pts = []; for (let i = 0; i <= 14; i++) { const s = i / 14, r = 1 - s, A = r * r * r, B = 3 * r * r * s, C = 3 * r * s * s, E = s * s * s; pts.push(A * ax + B * (ax + u[0] * h) + C * (bx - v[0] * h) + E * bx, A * az + B * (az + u[1] * h) + C * (bz - v[1] * h) + E * bz); } const t = track(pts, 0, .8), fit = p.fit & q.fit & BUS && fits(t, 1.15) ? 3 : fits(t, .85) ? 1 : 0; if (fit > (got?.fit ?? 0)) got = { t, fit }; if (fit === 3) break; }
    if (got) { const l = lane(got.t, { fit: got.fit, link: true, into: p, to: q, n: p.b, top: min(p.top, q.top), w: q.w, c: min(p.c, q.c), hit: new Map(), straight: c > .8 ? 2.2 : c < 0 ? .6 : 1 }); l.next = [q]; p.next.push(l); }
  }
  function drivable(ch) {
    const { A, B, c, w, one, st } = ch, t = track(ch.p, 1), far = n => n.s.length > 2 ? clamp(w / 2 + 2.6, 4.5, 9) : n.s.length === 2 ? 1 : 0; let c0 = far(A), c1 = far(B); const m = max(0, t.len - 3); if (c0 + c1 > m) { const k = m / (c0 + c1); c0 *= k; c1 *= k; }
    if (A !== B && A.s.length > 2 && B.s.length > 2 && t.len < 19 && A.cl !== B.cl && A.cl.n.length + B.cl.n.length <= 10) { const o = B.cl; o.into = A.cl; for (const n of o.n) { n.cl = A.cl; A.cl.n.push(n); } }   // junctions closer together than two cars are long count as one
    const i0 = ceil(c0 / t.d), i1 = floor((t.len - c1) / t.d); if (i1 - i0 < 2) return; const L = [], M = [], R = w / 2 + .5, beside = []; for (const k of new Set(ch.segs.map(s => s.t))) for (const s of tiles.get(k).segs) if (s.ch !== ch) { const l = hypot(s.b.x - s.a.x, s.b.z - s.a.z); for (const g of ch.segs) if (min(s.a.x, s.b.x) < max(g.a.x, g.b.x) + 8 && max(s.a.x, s.b.x) > min(g.a.x, g.b.x) - 8 && min(s.a.z, s.b.z) < max(g.a.z, g.b.z) + 8 && max(s.a.z, s.b.z) > min(g.a.z, g.b.z) - 8) { beside.push([s.a.x, s.a.z, (s.b.x - s.a.x) / l, (s.b.z - s.a.z) / l, l]); break; } }
    for (let i = i0; i <= i1; i++) { const [dx, dz] = way(t, i); let best = -1, lo = 0, hi = 0, a = null, r0 = -R, r1 = R; for (const [x, z, ux, uz, l] of beside) { if (abs(ux * dx + uz * dz) < .85) continue; const ex = x - t.x[i], ez = z - t.z[i], k = -(ex * ux + ez * uz); if (k < 0 || k > l) continue; const o = (ex + ux * k) * dz - (ez + uz * k) * dx; if (o > 0) r1 = min(r1, o / 2); else r0 = max(r0, o / 2); }      // the other carriageway may lie against this one: to each its half
      for (let q = r0; q <= r1 + .26; q += .25) { const g = q <= r1 && ok(t.x[i] + dz * q, t.z[i] - dx * q); if (g && a === null) a = q; if (!g && a !== null) { if (q - .25 - a > best) { best = q - .25 - a; lo = a; hi = q - .25; } a = null; } } L.push([lo, hi, dx, dz, t.x[i], t.z[i]]); M.push(best); }
    const m2 = L.length, width = M.slice().sort((a, b) => a - b)[m2 * .1 | 0]; if (width < 1.7) return; const gap = width * .48;
    // The room between kerbs and parked cars, evened out: it starts to give way before the first car of a row, so nobody swerves.
    { const lo = L.map((_, i) => { let v = -99; for (let j = max(0, i - 2); j <= min(m2 - 1, i + 2); j++) v = max(v, L[j][0]); return v; }), hi = L.map((_, i) => { let v = 99; for (let j = max(0, i - 2); j <= min(m2 - 1, i + 2); j++) v = min(v, L[j][1]); return v; }); L.forEach((l, i) => { let a = 0, b = 0, k = 0; for (let j = max(0, i - 2); j <= min(m2 - 1, i + 2); j++) { a += lo[j]; b += hi[j]; k++; } if ((b - a) / k > 1.8) { l[0] = a / k; l[1] = b / k; } }); }
    // Where only one car fits between them, both ways share the middle: a pinch. There must be room to wait between two of them, or they are one. One that reaches the junction is waited for on the far side of it.
    const pins = []; let slim = false; if (!one) { for (let i = 0; i < m2; i++) if (L[i][1] - L[i][0] < 4.15) { const a = i - 4, b = i + 4, p = pins.at(-1); if (p && a - p[1] < WAIT) p[1] = b; else pins.push([a, b]); } slim = pins.some(p => min(p[1], m2) - max(p[0], 0) > 95); if (slim) pins.length = 0; }
    const part = L.map((_, i) => { let v = 0; for (let j = i - 2; j <= i + 2; j++) v += pins.some(p => j >= p[0] + 2 && j <= p[1] - 2) ? 1 : 0; return v / 5; }); ch.slim = slim; ch.pins = pins.map(([a, b]) => [a < WAIT ? 0 : a, m2 - 1 - b < WAIT ? m2 - 1 : b]).map(([a, b]) => ({ a, b, x0: L[a][4], z0: L[a][5], x1: L[b][4], z1: L[b][5] }));
    // More than 95 m of it is too long to wait for: such a street runs one way, the same way all along its name.
    const h = st * 2.39996, fwd = (t.x[t.n - 1] - t.x[0]) * sin(h) + (t.z[t.n - 1] - t.z[0]) * cos(h) > 0 ? 1 : -1, plan = slim ? [[.5, fwd]] : !one ? [[.74, 1], [.26, -1]] : width > 5.7 ? [[.73, 1], [.27, 1]] : [[.5, 1]], alone = plan.length < 2;
    for (const [f, d] of plan) {
      let q = []; L.forEach(([lo, hi, dx, dz, x, z], i) => { const o = lerp(lo, hi, lerp(f, .5, part[i])); q.push(x + dz * o, z - dx * o); }); if (d < 0) { const r = []; for (let i = q.length - 2; i >= 0; i -= 2) r.push(q[i], q[i + 1]); q = r; }
      const wide = !pins.length && (alone ? width > 2.9 : gap > 2.72), k = nudge(track(q, 4), wide ? 1.3 : .96), fit = wide && fits(k, 1.27) ? 3 : fits(k, .93) ? 1 : 0; if (!fit) continue; const [a, b] = d > 0 ? [A, B] : [B, A], l = lane(k, { fit, ch, a, b, c, top: TOP[c], w: BUSY[c], lane: one && !alone ? f > .5 ? 1 : 2 : 0, edge: b.s.length === 1 && edge(b) }); ch.lanes.push(l);
      if (pins.length) { const pos = i => { let b = 0, bd = 1e9; for (let j = 0; j < k.n; j++) { const e = (k.x[j] - L[i][4]) ** 2 + (k.z[j] - L[i][5]) ** 2; if (e < bd) { bd = e; b = j; } } return b * k.d; }; l.pins = ch.pins.map(p => { const u = pos(p.a), v = pos(p.b); return { pin: p, dir: d, s0: min(u, v), s1: max(u, v), room: 0 }; }).sort((a, b) => a.s0 - b.s0); l.pins.forEach((p, i) => { p.room = (l.pins[i + 1]?.s0 ?? l.len) - p.s1; for (let j = max(0, floor(p.s0 / k.d)); j <= min(k.n - 1, ceil(p.s1 / k.d)); j++) l.v[j] = min(l.v[j], 5); }); }
      if (b.s.length > 2) { let bd = 256; const x = k.x[k.n - 1], z = k.z[k.n - 1]; for (const g of ch.segs) for (const s of tiles.get(g.t)?.reds ?? []) { const e = (s.x - x) ** 2 + (s.z - z) ** 2; if (e < bd) { bd = e; l.red = s.off; } } }
    }
    for (const l of ch.lanes) { for (const q of l.b.out) link(l, q); for (const p of l.a.inn) link(p, l); } for (const l of ch.lanes) { l.b.inn.push(l); l.a.out.push(l); }
    if (A === B) for (const l of ch.lanes) for (const q of ch.lanes) if (l !== q) link(l, q);
  }
  /** Leaves out what leads nowhere: nobody turns into a street he cannot drive out of again. The edge of the map counts as somewhere, and so does a street whose tile is still to come. */
  function prune() {
    dirty = false; version++; for (const l of lanes) l.hit?.clear(); for (const [bit, k] of [[CAR, 'car'], [BUS, 'bus']]) { const gone = []; for (const l of lanes) { l[k] = (l.fit & bit) > 0; if (!l.link) l.exit = l.edge ? 2 : l.b.s.some(s => !s.ch) ? 1 : 0; } for (const l of lanes) if (l[k]) { l.ways = 0; for (const n of l.next) if (n[k]) l.ways++; if (!l.ways && !l.exit) gone.push(l); }
      while (gone.length) { const l = gone.pop(); if (!l[k]) continue; l[k] = false; if (l.link) { if (l.into[k] && !--l.into.ways && !l.into.exit) gone.push(l.into); } else for (const p of l.a.inn) for (const n of p.next) if (n.to === l && n[k] && !--n.ways) gone.push(n); } }
  }

  // ---- footways
  const mask = (x, z) => S(x, z), line = (ax, az, bx, bz) => { const n = ceil(hypot(bx - ax, bz - az) / .3) || 1, ux = (bz - az) / n / .3 * .22, uz = -(bx - ax) / n / .3 * .22; for (let k = 0; k <= n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n; if (mask(x, z) !== 2 || mask(x + ux, z + uz) !== 2 || mask(x - ux, z - uz) !== 2) return false; } return true; };
  const foot = o => { const f = { end: [[], []], dead: false, sum: null, all: 0, side: 0, ...o }; feet.add(f); return f; };
  function walkable(ch) {
    const t = track(ch.p, 2, 2), n = t.n, R = ch.w / 2, busy = ch.segs.flatMap(s => tiles.get(s.t)?.busy ?? []);
    for (const side of [1, -1]) {
      const X = [], lo = [], hi = [], over = []; for (let i = 0; i < n; i++) {        // the widest strip of paving beside the road
        const [dx, dz] = way(t, i), ux = dz * side, uz = -dx * side; let a = -1, best = .4, L = -1, H = 0, wall = 0; X.push(ux, uz); for (let o = R - 1; o <= R + 7; o += .5) { const s = mask(t.x[i] + ux * o, t.z[i] + uz * o); if (s === 2) { if (a < 0) a = o; if (o - a > best && o - a < 4.6) { best = o - a; L = a; H = o; } wall = 0; } else { a = -1; if (s === 0 && o > R + .2 && (wall += .5) > 1.4) break; } }
        lo.push(L < 0 ? NaN : L + .2); hi.push(H - .2); }
      // posts and bins stand between the samples too: keep to the widest strip that is clear all the way to the next one
      const good = (i, a, b) => { let best = -1, A = 0, B = 0, from = null; for (let o = a - .15; ; o += .15) { const end = o > b + .15; let free = !end; for (let q = 0; q <= 8 && free; q++) { const k = q / 8; free = mask(lerp(t.x[i], t.x[i + 1], k) + lerp(X[i * 2], X[i * 2 + 2], k) * o, lerp(t.z[i], t.z[i + 1], k) + lerp(X[i * 2 + 1], X[i * 2 + 3], k) * o) === 2; } if (free) from ??= o; else if (from !== null) { if (o - .15 - from > best) { best = o - .15 - from; A = from; B = o - .15; } from = null; } if (end) break; } if (best < .28) return false; lo[i] = max(lo[i], A + .12); lo[i + 1] = max(lo[i + 1], A + .12); hi[i] = min(hi[i], B - .12); hi[i + 1] = min(hi[i + 1], B - .12); return hi[i] >= lo[i] && hi[i + 1] >= lo[i + 1]; };
      // a drive or a yard's way out crosses the paving: walk on over it
      for (let i = 1; i < n; i++) if (Number.isNaN(lo[i]) && !Number.isNaN(lo[i - 1])) { let j = i; while (j < n && Number.isNaN(lo[j])) j++; if (j >= n || j - i > 4 || abs(lo[j] - lo[i - 1]) > 2) { i = j; continue; } let free = true; for (let q = i - 1; q < j && free; q += .125) { const o = lerp((lo[i - 1] + hi[i - 1]) / 2, (lo[j] + hi[j]) / 2, (q - i + 1) / (j - i + 1)), a = q | 0, k = q - a; for (const e of [-.4, -.2, 0, .2, .4]) { const s = mask(lerp(t.x[a], t.x[a + 1], k) + lerp(X[a * 2], X[a * 2 + 2], k) * (o + e), lerp(t.z[a], t.z[a + 1], k) + lerp(X[a * 2 + 1], X[a * 2 + 3], k) * (o + e)); if (s !== 1 && s !== 2 && s !== 3) free = false; } } if (free) for (let q = i; q < j; q++) { const k = (q - i + 1) / (j - i + 1), o = lerp((lo[i - 1] + hi[i - 1]) / 2, (lo[j] + hi[j]) / 2, k); lo[q] = o - .25; hi[q] = o + .25; over[q] = 1; } i = j; }
      let from = -1; const cut = to => { const m = to - from; if (from >= 0 && m >= 4) { const f = foot({ ch, n: m, d: t.d, side, x: new Float64Array(m), z: new Float64Array(m), ux: new Float32Array(m), uz: new Float32Array(m), lo: new Float32Array(m), hi: new Float32Array(m), sum: new Float32Array(m), shop: new Uint8Array(m) }); for (let k = 0; k < m; k++) { const i = from + k; f.x[k] = t.x[i]; f.z[k] = t.z[i]; f.ux[k] = X[i * 2]; f.uz[k] = X[i * 2 + 1]; f.lo[k] = lo[i]; f.hi[k] = hi[i]; const x = f.x[k] + f.ux[k] * hi[i], z = f.z[k] + f.uz[k] * hi[i]; let b = 0; for (const s of busy) if (abs(s[0] - x) < 15 && abs(s[1] - z) < 15) b += s[2]; f.shop[k] = b > 0 ? 1 : 0; f.sum[k] = f.all += (.1 + min(1.2, b)) * WALK[ch.c]; } ch.feet.push(f); meet(f); } from = -1; };
      for (let i = 0; i < n; i++) { if (Number.isNaN(lo[i])) { cut(i); continue; } if (from >= 0) { const a = max(lo[i], lo[i - 1]), b = min(hi[i], hi[i - 1]); if (b - a < .05 || !(over[i] || over[i - 1] || good(i - 1, a, b))) cut(i); } if (from < 0) from = i; } cut(n);
    }
  }
  const last = (f, e) => { const i = e ? f.n - 1 : 0, o = (f.lo[i] + f.hi[i]) / 2; return [f.x[i] + f.ux[i] * o, f.z[i] + f.uz[i] * o]; };
  /** round the corner into the next street, on the paving: no road is crossed */
  function meet(f) {
    for (const e of [0, 1]) { const J = e ? f.ch.B : f.ch.A, [x, z] = last(f, e); if (hypot(x - J.x, z - J.z) > 30) continue; const near = []; for (const [g, k] of J.feet) { if (g === f) continue; const [a, b] = last(g, k), d = hypot(a - x, b - z); if (d < 20) near.push([d, g, k, a, b]); } near.sort((a, b) => a[0] - b[0]);
      for (const [d, g, k, a, b] of near) { let p = null; if (d < .3 || line(x, z, a, b)) p = [x, z, a, b]; else { const mx = (x + a) / 2, mz = (z + b) / 2, l = hypot(J.x - mx, J.z - mz) || 1; for (const s of [1, 2, 3, 4.5, -1.5]) { const cx = mx + (J.x - mx) / l * s, cz = mz + (J.z - mz) / l * s; if (line(x, z, cx, cz) && line(cx, cz, a, b)) { p = [x, z, cx, cz, a, b]; break; } } } if (!p) continue;
        const t = track(p, 1, .7), m = t.n, j = foot({ n: m, d: t.d, x: Float64Array.from(t.x), z: Float64Array.from(t.z), ux: new Float32Array(m), uz: new Float32Array(m), lo: new Float32Array(m), hi: new Float32Array(m), corner: true, of: [f, g] }); for (let i = 0; i < m; i++) { const [dx, dz] = way(t, i); j.ux[i] = dz; j.uz[i] = -dx; } j.end = [[[f, e]], [[g, k]]]; f.end[e].push([j, 0]); g.end[k].push([j, 1]); if (f.end[e].length > 1) break; } J.feet.push([f, e]); }
  }

  // ---- chains
  const through = n => n.s.length === 2 && n.s[0].c === n.s[1].c && n.s[0].one === n.s[1].one && (!n.s[0].one || (n.s[0].b === n) !== (n.s[1].b === n));
  /** the street a line belongs to, from junction to junction; null if part of it is still to come */
  function chain(s0) {
    const segs = [s0], P = [s0.a, s0.b]; let len = 0; for (const end of [1, 0]) { let s = s0, n = end ? s0.b : s0.a; for (;;) { if (n.s.length === 1 && wait(n)) return null; if (!through(n) || len > 350) break; const q = n.s[0] === s ? n.s[1] : n.s[0]; if (q === s0 || q.ch) break; if (!tiles.get(q.t)?.ready) return null; segs.push(q); len += hypot(q.a.x - q.b.x, q.a.z - q.b.z); n = q.a === n ? q.b : q.a; end ? P.push(n) : P.unshift(n); s = q; } }
    const p = []; for (const n of P) p.push(n.x, n.z); return { segs, p, A: P[0], B: P.at(-1), c: s0.c, one: s0.one, st: s0.st, w: max(...segs.map(s => s.w)), lanes: [], feet: [] };
  }
  function kill(ch) {
    for (const s of ch.segs) s.ch = null; for (const l of ch.lanes) { l.dead = true; lanes.delete(l); for (const q of l.next) if (q.link) { q.dead = true; lanes.delete(q); } for (const p of l.a.inn) p.next = p.next.filter(q => { if (q.to !== l) return true; q.dead = true; lanes.delete(q); return false; }); l.a.out = l.a.out.filter(o => o !== l); l.b.inn = l.b.inn.filter(o => o !== l); }
    for (const f of ch.feet) { f.dead = true; feet.delete(f); for (const e of f.end) for (const [j] of e) { j.dead = true; feet.delete(j); for (const g of j.of) if (g !== f) g.end = g.end.map(q => q.filter(o => o[0] !== j)); } } for (const n of [ch.A, ch.B]) n.feet = n.feet.filter(q => q[0].ch !== ch); dirty = true;
  }
  function tile(t, on) {
    const k = tileKey(t.x + 1, t.z + 1), old = tiles.get(k);
    if (old) { tiles.delete(k); const q = queue.indexOf(old); if (q >= 0) queue.splice(q, 1); for (const s of old.segs) if (s.ch) kill(s.ch); for (const s of old.segs) for (const n of [s.a, s.b]) { const i = n.s.indexOf(s); if (i >= 0) n.s.splice(i, 1); if (!n.s.length) { nodes.delete(n.k); n.cl.n = n.cl.n.filter(m => m !== n); } } dirty = true; }
    if (!on || !t.roads) return; const r = t.roads, me = { k, t, segs: [], busy: [], reds: [], ready: false, i: 0, x: t.x + 120, z: t.z + 120, top: null, items: t.data?.items ?? null };
    // Shops, stops and lights: read now, north.js throws the items away later. The houses that hide things from the rider are kept for their turn in work().
    if (me.items) { for (const b of me.items.big ?? []) if (b.k === 'shop' || b.k === 'pub' || b.k === 'retail' || b.k === 'church') { const p = b.p, F = b.front?.length ? b.front.slice(0, 2) : [0]; for (const e of F) me.busy.push([(p[e * 2] + p[(e * 2 + 2) % p.length]) / 2, (p[e * 2 + 1] + p[(e * 2 + 3) % p.length]) / 2, b.k === 'shop' ? .34 : .22]); } for (const o of me.items.yards ?? []) if (o.kind === 'stop') me.busy.push([o.x, o.z, .25]); else if (o.kind === 'signal') me.reds.push({ x: o.x, z: o.z, off: ((floor(o.x / 30) * 7.3 + floor(o.z / 30) * 11.9) % 36 + 36) % 36 }); me.items = { houses: me.items.houses ?? [], big: me.items.big ?? [] }; }   // the same clock as the yards' lights
    for (let i = 0; i < r.length; i += 7) { const c = r[i + 5]; if (c < 1 || c > 4 || hypot(r[i] - r[i + 2], r[i + 1] - r[i + 3]) < .02) continue; const a = node(r[i], r[i + 1]), b = node(r[i + 2], r[i + 3]); if (a === b) continue; const s = { a, b, st: r[i + 4], c, w: r[i + 6], one: t.oneway?.[i / 7] ? 1 : 0, t: k, ch: null }; a.s.push(s); b.s.push(s); me.segs.push(s); }
    tiles.set(k, me); queue.push(me);
  }
  /** how high the houses stand, on squares of 3 m: up to the eaves, only squares that are all house */
  function roofs(q) {
    const G = q.top = new Float32Array(6400).fill(-999), X = q.t.x, Z = q.t.z, put = (x, z, y) => { const a = floor((x - X) / 3), b = floor((z - Z) / 3); if (a >= 0 && b >= 0 && a < 80 && b < 80) G[b * 80 + a] = max(G[b * 80 + a], y); };
    for (const h of q.items.houses) { const s = sin(h.yaw), c = cos(h.yaw); for (let u = -h.w / 2 + 1.4; u <= h.w / 2 - 1.3; u += 1.4) for (let v = -h.d / 2 + 1.4; v <= h.d / 2 - 1.3; v += 1.4) put(h.x + c * u + s * v, h.z - s * u + c * v, h.y + h.e); }
    for (const { p, y, e } of q.items.big) { let z0 = 1e9, z1 = -1e9; for (let i = 1; i < p.length; i += 2) { z0 = min(z0, p[i]); z1 = max(z1, p[i]); } for (let z = max(Z, z0) + 1.5; z < min(z1 - 1, Z + T); z += 1.5) { const xs = []; for (let i = 0, k = p.length - 2; i < p.length; k = i, i += 2) if (p[i + 1] > z !== p[k + 1] > z) xs.push(p[i] + (z - p[i + 1]) / (p[k + 1] - p[i + 1]) * (p[k] - p[i])); xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) for (let x = xs[i] + 1.5; x < xs[i + 1] - 1.4; x += 1.5) put(x, z, y + e); } }
    q.items = null;
  }
  let sorted = 0;
  /** Builds for about `ms` milliseconds, what is near (x, z) first. Returns whether the time ran out before the work. */
  function work(ms, x, z, reach = 1e9) {
    const end = performance.now() + ms; if (queue.length > 1 && sorted++ % 20 === 0 || reach < 1e9) queue.sort((a, b) => hypot(a.x - x, a.z - z) - hypot(b.x - x, b.z - z));
    while (queue.length) {
      const q = queue.find(q => q.t.state === undefined || q.t.state === 3); if (!q || hypot(q.x - x, q.z - z) > reach) break;                  // walls go into the plan with the kits: a tile is read when it is finished
      if (q.items) roofs(q); else { q.ready = true; let s; while ((s = q.segs[q.i]) && s.ch) q.i++; if (!s) queue.splice(queue.indexOf(q), 1); else { q.i++; const c = chain(s); if (c) { for (const g of c.segs) g.ch = c; drivable(c); walkable(c); dirty = true; } } }
      if (performance.now() > end) return true;
    }
    if (dirty) prune(); return false;
  }
  /** Do the ways a and b across a junction get in each other's way? */
  const clash = (a, b) => { if (a === b || a.link && b.link && a.into === b.into) return false; const m = a.hit ?? b.hit, o = a.hit ? b : a; if (!m) return false; let r = m.get(o); if (r === undefined) { r = false; for (let i = 0; i < a.t.n && !r; i += 2) for (let j = 0; j < b.t.n; j += 2) if ((a.t.x[i] - b.t.x[j]) ** 2 + (a.t.z[i] - b.t.z[j]) ** 2 < 8.4) { r = true; break; } m.set(o, r); } return r; };
  /** The junction a lane belongs to, or null. */
  const cross = l => l.link ? l.n.s.length > 2 ? l.n.cl : null : l.a.cl === l.b.cl && l.len < 19 && l.a !== l.b ? l.a.cl : null;
  const roof = (x, z) => { const q = tiles.get(tileKey(x, z)); return q?.top ? q.top[min(79, (z - q.t.z) / 3 | 0) * 80 + min(79, (x - q.t.x) / 3 | 0)] : -999; };
  return { tile, work, clash, cross, roof, lanes, feet, nodes, tiles, get version() { return version; }, get size() { return { tiles: tiles.size, nodes: nodes.size, lanes: lanes.size, feet: feet.size, queue: queue.length }; } };
}
