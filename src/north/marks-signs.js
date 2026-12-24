// Letters, arrows, bicycles and speed roundels for the road, drawn out lengthways as in Britain. Everything is given by a frame { x, z, dx, dz }: a place and the way the reader travels, so nothing can come out mirrored.
import { WHITE } from './marks-paint.js';
const { cos, sin, PI, max } = Math;
// strokes on a field 8 wide and 8 high, two digits a point; ~ an open curve, = a closed one (their points are what the curve is pulled towards)
const FONT = { A: '004880 2363', B: '0008 ~08787404 ~04848000', C: '~86880804008082', D: '0008 ~0888848000', E: '88080080 0464', F: '880800 0464', G: '~86880804008083 8353', H: '0008 8088 0484', I: '4048', J: '~8884800002', K: '0008 8803 3580', L: '080080', M: '0008438880', N: '00088088', O: '=008084880804', P: '0008 ~08888404', Q: '=008084880804 5280', R: '0008 ~08888404 4480', S: '~8688080484800002', T: '0888 4840', U: '~080400808488', V: '084088', W: '0820466088', X: '0088 0880', Y: '084488 4440', Z: '08880080', 0: '=008084880804', 1: '164840', 2: '~0608888500 0080', 3: '~0708888444 ~4484800001', 4: '60680282', 5: '880804 ~0485800001', 6: '~8788080400808404', 7: '088830', 8: '=04848808 =00808404', 9: '~0100808488080484' };
const soft = (p, shut) => { for (let k = 0; k < 2; k++) { const o = [], m = p.length; if (!shut) o.push(p[0]); for (let i = 0; i < (shut ? m : m - 1); i++) { const a = p[i], b = p[(i + 1) % m]; if (shut || i > 0) o.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25]); if (shut || i < m - 2) o.push([a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]); } if (!shut) o.push(p[m - 1]); p = o; } if (shut) p.push(p[0]); return p; };
const SHAPE = {}; for (const c in FONT) SHAPE[c] = FONT[c].split(' ').map(s => { const k = s[0], t = k === '~' || k === '=' ? s.slice(1) : s, p = []; for (let i = 0; i < t.length; i += 2) p.push([+t[i] / 8, +t[i + 1] / 8]); return k === '~' ? soft(p) : k === '=' ? soft(p, true) : p; });
const LONG = 2.1, ring = (x, y, r, n = 14, ry = r) => Array.from({ length: n + 1 }, (_, i) => [x + cos(i / n * 2 * PI) * r, y + sin(i / n * 2 * PI) * ry]);
/** a frame further on (v) and to the right (u) */
export const move = (F, u, v) => ({ ...F, x: F.x - F.dz * u + F.dx * v, z: F.z + F.dx * u + F.dz * v });
const draw = (b, F, paths, h, o) => { for (const p of paths) { const Q = new Array(p.length * 2); for (let i = 0; i < p.length; i++) { Q[i * 2] = p[i][0]; Q[i * 2 + 1] = p[i][1]; } b.strip(o.t ?? WHITE, Q, h, { ...o, F }); } };
/** one word, its middle at the foot of the frame, H metres long the way one travels, w the width of a letter */
export function word(b, F, text, H = 1.6, w = .5, o = {}) { const gap = w * .42, n = text.length, all = n * w + (n - 1) * gap, G = { ...F, k: LONG }, h = o.h ?? max(.05, w * .115); for (let i = 0; i < n; i++) { const S = SHAPE[text[i]]; if (!S) continue; const x = -all / 2 + i * (w + gap), slim = text[i] === 'I' || text[i] === '1' ? .5 : 1; draw(b, G, S.map(p => p.map(([u, v]) => [x + w / 2 + (u - .5) * (w - 2 * h) * slim, h + v * (H / LONG - 2 * h)])), h, o); } return all; }
/** words one after the other: the first is read first, so it lies nearest */
export function words(b, F, list, H, w, o = {}) { list.forEach((t, i) => word(b, move(F, 0, i * (H * 1.5)), t, H, w, o)); }
/** 20 or 30 in its long ring; 4.3 m */
export function roundel(b, F, mph, o = {}) { const G = { ...F, k: 2.5 }; draw(b, G, [ring(0, .86, .78, 26)], .075, o); word(b, move(F, 0, 1.3), String(mph), 1.75, .43, { ...o, h: .06 }); }
/** where: 1 left, 2 ahead, 4 right, added up; H metres long */
export function arrow(b, F, where, H = 4, o = {}) {
  const at = (u, v) => { const G = move(F, u, v); return [G.x, G.z]; }, stem = (p, h = .075) => { const Q = []; for (const [u, v] of p) { const G = at(u, v); Q.push(...G); } b.strip(WHITE, Q, h, o); };
  if (where & 2) { stem([[0, 0], [0, H - 1.25]]); b.wedge(WHITE, at(0, H), at(-.3, H - 1.3), at(.3, H - 1.3), o); }
  for (const [bit, g] of [[1, -1], [4, 1]]) if (where & bit) { const y = where & 2 ? H * .42 : H * .62; stem(where & 2 ? [[0, y - .5], [g * .12, y + .12], [g * .5, y + .5]] : [[0, 0], [0, y - .45], [g * .1, y + .1], [g * .5, y + .5]], .085); b.wedge(WHITE, at(g * 1.0, y + .72), at(g * .42, y - .12), at(g * .42, y + 1.12), o); }
}
/** the bicycle, W metres wide, seen from its right side with the bars to the right */
export function bike(b, F, W = 1, o = {}) { const r = W * .21, a = W * .28, G = { ...F, k: 1.75 }, h = o.h ?? W * .032, y = r + h; draw(b, G, [ring(-a, y, r), ring(a, y, r), [[-a, y], [-.1 * W, y + .27 * W], [.19 * W, y + .27 * W], [.0, y], [-a, y]], [[0, y], [-.13 * W, y + .36 * W]], [[-.21 * W, y + .37 * W], [-.05 * W, y + .37 * W]], [[a, y], [.17 * W, y + .38 * W], [.29 * W, y + .41 * W]]], h, o); return (y + .45 * W) * 1.75; }
