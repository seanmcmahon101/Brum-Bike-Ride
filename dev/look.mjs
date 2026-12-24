// node dev/look.mjs <out.jpg> x,z,height,yaw,pitch [more views]   Still pictures on the pretend phone in one go: <out>-0.jpg and so on. BASE picks the build; OLD=1 for one from before the parts came one after the other.
import puppeteer from 'puppeteer-core'; const [out, ...vs] = process.argv.slice(2), b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const p = await b.newPage(); p.on('pageerror', e => console.log('error', e.message)); await p.setViewport({ width: 390, height: 780, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await p.goto((process.env.BASE ?? 'http://127.0.0.1:5299/') + '?view=' + vs[0]);
  await p.waitForFunction(process.env.OLD ? 'window.__ready' : 'window.__whole', { timeout: 80000, polling: 250 });
  for (const [i, v] of vs.entries()) { const t = Date.now(); await p.evaluate(async v => { __ctx.view = v; const end = performance.now() + 5000, raf = () => new Promise(r => requestAnimationFrame(r)); for (let k = 0; k < 20; k++) await raf(); while (!__ctx.north.settled && performance.now() < end) await raf(); for (let k = 0; k < 40; k++) await raf(); }, v.split(',').map(Number)); await p.screenshot({ path: out.replace('.jpg', `-${i}.jpg`), type: 'jpeg', quality: 88 }); console.log(v, Date.now() - t + ' ms'); }
  console.log('errors', await p.evaluate(() => __ctx.errors));
} finally { await b.close(); }
