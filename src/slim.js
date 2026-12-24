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
/** An array picture that is sent once and then forgotten here. */
export const once = t => { t.onUpdate = () => { const i = t.image; t.source.data = { data: null, width: i.width, height: i.height, depth: i.depth }; t.onUpdate = null; }; return t; };
