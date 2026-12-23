// The hand-made landmarks of Birmingham: what an extruded block cannot be. Each site is merged per material so it can be culled on its own.
import * as THREE from 'three';
import { cityLight } from './world.js';
import { materials, figures, site, time } from './landmarks/kit.js';
import { decor } from './landmarks/decor.js';
import * as civic from './landmarks/civic.js';
import * as churches from './landmarks/churches.js';
import * as towers from './landmarks/towers.js';
import * as square from './landmarks/square.js';
import * as spires from './landmarks/spires.js';
export { skip } from './landmarks/skip.js';
export async function create(ctx) {
  let seed = 71; const rand = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const { W } = ctx, group = new THREE.Group(), blocks = [], K = await materials(ctx), F = await figures(); group.name = 'landmarks';
  const [rb, rn] = await Promise.all([ctx.load('red_brick_03.c.webp', true), ctx.load('red_brick_03.n.webp')]); for (const t of [rb, rn]) t.repeat.set(1 / 2.2, 1 / 2.2);
  const flat = (o, tex) => cityLight(new THREE.MeshStandardMaterial({ vertexColors: true, ...o }), W);
  const mats = { stone: K.stone(0xffffff), brick: K.stone(0xffffff, { map: rb, normalMap: rn, avg: .112, moss: .1, grime: .22 }), glass: K.glass, slate: K.slate, lead: K.lead, decor: flat({ map: decor(rand), roughness: .75 }), gold: K.bronze({ base: 0xd09a35, green: .0, rough: .34, metal: .95 }), wood: flat({ roughness: .55 }), water: K.water, bronze: K.bronze(), rust: K.bronze({ rust: 1, metal: .35, rough: .8 }), carved: K.carved(0xffffff), granite: K.granite(0xffffff), metal: flat({ metalness: .6, roughness: .45 }) };
  const only = ctx.q?.get('lm')?.split(','), t0 = performance.now(), times = [];
  const build = (name, f) => { if (only && !only.includes(name)) return; const t = performance.now(), g = new THREE.Group(), S = site(mats); g.name = name; f(S, g, (n, x, y, z, yaw, s, mat = 'bronze', tone = 1, tilt) => { const M = S[mat].at(x, y, z, 0); Array.isArray(tone) ? M.tone(...tone) : M.tone(tone); M.put(F[n], 0, 0, 0, yaw, s, tilt); }); S.done(g); group.add(g); times.push(name + ' ' + Math.round(performance.now() - t) + ' ms ' + Math.round(g.children.reduce((a, m) => a + (m.geometry.index?.count || 0) / 3 * (m.count || 1), 0) / 100) / 10 + ' k (' + g.children.map(m => m.name + ' ' + Math.round((m.geometry.index?.count || 0) / 300) / 10).join(' ') + ')'); };
  build('townhall', (S, g) => civic.townHall(S, mats, g)); build('council', S => civic.councilHouse(S)); build('museum', S => civic.museum(S));
  build('stphilips', S => churches.stPhilips(S)); build('stmartins', S => churches.stMartins(S)); build('stpauls', S => spires.stPauls(S, W)); build('stchads', S => spires.stChads(S, W));
  build('bttower', S => towers.btTower(S)); build('hall', (S, g, put) => { towers.hallOfMemory(S, put, W, blocks); }); build('chamberlain', (S, g, put) => { towers.chamberlain(S, W, blocks); square.attwood(S, put, W, blocks); });
  build('square', (S, g, put) => { square.victoriaSquare(S, mats, put, W, blocks, rand); g.add(square.droplets(rand, time)); }); build('statues', (S, g, put) => square.statues(S, mats, put, W, blocks)); build('trio', (S, g, put) => square.trio(S, put, W, blocks));
  build('bull', (S, g, put) => square.bull(S, put, W, blocks)); build('burnaby', (S, g, put) => square.burnaby(S, put, W, blocks)); build('oddments', (S, g, put) => square.oddments(S, put, W, blocks, rand));
  // Statues stand all over town: cut their meshes into pieces by place, and leave out the small ones that are too far off to see.
  const small = [], FAR = 240; for (const g of group.children) for (const m of [...g.children]) {
    if (!m.isMesh || m.isInstancedMesh) continue; const geo = m.geometry, P = geo.attributes.position; if (!geo.boundingSphere) geo.computeBoundingSphere();
    if (geo.boundingSphere.radius < 60) { if (['trio', 'bull'].includes(g.name) || ['bronze', 'carved', 'rust'].includes(m.name) && g.name !== 'council') small.push(m); continue; }
    if (g.name !== 'statues' && g.name !== 'oddments') continue; const cut = new Map(), ix = geo.index.array; for (let i = 0; i < ix.length; i += 3) { const k = Math.floor(P.getX(ix[i]) / 60) * 1000 + Math.floor(P.getZ(ix[i]) / 60); let l = cut.get(k); if (!l) cut.set(k, l = []); l.push(ix[i], ix[i + 1], ix[i + 2]); }
    g.remove(m); for (const l of cut.values()) { const q = new THREE.BufferGeometry(); for (const n in geo.attributes) q.setAttribute(n, geo.attributes[n]); q.setIndex(new THREE.BufferAttribute(new ix.constructor(l), 1)); const b = new THREE.Box3(), v = new THREE.Vector3(); for (const i of l) b.expandByPoint(v.fromBufferAttribute(P, i)); q.boundingBox = b; q.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); const o = new THREE.Mesh(q, m.material); o.name = m.name; o.castShadow = m.castShadow; o.receiveShadow = m.receiveShadow; o.matrixAutoUpdate = false; g.add(o); small.push(o); }
  }
  let tris = 0, calls = 0; group.traverse(o => { if (o.isMesh) { calls++; tris += (o.geometry.index.count / 3) * (o.count || 1); } }); console.info('landmarks: ' + times.join(', ') + ` | build ${Math.round(performance.now() - t0)} ms, ${calls} meshes, ${Math.round(tris / 1000)} k tris`);
  return { group, blocks, stats: { calls, tris, times }, update(dt, t) { time.value = t; const e = ctx.camera.position; for (const m of small) { const c = m.geometry.boundingSphere; m.visible = Math.hypot(c.center.x - e.x, c.center.z - e.z) < FAR + c.radius; } } };
}
