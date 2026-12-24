// Real buildings of the north, made by hand. They stand where the survey has them, in place of the generic ones: claims(item) says which rows of `big` are theirs.
// Each is made twice by the same plan, in a worker: a cheap one, seen as far as tiles are loaded, and a full one within 130 m. One draw call each.
import * as THREE from 'three';
import { outline } from '../landmarks/kit.js';
import { paint, geometry, PICS } from './sights-paint.js';
const RAD = Math.PI / 180, NEAR = 130, FAR = 155, MAKE = 220, DROP = 330;
const at = (x, z, r = 1.2) => o => Math.abs(o.p[0] - x) < r && Math.abs(o.p[1] - z) < r, named = (n, x, z) => o => o.name?.startsWith(n) && Math.hypot(o.p[0] - x, o.p[1] - z) < 160;
/** Which row, where the plan's zero lies, which way its front looks, height of the ground there. */
const LIST = [
  { id: 'britannia', is: at(1898.61, -2564.82), only: o => o.e < 6, x: 1901, z: -2560, yaw: -141.5, g: -7.2, make: 'britannia' }, { id: 'swan', is: at(1953.81, -2614.77), x: 1960, z: -2612, yaw: -47, g: -8.1, make: 'swan' },
  { id: 'clock', free: true, x: 1106.15, z: -1956.4, yaw: -29.7, make: 'clock' }, { id: 'townhall', is: at(5077.33, -9521.68), x: 5075, z: -9532, yaw: 127, g: 33.4, make: 'townhall' }, { id: 'hotel', is: at(5105.63, -9520.7), x: 5075, z: -9532, yaw: 127, g: 33, cx: 5095, cz: -9500, make: 'hotel' },
  { id: 'cinema', is: at(5001.32, -8473.62), x: 5020, z: -8472, yaw: -69, g: 15.3, make: 'cinema' }, { id: 'library', is: named('Erdington Library', 4298, -5052), x: 4298, z: -5052, yaw: -125, g: 18, make: 'library' }, { id: 'moat', is: named('Moat House', 5250, -9740), x: 5250, z: -9740, yaw: -101.8, g: 30, make: 'moat' },
  { id: 'uni', is: named('Aston University - Main', 660, -715), x: 660, z: -715, yaw: -76, g: 19.5, make: 'university' }, { id: 'uniS', is: named('Aston University - South', 660, -715), wing: true, make: 'wing' }, { id: 'uniN', is: named('Aston University - North', 660, -715), wing: true, make: 'wing' },
  { id: 'aston', is: named('St. Peter & St. Paul, Aston', 1380, -2948), x: 1380, z: -2948, yaw: -10, g: -3, make: 'aston' }, { id: 'gravelly', is: named('SS Mary and John', 3518, -3990), x: 3518, z: -3990, yaw: -24.7, g: 25, make: 'gravelly' }, { id: 'barnabas', is: named('Saint Barnabas', 4124, -4748), x: 4124, z: -4748, yaw: 42.6, g: 21.4, make: 'barnabas' },
  { id: 'abbey', is: named('Church of St Thomas and St Edmund', 4328, -5338), x: 4328, z: -5338, yaw: -42.3, g: 23, make: 'abbey' }, { id: 'emmanuel', is: named('Emmanuel, Parish', 4943, -6396), x: 4943, z: -6396, yaw: -8.7, g: 28.8, make: 'emmanuel' }, { id: 'maney', is: named('St Peters Maney', 5034, -8273), x: 5034, z: -8273, yaw: -3.1, g: 21.2, make: 'maney' },
  { id: 'trinity', is: o => o.name === 'Holy Trinity' && o.k === 'church' && Math.abs(o.p[0] - 5292.4) < 3, x: 5309, z: -9322, yaw: 10.3, g: 26.8, make: 'trinity' },
];
const mineOf = o => LIST.find(b => b.is?.(o) && (!b.only || b.only(o)));

