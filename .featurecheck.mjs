import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9352;
const PROFILE = path.resolve('.chrome-feature-check');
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
  const r = await ev(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null;
    const b = el.getBoundingClientRect(); return { x: b.left, y: b.top, width: b.width, height: b.height }; })()`);
  if (!r) return null;
  const png = await send('Page.captureScreenshot', { format: 'png', clip: { ...r, scale: 0.72 }, captureBeyondViewport: false });
  fs.writeFileSync(file, Buffer.from(png.data, 'base64'));
  return r;
}
async function escape() {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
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

  const layout = await ev(`(() => {
    const g = document.querySelector('.viewport-grid'), s = document.querySelector('.stage');
    const rails = [...document.querySelectorAll('.app-rail')];
    const t = document.querySelector('.live-ticker');
    const md = document.querySelector('.device > .fill'), dev = document.querySelector('.device');
    return { inner: [innerWidth, innerHeight], scrollY, grid: g && Math.round(g.getBoundingClientRect().width), stage: s && Math.round(s.getBoundingClientRect().width),
      device: dev && { x: Math.round(dev.getBoundingClientRect().left), w: Math.round(dev.getBoundingClientRect().width), h: Math.round(dev.getBoundingClientRect().height) },
      outer: md && { tf: getComputedStyle(md).transform, x: Math.round(md.getBoundingClientRect().left), w: Math.round(md.getBoundingClientRect().width) },
      gridX: g && Math.round(g.getBoundingClientRect().left),
      rails: rails.map(r => ({ w: Math.round(r.getBoundingClientRect().width), x: Math.round(r.getBoundingClientRect().left), d: getComputedStyle(r).display })),
      ticker: t && t.textContent.replace(/\\s+/g, ' ').trim(), tickerTop: t && Math.round(t.getBoundingClientRect().top) };
  })()`);
  check('desktop grid fills viewport', layout.grid >= 1000, JSON.stringify(layout));
  check('two telemetry rails visible', layout.rails.length === 2 && layout.rails.every(r => r.d === 'flex' && r.w > 200), JSON.stringify(layout.rails));
  check('stage grows on desktop', layout.stage >= 400, `stage=${layout.stage}`);
  check('live ticker events', /CROPPED BOMBER/.test(layout.ticker) && /SUNDAY MIDNIGHT WIPE/.test(layout.ticker) && layout.tickerTop < 110, layout.ticker?.slice(0, 160));
  await shot('.viewport-grid', '.shot-grid.png');
  await shot('.device', '.shot-full-grid.png');

  const ways = await ev(`(() => { const w = document.querySelector('.way-switch'); return { n: w?.querySelectorAll('button').length, on: w?.querySelector('button.on')?.textContent.trim() }; })()`);
  check('3-way switcher', ways.n === 3 && /WAY 01/.test(ways.on || ''), JSON.stringify(ways));
  await ev(`document.querySelectorAll('.way-switch button')[1].click()`);
  await sleep(500);
  const way2 = await ev(`(() => ({ cls: document.querySelector('.stage').className, note: document.querySelector('.way-note p')?.textContent }))()`);
  check('switcher updates mood/note', /way-1/.test(way2.cls) && /CROPPED BOMBER/.test(way2.note || ''), JSON.stringify(way2));

  const brand = await ev(`(() => { const el = document.querySelector('.callout .brand-link'); if (!el) return null; const name = el.textContent.trim(); el.click(); return name; })()`);
  check('brand label opens dossier', await waitFor(`!!document.querySelector('.dossier-panel')`), brand);
  const dossier = await ev(`(() => { const p = document.querySelector('.dossier-panel'); const r = p?.getBoundingClientRect();
    return { title: document.querySelector('.dossier-title')?.textContent, score: document.querySelector('.dossier-score')?.textContent.replace(/\\s+/g, ' ').trim(), pieces: document.querySelectorAll('.dossier-piece').length,
      rect: r && { x: Math.round(r.left), w: Math.round(r.width) }, tf: p && getComputedStyle(p).transform, op: p && getComputedStyle(p).opacity }; })()`);
  check('dossier score + pieces', (dossier.score || '').includes('99.4%') && (dossier.score || '').includes('0 STRIKES') && dossier.pieces > 0, JSON.stringify(dossier));
  await sleep(700);
  await shot('.dossier-panel', '.shot-dossier.png');
  await ev(`document.querySelector('.dossier-scrim').click()`);
  await sleep(400);

  await clickText('MENU');
  await waitFor(`!!document.querySelector('.menu-drawer')`);
  const menuArchive = await ev(`(() => { const el = [...document.querySelectorAll('.menu-item')].find(e => /ARCHIVE/.test(e.textContent)); if (!el) return false; el.click(); return true; })()`);
  check('archive menu item', menuArchive && await waitFor(`!!document.querySelector('.archive-scroll')`));
  const archive = await ev(`(() => ({ cards: document.querySelectorAll('.archive-card').length, names: [...document.querySelectorAll('.archive-name')].map(e => e.textContent), seal: document.querySelector('.archive-seal')?.textContent, brands: document.querySelectorAll('.archive-look .brand-link').length, text: document.querySelector('.archive-scroll')?.textContent }))({})`);
  check('vanished archive gallery', archive.cards === 3 && /DROP 013/.test(archive.text || '') && /VANISHED \/\/ SUNDAY 12:00 AM/.test(archive.seal || '') && archive.brands > 0, JSON.stringify(archive));
  await shot('.archive-scroll', '.shot-archive.png');
  await clickText('BACK TO DROP 014');
  await waitFor(`!!document.querySelector('.stage')`);

  await clickText('MENU');
  await waitFor(`!!document.querySelector('.menu-drawer')`);
  await clickText('SPLIT-SWAP STUDIO');
  await waitFor(`!!document.querySelector('.studio-bar')`);
  await sleep(900);
  const builder = await ev(`(() => ({ grids: document.querySelectorAll('.viewport-grid').length, matrix: !!document.querySelector('.matrix-open'),
    rails: [...document.querySelectorAll('.app-rail')].map(e => ({ w: Math.round(e.getBoundingClientRect().width), x: Math.round(e.getBoundingClientRect().left), op: getComputedStyle(e).opacity, view: e.closest('.viewport-grid').querySelector('.stage') ? 'grid' : 'builder', parentOp: getComputedStyle(e.closest('.viewport-grid')).opacity })) }))()`);
  check('builder rails + matrix trigger', builder.rails.filter(r => r.view === 'builder' && r.w > 0).length === 2 && builder.matrix, JSON.stringify(builder));
  await shot('.device', '.shot-full-builder.png');
  await ev(`document.querySelector('.matrix-open').click()`);
  check('matrix modal opens', await waitFor(`!!document.querySelector('.matrix-modal')`));
  const matrix = await ev(`(() => ({ cells: document.querySelectorAll('.matrix-cell').length, combos: [...document.querySelectorAll('.matrix-cell-head span')].map(e => e.textContent), send: document.querySelector('.matrix-send')?.textContent, brands: [...document.querySelectorAll('.matrix-cell-head .brand-link, .matrix-cell-foot .brand-link')].map(e => ({ text: e.textContent, w: Math.round(e.getBoundingClientRect().width), color: getComputedStyle(e).color, display: getComputedStyle(e).display })) }))({})`);
  check('4-fit matrix grid', matrix.cells === 4 && /COMBO 01/.test(matrix.combos[0]) && /COMBO 04/.test(matrix.combos[3]) && (matrix.send || '').includes('$89'), JSON.stringify(matrix));
  check('matrix brand credits visible', matrix.brands.length === 8 && matrix.brands.every(b => b.w > 0), JSON.stringify(matrix.brands));
  await sleep(700);
  await shot('.matrix-card', '.shot-matrix.png');
  await ev(`document.querySelector('.matrix-send').click()`);
  check('matrix send opens checkout', await waitFor(`!!document.querySelector('.sheet')`));
  await escape();
  await sleep(500);
  await clickText('CAPSULE');
  await waitFor(`!!document.querySelector('.cart-drawer')`);
  await sleep(350);
  const cart = await ev(`(() => ({ matrix: !!document.querySelector('.cart-matrix'), combos: document.querySelectorAll('.combo-row').length }))()`);
  check('cart carries 4 locked combos', cart.matrix && cart.combos === 4, JSON.stringify(cart));
  await ev(`document.querySelector('.drawer-close').click()`);
  await sleep(350);

  const sfx = await ev(`(() => { const b = document.querySelector('.sfx-btn'); return { text: b?.textContent.trim(), on: b?.getAttribute('aria-pressed') }; })()`);
  check('SFX toggle present', /SFX: ON/.test(sfx.text || '') && sfx.on === 'true', JSON.stringify(sfx));
  await ev(`document.querySelector('.sfx-btn').click()`);
  await sleep(250);
  const sfx2 = await ev(`(() => { const b = document.querySelector('.sfx-btn'); return { text: b?.textContent.trim(), on: b?.getAttribute('aria-pressed') }; })()`);
  check('SFX toggles off', /SFX: OFF/.test(sfx2.text || '') && sfx2.on === 'false', JSON.stringify(sfx2));
  await ev(`document.querySelector('.sfx-btn').click()`);

  await clickText('3D ORBITAL RIG');
  check('orbital rig mounts', await waitFor(`!!document.querySelector('.orbital-stage canvas')`, 10000));
  await waitFor(`window.__m3d && window.__m3d.meshes > 0`, 10000);
  await sleep(900);
  const three = await ev(`window.__m3d`);
  check('chrome rig renders', three && three.meshes > 30 && three.triangles > 9000, JSON.stringify(three));
  await shot('.orbital-stage', '.shot-rig.png');

  await clickText('MENU');
  await waitFor(`!!document.querySelector('.menu-drawer')`);
  await clickText('THE CORE GRID');
  await waitFor(`!!document.querySelector('.stage')`);
  await sleep(700);
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await sleep(800);
  const mobile = await ev(`(() => { const hud = document.querySelector('.app-hud'); const sfx = document.querySelector('.sfx-btn');
    return { rails: [...document.querySelectorAll('.app-rail')].filter(e => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0).length,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      hudOverflow: hud ? hud.scrollWidth - hud.clientWidth : -1,
      sfx: sfx ? { w: Math.round(sfx.getBoundingClientRect().width), text: sfx.textContent.trim() } : null,
      stage: document.querySelector('.stage') ? Math.round(document.querySelector('.stage').getBoundingClientRect().width) : 0 }; })()`);
  check('mobile layout intact', mobile.rails === 0 && mobile.overflow <= 0 && mobile.hudOverflow <= 0 && mobile.sfx && mobile.sfx.w > 0 && mobile.stage > 300, JSON.stringify(mobile));
  await shot('.stage', '.shot-mobile.png');
  check('no runtime exceptions', exceptions.length === 0, JSON.stringify(exceptions).slice(0, 1000));
} finally {
  console.log('\n===== DROP 014 FEATURE CHECK =====');
  let pass = 0;
  for (const r of results) { console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? ' :: ' + r.detail : ''}`); if (r.ok) pass++; }
  console.log(`SUMMARY ${pass}/${results.length} // EXCEPTIONS ${exceptions.length}`);
  ws.close(); chrome.kill(); await sleep(400);
  try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch {}
  process.exitCode = pass === results.length ? 0 : 1;
}
