// The people of Birmingham: modelled, dressed, posed and walked about in code.
// Bodies are skins over 23 bones. The poses (walks, chats, seats) are worked out once here, with the feet held to the ground, and stored in a small picture;
// the vertex shader reads it, so a moving person costs the processor only a position, a speed and a phase.
import * as THREE from 'three';
import { cityLight } from './world.js';
import { rng, sight, track } from './traffic.js';

const { sin, cos, abs, min, max, sqrt, hypot, floor, atan2, PI, sign, exp } = Math, D = PI / 180, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
/** table lookup: rows [x, value, value, ...], eased between rows */
const curve = (t, x) => { let i = 0; while (i < t.length - 2 && x > t[i + 1][0]) i++; const a = t[i], b = t[i + 1], k = clamp((x - a[0]) / (b[0] - a[0]), 0, 1); return a.length < 3 ? lerp(a[1], b[1], k) : a.slice(1).map((v, q) => lerp(v, b[q + 1], k)); };

// ---------------------------------------------------------------- bones. Rest pose: upright, arms and legs hanging straight down. 1.75 m tall, 7.5 heads.
const J = { pelvis: [0, .97, 0], spine: [0, 1.05, 0], chest: [0, 1.22, 0], neck: [0, 1.465, -.018], head: [0, 1.54, -.004], sh: [.183, 1.405, -.012], el: [.183, 1.12, -.012], wr: [.183, .872, -.012], hip: [.09, .92, 0], knee: [.09, .49, 0], ankle: [.09, .08, 0], ball: [.09, .02, .11] };
const PELVIS = 0, SPINE = 1, CHEST = 2, NECK = 3, HEAD = 4, ARM = [5, 8], LEG = [11, 15], SKIRT = [19, 20], HEM = [21, 22], BONES = 23;         // ARM + 1 forearm, + 2 hand; LEG + 1 shin, + 2 foot, + 3 toes; index 0 left (+x), 1 right
const SKIN = 0, TOP = 1, BOTTOM = 2, SHOE = 3, HAIR = 4, INNER = 5, BAG = 6, CLOTH = 7, DARK = 8;                              // what a surface is made of; every person has a colour for each

class Flesh {
  constructor() { this.p = []; this.b = []; this.s = []; this.i = []; this.nn = []; this.part = 0; }
  /** a skin over rings of points. bone(p) -> [bone, bone, weight of the second]; shade(p) -> 0..1, light that reaches it; fat = how much a heavier build swells it */
  skin(rings, slot, bone, { shade = () => 1, fat = () => 0, close = true, cap = '' } = {}) {
    const o = this.p.length / 3, n = rings[0].length, m = rings.length, N = Array.from({ length: n * m }, () => [0, 0, 0]);
    const tri = (a, b, c) => { const A = rings[a / n | 0][a % n], B = rings[b / n | 0][b % n], C = rings[c / n | 0][c % n], ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; if (x * x + y * y + z * z < 1e-16) return; for (const q of [a, b, c]) { N[q][0] += x; N[q][1] += y; N[q][2] += z; } this.i.push(o + a, o + b, o + c); };
    for (let j = 0; j + 1 < m; j++) for (let i = 0; i < (close ? n : n - 1); i++) { const a = j * n + i, b = j * n + (i + 1) % n; tri(a, b, b + n); tri(a, b + n, a + n); }
    if (cap.includes('a')) for (let i = 1; i + 1 < n; i++) tri(0, i + 1, i); if (cap.includes('b')) for (let i = 1; i + 1 < n; i++) tri((m - 1) * n, (m - 1) * n + i, (m - 1) * n + i + 1);
    rings.forEach((r, j) => r.forEach((p, i) => { const q = N[j * n + i], l = hypot(...q) || 1; this.p.push(...p); this.nn.push(q[0] / l, q[1] / l, q[2] / l); const [a, b, w] = bone(p, j, i); this.b.push(a, b, w, typeof slot === 'function' ? slot(p, j, i) : slot); this.s.push(shade(p, j, i), fat(p, j, i), this.part); }));
  }
  geometry() { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nn, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(this.b, 4)); g.setAttribute('aS', new THREE.Float32BufferAttribute(this.s, 3)); g.setIndex(this.i); return g; }
}
/** an oval ring at height y. rx half width, f and b depth to the front and the back, e squareness. Runs anticlockwise from above, so skins built upwards face out. */
const oval = (n, x, y, z, rx, f, b, e = 2, turn = 0) => Array.from({ length: n }, (_, i) => { const a = i / n * 2 * PI + turn, c = cos(a), s = -sin(a), k = 2 / e; return [x + sign(c) * abs(c) ** k * rx, y, z + sign(s) * abs(s) ** k * (s > 0 ? f : b)]; });
const flip = r => r.map(l => [...l].reverse());

// ---------------------------------------------------------------- the body: half width, front, back at each height
const MALE = [[.78, .11, .06, .07], [.83, .16, .088, .112], [.9, .174, .098, .125], [.97, .169, .102, .115], [1.05, .158, .104, .098], [1.13, .154, .106, .095], [1.22, .162, .113, .102], [1.3, .17, .12, .113], [1.36, .174, .11, .116], [1.4, .17, .092, .106], [1.43, .143, .07, .09], [1.452, .102, .058, .076], [1.472, .066, .05, .064]];
const FEMALE = [[.78, .11, .058, .07], [.83, .162, .086, .12], [.9, .177, .095, .134], [.97, .168, .098, .12], [1.05, .143, .09, .092], [1.12, .13, .087, .082], [1.2, .14, .102, .087], [1.27, .15, .137, .094], [1.33, .15, .117, .098], [1.375, .15, .09, .097], [1.412, .13, .068, .084], [1.442, .09, .053, .068], [1.466, .058, .045, .057]];
const trunk = (y, fem) => { const a = curve(MALE, y), b = curve(FEMALE, y); return a.map((v, i) => lerp(v, b[i], fem)); };
const boneTrunk = p => { const y = p[1]; if (y < .905) { const b = y < .5 ? HEM : SKIRT; return [b[0], b[1], ss(.07, -.07, p[0])]; } if (y < 1.13) return [PELVIS, SPINE, ss(.99, 1.13, y)]; if (y < 1.3) return [SPINE, CHEST, ss(1.14, 1.3, y)]; return [CHEST, NECK, ss(1.455, 1.51, y)]; };
const boneSeat = p => p[1] < .86 ? [PELVIS, LEG[p[0] > 0 ? 0 : 1], .35 * ss(.02, .1, abs(p[0]))] : [PELVIS, SPINE, ss(.99, 1.13, p[1])];
const boneLeg = s => p => { const y = p[1], L = LEG[s]; if (y > .74) return [L, PELVIS, ss(.8, .95, y) * .6]; if (y > .4) return [L, L + 1, ss(.565, .415, y)]; return [L + 1, L + 2, ss(.13, .06, y)]; };
const boneArm = s => p => { const y = p[1], A = ARM[s]; if (y > 1.3) return [A, CHEST, ss(1.33, 1.44, y) * .6]; if (y > 1.0) return [A, A + 1, ss(1.175, 1.065, y)]; return [A + 1, A + 2, ss(.905, .85, y)]; };
const shadeTrunk = p => (1 - .32 * ss(.1, .16, abs(p[0])) * ss(1.0, 1.1, p[1]) * ss(1.4, 1.3, p[1])) * (1 - .3 * ss(1.4, 1.47, p[1])) * (1 - .35 * ss(.95, .5, p[1]));
const shadeLeg = p => .66 + .34 * ss(.055, .115, abs(p[0])) - .22 * ss(.7, .86, p[1]);
const belly = p => ss(.8, 1.02, p[1]) * ss(1.36, 1.15, p[1]) * (p[2] > 0 ? 1 : .45) + .3;

/** legs in trousers, tights or bare */
function legs(F, n, slot, { wide = 0, hem = .06, fem = 0, top = .9 }) {
  const T = [[.04, .034, .036, .044], [.085, .036, .038, .046], [.16, .038, .041, .05], [.28, .049, .047, .07], [.36, .054, .049, .074], [.44, .05, .052, .056], [.49, .052, .06, .052], [.55, .058, .064, .058], [.66, .071, .076, .076], [.78, .083, .086, .092], [.86, .085, .084, .1], [.93, .07, .06, .08]];
  const ys = (n > 8 ? [.04, .075, .12, .2, .28, .36, .42, .46, .49, .52, .56, .66, .76, .85, .92] : [.05, .2, .36, .46, .53, .68, .84, .92]).filter(y => y >= hem - .001 && y <= top + .03); if (ys[0] > hem + .01) ys.unshift(hem);
  for (const s of [0, 1]) { const m = s ? -1 : 1, R = ys.map(y => { const [rx, f, b] = curve(T, y), w = wide * lerp(1.15, .75, ss(.3, .8, y)) + .004, k = 1 - .04 * fem; return oval(n, m * (.09 + .004 * ss(.6, .9, y)), y, -.004 - .006 * ss(.5, .3, y), (rx + w) * k, (f + w) * k, (b + w * 1.1) * k, 2.1); });
    if (slot !== SKIN) R.unshift(R[0].map(([x, y, z]) => [lerp(m * .09, x, .72), y + .03, z * .72])); F.skin(R, slot, boneLeg(s), { shade: (p, j) => shadeLeg(p) * (slot !== SKIN && !j ? .25 : 1) * (.8 + .2 * ss(.05, .2, p[1])), fat: p => ss(.35, .75, p[1]) * .8 + .1 }); }
}
function seat(F, n, slot, fem, ease) { const ys = n > 10 ? [.785, .81, .85, .9, .96, 1.02, 1.05] : [.79, .85, .95, 1.04]; F.skin(ys.map(y => { const [x, f, b] = trunk(y, fem); return oval(n, 0, y, 0, x + ease, f + ease, b + ease, 2.3); }), slot, boneSeat, { cap: 'a', shade: p => .6 + .4 * ss(.79, .93, p[1]), fat: belly }); }

function shoes(F, n, kind) {                                              // kind 0 trainer, 1 leather, 2 ankle boot, 3 flat pump
  const Z = [[-.074, .018, .056], [-.064, .032, .074], [-.03, .036, .092], [.015, .037, .094], [.05, .038, .076], [.09, .044, .06], [.125, .045, .051], [.16, .037, .044], [.185, .022, .034], [.193, .006, .02]], thick = [.006, .001, .004, -.003][kind], tops = [0, .004, .012, -.03][kind];
  for (const s of [0, 1]) { const m = s ? -1 : 1, R = Z.filter((_, i) => n > 8 || i % 2 === 0 || i === 9).map(([z, w, h]) => { const H = h + (z < .04 ? tops : 0), W = w + thick, o = .006 * ss(.02, .19, z), L = []; for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, c = cos(a), q = sin(a); L.push([m * (.09 + o) + c * W * (q < 0 ? 1.06 : 1) * (q > .7 ? .9 : 1), q < -.2 ? .003 : .012 + max(0, q) ** .8 * (H - .012), z]); } return L; });
    F.skin(R, SHOE, p => p[2] > .07 ? [LEG[s] + 2, LEG[s] + 3, ss(.085, .13, p[2])] : [LEG[s] + 2, LEG[s] + 1, ss(.07, .11, p[1]) * .5], { cap: 'ab', shade: p => .55 + .45 * ss(.0, .05, p[1]) }); if (kind === 3) F.skin([.055, .075, .1].map(y => oval(n, m * .09, y, -.004, .032, .034, .042)), SKIN, boneLeg(s)); }
}
function hands(F, n) {
  const A = [[.9, .022, .027, 0], [.872, .02, .025, 0], [.845, .018, .034, .002], [.815, .017, .039, .004], [.785, .0155, .037, .008], [.758, .0145, .034, .016], [.733, .013, .029, .028], [.716, .007, .017, .036]];
  for (const s of [0, 1]) { const m = s ? -1 : 1, x = m * J.sh[0], z0 = J.sh[2] + .002; F.skin(flip(A.filter((_, i) => n > 6 || i % 2 === 0 || i === 7).map(([y, w, d, c]) => oval(n, x - m * c, y, z0 + c * .35, w, d, d, 2.6))), SKIN, p => [ARM[s] + 1, ARM[s] + 2, ss(.9, .855, p[1])], { cap: 'b', shade: () => .92 });
    if (n > 6) F.skin(flip([[.858, .026, .012], [.835, .043, .012], [.81, .052, .0105], [.787, .055, .008], [.778, .055, .003]].map(([y, z, r]) => oval(5, x - m * .006, y, z0 + z, r, r, r))), SKIN, () => [ARM[s] + 2, ARM[s] + 2, 0], { shade: () => .95 }); }
}
/** arm tubes from wrist or sleeve end up over the shoulder */
function arms(F, n, slot, { ease = .01, end = .885, from, fem = 0, bare = false }) {
  const T = [[.875, .024, .027], [.93, .028, .031], [1.02, .038, .04], [1.09, .042, .042], [1.13, .041, .043], [1.2, .045, .05], [1.3, .05, .058], [1.35, .052, .061], [1.385, .049, .058], [1.41, .04, .049], [1.427, .026, .034], [1.434, .008, .012]], hi = from ?? 1.434;
  const ys = (n > 6 ? [.875, .93, .99, 1.04, 1.08, 1.12, 1.16, 1.2, 1.27, 1.33, 1.37, 1.4, 1.42, 1.434] : [.875, 1.0, 1.1, 1.17, 1.3, 1.39, 1.434]).filter(y => y > end + .012 && y <= hi - (from ? .01 : 0)); ys.unshift(end); if (from) ys.push(from); const k = 1 - .13 * fem;
  for (const s of [0, 1]) { const m = s ? -1 : 1, R = ys.map(y => { const [w, d] = curve(T, y), e = ease * lerp(1.1, .8, ss(1, 1.4, y)); return oval(n, m * (J.sh[0] - .016 * fem * ss(1.1, 1.4, y) - .03 * ss(1.36, 1.434, y)), y, J.sh[2] + .003 * ss(1.1, .9, y), w * k + e, d * k + e, d * k + e, 2.1); });
    if (!bare) R.unshift(R[0].map(([x, y, z]) => [lerp(m * J.sh[0], x, .75), y + .025, lerp(J.sh[2], z, .75)])); F.skin(R, slot, boneArm(s), { cap: from ? '' : 'b', shade: (p, j) => (!bare && !j ? .3 : 1) * (1 - .25 * ss(0, .05, J.sh[0] - abs(p[0])) * ss(1.36, 1.2, p[1])), fat: p => .25 + .35 * ss(1.0, 1.25, p[1]) }); }
}
function neck(F, n, fem, slot = SKIN) { const k = 1 - .14 * fem; F.skin([[1.43, .074, -.014], [1.465, .062, -.014], [1.49, .0565, -.013], [1.515, .055, -.008], [1.545, .054, -.002], [1.57, .05, .0]].map(([y, r, z]) => oval(n, 0, y, z, r * k, r * k, r * k * 1.05)), slot, p => p[1] < 1.5 ? [CHEST, NECK, ss(1.44, 1.5, p[1])] : [NECK, HEAD, ss(1.5, 1.56, p[1])], { shade: p => .62 + .3 * ss(1.53, 1.45, p[1]) }); }
/** a top: from the hem to the neck opening, with a turned-in edge */
function top(F, n, slot, { hem, ease, fem, flare = 0, neckY = 1.468, collar = 0 }) {
  const ys = (n > 10 ? [hem, .9, .96, 1.02, 1.08, 1.14, 1.2, 1.26, 1.31, 1.36, 1.4, 1.428, 1.45, neckY] : [hem, .96, 1.08, 1.2, 1.3, 1.4, neckY]).filter((y, i) => !i || y > hem + .02); if (hem < .8) ys.splice(1, 0, ...(n > 10 ? [.3, .45, .58, .7, .8] : [.45, .75]).filter(y => y > hem + .05));
  const R = ys.map(y => { let [x, f, b] = trunk(max(y, .9), fem); const e = ease * ss(1.475, 1.4, y) + .002; if (y < .92) { const k = (.92 - y) / .92; x += flare * k; f += flare * k * .8 + .012 * ss(.9, .7, y); b += flare * k * .75; } if (y < 1.04 && y > .8) f += ease * .3; return oval(n, 0, y, 0, x + e, f + e, b + e, 2.25); });
  R.unshift(R[0].map(([x, y, z]) => [x * .9, y + .02, z * .88])); F.skin(R, slot, boneTrunk, { cap: hem < .8 ? 'a' : '', shade: (p, j) => shadeTrunk(p) * (j ? 1 : .22), fat: belly });
  if (collar) { const C = [[1.44, .078], [1.462, .072], [1.485, .068 + collar * .3], [1.5, .07 + collar * .5], [1.498, .06 + collar * .4], [1.47, .056]]; F.skin(C.map(([y, r]) => oval(n, 0, y + (collar > .03 ? .012 : 0), -.012, r * (1 - .1 * fem), r * (1 - .1 * fem) - .002, r * (1 - .06 * fem) + .004)), slot, p => [CHEST, NECK, ss(1.45, 1.53, p[1]) * .7], { shade: (p, j) => j > 3 ? .5 : .95 }); }
}
function hood(F, n) { F.skin([[1.31, .04, -.07, .135], [1.335, .085, -.03, .155], [1.38, .11, .0, .162], [1.42, .115, .03, .15], [1.45, .1, .05, .115], [1.475, .075, .03, .075]].map(([y, w, f, b]) => oval(n, 0, y + .012, -.02, w, max(f, .004), b, 2.2)), TOP, () => [CHEST, NECK, .1], { cap: 'a', shade: p => .75 + .25 * ss(-.05, -.16, p[2]) }); }

