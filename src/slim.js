// The graphics card has its own copy of everything that never changes: once a mesh or an array picture is there, ours can go. Halves the memory a phone needs.
const STILL = ['ground', 'steps', 'buildings', 'landmarks', 'verge', 'sites', 'lanes'];
const drop = function () { this.array = new this.array.constructor(0); };
/** Call it before the first picture is drawn, and once more for each part that comes later, before that is drawn. Moving, batched and instanced meshes keep theirs. */
export function slim(ctx, late) {
  const done = new Set(), arrays = new Set(), each = (g, f) => g?.traverse(o => { if (o.isMesh && !o.isBatchedMesh && !o.isInstancedMesh && !o.isSkinnedMesh) f(o); });
  for (const k in ctx.mods) if (!STILL.includes(k)) ctx.mods[k].group?.traverse(o => { if (o.geometry) done.add(o.geometry); });   // shared with something that moves
  for (const k of late ? [late] : STILL) if (STILL.includes(k)) each(ctx.mods[k]?.group, o => { const g = o.geometry; if (done.has(g) || g.morphAttributes.position) return; done.add(g); if (!g.boundingSphere) g.computeBoundingSphere(); for (const a of [...Object.values(g.attributes), g.index]) if (a && !a.isInterleavedBufferAttribute && !a.isInstancedBufferAttribute && a.usage === 35044 && a.array.length && !arrays.has(a)) { arrays.add(a); a.onUpload(drop); } });
  if (late) return;
  // after the card has been reset (a phone does that to a page in the background) there is nothing to send again: start afresh in the same place
  ctx.renderer.domElement.addEventListener('webglcontextlost', () => { const { pos } = ctx.player, u = new URL(location.href); if (ctx.player.started) { u.searchParams.set('at', `${pos.x.toFixed(1)},${pos.z.toFixed(1)}`); u.searchParams.set('go', '1'); } const back = () => location.replace(u); document.hidden ? document.addEventListener('visibilitychange', back, { once: true }) : back(); });
}
/** A phone: its graphics card shares the memory of everything else. */
export const PHONE = !!globalThis.matchMedia?.('(pointer: coarse)').matches;
/** A drawn picture as it goes to the card: on a phone half as wide and half as high, a quarter of the memory. A phone's screen is small; what is lost only shows with your nose against it. */
export function thin(c) {
  if (!PHONE) return c; const s = new OffscreenCanvas(c.width >> 1, c.height >> 1), g = s.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, s.width, s.height); return s;
}
/** The same for a stack of pictures, four bytes a point: every point is the mean of four, just what the card makes of it for a thing further away. Returns [bytes, width, height]. */
export function thinStack(d, w, h, n) {
  if (!PHONE) return [d, w, h]; const W = w >> 1, H = h >> 1, o = new Uint8Array(W * H * 4 * n), row = w * 4;
  for (let l = 0, q = 0; l < n; l++) for (let y = 0; y < H; y++) for (let x = 0, p = (l * h + y * 2) * row; x < W; x++, p += 8) for (let k = 0; k < 4; k++, q++) o[q] = d[p + k] + d[p + 4 + k] + d[p + row + k] + d[p + row + 4 + k] + 2 >> 2;
  return [o, W, H];
}
/** An array picture that is sent once and then forgotten here. */
export const once = t => { t.onUpdate = () => { const i = t.image; t.source.data = { data: null, width: i.width, height: i.height, depth: i.depth }; t.onUpdate = null; }; return t; };
let since = 0;
/** For the long work of making a part while somebody is already riding: `await breathe()` between two steps lets a picture through if the last one was more than 20 ms ago, and costs nothing otherwise. */
export const breathe = () => performance.now() - since < 20 ? null : new Promise(f => setTimeout(() => { since = performance.now(); f(); }));
