// What each front garden is like: pure arithmetic from the item's seed and place, no geometry. The meshes, look() and solids() all read the same plan, so they cannot disagree.
// Local frame of a plot: u runs along the front, to the right when you look at the house from the street; v goes from the front boundary (0) to the house (f). Everything is in real metres.
import { CAR_SIZE, CAR_COLOURS } from '../cars.js';
const { PI, sin, cos, floor, round, abs, min, max, hypot, imul, ceil } = Math;
export const mix = (a, b, t) => a + (b - a) * t;
export const rnd = s => () => { s = s + 0x6D2B79F5 | 0; let t = imul(s ^ s >>> 15, 1 | s); t = t + imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const hash = (a, b = 0, c = 0) => { let h = imul(a | 0, 0x9E3779B1) ^ imul(b | 0, 0x85EBCA77) ^ imul(c | 0, 0xC2B2AE3D); h = imul(h ^ h >>> 15, 0x2C1B3C6D); h = imul(h ^ h >>> 12, 0x297A2D39); return (h ^ h >>> 15) >>> 0; };
export const seedOf = (it, k = 0) => hash((it.s | 0) + k * 65537, round(it.x * 2), round(it.z * 2));
/** the lie of the land; create() sets it to ctx.NW.ground */
let land = () => 0; export const setLand = f => { land = f; };

// ---- colours and stuffs. Masonry: [layer, tint]
export const BRICK = [['redA', 0xdcd2ca], ['redB', 0xe6d6cc], ['redC', 0xffe9dc], ['plum', 0xe9dcd8], ['plum', 0xb9a6a0], ['redB', 0xc7a592], ['redA', 0xbcaaa0], ['buff', 0xd9b98a], ['buff', 0xc59b6b], ['buff', 0xb98d72], ['redC', 0xc8b7aa], ['buff', 0x8d7466]];
const RENDER = [0xefece2, 0xe8dcc0, 0xf6f4ee, 0xd9cfbb, 0xcfd3d2, 0xe6c9a8, 0xc9d2c0, 0xbfc7cf, 0xe9d9d4];
const COPE = [['conc', 0xd6d2c8], ['conc', 0xb5b0a4], ['conc', 0xf1eee4], ['stone', 0xd8c6a6], ['blue', 0x5d626b], ['blue', 0x8a4a38], ['conc', 0x8f8a80]];
const WOOD = [0xa87f52, 0x8c6a48, 0x9c9384, 0x7b776e, 0x6b4a30, 0x5a5148, 0x4f5a4a, 0xb98f5e, 0x7d776c, 0x4a3f36];
const PAINT = [0xf2f0e8, 0xf2f0e8, 0xe4dcc4, 0x8aa091, 0x4c5b62, 0x2f4a3a, 0x9db4bd, 0x6b5a48, 0xb9c4a8, 0x23282b];
const IRON = [0x1b1d1f, 0x17191b, 0x25302a, 0x4a1d1c, 0x1d2a3d, 0xe6e6e0, 0x5a5e60];
const PRIVET = [0x747b5b, 0x6b7455, 0x7c7f60, 0x867f5b, 0x636b52, 0x767a60], LAUREL = [0x64724f, 0x6e7a57, 0x586648], CONIF = [0x576049, 0x616851, 0x6f7256, 0x4e5949], BEECH = [0x6f5443, 0x64423f, 0x6f6753, 0x707459];
const BLOCK = [0xb06a4e, 0x9a5a44, 0x6c6a68, 0x55555a, 0xc2a074, 0xb58d62, 0xa3785e, 0x8d857a, 0xcbb692, 0x7a5a4c], TAR = [0x9a9a9a, 0x7c7c7e, 0xb4b0aa, 0xa06050], GRAV = [0xd9c39a, 0xcfc8ba, 0xb7a58a, 0xe6dfcf, 0xa9a39a, 0xc9a98a], SLAB = [0xf0ebe0, 0xd8d2c4, 0xe8cfb8, 0xbdb8ac, 0xe5dcc2, 0xc9a99a], CONC = [0xe6e2d6, 0xcac5b8, 0xb0aba0], CRAZY = [0xf2e6cf, 0xe0d8c8, 0xd9c4ac, 0xc9cdd0], LAWN = [0xb6bf86, 0xa9b479, 0xc2bd86, 0x9caa72, 0xbab180], SOIL = [0xb39a80, 0x9a8068, 0x8a7460];
export const CARS = [...CAR_COLOURS, 0x6b1f2a, 0x1f5b3a, 0xc9a92e, 0x5b3a78, 0xb86a86, 0x2a8aa5, 0x8a5a34, 0x9fb7c4];
const NEUTRAL = [0xe9eaea, 0xdfe2e4, 0x9ea4a9, 0x7c8287, 0x565c62, 0x3a3f45, 0x17191c, 0x0f1113, 0x1f2d4a, 0x2f4f7c, 0x8d9aa8];
const LID = [0x3b3f43, 0x2b5f9e, 0x2f6b3c, 0x6b4a2f, 0x3b3f43, 0x8a2a2a, 0x575c60];
const BLOOM = [0xd8324a, 0xe86a9a, 0xf4f0e8, 0xf2c22e, 0x8d4fb0, 0xf08a3a, 0xc03a7a, 0x6a78d0, 0xf6b7c4];

// ---- which boundary: every age has its own list. Along a street the list is dealt like a pack of cards, so neighbours seldom hold the same one.
const DECK = {
  vic: ['flat', 'half', 'railwall', 'iron', 'stone', 'render', 'soldier', 'hedgewall', 'privet', 'picket', 'half', 'none', 'railwall', 'knocked', 'trelliswall'],
  inter: ['flat', 'soldier', 'hedgewall', 'privet', 'render', 'knocked', 'chains', 'picket', 'half', 'panel', 'none', 'screen', 'stone', 'laurel', 'iron', 'trelliswall', 'conifer', 'flat', 'privet', 'knocked'],
  post: ['none', 'screen', 'ranch', 'chains', 'flat', 'render', 'privet', 'knocked', 'chainlink', 'stone', 'box', 'panel', 'soldier', 'conifer', 'none', 'laurel', 'shrubs'],
  new: ['none', 'box', 'bow', 'sleepers', 'picket', 'iron', 'soldier', 'shrubs', 'laurel', 'none', 'ranch', 'flat', 'box', 'panel'],
};
const decks = new Map();
/** the n-th card of an endless street: packs of one age, each shuffled by itself */
function deal(age, n, street) { const D = DECK[age], b = floor(n / D.length), k = age + b + '/' + street; let d = decks.get(k); if (!d) { const R = rnd(hash(b, street, D.length)); d = D.slice(); for (let i = d.length - 1; i > 0; i--) { const j = floor(R() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } for (let i = 1; i < d.length; i++) for (let g = 1; g < 5 && i - g >= 0; g++) if (d[i] === d[i - g]) { const j = (i + 6) % d.length; [d[i], d[j]] = [d[j], d[i]]; break; } if (decks.size > 600) decks.clear(); decks.set(k, d); } return d[n - b * D.length]; }
/** where along the street, counted in plots, and which street: from the place alone, with the direction rounded so that a gentle bend does not lose count */
function along(q) { const a = round(q.yaw / (PI / 8)), t = a * PI / 8, c = cos(t), s = sin(t); return [floor((q.x * c - q.z * s) / (q.k === 'terrace' ? 4.2 : 5.6)), hash(a & 15, round((q.x * s + q.z * c) / 40), 7)]; }

/** A pair of semis is two gardens with two owners; where the map gives a whole row as one plot, everybody in it gets a garden. */
export function halves(it) { const n = it.w > 26 ? round(it.w / 8) : it.w >= 10.4 && it.k === 'semi' ? 2 : 1; if (n === 1) return [it]; const c = cos(it.yaw), s = sin(it.yaw), y0 = land(it.x, it.z), out = []; for (let i = 0; i < n; i++) { const d = it.w * ((i + .5) / n - .5), x = it.x + d * c, z = it.z - d * s; out.push({ ...it, x, z, y: it.y + land(x, z) - y0, w: it.w / n, s: (it.s ^ i * 0x5bd1) & 65535, side: i % 2 ? 1 : -1 }); } return out; }

const pick = (R, a) => a[floor(R() * a.length)];
/** colour a little off: nobody's paint is quite the neighbour's */
function off(R, hex, d = .08) { const k = 1 + (R() - .5) * 2 * d, w = (R() - .5) * d * .8, f = (v, e) => min(255, max(0, round(v * (k + e)))); return f(hex >> 16, w) << 16 | f(hex >> 8 & 255, 0) << 8 | f(hex & 255, -w); }

// ---- levels. Nothing paved climbs more than 12 %: the garden is the lowest surface above the ground that keeps to CLIMB.
// Where the land rises faster, that surface ends above the pavement (retaining wall and steps there); where it falls away, it is cut in two in front of the house.
export const CLIMB = .115, RISE = .165, TREAD = .28;
class Level {
  constructor(q) {
    const { w, f } = q, c = cos(q.yaw), s = sin(q.yaw), nu = this.nu = min(48, max(1, ceil(w / 1.5))), nv = this.nv = max(1, ceil(f / 1.2)), g = this.g = new Float32Array((nu + 1) * (nv + 1)), y0 = land(q.x, q.z); this.w = w; this.f = f; this.q = q; this.c = c; this.s = s; this.y0 = y0; this.cut = 0;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = -w / 2 + w * i / nu, v = f * j / nv; g[j * (nu + 1) + i] = land(q.x + u * c - v * s, q.z - u * s - v * c) - y0; }
    this.H = this.fill(0, nv); this.L = null; let d = 0; for (let i = 0; i <= nu; i++) d = max(d, this.H[nv * (nu + 1) + i] - g[nv * (nu + 1) + i]); this.fall = d;
  }
  fill(a, b) { const { nu, nv, w, f } = this, m = nu + 1, H = Float32Array.from(this.g), du = w / nu * CLIMB, dv = f / nv * CLIMB; for (let j = a; j <= b; j++) for (let i = 0; i <= nu; i++) { const k = j * m + i; if (i) H[k] = max(H[k], H[k - 1] - du); if (j > a) H[k] = max(H[k], H[k - m] - dv); } for (let j = b; j >= a; j--) for (let i = nu; i >= 0; i--) { const k = j * m + i; if (i < nu) H[k] = max(H[k], H[k + 1] - du); if (j < b) H[k] = max(H[k], H[k + m] - dv); } return H; }
  at(A, u, v) { const { nu, nv } = this; let a = (u / this.w + .5) * nu, b = v / this.f * nv; a = a < 0 ? 0 : a > nu ? nu : a; b = b < 0 ? 0 : b > nv ? nv : b; const i = min(a | 0, nu - 1), j = min(b | 0, nv - 1), k = j * (nu + 1) + i, p = a - i, r = b - j; return (A[k] * (1 - p) + A[k + 1] * p) * (1 - r) + (A[k + nu + 1] * (1 - p) + A[k + nu + 2] * p) * r; }
  /** the bare ground, also outside the plot */
  ground(u, v) { const { q, c, s } = this; return land(q.x + u * c - v * s, q.z - u * s - v * c) - this.y0; }
  /** what one walks on inside the plot */
  top(u, v) { return v < 0 ? this.ground(u, v) : this.L && v >= this.cut - .001 ? this.at(this.L, u, v) : this.at(this.H, u, v); }
  upper(u, v) { return this.at(this.H, u, v); }
  /** how far the garden stands above the pavement at the front */
  jump(u) { return this.at(this.H, u, 0) - this.at(this.g, u, 0); }
  /** a lower terrace in front of the house, from v on */
  split(v) { this.cut = v; const a = min(this.nv, floor(v / this.f * this.nv)); this.L = this.fill(a, this.nv); }
}

/** Style of a boundary. t: kind; the rest is what that kind needs. */
function boundary(R, t, age, home) {
  const b = { t, h: .6, brick: R() < .5 ? home.brick : pick(R, BRICK), cope: R() < .5 ? home.cope : pick(R, COPE), pier: R() < .75, cap: floor(R() * 4), th: R() < .6 ? .215 : .1025, lean: R() < .22 ? (R() - .35) * .32 : 0, tint: 0xffffff, dirt: .25 + .7 * R(), seed: floor(R() * 1e6) };
  b.brick = [b.brick[0], off(R, b.brick[1])]; b.cope = [b.cope[0], off(R, b.cope[1])]; b.base = b.brick; const courses = (lo, hi) => round(mix(lo, hi, R()) / .075) * .075;   // a wall is a whole number of bricks high
  switch (t) {
    case 'flat': b.h = courses(.375, .95); b.top = 'flat'; break;
    case 'half': b.h = courses(.375, .8); b.top = 'half'; b.cope = R() < .6 ? ['blue', off(R, 0x565b64)] : ['blue', off(R, 0x8a4a38)]; b.th = .215; break;
    case 'soldier': b.h = courses(.375, .85); b.top = 'soldier'; break;
    case 'knocked': b.h = courses(.375, .8); b.top = R() < .5 ? 'flat' : 'soldier'; b.lean ||= (R() - .3) * .2; b.dirt = .9; break;
    case 'railwall': b.h = courses(.3, .55); b.top = 'flat'; b.rail = mix(.4, .62, R()); b.head = R() < .5 ? 'iron' : 'ironB'; b.tint = off(R, pick(R, IRON)); b.lean = 0; b.pier = true; break;
    case 'trelliswall': b.h = courses(.45, .7); b.top = 'flat'; b.rail = mix(.35, .6, R()); b.head = 'trellis'; b.tint = off(R, R() < .5 ? pick(R, WOOD) : pick(R, PAINT)); b.pier = true; b.lean = 0; break;
    case 'stone': b.h = mix(.4, .8, R()); b.top = 'flat'; b.base = b.brick = ['stone', off(R, pick(R, [0xe8dcc8, 0xd0c4b0, 0xb9b2a6, 0xe0c8a4]))]; b.cope = ['conc', off(R, 0xd2ccbe)]; b.th = .22; break;
    case 'render': b.h = mix(.45, 1, R()); b.top = R() < .6 ? 'flat' : 'none'; b.base = b.brick = ['render', off(R, pick(R, RENDER), .04)]; b.th = .22; break;
    case 'screen': b.h = R() < .5 ? .6 : .9; b.top = 'flat'; b.th = .1; b.cope = ['conc', off(R, 0xe2dfd4)]; b.tint = off(R, pick(R, [0xf0ede2, 0xdcd8cc, 0xf6f4ee, 0xcfd6d2])); b.lean = 0; b.pier = true; break;
    case 'privet': b.h = mix(.75, 1.75, R() ** 1.4); b.th = mix(.45, .8, R()); b.tint = off(R, pick(R, PRIVET), .1); b.leaf = 'privet'; b.wild = R() ** 1.7; break;
    case 'laurel': b.h = mix(.8, 1.9, R()); b.th = mix(.55, .95, R()); b.tint = off(R, R() < .75 ? pick(R, LAUREL) : pick(R, BEECH), .1); b.leaf = 'laurel'; b.wild = .3 + .7 * R(); break;
    case 'conifer': b.h = mix(1.1, 2.3, R()); b.th = mix(.6, 1, R()); b.tint = off(R, pick(R, CONIF), .1); b.leaf = 'conifer'; b.wild = R() * .6; break;
    case 'box': b.h = mix(.3, .6, R()); b.th = mix(.32, .45, R()); b.tint = off(R, pick(R, PRIVET), .1); b.leaf = 'privet'; b.wild = R() * .15; break;
    case 'hedgewall': b.h = courses(.3, .55); b.top = pick(R, ['flat', 'soldier', 'half']); b.hedge = { t: 'privet', h: mix(.95, 1.7, R()), th: mix(.45, .7, R()), tint: off(R, R() < .75 ? pick(R, PRIVET) : pick(R, BEECH), .1), leaf: R() < .8 ? 'privet' : 'laurel', wild: R() ** 1.5, seed: floor(R() * 1e6), dirt: .5 }; break;
    case 'picket': b.h = mix(.75, 1.05, R()); b.tint = off(R, R() < .7 ? pick(R, PAINT) : pick(R, WOOD)); b.lean = R() < .2 ? (R() - .5) * .25 : 0; b.head = R() < .5 ? 'picket' : 'picketR'; break;
    case 'panel': b.h = mix(.85, 1.25, R()); b.tint = off(R, pick(R, WOOD)); b.head = R() < .5 ? 'board' : 'lap'; b.post = R() < .5 ? 'conc' : 'wood'; b.lean = R() < .3 ? (R() - .5) * .05 : 0; break;
    case 'iron': b.h = mix(.75, 1.15, R()); b.tint = off(R, pick(R, IRON)); b.head = R() < .5 ? 'iron' : 'ironB'; break;
    case 'bow': b.h = mix(.75, 1.05, R()); b.tint = off(R, pick(R, IRON)); b.head = 'bow'; break;
    case 'chainlink': b.h = mix(.85, 1.15, R()); b.tint = R() < .5 ? 0x9aa09a : 0x4f6a55; b.post = 'conc'; break;
    case 'chains': b.h = mix(.4, .65, R()); b.tint = R() < .5 ? 0x17191b : 0xeeeeea; b.post = R() < .5 ? 'white' : R() < .5 ? 'conc' : 'wood'; break;
    case 'ranch': b.h = mix(.5, .95, R()); b.n = R() < .5 ? 2 : 3; b.tint = off(R, R() < .6 ? 0xf0eee6 : pick(R, WOOD)); break;
    case 'sleepers': b.h = R() < .5 ? .2 : .4; b.tint = off(R, pick(R, [0x7a5f45, 0x8c6f4e, 0x5c4c3e])); break;
    default: b.h = 0; b.edge = R() < .6;
  } return b;
}
const SIDES = { vic: ['flat', 'iron', 'privet', 'none', 'panel', 'soldier', 'render', 'picket', 'railwall', 'half'], inter: ['panel', 'privet', 'flat', 'none', 'panel', 'chainlink', 'laurel', 'picket', 'hedgewall', 'conifer', 'ranch', 'soldier'], post: ['none', 'panel', 'privet', 'chainlink', 'none', 'flat', 'ranch', 'conifer', 'screen', 'panel'], new: ['none', 'box', 'panel', 'none', 'laurel', 'bow', 'picket', 'none'] };

const DRIVE = [['herring', BLOCK, 5], ['stretch', BLOCK, 3], ['tegula', BLOCK, 2], ['tarmac', TAR, 3], ['conc', CONC, 3], ['gravel', GRAV, 2.5], ['strips', CONC, 1.4], ['slab', SLAB, 1.6], ['crazy', CRAZY, 1.2]];
const PATH = { vic: [['tiles', [0xffffff, 0xf0e4d8], 5], ['quarry', [0xffffff, 0xd9c8bc], 2.5], ['slab', SLAB, 2], ['conc', CONC, 2], ['herring', BLOCK, 1], ['crazy', CRAZY, 1]], inter: [['slab', SLAB, 4], ['crazy', CRAZY, 3], ['conc', CONC, 3], ['stretch', BLOCK, 2], ['herring', BLOCK, 2], ['quarry', [0xffffff], 1], ['gravel', GRAV, 1], ['tarmac', TAR, .7]], post: [['slab', SLAB, 5], ['conc', CONC, 3], ['crazy', CRAZY, 1.5], ['tarmac', TAR, 2], ['herring', BLOCK, 1.5]], new: [['slab', SLAB, 5], ['stretch', BLOCK, 3], ['herring', BLOCK, 2], ['tarmac', TAR, 1.5]] };
const REST = { vic: [['slab', SLAB, 3], ['conc', CONC, 2], ['gravel', GRAV, 3], ['tiles', [0xffffff], 1], ['bed', SOIL, 3], ['lawn', LAWN, 2.5], ['quarry', [0xe6d8cc], 1], ['crazy', CRAZY, 1]], inter: [['lawn', LAWN, 9], ['gravel', GRAV, 2], ['bed', SOIL, 1.5], ['slab', SLAB, 1], ['crazy', CRAZY, .8], ['bark', SOIL, 1]], post: [['lawn', LAWN, 9], ['gravel', GRAV, 1.5], ['bed', SOIL, 1], ['slab', SLAB, .8]], new: [['lawn', LAWN, 6], ['bark', SOIL, 2.5], ['gravel', GRAV, 2], ['astro', [0x9fca6a, 0x8fc060], 1.2]] };
const deck = (R, l) => { let t = 0; for (const e of l) t += e[2]; t *= R(); for (const e of l) if ((t -= e[2]) <= 0) return [e[0], off(R, pick(R, e[1]), .07)]; return [l[0][0], l[0][1][0]]; };
const SPECIES = ['bush', 'ball', 'rose', 'lav', 'hydr', 'phorm', 'cone', 'flowers', 'daisy', 'fern', 'bush', 'flowers', 'heath'];

/** Which shape stands n-th in a row: eleven dealt out again and again in the order of that street, never more than two of a kind, the odd ones being vans and taxis. */
export function dealt(n, street) { const R = rnd(street), d = ['hatch', 'city', 'suv', 'estate', 'hatch', 'city', 'suv', 'estate', 'van', 'x', 'x']; for (let i = 10; i > 0; i--) { const j = floor(R() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } const t = d[(n % 11 + 11) % 11]; return t === 'x' ? pick(rnd(hash(n, street, 4)), ['lwb', 'cab', 'suv', 'lwb', 'cab', 'drop', 'luton', 'city']) : t; }
/** What it looks like. Mostly white, grey and black. `place` counts along the street: there are 64 number plates, and the same one must not stand twice in sight. Returns [type, colour, trim, seed 0-63, livery] */
export function carOf(R, drive, type = 'hatch', place = 0) { if (drive && (type === 'luton' || type === 'drop')) type = 'van'; const q = R(), big = type === 'lwb' || type === 'luton' || type === 'drop'; return [type, big ? off(R, pick(R, [0xeceeed, 0xeceeed, 0xe4e6e6, 0x5d6268, 0x16181b, 0x27477f]), .05) : type === 'cab' ? off(R, q < .7 ? 0x101214 : q < .85 ? 0x2a3138 : 0x4a1f24, .1) : type === 'van' && q < .5 ? 0xe4e6e6 : off(R, q < .6 ? pick(R, NEUTRAL) : CARS[floor((q - .6) / .4 * CARS.length)], .06), floor(R() * 5), (place % 64 + 64) % 64, big && R() < .5 ? 1 + floor(R() * 8) : 0]; }
/** cars of one class differ by a few centimetres: width, height, length of the five trims */
export const TRIM = [[1, 1, 1], [.985, .99, .97], [1.01, 1.02, 1.025], [1, .98, 1.03], [1.01, 1.03, .98]];

export function plan(q, right) {
  const R = rnd(seedOf(q)), { w, f } = q, hw = w / 2, age = DECK[q.age] ? q.age : 'inter', [n, street] = along(q), S = rnd(street), home = { brick: pick(S, BRICK.slice(0, 8)), cope: pick(S, COPE) }, small = f < 2.6, ds = q.side || (R() < .5 ? -1 : 1), L = new Level(q);
  const o = { q, w, f, c: L.c, s: L.s, L, rects: [], cars: [], far: [], near: [], lawns: [], islands: [], steps: [], sig: '', home }, occ = [];
  const U = d => ds < 0 ? -hw + d : hw - d, span = (a, b) => ds < 0 ? [-hw + a, -hw + b] : [hw - b, hw - a];      // d counts from the drive's side
  const rect = (d0, d1, v0, v1, m, tint, opt) => { if (d1 - d0 > .06 && v1 - v0 > .06) { const [a, b] = span(d0, d1); o.rects.push({ u0: a, u1: b, v0, v1, m, tint, ...opt }); } };
  const put = (list, name, u, v, yaw = 0, scale = 1, tint = 0xffffff, r = 0, lift = .05) => { if (kind === 'sleepers' && v > 0 && v < .85 && lift < .15) return false; if (r) { for (const c of occ) if (hypot(c[0] - u, c[1] - v) < c[2] + r) return false; occ.push([u, v, r]); } o[list].push([name, u, v, yaw, scale, tint, lift]); return true; };

  // ---- the front boundary, dealt along the street
  const kind = deal(age, n, street), fb = o.front = boundary(R, kind, age, home); if (small && fb.hedge) fb.hedge.th = min(fb.hedge.th, .5); if (f < 1.3 && /privet|laurel|conifer|box/.test(kind)) { fb.th = .35; fb.h = min(fb.h, 1.1); }
  // ---- how the space is divided: drive, path, the rest. A car needs 4.75 m, and no drive where the land is too steep for one
  let steep = L.fall > .1; for (let i = 0; i <= 4; i++) if (L.jump(-hw + w * i / 4) > .05) steep = true; o.steep = steep;
  const roomy = f >= 4.75, tight = w < 5.6; let drive = 0; { const p = R(), all = R(); if (roomy && !steep && p < { vic: .38, inter: .82, post: .82, new: .9 }[age]) drive = tight || all < (w < 8.4 ? .4 : .2) ? 2 : 1; }
  const bedSide = drive === 1 && R() < .22 && w > 7 ? .5 : 0, dw = drive === 2 ? w : drive ? mix(2.45, min(3.4, w * .5), R()) : 0, pw = small ? min(w * .34, mix(.95, 1.25, R())) : mix(.85, 1.25, R()), ownPath = drive !== 2 && (!drive || R() < .5), gap = drive && R() < .6 ? 0 : mix(.3, 1, R()), d0 = bedSide + dw;
  const pd0 = drive ? (R() < .6 ? d0 : max(d0, min(w - pw - .3, d0 + gap + R() * (w - d0 - pw) * .8))) : R() < .55 ? mix(.12, .45, R()) : mix(.3, .62, R()) * (w - pw), pd1 = pd0 + pw, dm = deck(R, DRIVE), pm = R() < .25 && drive ? dm.slice() : deck(R, PATH[age]), rm = deck(R, REST[age]); if (pm[0] === 'strips') pm[0] = 'conc'; if (dm[0] === 'strips' && drive === 2) dm[0] = 'conc';
  let house = f > 3.2 ? mix(.7, 1.15, R()) : 0, foot = 0; const pu = U((pd0 + pd1) / 2);
  if (steep) {   // steps up from the pavement, or down to the house
    const flight = (v0, dir, J, room) => { const n = max(1, ceil(J / RISE - .05)), tr = min(TREAD, max(.2, room / n)), [a, b] = span(pd0, pd1); o.steps.push({ u0: a, u1: b, v0, dir, n, tread: tr, rise: J / n, m: pm[0] === 'gravel' || pm[0] === 'tarmac' ? 'conc' : pm[0], tint: pm[1], brick: home.brick }); return n * tr; };
    const J = L.jump(pu); if (J > .05) foot = flight(0, 1, J, max(.3, f - .3));
    if (L.fall > .1) { const n = max(1, ceil(L.fall / RISE - .05)); house = min(f * .65, max(house, n * TREAD + .7)); L.split(f - house); const D = L.upper(pu, L.cut) - L.top(pu, L.cut); if (D > .05) flight(f - house, -1, D, house - .1); } }
  const wear = o.wear = R() ** 1.5, opens = [], hg = kind === 'none' || kind === 'shrubs' ? 0 : fb.hedge ? fb.th + fb.hedge.th : fb.h ? fb.th || .1 : 0; o.kept = 1 - wear;
  const paveDrive = (a, b, v1) => {
    if (dm[0] === 'strips') { const m = (a + b) / 2, g = rm[0] === 'lawn' ? rm : ['gravel', 0xc8bca6]; rect(a, m - 1, 0, v1, ...g, { wear: .7 }); rect(m - 1, m - .45, 0, v1, 'conc', dm[1]); rect(m - .45, m + .45, 0, v1, ...g, { wear: .8 }); rect(m + .45, m + 1, 0, v1, 'conc', dm[1]); rect(m + 1, b, 0, v1, ...g, { wear: .7 }); return; }
    if (/herring|stretch|tegula/.test(dm[0]) && R() < .7) { const e = .2, t2 = off(R, R() < .6 ? 0x55555a : pick(R, BLOCK)); rect(a, a + e, 0, v1, 'stretch', t2, { rot: 1 }); rect(b - e, b, 0, v1, 'stretch', t2, { rot: 1 }); rect(a + e, b - e, 0, e, 'stretch', t2); rect(a + e, b - e, e, v1, ...dm, { oil: .1 + R() }); return; }
    rect(a, b, 0, v1, ...dm, { oil: .1 + R(), wear }); };
  if (drive === 2) { const full = R() < .55 || w < 5, a = full ? .15 : 0, b = full ? w - .15 : min(w, mix(3.1, 4.6, R())), bed = !full && w - b > 1 && f > 3.5 && hg ? mix(.45, .8, R()) : 0; paveDrive(0, w, f); opens.push([a, b, 'drive']); if (bed) { const [x, y] = span(b, w); o.rects.push({ u0: x + .1, u1: y - .1, v0: hg / 2, v1: hg / 2 + bed, m: 'soil', tint: pick(R, SOIL), top: .1, bed: 1 }); } }
  else {
    if (drive) { if (bedSide) rect(0, bedSide, .1, f, 'soil', pick(R, SOIL), { bed: 1 }); paveDrive(bedSide, d0, f); opens.push([bedSide, d0, 'drive']); }
    const parts = ownPath ? [[d0, pd0], [pd1, w]] : [[d0, w]]; if (ownPath) { rect(pd0, pd1, foot, f - house, ...pm, { path: 1 }); if (abs(pd0 - d0) < .1 && drive) opens[0][1] = pd1; else opens.push([pd0, pd1, 'path']); }
    if (house) rect(d0, w, f - house, f, ...pm);
    const fbd = rm[0] === 'lawn' && !small && R() < .55 ? mix(.45, .9, R()) : 0, hbd = rm[0] === 'lawn' && f > 5 && R() < .4 ? mix(.4, .8, R()) : 0, st = pick(R, SOIL);
    for (const [a, b] of parts) { if (b - a < .1) continue; const v0 = kind === 'none' || kind === 'shrubs' ? 0 : .04, v1 = f - house, bf = b - a > .9 ? fbd : 0, bh = b - a > .9 ? hbd : 0, g = rm[0] === 'bed' ? 'soil' : rm[0]; if (bf) rect(a, b, v0, hg / 2 + bf, 'soil', st, { bed: 1 }); if (bh) rect(a, b, v1 - bh, v1, 'soil', st, { bed: 1 }); rect(a, b, bf ? hg / 2 + bf : v0, v1 - bh, g, rm[1], { wear, bed: g === 'soil' || g === 'bark' ? 2 : 0, lawn: g === 'lawn' }); }
    if (rm[0] === 'lawn' && !small && R() < .3) { const [a, b] = parts.reduce((m, p) => p[1] - p[0] > m[1] - m[0] ? p : m), r = min((b - a) * .24, (f - house) * .16, .8); if (r > .3) o.islands.push([U((a + b) / 2), (f - house) * .5, r, st]); }
  }
  for (const t of o.steps) occ.push([(t.u0 + t.u1) / 2, t.v0 + t.n * t.tread / 2, .6]);
  // ---- openings and what stands in them
  opens.sort((a, b) => a[0] - b[0]); let d = 0; const segs = []; for (const [a, b] of opens) { if (a - d > .32) segs.push([d, a]); d = b; } if (w - d > .32) segs.push([d, w]); o.segs = segs.map(([a, b]) => span(a, b)); o.opens = opens.map(([a, b, t]) => [...span(a, b), t]);
  fb.ragged = kind === 'knocked' && drive;
  if (!/none|shrubs|sleepers/.test(kind)) for (const [a, b, t] of o.opens) { const W = b - a, r = R(); if (t === 'path' && W < 1.7 && r < .62 && foot === 0) { const g = /picket|panel|ranch/.test(kind) ? pick(R, ['gatep', 'gateb']) : /privet|laurel|conifer/.test(kind) ? pick(R, ['gatep', 'gatei', 'gatej', 'gateb']) : pick(R, ['gatei', 'gatei', 'gatej', 'gatep']), open = R() < .4 ? mix(.3, 1.5, R()) : 0; o.gate = [g, open, /gatep|gateb/.test(g) ? off(R, R() < .5 ? pick(R, PAINT) : pick(R, WOOD)) : /iron|rail/.test(kind) ? fb.tint : off(R, pick(R, IRON))]; o.far.push([g, a + .04, 0, open, [W - .08, min(1.2, max(fb.h + (fb.rail || 0), .75)), 1], o.gate[2], .06]); } else if (t === 'drive' && W < 5 && r < .2) { const g = pick(R, ['dgatei', 'dgateb']), op = R() < .75 ? mix(1.35, 1.7, R()) : 0, ti = g === 'dgateb' ? off(R, pick(R, WOOD)) : off(R, pick(R, IRON)), gh = min(1.3, max(fb.h + (fb.rail || 0), .9)); o.gate = [g, op, ti]; for (const e of [0, 1]) o.far.push([g, e ? b - .04 : a + .04, 0, e ? PI - op : op, [W / 2 - .06, gh, 1], ti, .06]); } }

  // ---- the sides. Each plot owns the one on its left; the right one only where nobody follows (add() knows)
  const side = e => { const RS = rnd(seedOf(q, e > 0 ? 3 : 2)); let t = pick(RS, SIDES[age]); if (f < .9) t = RS() < .6 ? 'none' : 'flat'; if (t === 'none' && RS() < .45) t = 'panel'; if (small && /privet|laurel|conifer/.test(t)) t = RS() < .5 ? 'flat' : 'iron'; const b = boundary(RS, t, age, home); if (t === 'panel' && RS() < .4 && f > 4) b.h = mix(1.4, 1.8, RS()); if (/privet|laurel|conifer|box/.test(t)) b.th = min(b.th, .55); if (b.hedge) b.hedge.th = min(b.hedge.th, .45); b.pier = false; b.at = e; return b; };
  o.sides = [side(-1)]; if (right) o.sides.push(side(1));

  // ---- cars and other wheels on the drive
  if (drive) { const a = drive === 2 ? opens[0][0] : bedSide, b = drive === 2 ? opens[0][1] : d0, lanes = drive === 2 && w > 6.4 && b - a > 4.7 ? 2 : 1; for (let i = 0; i < lanes; i++) { const r = R(), u = U(lanes === 2 ? mix(a, b, i ? .74 : .26) : (a + b) / 2), yaw = R() < .6 ? PI : 0, sway = (R() - .5) * .07;
      if (r < (i ? .5 : .66)) { const c = carOf(R, true, dealt(n + i * 3, street), n * 4 + i * 32 + 2 + (street & 1)); if (c[0] === 'lwb' && f < 6.3 || f < 5.2 && c[0] !== 'city') { c[0] = 'city'; c[4] = 0; } const l = CAR_SIZE[c[0]].length * TRIM[c[2]][2], v = min(max(l / 2 + .3 + R() * .5, f * .5 + (R() - .3) * .8), f - l / 2 - .25); o.cars.push([u, v, yaw + sway, ...c]); occ.push([u, v, 1.05], [u, v - 1.5, 1], [u, v + 1.5, 1]); if (f > 10.5 && R() < .3) { const c2 = carOf(R, true, dealt(n + 3, street), n * 4 + 34 + (street & 1)); if (c2[0] === 'lwb') { c2[0] = 'hatch'; c2[4] = 0; } o.cars[o.cars.length - 1][1] = f - l / 2 - .3; o.cars.push([u, 2.6, PI - sway, ...c2]); occ.push([u, 2.6, 1.3], [u, 1.2, 1]); } }
      else if (r < .75 && i === lanes - 1) { const t = f > 6.6 && r < .69 ? 'caravan' : r < .715 ? 'trailer' : r < .735 ? 'covercar' : 'skip', v = t === 'caravan' ? f - 3 : t === 'covercar' ? min(f - 2.3, 2.9) : f - 1.9; put('far', t, u, v, yaw, 1, t === 'covercar' ? off(R, pick(R, [0x8d9298, 0x5a6470, 0x4c5a48])) : t === 'skip' ? pick(R, [0xc9a01e, 0x2f5f94, 0xb0392c]) : off(R, t === 'caravan' ? pick(R, [0xf0eee6, 0xe6e0d0]) : 0x8f9698), 1.3); occ.push([u, v - 1.3, 1], [u, v + 1.3, 1]); } } }

  // ---- things people put out. First the bins, which everybody has
  const vH = f - .42, clearDoor = u => o.opens.every(([a, b, t]) => t !== 'path' || u < a - .3 || u > b + .3), bin = (u, v, yaw, i) => put('near', R() < .85 ? 'wbin' : 'wbinS', u, v, yaw + (R() - .5) * .5, 1, i === 0 ? LID[0] : pick(R, LID), .3);
  { const k = f < .7 ? (R() < .3 ? 1 : 0) : R() < .12 ? 0 : 1 + floor(R() * 2.4), atWall = small || R() < .3, dir = R() < .5 ? 1 : -1, u0 = U(w / 2 + (R() * .7 - .1) * w * .5); for (let i = 0, t = 0; i < k && t < 14; t++) { const u = min(hw - .4, max(-hw + .4, u0 + dir * t * .33)), v = atWall ? hg / 2 + .42 : vH; if ((!small || clearDoor(u)) && bin(u, v, atWall ? PI : 0, i)) i++; } if (R() < .1) put('near', 'recbox', U(w * mix(.1, .9, R())), vH, R(), 1, pick(R, [0x2b5f9e, 0x2f6b3c]), .3); if (R() < .07) put('near', 'sacks', U(mix(.6, w - .6, R())), R() < .5 ? -.45 : max(.5, hg + .3), R() * 6, 1, 0xffffff, .3); }
  // plants: a garden keeps to a few kinds
  const kinds = [pick(R, SPECIES), pick(R, SPECIES), pick(R, SPECIES)], leafy = off(R, pick(R, PRIVET), .15), plant = (u, v, s = 1) => { const k = pick(R, kinds), bl = pick(R, BLOOM); put('near', k, u, v, R() * 6.28, s * mix(.75, 1.25, R()), /rose|hydr|flowers|daisy|heath|lav/.test(k) ? bl : off(R, leafy, .14), .17 * s, .08); };
  for (const r of o.rects) if (r.bed) { const l = r.u1 - r.u0, D = r.v1 - r.v0, n = kind === 'sleepers' && r.v0 < .7 && r.v1 < 1.1 ? 0 : min(22, l * D * (r.bed === 2 ? 1.5 : 3.6) * (.45 + .8 * R())); const e = min(.3, l * .35), k = min(.3, D * .35), a = min(r.v1 - .12, max(r.v0 + k, r.v0 < .3 && hg ? hg / 2 + .3 : 0)), b = max(a, r.v1 - k * .6); for (let i = 0; i < n; i++) plant(mix(r.u0 + e, r.u1 - e, l > D ? (i + R()) / n : R()), mix(a, b, l > D ? R() : (i + R()) / n), r.bed === 2 ? 1.15 : 1); } else if (r.m === 'gravel' && !r.oil && r.u1 - r.u0 > .8) { const n = min(40, (r.u1 - r.u0) * (r.v1 - r.v0) * .35); for (let i = 0; i < n; i++) plant(mix(r.u0 + .3, r.u1 - .3, R()), mix(r.v0 + .3, r.v1 - .2, R())); }
  for (const [u, v, r] of o.islands) { if (R() < .5) put('far', pick(R, ['cordy', 'dwarf', 'shrubL', 'dwarf']), u, v, R() * 6, mix(.8, 1.3, R()), off(R, pick(R, CONIF), .12), .2, .08); for (let i = 0; i < 5; i++) { const a = R() * 6.28; plant(u + cos(a) * r * .65, v + sin(a) * r * .65, .8); } }
  if (kind === 'shrubs' || kind === 'none' && R() < .3 && !small) for (const [a, b] of o.segs) for (let u = a + .4; u < b - .3; u += mix(.7, 1.3, R())) put('far', 'shrubL', u, .45, R() * 6, mix(.55, 1, R()), off(R, pick(R, R() < .8 ? PRIVET : BEECH), .16), .3, .06);
  if (kind === 'sleepers') for (const [a, b] of o.segs) { o.rects.push({ u0: a + .06, u1: b - .06, v0: .1, v1: .75, m: 'bark', tint: 0xa08468, top: fb.h - .04 }); for (let u = a + .3; u < b - .2; u += mix(.35, .6, R())) put('near', pick(R, kinds), u, .42, R() * 6, 1, off(R, leafy, .15), .12, fb.h); }
  if (!small && R() < .3) { const u = U(mix(w * .55, w - .7, R())); put('far', pick(R, ['cordy', 'dwarf', 'shrubL', 'shrubL', 'dwarf', 'acer']), u, mix(1, max(1.1, f - 1.6), R()), R() * 6, mix(.7, 1.35, R()), off(R, pick(R, R() < .7 ? [...PRIVET, ...CONIF] : BEECH), .12), .55, .06); }
  // pots by the door, ornaments, and what is waiting to be used or taken away
  if (R() < .55) { const n = 1 + floor(R() * (o.kept > .5 ? 5 : 2)), t = pick(R, [0xb5633c, 0xb5633c, 0x4a5a68, 0xd8d2c4, 0x33383a, 0x7a8f6a]); for (let i = 0, u = U(mix(.4, w - .5, R())); i < n; i++) { u += mix(.35, .55, R()) * (u > 0 ? -1 : 1); put('near', pick(R, ['potball', 'potflow', 'potgrass', 'potcone', 'potflow', 'trough']), u, vH + .1 - R() * .12, R() * 6, mix(.75, 1.25, R()), off(R, t, .14), .2); } }
  const odd = (p, name, tint, r = .3, where = 0) => { if (R() < p) { const u = U(mix(.5, w - .5, R())), v = where === 1 ? vH - .2 : where === 2 ? hg / 2 + mix(.3, .7, R()) : mix(hg + .4, max(hg + .5, f - .6), R()); if (f > .8) put('near', name, u, v, (where === 1 ? 0 : R() * 6.28) + (R() - .5) * .4, 1, tint, r); } }, green = o.rects.some(r => r.lawn || r.bed);
  if (green) { odd(.16, 'gnome', pick(R, [0xb3202a, 0x2b5f9e, 0x2f7a3c, 0xd9a21e, 0x7b3f8c]), .15, 2); odd(.09, 'gnomeF', pick(R, [0xb3202a, 0x2b5f9e, 0x2f7a3c]), .2); odd(.05, 'bath', 0xd2ccbe); odd(.03, 'well', 0xffffff, .4); odd(.035, 'mill', 0xffffff, .3); odd(.04, 'duck', 0xffffff, .2); odd(.04, 'barrow', off(R, 0x3f7a4c), .5); odd(.05, 'can', off(R, 0x4a7f58), .15); odd(.05, 'football', 0xffffff, .12); }
  if (R() < .045 && fb.h) for (const [a, b, t] of o.opens) if (t === 'path') for (const u of [a - .1, b + .1]) if (abs(u) < hw) o.near.push(['lion', u, .02, 0, .8, 0xd8d2c4, fb.h + .14]);
  odd(.08, 'bike', pick(R, [0x1b2a44, 0x8d1c1f, 0x2f6a5a, 0xb9bcc0, 0xd08a1e, 0xc2478a]), .5, 1); odd(.06, 'trike', pick(R, [0xc02a2a, 0xe0b020, 0x2f7ac0, 0xd85a9a]), .3); odd(.05, 'scooter', pick(R, [0xd85a9a, 0x2f7ac0, 0x3aa06a]), .2, 1); odd(.06, 'hose', off(R, 0x3f8a4c), .3, 1); odd(.06, 'bench2', off(R, pick(R, WOOD)), .7, 1); odd(.05, 'milk', 0xffffff, .12, 1); odd(.03, 'flamingo', 0xffffff, .2);
  if (R() < .055) put('near', 'bag', U(mix(.8, w - .8, R())), roomy ? mix(1, 1.6, R()) : -.75, R() * 6, 1, R() < .5 ? 0xd2b98a : 0x8f8a82, .5); if (R() < .022) put('near', R() < .6 ? 'sofa' : 'mattress', U(w * .5), R() < .6 || f < 3 ? -.7 : 1.4, mix(-.3, .3, R()), 1, off(R, pick(R, [0x7a5a44, 0x5f6b78, 0x8a2f3a, 0xb9a98a, 0x4a5a4a]), .1), .8); if (drive !== 2 && R() < .016 && f > 6 && w > 7) put('far', 'tramp', U(w - 2), f * .45, 0, 1, 0x2b3f6a, 1.3); if (R() < .03) put('near', 'tcone', U(w * R()), -.35, 0, 1, 0xffffff, .2, .01); if (kind === 'knocked' && R() < .6) put('near', 'rubble', U(opens.length ? min(w - .5, opens[0][1] + .4) : w / 2), .5, R() * 6, 1, off(R, 0xa8644c), .3);
  if (R() < .062) { const u = U(mix(.4, w - .4, R())); put('far', 'board' + floor(R() * 6), u, hg / 2 + .22, mix(-.2, .2, R()) + (R() < .6 ? PI / 2 : 0), 1, 0xffffff, .1, 0); }
  // weeds where wall meets pavement
  if (wear > .35 || kind === 'knocked') for (const [a, b] of o.segs) for (let u = a + R(); u < b; u += mix(.3, 2.2, R()) / (.4 + wear)) o.near.push(['weeds', u, -(hg / 2) - .075, R() * 6, mix(.5, 1.2, R()), off(R, 0x8fa054, .15), 0]);
  for (const r of o.rects) if (r.lawn || r.m === 'astro') o.lawns.push([r.u0, r.u1, r.v0, r.v1, r.m === 'astro' ? .3 : mix(.55, wear > .8 ? 4 : wear > .5 ? 1.8 : 1, R()), r.tint]);
  o.kind = kind; o.drive = drive; o.sig = [kind, fb.h.toFixed(2), fb.tint.toString(16), fb.brick[0], fb.brick[1].toString(16), fb.top, fb.cope[1].toString(16), fb.lean * 50 | 0, fb.hedge ? fb.hedge.h.toFixed(1) : '', o.sides[0].t, 'D' + drive, drive ? dm[0] + dm[1].toString(16) : '', pm[0] + pm[1].toString(16), rm[0] + rm[1].toString(16), o.cars.map(c => c[3] + c[4].toString(16)).join('+'), o.gate ? o.gate[0] : '', o.near.length, o.far.map(p => p[0]).join('.')].join('|');
  return o;
}

// ---- world lines: walls, fences, hedges and railings along a path
export function lineStyle(it) { const R = rnd(hash(it.s | 0, round(it.p[0]), round(it.p[1]))), home = { brick: pick(R, BRICK), cope: pick(R, COPE) }, t = it.t ?? it.k, k = it.as ?? (t === 'w' ? pick(R, ['flat', 'half', 'soldier', 'flat', 'stone', 'render', 'soldier']) : t === 'f' ? pick(R, ['panel', 'panel', 'panel', 'chainlink', 'picket', 'panel']) : t === 'h' ? pick(R, ['privet', 'privet', 'laurel', 'conifer']) : pick(R, ['iron', 'bow', 'palisade', 'iron'])), b = boundary(R, k === 'palisade' ? 'iron' : k, 'inter', home); if (k === 'palisade') { b.head = 'palisade'; b.tint = off(R, 0x9aa09c); } b.h = it.h || (t === 'w' ? round(mix(1.15, 2.1, R()) / .075) * .075 : t === 'f' ? (k === 'panel' ? mix(1.6, 1.85, R()) : k === 'chainlink' ? 1.5 : 1) : t === 'h' ? mix(1.2, 2.2, R()) : k === 'palisade' ? 2.1 : mix(1, 1.5, R())); b.lean *= .5; b.pier = t === 'w' && R() < .7; b.every = mix(2.6, 4.5, R()); b.line = 1; b.look = k; if (t === 'w') b.th = max(b.th, .215); return b; }
/** cut a path in pieces of about 22 m, each with its own place */
export function pieces(it) { const p = it.p, out = []; let run = [p[0], p[1]], L = 0; for (let i = 2; i + 1 < p.length; i += 2) { const ax = p[i - 2], az = p[i - 1], bx = p[i], bz = p[i + 1], D = hypot(bx - ax, bz - az), n = max(1, ceil(D / 22)); for (let j = 1; j <= n; j++) { const x = mix(ax, bx, j / n), z = mix(az, bz, j / n); run.push(x, z); L += D / n; if (L > 18) { out.push(run); run = [x, z]; L = 0; } } } if (run.length > 2) out.push(run); return out; }

// ---- what a bike must not go through: [x, z, r] rounds and [x1, z1, x2, z2] lines
const POST = { lamp: .12, stop: .1, signal: .12, post: .28, phone: .55, bin: .3, cabinet: .45, sign: .07, pole: .17, bollard: .1, grit: .45, camera: .12, plate: .35 };
/** the plots of one load that have a neighbour on the right: they leave that side to him */
export function neighbours(list) { const C = new Map(), key = (x, z) => floor(x / 2) * 100003 + floor(z / 2); for (const q of list) { const c = cos(q.yaw), s = sin(q.yaw), x = q.x - q.w / 2 * c, z = q.z + q.w / 2 * s, k = key(x, z); let l = C.get(k); if (!l) C.set(k, l = []); l.push(x, z, s, c); } return list.map(q => { const c = cos(q.yaw), s = sin(q.yaw), x = q.x + q.w / 2 * c, z = q.z - q.w / 2 * s; for (let i = -2; i <= 2; i += 2) for (let j = -2; j <= 2; j += 2) { const l = C.get(key(x + i, z + j)); if (l) for (let n = 0; n < l.length; n += 4) if (hypot(l[n] - x, l[n + 1] - z) < 1.2 && l[n + 2] * s + l[n + 3] * c > .7) return true; } return false; }); }
export function solids(items) {
  const out = [], plots = []; for (const it of items) if (it.kind === 'plot') plots.push(...halves(it)); const nb = neighbours(plots);
  plots.forEach((q, i) => { const o = plan(q, !nb[i]), W = (u, v) => [q.x + u * o.c - v * o.s, q.z - u * o.s - v * o.c], line = (a, b, c, d) => out.push([...W(a, b), ...W(c, d)]), hard = b => b.t !== 'none' && b.t !== 'shrubs'; if (hard(o.front) || o.steep) for (const [a, b] of o.segs) line(a, 0, b, 0); for (const b of o.sides) if (hard(b)) line(b.at * (o.w / 2 - .06), .1, b.at * (o.w / 2 - .06), o.f); for (const c of o.cars) for (const k of [-1.4, 0, 1.4]) out.push([...W(c[0], c[1] + k), .85]); for (const p of o.far) { if (/caravan|trailer|covercar|skip/.test(p[0])) for (const k of [-1.3, 0, 1.3]) out.push([...W(p[1], p[2] + k), .9]); else if (/cordy|dwarf|shrubL|acer/.test(p[0])) out.push([...W(p[1], p[2]), .3 * p[4]]); else if (p[0] === 'tramp') out.push([...W(p[1], p[2]), 1.2]); } });
  for (const it of items) { if (it.kind === 'line') for (let i = 0; i + 3 < it.p.length; i += 2) out.push([it.p[i], it.p[i + 1], it.p[i + 2], it.p[i + 3]]); else if (it.kind === 'car') { const s = sin(it.yaw), c = cos(it.yaw); for (const k of [-1.4, 0, 1.4]) out.push([it.x + s * k, it.z + c * k, .85]); } else if (it.kind === 'shelter' || it.kind === 'bench') { const s = sin(it.yaw), c = cos(it.yaw), l = it.kind === 'bench' ? .8 : 1.8, b = it.kind === 'bench' ? 0 : -.5; out.push([it.x + s * b - c * l, it.z + c * b + s * l, it.x + s * b + c * l, it.z + c * b - s * l]); } else if (POST[it.kind]) out.push([it.x, it.z, POST[it.kind]]); }
  return out;
}