const OUTFITS = [                                                         // each one is a mesh of its own
  F => { top(F, 16, TOP, { hem: .885, ease: .011, fem: 0 }); arms(F, 9, TOP, { ease: .013, end: 1.2 }); arms(F, 8, SKIN, { ease: 0, end: .872, from: 1.24, bare: true }); neck(F, 10, 0); seat(F, 14, BOTTOM, 0, .008); legs(F, 10, BOTTOM, { wide: .013, hem: .035 }); shoes(F, 10, 0); hands(F, 8); },              // 0 T-shirt, jeans
  F => { top(F, 16, TOP, { hem: .85, ease: .022, fem: 0, collar: .035 }); arms(F, 9, TOP, { ease: .015, end: .875 }); neck(F, 10, 0); seat(F, 14, BOTTOM, 0, .006); legs(F, 10, BOTTOM, { wide: .013, hem: .035 }); shoes(F, 10, 0); hands(F, 8); },                                                      // 1 jacket
  F => { top(F, 16, TOP, { hem: .77, ease: .019, fem: 0, flare: .03, collar: .012 }); arms(F, 9, TOP, { ease: .013, end: .885 }); neck(F, 10, 0); seat(F, 14, BOTTOM, 0, .004); legs(F, 10, BOTTOM, { wide: .012, hem: .03 }); shoes(F, 10, 1); hands(F, 8); },                                             // 2 suit
  F => { top(F, 16, TOP, { hem: .86, ease: .026, fem: .3, collar: .02 }); hood(F, 12); arms(F, 9, TOP, { ease: .018, end: .885 }); neck(F, 10, .3); seat(F, 14, BOTTOM, .3, .006); legs(F, 10, BOTTOM, { wide: .009, hem: .05, fem: .3 }); shoes(F, 10, 0); hands(F, 8); },                                     // 3 hoodie
  F => { top(F, 16, TOP, { hem: .875, ease: .009, fem: 1 }); arms(F, 9, TOP, { ease: .008, end: 1.0, fem: 1 }); arms(F, 8, SKIN, { ease: 0, end: .872, from: 1.05, fem: 1, bare: true }); neck(F, 10, 1); seat(F, 14, BOTTOM, 1, .004); legs(F, 10, BOTTOM, { wide: .003, hem: .07, fem: 1 }); shoes(F, 10, 0); hands(F, 8); },   // 4 top, slim jeans
  F => { top(F, 16, TOP, { hem: .52, ease: .024, fem: .9, flare: .1, collar: .03 }); arms(F, 9, TOP, { ease: .014, end: .885, fem: 1 }); neck(F, 10, 1); legs(F, 10, BOTTOM, { wide: .003, hem: .07, fem: 1, top: .8 }); shoes(F, 10, 2); hands(F, 8); },                                                 // 5 knee-length coat
  F => { top(F, 16, p => p[1] < 1.075 ? BOTTOM : TOP, { hem: .5, ease: .009, fem: 1, flare: .17 }); arms(F, 9, TOP, { ease: .01, end: 1.25, fem: 1 }); arms(F, 8, SKIN, { ease: 0, end: .872, from: 1.29, fem: 1, bare: true }); neck(F, 10, 1); legs(F, 10, SKIN, { hem: .06, fem: 1, top: .7 }); shoes(F, 10, 3); hands(F, 8); },   // 6 dress or skirt
  F => { top(F, 16, TOP, { hem: .07, ease: .02, fem: .9, flare: .11 }); arms(F, 9, TOP, { ease: .02, end: .885, fem: 1 }); neck(F, 10, 1); shoes(F, 10, 3); hands(F, 8); },                                                                                                                       // 7 full-length dress
  F => { top(F, 16, TOP, { hem: .5, ease: .02, fem: .1, flare: .07, collar: .012 }); arms(F, 9, TOP, { ease: .015, end: .885 }); neck(F, 10, 0); legs(F, 10, BOTTOM, { wide: .03, hem: .07, top: .8 }); shoes(F, 10, 1); hands(F, 8); },                                                                         // 8 kameez
];
const FAR = o => o === 7 ? 3 : o === 5 || o === 6 || o === 8 ? 2 : 1;       // which of the three light figures stands in for an outfit

// ---------------------------------------------------------------- the head
const SKULL = [[1.511, .018, .074, .034], [1.52, .034, .087, .036], [1.535, .046, .092, .042], [1.56, .0585, .0915, .06], [1.585, .0655, .091, .076], [1.61, .0705, .0905, .088], [1.635, .0735, .0905, .095], [1.66, .0755, .095, .098], [1.69, .0745, .091, .097], [1.715, .0675, .078, .089], [1.735, .052, .057, .068], [1.747, .03, .031, .04], [1.7515, .001, .001, .001]];
/** a point of the bare head: a = 0 at the left ear, PI / 2 at the nose; out = distance above the skin */
function skull(a, y, out = 0) { const [x, f, b] = curve(SKULL, y), c = cos(a), s = sin(a), k = 2 / 2.25, up = ss(1.68, 1.752, y), side = 1 - up * .45, X = sign(c) * abs(c) ** k, Z = sign(s) * abs(s) ** k; return [X * (x + out * side), y + out * up, Z * ((s > 0 ? f : b) + out * side)]; }
const bump = (x, y, cx, cy, sx, sy) => exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2);
function face(p) { let [x, y, z] = p; if (z < .03) return p; const u = abs(x); z += curve([[1.575, 0], [1.583, .012], [1.592, .0225], [1.602, .019], [1.62, .0125], [1.642, .006], [1.66, .001], [1.8, 0]], y) * exp(-((x / curve([[1.58, .0135], [1.592, .0125], [1.62, .0085], [1.66, .008]], y)) ** 2));
  z += .0032 * bump(u, y, .012, 1.588, .006, .006) - .0095 * bump(u, y, .031, 1.638, .0145, .0095) + .004 * bump(u, y, .03, 1.6555, .02, .006) + .004 * bump(u, y, .044, 1.608, .014, .014) + .0062 * bump(x, y, 0, 1.5645, .019, .0045) + .0066 * bump(x, y, 0, 1.5545, .016, .005) - .003 * bump(x, y, 0, 1.5595, .022, .0018) - .003 * bump(x, y, 0, 1.546, .02, .004) + .0055 * bump(x, y, 0, 1.528, .02, .01) - .003 * bump(u, y, .045, 1.572, .014, .018); return [x, y, z]; }
const AZ = n => Array.from({ length: n }, (_, i) => { const t = i / n * 2 * PI; return t < PI ? t + .28 * sin(2 * t) : t; });   // closer together round the nose
const onHead = () => [HEAD, HEAD, 0], ringOf = (angles, f) => angles.map(f).reverse();
function head(F, near) {
  F.part = 0; const ys = near ? [1.511, 1.519, 1.53, 1.541, 1.549, 1.5545, 1.5595, 1.5645, 1.572, 1.58, 1.587, 1.594, 1.604, 1.617, 1.629, 1.638, 1.647, 1.656, 1.67, 1.69, 1.712, 1.733, 1.746, 1.7515] : [1.512, 1.545, 1.6, 1.65, 1.7, 1.738, 1.7515], A = near ? AZ(26) : AZ(8);
  F.skin(ys.map(y => ringOf(A, a => near ? face(skull(a, y)) : skull(a, y, y > 1.6 ? .012 : 0))), near ? SKIN : p => p[1] > 1.685 || p[2] < .02 && p[1] > 1.56 ? 11 : SKIN, onHead, { cap: 'a', shade: p => (.72 + .28 * ss(1.51, 1.56, p[1])) * (1 - .2 * bump(abs(p[0]), p[1], .031, 1.641, .013, .007)), fat: p => ss(1.63, 1.53, p[1]) * .22 });
  if (near) for (const m of [1, -1]) F.skin([[-.004, .3], [.004, 1], [.011, .85], [.012, .3]].map(([o, k]) => { const r = Array.from({ length: 8 }, (_, i) => { const a = i / 8 * 2 * PI; return [m * (.0725 + o), 1.622 + sin(a) * .029 * k + .002, -.004 + cos(a) * .0155 * k - sin(a) * .004]; }); return m > 0 ? r.reverse() : r; }), SKIN, onHead, { cap: 'b', shade: (p, j) => [.6, .95, .8, .6][j] });
}
/** hair as a shell over the skull. line(a) = height of the hairline, thick(a, t) = thickness, t 0 at the hairline, 1 at the crown */
function hair(F, part, line, thick, { slot = HAIR, n = 18, rows = 7, bone = onHead } = {}) { F.part = part; const A = AZ(n), R = []; for (let j = 0; j <= rows; j++) { const t = j / rows; R.push(ringOf(A, a => { const y0 = line(a), y = lerp(y0, 1.7512, 1 - (1 - t) ** 1.55); return skull(a, y, j ? thick(a, t) : .0005); })); } F.skin(R, slot, bone, { cap: 'b', shade: (p, j) => j ? .78 + .22 * ss(1.6, 1.72, p[1]) : .55 }); }
const fringe = (front, side, back) => a => { const s = sin(a), f = ss(.35, .8, s), b = ss(.1, .75, -s); return lerp(lerp(side, front, f), back, b); };
/** hair or cloth that falls from the head: rings of [y, half width, front z, back z, gap], top first, open at the front by `gap` radians each side of the nose */
function fall(F, part, rings, { slot = HAIR, n = 15, wave = 0, bone = p => [HEAD, CHEST, ss(1.55, 1.42, p[1]) * .85] } = {}) { F.part = part; const R = rings.map(([y, x, f, b, gap]) => Array.from({ length: n }, (_, i) => { const a = PI / 2 - gap - i / (n - 1) * (2 * PI - 2 * gap), c = cos(a), s = sin(a), w = 1 + wave * sin(a * 9 + y * 40); return [c * x * w, y, (s > 0 ? s * f : s * b) * w]; })).reverse();
  F.skin(R, slot, bone, { close: false, shade: p => .7 + .3 * ss(1.4, 1.65, p[1]) }); F.skin(flip(R.map(r => r.map(([x, y, z]) => [x * .93, y, z * .93]))), slot, bone, { close: false, shade: () => .35 }); }
