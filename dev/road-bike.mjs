// node dev/road-bike.mjs [out prefix]   Pictures of the bike from the side, behind, in front and the saddle, at rest and at speed. Needs the dev server.
import puppeteer from 'puppeteer-core';
const out = process.argv[2] ?? 'dev/out/road-', b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const p = await b.newPage(), log = []; p.on('pageerror', e => log.push(e.message)); p.on('console', m => m.type() === 'error' && log.push(m.text().slice(0, 300))); await p.setViewport({ width: 1280, height: 720 });
  await p.goto('http://localhost:5199/?go=1&only=bike,buildings,trees'); await p.waitForFunction('window.__ready', { timeout: 90000 }); await new Promise(r => setTimeout(r, 1500));
  const shot = n => p.screenshot({ path: `${out}${n}.jpg`, type: 'jpeg', quality: 90 });
  await shot('saddle');
  // the camera is put where we want it for one frame after the bike has set its own
  const from = (n, side, up, fwd, aimF = .45, aimY = .75, fov = 40) => p.evaluate((side, up, fwd, aimF, aimY, fov) => { const c = window.__ctx, B = c.mods.bike, u = B.__u ??= B.update; B.update = (dt, t) => { u(dt, t); const S = B.state, s = Math.sin(S.h), k = Math.cos(S.h), P = (r, f, y) => [S.x + k * r + s * f, S.y + y, S.z + s * r - k * f]; c.camera.position.set(...P(side, fwd, up)); c.camera.lookAt(...P(0, aimF, aimY)); c.camera.fov = fov; c.camera.updateProjectionMatrix(); B.group.traverse(o => { if (o.userData.head) o.material = o.userData.head; }); }; }, side, up, fwd, aimF, aimY, fov).then(() => new Promise(r => setTimeout(r, 500))).then(() => shot(n));
  await p.keyboard.press('KeyV'); await new Promise(r => setTimeout(r, 1500));
  await from('side', 3.1, 1.0, .45); await from('left', -3.1, 1.0, .45); await from('front', 1.6, 1.3, 3.2); await from('behind', .9, 1.4, -2.6); await from('close', 1.3, .9, 1.7, .7, .7);
  await p.evaluate(() => { const B = window.__ctx.mods.bike; B.update = B.__u; });
  console.log(log.length ? log : 'no errors');
} finally { await b.close(); }
