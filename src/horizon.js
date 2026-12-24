// What can be seen from here? Rays go out in every direction over a coarse plan of the city and keep the steepest roof so far: whatever stays below that line is behind a building.
// Tiles of ground and walls, trees and sites that nobody can see are not drawn. They still cast their shadows (layer 1, which only the sun's camera sees).
// Everything errs on the side of drawing: only cells that a building fills completely hide anything.
import { skip } from './landmarks/skip.js';
const RAYS = 1440, PARTS = 8, BIN = 16, BINS = 104, CELL = 2, MARK = 30, STEP = Math.PI * 2 / RAYS;
export function horizon(ctx) {
  const { W } = ctx, { x0, z0, w, h } = W.meta, nx = w / CELL, nz = h / CELL, K = 4, gw = nx * K, gh = nz * K;
  const wall = new Float32Array(nx * nz).fill(-99), tall = new Float32Array(nx * nz).fill(-99), land = new Float32Array(nx * nz); let highest = 0; const far = Math.hypot(w, h);
  { // roofs in half metres; a cell of two metres hides as high as its lowest corner, and may show as high as its highest
    const base = new Float32Array(gw * gh).fill(-99);
    for (const b of W.buildings) {
      const P = b.p, E = [], hides = !skip(b) && b.y0 < b.g + 1.2, X = []; let o = 0, zl = 1e9, zh = -1e9;
      for (const n of b.n) { for (let j = 0; j < n; j++) { const a = (o + j) * 2, c = (o + (j + 1) % n) * 2, az = (P[a + 1] - z0) * 2; E.push([(P[a] - x0) * 2, az, (P[c] - x0) * 2, (P[c + 1] - z0) * 2]); zl = Math.min(zl, az); zh = Math.max(zh, az); const i = (P[a] - x0) / CELL | 0, k = (P[a + 1] - z0) / CELL | 0; if (i >= 0 && k >= 0 && i < nx && k < nz) tall[k * nx + i] = Math.max(tall[k * nx + i], b.y1 + 5); } o += n; }
      highest = Math.max(highest, b.y1 + 8);
      for (let r = Math.max(0, zl | 0); r <= Math.min(gh - 1, zh | 0); r++) { X.length = 0; const y = r + .5; for (const [ax, az, bx, bz] of E) if (az > y !== bz > y) X.push(ax + (y - az) / (bz - az) * (bx - ax)); X.sort((a, c) => a - c);
        for (let q = 0; q + 1 < X.length; q += 2) for (let i = Math.max(0, Math.floor(X[q])); i <= Math.min(gw - 1, Math.ceil(X[q + 1])); i++) { const c = (r / K | 0) * nx + (i / K | 0); if (b.y1 + 5 > tall[c]) tall[c] = b.y1 + 5; if (hides && i > X[q] && i + 1 < X[q + 1]) { const k = r * gw + i; if (b.y1 - .6 > base[k]) base[k] = b.y1 - .6; } } }
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { let m = 1e9; for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) m = Math.min(m, base[(j * K + a) * gw + i * K + b]); wall[j * nx + i] = m; land[j * nx + i] = W.ground(x0 + (i + .5) * CELL, z0 + (j + .5) * CELL) + .3; }
  }
  const mx = Math.ceil(w / MARK), mz = Math.ceil(h / MARK), sawLand = new Int32Array(mx * mz).fill(-9), sawWall = new Int32Array(mx * mz).fill(-9), line = new Float32Array(RAYS * BINS).fill(-9), at = { x: 1e9, y: 0, z: 0 }, api = { turn: 0, line, on: !ctx.q.has('all'), away: false }, tiles = [], things = []; let part = 0, rest = 0; const was = { x: 1e9, y: 0, z: 0 };
  function rays(from, to, e, turn) {
    for (let r = from; r < to; r++) {
      const dx = Math.sin(r * STEP), dz = -Math.cos(r * STEP), row = r * BINS; let up = -9, bin = 0, last = -1, d0 = 1;
      if (e.x < x0 || e.x >= x0 + w || e.z < z0 || e.z >= z0 + h) {   // from outside: where does the ray come in?
        const ax = (x0 - e.x) / (dx || 1e-9), bx = (x0 + w - e.x) / (dx || 1e-9), az = (z0 - e.z) / (dz || 1e-9), bz = (z0 + h - e.z) / (dz || 1e-9), a = Math.max(Math.min(ax, bx), Math.min(az, bz)), b = Math.min(Math.max(ax, bx), Math.max(az, bz)); d0 = b > Math.max(a, 0) ? Math.max(1, a + .05) : 1e9; }
      for (let d = d0; d < d0 + far; d += CELL) {
        while (bin * BIN < d && bin < BINS) line[row + bin++] = up;
        const x = e.x + dx * d, z = e.z + dz * d, i = Math.floor((x - x0) / CELL), j = Math.floor((z - z0) / CELL); if (i < 0 || j < 0 || i >= nx || j >= nz || up * d > highest - e.y) break;
        const c = j * nx + i, m = Math.floor((z - z0) / MARK) * mx + Math.floor((x - x0) / MARK), lim = up * d + e.y;
        if (land[c] >= lim) sawLand[m] = turn; if (tall[c] >= lim) { sawWall[m] = turn; if (last >= 0) sawWall[last] = turn; } last = m;
        const s = (wall[c] - e.y) / (d + CELL); if (s > up) up = s;
      }
      while (bin < BINS) line[row + bin++] = up;
    }
  }
  /** Can the eye see anything of an upright thing of this radius that reaches up to top? */
  api.sees = (x, z, radius, top) => {
    if (!api.on || api.away) return true; const dx = x - at.x, dz = z - at.z, d = Math.hypot(dx, dz), near = d - radius - 3; if (near < 30) return true;
    const slope = (top - at.y) / near + .004, a = Math.atan2(dx, -dz) / STEP, half = Math.ceil((radius + 3) / d / STEP) + 1, b = Math.min(BINS - 1, near / BIN | 0), hop = Math.max(1, half >> 4);
    for (let k = -half; k <= half; k += hop) if (line[(((Math.round(a) + k) % RAYS) + RAYS) % RAYS * BINS + b] <= slope) return true; return false;
  };
  const box = (o, saw) => { const g = o.geometry; g.boundingBox ?? g.computeBoundingBox(); const b = g.boundingBox, c = v => v < 0 ? 0 : v; if (b.max.x - b.min.x > 420) return; const i0 = c((b.min.x - x0 - 3) / MARK | 0), i1 = Math.min(mx - 1, (b.max.x - x0 + 3) / MARK | 0), j0 = c((b.min.z - z0 - 3) / MARK | 0), j1 = Math.min(mz - 1, (b.max.z - z0 + 3) / MARK | 0), cells = []; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cells.push(j * mx + i); tiles.push({ o, saw, cells }); };
  for (const o of ctx.mods.buildings?.group?.children ?? []) box(o, sawWall);
  for (const o of ctx.mods.ground?.tiles ?? []) box(o, sawLand);
  for (const o of ctx.mods.sites?.group?.children ?? []) if (!o.isInstancedMesh) { o.geometry.boundingSphere ?? o.geometry.computeBoundingSphere(); o.geometry.boundingBox ?? o.geometry.computeBoundingBox(); const s = o.geometry.boundingSphere; things.push({ o, x: s.center.x, z: s.center.z, r: s.radius, top: o.geometry.boundingBox.max.y }); }
  function choose() { const t = api.turn; for (const { o, saw, cells } of tiles) { let on = !api.on; for (let i = 0; !on && i < cells.length; i++) on = saw[cells[i]] >= t - 2; o.layers.set(on ? 0 : 1); } for (const o of things) o.o.layers.set(api.sees(o.x, o.z, o.r, o.top) ? 0 : 1); }
  api.choose = choose;
  /** Call before the parts are updated. An eighth of the circle each frame; the whole of it after a jump. On the move every other round starts from where the rider will be, so that nothing behind a corner comes late. */
  api.update = () => {
    const e = ctx.camera.position; if (!Number.isFinite(e.x + e.y + e.z)) return;   // nobody has placed the camera yet
    if (api.away = !!ctx.north?.asleep('buildings')) { at.x = 1e9; return; }   // far out in the north none of this is drawn; on the way back the whole circle is looked at once
    if (Math.hypot(e.x - at.x, e.z - at.z, e.y - at.y) > 7) { Object.assign(was, e); rest = 0; Object.assign(at, { x: e.x, y: e.y, z: e.z }); api.turn += 3; rays(0, RAYS, at, api.turn); part = 0; choose(); return; }
    if (part === 0) { const mx = e.x - was.x, mz = e.z - was.z, moved = Math.hypot(mx, mz, e.y - was.y); if (moved < .02) { if (rest > 3) return; rest++; } else rest = 0; was.x = e.x; was.y = e.y; was.z = e.z; const lead = (api.turn & 1) && moved > .05 ? 2.6 / moved * Math.min(1, moved / .5) : 0; Object.assign(at, { x: e.x + mx * lead, y: e.y, z: e.z + mz * lead }); }
    rays(part * RAYS / PARTS, (part + 1) * RAYS / PARTS, at, api.turn + 1); if (++part === PARTS) { part = 0; api.turn++; choose(); }
  };
  return api;
}