const PARTS = { crop: 1, quiff: 2, part: 3, ring: 4, afro: 5, bob: 6, long: 7, wavy: 8, tail: 9, bun: 10, hijab: 11, turban: 12, beanie: 13, cap: 14, beard: 15, glasses: 16, pack: 17, tote: 18, phone: 19, carrier: 20, cup: 21, short: 22 };
function heads() {
  const F = new Flesh(), H = PARTS, ball = (part, x, y, z, r, n = 9) => { F.part = part; F.skin([-.98, -.8, -.4, 0, .4, .8, .98].map(t => { const q = sqrt(1 - t * t) * r; return oval(n, x, y + t * r, z, q, q, q); }), HAIR, onHead, { shade: p => .9 * (.75 + .25 * ss(y - r, y + r, p[1])) }); };
  const box = (part, slot, bone, x0, x1, y0, y1, z0, z1, k = .9, sh = 1) => { F.part = part; const r = (y, q) => oval(8, (x0 + x1) / 2, y, (z0 + z1) / 2, (x1 - x0) / 2 * q, (z1 - z0) / 2 * q, (z1 - z0) / 2 * q, 6, PI / 8), h = y1 - y0; F.skin([r(y0, k), r(y0 + h * .06, 1), r(y1 - h * .06, 1), r(y1, k)], slot, () => [bone, bone, 0], { cap: 'ab', shade: p => sh * (.8 + .2 * (p[1] - y0) / h) }); };
  head(F, true); const mens = [[0, 1.704], [.5, 1.706], [.85, 1.698], [1.05, 1.655], [1.22, 1.612], [1.42, 1.625], [1.6, 1.655], [1.85, 1.62], [2.2, 1.578], [2.6, 1.562], [3.2, 1.558]], round = a => { const f = abs(a - PI / 2); return f > PI ? 2 * PI - f : f; }, short = (up = 0) => a => curve(mens, round(a)) + up, trim = (a, t, low, high) => lerp(high, low, ss(.75, 1.15, round(a)) * (1 - ss(.4, .85, t))) * ss(0, .22, t) + .002;
  hair(F, H.crop, short(), (a, t) => trim(a, t, .004, .009), { n: 22 });
  hair(F, H.quiff, short(), (a, t) => trim(a, t, .005, .015) + .016 * ss(.12, .4, t) * ss(1.1, .3, round(a)) * ss(1, .6, t), { n: 22 });
  hair(F, H.part, short(-.002), (a, t) => trim(a, t, .009, .017) + .007 * ss(.2, .6, t) * ss(-.3, .7, cos(a + .4)), { n: 22 });
  hair(F, H.ring, fringe(1.75, 1.63, 1.56), (a, t) => (.003 + .009 * ss(0, .3, t)) * ss(.95, .4, t) * ss(.75, .2, sin(a)), { rows: 6 });
  hair(F, H.afro, fringe(1.69, 1.61, 1.565), (a, t) => .012 + .058 * ss(0, .5, t) * (1 - .12 * ss(.7, 1, t)) + .003 * sin(a * 13 + t * 21), { n: 20, rows: 8 });
  hair(F, H.short, short(-.004), (a, t) => trim(a, t, .008, .018) + .004 * sin(a * 7 + t * 9) * ss(.15, .5, t), { n: 22 });
  const capTop = p => hair(F, p, fringe(1.71, 1.655, 1.6), (a, t) => .004 + .014 * ss(0, .5, t) - .004 * exp(-(((a - PI / 2) / .12) ** 2))), low = { bone: p => [HEAD, CHEST, ss(1.6, 1.42, p[1])] };
  capTop(H.bob); fall(F, H.bob, [[1.715, .078, .07, .1, .75], [1.67, .089, .075, .112, .72], [1.62, .093, .072, .115, .75], [1.57, .092, .07, .108, .78], [1.53, .084, .066, .09, .8]]);
  capTop(H.long); fall(F, H.long, [[1.715, .078, .07, .1, .75], [1.66, .088, .074, .112, .74], [1.6, .092, .07, .114, .78], [1.54, .094, .068, .112, .82], [1.47, .1, .075, .118, .86], [1.4, .108, .09, .132, .9], [1.33, .1, .1, .138, .98], [1.27, .08, .09, .13, 1.1]], low);
  capTop(H.wavy); fall(F, H.wavy, [[1.715, .082, .072, .104, .75], [1.66, .098, .078, .12, .72], [1.6, .108, .078, .126, .74], [1.54, .114, .08, .13, .78], [1.48, .118, .086, .132, .82], [1.41, .116, .098, .138, .9], [1.35, .095, .1, .13, 1]], { wave: .045, n: 19, ...low });
  for (const p of [H.tail, H.bun]) hair(F, p, fringe(1.697, 1.635, 1.575), (a, t) => .004 + .008 * ss(0, .5, t)); ball(H.bun, 0, 1.735, -.085, .034);
  F.part = H.tail; F.skin([[1.41, .004, -.135], [1.45, .017, -.137], [1.52, .025, -.14], [1.6, .028, -.145], [1.67, .026, -.142], [1.705, .02, -.125], [1.71, .01, -.1]].map(([y, r, z]) => oval(8, 0, y, z, r, r * .8, r * .8)), HAIR, p => [HEAD, CHEST, ss(1.62, 1.42, p[1]) * .75]);
  // headscarf: close round the face, under the chin and loose over the chest and shoulders
  hair(F, H.hijab, fringe(1.705, 1.64, 1.6), (a, t) => .011 + .008 * ss(0, .5, t) + .002 * sin(a * 6 + t * 9), { slot: CLOTH, rows: 6, n: 20 });
  fall(F, H.hijab, [[1.72, .083, .083, .108, .6], [1.69, .09, .1, .118, .6], [1.65, .0925, .099, .122, .64], [1.6, .089, .094, .118, .64], [1.555, .08, .092, .108, .56], [1.525, .076, .096, .1, .28], [1.507, .08, .1, .098, -.05], [1.485, .098, .106, .108, -.05], [1.462, .132, .112, .124, -.05], [1.43, .176, .124, .138, -.05], [1.395, .206, .14, .15, -.05], [1.35, .214, .156, .156, -.05], [1.315, .206, .16, .154, -.05]], { slot: CLOTH, n: 23, wave: .02, bone: p => p[1] > 1.5 ? [HEAD, CHEST, ss(1.545, 1.5, p[1]) * .5] : [CHEST, HEAD, ss(1.44, 1.5, p[1]) * .5] });
  // turban: a full wrap, folds running up to a point over the brow
  hair(F, H.turban, a => fringe(1.678, 1.632, 1.598)(a) - .006 * cos(a) ** 2, (a, t) => { const f = abs(a - PI / 2); return .012 + .036 * ss(0, .28, t) + .012 * ss(.2, .6, t) * max(0, sin(a)) + .0045 * sin(t * 30 - f * 5) * ss(1, .7, t) - .012 * ss(.75, 1, t); }, { slot: CLOTH, n: 24, rows: 13 });
  hair(F, H.beanie, fringe(1.682, 1.632, 1.6), (a, t) => .013 + (t < .3 ? .007 : 0) + .016 * ss(.4, .9, t), { slot: CLOTH, rows: 9 });
  hair(F, H.cap, fringe(1.69, 1.672, 1.65), (a, t) => .013 + .012 * ss(0, .5, t), { slot: CLOTH }); hair(F, H.cap, fringe(1.71, 1.632, 1.57), (a, t) => .004 + .006 * ss(0, .3, t) * ss(.5, .2, t), { rows: 4 });
  { const V = dy => [[.078, 1.692], [.118, 1.69], [.158, 1.683], [.18, 1.676]].map(([z, y], j) => Array.from({ length: 9 }, (_, i) => { const u = i / 4 - 1; return [u * [.076, .078, .072, .05][j], y + dy - .014 * u * u, z - (j ? .066 : .045) * u * u]; })); F.skin(V(.004), CLOTH, onHead, { close: false }); F.skin(flip(V(0)), CLOTH, onHead, { close: false, shade: () => .4 }); }
  // full beard
  F.part = H.beard; { const A = Array.from({ length: 15 }, (_, i) => PI / 2 - 1.42 + i / 14 * 2.84); F.skin([[1.488, -.006], [1.495, .008], [1.515, .016], [1.54, .015], [1.565, .011], [1.585, .007], [1.605, .003], [1.625, .0005]].map(([y, o]) => ringOf(A, a => { const f = ss(.75, .25, abs(a - PI / 2)), h = y > 1.55 ? y - ss(1.55, 1.6, y) * f * (y - 1.55) : y, p = face(skull(a, max(h, 1.519), o)); return [p[0], h, p[2] - ss(1.52, 1.488, h) * .012]; })), HAIR, onHead, { close: false, shade: p => .7 + .3 * ss(1.49, 1.58, p[1]) }); }
  F.part = H.glasses; for (const m of [1, -1]) { const r = (k, z) => Array.from({ length: 12 }, (_, i) => { const a = i / 12 * 2 * PI, x = m * .031 + cos(a) * .0225 * k; return [x, 1.636 + sin(a) * .0165 * k, .1025 + z - abs(x) * .16]; }); F.skin([r(.86, 0), r(1, .0015), r(1.06, 0)], DARK, onHead); for (const e of [0, 1]) { const S = [[.052, 1.644, .093], [.0765, 1.64, 0]].map(([x, y, z]) => [[m * x, y - .003, z], [m * x, y + .003, z]]); F.skin(e ? S : flip(S), DARK, onHead, { close: false }); } }
  // things to carry
  box(H.pack, BAG, CHEST, -.135, .135, 1.02, 1.41, -.275, -.125, .8); box(H.pack, BAG, CHEST, -.105, .105, 1.04, 1.2, -.315, -.26, .8, .9);
  /** a strap: a flat band along points, seen from both sides */
  const strap = (part, pts, w, bone) => { F.part = part; const R = pts.map(([x, y, z]) => [[x - w, y, z], [x + w, y, z], [x + w, y + .004, z + .007], [x - w, y + .004, z + .007]]); F.skin(R, BAG, bone, { shade: () => .85 }); F.skin(flip(R), BAG, bone, { shade: () => .85 }); };
  for (const m of [1, -1]) strap(H.pack, [[.095, 1.42, -.125], [.105, 1.457, -.02], [.108, 1.41, .12], [.112, 1.3, .148], [.13, 1.16, .13], [.165, 1.08, .02], [.13, 1.06, -.13]].map(([x, y, z]) => [m * x, y, z]), .018, () => [CHEST, SPINE, .15]);
  box(H.tote, BAG, PELVIS, -.285, -.19, .72, 1.0, -.16, .14, .85); strap(H.tote, [[-.235, .99, .09], [-.215, 1.2, .085], [-.165, 1.42, .05], [-.15, 1.468, -.012], [-.165, 1.42, -.085], [-.215, 1.2, -.1], [-.235, .99, -.1]], .011, p => [PELVIS, CHEST, ss(1.0, 1.3, p[1])]);
  const hx = -J.sh[0]; box(H.phone, DARK, ARM[1] + 2, hx + .012, hx + .021, .7, .845, -.045, .028, .97); box(H.carrier, BAG, ARM[0] + 2, J.sh[0] - .05, J.sh[0] + .05, .36, .68, -.15, .14, .88); for (const z of [-.08, .08]) strap(H.carrier, [[J.sh[0], .68, z], [J.sh[0], .755, z * .3], [J.sh[0], .77, -z * .05]], .008, () => [ARM[0] + 2, ARM[0] + 2, 0]);
  F.part = H.cup; F.skin([[-.05, .03], [-.048, .034], [.045, .04], [.047, .043], [.06, .041], [.062, .02]].map(([y, r]) => oval(9, hx + .04, .77 + y, 0, r, r, r)), (p, j) => j > 2 ? DARK : INNER, () => [ARM[1] + 2, ARM[1] + 2, 0], { cap: 'ab' });
  // one shared heap of vertices, cut into groups so that a person only pays for the hair and bags in use
  const g = F.geometry(), s = g.attributes.aS.array, ix = g.index.array; return PILES.map(l => { const o = new THREE.InstancedBufferGeometry(), keep = []; for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); for (let i = 0; i < ix.length; i += 3) if (l.includes(s[ix[i] * 3 + 2])) keep.push(ix[i], ix[i + 1], ix[i + 2]); o.setIndex(keep); return o; });
}
const PILES = [[0, 15, 16], [1, 2, 3, 4, 22], [5, 6, 9, 10], [7, 8], [11, 12], [13, 14], [17, 18], [19, 20, 21]], PILE = []; PILES.forEach((l, i) => { if (i) for (const p of l) PILE[p] = i; });
/** the light figure in three shapes: trousers (part 1), knee-length (2), full-length (3); hands, feet and head (0) belong to all of them */
function farBody() {
  const F = new Flesh(); shoes(F, 6, 0); hands(F, 5); neck(F, 6, .5, 12); head(F, false); arms(F, 5, p => p[1] < 1.15 ? 13 : TOP, { ease: .012, end: .9, fem: .4 });
  for (const part of [1, 2, 3]) { F.part = part; top(F, 8, part === 2 ? p => p[1] < 1.02 ? 9 : TOP : TOP, { hem: [0, .86, .52, .08][part], ease: .016, fem: part === 1 ? .25 : .8, flare: [0, 0, .11, .1][part] }); if (part < 3) legs(F, 6, 10, { wide: .008, hem: .05, top: part === 1 ? .92 : .8 }); if (part === 1) seat(F, 8, BOTTOM, .3, .005); }
  return F.geometry();
}

// ---------------------------------------------------------------- poses
const mul = (a, b) => { const o = Array(9); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]; return o; }, app = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
const rx = d => { const c = cos(d * D), s = sin(d * D); return [1, 0, 0, 0, c, -s, 0, s, c]; }, ry = d => { const c = cos(d * D), s = sin(d * D); return [c, 0, s, 0, 1, 0, -s, 0, c]; }, rz = d => { const c = cos(d * D), s = sin(d * D); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = a => { const l = hypot(...a) || 1; return a.map(v => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], frame = (h, d) => { const k = cross(h, [-d[0], -d[1], -d[2]]); return [h[0], -d[0], k[0], h[1], -d[1], k[1], h[2], -d[2], k[2]]; };
/** two bones from root to target, bending towards pole; leg: the hinge points the other way than in an arm */
function reach(root, target, a, b, pole, leg) { const to = add(target, root, -1), d = clamp(hypot(...to), abs(a - b) + .02, (a + b) * .998), u = unit(to), p = unit(add(pole, u, -dot(pole, u))), k = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)), d1 = add(u.map(v => v * cos(k)), p, sin(k)), joint = add(root, d1, a), d2 = unit(add(add(root, u, d), joint, -1)), h = leg ? cross(p, u) : cross(u, p); return [frame(h, d1), joint, frame(h, d2), add(joint, d2, b)]; }

