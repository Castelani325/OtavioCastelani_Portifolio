/* Gera assets/img/og-image.png (prévia do link no LinkedIn, WhatsApp, e-mail) a partir de docs-fonte/og/og-image.html.
   Uso:  node scripts/gerar-imagem-og.mjs
   Tira a captura em 1200×630 pelo Edge ou Chrome sem janela (protocolo DevTools).
   Outro navegador: defina BROWSER com o caminho do executável. Sem dependências. */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');
const src = join(root, 'docs-fonte', 'og', 'og-image.html');
const out = join(root, 'assets', 'img', 'og-image.png');
const W = 1200, H = 630;

const browser = [
  process.env.BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean).find((p) => existsSync(p));
if (!browser) { console.error('Nenhum Edge ou Chrome encontrado. Defina BROWSER.'); process.exit(1); }
if (!existsSync(src)) { console.error('Não existe: docs-fonte/og/og-image.html'); process.exit(1); }

const profile = mkdtempSync(join(tmpdir(), 'og-perfil-'));
const port = 9400 + Math.floor(Math.random() * 400);
const proc = spawn(browser, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  '--no-first-run', '--hide-scrollbars', '--allow-file-access-from-files', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let target;
for (let i = 0; i < 60 && !target; i++) {
  try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch { /* ainda subindo */ }
  if (!target) await sleep(200);
}
if (!target) { proc.kill(); console.error('O navegador não respondeu.'); process.exit(1); }

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const pending = new Map();
ws.addEventListener('message', (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });

await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
const loaded = new Promise((r) => { const h = (ev) => { if (JSON.parse(ev.data).method === 'Page.loadEventFired') { ws.removeEventListener('message', h); r(); } }; ws.addEventListener('message', h); });
await send('Page.navigate', { url: pathToFileURL(src).href });
await loaded;

// fontes carregadas e nenhum texto saindo do quadro de 1200×630
const check = await send('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression:
  `document.fonts.ready.then(() => ({
    fonts: [...document.fonts].filter(f => f.status === 'error').map(f => f.family),
    out: [...document.querySelectorAll('h1, p, .stat')].filter(e => { const r = e.getBoundingClientRect(); return r.right > ${W} - 24 || r.bottom > ${H} - 24; }).map(e => e.textContent.trim().slice(0, 40)) }))` });
const v = check.result.result.value;
let failed = false;
if (v.fonts.length || v.out.length) {
  console.error(`og-image: ${[...v.fonts.map((f) => 'fonte ' + f), ...v.out.map((t) => 'fora do quadro: ' + t)].join('; ')}`);
  failed = true;
} else {
  const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: W, height: H, scale: 1 } });
  writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
  console.log('OK  assets/img/og-image.png');
}

ws.close(); proc.kill();
await sleep(300);
try { rmSync(profile, { recursive: true, force: true }); } catch { /* o navegador pode segurar o perfil por um instante */ }
process.exit(failed ? 1 : 0);
