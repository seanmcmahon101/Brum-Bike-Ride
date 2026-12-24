// Reads the baked world the way the game does, for the tests: heights, the drawn ground mesh, the surface mask. No packages.
import fs from 'node:fs'; import zlib from 'node:zlib';
/** An 8-bit PNG with one or more channels -> its first channel. */
export function png(file) {
  const b = fs.readFileSync(file); let o = 8, w, h, type, pal, dat = []; while (o < b.length) { const n = b.readUInt32BE(o), t = b.toString('latin1', o + 4, o + 8), d = b.subarray(o + 8, o + 8 + n); if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); type = d[9]; if (d[8] !== 8 || d[12]) throw Error(file + ': only plain 8-bit pictures'); } if (t === 'PLTE') pal = d; if (t === 'IDAT') dat.push(d); o += 12 + n; }
  const c = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type], raw = zlib.inflateSync(Buffer.concat(dat)), s = w * c, out = new Uint8Array(w * h); let prev = new Uint8Array(s), cur = new Uint8Array(s);
  for (let y = 0, i = 0; y < h; y++) { const f = raw[i++]; for (let x = 0; x < s; x++, i++) { const a = x >= c ? cur[x - c] : 0, u = prev[x], q = x >= c ? prev[x - c] : 0; let p = 0; if (f === 1) p = a; else if (f === 2) p = u; else if (f === 3) p = (a + u) >> 1; else if (f === 4) { const e = a + u - q, A = Math.abs(e - a), B = Math.abs(e - u), C = Math.abs(e - q); p = A <= B && A <= C ? a : B <= C ? u : q; } cur[x] = raw[i] + p; } for (let x = 0; x < w; x++) out[y * w + x] = pal ? pal[cur[x * c] * 3] : cur[x * c]; [prev, cur] = [cur, prev]; }
  return { w, h, d: out };
}
const gz = f => { const b = zlib.gunzipSync(fs.readFileSync(f)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
/** Pieces of the world: the centre, and every tile of the north if there is one. Each: { name, x0, z0, w, h, cell, ground(x, z), kind(x, z), mesh: { x, z, cl, ix } }; a tile also has roads, as in dev/NORTH-DATA.md */
export const NORTH = process.env.NORTH_DIR || 'public/north';          // the baked north to test: NORTH_DIR=public/north-next npm test
export function* pieces(dir = 'public', nd = NORTH) {
  { const M = JSON.parse(fs.readFileSync(dir + '/world/meta.json')), H = Float32Array.from(new Uint16Array(gz(dir + '/world/height.binz')), v => v / 500), g = gz(dir + '/world/ground.binz'), n = M.verts, m = png(dir + '/world/mask.png'); yield piece('centre', M.x0, M.z0, M.w, M.h, M.cell, M.nx, M.nz, H, new Uint32Array(g, 0, n), new Uint32Array(g, n * 4, n), new Uint8Array(g, n * 8, n), new Uint32Array(g, n * 9 + (4 - n % 4) % 4, M.tris), m); }
  const T = nd + '/t'; if (fs.existsSync(T)) for (const f of fs.readdirSync(T).sort()) { const b = gz(`${T}/${f}`), n = new Uint32Array(b, 0, 1)[0], { b: at, roads, decks } = JSON.parse(Buffer.from(b, 4, n).toString()), [i, j] = f.split('.')[0].split('_').map(Number), get = (k, A) => new A(b, 4 + n + at[k][0], at[k][1] / A.BYTES_PER_ELEMENT); yield Object.assign(piece('tile ' + i + '_' + j, -720 + i * 240, -600 + j * 240, 240, 240, 3, 80, 80, Float32Array.from(get('h', Uint16Array), v => v / 200 - 50), get('qx', Uint16Array), get('qz', Uint16Array), get('cl', Uint8Array), get('ix', Uint32Array), { w: 480, h: 480, d: get('mask', Uint8Array) }, get('hard', Uint8Array)), { roads: roads ?? [], decks: decks ?? [] }); }
}
function piece(name, x0, z0, w, h, cell, nx, nz, H, qx, qz, cl, ix, mask, hard) {
  const row = nx + 1, ground = (x, z) => { const a = Math.min(Math.max((x - x0) / cell, 0), nx - 1e-4), b = Math.min(Math.max((z - z0) / cell, 0), nz - 1e-4), i = a | 0, j = b | 0, u = a - i, v = b - j, k = j * row + i, p = H[k], q = H[k + 1], r = H[k + row], s = H[k + row + 1]; return u > v ? p + u * (q - p) + v * (s - q) : p + v * (r - p) + u * (s - r); };
  return { hard, name, x0, z0, w, h, cell, ground, H, nx, nz, mask, kind: (x, z) => { const i = Math.floor((x - x0) * 2), j = Math.floor((z - z0) * 2); return i < 0 || j < 0 || i >= mask.w || j >= mask.h ? 0 : mask.d[j * mask.w + i]; }, mesh: { x: Float64Array.from(qx, v => v / 50 + x0), z: Float64Array.from(qz, v => v / 50 + z0), cl, ix } };
}
