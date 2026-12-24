// Puts the city together and runs it. Each part of the world is a module with create(ctx) -> { group?, update?(dt, t) }.
import * as THREE from 'three';
import { loadWorld } from './world.js';
import { daylight, sky as heaven } from './daylight.js';
import { horizon } from './horizon.js';
import { readNorth, openNorth } from './north.js';
import { painter } from './paint.js'; import { slim, thin } from './slim.js'; import { reach } from './reach.js'; import { warm } from './warm.js';
const q = new URLSearchParams(location.search), canvas = document.getElementById('view'), cover = document.getElementById('cover');
const say = t => { const p = cover?.querySelector('p'); if (p) p.textContent = t; };
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .94;
renderer.debug.checkShaderErrors = import.meta.env.DEV;   // asking for errors makes the page wait for the driver, program by program
const phone = matchMedia('(pointer: coarse)').matches; let ratio = Math.min(devicePixelRatio, phone ? 1.5 : 2); renderer.setPixelRatio(ratio);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(68, 1, .06, 5000); scene.fog = new THREE.FogExp2(0xb4c3d0, .0006);
const loader = new THREE.TextureLoader(), aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
/** A picture from public/tex, repeating. colour = true for albedo pictures. */
const load = async (f, colour = false) => { const t = await loader.loadAsync(import.meta.env.BASE_URL + 'tex/' + f); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (colour) t.colorSpace = THREE.SRGBColorSpace; if (t.image.width > 512) t.image = thin(t.image); return t; };
const parts = import.meta.glob('./{steps,buildings,landmarks,trees,verge,sites,street,lanes,traffic,people,bike,hud}.js'), kits = import.meta.glob('./north/{decks,houses,big,sights,yards,greens}.js'), only = q.get('only')?.split(',');
const ctx = { THREE, renderer, scene, camera, load, q, phone, shadowFar: { value: new THREE.Vector2(70, 100) }, mods: {}, lite: q.has('lite'), player: { pos: new THREE.Vector3(), heading: 0, speed: 0, started: false }, errors: [] }; window.__ctx = ctx; window.__whole = false;
function size() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 82 : 68; camera.updateProjectionMatrix(); } addEventListener('resize', size); size();