const STRIDE = 1.36, PACE = 1.35;                                         // metres for two steps, and the speed that goes with it
/** where a walking foot is, u = 0 at the moment the heel lands. On the ground it travels back exactly as fast as the body goes forward, so it stands still. */
function step(u, side, out) {
  const yaw = ry(side * out), at = (u, pitch) => { const flat = .315 - STRIDE * u, heel = u < .1, pz = heel ? -.06 : lerp(.11, .175, ss(.46, .62, u)), R = mul(yaw, rx(-pitch)), o = app(R, [0, -.077, pz]), p = app(yaw, [0, 0, pz]); return [side * .075 + p[0] - o[0], .003 - o[1], flat + p[2] - o[2]]; };
  if (u < .62) { const pitch = u < .1 ? 20 * (1 - ss(0, .1, u)) : -60 * ss(.36, .65, u) ** 1.1 * 1.05; return { a: at(u, pitch), pitch, yaw: side * out, toe: u < .36 ? pitch : lerp(0, pitch * .45, ss(.5, .62, u)) }; }
  const t = (u - .62) / .38, A = at(.6199, -60 * ss(.36, .65, .62) ** 1.1 * 1.05), B = at(0, 20), m = -STRIDE * .38, t2 = t * t, t3 = t2 * t, pitch = curve([[0, -60 * ss(.36, .65, .62) ** 1.1 * 1.05], [.22, -46], [.5, -10], [.8, 16], [1, 20]], t); return { a: [side * (.075 - .012 * sin(PI * t)), lerp(A[1], B[1], ss(0, .75, t)) + .045 * sin(PI * t) ** 1.5, (2 * t3 - 3 * t2 + 1) * A[2] + (t3 - 2 * t2 + t) * m + (3 * t2 - 2 * t3) * B[2] + (t3 - t2) * m], pitch, yaw: side * out, toe: max(pitch, lerp(-27, pitch, ss(0, .4, t))) };
}
const wave = (t, k, o = 0) => sin((t * k + o) * 2 * PI);
const hang = (sw = 4, ab = 7, el = 14, tw = 0) => ({ sw, ab, el, tw }), hold = (p, pole, tw = 0) => ({ p, pole, tw });
const PHONE = (t, y = 1.2, z = .27) => hold([-.07, y + .004 * wave(t, 3), z], [-.75, -.6, -.35], -75), POCKET = s => hold([s * .172, .95, .035], [s * .6, 0, -1], s * 10);
function walk({ list = 3.2, lean = 3, swing = 19, out = 6, arms = () => [], look = 0 }) {
  return t => { const c = cos(2 * PI * t), s = sin(2 * PI * t), feet = [step(t, 1, out), step((t + .5) % 1, -1, out)], a = arms(t), arm = i => { const f = i ? c : -c; return a[i] ?? hang(1 + swing * f, 4.2 - f, 11 + 15 * (.5 + .5 * f), i ? -12 : 12); };
    return { pel: [.016 * s, .958 - .018 * cos(4 * PI * (t - .05)), 0], pr: [-5.5 * c, list * s, 2], sp: [4 * c, -list * .7 * s, lean - 2], ch: [6 * c, -list * .3 * s, lean * .3], nk: [-3 * c, 0, 5], hd: [-2.5 * c, 0, look - lean - 3 + .8 * cos(4 * PI * t)], arms: [arm(0), arm(1)], feet }; };
}
/** standing with the weight on one leg (side 1 left, -1 right), breathing and shifting a little */
function stand({ side = 1, arms, look = 0, turn = 0, nod = 0, wide = .1, back = 0 }) {
  return t => { const b = wave(t, 3), w = wave(t, 1), k = side * (.85 + .15 * w); return { pel: [k * .034, .955 - .008 * abs(k) + .002 * b, -.012], pr: [turn * .3 + 2 * w, k * 4.2, 3], sp: [turn * .2, -k * 3.6, -2 - back], ch: [turn * .3 + 2 * wave(t, 1, .2), -k * 1.6, 1 + .7 * b - back * .5], nk: [turn * .4, 0, 7], hd: [turn + 7 * wave(t, 1, .4) + 4 * wave(t, 2, .1), 2 * wave(t, 1, .1), look - 5 + nod * wave(t, 4)], arms: arms(t),
    feet: [1, -1].map(s => { const free = s !== side; return { a: [s * (free ? wide + .045 : wide - .02), .08, free ? .075 : -.03], pitch: 0, yaw: s * (free ? 17 : 8), toe: 0, soft: free }; }) }; };
}
function sit({ arms, lean = 4, look = 0, nod = 0, cross = 0 }) {
  return t => { const b = wave(t, 3); return { pel: [0, .592, -.05], pr: [0, 0, -9], sp: [0, 1.2 * wave(t, 1), lean], ch: [2 * wave(t, 1, .3), 0, lean + .8 * b], nk: [0, 0, 8], hd: [9 * wave(t, 1) + 4 * wave(t, 2, .3), 0, look - lean + nod * wave(t, 4)], arms: arms(t), sit: true, feet: [1, -1].map(s => cross && s < 0 ? { a: [.03, .3, .47], pitch: -24, yaw: 12, toe: -24, pole: [.25, 1, .25] } : { a: [s * (cross ? .08 : .115), .08, cross ? .36 : s > 0 ? .37 : .43], pitch: 0, yaw: s * 9, toe: 0, pole: [s * .1, 1, .4] }) }; };
}
const lap = t => [hold([.1, .665, .27], [.6, -.1, -.8], 20), hold([-.1, .665, .27], [-.6, -.1, -.8], -20)], folded = t => [hold([-.085, 1.135 + .003 * wave(t, 3), .175], [1, -.5, .1], 60), hold([.1, 1.1 + .003 * wave(t, 3), .19], [-1, -.5, .1], -60)];
const CLIPS = { stroll: walk({}), sway: walk({ list: 5, lean: 1.5, swing: 17, out: 3 }), text: walk({ lean: 5, look: 16, arms: t => [, PHONE(t)] }), strap: walk({ list: 4, lean: 2, swing: 16, out: 4, arms: t => [, hold([-.125, 1.31, .15], [-.8, -1, -.1], -40)] }), pockets: walk({ lean: 5, arms: () => [POCKET(1), POCKET(-1)] }), carry: walk({ swing: 9, arms: t => [hang(2 + 5 * -cos(2 * PI * t), 9, 6), ] }),
  relax: stand({ arms: t => [hang(1, 4, 13, 12), hang(0, 3.5, 11, -12)] }), relaxR: stand({ side: -1, turn: 8, arms: t => [hold([.05, .95, .17], [.9, -.2, -.6], 40), hold([-.03, .93, .18], [-.9, -.2, -.6], -40)] }), talk: stand({ nod: 3, arms: t => [hang(3, 5, 20, 10), hold([-.2 - .05 * wave(t, 2), 1.13 + .06 * wave(t, 3, .1) + .03 * wave(t, 5), .3 + .03 * wave(t, 4)], [-.7, -.8, -.3], -50 + 25 * wave(t, 3))] }), listen: stand({ side: -1, back: 2, nod: 2, arms: folded }), check: stand({ look: 20, arms: t => [hang(1, 4, 13, 10), PHONE(t, 1.22, .25)] }), idle: stand({ side: -1, turn: -10, arms: () => [POCKET(1), POCKET(-1)] }),
  bench: sit({ arms: lap }), benchPhone: sit({ lean: 9, look: 20, arms: t => [hold([.09, .665, .25], [.6, -.1, -.8], 20), hold([-.05, .83, .27], [-.7, -.6, -.4], -75)] }), benchTalk: sit({ lean: 1, nod: 3, cross: 1, arms: t => [hold([.13, .68, .24], [.6, -.1, -.8], 20), hold([-.2, .9 + .05 * wave(t, 3), .3], [-.7, -.8, -.3], -40)] }) };
const CLIP = Object.fromEntries(Object.keys(CLIPS).map((k, i) => [k, i])), FRAMES = 64, WIDE = FRAMES + 1, TALL = Object.keys(CLIPS).length * BONES * 3;

