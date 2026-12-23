// node dev/close.mjs   Close-ups of the rider: hands and sleeves from the saddle, and the back, side and front of the rider.
import puppeteer from 'puppeteer-core'; import os from 'node:os'; import path from 'node:path';
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', userDataDir: path.join(os.tmpdir(), 'brum-tour-view'), headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try { const p = await b.newPage(), log = []; p.on('pageerror', e => log.push(e.message)); await p.setViewport({ width: 1600, height: 900 }); await p.goto('http://localhost:5199/?go=1'); await p.waitForFunction('window.__ready', { timeout: 50000 }); await new Promise(r => setTimeout(r, 3600));
  await p.evaluate(() => { document.body.classList.add('bare'); window.__ctx.mods.bike.goTo(-69, -52, 5.41); }); await new Promise(r => setTimeout(r, 1200)); const cut = (n, x, y, w, h) => p.screenshot({ path: `dev/out/now/k-${n}.jpg`, type: 'jpeg', quality: 90, clip: { x, y, width: w, height: h } });
  await cut('1saddle', 300, 450, 800, 450); await cut('2saddle', 800, 450, 800, 450); await p.keyboard.press('KeyV'); await new Promise(r => setTimeout(r, 1500)); await cut('3chase', 500, 300, 640, 360 + 200);
  console.log(log.length ? log : 'no errors'); } finally { await b.close(); }
