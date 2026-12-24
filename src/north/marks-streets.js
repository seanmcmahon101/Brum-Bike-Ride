// The streets as painters need them, worked out once for the whole north from marks-net.js, so that two tiles never disagree: pieces joined end to end into lines, junctions with who gives way to whom, crossings, stop lines and bus stops. Runs in ground-worker.js.
const { min, max, abs, hypot, round, floor, sign } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const ROUND = 1, SLIP = 2, BUSLANE = 4, BIKE_L = 8, BIKE_R = 16, BARE = 32, SHOPS = 64;
const T = 240, G = 24, key = (x, z) => (x + 60000) * 200000 + z + 150000;
/** the same number for the same place and question, 0..1 */
export const dice = (x, z, q = 0) => { let h = Math.imul(round(x * 10) ^ 0x5bd1e995, 0x27d4eb2d) ^ Math.imul(round(z * 10) + q * 7919, 0x165667b1); h = Math.imul(h ^ h >>> 15, 0x85ebca6b); h = Math.imul(h ^ h >>> 13, 0xc2b2ae35); return ((h ^ h >>> 16) >>> 0) / 4294967296; };

/** net: { w: rows, p: points } as in marks-net.js -> { lines, near(x, z, r, f), of(i, j) } */
export function streets(net) {
  const W = net.w.map(([name, c, w, one, n, nf, nb, mph, fl, d, tf = 0, tb = 0], id) => { const p = new Float64Array(d.length); let x = 0, z = 0; for (let i = 0; i < d.length; i += 2) { x += d[i]; z += d[i + 1]; p[i] = x; p[i + 1] = z; } return { id, name, c, w: w / 100, one, n: n || max(1, round((w / 100 - .6) / 3.2)), nf, nb, mph, fl, p, tf, tb }; });
  const nodes = new Map(), node = (x, z) => { const k = key(x, z); let n = nodes.get(k); if (!n) nodes.set(k, n = { x: x / 10, z: z / 10, arms: [], at: [], lights: false, mini: false, turn: false }); return n; };
  for (const r of W) for (const e of [0, 1]) { const p = r.p, m = p.length, a = e ? m - 2 : 0; let b = a, l = 0; do { b += e ? -2 : 2; l = hypot(p[b] - p[a], p[b + 1] - p[a + 1]); } while (l < 40 && (e ? b > 0 : b < m - 2)); node(p[a], p[a + 1]).arms.push({ r, e, dx: (p[b] - p[a]) / l, dz: (p[b + 1] - p[a + 1]) / l }); }
  // ---- which piece goes on into which
  for (const n of nodes.values()) {
    const pairs = [], A = n.arms; for (let a = 0; a < A.length; a++) for (let b = a + 1; b < A.length; b++) { const p = A[a], q = A[b], r = p.r, s = q.r; if (r === s || r.one !== s.one || r.one && p.e === q.e || (r.fl & ROUND) !== (s.fl & ROUND) || (r.c === 5) !== (s.c === 5)) continue; const c = p.dx * q.dx + p.dz * q.dz; if (c > (r.fl & ROUND ? .3 : -.55)) continue; pairs.push([c - (r.name === s.name ? .8 : 0) - (r.c === s.c ? .5 : 0) - (A.length === 2 ? 2 : 0) + abs(r.w - s.w) * .06, p, q]); }
    pairs.sort((a, b) => a[0] - b[0]); for (const [, p, q] of pairs) if (!p.mate && !q.mate) { p.mate = q; q.mate = p; }
  }
  const armOf = (r, e) => { const p = r.p, a = e ? p.length - 2 : 0; return nodes.get(key(p[a], p[a + 1])).arms.find(q => q.r === r && q.e === e); }, used = new Set(), lines = [];
  for (const r0 of W) {
    if (used.has(r0)) continue; let r = r0, e = 0; const back = new Set([r0]); for (;;) { const m = armOf(r, e).mate; if (!m || back.has(m.r)) break; back.add(m.r); r = m.r; e = 1 - m.e; }
    let run = []; for (;;) { used.add(r); run.push([r, e]); const m = armOf(r, 1 - e).mate; if (!m || used.has(m.r)) break; r = m.r; e = m.e; } if (run[0][0].one && run[0][1]) run = run.reverse().map(([q, f]) => [q, 1 - f]);
    // round the corners a little: people paint curves, not angles
    const P = [], N = []; for (const [q, f] of run) { const p = q.p, m = p.length / 2; for (let i = 0; i < m; i++) { const k = f ? m - 1 - i : i, x = p[k * 2] / 10, z = p[k * 2 + 1] / 10; if (i === 0 && P.length) { P.at(-1).out = q; continue; } P.push({ x, z, r: q, f, node: i === 0 || i === m - 1 ? nodes.get(key(p[k * 2], p[k * 2 + 1])) : null }); } }
    const o = { id: lines.length, one: r0.one, c: 0, P: [], N, events: null }; lines.push(o); const last = P.length - 1, closed = last > 2 && P[0].node === P[last].node;
    P.forEach((q, i) => { if (!i || i === last) { o.P.push({ x: q.x, z: q.z, r: q.r, f: q.f }); return; } const a = P[i - 1], b = P[i + 1], u = hypot(q.x - a.x, q.z - a.z), v = hypot(b.x - q.x, b.z - q.z), cu = min(4, u * .45), cv = min(4, v * .45), ax = q.x + (a.x - q.x) * cu / u, az = q.z + (a.z - q.z) * cu / u, bx = q.x + (b.x - q.x) * cv / v, bz = q.z + (b.z - q.z) * cv / v, bend = 1 - ((q.x - a.x) * (b.x - q.x) + (q.z - a.z) * (b.z - q.z)) / u / v;
      if (bend < .0015) o.P.push({ x: q.x, z: q.z, r: q.r, f: q.f }); else for (const t of bend > .03 ? [0, .25, .5, .75, 1] : [0, .5, 1]) { const s = 1 - t; o.P.push({ x: s * s * ax + 2 * s * t * q.x + t * t * bx, z: s * s * az + 2 * s * t * q.z + t * t * bz, r: t < .5 ? q.r : b.r, f: t < .5 ? q.f : b.f }); } });
    let s = 0; o.P.forEach((q, i) => { const a = o.P[i - 1]; if (a) s += hypot(q.x - a.x, q.z - a.z); q.s = s; q.w = q.r.w; o.c = max(o.c, q.r.c); }); o.L = s; o.closed = closed;
    o.P.forEach((q, i) => { const a = o.P[i ? i - 1 : closed ? o.P.length - 2 : 0], b = o.P[i < o.P.length - 1 ? i + 1 : closed ? 1 : i], l = hypot(b.x - a.x, b.z - a.z) || 1; q.dx = (b.x - a.x) / l; q.dz = (b.z - a.z) / l; });
    // where along it the junctions are
    let k = 1; for (const q of P) if (q.node) { let best = 0, bd = 1e9; for (let i = max(1, k - 1); i < o.P.length; i++) { const a = o.P[i - 1], b = o.P[i], dx = b.x - a.x, dz = b.z - a.z, t = clamp(((q.x - a.x) * dx + (q.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = hypot(a.x + dx * t - q.x, a.z + dz * t - q.z); if (d < bd - 1e-6) { bd = d; best = a.s + (b.s - a.s) * t; k = i; } if (bd < 2 && d > 40) break; } N.push({ s: q === P[last] ? s : best, n: q.node }); q.node.at.push({ o, s: q === P[last] ? s : best, arms: null }); }
  }
  // ---- what lies near a place
  const grid = new Map(), tiles = new Map(); for (const o of lines) for (let i = 1; i < o.P.length; i++) { const a = o.P[i - 1], b = o.P[i], x0 = min(a.x, b.x), x1 = max(a.x, b.x), z0 = min(a.z, b.z), z1 = max(a.z, b.z), l = b.s - a.s || 1e-6, g = { o, a, b, l, ux: (b.x - a.x) / l, uz: (b.z - a.z) / l, seen: 0 }; for (let p = floor(x0 / G); p <= floor(x1 / G); p++) for (let q = floor(z0 / G); q <= floor(z1 / G); q++) { const k = p * 100003 + q, l = grid.get(k); l ? l.push(g) : grid.set(k, [g]); } for (let p = floor((x0 + 700) / T); p <= floor((x1 + 740) / T); p++) for (let q = floor((z0 + 580) / T); q <= floor((z1 + 620) / T); q++) { const k = p * 4096 + q; let m = tiles.get(k); if (!m) tiles.set(k, m = new Map()); const e = m.get(o); if (e) { e[1] = b.s; } else m.set(o, [a.s, b.s]); } }
  /** every piece of line within r of a place: f(piece, metres to its right, place along the line, |distance|) */
  let query = 0; const near = (x, z, r, f) => { const x1 = floor((x + r) / G), z1 = floor((z + r) / G), Q = ++query; for (let p = floor((x - r) / G); p <= x1; p++) for (let q = floor((z - r) / G); q <= z1; q++) { const l = grid.get(p * 100003 + q); if (l) for (let n = 0; n < l.length; n++) { const g = l[n]; if (g.seen === Q) continue; g.seen = Q; const a = g.a, dx = g.ux, dz = g.uz, px = x - a.x, pz = z - a.z; let t = px * dx + pz * dz; if (t < -r || t > g.l + r) continue; t = t < 0 ? 0 : t > g.l ? g.l : t; const ex = px - dx * t, ez = pz - dz * t, d = Math.sqrt(ex * ex + ez * ez); if (d < r) f(g, -ex * dz + ez * dx, a.s + t, d, dx, dz); } } };
  // ---- lights, crossings, stops: to the line they stand on
  for (const o of lines) { o.X = []; o.S = []; o.B = []; }
  for (const [k, x, z, dir = 0, tac = 0, isle = 0] of net.p) { const X = x / 10, Z = z / 10, n = nodes.get(key(x, z)); if (n) { if (k === 1) n.lights = true; if (k === 5) n.mini = true; if (k === 6) n.turn = true; }
    let best = null, bd = k === 8 ? 16 : 1.5; near(X, Z, bd, (g, side, s, d) => { const e = d - (k === 8 ? g.a.w / 2 : 0); if (e < bd && !(k === 8 && g.o.c === 5)) { bd = e; best = { o: g.o, s, side, f: g.a.f, x: X, z: Z }; } }); if (!best) continue; const { o, s } = best, real = n && n.at.length > 1;
    if (k === 1 && !real) o.S.push({ s, dir: o.one ? 1 : dir ? best.f ? -dir : dir : 0 }); else if (k === 2 || k === 3 || k === 4) { if (!o.X.some(q => abs(q.s - s) < 5)) o.X.push({ s, k, tac, isle }); } else if (k === 8) o.B.push({ s, side: sign(best.side) || 1, x: X, z: Z }); }
  for (const o of lines) { o.X.sort((a, b) => a.s - b.s); o.S.sort((a, b) => a.s - b.s); }
  const at = (o, s) => { const P = o.P; let a = 0, b = P.length - 1; if (s <= 0) { const q = P[0]; return { x: q.x + q.dx * s, z: q.z + q.dz * s, dx: q.dx, dz: q.dz, r: q.r, f: q.f }; } if (s >= o.L) { const q = P[b]; return { x: q.x + q.dx * (s - o.L), z: q.z + q.dz * (s - o.L), dx: q.dx, dz: q.dz, r: q.r, f: q.f }; } while (b - a > 1) { const m = a + b >> 1; P[m].s <= s ? a = m : b = m; } const p = P[a], q = P[b], t = (s - p.s) / (q.s - p.s || 1), dx = p.dx + (q.dx - p.dx) * t, dz = p.dz + (q.dz - p.dz) * t, l = hypot(dx, dz) || 1; return { x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t, dx: dx / l, dz: dz / l, r: p.r, f: p.f }; };
  /** width at s: where it changes it does so over a few metres */
  const wide = (o, s) => { let w = 0; for (const d of [-7, -3.5, 0, 3.5, 7]) w += at(o, clamp(s + d, 0, o.L)).r.w; return w / 5; };

  // ---- junctions
  const through = q => q.s > .5 && q.s < q.o.L - .5 || q.o.closed, rank = q => (q.o.P[0].r.fl & ROUND ? 50 : 0) + q.r.c * 4 + q.r.w * .3 + (q.r.one ? 1 : 0) - q.o.id * 1e-5;
  for (const n of nodes.values()) {
    n.at = n.at.filter((q, i) => n.at.findIndex(p => p.o === q.o && abs(p.s - q.s) < .6) === i); for (const q of n.at) { const a = at(q.o, clamp(q.s, .05, q.o.L - .05)); q.dx = a.dx; q.dz = a.dz; q.r = a.r; }
    n.real = new Set(n.at.map(q => q.o)).size > 1; if (!n.real) continue; if (!n.lights) near(n.x, n.z, 30, (g, side, s, d) => { if (!n.lights && g.o.S.length && n.at.some(q => q.o === g.o && g.o.S.some(l => abs(l.s - q.s) < 30))) n.lights = true; });
    n.main = n.at.filter(through).sort((a, b) => rank(b) - rank(a))[0] ?? null; n.ring = n.at.some(q => q.r.fl & ROUND);
  }
  /** What happens along a line, worked out when it is first asked for. stops: { s, g (1 traffic going along the line, -1 against it), k: light, zebra, give, ring }, cuts: [from, to] where its own lines are interrupted, joins: [s, half the width of what joins, node, does it have to wait] */
  function events(o) {
    if (o.events) return o.events; const E = { stops: [], cuts: [], joins: [], cross: [] }; o.events = E;
    for (const { s, n } of o.N) {
      if (!n.real) { if (n.turn) E.cuts.push([s - 9, s + 9]); continue; } const me = n.at.find(q => q.o === o && abs(q.s - s) < .7); if (!me) continue;
      let r = 0; for (const u of n.at) if (u.o !== o) r = max(r, u.r.w / 2 / max(abs(me.dx * u.dz - me.dz * u.dx), .5)); const mine = n.main === me, wait = n.main && !mine; E.joins.push({ s, r, n, wait: !!wait, me });
      if (n.mini) { for (const g of [1, -1]) if (!(o.one && g < 0) && (g > 0 ? s : o.L - s) > 7) E.stops.push({ s: s - g * (r + .4), g, k: 'ring', n, me }); E.cuts.push([s - r - .6, s + r + .6]); continue; }
      if (n.lights && !(n.at.length === 2 && n.at.every(q => q.r.one) && !n.main)) { const c = [s - r, s + r]; for (const g of [1, -1]) { const room = g > 0 ? s : o.L - s; if (room < r + 6 || o.one && g < 0) continue; let d = r + 1.4; const X = o.X.find(x => { const e = (s - x.s) * g; return e > 0 && e < r + 20; }), S = o.S.find(l => { const e = (s - l.s) * g; return e > r - 1 && e < 30 && (l.dir === g || !l.dir); }); if (X) d = (s - X.s) * g + 3.1; else if (S) d = max((s - S.s) * g, r + .8); if (d > room - 4) continue; if (E.stops.some(q => q.g === g && abs(q.s - (s - g * d)) < 9)) continue; E.stops.push({ s: s - g * d, g, k: 'light', n, me, r: d - r }); c[g > 0 ? 0 : 1] = s - g * d; } E.cuts.push(c); continue; }
      if (wait) for (const g of [1, -1]) { const room = g > 0 ? s : o.L - s; if (room < 6 || o.one && g < 0) { if (room > .5) E.cuts.push(g > 0 ? [s - r - .8, s] : [s, s + r + .8]); continue; }   // the line of the main road's edge, where this one meets it
        const M = n.main, m = [M.dx, M.dz], half = M.r.w / 2; let e = null, d = 0; for (d = half; d < min(room - 1, 17); d += .2) { const f = at(o, s - g * d); if (abs((f.x - n.x) * m[1] - (f.z - n.z) * m[0]) > half + .35) { e = f; break; } } if (!e) { E.cuts.push(g > 0 ? [s - min(room, 14), s] : [s, s + min(room, 14)]); continue; }
        const ax = e.dx * g, az = e.dz * g; let tx = m[0], tz = m[1], c = tx * az - tz * ax; if (c < 0) { tx = -tx; tz = -tz; c = -c; } if (c < .5) { tx = az; tz = -ax; } const lean = abs(tx * ax + tz * az) * (e.r.w / 2 + 1) + .7; E.stops.push({ s: s - g * d, g, k: n.ring ? 'ring' : 'give', n, me, tx, tz, lean }); E.cuts.push(g > 0 ? [s - d - lean, s] : [s, s + d + lean]); }
      else if (!mine && !n.main) E.cuts.push([s - .1, s + .1]);
    }
    for (const x of o.X) { if (x.k === 4) continue; const J = E.joins.find(j => j.n.lights && abs(j.s - x.s) < 32); if (x.k === 2 && J && E.cuts.some(c => x.s > c[0] - 1 && x.s < c[1] + 1)) { E.cross.push({ ...x, lone: false }); continue; } if (x.k === 2 && J) { const g = sign(J.s - x.s) || 1; E.cross.push({ ...x, lone: false }); E.cuts.push([min(x.s - 3.1, J.s), max(x.s + 3.1, J.s)]); for (const h of o.one && g < 0 ? [] : [g]) if (!E.stops.some(q => q.g === h && abs(q.s - x.s) < 9)) E.stops.push({ s: x.s - h * 3.1, g: h, k: 'light', x}); continue; }
      if (E.cuts.some(c => x.s > c[0] - 5 && x.s < c[1] + 5)) { if (x.k === 3) E.cross.push({ ...x, lone: false }); continue; } const b = x.k === 3 ? 2.5 : 3.1; E.cross.push({ ...x, lone: true }); for (const g of o.one ? [1] : [1, -1]) E.stops.push({ s: x.s - g * b, g, k: x.k === 3 ? 'zebra' : 'light', x }); }
    // the zigzags on both sides of a crossing that stands alone: up to eight marks of two metres, fewer where a junction is near
    for (const x of E.cross) { x.zig = [0, 0]; if (!x.lone) continue; const b = x.k === 3 ? 2.5 : 3.1; for (const g of [1, -1]) { let far = g > 0 ? o.L - x.s : x.s; for (const j of E.joins) { const d = (j.s - x.s) * g; if (d > 0) far = min(far, d - j.r - 1.5); } for (const y of E.cross) { const d = (y.s - x.s) * g; if (d > 0) far = min(far, d / 2); } x.zig[g > 0 ? 1 : 0] = clamp(floor((far - b) / 2), 0, 8) * 2; } E.cuts.push([x.s - b - x.zig[0], x.s + b + x.zig[1]]); }
    // no line of its own on the last metres at a tile-wide merge; cuts in order, touching ones as one
    E.cuts.sort((a, b) => a[0] - b[0]); const C = []; for (const c of E.cuts) { const l = C.at(-1); if (l && c[0] < l[1] + 2.5) l[1] = max(l[1], c[1]); else C.push([...c]); } E.cuts = C;
    // where there is room bicycles wait in a box of their own, ahead of the cars
    for (const u of E.stops) { if (u.k !== 'light' || o.c < 2) continue; const k = C.findIndex(c => abs((u.g > 0 ? c[0] : c[1]) - u.s) < 1); if (k < 0) continue; const room = u.g > 0 ? u.s - (C[k - 1]?.[1] ?? 0) : (C[k + 1]?.[0] ?? o.L) - u.s, q = at(o, u.s); u.box = !!u.n && room > 14 && dice(q.x, q.z, 700) < .62; if (u.box) C[k][u.g > 0 ? 0 : 1] -= u.g * 4.7; }
    E.spans = []; let a = 0; for (const c of C) { if (c[0] - a > 1) E.spans.push([a, c[0]]); a = max(a, c[1]); } if (o.L - a > 1) E.spans.push([a, o.L]); return E;
  }
  return { lines, nodes, near, at, wide, events, of: (i, j) => tiles.get(i * 4096 + j) ?? new Map() };
}
