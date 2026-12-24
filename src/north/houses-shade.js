// How the houses are painted: one material for bricks, render, tiles, doors and windows. What a house looks like is read from its row in a data texture,
// so every house can differ without costing a draw call. Windows are holes to the eye: the ray is followed past the reveal and the glass into a room.
import { standIn, NOSTREET } from '../paint.js';
import * as THREE from 'three';
import { PHONE, thin } from '../slim.js';
import { SUNNY } from '../facade.js';
import { cityLight } from '../world.js';
import { random } from '../street.js';
export const ITEM = 20, ROW = 12, NUMBERS = ITEM * 4;                          // texels per house, houses per line, floats per house
const PI2 = Math.PI * 2, SCANS = ['red_brick_03', 'large_red_bricks', 'brick_wall_006', 'concrete_wall_008'];

/** Three bricks and a plaster, small: the kits share the graphics card. Also the mean colour of each, to tint them exactly. */
export async function scans(ctx) {
  const S = 512, n = SCANS.length, base = import.meta.env.BASE_URL + 'tex/', mean = [], lin = Float32Array.from({ length: 256 }, (_, i) => (i /= 255, i <= .04045 ? i / 12.92 : ((i + .055) / 1.055) ** 2.4));
  const stack = async (ext, colour) => {
    const pics = await Promise.all(SCANS.map(async f => createImageBitmap(await (await fetch(base + f + ext)).blob(), { colorSpaceConversion: 'none', resizeWidth: S, resizeHeight: S, resizeQuality: 'high' }))), c = new OffscreenCanvas(S, S * n), g = c.getContext('2d', { willReadFrequently: true }); pics.forEach((p, i) => { g.drawImage(p, 0, i * S); p.close(); }); const d = g.getImageData(0, 0, S, S * n).data;
    if (colour) for (let i = 0; i < n; i++) { const m = [0, 0, 0]; let k = 0; for (let j = i * S * S * 4; j < (i + 1) * S * S * 4; j += 164) { for (let q = 0; q < 3; q++) m[q] += lin[d[j + q]]; k++; } mean.push(new THREE.Vector3(...m.map(v => v / k))); }
    const t = new THREE.DataArrayTexture(new Uint8Array(d.buffer), S, S, n); t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = Math.min(8, ctx.renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t;
  };
  const [colour, normal] = await Promise.all([stack('.c.webp', true), stack('.n.webp', false)]); return { colour, normal, mean };
}

export const DOORS = 16, THINGS = 16;
/** One sheet: 16 front doors and 4 garage doors (red = how far it stands out, green = glass, blue = metal), things on window sills, figures, stained glass. */
export function sheet() {
  const c = new OffscreenCanvas(2048, 1024), g = c.getContext('2d'), R = random(77);
  const cell = (x, y, w, h, f) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); f(w, h); g.restore(); }, rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  const HI = 'rgb(150,0,0)', LO = 'rgb(70,0,0)', MID = 'rgb(128,0,0)';
  const panel = (x, y, w, h, r = 2) => { g.fillStyle = LO; rr(x, y, w, h, r); g.fill(); g.fillStyle = HI; rr(x + 3, y + 3, w - 6, h - 6, r); g.fill(); g.fillStyle = MID; rr(x + 8, y + 8, w - 16, h - 16, r); g.fill(); g.fillStyle = 'rgb(140,0,0)'; rr(x + 11, y + 11, w - 22, h - 22, r); g.fill(); };
  const glass = (path, k = 255) => { g.lineWidth = 5; g.strokeStyle = HI; path(); g.stroke(); g.fillStyle = `rgb(100,${k},0)`; path(); g.fill(); g.lineWidth = 1.5; g.strokeStyle = LO; path(); g.stroke(); };
  const pane = (x, y, w, h, k, r = 1) => glass(() => rr(x, y, w, h, r), k), bar = (x, y, w, h, r = 2) => { g.fillStyle = 'rgb(175,0,255)'; rr(x, y, w, h, r); g.fill(); }, lead = (a, b, d, e) => { g.strokeStyle = 'rgb(140,0,0)'; g.lineWidth = 3; g.beginPath(); g.moveTo(a, b); g.lineTo(d, e); g.stroke(); };
  const fit = { box: y => bar(52, y, 56, 11), knob: (x = 142, y = 165) => { g.fillStyle = 'rgb(200,0,255)'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); bar(x - 3, y - 26, 6, 11); }, lever: (x = 143, y = 158) => { bar(x - 5, y - 18, 10, 40); bar(x - 18, y, 20, 6); }, knock: y => { g.strokeStyle = 'rgb(200,0,255)'; g.lineWidth = 4; g.beginPath(); g.arc(80, y, 9, 0, 7); g.stroke(); } };
  const fan = (cx, cy, r) => { glass(() => { g.beginPath(); g.arc(cx, cy, r, Math.PI, 0); g.closePath(); }); for (let i = 1; i < 6; i++) lead(cx, cy, cx - Math.cos(i / 6 * Math.PI) * r, cy - Math.sin(i / 6 * Math.PI) * r); };
  const doors = [
    () => { glass(() => { g.beginPath(); g.moveTo(18, 150); g.lineTo(18, 48); g.arc(45, 48, 27, Math.PI, 0); g.lineTo(72, 150); g.closePath(); }, 200); glass(() => { g.beginPath(); g.moveTo(88, 150); g.lineTo(88, 48); g.arc(115, 48, 27, Math.PI, 0); g.lineTo(142, 150); g.closePath(); }, 200); panel(18, 196, 54, 106); panel(88, 196, 54, 106); fit.box(166); fit.knob(149, 180); },
    () => { panel(16, 18, 56, 128); panel(88, 18, 56, 128); panel(16, 192, 56, 110); panel(88, 192, 56, 110); fit.box(164); fit.knock(120); fit.knob(80, 185); },
    () => { for (let i = 0; i < 3; i++) pane(18 + i * 43, 22, 38, 72, 170); for (let i = 0; i < 3; i++) panel(18 + i * 43, 136, 38, 166); fit.box(110); fit.knob(); },
    () => { glass(() => { g.beginPath(); g.ellipse(80, 92, 38, 66, 0, 0, 7); }, 160); for (const x of [58, 80, 102]) lead(x, 26, x, 158); lead(40, 92, 120, 92); panel(18, 200, 124, 100); fit.box(178); fit.knob(); },
    () => { pane(18, 20, 124, 128, 150); for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI; lead(80, 148, 80 - Math.cos(a) * 140, 148 - Math.sin(a) * 140); } g.save(); rr(18, 20, 124, 128, 1); g.clip(); g.strokeStyle = 'rgb(140,0,0)'; g.lineWidth = 3; g.beginPath(); g.arc(80, 148, 34, Math.PI, 0); g.stroke(); g.restore(); panel(18, 186, 56, 116); panel(86, 186, 56, 116); fit.box(162); fit.knob(); },
    () => { fan(80, 78, 58); panel(22, 104, 52, 80, 3); panel(86, 104, 52, 80, 3); panel(22, 204, 52, 98, 3); panel(86, 204, 52, 98, 3); fit.lever(); fit.box(88); },
    () => { pane(26, 26, 48, 190, 220, 14); pane(86, 26, 48, 190, 220, 14); panel(26, 236, 108, 66, 3); fit.lever(148); fit.box(222); },
    () => { for (const [y, h] of [[18, 44], [76, 104], [196, 106]]) { panel(18, y, 56, h); panel(86, y, 56, h); } fit.box(182); fit.knock(66); fit.knob(149, 188); },
    () => { g.fillStyle = LO; for (let i = 1; i < 7; i++) g.fillRect(i * 23 - 2, 0, 3, 320); pane(52, 40, 56, 56, 200); lead(80, 40, 80, 96); lead(52, 68, 108, 68); bar(0, 60, 40, 8); bar(0, 250, 40, 8); fit.box(150); fit.knob(146, 160); },
    () => { for (let i = 0; i < 3; i++) pane(60, 38 + i * 76, 40, 40, 255); bar(140, 110, 7, 120, 3); g.fillStyle = LO; for (let i = 0; i < 4; i++) g.fillRect(0, 74 + i * 76, 160, 1.5); fit.box(262); },
    () => { pane(26, 26, 26, 268, 255); bar(128, 70, 8, 190, 4); g.fillStyle = LO; for (let i = 1; i < 6; i++) g.fillRect(60, i * 54, 100, 2); },
    () => { for (let i = 0; i < 4; i++) pane(34, 36 + i * 48, 92, 18, 255); fit.lever(); fit.box(240); },
    () => { for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) pane(17 + i * 43, 17 + j * 58, 39, 53, 230); fit.lever(150); },
    () => { glass(() => { g.beginPath(); g.moveTo(80, 44); g.lineTo(110, 92); g.lineTo(80, 140); g.lineTo(50, 92); g.closePath(); }, 220); panel(18, 206, 56, 96); panel(86, 206, 56, 96); fit.box(178); fit.lever(); },
    () => { g.fillStyle = LO; for (let i = 1; i < 6; i++) g.fillRect(i * 27 - 2, 0, 4, 320); pane(37, 26, 86, 74, 150); for (let i = 1; i < 4; i++) lead(37 + i * 21, 26, 37 + i * 21, 100); lead(37, 63, 123, 63); fit.knob(148, 170); fit.box(180); },
    () => { pane(108, 30, 22, 120, 255); g.strokeStyle = 'rgb(140,60,0)'; g.lineWidth = 1; for (let i = 0; i < 12; i++) { g.beginPath(); g.moveTo(108, 34 + i * 10); g.lineTo(130, 34 + i * 10); g.stroke(); } fit.lever(142, 170); fit.box(190); }];
  doors.forEach((f, i) => cell(i % 8 * 160, (i >> 3) * 320, 160, 320, () => { g.fillStyle = MID; g.fillRect(0, 0, 160, 320); f(); }));
  [(w, h) => { for (let i = 0; i < 24; i++) { g.fillStyle = i % 2 ? HI : LO; g.fillRect(i * 16, 0, 16, h); } g.fillStyle = MID; g.fillRect(0, 0, w, 14); g.fillRect(0, h - 14, w, 14); g.fillRect(0, h * .5 - 7, w, 14); bar(w / 2 - 14, h * .72, 28, 9); },
    (w, h) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) panel(10 + j * 93, 8 + i * 78, 85, 68); bar(w / 2 - 14, h * .8, 28, 9); },
    (w, h) => { g.fillStyle = LO; for (let i = 0; i < 17; i++) g.fillRect(i * 24, 0, 3, h); g.fillRect(w / 2 - 3, 0, 6, h); for (const x of [22, 112, 212, 302]) pane(x, 24, 60, 62, 220); bar(w / 2 - 30, h * .5, 12, 26); for (const y of [20, h - 60]) { bar(0, y + 30, 70, 9); bar(w - 70, y + 30, 70, 9); } },
    (w, h) => { for (let i = 0; i < 20; i++) { const q = g.createLinearGradient(0, i * 16, 0, i * 16 + 16); q.addColorStop(0, LO); q.addColorStop(.3, HI); q.addColorStop(1, MID); g.fillStyle = q; g.fillRect(0, i * 16, w, 16); } bar(w / 2 - 22, h - 28, 44, 8); }].forEach((f, i) => cell(1280 + i % 2 * 384, (i >> 1) * 320, 384, 320, (w, h) => { g.fillStyle = MID; g.fillRect(0, 0, w, h); f(w, h); }));
  // things on the sill: 128 x 192 for .4 x .6 m
  const pot = (col, w = 44, h = 34) => { g.fillStyle = col; g.beginPath(); g.moveTo(64 - w / 2, 192 - h); g.lineTo(64 + w / 2, 192 - h); g.lineTo(64 + w * .38, 192); g.lineTo(64 - w * .38, 192); g.fill(); g.fillRect(64 - w / 2 - 3, 192 - h - 6, w + 6, 8); }, leaves = (n, f, cols) => { for (let i = 0; i < n; i++) { const [x, y, a, l, b] = f(i / n); g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = cols[i % cols.length]; g.beginPath(); g.ellipse(0, -l / 2, b, l / 2, 0, 0, 7); g.fill(); g.restore(); } }, GR = ['#4c7a34', '#3a6329', '#5f9142', '#2f5424'];
  const things = [
    () => { leaves(26, t => [64, 156, (t - .5) * 2.6, 60 + R() * 60, 7], GR); pot('#b5653f'); }, () => { leaves(12, t => [64, 158, (t - .5) * .9, 90 + R() * 50, 6], ['#5d8a4a', '#87a860', '#46713a']); pot('#e8e6e0'); },
    () => { g.strokeStyle = '#4c7a34'; g.lineWidth = 3; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(64, 156); g.quadraticCurveTo(64 + s * 8, 70, 64 + s * 30, 44); g.stroke(); } g.fillStyle = '#e48fb4'; for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(34 + (i % 5) * 15, 38 + (i * 13) % 34, 9, 7, i, 0, 7); g.fill(); } leaves(5, t => [64, 158, (t - .5) * 3, 44, 9], GR); pot('#f1f0ea', 38); },
    () => { g.fillStyle = '#d9c9a4'; g.beginPath(); g.moveTo(40, 60); g.lineTo(88, 60); g.lineTo(104, 116); g.lineTo(24, 116); g.fill(); g.fillStyle = '#8a7552'; g.fillRect(60, 116, 8, 60); g.beginPath(); g.ellipse(64, 182, 26, 10, 0, 0, 7); g.fill(); },
    () => { g.fillStyle = '#2a2623'; g.beginPath(); g.ellipse(64, 150, 27, 42, 0, 0, 7); g.fill(); g.beginPath(); g.arc(64, 98, 20, 0, 7); g.fill(); g.beginPath(); g.moveTo(46, 90); g.lineTo(48, 66); g.lineTo(62, 82); g.moveTo(82, 90); g.lineTo(80, 66); g.lineTo(66, 82); g.fill(); g.lineWidth = 9; g.strokeStyle = '#2a2623'; g.beginPath(); g.moveTo(88, 178); g.quadraticCurveTo(118, 176, 108, 140); g.stroke(); g.fillStyle = '#c9d86a'; g.fillRect(55, 94, 5, 4); g.fillRect(68, 94, 5, 4); },
    () => { g.fillStyle = '#3f6b8f'; g.beginPath(); g.ellipse(64, 150, 26, 40, 0, 0, 7); g.fill(); g.fillRect(54, 96, 20, 24); leaves(9, t => [64, 104, (t - .5) * 1.6, 56, 4], GR); g.fillStyle = '#e8c53c'; for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(28 + i * 12, 46 + (i * 29) % 26, 10, 0, 7); g.fill(); } },
    () => { g.fillStyle = '#6a4a30'; g.fillRect(16, 92, 96, 100); g.fillStyle = '#cfe0e6'; g.fillRect(24, 100, 80, 84); g.fillStyle = '#d2a98a'; g.beginPath(); g.arc(50, 142, 12, 0, 7); g.arc(80, 138, 12, 0, 7); g.fill(); g.fillStyle = '#7a3b48'; g.fillRect(36, 154, 28, 30); g.fillStyle = '#35506b'; g.fillRect(66, 150, 28, 34); },
    () => { g.fillStyle = '#a9764a'; g.beginPath(); g.ellipse(64, 154, 30, 36, 0, 0, 7); g.arc(64, 104, 23, 0, 7); g.arc(44, 86, 9, 0, 7); g.arc(84, 86, 9, 0, 7); g.fill(); g.fillStyle = '#d9b48b'; g.beginPath(); g.ellipse(64, 112, 11, 8, 0, 0, 7); g.fill(); g.fillStyle = '#1c1411'; g.fillRect(54, 98, 5, 5); g.fillRect(70, 98, 5, 5); g.fillRect(61, 107, 6, 5); },
    () => { leaves(30, t => [20 + 88 * t, 172, (R() - .5) * .9, 50 + R() * 40, 5], GR); g.fillStyle = '#c33a4a'; for (let i = 0; i < 14; i++) { g.beginPath(); g.arc(12 + R() * 104, 100 + R() * 50, 6, 0, 7); g.fill(); } g.fillStyle = '#7a4f35'; g.fillRect(6, 166, 116, 26); },
    () => { g.fillStyle = '#c9a24a'; g.fillRect(58, 70, 12, 110); g.fillRect(36, 180, 56, 12); g.beginPath(); g.arc(64, 60, 24, 0, 7); g.fill(); g.fillStyle = '#f2eee0'; g.beginPath(); g.arc(64, 60, 18, 0, 7); g.fill(); g.fillStyle = '#222'; g.fillRect(63, 46, 2, 15); g.fillRect(63, 59, 11, 2); },
    () => { for (let i = 0; i < 7; i++) { const h = [60, 84, 72, 90, 66, 80, 70][i]; g.fillStyle = ['#7d2f2b', '#2f4f6a', '#caa14a', '#3d5b3b', '#8a8278', '#5a2f55', '#b85a35'][i]; g.fillRect(10 + i * 15, 192 - h, 14, h); } },
    () => { g.strokeStyle = '#d8d2c0'; g.lineWidth = 7; g.beginPath(); g.moveTo(24, 184); g.lineTo(64, 90); g.lineTo(104, 184); g.stroke(); g.fillStyle = '#d8d2c0'; g.fillRect(14, 182, 100, 10); g.fillStyle = '#f6d78a'; for (let i = 0; i < 7; i++) { const t = i / 6; g.fillRect(22 + t * 80, 170 - Math.sin(t * Math.PI) * 88, 5, 13); } },
    // stickers and notices, stuck on the glass
    () => { g.fillStyle = '#f4d228'; g.beginPath(); g.arc(64, 96, 44, 0, 7); g.fill(); g.fillStyle = '#1b1b1b'; g.font = '700 17px Arial'; g.textAlign = 'center'; ['NO COLD', 'CALLERS', 'ta very much'].forEach((t, i) => g.fillText(t, 64, 82 + i * 20, 76)); },
    () => { g.fillStyle = '#f7f5ee'; g.fillRect(16, 34, 96, 134); g.fillStyle = '#1f5a3a'; g.fillRect(16, 34, 96, 34); g.fillStyle = '#fff'; g.font = '700 18px Arial'; g.textAlign = 'center'; g.fillText('SCHOOL', 64, 57); g.fillStyle = '#1f2a33'; g.font = '700 21px Arial'; ['SUMMER', 'FETE', 'SAT 2PM'].forEach((t, i) => g.fillText(t, 64, 96 + i * 26, 88)); },
    () => { const C = ['#e0483a', '#ee9a2e', '#f1d53a', '#53a659', '#3c79b8', '#7a4d9c']; C.forEach((k, i) => { g.strokeStyle = k; g.lineWidth = 9; g.beginPath(); g.arc(64, 140, 58 - i * 8, Math.PI, 0); g.stroke(); }); },
    () => { g.fillStyle = '#1d4c8c'; g.fillRect(20, 60, 88, 70); g.fillStyle = '#fff'; g.font = '700 15px Arial'; g.textAlign = 'center'; ['NEIGHBOUR', 'HOOD', 'WATCH IT'].forEach((t, i) => g.fillText(t, 64, 84 + i * 19, 80)); }];
  things.forEach((f, i) => cell(i * 128, 640, 128, 192, f));
  for (let i = 0; i < 10; i++) cell(i * 64, 832, 64, 96, (w, h) => { g.fillStyle = '#fff'; g.font = '700 92px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i, w / 2, h / 2 + 4); });
  const SG = ['#a8322c', '#d9a52e', '#3e7a4a', '#2f5f9a', '#c9d8c4', '#e6dcb8', '#b9667c'];
  const st = [() => { for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI, b = (i + 1) / 9 * Math.PI; g.fillStyle = SG[i % 2 ? 1 : 5]; g.beginPath(); g.moveTo(96, 192); g.lineTo(96 - Math.cos(a) * 240, 192 - Math.sin(a) * 240); g.lineTo(96 - Math.cos(b) * 240, 192 - Math.sin(b) * 240); g.fill(); g.stroke(); } g.fillStyle = SG[0]; g.beginPath(); g.arc(96, 192, 44, 0, 7); g.fill(); g.stroke(); },
    () => { g.fillStyle = SG[2]; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(96 + s * 34, 140, 14, 40, s * .7, 0, 7); g.fill(); g.stroke(); } g.fillStyle = SG[0]; g.beginPath(); g.moveTo(96, 40); g.quadraticCurveTo(136, 70, 118, 116); g.lineTo(74, 116); g.quadraticCurveTo(56, 70, 96, 40); g.fill(); g.stroke(); g.beginPath(); g.moveTo(96, 116); g.lineTo(96, 192); g.stroke(); },
    () => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = SG[(i * 3 + j * 5) % 7]; if ((i + j) % 2) { g.beginPath(); g.moveTo(i * 48 + 24, j * 48 + 4); g.lineTo(i * 48 + 44, j * 48 + 24); g.lineTo(i * 48 + 24, j * 48 + 44); g.lineTo(i * 48 + 4, j * 48 + 24); g.closePath(); g.fill(); g.stroke(); } } },
    () => { g.fillStyle = SG[3]; g.fillRect(0, 130, 192, 62); g.fillStyle = SG[1]; g.beginPath(); g.arc(140, 60, 28, 0, 7); g.fill(); g.stroke(); g.fillStyle = SG[5]; g.beginPath(); g.moveTo(88, 26); g.lineTo(88, 128); g.lineTo(28, 128); g.closePath(); g.fill(); g.stroke(); g.fillStyle = SG[0]; g.beginPath(); g.moveTo(20, 134); g.lineTo(130, 134); g.lineTo(108, 160); g.lineTo(44, 160); g.closePath(); g.fill(); g.stroke(); }];
  st.forEach((f, i) => cell(1280 + i * 192, 832, 192, 192, () => { g.fillStyle = '#c4cfc2'; g.fillRect(0, 0, 192, 192); g.strokeStyle = '#23262a'; g.lineWidth = 5; f(); }));
  const t = new THREE.CanvasTexture(thin(c)); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t;
}

