// Everything that is painted on or cut into the roads of a tile, as one mesh. marks-net.js: what the map knows; marks-streets.js: lines and junctions; marks-plan.js: what goes where; marks-paint.js and marks-signs.js: the brush and the letters. Runs in ground-worker.js; ground.js draws it.
import net from './marks-net.js';
import { streets } from './marks-streets.js';
import { brush, DARK, PALE } from './marks-paint.js';
import { plan } from './marks-plan.js';
let whole = null;
/** rows of a tile that is not the real north (?north=fake), as a little net of their own */
const own = (rows, X, Z) => streets({ w: rows.filter(r => r[1] > 0 && r[4].length > 3).map(([st, c, w, one, l]) => { const d = []; let a = 0, b = 0; for (let k = 0; k < l.length; k += 2) { const x = Math.round((l[k] + X) * 10), z = Math.round((l[k + 1] + Z) * 10); if (k && x === a && z === b) continue; d.push(x - a, z - b); a = x; b = z; } return [st, c, w * 100, one ? 1 : 0, 0, 0, 0, 30, 0, d]; }).filter(r => r[9].length > 3), p: [] });

/** tile i, j with its corner X, Z; H heights, mask and light by the half metre (light: 4 bytes, the second says whether the sun gets here), edge and pos: the kerbs as kerbs.js found them, cars [[x, z, yaw], ...], KERB; real: is this the real north? -> { p: positions, n: normals, k: [across, half as wide, sun, along], t: [material, seed, tone, strength], i } */
export function marks({ i, j, X, Z, H, mask, light, edge, pos, rows, cars, tram = [], KERB, real }) {
  const S = real ? whole ??= streets(net) : own(rows, X, Z), M = 480, at = v => v < 0 ? 0 : v > M - 1 ? M - 1 : v | 0, b = brush(H, X, Z, light), open = mask.slice();
  for (const [x, z, yaw] of cars) { const s = Math.sin(yaw), c = Math.cos(yaw); for (let u = -2.6; u <= 2.6; u += .47) for (let v = -1.2; v <= 1.2; v += .48) { const k = at((z + c * u - s * v) * 2) * M + at((x + s * u + c * v) * 2); if (!mask[k]) open[k] = 1; } }   // the plan is blocked under a parked car, but there is road
  const surface = (x, z) => { const a = Math.floor((x - X) * 2), c = Math.floor((z - Z) * 2); if (a < 0 || c < 0 || a >= M || c >= M) return undefined; return open[c * M + a]; };
  const kerbs = edge.chains.map(({ v }) => { const p = []; for (const e of v) { const x = pos[e * 3], z = pos[e * 3 + 2], n = p.length; if (!n || Math.hypot(x - p[n - 2], z - p[n - 1]) > .06) p.push(x, z); } return { p, side: edge.side }; });
  plan({ S, b, i, j, X, Z, surface, kerbs, cars, KERB });
  for (const l of tram) for (const o of [-.7175, .7175]) { const r = []; for (let k = 0; k < l.length; k += 2) { const p = Math.max(k - 2, 0), q = Math.min(k + 2, l.length - 2), dx = l[q] - l[p], dz = l[q + 1] - l[p + 1], s = o / (Math.hypot(dx, dz) || 1); r.push(l[k] + X - dz * s, l[k + 1] + Z + dx * s); } b.strip(DARK, r, .06); b.strip(PALE, r, .03, { up: .004 }); }      // tram rails, on from the centre's
  return b.done();
}
