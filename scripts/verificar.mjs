#!/usr/bin/env node
/* Verificação do portfólio, sem dependências.
   Uso: node scripts/verificar.mjs
   1. Todo número com data-metric no index.html existe em dados/*.json, com o mesmo valor, as mesmas casas decimais e o mesmo tipo.
   2. A etiqueta visível logo depois de cada número tem o tipo certo; toda estimativa abre uma fórmula que existe.
   3. Toda chave data-i18n tem tradução em assets/js/i18n-pt.js.
   4. Nenhum dado sensível (e-mail pessoal, telefone, CPF, nomes de servidores internos, clientes da Venttos) no que vai ser publicado.
   5. Arquivos referenciados existem. Placeholders pendentes aparecem como AVISO. */
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(resolve(root, p), 'utf8');
const errors = [];
const warnings = [];
const ok = [];

/* ---------- dados ---------- */
const perfil = JSON.parse(read('dados/perfil.json'));
const projetos = JSON.parse(read('dados/projetos.json'));
const metrics = new Map();
const addMetric = (m, origem) => {
  if (metrics.has(m.id)) errors.push(`Métrica duplicada nos JSON: ${m.id}`);
  metrics.set(m.id, { ...m, origem });
};
(perfil.metricas || []).forEach((m) => addMetric(m, 'perfil.json'));
(projetos.projetos || []).forEach((p) => (p.metricas || []).forEach((m) => addMetric(m, `projetos.json/${p.id}`)));
(projetos.agregados || []).forEach((m) => addMetric(m, 'projetos.json/agregados'));

const TIPOS = ['verificado', 'informado', 'estimativa'];
for (const m of metrics.values()) {
  if (!TIPOS.includes(m.tipo)) errors.push(`${m.id}: tipo inválido "${m.tipo}"`);
  if (typeof m.valor !== 'number') errors.push(`${m.id}: valor não numérico`);
  if (!m.fonte) errors.push(`${m.id}: sem fonte`);
  if (m.tipo === 'estimativa' && !m.formula_ver && !(m.formula && m.premissas)) errors.push(`${m.id}: estimativa sem fórmula e premissas`);
  if (m.formula_ver && !metrics.has(m.formula_ver)) errors.push(`${m.id}: formula_ver aponta para id inexistente`);
}

/* ---------- página ---------- */
const html = read('index.html');
const attrs = (s) => Object.fromEntries([...s.matchAll(/([\w-]+)="([^"]*)"/g)].map((a) => [a[1], a[2]]));
const fmtEN = (v, d) => new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
const popoverIds = new Set([...html.matchAll(/<div[^>]*\bid="([^"]+)"[^>]*\bpopover\b/g)].map((m) => m[1]));

const shown = new Set();
let count = 0;
for (const m of html.matchAll(/<span\s+([^>]*\bclass="num"[^>]*)>([^<]*)<\/span>/g)) {
  const a = attrs(m[1]);
  const text = m[2].trim();
  const id = a['data-metric'];
  const where = `data-metric="${id}"`;
  count++;
  if (!id) { errors.push(`Número sem data-metric na página: "${text}"`); continue; }
  const j = metrics.get(id);
  if (!j) { errors.push(`${where}: não existe em dados/*.json`); continue; }
  shown.add(id);
  const d = Number(a['data-decimals'] || 0);
  if (Number(a['data-value']) !== j.valor) errors.push(`${where}: data-value ${a['data-value']} ≠ JSON ${j.valor}`);
  if (d !== (j.casas_decimais || 0)) errors.push(`${where}: casas decimais ${d} ≠ JSON ${j.casas_decimais || 0}`);
  if (text !== fmtEN(j.valor, d)) errors.push(`${where}: texto "${text}" ≠ "${fmtEN(j.valor, d)}"`);
  if (a['data-tipo'] !== j.tipo) errors.push(`${where}: data-tipo "${a['data-tipo']}" ≠ JSON "${j.tipo}"`);
  if (j.exibir === false) errors.push(`${where}: marcado como exibir:false no JSON, mas aparece na página`);
  // etiqueta visível seguinte
  const after = html.slice(m.index + m[0].length);
  const tag = after.match(/class="tag tag--(verificado|informado|estimativa)[^"]*"([^>]*)>/);
  if (!tag) errors.push(`${where}: nenhuma etiqueta depois do número`);
  else {
    if (tag[1] !== j.tipo) errors.push(`${where}: etiqueta seguinte é "${tag[1]}", JSON diz "${j.tipo}"`);
    if (j.tipo === 'estimativa') {
      const target = (tag[2].match(/popovertarget="([^"]+)"/) || [])[1];
      if (!target) errors.push(`${where}: estimativa sem botão que abre a fórmula`);
      else if (!popoverIds.has(target)) errors.push(`${where}: fórmula #${target} não existe`);
    }
  }
}
ok.push(`${count} números na página conferidos contra ${metrics.size} métricas dos JSON`);
const notShown = [...metrics.values()].filter((m) => !shown.has(m.id) && m.exibir !== false).map((m) => m.id);
if (notShown.length) ok.push(`Métricas nos JSON não exibidas (ok, informativo): ${notShown.join(', ')}`);

/* ---------- i18n ---------- */
const sandbox = { window: {} };
vm.runInNewContext(read('assets/js/i18n-pt.js'), sandbox);
const PT = sandbox.window.I18N_PT || {};
const keys = new Set([...html.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]));
for (const m of html.matchAll(/data-i18n-attr="([^"]+)"/g)) m[1].split(';').forEach((p) => keys.add(p.split(':')[1]));
const missing = [...keys].filter((k) => !(k in PT));
if (missing.length) errors.push(`Chaves sem tradução PT: ${missing.join(', ')}`);
const jsOnly = new Set(['meta.title', 'meta.desc', 'hud.p0', 'hud.p1', 'hud.p2']);
const orphans = Object.keys(PT).filter((k) => !keys.has(k) && !jsOnly.has(k));
if (orphans.length) warnings.push(`Chaves PT sem uso no HTML: ${orphans.join(', ')}`);
ok.push(`${keys.size} chaves de tradução, ${missing.length} faltando`);

/* ---------- dados sensíveis no que será publicado ---------- */
const publicFiles = ['index.html', 'assets/js/main.js', 'assets/js/i18n-pt.js', 'assets/css/styles.css', 'dados/perfil.json', 'dados/projetos.json'];
const EMAIL_PUBLICO = 'otavio.castelani@gmail.com'; // publicado por decisão do autor (29/11/2026)
// único telefone liberado pelo autor (WhatsApp, 30/11/2026), tratado logo abaixo
const forbidden = [[/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/, 'CPF']];
// Padrões sensíveis (outros telefones, servidores, nomes internos) ficam fora do git, em _privado/.
const privados = resolve(root, '_privado/verificacao-privada.json');
if (existsSync(privados)) {
  for (const p of JSON.parse(read('_privado/verificacao-privada.json')).proibidos || []) forbidden.push([new RegExp(p.regex, p.flags || ''), p.rotulo]);
  ok.push(`${forbidden.length - 1} padrões privados carregados de _privado/verificacao-privada.json`);
} else {
  warnings.push('_privado/verificacao-privada.json não encontrado: a varredura de servidores e nomes internos não rodou.');
}
for (const f of publicFiles) {
  const src = read(f).replaceAll('5512991320221', '').replaceAll('+55 12 99132-0221', '');
  const phone = src.match(/\+?55\s?\(?\d{2}\)?\s?9?\d{4}-?\d{4}/);
  if (phone) errors.push(`${f}: telefone não autorizado ("${phone[0]}")`);
  const otherEmails = [...src.matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g)].map((m) => m[0]).filter((e) => e.toLowerCase() !== EMAIL_PUBLICO);
  if (otherEmails.length) errors.push(`${f}: e-mail diferente do público encontrado ("${otherEmails[0]}")`);
  for (const [re, label] of forbidden) {
    // dados/ não é publicado: lá podem aparecer fontes internas; a página e os assets não
    if (f.startsWith('dados/') && /cliente|documento confidencial|servidor|nome interno/.test(label)) continue;
    const hit = src.match(re);
    if (hit) errors.push(`${f}: ${label} encontrado ("${hit[0]}")`);
  }
}
ok.push(`Varredura de dados sensíveis em ${publicFiles.length} arquivos (Venttos: nenhum número nem nome interno)`);
const venttosMetrics = [...metrics.keys()].filter((k) => k.startsWith('fabrica.'));
if (venttosMetrics.length) errors.push(`Métricas internas da Venttos nos JSON: ${venttosMetrics.join(', ')}`);

