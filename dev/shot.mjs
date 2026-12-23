// node dev/shot.mjs out.png "view=-60,150,1.7,90,0&only=buildings" [more pairs...]   renders the running dev server to pictures; prints errors, draw calls, frame time
import puppeteer from 'puppeteer-core'; import fs from 'node:fs';
const a = process.argv.slice(2), exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
const b = await puppeteer.launch({ executablePath: exe, headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--window-size=1280,720'] });
try { for (let i = 0; i + 1 < a.length; i += 2) {
  const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 }); const log = []; p.on('console', m => { if (['error', 'warn'].includes(m.type())) log.push(m.text().slice(0, 600)); }); p.on('pageerror', e => log.push('PAGE ' + String(e.message).slice(0, 400)));
  await p.goto('http://localhost:5199/?' + a[i + 1]); try { await p.waitForFunction('window.__ready && !document.getElementById("cover")', { timeout: 55000 }); } catch { log.push('not ready in 55 s'); }
  const s = await p.evaluate(async () => { const n = 30, t = performance.now(); for (let i = 0; i < n; i++) await new Promise(r => requestAnimationFrame(r)); const c = window.__ctx, r = c?.renderer.info.render; return { ms: +((performance.now() - t) / n).toFixed(1), calls: r?.calls, tris: r?.triangles, errors: c?.errors }; });
  await p.screenshot({ path: a[i] }); console.log(a[i], JSON.stringify(s), [...new Set(log)].slice(0, 6).join('\n')); await p.close();
} } finally { await b.close(); }