function solve(P) {                                                       // a pose -> for each bone a turn and a shift
  const M = [], put = (b, R, at, rest) => { M[b] = [R, add(at, app(R, rest), -1)]; }, off = (a, b) => add(J[b], J[a], -1), E = ([y, z, x]) => mul(ry(y), mul(rz(z), rx(x)));
  const Rp = E(P.pr), p0 = [...P.pel]; const rig = () => [1, -1].map(s => add(p0, app(Rp, [s * J.hip[0], J.hip[1] - J.pelvis[1], 0])));
  if (!P.sit) for (let k = 0; k < 4; k++) { const H = rig(); for (const s of [0, 1]) { const f = P.feet[s], d = hypot(f.a[0] - H[s][0], f.a[2] - H[s][2]), most = .848 * (f.soft ? .985 : .997); const y = f.a[1] + sqrt(max(.01, most * most - d * d)); if (H[s][1] > y) p0[1] -= H[s][1] - y; } }   // sink until both legs reach the ground
  put(PELVIS, Rp, p0, J.pelvis); const sp = add(p0, app(Rp, off('pelvis', 'spine'))), Rs = mul(Rp, E(P.sp)); put(SPINE, Rs, sp, J.spine); const ch = add(sp, app(Rs, off('spine', 'chest'))), Rc = mul(Rs, E(P.ch)); put(CHEST, Rc, ch, J.chest); const nk = add(ch, app(Rc, off('chest', 'neck'))), Rn = mul(Rc, E(P.nk)); put(NECK, Rn, nk, J.neck); const hd = add(nk, app(Rn, off('neck', 'head'))), Rh = mul(Rn, E(P.hd)); put(HEAD, Rh, hd, J.head);
  for (const i of [0, 1]) { const s = i ? -1 : 1, m = v => [v[0] * s, v[1], v[2]], sh = add(ch, app(Rc, add(m(J.sh), J.chest, -1))), a = P.arms[i], A = ARM[i], L1 = J.sh[1] - J.el[1], L2 = J.el[1] - J.wr[1]; let U, el, Fm, wr;
    if (a.p) [U, el, Fm, wr] = reach(sh, add(a.p, [p0[0] - 0, P.sit ? 0 : p0[1] - .95, 0]), L1, L2, a.pole, false); else { U = mul(Rc, mul(rz(s * a.ab), rx(-a.sw))); el = add(sh, app(U, [0, -L1, 0])); Fm = mul(U, rx(-a.el)); wr = add(el, app(Fm, [0, -L2, 0])); }
    put(A, U, sh, m(J.sh)); put(A + 1, Fm, el, m(J.el)); put(A + 2, mul(Fm, mul(ry(a.tw), rx(a.p ? -8 : 3))), wr, m(J.wr));
    const f = P.feet[i], g = LEG[i], hip = rig()[i], [T, kn, S, an] = reach(hip, f.a, .43, .41, f.pole ?? app(ry(f.yaw * .7), [0, .15, 1]), true), Rf = mul(ry(f.yaw), rx(-f.pitch)), Rt = mul(ry(f.yaw), rx(-f.toe)); put(g, T, hip, m(J.hip)); put(g + 1, S, kn, m(J.knee)); put(g + 2, Rf, an, m(J.ankle)); put(g + 3, Rt, add(an, app(Rf, add(J.ball, J.ankle, -1))), m(J.ball));
    // a skirt follows both thighs; seated it lies flat on them and falls from the knees
    const dt = add(kn, hip, -1), da = add(an, hip, -1), ang = P.sit ? atan2(dt[2], -dt[1]) * .97 : lerp(atan2(dt[2], -dt[1]), atan2(da[2], -da[1]), .5) * .92, yw = ry(Math.asin(clamp(Rp[2], -1, 1)) / D), thin = P.sit ? [.94, 0, 0, 0, 1, 0, 0, 0, .56] : [1, 0, 0, 0, 1, 0, 0, 0, 1], Q = mul(yw, mul(rz(s * 2), rx(-ang / D))), kq = add(hip, app(Q, add(J.knee, J.hip, -1).map((v, k) => k ? v : 0))); put(SKIRT[i], mul(Q, thin), hip, m(J.hip)); put(HEM[i], P.sit ? mul(mul(yw, rx(-atan2(an[2] - kn[2], kn[1] - an[1]) / D * .9)), thin) : Q, P.sit ? kn : kq, m([J.hip[0], J.knee[1], 0])); }
  return M;
}
function poseSheet() {
  const d = new Uint16Array(WIDE * TALL * 4), half = THREE.DataUtils.toHalfFloat; Object.values(CLIPS).forEach((f, c) => { for (let k = 0; k <= FRAMES; k++) solve(f(k % FRAMES / FRAMES)).forEach(([R, t], b) => { for (let r = 0; r < 3; r++) { const o = (((c * BONES + b) * 3 + r) * WIDE + k) * 4; d[o] = half(R[r * 3]); d[o + 1] = half(R[r * 3 + 1]); d[o + 2] = half(R[r * 3 + 2]); d[o + 3] = half(t[r]); } }); });
  const t = new THREE.DataTexture(d, WIDE, TALL, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

// ---------------------------------------------------------------- shader. Row p of the `folk` picture holds everything about person p.
const COLS = 21, POSE = `attribute float aId; uniform highp sampler2D tFolk, tPose;
  vec4 folk(int k) { return texelFetch(tFolk, ivec2(k, int(aId + .5)), 0); }
  mat3x4 bone(float clip, float ph, float b) { float x = (fract(ph) * ${FRAMES}. + .5) / ${WIDE}., y = (clip * ${BONES}. + b) * 3. + .5; const float h = 1. / ${TALL}.; return mat3x4(textureLod(tPose, vec2(x, y * h), 0.), textureLod(tPose, vec2(x, (y + 1.) * h), 0.), textureLod(tPose, vec2(x, (y + 2.) * h), 0.)); }
`;
const VERT = POSE + `attribute vec4 aB; attribute vec3 aS; flat varying vec3 vCol, vInner, vHair; flat varying vec4 vK, vL; flat varying float vSlot; varying vec3 vR; varying float vShade, vFade; vec3 gP, gN;
  void body() { vec4 a = folk(0), b = folk(1), c = folk(2), d = folk(3), e = folk(4); float part = aS.z; bool on = part < .5;
    #ifdef HEADS
      on = on || part == d.x || part == d.w || part == e.x || part == 15. && d.y > .5 || part == 16. && d.z > .5;
    #endif
    #ifdef LIGHT
      on = on || part == e.y;
    #endif
    if (!on) { gP = vec3(0., -99., 0.); gN = vec3(0., 1., 0.); return; }
    mat3x4 m = bone(b.x, b.w, aB.x) * (1. - aB.z) + bone(b.x, b.w, aB.y) * aB.z; if (b.z > .001) m = m * (1. - b.z) + (bone(b.y, c.x, aB.x) * (1. - aB.z) + bone(b.y, c.x, aB.y) * aB.z) * b.z;
    vec3 p = position + normal * c.z * aS.y; 
    #ifdef HEADS
      if (part < .5 || part == 15.) p.x *= 1. - .07 * e.z * smoothstep(1.61, 1.54, p.y) + .05 * (fract(e.w * 7.7) - .5);
    #endif
    p = vec4(p, 1.) * m * c.y; vec3 n = normal * mat3(m[0].xyz, m[1].xyz, m[2].xyz); float s = sin(a.w), k = cos(a.w); gP = vec3(p.x * k + p.z * s, p.y, p.z * k - p.x * s) + a.xyz; gN = normalize(vec3(n.x * k + n.z * s, n.y, n.z * k - n.x * s));
    vSlot = aB.w; vCol = folk(6 + int(aB.w + .5)).rgb; vInner = folk(11).rgb; vHair = folk(10).rgb; vK = folk(5); vL = vec4(folk(20).xyz, e.w); vR = position; vShade = aS.x; vFade = c.w; }\n`;
const FRAG = `flat varying vec3 vCol, vInner, vHair; flat varying vec4 vK, vL; flat varying float vSlot; varying vec3 vR; varying float vShade, vFade; vec3 gFold; float gRough;
  vec3 h33(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
  vec3 n33(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h33(i), h33(i + vec3(1, 0, 0)), f.x), mix(h33(i + vec3(0, 1, 0)), h33(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h33(i + vec3(0, 0, 1)), h33(i + vec3(1, 0, 1)), f.x), mix(h33(i + vec3(0, 1, 1)), h33(i + vec3(1, 1, 1)), f.x), f.y), f.z) - .5; }
  float dab(vec2 p, vec2 c, vec2 r) { return smoothstep(1.25, .75, length((p - c) / r)); }
  float line(float d, float w) { float e = fwidth(d) + .0004; return (1. - smoothstep(w, w + e, abs(d))) * min(1., w * 2.5 / e); }\n`;
const PAINT = `
  if (vFade < .999 && fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))) >= vFade) discard;
  vec3 col = vCol; gFold = vec3(0.); gRough = .88; int slot = int(vSlot + .5), wear = int(vK.w + .5); float u = abs(vR.x), y = vR.y, z = vR.z, id = vL.w; bool fr = z > .02;
  #ifndef LIGHT
  vec3 q = n33(vR * vec3(17., 10., 17.) + id * 31.), q2 = n33(vR * vec3(43., 30., 43.) + id * 11.);
  if (slot == 0) { gRough = .62;
    #ifdef HEADS
      if (z > .03) { vec2 p = vec2(u, y); float tone = dot(col, vec3(.33));
        col *= mix(vec3(1.), vec3(1.07, .93, .9), dab(p, vec2(.043, 1.603), vec2(.022, .02)) * .8 + dab(p, vec2(0., 1.592), vec2(.013, .01)) * .6);
        col *= 1. - .22 * dab(p, vec2(.03, 1.641), vec2(.021, .013));
        float eye = dab(p, vec2(.031, 1.6365), vec2(.0125, .0052)); col = mix(col, vec3(.55, .52, .49), eye * .75); col = mix(col, mix(vec3(.02, .013, .01), vec3(.1, .13, .15), vL.z), dab(p, vec2(.0308, 1.637), vec2(.0052, .0056)) * eye); col *= 1. - .75 * dab(p, vec2(.0315, 1.6412 - (u - .031) * (u - .031) * 14.), vec2(.0145, .0017));
        col = mix(col, vHair * .8, .72 * dab(p, vec2(.0325, 1.6585 - (u - .03) * (u - .03) * 7.), vec2(.0185, .0036)) * (1. - .3 * vL.y));
        float lip = dab(p, vec2(0., 1.5598), vec2(.0235 - .3 * abs(y - 1.5598), .0098)); col = mix(col, col * vec3(.86, .6, .58), lip * (.55 + .4 * vL.y)); col *= 1. - .55 * dab(p, vec2(0., 1.5597), vec2(.0225, .0013)); col *= 1. - .6 * dab(p, vec2(.0072, 1.5815), vec2(.004, .0024));
        float jaw = smoothstep(1.592, 1.565, y + .25 * abs(u - .02)) + dab(p, vec2(0., 1.5735), vec2(.026, .005)); col = mix(col, vHair * .6 + col * .3, clamp(jaw, 0., 1.) * vK.x * (1. - lip)); }
      float scalp = smoothstep(1.695, 1.705, y - .06 * smoothstep(.03, -.06, z) * -1. + (z < .03 ? .06 : 0.)) * step(.02, y - 1.58); col = mix(col, vHair * .7 + col * .22, scalp * vL.x);
    #else
      if (y < .79) col *= 1. - .3 * line(fract((z + .012) / .0165 + .5) - .5, .07) * step(y, .775) * step(.7, y);
      if (wear == 6 && y < .3) gRough = .7;
    #endif
    gFold = q2 * .06;
  } else if (slot == 4) { gRough = .58; float a = atan(vR.x, z), st = n33(vec3(a * 34., y * 9., length(vR.xz) * 60.) + id * 9.).x; col *= .82 + st * .75; gFold = vec3(st * .5, q2.y * .3, st * .3); }
  else if (slot == 3) { gRough = .5; float sole = 1. - smoothstep(.017, .021, y); bool tr = wear == 0 || wear == 1 || wear == 3 || wear == 4; col = mix(col, tr ? mix(vec3(.55), vec3(.05), step(.65, id)) : vec3(.02), sole); if (tr) col = mix(col, vec3(.6), .55 * line(fract(z * 62.) - .5, .16) * step(u - .09, .012) * step(.078, u) * step(.035, z) * step(z, .095) * step(.04, y)); gFold = q2 * .2; }
  else if (slot == 6 || slot == 8) { gRough = slot == 8 ? .3 : .75; gFold = q2 * .25; }
  else { float k = slot == 2 ? smoothstep(.12, .0, abs(y - .49)) * .5 + smoothstep(.22, .04, y) * .8 : smoothstep(.11, 0., abs(y - 1.12)) * step(.13, u) * .7 + smoothstep(.2, 0., abs(y - 1.02)) * step(u, .16) * .4; gFold = q * (.2 + k * .62) + q2 * (.09 + k * .28); col *= 1. + q.x * .05 + q2.y * .05;
    if (slot == 2) { if (vK.z > 2.5) { col *= 1. + .5 * smoothstep(.05, .1, z) * smoothstep(.5, .68, y) * smoothstep(.9, .74, y) + .25 * smoothstep(.05, .09, z) * smoothstep(.1, 0., abs(y - .49)); col *= 1. - .35 * line(u - .168, .0015) - .25 * line(y - 1.018, .0012); } if (wear == 2) col *= 1. + .3 * line(u - .09, .002) * step(.03, z); if (z > .0) col *= 1. - .4 * line(u, .0016) * step(.86, y); }
    if (slot == 1) {
      if (vK.y > .001 && fr && y > .5) { float w = vK.y * (.4 + .6 * smoothstep(1.46, 1.2, y)) + q.x * .012; float e = w - u; if (e > 0. && u < .15) { col = vInner * (1. + q2.x * .2) * smoothstep(-.004, .02, e) * mix(.75, 1., smoothstep(0., .03, e)); } col *= 1. - .45 * line(e, .003); }
      else if ((wear == 1 || wear == 5) && fr) col *= 1. - .5 * line(vR.x, .0025);
      if (wear == 2 && fr) { float w = max(0., (y - 1.15) * .19); if (u < w) { col = vInner * (.9 + q2.x * .15); if (id > .45) { float t = .012 + .012 * smoothstep(1.42, 1.2, y); if (u < t) col = mix(vHair * .5, vCol * vec3(1.6, 1.1, 1.2), step(.72, id)); } } else { float lap = w + .035 * smoothstep(1.15, 1.24, y) * smoothstep(1.47, 1.36, y); col *= 1. - .5 * line(u - lap, .0018) - .5 * line(u - w, .002); if (y < 1.15) col *= 1. - .55 * line(vR.x - .012, .002); } col *= 1. - .7 * dab(vec2(vR.x, y), vec2(0., 1.125), vec2(.007)); col *= 1. - .35 * line(y - .98, .002) * step(.06, u) * step(u, .15); }
      if (wear == 3 && fr) { col *= 1. - .35 * line(y - 1.075, .002) * step(u, .09) - .35 * line(u - .09 - (1.075 - y) * .35, .002) * step(y, 1.075) * step(.93, y); vec2 s = vec2(u - .022, y); col = mix(col, vec3(.6), .8 * line(s.x, .003) * step(1.3, y) * step(y, 1.45)); }
      if (wear == 8 && fr) col *= 1. - .4 * line(vR.x, .002) * step(1.2, y);
      if (vK.z > .5 && vK.z < 1.5) col = mix(col, vInner, .8 * smoothstep(.45, .5, abs(fract(y * 21.) - .5) * 2. * .8)); else if (vK.z > 1.5 && vK.z < 2.5 && fr) { vec2 s = vec2(vR.x, y - 1.27); col = mix(col, vInner, .75 * step(abs(s.x), .075) * step(abs(s.y), .05) * step(.35, fract(s.x * 19. + floor(s.y * 34.) * .37))); }
      if (wear < 5 && wear != 2) col *= 1. - .22 * smoothstep(.028, .024, y - (wear == 3 ? .86 : wear == 1 ? .85 : .88)); }
    if (wear == 6 && id > .5 && slot != 7) { vec3 c = floor(vR * 26.), o = h33(c + 5.); float d = length(fract(vR * 26.) - .25 - o * .5); col = mix(col, vInner, .7 * smoothstep(.24, .16, d) * step(.35, o.x)); }
  }
  #else
    gRough = .85; if (slot == 1 && vK.y > .001 && fr && u < vK.y * .8 && y > .9) col = vInner; if (slot == 1 && wear == 2 && fr && u < max(0., (y - 1.15) * .19)) col = vInner;
  #endif
  diffuseColor.rgb = col * mix(.35, 1., vShade);`;

function cloth(W, u, defs, depth) {
  const m = depth ? new THREE.MeshDepthMaterial() : new THREE.MeshStandardMaterial({ roughness: .85 }); m.defines = { ...m.defines, ...defs }; const vert = s => { Object.assign(s.uniforms, u); s.vertexShader = VERT + s.vertexShader; };
  if (depth) m.onBeforeCompile = s => { vert(s); s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'body(); vec3 transformed = gP - gN * .012;'); };
  else m.onBeforeCompile = s => { vert(s); s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'body(); vec3 objectNormal = gN;').replace('#include <begin_vertex>', 'vec3 transformed = gP;').replace('#include <shadowmap_vertex>', `worldPosition.xyz += vec3(${W.sunDir.toArray().map(v => (v * .16).toFixed(4))});\n#include <shadowmap_vertex>`); s.fragmentShader = FRAG + s.fragmentShader.replace('#include <map_fragment>', PAINT).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;').replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(gFold, 0.)).xyz);').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= mix(.55, 1., vShade); reflectedLight.indirectSpecular *= .5 * vShade;\n#include <aomap_fragment>'); };
  const key = 'folk' + Object.keys(defs) + !!depth; m.customProgramCacheKey = () => key; return depth ? m : cityLight(m, W);
}