async function start() {
  const hdr = heaven(import.meta.env.BASE_URL + 'tex/sky.webp', phone), W = ctx.W = await loadWorld(); ctx.sunDir = W.sunDir;
  const sky = await hdr;
  const turn = -W.meta.turn, pmrem = new THREE.PMREMGenerator(renderer);
  scene.background = sky; scene.environment = pmrem.fromEquirectangular(sky).texture; pmrem.dispose();
  scene.backgroundRotation.y = scene.environmentRotation.y = turn; scene.environmentIntensity = .78; scene.backgroundIntensity = 1.48;
  // Warm light reflected up from stone and brick reaches the underside of foliage, faces and cornices.
  scene.add(new THREE.HemisphereLight(0xdceaff, 0xffe3c6, .37));
  const sun = ctx.sun = new THREE.DirectionalLight(0xfff4e6, 4.65); sun.castShadow = true; sun.shadow.mapSize.setScalar(phone ? 2048 : 4096); const S = 100; Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 460 }); sun.shadow.bias = -.00018; sun.shadow.normalBias = .03; sun.shadow.radius = 1.35; scene.add(sun, sun.target);
  const render = daylight(ctx), paint = ctx.paint = painter(ctx, render.target), north = await readNorth(ctx, W);
  const mods = { ground: () => import('./ground.js') }; for (const k in parts) mods[k.slice(2, -3)] = parts[k];
  for (const k in mods) if (k === 'ground' || !only || only.includes(k)) mods[k] = (p => () => p)(mods[k]());   // fetch all parts of the program at once
  const words = { ground: 'Laying the roads', steps: 'Sweeping the steps', buildings: 'Putting up the buildings', landmarks: 'Polishing the Town Hall', trees: 'Planting the trees', verge: 'Watering the verges', sites: 'Swinging the cranes', street: 'Setting out the bollards', lanes: 'Dressing the back streets', traffic: 'Waking the tram', people: 'Calling everyone in to town', bike: 'Pumping up the tyres', hud: 'Nearly there' };
  const make = async (k, c) => {
    if (!mods[k] || only && k !== 'ground' && !only.includes(k)) return; const t = performance.now(); try { const m = await (await mods[k]()).create(c); if (m.group) { if (k === 'ground') m.group.renderOrder = 1; /* paint the ground last: most of it is hidden */ paint.add(m.group); } ctx.mods[k] = m; if (k === 'lanes' && c !== ctx) slim(ctx, k); if (m.group) { scene.add(m.group); if (c !== ctx) { m.group.visible = false; await paint.ready(20000); m.group.visible = !ctx.north?.asleep(k); } } console.log(k, Math.round(performance.now() - t) + ' ms', 'at ' + Math.round(performance.now())); } catch (e) { ctx.errors.push(k + ': ' + (e.stack || e)); console.error(k, e); }
  };
  // The ride begins as soon as the streets, the buildings and the bike are there. Traffic, people, the back streets' clutter and the outskirts follow while you look round, unless the start is out there or somebody is measuring.
  const at = q.get('at')?.split(',').map(Number), soon = !q.has('view') && !q.has('whole') && !only && (!at || W.inside(...at)), LATE = soon ? ['lanes', 'traffic', 'people'] : [], town = Object.assign(Object.create(ctx), { W });   // town: these know only the centre
  for (const k of ['ground', 'steps', 'buildings', 'landmarks', 'trees', 'verge', 'sites', 'street', 'lanes', 'traffic', 'people', 'bike', 'hud']) {
    if (k === 'bike' && north) { say('Building Erdington'); await new Promise(r => setTimeout(r)); const t = performance.now(); try { await openNorth(ctx, north, kits, soon); } catch (e) { ctx.errors.push('north: ' + (e.stack || e)); console.error('north', e); } console.log('north', Math.round(performance.now() - t) + ' ms'); }   // the modules before this one know only the centre; the bike rides everywhere
    if (LATE.includes(k)) continue; say(words[k]); await new Promise(r => setTimeout(r)); await make(k, ctx);
  }
  const later = async () => { for (const k of LATE) { await new Promise(r => setTimeout(r, 60)); await make(k, town); } if (soon) await ctx.north?.furnish?.(); const t = performance.now(), n = await warm(ctx, render); console.log(`first pictures of ${n} things`, Math.round(performance.now() - t) + ' ms'); window.__whole = true; console.log('all there', 'at ' + Math.round(performance.now())); };
  const H = horizon(ctx), near = reach(ctx); slim(ctx);
  // ?view=x,z,height above ground,yaw,pitch: a still camera. Yaw 0 looks north (-z), 90 east; pitch in degrees, up is positive.
  ctx.view = q.get('view')?.split(',').map(Number); const v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), right = new THREE.Vector3().crossVectors(up, W.sunDir).normalize(), upl = new THREE.Vector3().crossVectors(W.sunDir, right);
  let last = performance.now(), T = 0, slow = 0, frames = 0; const fixed = q.has('view');
  function frame(now) {
    const dt = Math.min((now - last) / 1000, .1); last = now; T += dt; ctx.time = T;
    if (ctx.view) { const W = ctx.W, [x, z, h = 1.7, yaw = 0, pitch = 0] = ctx.view, a = yaw * Math.PI / 180, b = pitch * Math.PI / 180; camera.position.set(x, W.y(x, z) + h, z); camera.lookAt(x + Math.sin(a) * Math.cos(b), camera.position.y + Math.sin(b), z - Math.cos(a) * Math.cos(b)); ctx.player.pos.set(x, W.y(x, z), z); ctx.player.heading = a; }
    H.update(); near(); ctx.horizon = H; ctx.north?.update(dt, T);
    for (const k in ctx.mods) if ((!ctx.player.paused || k === 'hud') && !ctx.north?.asleep(k)) try { ctx.mods[k].update?.(dt, T); } catch (e) { if (ctx.errors.length < 20) { ctx.errors.push(k + ' update: ' + (e.stack || e)); console.error(k, e); } }
    camera.getWorldDirection(v); v.y = 0; v.normalize().multiplyScalar(62).add(camera.position); const tx = 2 * S / sun.shadow.mapSize.x, a = Math.round(v.dot(right) / tx) * tx, b = Math.round(v.dot(upl) / tx) * tx, c = v.dot(W.sunDir); v.copy(right).multiplyScalar(a).addScaledVector(upl, b).addScaledVector(W.sunDir, c); sun.target.position.copy(v); sun.position.copy(v).addScaledVector(W.sunDir, 260);
    // The shadows are drawn every second frame. Their map keeps its own place in the city, so what stands still never shows it.
    sun.shadow.autoUpdate = false; if (frames % 2 === 0 || frames < 12 || fixed && !q.has('half')) sun.shadow.needsUpdate = true;
    if (paint.waiting && window.__whole && frames % 20 === 19) paint.update(); render(); frames++;
    if (!fixed && T > 3 && window.__whole) { slow = slow * .97 + dt * .03; if (frames % 60 === 0 && slow > .024) { if (ratio > .8) { ratio *= .88; renderer.setPixelRatio(ratio); size(); } else if (!ctx.lite && slow > .03 && T > 8) ctx.lite = true; } }
    if (frames === 8) { window.__ready = true; later().catch(e => { ctx.errors.push('later: ' + (e.stack || e)); console.error(e); }); cover?.classList.add('gone'); setTimeout(() => cover?.remove(), 700); }
    requestAnimationFrame(frame);
  }
  if (!q.has('serial')) { say('Mixing the paint'); const t = performance.now(); try { paint.add(scene); const left = await paint.ready(20000); ctx.painted = renderer.info.programs.map(p => p.cacheKey); if (left) console.warn(left + ' shaders were not ready'); } catch (e) { console.warn('shaders', e); } console.log('shaders', Math.round(performance.now() - t) + ' ms', 'at ' + Math.round(performance.now())); last = performance.now(); }
  requestAnimationFrame(frame);
}
start().catch(e => { ctx.errors.push(String(e.stack || e)); console.error(e); say('This browser could not start the ride. Try an up-to-date Chrome, Edge, Firefox or Safari with hardware acceleration turned on.'); });
