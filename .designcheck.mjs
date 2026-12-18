import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9351;
const PROFILE = path.resolve('.chrome-design-check');
fs.rmSync(PROFILE, { recursive: true, force: true });
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`,
  '--no-first-run', '--no-default-browser-check', '--hide-scrollbars',
  '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', 'about:blank'
], { stdio: 'ignore' });

const sleep = ms => new Promise(r => setTimeout(r, ms));
let wsUrl = null;
for (let i = 0; i < 80 && !wsUrl; i++) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    wsUrl = list.find(t => t.type === 'page')?.webSocketDebuggerUrl;
  } catch {}
  if (!wsUrl) await sleep(150);
}
if (!wsUrl) { chrome.kill(); throw new Error('Chrome did not start'); }

const ws = new WebSocket(wsUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0;
const pending = new Map();
const exceptions = [];
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  else if (m.method === 'Runtime.exceptionThrown') exceptions.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text || 'exception');
};
const send = (method, params = {}) => new Promise((res, rej) => {
  const n = ++id;
  pending.set(n, m => m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result));
  ws.send(JSON.stringify({ id: n, method, params }));
});
const ev = async expr => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};
const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: !!ok, detail });
async function waitFor(expr, ms = 9000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await ev(expr)) return true; await sleep(150); }
  return false;
}
async function clickText(text) {
  return ev(`(() => { const t = ${JSON.stringify(text)}.toLowerCase();
    const el = [...document.querySelectorAll('button,a')].find(e => e.textContent.replace(/\\s+/g, ' ').trim().toLowerCase().includes(t));
    if (!el) return false; el.click(); return true; })()`);
}
async function shot(selector, file) {
  const r = await ev(`(() => { const b = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    return { x: b.left, y: b.top, width: b.width, height: b.height }; })()`);
  const png = await send('Page.captureScreenshot', { format: 'png', clip: { ...r, scale: 2 }, captureBeyondViewport: false });
  fs.writeFileSync(file, Buffer.from(png.data, 'base64'));
  return r;
}

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: pathToFileURL(path.resolve('index.html')).href });
  await sleep(4500);
  await clickText('ENTER DROP');
  await waitFor(`!!document.querySelector('.auth')`);
  await clickText('INSTANT DEMO ACCESS');
  await waitFor(`!!document.querySelector('.portal .enter')`, 10000);
  await clickText('ENTER DROP');
  check('app mounts', await waitFor(`!!document.querySelector('.app-hud')`, 12000));
  await sleep(1200);
  await clickText('MENU');
  await waitFor(`!!document.querySelector('.menu-drawer')`);
  await clickText('SPLIT-SWAP STUDIO');
  await waitFor(`!!document.querySelector('.studio-bar')`);
  await clickText('3D ORBITAL RIG');
  check('lab mounts', await waitFor(`!!document.querySelector('.orbital-stage canvas')`, 10000));
  await waitFor(`window.__m3d && window.__m3d.meshes > 0`, 10000);
  await sleep(1600);

  const info = await ev(`(() => {
    const st = document.querySelector('.orbital-stage'), cv = st.querySelector('canvas'), r = st.getBoundingClientRect();
    const cs = getComputedStyle(st);
    return { w: Math.round(r.width), h: Math.round(r.height), bg: cs.backgroundImage,
      canvas: [cv.width, cv.height], tele: getComputedStyle(document.querySelector('.orbital-tele')).color,
      m3d: window.__m3d };
  })()`);
  check('WebGL2 live', info.m3d?.webgl === 'webgl2', JSON.stringify(info.m3d));
  check('garment detail rendering', info.m3d?.meshes >= 45 && info.m3d?.triangles > 12000, `meshes=${info.m3d?.meshes} tris=${info.m3d?.triangles} draws=${info.m3d?.draws}`);
  check('editorial lightbox applied', /gradient/.test(info.bg) && info.w > 300, `${info.w}x${info.h} ${info.bg.slice(0, 80)}`);
  check('dark telemetry on light stage', /rgb\(36, 36, 40\)/.test(info.tele), info.tele);
  const labRect = await shot('.orbital-stage', '.shot-lab.png');
  const full = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.writeFileSync('.shot-app.png', Buffer.from(full.data, 'base64'));

  await clickText('TRY ON');
  check('try-on mounts', await waitFor(`!!document.querySelector('.vto')`));
  check('try-on 3D canvas', await waitFor(`!!document.querySelector('.vto-model canvas')`, 10000));
  await sleep(1300);
  const info2 = await ev(`(() => { const st = document.querySelector('.vto-stage'); const r = st.getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height), bg: getComputedStyle(st).backgroundImage, m3d: window.__m3d }; })()`);
  check('try-on model renders', info2.m3d?.triangles > 12000, `tris=${info2.m3d?.triangles}`);
  check('try-on lightbox applied', /gradient/.test(info2.bg), info2.bg.slice(0, 80));
  await shot('.vto-stage', '.shot-tryon.png');
  check('no runtime exceptions', exceptions.length === 0, JSON.stringify(exceptions));
  console.log('LAB RECT', JSON.stringify(labRect));
} finally {
  console.log('\n===== 3D DESIGN RESULTS =====');
  let pass = 0;
  for (const r of results) { console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? ' :: ' + r.detail : ''}`); if (r.ok) pass++; }
  console.log(`SUMMARY ${pass}/${results.length} // EXCEPTIONS ${exceptions.length}`);
  ws.close(); chrome.kill(); await sleep(400);
  try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch {}
  process.exitCode = pass === results.length ? 0 : 1;
}