const VERT = /* glsl */`
attribute vec4 aK, aM, aU; uniform highp sampler2D uD;
flat varying ivec4 vM; flat varying ivec2 vB; flat varying vec4 vF; varying vec3 vP, vN, vR; varying vec4 vU;
`, PLACE = /* glsl */`
int iid = int(getIndirectIndex(gl_DrawID) + .5); ivec2 dat = ivec2((iid % ${ROW}) * ${ITEM}, iid / ${ROW}); vec4 grow = texelFetch(uD, dat, 0) * 2.; int hs = int(aM.z), slot = hs & 15; hs >>= 4;
vec4 opt = texelFetch(uD, dat + ivec2(1, 0), 0); float pack_ = hs == 0 ? (slot < 5 ? opt.x : opt.y) : (slot < 5 ? opt.z : opt.w); bool gone = ((int(aM.w) >> ((int(pack_) >> (4 * (slot % 5))) & 15)) & 1) == 0;
vec4 more = texelFetch(uD, dat + ivec2(2, 0), 0); vec3 transformed = position + vec3(aK.x * grow.x, aK.z * grow.z + aK.w * grow.w, aK.y * grow.y); transformed.x *= more.x;
`, SHOW = /* glsl */`
vP = transformed; vN = normal.xyz; vN.x *= more.x; vU = aU; vM = ivec4(int(aM.x), int(aM.y), hs, 0); vB = dat; mat4 mv = modelViewMatrix * batchingMatrix; vec3 eye = -(mv[3].xyz * mat3(mv)); vR = transformed - eye;
{ vec3 T = normalize(vec3(normal.z, 0., -normal.x) + vec3(1e-6, 0., 0.)); T.x *= more.x; vec3 o = vP - T * aU.x; o.y -= aU.y; int role = vM.y & 15; if (role == 1 || role == 8 || role == 9) o.xz = vec2(float(hs)); vec3 k = floor(o * 3.7 + .377); vF = vec4(batchingMatrix[0][0], batchingMatrix[2][0], fract(sin(dot(k, vec3(12.9, 78.2, 37.7)) + more.w * 19.) * 4375.5), more.x); }
bool hole_ = vM.x == 4 || vM.x == 5 || vM.x > 9; if (vM.x < 3 || hole_) { if (dot(vN, vR) > 0.) gone = true; }                       // walls that look away need no paint
if (hole_) { float d = length(vR); transformed -= vR / d * (.012 + d * d * 5e-6); }   // windows lie on their wall: pulled a hair towards the eye
`;