/* ---------- arquivos referenciados ---------- */
for (const m of html.matchAll(/(?:href|src)="((?:assets)\/[^"#?]+)"/g)) {
  if (!existsSync(resolve(root, m[1]))) errors.push(`Arquivo referenciado não existe: ${m[1]}`);
}
// links trocados por idioma (data-i18n-attr="href:chave"): o arquivo em português também precisa existir
for (const [k, v] of Object.entries(PT)) {
  if (typeof v === 'string' && v.startsWith('assets/') && !existsSync(resolve(root, v.split(/[#?]/)[0]))) errors.push(`Arquivo da versão PT não existe: ${v} (chave ${k})`);
}
for (const m of html.matchAll(/srcset="([^"]+)"/g)) {
  for (const part of m[1].split(',')) {
    const file = part.trim().split(/\s+/)[0];
    if (file && !existsSync(resolve(root, file))) errors.push(`Imagem do srcset não existe: ${file}`);
  }
}
const imgsSemAlt = [...html.matchAll(/<img\b(?![^>]*\balt=")[^>]*>/g)].length;
if (imgsSemAlt) errors.push(`${imgsSemAlt} imagem(ns) sem texto alternativo`);
const imgsSemDim = [...html.matchAll(/<img\b(?![^>]*\bwidth=")[^>]*>/g)].length;
if (imgsSemDim) errors.push(`${imgsSemDim} imagem(ns) sem width/height (salto de layout)`);

/* ---------- pendências conhecidas ---------- */
const siteUrlCount = (html.match(/__SITE_URL__/g) || []).length;
if (!siteUrlCount) warnings.push('index.html sem __SITE_URL__: as URLs absolutas da prévia (og:image) não serão ajustadas no build.');
else ok.push(`${siteUrlCount} ocorrências de __SITE_URL__ (trocadas pelo endereço real em scripts/publicar.mjs)`);
if (!html.includes(`mailto:${EMAIL_PUBLICO}`)) warnings.push('Botão de e-mail não encontrado no index.html.');

/* ---------- saída ---------- */
const line = (s, p) => console.log(`${p} ${s}`);
ok.forEach((s) => line(s, 'OK   '));
warnings.forEach((s) => line(s, 'AVISO'));
errors.forEach((s) => line(s, 'ERRO '));
console.log(errors.length ? `\n${errors.length} erro(s).` : '\nNenhum erro.');
process.exit(errors.length ? 1 : 0);