// ---------------------------------------------------------------- who is who. A person's row in the picture: 0 place, 1-2 poses, 3-4 parts worn, 5 clothes detail, 6-19 colours, 20 face
const pick = (r, l) => l[r() * l.length | 0], _c = new THREE.Color();
const SKINS = { w: [0xd2a890, 0xcb9f86, 0xc4957b, 0xbd8d72], s: [0xb58763, 0xa27350, 0x8d6142, 0x7a5236, 0xc0946f], b: [0x6e4a33, 0x583826, 0x47291b, 0x7f583e, 0x3a2217], m: [0xc39a78, 0xb48a66, 0x9a7050, 0xc8a27f] };
const HAIRC = { w: [0x3f2c1e, 0x2a1d15, 0x5c4029, 0x7d5c38, 0xa1834f, 0x74381f, 0x4b3524], s: [0x120e0c, 0x17110e, 0x1f1612], b: [0x0e0b0a, 0x14100e, 0x1d1411], m: [0x15100d, 0x1f1612, 0x33231a] }, GREY = [0x8b8782, 0xaeaaa3, 0x6e6a66];
const DENIM = [0x2b3a52, 0x34476a, 0x1f2838, 0x4f6684, 0x17191f, 0x6d829c, 0x23262d], CHINO = [0x8d7a5c, 0x3a3a3c, 0x2a2d38, 0x5d5746, 0x1c1c20, 0xa3947a], TEE = [0xd8d6d0, 0x1d1e22, 0x7a8691, 0x2d3d57, 0x8d3b36, 0x55684f, 0xb9b2a4, 0x3f5f78, 0xc9a24a, 0x5a4a66, 0xe2dfd8, 0x9a5b45], COAT = [0x23262e, 0x2f3a30, 0x5b4632, 0x1b1c20, 0x3d4a5e, 0x6e6a60, 0x7a2f2c, 0x8b7452, 0x44484c], SUIT = [0x23283a, 0x2b2c30, 0x3b4048, 0x1a1b20, 0x4a4b50], HOOD = [0x6f7378, 0x1e1f24, 0x2c3b52, 0x6d3338, 0x47553f, 0xa9a59b, 0x86705f, 0x3d5a63];
const FROCK = [0x3d5a6b, 0x8c3c44, 0x30323c, 0xb07a55, 0x5f7355, 0x9a8bab, 0xc7b89a, 0x2a4058], ROBE = [0x141418, 0x1b1d26, 0x3a3036, 0x26323a, 0x4d4038], KAMEEZ = [0xb7ab95, 0x7f8a8f, 0x4c5648, 0x8b7c6a, 0xd5d0c4, 0x3c4658], SCARF = [0x15151a, 0x6a5d6c, 0x9c8a7a, 0x44566a, 0xb7a79a, 0x5c3a42, 0x2f3b34, 0x8c8f96], WRAP = [0x24304e, 0x15161a, 0x7c2f34, 0xb4753a, 0x4d5b66, 0x3a2f52], BAGS = [0x1b1b1e, 0x4a3426, 0x7a5a3c, 0x2b3444, 0x6a6c6e, 0x33402f, 0x7b2d31];
const LOWER = { 0: 2, 1: 2, 2: 2, 3: 2, 4: 2, 5: 1, 6: 2, 7: 1, 8: 1 };
/** makes up a person; writes the parts of the row that never change and returns the rest */
function dress(D, o, r, want = {}) {
  const H = PARTS, put = (k, a, b, c, d) => { D[o + k * 4] = a; D[o + k * 4 + 1] = b; D[o + k * 4 + 2] = c; D[o + k * 4 + 3] = d; }, tint = (slot, hex, k = 1) => { _c.set(hex); if (slot && slot !== 4) { const m = (_c.r + _c.g + _c.b) / 3; _c.setRGB(lerp(m, _c.r, .8), lerp(m, _c.g, .8), lerp(m, _c.b, .8)); } put(6 + slot, _c.r * k, _c.g * k, _c.b * k, 1); };
  const fem = want.fem ?? r() < .5, q = r(), g = want.g ?? (q < .48 ? 'w' : q < .78 ? 's' : q < .92 ? 'b' : 'm'), old = want.old ?? r() < .15, skin = pick(r, SKINS[g]), h = old && r() < .8 ? pick(r, GREY) : pick(r, HAIRC[g]), jv = () => .82 + r() * .36;
  let hairs, scalp = 0, beard = 0, stub = 0, cover = null, cap = r(), wear, bag = 0, open = 0, pat = 0, inner = pick(r, TEE), top, low, shoe, light = 0;
  if (fem) { hairs = g === 's' && cap < .42 || g === 'b' && cap < .22 || g === 'm' && cap < .12 ? H.hijab : g === 'b' ? pick(r, [H.afro, H.bun, H.wavy, H.tail, H.long]) : old ? pick(r, [H.bob, H.short, H.bob]) : pick(r, [H.long, H.long, H.wavy, H.bob, H.tail, H.tail, H.bun]); }
  else { hairs = g === 's' && cap < .17 ? H.turban : cap > .93 ? H.cap : cap > .895 ? H.beanie : g === 'b' ? pick(r, [H.crop, 0, 0, H.crop, H.afro]) : old ? pick(r, [H.ring, H.part, H.short, 0]) : pick(r, [H.short, H.crop, H.part, H.quiff, H.short, H.crop, 0]);
    scalp = hairs === 0 ? (r() < .6 ? .55 : .12) : [H.crop, H.quiff, H.part, H.short].includes(hairs) ? .8 : 0; const b = r(); beard = hairs === H.turban ? +(b < .85) : +(b < (g === 's' ? .4 : g === 'b' ? .26 : .17)); stub = beard ? .8 : r() < .5 ? .12 + r() * .35 : .05; }
  if (hairs === H.hijab) cover = pick(r, SCARF); else if (hairs === H.turban) cover = pick(r, WRAP); else if (hairs === H.cap || hairs === H.beanie) cover = pick(r, [0x1c1d22, 0x2c3a52, 0x5a5c60, 0x6b2f2f, 0x4a4f3c]);
  q2: { const k = r(); if (want.wear !== undefined) { wear = want.wear; break q2; } if (hairs === H.hijab) wear = k < .4 ? 7 : k < .62 ? 5 : k < .85 ? 4 : 3; else if (fem) wear = k < .42 ? 4 : k < .56 ? 5 : k < .84 ? 6 : k < .95 ? 3 : 7; else wear = g === 's' && k < .1 ? 8 : k < .45 ? 0 : k < .64 ? 1 : k < .82 ? 2 : 3; }
  low = pick(r, r() < .68 ? DENIM : CHINO); const jean = DENIM.includes(low) && low !== 0x17191f ? 3 : 0; shoe = pick(r, [0xc9c7c2, 0x1b1b1e, 0x55585c, 0xb8b2a6, 0x2b3444, 0x232326]);
  if (wear === 0 || wear === 4) { top = pick(r, TEE); const p = r(); pat = p < .14 ? 1 : p < .34 && wear === 0 ? 2 : 0; inner = pat === 1 ? 0xd8d6d0 : pick(r, [0xd8d6d0, 0x1d1e22, 0xb09a5a]); if (inner === top) inner = 0x2d3d57; }
  if (wear === 1) { top = pick(r, COAT); open = r() < .6 ? .035 + r() * .045 : 0; } if (wear === 3) { top = pick(r, HOOD); open = 0; }
  if (wear === 2) { top = pick(r, SUIT); low = r() < .75 ? top : pick(r, CHINO); inner = pick(r, [0xd9dade, 0xb9c6d8, 0xd6d2cb, 0xd9dade]); shoe = pick(r, [0x17130f, 0x3d2517, 0x15151a]); }
  if (wear === 5) { top = pick(r, [...COAT, 0xa58a62, 0xa58a62, 0x8d9096]); open = r() < .5 ? .03 + r() * .05 : 0; low = pick(r, [0x17191f, 0x1f2838, 0x23262d]); shoe = pick(r, [0x17130f, 0x3d2517, 0x1b1b1e]); }
  if (wear === 6) { top = pick(r, r() < .5 ? FROCK : TEE); low = r() < .55 ? top : pick(r, FROCK); inner = 0xd8d2c4; shoe = pick(r, [0x1b1b1e, 0x7a5a3c, 0xc9c7c2]); } if (wear === 7) { top = hairs === H.hijab ? pick(r, ROBE) : pick(r, FROCK); low = top; inner = 0xc9bda8; shoe = 0x1b1b1e; } if (wear === 8) { top = pick(r, KAMEEZ); low = r() < .7 ? top : 0xd5d0c4; shoe = pick(r, [0x17130f, 0x3d2517]); }
  const b = r(); if (fem) bag = b < .34 ? H.tote : b < .48 ? H.pack : b < .6 ? H.carrier : 0; else bag = wear === 2 ? (b < .22 ? H.pack : 0) : b < .24 ? H.pack : b < .35 ? H.carrier : 0;
  const size = fem ? .905 + r() * .075 : .96 + r() * .085, b2 = r(), fat = (b2 < .5 ? b2 * .012 : (b2 - .5) * .075 + .006) * (old ? 1.2 : 1), kt = jv(), kl = jv();
  tint(0, skin); tint(1, top, kt); tint(2, low, kl); tint(3, shoe); tint(4, h); tint(5, inner); tint(6, bag === H.carrier ? pick(r, [0xc9c5ba, 0x9a7a54, 0x2c2d31, 0x7a8c96, 0xb7543f]) : pick(r, BAGS)); tint(7, cover ?? 0x222222); tint(8, 0x0b0b0d);
  tint(9, LOWER[wear] === 1 ? top : low, LOWER[wear] === 1 ? kt : kl); if (wear === 6) tint(10, skin); else tint(10, low, kl); tint(11, cover ?? (hairs || scalp > .3 ? h : skin)); tint(12, hairs === H.hijab ? cover : skin); if (wear === 0 || wear === 4 || wear === 6) tint(13, skin); else tint(13, top, kt);
  if (g === 'w' && r() < .45) light = .8; put(3, hairs, beard, +(r() < (old ? .5 : .16)), bag); put(4, 0, FAR(wear), +fem, r()); put(5, stub * (hairs === 0 || 1), open, pat || jean, wear); put(20, scalp, +fem, light, 0);
  return { fem, old, wear, bag, size, fat, hairs };
}

// ---------------------------------------------------------------- where people walk: footways cut into spots 2 m apart, each with its free width to the left and right
const BUSYWALK = { 'New Street': 1, 'Corporation Street': .85, 'Victoria Square': 1, 'High Street': .9, 'Stephenson Street': .75, 'Stephenson Place': .9, 'Chamberlain Square': .6, 'Paradise Street': .55, 'Centenary Square': .5, 'Union Street': .5, 'Cherry Street': .4, 'Bull Street': .55, 'Temple Row': .35, 'Colmore Row': .34, 'Temple Street': .35, 'Cannon Street': .3, 'Lower Temple Street': .4, 'Needless Alley': .15, "Bennett's Hill": .28, 'Waterloo Street': .22, 'Rotunda Square': .9, 'Martineau Way': .5, 'Broad Street': .45, 'Ethel Street': .22, 'Pinfold Street': .25, 'Edgbaston Street': .5, "St Martin's Lane": .5, 'Snow Hill Queensway': .22, 'Church Street': .16, 'Newhall Street': .16, 'Hill Street': .16, 'Dale End': .3, 'Old Square': .3 };
function footways(W, solids, tracks) {
  const { x0, z0 } = W.meta, { w, h, d } = W.mask, G = new Uint8Array(w * h);   // 0 not for walking, 1 tight, 2 clear, 3 on the tram track
  for (let i = 0; i < d.length; i++) G[i] = d[i] === 2 || d[i] === 4 ? 2 : 0;
  for (let j = 1; j < h - 1; j++) for (let i = 1, k = j * w + 1; i < w - 1; i++, k++) if (G[k] === 2 && !(G[k - 1] && G[k + 1] && G[k - w] && G[k + w])) G[k] = 1;
  const ring = (x, z, r, v) => { for (let j = floor((z - r - z0) * 2); j <= (z + r - z0) * 2; j++) for (let i = floor((x - r - x0) * 2); i <= (x + r - x0) * 2; i++) if (i > 0 && j > 0 && i < w && j < h) { const k = j * w + i; if (G[k] && G[k] !== v && hypot(x0 + (i + .5) / 2 - x, z0 + (j + .5) / 2 - z) < r && !(v === 1 && G[k] === 0) && !(v === 3 && G[k] === 1)) G[k] = v; } };
  for (const t of tracks) for (let i = 0; i < t.length; i += 2) ring(t[i], t[i + 1], 1.75, 3);
  for (const [x, z, r] of solids) { ring(x, z, r + .42, 1); ring(x, z, r + .05, 0); }
  const at = (x, z) => { const i = (x - x0) * 2 | 0, j = (z - z0) * 2 | 0; return i < 0 || j < 0 || i >= w || j >= h ? 0 : G[j * w + i]; };
  const line = (ax, az, bx, bz) => { const n = Math.ceil(hypot(bx - ax, bz - az) / .4); for (let k = 0; k <= n; k++) if (!at(ax + (bx - ax) * k / n, az + (bz - az) * k / n)) return false; return true; };
  // busy streets, painted into 8 m cells
  const C = 8, bw = Math.ceil(W.meta.w / C), busy = new Float32Array(bw * Math.ceil(W.meta.h / C)).fill(.07), cell = (x, z) => floor((z - z0) / C) * bw + floor((x - x0) / C), S = []; const paint = (x, z, v, R) => { for (let b = z - R; b <= z + R; b += C) for (let a = x - R; a <= x + R; a += C) { const k = cell(a, b); if (k >= 0 && k < busy.length) busy[k] = max(busy[k], v); } };
  for (const n in BUSYWALK) { for (const l of W.names.streets[n] ?? []) { const t = track(l, 0, 6); for (let i = 0; i < t.n; i++) paint(t.x[i], t.z[i], BUSYWALK[n], n.includes('Square') ? 20 : 11); } for (const p of W.names.places) if (p[0] === n) paint(p[1], p[2], BUSYWALK[n], 18); }
  const taken = new Set(), ends = [];
  const chain = (t, span) => { let last = null, n = 0; const stop = () => { if (last) { last.end = true; if (n < 4) for (let k = 0; k < n; k++) S.pop(); else ends.push(S[S.length - n], last); } last = null; n = 0; };
    for (let i = 0; i < t.n; i++) { const a = max(i - 1, 0), b = min(i + 1, t.n - 1), dx = t.x[b] - t.x[a], dz = t.z[b] - t.z[a], l = hypot(dx, dz) || 1, nx = dz / l, nz = -dx / l, r = span(t.x[i], t.z[i], nx, nz); if (!r || last && (r[0] > last.hi - .5 || r[1] < last.lo + .5)) stop(); if (!r) continue;
      const s = { id: S.length, x: t.x[i], z: t.z[i], nx, nz, lo: r[0], hi: r[1], prev: last, next: null, end: !last, side: null, w: 0 }; if (last) last.next = s; S.push(s); last = s; n++; } stop(); };
  const grow = (x, z, nx, nz, from, dir, far) => { let o = from; while (abs(o + dir * .5 - from) <= far && at(x + nx * (o + dir * .5), z + nz * (o + dir * .5)) === 2) o += dir * .5; return o; };
  for (const p of W.things.ways) chain(track(p, 2, 2), (x, z, nx, nz) => { let c = null; for (const o of [0, .5, -.5, 1, -1, 1.5, -1.5, 2, -2, 2.5, -2.5, 3, -3, 3.5, -3.5]) if (at(x + nx * o, z + nz * o) === 2) { c = o; break; } if (c === null) return null; const r = [grow(x, z, nx, nz, c, -1, 7), grow(x, z, nx, nz, c, 1, 7)]; return r[1] - r[0] < .6 ? null : r; });
  for (const s of S) for (let o = s.lo; o <= s.hi; o += 1.5) taken.add(floor((s.x + s.nx * o) / 3) * 4096 + floor((s.z + s.nz * o) / 3));
  for (const n in W.names.streets) if (!/Tunnel|Flyover/.test(n)) for (const l of W.names.streets[n]) { const t = track(l, 2, 2); if (t.len > 14) for (const side of [1, -1]) chain(t, (x, z, nx, nz) => { let c = null; for (let o = .5; o < 15; o += .5) { const k = o * side, g = at(x + nx * k, z + nz * k); if (g === 2 && at(x + nx * (k + side * .5), z + nz * (k + side * .5))) { c = k; break; } if (!W.surface(x + nx * k, z + nz * k)) return null; } if (c === null || taken.has(floor((x + nx * c) / 3) * 4096 + floor((z + nz * c) / 3))) return null; const e = grow(x, z, nx, nz, c, side, 4.5); return abs(e - c) < .6 ? null : [min(c, e), max(c, e)]; }); }
  // ways on from each end, and side turnings along the way
  const mid = s => [s.x + s.nx * (s.lo + s.hi) / 2, s.z + s.nz * (s.lo + s.hi) / 2], B = new Map(), key = (x, z) => floor(x / 16) * 4096 + floor(z / 16); for (const s of S) { s.id = s.id; [s.mx, s.mz] = mid(s); const k = key(s.mx, s.mz); if (!B.has(k)) B.set(k, []); B.get(k).push(s); s.busy = busy[cell(s.mx, s.mz)] ?? .07; s.w = s.busy * min(1.3, .45 + (s.hi - s.lo) * .14); }
  for (const e of ends) { let best = null, bd = 20; const back = new Set(); for (let q = e, k = 0; q && k < 14; k++, q = e.prev ? q.prev : q.next) back.add(q); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const s of B.get(key(e.mx + a * 16, e.mz + b * 16)) ?? []) { if (back.has(s)) continue; const d = hypot(s.mx - e.mx, s.mz - e.mz); if (d < bd && line(e.mx, e.mz, s.mx, s.mz)) { bd = d; best = s; } } if (best) { e.on = best; best.side ??= e; } }
  return { G, at, line, S, busyAt: (x, z) => busy[cell(x, z)] ?? .07 };
}