export async function create(ctx) {
  const group = new THREE.Group(); group.name = 'sights'; const mat = await paint(ctx), on = new Map(), queue = [], O = { x: 0, z: 0 }, loads = new Map(); let ids = 0, tick = 0, longest = 0;
  function plant(b, o) {
    if (on.has(b.id)) { on.get(b.id).users++; return; } const G = ctx.NW.ground; const s = { b, users: 1, near: null, far: null, x: b.x, z: b.z, d: { pics: PICS, yaw: (b.yaw ?? 0) * RAD, g: b.g } }; let P;
    if (b.wing) { let x = 0, z = 0; const n = o.p.length / 2; for (let i = 0; i < n; i++) { x += o.p[i * 2] / n; z += o.p[i * 2 + 1] / n; } s.x = Math.round(x); s.z = Math.round(z); s.d.path = outline(o.p).map(([x, z]) => [x - s.x, z - s.z]); s.d.g = o.y; s.d.top = o.y + o.e; }
    let lo = o ? Math.min(o.lo ?? o.y, o.y) : 1e9; if (o) { let r = 0; for (let i = 0; i < o.p.length; i += 2) { lo = Math.min(lo, G(o.p[i], o.p[i + 1])); r = Math.max(r, Math.hypot(o.p[i] - s.x, o.p[i + 1] - s.z)); } s.r = Math.min(60, r); s.cx = 0; s.cz = 0; for (let i = 0; i < o.p.length; i += 2) { s.cx += o.p[i] * 2 / o.p.length; s.cz += o.p[i + 1] * 2 / o.p.length; } } else { s.d.g = lo = Math.min(G(b.x, b.z), G(b.x + 1, b.z), G(b.x - 1, b.z), G(b.x, b.z + 1), G(b.x, b.z - 1)); s.r = 1; s.cx = b.x; s.cz = b.z; } s.d.low = lo - .6; if (o) { const D = 3, x0 = Math.min(...o.p.filter((_, i) => !(i & 1))) - 3, x1 = Math.max(...o.p.filter((_, i) => !(i & 1))) + 3, z0 = Math.min(...o.p.filter((_, i) => i & 1)) - 3, z1 = Math.max(...o.p.filter((_, i) => i & 1)) + 3, n = Math.ceil((x1 - x0) / D) + 1, m = Math.ceil((z1 - z0) / D) + 1, h = new Float32Array(n * m); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) h[j * n + i] = G(x0 + i * D, z0 + j * D); s.d.lie = { x: x0 - s.x, z: z0 - s.z, d: D, n, m, h }; } on.set(b.id, s); queue.unshift({ s, near: false });
  }
  function drop(s, k) { if (s[k]) { group.remove(s[k]); s[k].geometry.dispose(); s[k] = null; } }
  function pull(id) { const s = on.get(id); if (!s || --s.users > 0) return; drop(s, 'near'); drop(s, 'far'); on.delete(id); s.gone = true; }
  const put = s => { for (const m of [s.near, s.far]) if (m) { m.position.set(s.x - O.x, 0, s.z - O.z); m.position.y = s.d.g; m.updateMatrix(); m.updateMatrixWorld(true); } };
  /** Next order to the worker; one at a time, far ones first. */
  const worker = new Worker(new URL('./sights-worker.js', import.meta.url), { type: 'module' }); let hand = null, count = 0;
  function work() { if (hand || !queue.length) return; const j = queue.shift(); if (j.s.gone || j.near && !j.s.want) return; hand = j; worker.postMessage({ n: j.n = ++count, make: j.s.b.make, near: j.near, d: j.s.d }); }
  worker.onmessage = ({ data }) => { const j = hand; hand = null; if (data.bad) { j.s.bad = true; ctx.errors.push('sights ' + data.bad); } else if (!j.s.gone && (!j.near || j.s.want)) { const t0 = performance.now(), k = j.near ? 'near' : 'far', m = new THREE.Mesh(geometry(data.o), mat); m.name = j.s.b.id + ' ' + k; m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = true; m.visible = false; drop(j.s, k); j.s[k] = m; group.add(m); put(j.s); longest = Math.max(longest, performance.now() - t0); } };
  worker.onerror = e => { hand = null; ctx.errors.push('sights worker ' + e.message); };
  const eye = new THREE.Vector3();
  const api = {
    group, whole: true, claims: o => !!mineOf(o), rounds: LIST.filter(b => b.free).map(b => ({ x: b.x, z: b.z, r: 1 })),
    add(items) { const l = []; for (const o of items) { const b = mineOf(o); if (b) { plant(b, o); l.push(b.id); } } loads.set(++ids, l); return ids; },
    remove(id) { for (const b of loads.get(id) ?? []) pull(b); loads.delete(id); },
    setOrigin(x, z) { O.x = x; O.z = z; group.position.set(x, 0, z); group.updateMatrixWorld(true); for (const s of on.values()) put(s); },
    update() {
      eye.setFromMatrixPosition(ctx.camera.matrixWorld); const ex = eye.x, ez = eye.z;
      if (!(tick++ % 10)) for (const b of LIST) if (b.free) { const here = Math.hypot(b.x - ex, b.z - ez) < 850 && ctx.north.known(b.x, b.z), have = on.has(b.id); if (here && !have) plant(b); else if (!here && have) pull(b.id); }
      for (const s of on.values()) { const D = Math.hypot(s.cx - ex, s.cz - ez) - s.r * .7, k = s.b.free ? .55 : 1; s.want = D < DROP * k; if (D < MAKE * k && !s.near && !s.bad && !(hand?.s === s && hand.near) && !queue.some(j => j.s === s && j.near)) queue.push({ s, near: true }); else if (!s.want && s.near) drop(s, 'near'); s.close = s.near && D < (s.close ? FAR : NEAR) * k; if (s.near) s.near.visible = !!s.close; if (s.far) s.far.visible = !s.close; }
      work();
    },
    busy: () => !!hand || queue.length > 0,
    stats() { let near = 0, far = 0, tris = 0; for (const s of on.values()) for (const k of ['near', 'far']) if (s[k]) { if (k === 'near') near++; else far++; if (s[k].visible) tris += s[k].geometry.index.count / 3; } return { on: on.size, near, far, tris, children: group.children.length, longest: +longest.toFixed(2), list: [...on.values()].map(s => `${s.b.id}:${s.near ? s.near.geometry.index.count / 3 : 0}/${s.far ? s.far.geometry.index.count / 3 : 0}`).join(' ') }; },
  };
  return api;
}
