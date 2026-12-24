// The white paint on the roads of a tile, worked out from its road lines: centre and lane lines, and give-way or stop lines where a side street comes out. Runs in ground-worker.js.
const { min, max, abs, hypot, round, ceil } = Math;
/** rows: [street, class 0 lane .. 4 main road, 5 motorway, width, oneway, [x, z, ...]] in the tile; signals [[x, z], ...]; surface, ground and lit (0..1, does the sun get here) ask about a place. -> { p: positions, k: [metres off the line's middle, half its width, lit, metres along], i } */
export function marks(rows, signals, { surface, ground, lit }) {
  const p = [], k = [], idx = [], key = (x, z) => round(x * 20) + ',' + round(z * 20), R = rows.filter(r => r[1] > 0 && r[4].length > 3), wet = (x, z) => surface(x, z) !== 1;
  // ---- pieces of one road, end to end, are one line
  const ends = new Map(), mate = R.map(() => [null, null]), way = (l, e) => { const n = l.length, [a, b, c, d] = e ? [n - 2, n - 1, n - 4, n - 3] : [0, 1, 2, 3], x = l[c] - l[a], z = l[d] - l[b], h = hypot(x, z) || 1; return [x / h, z / h]; };
  R.forEach((r, i) => { for (const e of [0, 1]) { const l = r[4], q = key(...(e ? l.slice(-2) : l)); if (!ends.has(q)) ends.set(q, []); ends.get(q).push([i, e, way(l, e)]); } });
  for (const list of ends.values()) { const pairs = []; for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) { const [i, e, u] = list[a], [j, f, v] = list[b], r = R[i], s = R[j]; if (i === j || r[3] !== s[3] || r[3] && e === f || abs(r[2] - s[2]) > 3.5) continue; const c = u[0] * v[0] + u[1] * v[1]; if (c < -.6) pairs.push([c - (r[0] === s[0] ? 1 : 0) - (r[1] === s[1] ? .5 : 0), i, e, j, f]); } pairs.sort((a, b) => a[0] - b[0]); for (const [, i, e, j, f] of pairs) if (!mate[i][e] && !mate[j][f]) { mate[i][e] = [j, f]; mate[j][f] = [i, e]; } }
  const used = new Set(), lines = [], nodes = new Map();
  const walk = i0 => { let i = i0, e = 0; const back = new Set(); while (mate[i][e] && !back.has(i)) { back.add(i); const [j, f] = mate[i][e]; i = j; e = 1 - f; } const o = { c: 0, one: R[i][3], P: [], w: 0 }; let from = e; while (!used.has(i)) { used.add(i); const [, c, w, , l] = R[i], n = l.length / 2; o.c = max(o.c, c); for (let q = 0; q < n; q++) { const v = from ? n - 1 - q : q, x = l[v * 2], z = l[v * 2 + 1], b = o.P.at(-1), d = b ? hypot(x - b.x, z - b.z) : 0; if (b && d < .03) continue; o.P.push({ x, z, w, s: b ? b.s + d : 0 }); } const m = mate[i][1 - from]; if (!m) break; [i, from] = m; } if (o.one && from && R[i][3]) o.P.reverse(); return o; };
  for (let i = 0; i < R.length; i++) if (!used.has(i)) { const o = walk(i); if (o.P.length < 2) continue; let s = 0; o.P.forEach((q, n) => { if (n) s += hypot(q.x - o.P[n - 1].x, q.z - o.P[n - 1].z); q.s = s; }); o.L = s; lines.push(o); for (const q of o.P) { const a = key(q.x, q.z); if (!nodes.has(a)) nodes.set(a, []); nodes.get(a).push({ o, s: q.s, w: q.w }); } }
  const at = (o, s) => { const P = o.P; let i = 1; while (i < P.length - 1 && P[i].s < s) i++; const a = P[i - 1], b = P[i], l = b.s - a.s || 1, t = (s - a.s) / l, dx = (b.x - a.x) / l, dz = (b.z - a.z) / l; return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, dx, dz, w: b.w }; };
  // ---- paint: a strip through some points, lying on the ground; nothing where there is no road
  function strip(Q, half, clear = .3) {
    for (const q of Q) if (wet(q.x, q.z) || wet(q.x - q.dz * clear, q.z + q.dx * clear) || wet(q.x + q.dz * clear, q.z - q.dx * clear)) return false; const h = half + .05; let s = 0;
    Q.forEach((q, n) => { const v = p.length / 3; if (n) s += hypot(q.x - Q[n - 1].x, q.z - Q[n - 1].z); for (const g of [-1, 1]) { const x = q.x - q.dz * h * g, z = q.z + q.dx * h * g; p.push(x, ground(x, z) + .008, z); k.push(h * g, half, lit(q.x, q.z), s); } if (n) idx.push(v - 2, v - 1, v, v, v - 1, v + 1); }); return true;
  }
  const dash = (o, a, b, off, half) => { const n = ceil((b - a) / .5), Q = []; for (let i = 0; i <= n; i++) { const q = at(o, a + (b - a) * i / n), O = typeof off === 'function' ? off(q.w) : off; Q.push({ x: q.x - q.dz * O, z: q.z + q.dx * O, dx: q.dx, dz: q.dz }); } strip(Q, half); };
  const bar = (x, z, tx, tz, len, half) => { const n = ceil(len / .5); return strip(Array.from({ length: n + 1 }, (_, i) => ({ x: x + tx * len * i / n, z: z + tz * len * i / n, dx: tx, dz: tz })), half, .12); };

  /** Is this place on the carriageway of a third road? Its traffic does not stop here. */
  const other = (x, z, own, main) => lines.some(o => o !== own && o !== main && o.c > 1 && o.P.some((b, i) => { if (!i) return false; const a = o.P[i - 1], dx = b.x - a.x, dz = b.z - a.z, t = min(1, max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1))); return hypot(a.x + dx * t - x, a.z + dz * t - z) < o.P[i].w / 2 - .4; }));

  // ---- junctions: where the lines stop, and who gives way
  for (const o of lines) o.gaps = [];
  for (const list of nodes.values()) {
    const all = [...new Set(list.map(q => q.o))]; if (all.length < 2) continue;
    const dir = q => { const e = at(q.o, min(max(q.s, .01), q.o.L - .01)); return [e.dx, e.dz]; }, through = q => q.s > .5 && q.s < q.o.L - .5;
    for (const q of list) { let r = 0; const d = dir(q); for (const u of list) if (u.o !== q.o) { const e = dir(u); r = max(r, u.w / 2 / max(abs(d[0] * e[1] - d[1] * e[0]), .5) + 1.2); } if (r) q.o.gaps.push([q.s - r, q.s + r]); }
    const main = list.filter(q => q.o.c >= 2 && through(q)).sort((a, b) => b.o.c - a.o.c || b.w - a.w)[0]; if (!main) continue; const m = dir(main), P = at(main.o, main.s);
    for (const q of list) { if (q.o === main.o || through(q) && q.o.c > main.o.c) continue;
      for (const g of [1, -1]) {                                              // g 1: the traffic that reaches the junction along the line, -1: against it
        const room = g > 0 ? q.s : q.o.L - q.s; if (room < 7 || q.o.one && g < 0) continue; const light = signals.some(t => hypot(t[0] - P.x, t[1] - P.z) < 26); let e = null, s = 0;
        for (s = main.w / 2; s < min(room - 1, 15); s += .2) { const f = at(q.o, q.s - g * s); if (abs((f.x - P.x) * m[1] - (f.z - P.z) * m[0]) > main.w / 2 + (light ? 1.6 : .3)) { e = f; break; } } if (!e) continue;
        const ax = e.dx * g, az = e.dz * g; let tx = m[0], tz = m[1], c = tx * az - tz * ax; if (c < 0) { tx = -tx; tz = -tz; c = -c; } if (c < .55 || light) { tx = az; tz = -ax; }   // t: to the left of who is coming, along the edge of the main road
        const lean = abs(tx * ax + tz * az) * (e.w / 2 + 1) + .9; q.o.gaps.push(g > 0 ? [q.s - s - lean, q.s] : [q.s, q.s + s + lean]);   // the line may slant: the lanes end before all of it
        for (const side of q.o.one ? [1, -1] : [1]) { if (light) { for (let u = .1; u < e.w / 2 + 1; u += .5) if (other(e.x + tx * u * side, e.z + tz * u * side, q.o, main.o) || !bar(e.x + tx * u * side, e.z + tz * u * side, tx * side, tz * side, .5, .15)) break; continue; }
          for (let u = .15; u < e.w / 2 + 1.6; u += .9) { if (other(e.x + tx * u * side, e.z + tz * u * side, q.o, main.o) || !bar(e.x + tx * u * side, e.z + tz * u * side, tx * side, tz * side, .6, .1)) break; bar(e.x + tx * u * side - ax * .5, e.z + tz * u * side - az * .5, tx * side, tz * side, .6, .1); } }
      } }
  }
  // ---- along the roads
  for (const o of lines) {
    if (o.c < 2) continue; const W = [...o.P].sort((a, b) => a.w - b.w)[o.P.length >> 1].w, near = s => o.gaps.some(([a, b]) => s > a - 24 && s < b + 24), shut = (a, b) => o.gaps.some(g => b > g[0] && a < g[1]), fast = o.c === 5, L = [];
    if (o.one) { if (W >= 6.8) { const n = fast ? max(2, round((W - 2.4) / 3.6)) : W >= 13 ? 4 : W >= 10 ? 3 : 2; for (let i = 1; i < n; i++) L.push([w => (i / n - .5) * (fast ? w - 2.4 : w), 0]); } }
    else if (W >= 5.4) { if (W >= 12.4) L.push([0, 1], [w => w / 4, 0], [w => -w / 4, 0]); else if (W >= 10) L.push([w => w / 6, 1], [w => -w / 6, 0]); else L.push([0, 1]); }
    for (const [off, middle] of L) { const round_ = fast ? 9 : 6; for (let s = 1; s < o.L - 1; s += round_) { const len = middle ? near(s + 2) ? 4 : 2 : fast ? 2 : near(s) ? 2 : 1, b = min(s + len, o.L); if (b - s > .6 && !shut(s, b)) dash(o, s, b, off, fast ? .075 : .05); } }
    if (fast) for (const g of [-1, 1]) for (let s = 0; s < o.L - .5; s += 6) if (!shut(s, min(s + 6, o.L))) dash(o, s, min(s + 6, o.L), w => g * (w / 2 - 1), .1);
  }
  return { p: new Float32Array(p), k: new Float32Array(k), i: new Uint32Array(idx) };
}
