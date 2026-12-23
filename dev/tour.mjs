// node dev/tour.mjs outPrefix [-q "extra query"] [-s 1280x720] [-f: no display limit, so the ms are the real cost] name=x,z,h,yaw,pitch ...   Loads the city ONCE and photographs many views. Much faster than shot.mjs.
import puppeteer from 'puppeteer-core'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const a = process.argv.slice(2), pre = a.shift(); let q = '', W = 1280, H = 720, free = false; const views = [];
while (a.length) { const k = a.shift(); if (k === '-q') q = '&' + a.shift(); else if (k === '-f') free = true; else if (k === '-s') [W, H] = a.shift().split('x').map(Number); else { const i = k.indexOf('='); views.push([k.slice(0, i), k.slice(i + 1).split(',').map(Number)]); } }
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
const slot = path.join(os.tmpdir(), 'brum-tour-' + path.basename(pre).replace(/\W/g, '')); /* a profile of its own keeps compiled shaders between runs */
const b = await puppeteer.launch({ executablePath: exe, userDataDir: slot, headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', `--window-size=${W},${H}`, ...(free ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : [])] });
try {
  const p = await b.newPage(); await p.setViewport({ width: W, height: H }); const log = [], times = []; p.on('console', m => { if (['error', 'warn'].includes(m.type())) log.push(m.text().slice(0, 900)); else if (/ ms$/.test(m.text())) times.push(m.text()); }); p.on('pageerror', e => log.push('PAGE ' + String(e.message).slice(0, 400)));
  const t0 = Date.now(); await p.goto('http://localhost:5199/?view=' + views[0][1].join(',') + q); try { await p.waitForFunction('window.__ready', { timeout: 55000 }); } catch { log.push('not ready in 55 s'); } await p.evaluate(() => document.getElementById('cover')?.remove()); console.log('loaded in', ((Date.now() - t0) / 1000).toFixed(1), 's |', times.join(', '));
  for (const [n, v] of views) {
    const s = await p.evaluate(async (v, free) => { const c = window.__ctx, raf = () => new Promise(r => requestAnimationFrame(r)); c.view = v; const e = performance.now() + 400; while (performance.now() < e) await raf(); const N = free ? 60 : 10, t = performance.now(); for (let i = 0; i < N; i++) await raf(); const r = c.renderer.info.render; return `${((performance.now() - t) / N).toFixed(1)} ms ${r.calls} calls ${(r.triangles / 1e6).toFixed(2)} M tris`; }, v, free);
    await p.screenshot({ path: `${pre}${n}.jpg`, type: 'jpeg', quality: 88 }); console.log(n, s);
  }
  const e = await p.evaluate(() => window.__ctx.errors); if (e.length || log.length) console.log('PROBLEMS', e.join('\n'), [...new Set(log)].slice(0, 8).join('\n')); else console.log('no errors');
} finally { await b.close(); }