const PARS = /* glsl */`
precision highp sampler2DArray; uniform sampler2DArray uWall, uNorm; uniform vec3 uAvg[4], uSun; uniform highp sampler2D uD; uniform sampler2D uPic;
flat varying ivec4 vM; flat varying ivec2 vB; flat varying vec4 vF; varying vec3 vP, vN, vR; varying vec4 vU;
vec3 gC, gN, gE, gSpec, T, B, N, sl; float gR, gM, gS, gA, gRf, gNear; vec2 gx, gy; float pm, seed; vec4 st7;
#define HH(i) texelFetch(uD, ivec2(vB.x + 4 + 8 * vM.z + (i), vB.y), 0)
float h1(float p) { p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float ln(float d, float w, float p) { return min(clamp(.5 - (abs(d) - w) / p, 0., 1.), min(1., 2. * w / p)); }
float ed(float d, float p) { return clamp(.5 - d / p, 0., 1.); }
// a scan with its own light and dark patches taken out: over a whole gable their repeat would show as stripes
vec3 scan(int l, vec2 p, vec2 size, out vec2 n) { vec2 k = vec2(1., -1.) / size; vec3 q = vec3(p * k, float(l)); n = textureGrad(uNorm, q, gx * k, gy * k).xy * 2. - 1.; return min(textureGrad(uWall, q, gx * k, gy * k).rgb / max(mix(uAvg[l], textureLod(uWall, q, 6.).rgb, .85), vec3(.01)), vec3(2.6)); }
const vec2 LAID[3] = vec2[3](vec2(1.125, 1.05), vec2(1.012, .9), vec2(2.4, 2.925));     // metres per scan: courses of 75 mm, bricks of 225
float grain(vec2 p) { vec2 k = vec2(1., -1.) / 1.7; return clamp((textureGrad(uWall, vec3(p * k, 3.), gx * k, gy * k).g / uAvg[3].g - 1.) * 2.2 + .5, 0., 1.); }
vec4 pic(vec2 at, vec2 size, vec2 uv, float perM) { return textureLod(uPic, (at + 1.5 + clamp(uv, 0., 1.) * (size - 3.)) / vec2(2048., 1024.), log2(max(pm * perM${PHONE ? ' * .5' : ''}, 1.))); }
vec3 sq(vec3 c) { return c * c * (c * .3 + .7); }

// rows of tiles or slates: q in metres, s = size of the part you see. Returns a tint; n = lean of each tile
float tiles(vec2 q, vec2 s, float half_, float var, out vec2 n, out float id) {
  float r = floor(q.y / s.y), u = q.x / s.x + mod(r, 2.) * half_, near = smoothstep(.75, .22, pm / s.y); vec2 f = vec2(fract(u), fract(q.y / s.y)); id = h2(vec2(floor(u) + 7., r + seed * 511.));
  gNear = near; float side = ln(min(f.x, 1. - f.x) * s.x, .003, pm), butt = smoothstep(.16, 0., 1. - f.y) + .8 * ln(f.y * s.y, .004, pm); n = vec2(id - .5, fract(id * 7.3) - .5) * .22 * near + vec2(0., -.1);
  return (1. + (id - .5) * var * mix(.25, 1., near)) * (1. - near * (.4 * side + .42 * butt));
}
/** a wall of any sort. t = colour and kind */
void wall(vec4 t, vec2 q, float eav) {
  int k = int(t.w + .5); vec3 c = t.rgb; vec2 nn = vec2(0.); float fine = grain(q), big = vn(q * .23 + seed * 91.), mid = vn(q * vec2(1.9, .55) + seed * 37.), y = vP.y, near = smoothstep(.05, .012, pm); bool band = k > 11 && k < 15; if (band) k -= 12; gR = .88; vec2 o = q + vec2(seed * 13.7, 0.);
  if (k < 3) { vec3 s = scan(k, o, LAID[k], nn); float mo = smoothstep(1.12, 1.55, s.b / max(s.r, .02)) * (k == 1 ? .7 : .85), g = dot(s, vec3(.333)); vec3 joint = mix(vec3(.27, .245, .205), vec3(.15, .13, .115), step(.55, fract(seed * 7.7))) * (.55 + .4 * g); c = mix(c * mix(vec3(g), s, .8), joint, mix(.17, mo, smoothstep(.05, .012, pm))); c *= .86 + .28 * vn(q * vec2(.9, .7) + seed * 53.); nn *= .9;
    if (band) { float b = fract((y - .32) / 1.2), w = pm / 1.2; float cream = ed(abs(b - .5) - .062, w), blue = ed(abs(abs(b - .5) - .094) - .031, w); c = mix(c, st7.rgb * (.55 + .45 * s.g), cream); c = mix(c, vec3(.07, .07, .085) * s, blue * .85); } }
  else if (k == 3) { vec3 s = scan(0, o, LAID[0], nn); c *= (.9 + .1 * fine) * mix(1., clamp(s.g, .55, 1.1), .25); nn *= .62; gR = .7; }
  else if (k == 4) { vec2 m; scan(3, o, vec2(2.7), m); nn = m * .5; c *= .93 + .1 * fine; }
  else if (k == 5) { vec2 p = q * 62.; float a = vn(p), b = vn(p + vec2(.5, 0.)), d = vn(p + vec2(0., .5)), nr = smoothstep(.013, .004, pm); c *= mix(.92, .68 + .48 * a, nr); nn = vec2(a - b, a - d) * 1.4 * nr; gR = .95; }
  else if (k == 6 || k == 7) { float id, v; vec2 s = vec2(.168, .102); v = tiles(q, s, .5, .5, nn, id); if (k == 7) { float r = floor(q.y / s.y), u = fract(q.x / s.x + mod(r, 2.) * .5) - .5, f = fract(q.y / s.y); float cut = ed((sqrt(max(.25 - u * u, 0.)) * 1.2 - .6 + f) * -s.y + .012, pm); v *= 1. - .3 * (1. - cut) * step(f, .5) * near; } c *= v * mix(vec3(1.), vec3(1.12, .96, .86), fract(id * 5.7) * .8 * gNear); gR = .8; }
  else if (k == 8) { float f = fract(q.y / .15), s = pm / .15; c *= 1. - .5 * ln(f, .05, s) - .18 * smoothstep(.8, 1., f) * near; nn.y = -.22 * near; c *= .96 + .06 * fine; gR = .5; }
  else if (k == 9) { vec2 m; float w = .058, u = abs(fract(q.x / .6 + .5) - .5) * .6, v = abs(fract((y - 1.32) / 1.22 + .5) - .5) * 1.22; vec2 ce = floor(vec2(q.x / .6, (y - 1.32) / 1.22)), fr_ = fract(vec2(q.x / .6, (y - 1.32) / 1.22)); float di = h2(ce + seed * 31.) < .15 ? abs(fr_.x - (h2(ce + 3.) < .5 ? fr_.y : 1. - fr_.y)) * .5 : 9.; float d = min(min(u, v), di) - w, tb = ed(d, pm); scan(3, o, vec2(2.7), m); c *= .92 + .1 * fine; c *= 1. - .3 * smoothstep(.03, 0., d) * (1. - tb); vec3 tc = HH(6).rgb; tc = max(tc.r, max(tc.g, tc.b)) > .3 ? vec3(.035, .028, .024) : tc; c = mix(c, tc * (.7 + .6 * vn(q * vec2(9., 3.))), tb); nn = m * .3; gR = mix(.9, .65, tb); }
  else if (k == 10) { vec2 f = abs(fract(q / vec2(1.2, 1.3)) - .5) * vec2(1.2, 1.3); float j = max(ln(.6 - f.x, .006, pm), ln(.65 - f.y, .006, pm)); vec2 m; vec3 s = scan(3, o, vec2(2.7), m); c *= mix(vec3(1.), s, .6) * (1. - .4 * j) * (.95 + .1 * h2(floor(q / vec2(1.2, 1.3)))); nn = m; }
  else if (k == 11) { float r = floor(q.y / .16), l = .26 + .2 * h1(r + 3.), u = q.x / l + h1(r) * 5.; vec2 f = abs(vec2(fract(u), fract(q.y / .16)) - .5); float id = h2(vec2(floor(u), r)), j = max(ln((.5 - f.x) * l, .008, pm), ln((.5 - f.y) * .16, .008, pm)); vec3 hue = id < .3 ? vec3(1.1, 1., .82) : id < .6 ? vec3(.85, .85, .84) : id < .85 ? vec3(1.05, .9, .78) : vec3(.72, .7, .7); c *= hue * (.7 + .5 * vn(q * 14. + id * 9.)) * (1. - .35 * j); nn = (vec2(vn(q * 16.), vn(q * 16. + 9.)) - .5) * .9 * near; }
  float drip = vn(vec2(q.x * 5.3, y * .32) + seed * 11.); c *= mix(1.05, mix(.72, .94, mid), smoothstep(.35, .85, big) * .5) * (1. - .14 * smoothstep(.55, .95, drip)); c *= 1. - .3 * smoothstep(.55, 0., y) * (.4 + .6 * mid); if (k > 2 && k < 6) c *= mix(vec3(1.), vec3(.74, .78, .68), smoothstep(.45 + .4 * mid, .0, y) * .7);
  float up = max(texelFetch(uD, ivec2(vB.x + 3, vB.y), 0).x - y, 0.); gA = 1. - .42 * eav * exp(-up * 3.2); c *= 1. - .12 * eav * exp(-up * 2.) * drip;
  gC = c; gN = vec3(nn * .85, 1.);
}
void roof() {
  vec4 t = HH(5); float k = floor(t.w), moss = fract(t.w); vec3 c = t.rgb; vec2 nn; float id;
  if (vM.y == 1) { N = normalize(vN); vec3 a = abs(N.x) > .3 ? vec3(0., 0., 1.) : vec3(1., 0., 0.); float u = dot(vP, a) / .32, j = ln(fract(u) - .5, .03, pm / .32); gC = c * (.95 + .2 * (h1(floor(u + .5) + seed * 77.) - .5)) * (1. - .5 * j); gC = mix(gC, vec3(.5, .47, .42) * .55, j * .4); gR = .85; gN = vec3(0., 0., 1.); return; }
  N = normalize(cross(dFdx(vP), dFdy(vP))); if (N.y < 0.) N = -N; T = normalize(vec3(N.z, 0., -N.x) + vec3(1e-6, 0., 0.)); B = cross(N, T); vec2 q = vec2(dot(vP, T), dot(vP, B)); gx = dFdx(q); gy = dFdy(q); pm = max(length(gx), length(gy)) * .8 + .0005; float v, near = smoothstep(.2, .05, pm), fine = grain(q), big = vn(q * .35 + seed * 40.), mid = vn(q * vec2(2.3, 1.1) + seed * 9.);
  if (k < .5) { v = tiles(q, vec2(.255, .2), .5, .34, nn, id); c *= mix(vec3(1.), mix(vec3(1.1, .98, 1.02), vec3(.9, 1., 1.02), fract(id * 9.1)), .6 * gNear); gR = .62; }
  else if (k < 1.5) { v = tiles(q, vec2(.168, .102), .5, .6, nn, id); c *= mix(vec3(1.), vec3(1.1, .96, .88), fract(id * 5.7) * gNear); gR = .84; }
  else if (k < 2.5) { v = tiles(q, vec2(.3, .32), 0., .14, nn, id); float w = q.x / .15 * 6.2832; nn.x += cos(w) * .75 * near; v *= mix(1., .82 + .2 * sin(w), near); gR = .85; }
  else if (k < 3.5) { v = tiles(q, vec2(.33, .345), .5, .2, nn, id); gR = .84; }
  else { v = tiles(q, vec2(.6, .255), .5, .16, nn, id); gR = .55; }
  c *= v * (.86 + .22 * fine) * mix(1.06, .8, big * mid * 1.6);
  float wz = -vF.y * N.x + vF.x * N.z, m = moss * (.75 + .6 * smoothstep(.3, -.5, wz)); float g = smoothstep(1. - m * .75, 1.3 - m * .3, mid * .45 + vn(q * 7.) * .3 + vn(q * 23.) * .25 * near + big * .35); c = mix(c, vec3(.075, .08, .04) * (.6 + .9 * vn(q * 31.)), g * .62); float li = smoothstep(.72, .86, vn(q * 26. + 50.)) * smoothstep(.4, .7, vn(q * 2.1 + 9.)); c = mix(c, vec3(.36, .36, .3), li * .3 * smoothstep(.03, .008, pm)); gR = mix(gR, .95, g);
  gC = c; gN = vec3(nn, 1.); gA = 1.;
}
void paint() {
  int t = vM.y; vec3 c; gR = .45; gM = 0.; vec2 q = vec2(vP.x + vP.z, vP.y); float mid = vn(q * vec2(3., 1.3) + seed * 20.), hs = float(vM.z) * 7.1;
  if (t == 0) c = HH(6).rgb; else if (t == 1) { float p = HH(6).w; c = p < .5 ? vec3(.02) : p < 1.5 ? vec3(.72) : p < 2.5 ? vec3(.16, .165, .17) : vec3(.075, .045, .03); gR = .4; } else if (t == 2) { c = st7.rgb * (.85 + .2 * grain(vP.xy + vP.zz)); gR = .85; } else if (t == 3) { c = HH(3).rgb; gR = .3; } else if (t == 4) c = vec3(.76, .76, .74); else if (t == 5) { c = vec3(.19, .2, .215); gR = .55; }
  else if (t == 6) { c = vec3(.42, .17, .085) * (.7 + .5 * mid); gR = .85; } else if (t == 7) { c = vec3(.52, .4, .24) * (.7 + .5 * mid); gR = .8; } else if (t == 8) { c = vec3(.05, .052, .055); gR = .5; } else if (t == 9) { float a = h1(seed * 531. + hs); c = a < .3 ? vec3(.8) : a < .5 ? vec3(.75, .55, .03) : a < .7 ? vec3(.03, .09, .4) : a < .85 ? vec3(.55, .02, .02) : vec3(.02, .3, .12); gR = .35; }
  else if (t == 10) { c = vec3(.36, .35, .325) * (.75 + .4 * grain(vP.xz)); gR = .92; } else if (t == 11) c = vec3(.02); else if (t == 12) { c = vec3(.42, .43, .44); gM = .6; gR = .4; } else if (t == 13) c = HH(4).rgb; else if (t == 14) { c = vec3(.21, .12, .062) * (.7 + .5 * mid); gR = .7; }
  else { float a = vn(q * 28.), b = vn(q * 19. + 7.); c = mix(vec3(.03, .075, .015), vec3(.1, .2, .04), a); c = b > .66 ? mix(vec3(.55, .05, .12), vec3(.7, .5, .55), h1(seed * 91.)) : c; gR = .9; }
  if (t < 6 || t == 13) c *= 1. - .2 * smoothstep(.45, .95, mid); gC = c; gN = vec3(0., 0., 1.);
}
// what stands across the road, seen in the glass: a row of roofs and hedges at 22 m
vec4 across(vec3 r) { float h = length(r.xz), t = 22. / max(h, .05), y = vP.y + r.y * t, u = atan(r.x, r.z) * 22. + seed * 90., pl = floor(u / 8.), w = fract(u / 8.), roof_ = 5.2 + 2.6 * min(1., 3.2 * min(w, 1. - w)) + h1(pl) * .8, soft = .1 + pm * 6.; vec3 c = y > 5.2 ? vec3(.13, .1, .09) : mix(vec3(.24, .13, .09), vec3(.42, .39, .34), step(.6, h1(pl + 3.))); float win = step(abs(fract(w * 3.) - .5), .28) * step(abs(fract(y / 2.6) - .55), .24) * step(y, 5.); c = mix(c, vec3(.1, .12, .14), win * .8); float tree = vn(vec2(u * .8, y * .8)); c = mix(c, vec3(.05, .08, .025), step(y, 1.4 + tree * 1.2 + 4. * step(.8, h1(pl * 1.7)) * tree)); c = mix(c, vec3(.2, .2, .19), step(y, .25)); return vec4(c * 1.3, 1. - smoothstep(roof_ - soft, roof_ + soft, y)); }

float open(vec2 p, vec2 S, float rise) { float d = max(abs(p.x - S.x * .5) - S.x * .5, -p.y); if (rise > .01) { float r = (S.x * S.x * .25 + rise * rise) / (2. * rise), cy = S.y - r; if (p.y > cy) d = max(d, length(p - vec2(S.x * .5, cy)) - r); } else d = max(d, p.y - S.y); return d; }
/** follow the ray into the hole: how deep it lands, and on which side */
float trace(vec2 p, vec2 e, vec2 S, float rise, float D, out vec3 n) {
  float t = D; n = vec3(0., 0., 1.); float tx = ((e.x > 0. ? S.x : 0.) - p.x) / (abs(e.x) < 1e-4 ? 1e-4 : e.x); if (tx < t) { t = max(tx, 0.); n = vec3(-sign(e.x), 0., 0.); }
  if (e.y < -1e-4) { float ty = -p.y / e.y; if (ty < t) { t = max(ty, 0.); n = vec3(0., 1., 0.); } } else if (rise > .01) { float r = (S.x * S.x * .25 + rise * rise) / (2. * rise); vec2 c = vec2(S.x * .5, S.y - r), q = p - c; float a = dot(e, e) + 1e-6, b = dot(q, e), k = b * b - a * (dot(q, q) - r * r); if (k > 0.) { float ty = (-b + sqrt(k)) / a; vec2 h = q + ty * e; if (ty < t && h.y > 0.) { t = max(ty, 0.); n = vec3(-h / r, 0.); } } }
  else if (e.y > 1e-4) { float ty = (S.y - p.y) / e.y; if (ty < t) { t = max(ty, 0.); n = vec3(0., -1., 0.); } } return t;
}
/** a living room behind the glass. q: from the middle of the window, from the floor */
vec3 room(vec2 q, vec2 e, float id, float lit) {
  vec3 rm = vec3(1.9, 2.45, 3.6); vec2 d = vec2(abs(e.x) < .002 ? .002 : e.x, abs(e.y) < .002 ? .002 : e.y); float tx = ((d.x > 0. ? rm.x : -rm.x) - q.x) / d.x, ty = ((d.y > 0. ? rm.y : 0.) - q.y) / d.y, t = max(min(rm.z, min(tx, ty)), 0.); vec3 h = vec3(q + d * t, t), wc = mix(vec3(.62, .57, .5), .5 + .28 * cos(6.28 * (vec3(.0, .12, .3) + h1(id * 71.3))), .35 * h1(id * 13.7)), c, glow = vec3(0.);
  if (t >= rm.z - .001) { float f = (h1(id * 91.) - .5) * 1.8; c = wc * .85; c = mix(c, vec3(.5, .47, .42) * .7, step(abs(h.x - f), .42) * step(h.y, 2.)); vec2 p = abs(h.xy - vec2(f > 0. ? -.9 : .9, 1.5)); float fr = step(max(p.x - .45, p.y - .32), 0.); c = mix(c, vec3(.05), fr); c = mix(c, .35 + .3 * cos(6.28 * (vec3(0., .3, .6) + h1(id * 7.) + h.x * .3)), fr * step(max(p.x - .4, p.y - .27), 0.)); c = mix(c, wc.brg * .4, step(h.y, .85 - .1 * step(abs(h.x + f), .5)) * step(abs(h.x + f * .4), 1.)); }
  else if (ty < tx) { c = d.y > 0. ? vec3(.74) : mix(vec3(.26, .19, .13), wc.gbr * .3, step(abs(h.x), 1.2) * step(abs(h.z - 1.8), 1.)); } else { float s = h1(id * 37.) * 1.6; c = wc * .72; c = mix(c, vec3(.13, .09, .06), step(abs(h.z - 1.2 - s), .55) * step(h.y, 1.9) * step(.35, h1(id * 53.)) * .85); }
  vec3 g = max(vec3(rm.x - abs(h.x), min(h.y, rm.y - h.y), rm.z - h.z), 0.); float corner = 1. - .45 * clamp(dot(exp(-g * 4.), vec3(1.)) - 1., 0., 1.);
  vec2 lp = vec2(h1(id * 3.) * 2. - 1., 1.25), a = q + e * 2.4; float L = lit * step(2.4, t); glow = vec3(1., .72, .4) * L * (1.6 * step(abs(a.x - lp.x), .16 + (lp.y + .12 - a.y) * .3) * step(abs(a.y - lp.y), .12)); return c * (vec3(.17, .19, .21) * exp(-t * .42) + vec3(1., .78, .5) * lit * .3 * exp(-length(h.xy - lp) * .7)) * corner + glow;
}
struct Surf { vec3 c, n, e, sp; float r, m, a, rf; };
/** a window frame, its glass and what is behind it. q in the hole; ref = depth of the frame */
Surf window(vec2 q, vec2 S, vec2 e, int role, bool up, float floor_) {
  vec4 fm = HH(4); int st = int(fm.w + .5); vec3 fc = fm.rgb; float id = vF.z, fw = .042, op = .03, meet = -9., nc = 1., tl = 9.; bool one = role == 1 || role == 8 || role == 9;
  if (st == 4) { fw = .032; op = .012; } else if (st == 8) { fw = .02; op = .012; } else if (st == 2 || st == 3) { fw = .035; op = 0.; meet = S.y * .5; }
  if (!one) nc = st == 2 || st == 3 ? (S.x > 1.25 ? (S.x > 2.1 ? 3. : 2.) : 1.) : role == 5 ? max(floor(S.x / .85 + .5), 2.) : role == 11 ? max(floor(S.x / .62 + .5), 1.) : role == 7 ? 2. : role == 10 || role == 2 ? 1. : clamp(floor(S.x / .66 + .5), 1., 4.); else if (S.x > .95) nc = 2.;
  if (st != 2 && st != 3 && st != 4 && S.y > .95 && role != 5 && role != 2 && role != 3 && role != 7 && role != 10 && role < 11) tl = S.y - (st == 6 ? .4 : .33); if (role == 11) { op = 0.; fw = .035; } if (role == 10) { fc = vec3(.07); fw = .05; }
  float lw = S.x / nc, ci = min(floor(q.x / lw), nc - 1.), lx = q.x - ci * lw, ly = q.y, lh = min(S.y, tl); bool top = q.y > tl; if (top) { ly = q.y - tl; lh = S.y - tl; } if (meet > 0.) { if (q.y > meet) { ly = q.y - meet; lh = S.y - meet; } else lh = meet; }
  float opens = mod(ci + floor(id * 7.), 2.) < .5 ? 1. : 0.; if (top) opens = 1.; if (role == 5 || role == 3) opens = 1.; fw += op * opens; float dx = min(lx, lw - lx), dy = min(ly, lh - ly), de = min(dx, dy), f = ed(de - fw, pm); vec2 dir = dx < dy ? vec2(lx < lw * .5 ? -1. : 1., 0.) : vec2(0., ly < lh * .5 ? -1. : 1.);
  Surf s = Surf(vec3(0.), vec3(0., 0., 1.), vec3(0.), vec3(.04), .3, 0., 1., 0.); float near = smoothstep(.02, .004, pm); vec2 bev = dir * -(ln(de - fw + .006, .006, pm) - .7 * ln(de - fw * .45, .004, pm) * step(.01, op)) * near;
  vec3 frameC = fc * (1. - .12 * vn(q * vec2(9., 4.) + seed * 7.)); frameC *= 1. - .35 * ln(de - fw * .5, .0025, pm) * opens;
  // bars and leads
  float bar = 0., ld = 0.; vec2 cell = vec2(ci, top ? 1. : 0.), tilt = vec2(0.); bool leaded = st == 1 || st == 5 || (st == 6 && !top && role < 2); if (role > 9 || role == 5 || role == 7) leaded = false;
  if (st == 7 && role < 10) { float gw = (lw - 2. * fw) / max(floor((lw - 2. * fw) / .26 + .5), 1.), gh = (lh - 2. * fw) / max(floor((lh - 2. * fw) / .33 + .5), 1.); vec2 g = vec2((lx - fw) / gw, (ly - fw) / gh); bar = max(ln((fract(g.x + .5) - .5) * gw, .011, pm), ln((fract(g.y + .5) - .5) * gh, .011, pm)); cell += floor(g) * 3.; }
  if (st == 8) { float g = ly / .33; bar = ln((fract(g + .5) - .5) * .33, .009, pm); cell += floor(g) * 3.; } if (st == 3 && role < 10) bar = ln(lx - lw * .5, .012, pm);
  if (leaded) { vec2 g = st == 5 ? vec2(lx / .15, ly / .2) : vec2(lx / .115 + ly / .16, lx / .115 - ly / .16); vec2 w = abs(fract(g + .5) - .5) * (st == 5 ? vec2(.15, .2) : vec2(.092)); ld = max(ln(w.x, .0042, pm), ln(w.y, .0042, pm)); cell += floor(g) + 11.; tilt = (vec2(h2(cell + 3.), h2(cell + 8.)) - .5) * .09 * near; }
  // glass
  float hp = h2(cell + id * 91.), rim = 1. - smoothstep(fw, fw + .1, de); s.r = .05 + .03 * hp + .1 * rim; s.sp = vec3(.075) * (.9 + .25 * hp); s.rf = 1.; s.a = 1.; vec2 bow = (vec2(hp, h1(hp * 57.)) - .5) * (st == 2 || st == 3 ? .03 : .012) + tilt; s.n = vec3(bow + vec2(sin(lx * 5.), sin(ly * 4.)) * .003, 1.); s.c = vec3(.008, .011, .013); s.e = vec3(0.);
  float ph = h1(seed * 77. + float(vM.z) * 3.7 + 1.3), kc = h1(id * 331. + 1.), ty = kc < .55 ? ph : fract(kc * 5.3), v2 = h1(id * 19.7), lit = step(.93, h1(id * 57.3)); vec3 cu = .5 + .33 * cos(6.283 * (h1(ph * 57.) + vec3(0., .22, .45))); cu = mix(vec3(.62, .57, .47), cu * cu, step(.45, fract(ph * 9.7)) * .85);
  if (role == 2) { s.c = vec3(.27, .3, .31); s.r = .32; float w = vn(q * 60.); s.n.xy += (vec2(w, vn(q * 60. + 9.)) - .5) * .25 * near; s.e = vec3(.02); s.rf = .5; s.c *= mix(1., .45, step(.5, v2) * step(q.y, S.y * .45)); }
  else if (role == 3 || (st == 6 && top)) { float i = floor(fract(ph * 13. + (role == 3 ? .3 : 0.)) * 4.); vec2 uv = role == 3 ? vec2(q.x / S.x, 1. - fract(q.y / S.x * .8)) : vec2(lx / lw, 1. - ly / lh); vec3 g = sq(pic(vec2(1280. + i * 192., 832.), vec2(192.), uv, 420.).rgb); if (role == 3 && fract(ph * 3.1) < .5) { s.c = vec3(.25, .28, .29); s.r = .3; } else { s.c = g * .26; s.e = g * .05; s.r = .12; } }
  else if (role == 10) s.e = vec3(.03, .035, .04);
  else if (role == 7) { vec2 c = q + e; float dw = abs(c.x - S.x * .5); s.e = HH(0).rgb * .16; s.e = mix(s.e, vec3(.13), step(dw, .5) * step(c.y, 2.1)); s.e = mix(s.e, HH(3).rgb * .2 * (.8 + .4 * step(.5, fract(c.y * 1.1))), step(dw, .43) * step(c.y, 2.02)); s.e *= .35 + .65 * step(0., c.y); s.e = mix(s.e, vec3(.07, .06, .05), step(c.y, .02)); }     // the front door behind the porch's glass
  else if (role == 11) { vec2 c = q + e * 1.2; s.e = vec3(.1, .105, .1) * (.5 + .5 * vn(c * 1.7 + ph * 9.)) + vec3(.09, .07, .045) * step(c.y, .55) * step(.3, vn(vec2(c.x * 2.2, 3.))); s.c = vec3(.02); }
  else if (pm < .12) {
    vec2 c = q + e * .1; float W = S.x, x = c.x, drawn = 0., tr = 0.; vec3 bc = cu; float edge = min(x, W - x); if (role == 8) edge = x; if (role == 9) edge = W - x; if (role == 1) edge = 9.; float wide = one ? .3 : clamp(W * (.13 + .1 * v2), .1, .42), fold = .8 + .28 * sin(x * 58. + 3. * sin(x * 7.)) * near;
    if (role == 5) ty = ty < .6 ? .1 : .9;
    if (ty < .3) { drawn = ed(edge - wide - .05 * sin(c.y * 2.), pm); bc = cu * fold; }                                                   // curtains, tied open
    else if (ty < .47) { drawn = .62; tr = .3; bc = vec3(.74, .74, .7) * (.9 + .12 * sin(x * 75.) * near); if (fract(ph * 31.) < .4) drawn *= ed(c.y - S.y * .55, pm); float cr = ed(edge - wide * .7, pm); bc = mix(bc, cu * fold, cr); drawn = max(drawn, cr); }     // nets
    else if (ty < .57) { drawn = ed(S.y * (.35 + .45 * v2) - c.y, pm); bc = mix(cu, vec3(.7, .69, .65), step(.5, v2)); }                       // a roller blind
    else if (ty < .69) { float sl_ = fract(c.y / .05); drawn = mix(.6, step(.32, sl_), near) * ed(S.y * step(.75, v2) * .5 - c.y, pm); bc = vec3(.72) * mix(.9, .7 + .4 * sl_, near); }                             // venetian
    else if (ty < .78) { float sl_ = fract(x / .09); drawn = mix(.75, step(.2, sl_), near); bc = mix(vec3(.72, .7, .64), cu, .15) * mix(.9, .75 + .3 * sl_, near); }                                                       // vertical slats
    else if (ty < .86) { float sl_ = fract(c.y / .075), pan = min(fract(x / .45), 1. - fract(x / .45)) * .45; drawn = max(mix(.7, step(.35, sl_), near), ed(pan - .035, pm)); bc = vec3(.76, .76, .74) * mix(.92, .75 + .3 * sl_, near); }   // shutters
    else if (ty < .91) { drawn = 1.; bc = cu * fold * (1. - .4 * ln(x - W * (.45 + .1 * v2), .01, pm)); }                                       // still in bed
    float body = q.y + floor_; vec3 in_ = pm < .05 ? room(vec2(q.x - W * .5 + (one ? (float(role) - 1.) * .0 : 0.), body), e, id * 77. + ph, lit) : vec3(.03, .03, .028) + vec3(.2, .14, .07) * lit;
    if (!up && !top && role != 5 && pm < .02) { vec2 o = q + e * .16; float n = floor(h1(id * 47.) * 26.), at = W * (.25 + .5 * h1(id * 29.)), w = .4; if (n < 12. && o.y > 0. && o.y < .6 && drawn < .95) { vec2 uv = vec2((o.x - at) / w + .5, 1. - o.y / .6); if (uv.x > 0. && uv.x < 1.) { vec4 g = pic(vec2(n * 128., 640.), vec2(128., 192.), uv, 320.); in_ = mix(in_, sq(g.rgb) * (n == 11. ? 1.2 : .34), g.a); drawn *= 1. - g.a * step(.6, 1. - drawn + .4); } } }
    s.c = mix(s.c, bc * .56, drawn); s.e = in_ * (1. - drawn) * .9 + bc * tr * .03;
    if (!up && role < 2 && pm < .02) { float n = h1(id * 83.); if (n < .12) { float i = 12. + floor(n * 33.3); vec2 uv = vec2((lx - fw - .03) / .2, 1. - (ly - fw - .03) / .3); if (uv.x > 0. && uv.x < 1. && uv.y > 0. && uv.y < 1.) { vec4 g = pic(vec2(i * 128., 640.), vec2(128., 192.), uv, 640.); s.c = mix(s.c, sq(g.rgb) * .7, g.a); s.e *= 1. - g.a; } } }
    float gl = 1. - pow(1. - clamp(1. / sqrt(1. + dot(e, e)), 0., 1.), 5.); s.e *= gl * (1. - .4 * rim);
  }
  if (leaded || st == 6 || role == 3) { s.c = mix(s.c, vec3(.1, .105, .11), ld); s.r = mix(s.r, .6, ld); s.rf *= 1. - ld; s.e *= 1. - ld; }
  f = max(f, bar); s.c = mix(s.c, frameC, f); s.n = mix(s.n, vec3(bev, 1.), f); s.r = mix(s.r, st == 2 || st == 3 ? .38 : .3, f); s.rf *= 1. - f; s.e *= 1. - f; s.sp = mix(s.sp, vec3(.04), f); return s;
}
/** a door and its frame, lights beside and over it. kind: see houses-models.js */
// Every call is written out again by the driver's compiler, so the long functions are called from one place only: a door that has a window in it says so here, and hole() draws it.
bool again; vec2 aq, aS; int aRole; float aFloor;
void pane(vec2 q, vec2 S, int role, float fl) { again = true; aq = q; aS = S; aRole = role; aFloor = fl; }
void door(vec2 q, vec2 S, vec2 e, int kind, inout Surf s) {
  vec4 dt = HH(3), fm = HH(4); s.r = .28; float hs = float(vM.z) * 3.3, near = smoothstep(.02, .004, pm); vec3 col = dt.rgb; int st = int(dt.w + .5);
  if (kind == 7) { pane(q, S, 7, 0.); return; }
  if (kind == 4) { int g = int(h1(seed * 41. + hs + 5.) * 3.99); vec2 at = vec2(1280. + float(g & 1) * 384., float(g >> 1) * 320.), uv = vec2(q.x / S.x, 1. - q.y / S.y); vec4 a = pic(at, vec2(384., 320.), uv, 170.), ax = pic(at, vec2(384., 320.), uv + vec2(.005, 0.), 170.), ay = pic(at, vec2(384., 320.), uv - vec2(0., .006), 170.); float w = h1(seed * 13. + hs); col = w < .55 ? vec3(.66, .66, .64) : w < .72 ? dt.rgb : w < .85 ? vec3(.13, .07, .035) : vec3(.1, .11, .12); s.c = col * (.72 + .56 * a.r) * (1. - .25 * vn(q * vec2(3., 1.)) * smoothstep(.8, 0., q.y)); s.n = vec3(-(ax.r - a.r) * 3., -(ay.r - a.r) * 3., 1.); s.c = mix(s.c, vec3(.02), a.g); s.rf = a.g * .8; s.r = mix(.38, .08, a.g); s.c = mix(s.c, vec3(.4), a.b); return; }
  if (kind == 3) { float w = h1(seed * 23. + hs); st = w < .3 ? 6 : w < .55 ? 12 : w < .8 ? 11 : 15; col = w < .75 ? fm.rgb : dt.rgb; } if (kind == 8) { st = (st + 5) % 16; col = h1(seed * 7. + hs) < .5 ? vec3(.62, .62, .6) : vec3(.02, .05, .1); }
  float lf = min(.86, S.x - .1), lh = min(2.02, S.y - .06), shift = S.x > 1.15 && S.x < 1.42 ? (S.x - lf) * .5 - .06 : 0., x = q.x - S.x * .5 + shift; vec2 uv = vec2(x / lf + .5, 1. - q.y / lh);
  if (abs(x) < lf * .5 && q.y < lh) { vec2 at = vec2(float(st & 7) * 160., float(st >> 3) * 320.); if (vF.w < 0.) uv.x = 1. - uv.x; vec4 a = pic(at, vec2(160., 320.), uv, 170.), ax = pic(at, vec2(160., 320.), uv + vec2(.011, 0.), 170.), ay = pic(at, vec2(160., 320.), uv - vec2(0., .0055), 170.); vec2 g = -vec2((ax.r - a.r) * vF.w, ay.r - a.r) * 4.5; s.n = vec3(g * near, 1.); s.c = col * (.7 + .6 * a.r) * (1. - .22 * smoothstep(.35, 0., q.y)); s.r = .26;
    float gl = smoothstep(.25, .5, a.g); s.c = mix(s.c, vec3(.16, .18, .18) * (.6 + .6 * vn(q * 40.)), gl); if (gl > .5 && a.g < .8 && h1(seed * 3. + hs) < .5) s.c = mix(s.c, sq(pic(vec2(1280. + floor(h1(seed * 19. + hs) * 4.) * 192., 832.), vec2(192.), vec2(fract(uv.x * 2.), fract(uv.y * 4.)), 400.).rgb) * .4, .8); s.r = mix(s.r, .16, gl); s.rf = gl * .8; float me = smoothstep(.3, .7, a.b); bool brass = h1(seed * 9. + hs) < .5; s.c = mix(s.c, brass ? vec3(.7, .48, .16) : vec3(.6), me); s.m = me * .9; s.r = mix(s.r, .25, me); s.c *= 1. - .6 * ln(min(min(abs(x + lf * .5), abs(x - lf * .5)), lh - q.y), .004, pm); return; }
  // the frame round it
  vec2 lo = vec2(0.), sz = vec2(0.); if (q.y > lh + .05 && S.y - lh > .2) { lo = vec2(0., lh + .03); sz = vec2(S.x, S.y - lh - .03); } else if (x > lf * .5 && S.x * .5 + shift - lf * .5 > .18) { lo = vec2(S.x * .5 - shift + lf * .5, 0.); sz = vec2(S.x - lo.x, lh + .03); } else if (x < -lf * .5 && S.x * .5 - shift - lf * .5 > .18) { sz = vec2(S.x * .5 - shift - lf * .5, lh + .03); }
  if (sz.x > 0.) { bool foot = lo.y < .1; vec2 p = q - lo; if (foot && p.y < .5) { float d = min(min(p.x, sz.x - p.x), min(p.y, .5 - p.y)); s.c = fm.rgb * (1. - .25 * ln(d - .06, .008, pm)); return; } if (foot) { p.y -= .5; sz.y -= .5; } pane(p, sz, S.x > 1.3 && foot ? 3 : 2, 1.); return; }
  s.c = fm.rgb * (1. - .15 * vn(q * 6.)); s.n = vec3(0., 0., 1.); return;
}
void hole(bool isDoor) {
  int role = vM.y & 15, head = (vM.y >> 4) & 7; bool up = vM.y > 127 && !isDoor; vec2 p = vU.xy, S = vU.zw; float rise = head == 3 ? S.x * .12 : head == 4 ? S.x * .5 : 0.; float d = open(p, S, rise), cov = ed(d, pm); vec4 wt = HH(vM.x > 9 ? 2 : up ? 1 : 0); vec3 oc = vec3(0.), on = vec3(0., 0., 1.); float oa = 1., orr = .88;
  if (cov < .999) {                                                                       // the wall round it and its dressing
    vec2 q = vec2(dot(vP, T), vP.y); wall(wt, q, 1.); vec3 stone = st7.rgb * (.86 + .22 * grain(q)); float m = 0., j = 0., k = wt.w; vec2 c = p - vec2(S.x * .5, S.y); bool brick = k < 3.5 || (k > 11.5 && k < 14.5);
    if (head == 1 || head == 5) { vec2 b = abs(c - vec2(0., .11)) - vec2(S.x * .5 + .13, .11); m = ed(max(b.x, b.y), pm); if (head == 5) { vec2 y = vec2(abs(c.x) - .08 - max(c.y, 0.) * .18, abs(c.y - .13) - .17); m = max(m, ed(max(y.x, y.y), pm)); j = ln(max(y.x, y.y), .006, pm) + ln(abs(c.x) - S.x * .5, .005, pm); } }
    else if (head == 7) { vec2 b = abs(c - vec2(0., .075)) - vec2(S.x * .5 + .1, .075); m = ed(max(b.x, b.y), pm) * (brick ? 1. : 0.); stone = vec3(.42, .4, .36) * (.8 + .3 * grain(q)); }
    else if (head == 6) { m = ed(d - .13, pm) * step(-.02, p.y); }
    else if (brick && head > 1) { float a = 0., u = c.x / .075; if (head == 2) { vec2 b = abs(c - vec2(0., .108)) - vec2(S.x * .5 + .11, .108); a = ed(max(b.x, b.y), pm); } else { float r = (S.x * S.x * .25 + rise * rise) / (2. * rise); vec2 v = p - vec2(S.x * .5, S.y - r); a = ed(abs(d - .112) - .112, pm) * step(0., v.y) * step(abs(v.x), r + .23); if (head == 3) a *= step(S.y - rise - .02, p.y); u = atan(v.x, v.y) * (r + .11) / .075; } vec3 b = wt.rgb * vec3(1.1, .95, .88) * (.8 + .4 * h1(floor(u) + seed * 9.)) * (.8 + .3 * grain(q)); b = mix(b, vec3(.42, .38, .32), ln(fract(u) - .5, .07, pm / .075) * smoothstep(.03, .01, pm)); gC = mix(gC, b, a); }
    gC = mix(gC, stone * (1. - .4 * min(j, 1.)), m); gN.xy *= 1. - .8 * m; float below = -p.y - .08, side = abs(p.x - S.x * .5) - S.x * .5; if (!isDoor && below > -.1) { float r = vn(vec2(q.x * 9., q.y * .8)); gC *= 1. - (.26 * smoothstep(.0, .04, below) * smoothstep(.45, 0., below) * smoothstep(.16, .0, abs(side + .02)) + .12 * step(side, 0.) * smoothstep(.3, 0., below)) * (.4 + .8 * r); }
    gA *= 1. - .18 * smoothstep(.1, 0., d); oc = gC; on = gN; oa = gA; orr = gR; if (cov < .001) return;
  }
  vec3 rd = normalize(vR); float dn = max(-dot(rd, N), .03), sn = dot(sl, N); vec2 e = vec2(dot(rd, T), dot(rd, B)) / dn, ss = vec2(dot(sl, T), dot(sl, B)) / max(sn, .08); vec4 fm = HH(4); int st = int(fm.w + .5);
  float dep = isDoor ? (role == 1 || role == 5 ? .72 : role == 2 ? .55 : role == 6 ? 5. : role == 7 ? .03 : .1) : role == 11 || role == 10 ? .004 : (role == 1 || role > 7) ? .02 : st == 2 || st == 3 ? .115 : .075;
  vec3 rn; float t = trace(p, e, S, rise, dep, rn); vec2 q = p + e * t; float ls = sn > .02 ? ed(open(q + ss * t, S, rise), pm * 1.3 + .008) : 0.; Surf s = Surf(vec3(0.), vec3(0., 0., 1.), vec3(0.), vec3(.04), .3, 0., 1., 0.);
  if (t < dep - 1e-4) { s.c = wt.rgb * .85; s.r = .85; s.m = 0.; s.e = vec3(0.); s.sp = vec3(.04); s.rf = 0.; s.a = mix(.95, isDoor ? .4 : .6, t / dep); s.n = rn; if (isDoor && dep > .4) { if (rn.y > .5 && role != 6) { vec2 f = vec2(q.x, t) / .15; float a = mod(floor(f.x) + floor(f.y), 2.); s.c = mix(vec3(.27, .08, .045), h1(seed * 5.) < .5 ? vec3(.03) : vec3(.42, .36, .26), a) * .9; s.r = .4; } else if (role == 6) { float r = floor(q.y / .075), u = t / .225 + mod(r, 2.) * .5; s.c = wt.rgb * .7 * (.8 + .4 * h2(vec2(floor(u), r))) * (1. - .35 * max(ln(fract(q.y / .075) - .5, .07, pm / .075), ln(fract(u) - .5, .03, pm / .2))); if (rn.y > .5) s.c = vec3(.2, .19, .18); s.a = .55 * exp(-t * .6); } else { vec2 g = vec2(t, q.y); float r = floor(g.y / .075); s.c = wt.rgb * (.85 + .25 * h2(vec2(floor(g.x / .225 + mod(r, 2.) * .5), r))) * (1. - .3 * ln(fract(g.y / .075) - .5, .07, pm / .075)); } } }
  else { again = false; if (isDoor) { if (role == 6) { bool gate = h1(seed * 17.) < .55; s.c = gate ? HH(6).rgb * .5 : vec3(.01); s.n = vec3(0., 0., 1.); s.e = gate ? vec3(0.) : vec3(.05, .06, .04) * step(q.y, 2.); s.r = .9; s.m = 0.; s.a = .06; s.rf = 0.; s.sp = vec3(.04); } else door(q, S, e, role, s); } else pane(q, S, role, up ? .85 : max(vP.y - vU.y, 0.)); if (again) s = window(aq, aS, e, aRole, up, aFloor); s.a *= mix(dep > .4 ? .3 : .62, 1., smoothstep(0., .06 + dep * 1.5, -open(q, S, rise))); }
  gC = mix(oc, s.c, cov); gN = mix(on, s.n, cov); gE = s.e * cov; gR = mix(orr, s.r, cov); gM = s.m * cov; gRf = s.rf * cov; gSpec = mix(vec3(.04), s.sp, cov); gS = mix(1., ls, cov); gA = mix(oa, s.a, cov);
}
void build() {
  gE = vec3(0.); gSpec = vec3(.04); gR = .8; gM = 0.; gS = 1.; gA = 1.; gRf = 0.; gN = vec3(0., 0., 1.); seed = texelFetch(uD, ivec2(vB.x + 2, vB.y), 0).w; st7 = HH(7); N = normalize(vN); T = abs(N.y) > .999 ? vec3(1., 0., 0.) : normalize(vec3(N.z, 0., -N.x)); if (vF.w < 0. && abs(N.y) <= .999) T = -T; B = vF.w < 0. ? cross(T, N) : cross(N, T); if (abs(N.y) > .999) B = vec3(0., 0., -1.); sl = vec3(vF.x * uSun.x - vF.y * uSun.z, uSun.y, vF.y * uSun.x + vF.x * uSun.z);
  vec2 q = vec2(dot(vP, T), abs(N.y) > .7 ? dot(vP, B) : vP.y); gx = dFdx(q); gy = dFdy(q); pm = max(max(length(gx), length(gy)) * .8, .0004); int c = vM.x;
  if (c < 3) wall(HH(c), q, vU.z); else if (c == 3) roof(); else if (c == 4 || c == 10 || c == 5 || c == 11) hole(c == 5 || c == 11); else if (c == 6) paint();
  else if (c == 7) { vec2 p = vU.xy; float a = h1(seed * 61. + float(vM.z)); vec3 b = a < .35 ? vec3(.03) : a < .7 ? vec3(.75) : a < .85 ? vec3(.02, .04, .16) : vec3(.55, .4, .14), ink = dot(b, vec3(.33)) < .2 ? vec3(.8) : vec3(.02); int num = int(texelFetch(uD, ivec2(vB.x + 3, vB.y), 0).w) + 2 * vM.z, n = num > 99 ? 3 : num > 9 ? 2 : 1; float u = (p.x - .1) / .045 + float(n) * .5, k = floor(u); if (k >= 0. && k < float(n) && p.y > .025 && p.y < .115) { int dg = num; for (int i = n - 1; i > int(k); i--) dg /= 10; dg %= 10; b = mix(b, ink, pic(vec2(float(dg) * 64., 832.), vec2(64., 96.), vec2(fract(u), 1. - (p.y - .025) / .09), 1000.).a); } gC = b; gR = .3; }
  else if (c == 8) { float f = grain(vP.xz), n = vn(vP.xz * .9 + seed * 9.); gC = vec3(.12, .122, .12) * (.7 + .5 * f) * (.75 + .5 * n); gC = mix(gC, vec3(.09, .1, .05), smoothstep(.6, .9, n) * .6); gR = .92; }
  else { vec2 g = fract(vU.xy), w = fwidth(vU.xy); float f = max(ln(min(g.x, 1. - g.x), .012, w.x), ln(min(g.y, 1. - g.y), .008, w.y)); vec2 h = fract(vU.xy * vec2(6., 10.)); float l = max(ln(h.x - .5, .02, w.x * 6.), ln(h.y - .5, .02, w.y * 10.)); gC = mix(mix(vec3(.006, .009, .022), vec3(.05, .06, .08), l * .5), h1(seed * 7.) < .5 ? vec3(.02) : vec3(.4), f); gR = .16; gSpec = vec3(.05); N = normalize(cross(dFdx(vP), dFdy(vP))); if (N.y < 0.) N = -N; }
}
`;

