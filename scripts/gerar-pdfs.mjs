/* Gera os PDFs de assets/docs/ a partir das páginas HTML de docs-fonte/.
   Uso:  node scripts/gerar-pdfs.mjs                 (todas as páginas)
         node scripts/gerar-pdfs.mjs nome.html ...   (só as indicadas)
   Imprime pelo Edge ou Chrome sem janela (protocolo DevTools), com fundo e tamanho A4 do CSS.
   Outro navegador: defina BROWSER com o caminho do executável. Sem dependências. */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');
const srcDir = join(root, 'docs-fonte');
const outDir = join(root, 'assets', 'docs');

const candidates = [
  process.env.BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const browser = candidates.find((p) => existsSync(p));
if (!browser) { console.error('Nenhum Edge ou Chrome encontrado. Defina BROWSER.'); process.exit(1); }

const pages = process.argv.slice(2).length
  ? process.argv.slice(2).map((f) => basename(f))
  : readdirSync(srcDir).filter((f) => f.endsWith('.html'));
if (!pages.length) { console.error('Nada para gerar em docs-fonte/.'); process.exit(1); }

const profile = mkdtempSync(join(tmpdir(), 'pdf-perfil-'));
const port = 9400 + Math.floor(Math.random() * 400);
const proc = spawn(browser, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  '--no-first-run', '--allow-file-access-from-files', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let target;
for (let i = 0; i < 60 && !target; i++) {
  try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch { /* ainda subindo */ }
  if (!target) await sleep(200);
}
if (!target) { proc.kill(); console.error('O navegador não respondeu.'); process.exit(1); }

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const pending = new Map(); const problems = [];
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') problems.push(m.params.entry.text + ' ' + (m.params.entry.url || ''));
  if (m.method === 'Runtime.exceptionThrown') problems.push(m.params.exceptionDetails.text);
});
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Page.enable'); await send('Log.enable'); await send('Runtime.enable');

let failed = false;
for (const name of pages) {
  const file = join(srcDir, name);
  if (!existsSync(file)) { console.error(`Não existe: docs-fonte/${name}`); failed = true; continue; }
  problems.length = 0;
  const loaded = new Promise((r) => { const h = (ev) => { if (JSON.parse(ev.data).method === 'Page.loadEventFired') { ws.removeEventListener('message', h); r(); } }; ws.addEventListener('message', h); });
  await send('Page.navigate', { url: pathToFileURL(file).href });
  await loaded;
  const check = await send('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression:
    `document.fonts.ready.then(() => ({ fonts: [...document.fonts].filter(f => f.status !== 'loaded').map(f => f.family + ' ' + f.status),
      imgs: [...document.images].filter(i => !i.complete || !i.naturalWidth).map(i => i.getAttribute('src')),
      overflow: [...document.querySelectorAll('.page')].map((p, i) => p.scrollHeight > p.clientHeight + 1 ? 'página ' + (i + 1) : null).filter(Boolean) }))` });
  const v = check.result.result.value;
  const used = (v.fonts || []).filter((f) => !f.endsWith('unloaded'));
  if (used.length || v.imgs.length || v.overflow.length || problems.length) {
    console.error(`${name}: ${[...used.map((f) => 'fonte ' + f), ...v.imgs.map((s) => 'imagem ' + s), ...v.overflow.map((p) => 'texto passa do fim da ' + p), ...problems].join('; ')}`);
    failed = true; continue;
  }
  const pdf = await send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true, displayHeaderFooter: false, generateDocumentOutline: true });
  const out = join(outDir, name.replace(/\.html$/, '.pdf'));
  writeFileSync(out, Buffer.from(pdf.result.data, 'base64'));
  console.log(`OK  assets/docs/${basename(out)}`);
}

ws.close(); proc.kill();
await sleep(300);
try { rmSync(profile, { recursive: true, force: true }); } catch { /* o navegador pode segurar o perfil por um instante */ }
process.exit(failed ? 1 : 0);
