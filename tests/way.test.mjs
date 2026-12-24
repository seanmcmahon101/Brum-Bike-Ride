// npm test   One can ride from Victoria Square to Sutton Coldfield: nothing solid stands on the way, and the city centre and the north are open to each other.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { pieces } from './world.mjs';
const has = fs.existsSync('public/north/index.json'), skip = has ? false : 'no north here', all = has ? [...pieces()] : [], centre = all[0], at = new Map(all.slice(1).map(P => [P.x0 + ',' + P.z0, P]));
const inC = (x, z) => x >= -720 && x < 720 && z >= -600 && z < 600, tile = (x, z) => at.get(-720 + Math.floor((x + 720) / 240) * 240 + ',' + (-600 + Math.floor((z + 600) / 240) * 240));
/** as src/north.js sees it: the centre's own border, two metres wide, is open where a tile lies next to it */
const kind = (x, z) => { if (inC(x, z)) { const a = x > 717.99 && tile(721, z) ? 717.99 : x, b = z < -597.99 && tile(x, -601) ? -597.99 : z; return centre.kind(a, b); } return tile(x, z)?.kind(x, z) ?? 0; };
const rides = (x, z) => { const k = kind(x, z); return k !== 0 && k !== 5; };
test('Victoria Square to Sutton Town Hall by bike, half a metre at a time', { skip }, () => {
  // spreads out from the start over everything that a wheel with 40 cm of room on both sides can reach, in cells of one metre
  const X0 = -720, Z0 = -10320, w = 7000, h = 10920, seen = new Uint8Array(w * h), start = [-163, 112], q = [[...start]], free = (x, z) => rides(x + .5, z + .5) && rides(x + .1, z + .5) && rides(x + .9, z + .5) && rides(x + .5, z + .1) && rides(x + .5, z + .9), key = (x, z) => (Math.floor(z) - Z0) * w + Math.floor(x) - X0;
  let ring = [[Math.floor(start[0]), Math.floor(start[1])]]; seen[key(...ring[0])] = 1; let n = 0; while (ring.length) { const next = []; for (const [x, z] of ring) { n++; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const p = x + a, r = z + b; if (p < X0 || r < Z0 || p >= X0 + w || r >= Z0 + h) continue; const k = key(p, r); if (!seen[k] && free(p, r)) { seen[k] = 1; next.push([p, r]); } } } ring = next; }
  const near = (x, z, d = 12) => { for (let b = -d; b <= d; b++) for (let a = -d; a <= d; a++) { const p = Math.floor(x) + a, r = Math.floor(z) + b; if (p >= X0 && r >= Z0 && p < X0 + w && r < Z0 + h && seen[key(p, r)]) return true; } return false; };
  const S = JSON.parse(fs.readFileSync('public/north/index.json')).spine, lost = []; for (let i = 0; i < S.length; i += 2) if (!near(S[i], S[i + 1], 4)) lost.push([Math.round(S[i]), Math.round(S[i + 1])]);
  assert.ok(n > 1e6, `only ${n} m2 can be reached`); assert.equal(lost.length, 0, `cut off: ${JSON.stringify(lost.slice(0, 12))} and more, ${lost.length} of ${S.length / 2} points of the way`);
  for (const [name, x, z] of [['Salford Circus', 2704, -3170], ['Erdington High Street', 4180, -4870], ['Six Ways', 3830, -4640], ['Wylde Green', 4940, -6150], ['Boldmere', 4330, -6450], ['The Parade', 5080, -8960], ['Holy Trinity', 5290, -9290], ['Town Gate', 4745, -9410]]) assert.ok(near(x, z, 25), name + ' cannot be reached');
});
