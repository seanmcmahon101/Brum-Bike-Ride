// node dev/view.mjs   Loads the ride as a player would, times it, and checks the V key: saddle first, behind the rider after V, saddle again after V.
import puppeteer from 'puppeteer-core'; import os from 'node:os'; import path from 'node:path';
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', userDataDir: path.join(os.tmpdir(), 'brum-tour-view'), headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--window-size=1280,720'] });
try { const p = await b.newPage(), log = [], wait = s => new Promise(r => setTimeout(r, s * 1000)); p.on('console', m => { if (m.type() === 'error') log.push(m.text().slice(0, 300)); }); p.on('pageerror', e => log.push('PAGE ' + e.message)); await p.setViewport({ width: 1280, height: 720 });
  for (const n of ['first load', 'second load']) { const t = Date.now(); await p.goto('http://localhost:5199/?go=1'); await p.waitForFunction('window.__ready', { timeout: 55000 }); console.log(n, ((Date.now() - t) / 1000).toFixed(1), 's'); }
  await p.evaluate(() => window.__ctx.mods.bike.goTo(192, 192, 205 * Math.PI / 180)); await wait(4); const off = () => p.evaluate(() => { const c = window.__ctx, q = c.camera.position, o = c.player.pos; return +Math.hypot(q.x - o.x, q.z - o.z).toFixed(2); }); const d = [];
  for (const n of ['a', 'b', 'c']) { d.push(await off()); await p.screenshot({ path: `dev/out/now/v-${n}.jpg`, type: 'jpeg', quality: 88 }); await p.keyboard.press('KeyV'); await wait(1.5); }
  console.log('camera to bike, m:', d.join(' -> '), d[0] < 1 && d[1] > 1.5 && d[2] < 1 ? 'V WORKS' : 'V FAILS'); console.log(log.length ? log.join('\n') : 'no errors', await p.evaluate(() => window.__ctx.errors));
} finally { await b.close(); }