// ---------------------------------------------------------------- the crowd
const WALK = 0, STAND = 1, SIT = 2, FARAWAY = 36;
// A few centimetres of soft occlusion under each shoe, even when the sun is
// behind a building. Both soles use the exact joint transforms of the walk cycle.
function shoeShadows(group, uniforms, capacity) {
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex([0, 2, 1, 0, 3, 2, 4, 6, 5, 4, 7, 6]);
  g.setAttribute('position', new THREE.Float32BufferAttribute([1, -1].flatMap(side =>
    [-1, -1, side, 1, -1, side, 1, 1, side, -1, 1, side]), 3));
  const ids = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1);
  const plane = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
  g.setAttribute('aId', ids);
  g.setAttribute('aPlane', plane);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms,
    vertexShader: POSE + `
      attribute vec3 aPlane;
      varying vec2 vOffset;
      varying float vContact;
      void main() {
        vec4 a = folk(0), b = folk(1), c = folk(2);
        float foot = position.z > 0. ? ${LEG[0] + 2}. : ${LEG[1] + 2}.;
        mat3x4 pose = bone(b.x, b.w, foot) * (1. - b.z) + bone(b.y, c.x, foot) * b.z;
        vec3 sole = vec4(position.z * .09, .003, .052, 1.) * pose;
        float lift = smoothstep(.008, .17, sole.y);
        vec2 offset = position.xy * vec2(.25, .36) * (1. + lift * .6);
        float s = sin(a.w), k = cos(a.w);
        vec2 d = mat2(k, -s, s, k) * (sole.xz + offset) * c.y;
        vec3 p = vec3(a.x + d.x, aPlane.x + dot(d, aPlane.yz) + .009, a.z + d.y);
        vOffset = position.xy;
        vContact = c.w * (1. - .88 * lift) * (1. - smoothstep(23., 39., distance(p, cameraPosition)));
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `
      varying vec2 vOffset;
      varying float vContact;
      void main() {
        float r = dot(vOffset, vOffset);
        gl_FragColor = vec4(0., 0., 0., vContact * (.32 * exp(-10. * r) + .24 * exp(-4. * r)));
      }`
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.name = 'sole shadows';
  group.add(mesh);
  return { g, ids, plane };
}

export async function create(ctx) {
  const { W, phone } = ctx, r = rng(4711), N = phone ? 52 : 132, near = phone ? 22 : FARAWAY, group = new THREE.Group(), look = sight(W), traffic = ctx.mods.traffic; group.name = 'people';
  const data = new Float32Array(COLS * N * 4), folk = new THREE.DataTexture(data, COLS, N, THREE.RGBAFormat, THREE.FloatType); folk.needsUpdate = true; const pose = poseSheet(), U = { tFolk: { value: folk }, tPose: { value: pose } };
  const kinds = [...OUTFITS.map(f => { const F = new Flesh(); f(F); return [F.geometry(), {}]; }), ...heads().map(g => [g, { HEADS: '' }]), [farBody(), { LIGHT: '' }]], mats = [{}, { HEADS: '' }, { LIGHT: '' }].map(d => [cloth(W, U, d), cloth(W, U, d, true)]);
  const sets = kinds.map(([g, d], i) => { const m = mats['HEADS' in d ? 1 : 'LIGHT' in d ? 2 : 0], ids = new THREE.InstancedBufferAttribute(new Float32Array(N), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aId', ids); g.instanceCount = 0; const o = new THREE.Mesh(g, m[0]); o.customDepthMaterial = m[1]; o.frustumCulled = false; o.receiveShadow = true; o.castShadow = ![1, 5, 7].includes(i - OUTFITS.length); o.name = 'people' + i; group.add(o); return { o, g, ids, n: 0 }; }), HEADSET = OUTFITS.length, LIGHTSET = HEADSET + PILES.length;

  const things = W.things.points, solids = []; const street = ctx.mods.street; if (street?.solid) for (const o of street.solid) solids.push([o.x, o.z, o.r]); else { for (const [x, z] of things.bollard) solids.push([x, z, .1]); for (const [x, z] of things.lamp) solids.push([x, z, .12]); for (const [x, z] of things.bin) solids.push([x, z, .3]); for (const [x, z, t] of things.bench) for (const u of [-.6, 0, .6]) solids.push([x + cos(t) * u, z - sin(t) * u, .3]); }
  for (const [x, z] of things.trees) solids.push([x, z, .25]); for (const [x, z] of things.statue) solids.push([x, z, .8]);
  const { at, line, S, busyAt } = footways(W, solids, W.tram.runs), T = { x: 0, z: 0 };

  // people who belong to a place: benches, stops and spots to stand and talk
  const posts = [];                                                       // {x, z, list: [[x, z, heading, kind]]}
  for (const [x, z, t] of things.bench) { const b = busyAt(x, z), q = r(); if (q > .25 + b * .6) continue; const c = cos(t), s = sin(t), n = r() < .4 ? 2 : 1, u0 = n > 1 ? .4 : (r() - .5) * .9, l = []; for (let k = 0; k < n; k++) { const u = k ? -u0 : u0, v = -.03; l.push([x + c * u + s * v, z - s * u + c * v, t + (n > 1 ? (k ? 1 : -1) * .12 : 0), SIT]); } posts.push({ x, z, list: l, w: 1 }); }
  const waiting = (x, z, t, n) => { const l = [], c = cos(t), s = sin(t); for (let k = 0; k < 14 && l.length < n; k++) { const u = (r() - .5) * 7, v = (r() - .5) * 1.4 + .1, a = x + c * u + s * v, b = z - s * u + c * v; if (at(a, b) === 2 && l.every(p => hypot(p[0] - a, p[1] - b) > .75)) l.push([a, b, t + (r() - .5) * 1.2, STAND]); } if (l.length) posts.push({ x, z, list: l, w: 1 }); };
  for (const [x, z, t] of things.stop) waiting(x, z, t, 1 + (r() * 3.6 | 0));
  for (const e of traffic?.routes ?? []) for (const s0 of e.stops ?? []) for (const k of [-9, 0, 9]) { const i = clamp((s0 - 16 + k) / e.d | 0, 1, e.n - 2), dx = e.x[i + 1] - e.x[i - 1], dz = e.z[i + 1] - e.z[i - 1], l = hypot(dx, dz), nx = dz / l, nz = -dx / l; for (const side of [1, -1]) if (at(e.x[i] + nx * 3.2 * side, e.z[i] + nz * 3.2 * side) === 2) { waiting(e.x[i] + nx * 3.4 * side, e.z[i] + nz * 3.4 * side, atan2(-nx * side, -nz * side), 2 + (r() * 2 | 0)); break; } }
  const chat = (x, z, n) => { const l = [], a0 = r() * 7, R = n > 2 ? .62 : .5; for (let k = 0; k < n; k++) { const a = a0 + k / n * 2 * PI + (r() - .5) * .3, px = x + sin(a) * R, pz = z + cos(a) * R; if (at(px, pz) !== 2) return; l.push([px, pz, a + PI + (r() - .5) * .5, STAND]); } posts.push({ x, z, list: l, w: 1, chat: true }); };
  for (const s of S) { if (s.hi - s.lo < 3.2 || r() > s.busy * .085 + .006) continue; const o = r() < .5 ? s.lo + .9 + r() * .8 : s.hi - .9 - r() * .8; const n = r() < .3 ? 1 : r() < .65 ? 2 : 3; if (n > 1) chat(s.x + s.nx * o, s.z + s.nz * o, n); else if (at(s.x + s.nx * o, s.z + s.nz * o) === 2) posts.push({ x: s.x, z: s.z, list: [[s.x + s.nx * o, s.z + s.nz * o, r() * 7, STAND]], w: 1 }); }

  const crowd = Array.from({ length: N }, (_, i) => ({ i, on: false, x: 0, y: 0, z: 0, h: 0, v: 0, want: 1.3, kind: WALK, spot: null, dir: 1, f: .5, mate: null, post: null, hx: 0, hz: 0, hh: 0, walk: 0, a: 0, b: 0, k: 1, pa: r(), pb: r(), tb: 8 + r() * 4, fade: 1, w: 0, wait: 0, side: r() < .5 ? 1 : -1, next: 0, look: null, d: 0, far: false, step: r(), bend: 0, gone: 0 }));
  /** clothes for slot i, and the ways of moving that go with them */
  function make(p, want) { const L = p.look = dress(data, p.i * COLS * 4, r, want), H = PARTS, q = r(); p.walk = L.bag === H.tote ? (r() < .7 ? CLIP.strap : CLIP.sway) : L.bag === H.carrier ? CLIP.carry : q < .13 ? CLIP.text : L.bag === H.pack && q < .4 ? CLIP.strap : !L.fem && q > .84 ? CLIP.pockets : L.fem && q < .75 ? CLIP.sway : CLIP.stroll; if (L.bag === H.tote && p.walk === CLIP.sway) data[p.i * COLS * 4 + 15] = 0; p.want = (L.old ? 1.02 : 1.24) + r() * .28; p.pa = r(); p.pb = r(); p.tb = 8 + r() * 4; p.cup = r() < .2; }
  const stance = p => { const L = p.look, H = PARTS; return p.kind === SIT ? pick(r, [CLIP.bench, CLIP.benchPhone, CLIP.benchPhone, CLIP.benchTalk]) : p.post?.chat ? pick(r, L.bag === H.carrier ? [CLIP.relax, CLIP.talk] : [CLIP.talk, CLIP.listen, CLIP.idle, CLIP.relaxR, CLIP.talk, CLIP.relax]) : L.bag === H.carrier ? pick(r, [CLIP.relax, CLIP.check]) : pick(r, [CLIP.check, CLIP.check, CLIP.relax, CLIP.relaxR, CLIP.idle, CLIP.listen]); };
  function change(p, c) { p.a = p.b; const t = p.pa; p.pa = p.pb; p.pb = t; p.b = c; p.k = 0; }

  // the spots round the player, renewed as the player moves on
  let here = [], sum = 0, spots = [], target = 0; const mid = new THREE.Vector3(1e9, 0, 0), REACH = phone ? 75 : 112;
  function survey() { mid.copy(ctx.player.pos); here = []; sum = 0; for (const s of S) { const d = hypot(s.mx - mid.x, s.mz - mid.z); if (d < REACH) { sum += s.w * (1.15 - .75 * d / REACH); here.push(s, sum); } } spots = posts.filter(p => (p.d = hypot(p.x - mid.x, p.z - mid.z)) < REACH).sort((a, b) => a.d - b.d); target = min(N, round(sum * (phone ? .34 : .62) + 6)); }
  const round = Math.round, draw = () => { const v = r() * sum; let a = 0, b = here.length / 2 - 1; while (a < b) { const m = a + b >> 1; here[m * 2 + 1] < v ? a = m + 1 : b = m; } return here[a * 2]; };
  const crowded = (x, z, me) => { for (const o of crowd) if (o.on && o !== me && abs(o.x - x) < .7 && abs(o.z - z) < .7) return true; return false; }, hidden = (x, z) => !look.seen(x, z, 1.7, 14);
  const free = () => crowd.find(p => !p.on);
  function put(p, x, z, h, first) { p.on = true; p.x = p.hx = x; p.z = p.hz = z; p.h = p.hh = h; p.y = W.y(x, z); p.v = 0; p.bend = 0; p.wait = 0; p.gone = 0; p.mate = null; p.fade = first ? 1 : 0; p.w = 0; p.k = 1; p.next = 6 + r() * 14; }
  function settle(post, first) { for (const q of post.list) if (crowded(q[0], q[1])) return false; let last = null; for (const q of post.list) { const p = free(); if (!p) return true; p.kind = q[3]; p.post = post; make(p, last && r() < .3 ? { old: last.look.old } : {}); put(p, q[0], q[1], q[2], first); if (p.kind === SIT) data[p.i * COLS * 4 + 15] = 0; p.a = p.b = stance(p); if (post.chat && last && last.b === p.b) p.a = p.b = CLIP.idle; post.busy = true; last = p; } return true; }
  function stroll(first) {
    const s = draw(); if (!s) return; const f = r(), x = s.x + s.nx * lerp(s.lo, s.hi, f), z = s.z + s.nz * lerp(s.lo, s.hi, f); if (at(x, z) !== 2 || crowded(x, z) || hypot(x - ctx.player.pos.x, z - ctx.player.pos.z) < 4) return; const far = hypot(x - look.eye.x, z - look.eye.z) > 68; if (!first && !far && !hidden(x, z)) return;
    const p = free(); if (!p) return; const dir = r() < .5 ? 1 : -1, h = atan2(-s.nz * dir, s.nx * dir); p.kind = WALK; p.post = null; make(p); put(p, x, z, h, first || !far); p.spot = s; p.dir = dir; p.f = f; p.v = p.want; p.w = 1; p.a = p.walk; p.b = pick(r, [CLIP.relax, CLIP.check, CLIP.idle]); if (p.look.bag === PARTS.carrier) p.b = CLIP.relax;
    if (r() < .32) { const q = free(), side = r() < .5 ? .66 : -.66, a = x + cos(h) * side, b = z - sin(h) * side; if (q && at(a, b) && !crowded(a, b, p)) { q.kind = WALK; q.post = null; make(q); put(q, a, b, h, first || !far); q.spot = s; q.dir = dir; q.f = f; q.v = p.want = q.want = min(p.want, q.want); q.w = 1; q.mate = p; q.side = sign(side); q.a = q.walk; q.b = CLIP.relax; } }
  }
  const drop = p => { p.on = false; if (p.post) p.post.busy = false; p.post = p.mate = null; for (const q of crowd) if (q.mate === p) q.mate = null; };

  // ---- steering
  const TURNS = [0, .3, -.3, .62, -.62, 1, -1, 1.5, -1.5, 2.2, -2.2, PI], rail = traffic?.tramNear, P = { x: 0, z: 0, fx: 0, fz: -1, v: 0, bell: -99 };
  const clearWay = (p, a, inn) => { const s = sin(a), c = cos(a); let g = 0; for (const l of [.45, .9, 1.5]) { const k = at(p.x + s * l, p.z + c * l); if (!k || k === 3 && !inn) return l > 1 ? 5 : 99; if (k === 1) g += .35; } return g; };
  function goal(p) {                                                      // where to next, along the footway
    let s = p.spot; for (let n = 0; n < 6; n++) { const f = p.f, tx = s.x + s.nx * lerp(s.lo + .2, s.hi - .2, f), tz = s.z + s.nz * lerp(s.lo + .2, s.hi - .2, f); T.x = tx; T.z = tz; if (hypot(tx - p.x, tz - p.z) > 2.6 && ((tx - p.x) * p.gx + (tz - p.z) * p.gz > 0 || n > 4)) break;
      let q = p.dir > 0 ? s.next : s.prev; if (s.side && s.side !== p.from && r() < .3 && !p.mate) { q = s.side; p.dir = q.prev ? -1 : 1; p.from = s; } else if (!q) { if (s.on) { const e = s; q = s.on; const ax = q.nz * -1, az = q.nx, c = -(ax * (q.x - e.x) + az * (q.z - e.z)); p.dir = q.next && q.prev ? (r() < .5 ? 1 : -1) : q.next ? 1 : -1; p.from = e; void c; } else { p.dir *= -1; if (!p.mate) { p.wait = 3 + r() * 6; if (r() < .6 && p.look.bag !== PARTS.carrier) p.b = CLIP.check; } break; } } p.spot = s = q; }
  }
  function drive(p, dt, now) {
    let dx = 0, dz = 0, want = 0, face = null, push = false; const seat = p.kind === SIT;
    if (seat) return; p.gx ??= sin(p.h); p.gz ??= cos(p.h);
    if (p.kind === WALK) {
      if (p.mate) { const m = p.mate, c = cos(m.h) * .66 * p.side, s = -sin(m.h) * .66 * p.side; T.x = m.x + c + sin(m.h) * .9; T.z = m.z + s + cos(m.h) * .9; const lead = (m.x + c - p.x) * sin(m.h) + (m.z + s - p.z) * cos(m.h); want = clamp(m.v + lead * .9, 0, m.want * 1.35); if (m.v < .1 && abs(lead) < .4) want = 0; } else { goal(p); want = p.want; }
      dx = T.x - p.x; dz = T.z - p.z; const l = hypot(dx, dz) || 1; dx /= l; dz /= l; p.gx = dx; p.gz = dz; if (p.wait > 0) { p.wait -= dt; want = 0; }
    } else { dx = p.hx - p.x; dz = p.hz - p.z; const l = hypot(dx, dz); if (l > .12 || p.v > .1 && l > .05) { dx /= l; dz /= l; want = min(.9, l * 1.4 + .15); } else { dx = dz = 0; face = p.hh; } }
    // other people: go round them, on the side where there is more room
    let ox = 0, oz = 0, slow = 1; for (let k = 0; k < crowd.length; k++) { const o = crowd[k]; if (o === p || !o.on) continue; const ex = o.x - p.x, ez = o.z - p.z; if (abs(ex) > 2.6 || abs(ez) > 2.6) continue; const d = hypot(ex, ez) || .01; if (o === p.mate || o.mate === p) { if (d < .5) { ox -= ex / d * .8; oz -= ez / d * .8; } continue; } if (d < .55) { ox -= ex / d * 1.6 * (1 - d / .55 + .3); oz -= ez / d * 1.6 * (1 - d / .55 + .3); } if (want > 0 && d < 2.6) { const ahead = ex * dx + ez * dz, lat = ex * dz - ez * dx; if (ahead > 0 && abs(lat) < .8) { const same = sin(o.h) * dx + cos(o.h) * dz > .5 && o.v > .3, s = abs(lat) < .06 ? p.side : -sign(lat), k = (1 - d / 2.6) * (1 - abs(lat) / .8) * 1.5; ox += dz * s * k; oz -= dx * s * k; if (same && d < 1.3) slow = min(slow, clamp(o.v / p.want, .3, 1)); } } }
    // the rider
    const ex = p.x - P.x, ez = p.z - P.z, ahead = ex * P.fx + ez * P.fz, lat = ex * P.fz - ez * P.fx, d = hypot(ex, ez), rang = now - P.bell < 3, len = rang ? 12 : 1.6 + P.v * 1.5, wide = rang ? 1.7 : 1.15;
    if (d < 13 && ahead > -1.2 && ahead < len && abs(lat) < wide) { const s = abs(lat) < .05 ? p.side : sign(lat), k = 2.4 * (1 - abs(lat) / wide * .5) * (rang ? 1.4 : 1); ox += P.fz * s * k; oz -= P.fx * s * k; want = max(want, rang ? 1.7 : 1.1); p.bend = 1.2; push = true; }
    else if (d < 1.35) { ox += ex / (d || 1) * 1.6; oz += ez / (d || 1) * 1.6; want = max(want, .8); push = true; } else if (p.bend > 0) { p.bend -= dt; if (rang && p.kind === STAND) { want = 0; face = atan2(-ex, -ez); } }
    // the tram track: wait for a tram, never linger
    const now3 = at(p.x, p.z) === 3; let hold = false; if (now3) { want = max(want, 1.35); } else if (rail && want > 0 && p.next2 !== 0) { const a = at(p.x + dx * 1.3, p.z + dz * 1.3) === 3 || at(p.x + dx * .7, p.z + dz * .7) === 3; if (a && (rail(p.x + dx * 1.6, p.z + dz * 1.6, 7) || rail(p.x + dx * 4, p.z + dz * 4, 7))) { hold = true; want = 0; face = atan2(dx, dz); } }
    dx += ox; dz += oz; const m = hypot(dx, dz);
    if (m > .05 && want > 0) { const a0 = atan2(dx, dz); let best = 1e9, a = a0; for (const t of TURNS) { let c = clearWay(p, a0 + t, true) + abs(t) * .55; const e = a0 + t - p.h, tw = abs(atan2(sin(e), cos(e))); c += tw * .12; if (c < best) { best = c; a = a0 + t; } if (c < .2) break; } face = a; if (best > 4) want *= .45; if (best > 90) want = 0; }
    want *= slow; if (face !== null) { let e = atan2(sin(face - p.h), cos(face - p.h)); const rate = (push ? 5.5 : p.v > .3 ? 2.8 : 2.2) * dt; p.h += clamp(e * min(1, dt * 7), -rate, rate); e = abs(e); if (want > 0 && e > .9) want *= max(.15, 1 - (e - .9)); }
    p.v += clamp(want - p.v, -3.2 * dt, (push ? 4 : 1.8) * dt); if (p.v < .02 && want === 0) p.v = 0;
    const move = (ax, az) => { const g = at(p.x + ax, p.z + az), here = at(p.x, p.z); if (g || !here && W.surface(p.x + ax, p.z + az) > 1) { p.x += ax; p.z += az; return true; } return false; };
    let vx = sin(p.h) * p.v * dt, vz = cos(p.h) * p.v * dt; if (p.v > 0 && !move(vx, vz) && !move(vx, 0) && !move(0, vz)) p.v *= .5;
    // bodies are solid
    for (let k = p.i + 1; k < crowd.length; k++) { const o = crowd[k]; if (!o.on) continue; const ex = o.x - p.x, ez = o.z - p.z; if (abs(ex) > .46 || abs(ez) > .46) continue; const d = hypot(ex, ez) || .01, q = .46 - d; if (q > 0) { const s = min(q, .8 * dt); if (o.kind !== SIT) { const nx = o.x + ex / d * s, nz = o.z + ez / d * s; if (at(nx, nz)) { o.x = nx; o.z = nz; } } move(-ex / d * s, -ez / d * s); } }
    // and nobody ends up inside the bicycle
    const al = clamp(ahead, -.75, .95), qx = p.x - P.x - P.fx * al, qz = p.z - P.z - P.fz * al, qd = hypot(qx, qz); if (qd < .62) { const s = min(.62 - qd, 3 * dt), a = qd > .02 ? qx / qd : P.fz, b = qd > .02 ? qz / qd : -P.fx; if (!move(a * s, b * s)) { move(P.fz * s, -P.fx * s) || move(-P.fz * s, P.fx * s) || move(-P.fx * s, -P.fz * s); } }
  }
  const soles = shoeShadows(group, U, N);
  const pool = [], obstacles = []; let started = false, tick = 0;
  function update(dt, t) {
    if (api.still) dt = 0; dt = min(dt, .1); const pl = ctx.player, now = ctx.time ?? t; look.look(ctx.camera); P.x = pl.pos.x; P.z = pl.pos.z; P.fx = sin(pl.heading); P.fz = -cos(pl.heading); P.v = abs(pl.speed || 0); if (pl.bellAt > P.bell) P.bell = pl.bellAt; T0 = now;
    if (!api.still && hypot(P.x - mid.x, P.z - mid.z) > 6) { const jump = hypot(P.x - mid.x, P.z - mid.z) > 60; survey(); if (jump) { for (const p of crowd) if (p.on) drop(p); started = false; } }
    if (!started && !api.still) { started = true; for (const s of spots) if (!s.busy && crowd.reduce((n, p) => n + p.on, 0) < target * .45) settle(s, true); for (let k = 0; k < 900 && crowd.reduce((n, p) => n + p.on, 0) < target; k++) stroll(true); }
    let n = 0; for (const p of crowd) if (p.on) n++;
    if (!api.still) { tick++; if (n < target) { const s = spots.length ? spots[tick % spots.length] : null; if (s && !s.busy && tick % 3 === 0 && (s.d > 68 || s.list.every(q => hidden(q[0], q[1])))) settle(s, false); else stroll(false); } }
    for (const s of sets) s.n = 0; obstacles.length = 0;
    soles.g.instanceCount = 0;
    for (const p of crowd) {
      if (!p.on) continue; if (dt) drive(p, dt, now); const dx = p.x - look.eye.x, dz = p.z - look.eye.z, d = p.d = hypot(dx, dz), o = p.i * COLS * 4;
      if (!api.still && (hypot(p.x - P.x, p.z - P.z) > REACH + 12 || n > target + 4 && p.kind === WALK && !p.mate)) { if (d > 90 || hidden(p.x, p.z)) { p.gone += dt * 1.5; if (p.gone >= 1 || hidden(p.x, p.z)) { drop(p); n--; continue; } } } else p.gone = 0;
      p.fade = min(1, p.fade + dt * 1.4); const L = p.look, size = L.size;
      // legs: the clip runs on by the distance covered, so the feet stay where they stand
      if (p.kind !== SIT) { const w = p.v < .03 ? 0 : min(1, sqrt(p.v / PACE)); if (w > 0) { if (p.w === 0) { p.a = p.walk; p.pa = p.step; } p.pa += p.v * dt / (max(w, .3) * STRIDE * size); p.step = p.pa % 1; p.w += clamp(w - p.w, -5 * dt, 5 * dt); if (p.w === 0) p.w = .001; } else if (p.w > 0) { p.w = max(0, p.w - 4 * dt); if (!p.w) p.k = 1; } }
      if (p.w === 0) { p.pa += dt / p.tb; p.k = min(1, p.k + dt * 1.6); p.next -= dt; if (p.next < 0 && dt) { p.next = 7 + r() * 16; change(p, stance(p)); } } p.pb += dt / p.tb;
      const gy = W.y(p.x, p.z); p.y += (gy - p.y) * min(1, dt * 9 + (abs(gy - p.y) > .6 ? 1 : 0));
      const mix = p.w > 0 ? 1 - p.w * p.w * (3 - 2 * p.w) * 1 : p.k * p.k * (3 - 2 * p.k), main = mix > .5 ? p.b : p.a, prop = main === CLIP.text || main === CLIP.check || main === CLIP.benchPhone ? PARTS.phone : main === CLIP.talk && p.cup ? PARTS.cup : 0;
      data[o] = p.x; data[o + 1] = p.y + (p.kind === SIT ? .47 * (1 - size) : 0); data[o + 2] = p.z; data[o + 3] = p.h; data[o + 4] = p.a; data[o + 5] = p.b; data[o + 6] = mix; data[o + 7] = p.pa % 1; data[o + 8] = p.pb % 1; data[o + 9] = size; data[o + 10] = L.fat; data[o + 11] = p.gone ? max(0, 1 - p.gone) : p.fade; data[o + 16] = prop;
      const f = ctx.camera.matrixWorld.elements, fd = -dx * f[8] - dz * f[10]; if (d > 5 && fd < d * api.edge - 3) continue;   // behind the rider's back
      if (d < 39) {
        const j = soles.g.instanceCount++;
        soles.ids.setX(j, p.i);
        soles.plane.setXYZ(j, gy, W.ground(p.x + .5, p.z) - W.ground(p.x - .5, p.z),
          W.ground(p.x, p.z + .5) - W.ground(p.x, p.z - .5));
      }
      p.far = d > near + (p.far ? -1.5 : 1.5); const add = s => { s.ids.array[s.n++] = p.i; }; if (p.far) add(sets[LIGHTSET]); else { add(sets[L.wear]); add(sets[HEADSET]); const b = p.kind === SIT ? 0 : L.bag; if (L.hairs) add(sets[HEADSET + PILE[L.hairs]]); if (b && b !== PARTS.carrier) add(sets[HEADSET + 6]); if (prop || b === PARTS.carrier) add(sets[HEADSET + 7]); }
    }
    soles.ids.needsUpdate = soles.plane.needsUpdate = true;
    for (const p of crowd) if (p.on) { const d = hypot(p.x - P.x, p.z - P.z); if (d < 15) { const k = obstacles.length, q = pool[k] ??= { x: 0, z: 0, r: .28 }; q.x = p.x; q.z = p.z; obstacles.push(q); } }
    api.edge = cos(min(1.5, Math.atan(Math.tan(ctx.camera.fov * PI / 360) * hypot(1, ctx.camera.aspect)))); for (const s of sets) { s.g.instanceCount = s.n; s.o.visible = s.n > 0; s.ids.needsUpdate = true; } folk.needsUpdate = true;
  }
  let T0 = 0; const api = { group, update, obstacles, bell() { P.bell = max(P.bell, T0, ctx.time ?? 0); }, crowd, footways: { at, S }, posts, still: false, edge: .4, make, CLIP, get count() { return crowd.reduce((n, p) => n + p.on, 0); } };
  return api;
}