/** One material for all, and one that throws the shadows. data: the houses' rows */
export function materials(ctx, sc, picture, data) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide }), uni = { uWall: { value: sc.colour }, uNorm: { value: sc.normal }, uAvg: { value: sc.mean }, uSun: { value: ctx.sunDir }, uD: data, uPic: { value: picture } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uni); s.vertexShader = VERT + s.vertexShader.replace('#include <begin_vertex>', PLACE + SHOW).replace('#include <fog_vertex>', '#include <fog_vertex>\nif (gone) gl_Position = vec4(0., 0., 2., 1.);');
    s.fragmentShader = PARS + s.fragmentShader.replace('#include <map_fragment>', 'build(); diffuseColor.rgb = gC;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gM;')
      .replace('#include <normal_fragment_maps>', 'vec3 wl = normalize(T * gN.x + B * gN.y + N * gN.z), wn = vec3(vF.x * wl.x + vF.y * wl.z, wl.y, -vF.y * wl.x + vF.x * wl.z); normal = normalize((viewMatrix * vec4(wn, 0.)).xyz);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = gE;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor = gSpec; material.specularColorBlended = mix(gSpec, diffuseColor.rgb, metalnessFactor);').replace('#include <lights_fragment_begin>', SUNNY)
      .replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps.replace('radiance += iblRadiance;', 'if (gRf > .01) { vec4 o = across(reflect(normalize(vR), wl)); iblRadiance = mix(iblRadiance, o.rgb, o.a * gRf); } radiance += iblRadiance;'))
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= gA; reflectedLight.indirectSpecular *= mix(gA, .9, gRf); reflectedLight.indirectDiffuse += material.diffuseContribution * vec3(1., .93, .8) * gA * .15 * (1. - wn.y);');   // light thrown back by the pavement
  };
  m.customProgramCacheKey = () => 'north-houses'; cityLight(m, ctx.NW); standIn(m, (f, cut) => cut(f, 'pm < .05 ? room(', ' : vec3(.03, .03, .028)', 'false ? vec3(0.)').replace(...NOSTREET));
  const d = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); d.onBeforeCompile = s => { s.uniforms.uD = data; s.vertexShader = 'attribute vec4 aK, aM; uniform highp sampler2D uD;\n' + s.vertexShader.replace('#include <begin_vertex>', PLACE).replace('#include <clipping_planes_vertex>', '#include <clipping_planes_vertex>\nif (gone) gl_Position = vec4(0., 0., 2., 1.);'); }; d.customProgramCacheKey = () => 'north-houses-depth'; return [m, d];
}
