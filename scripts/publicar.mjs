#!/usr/bin/env node
/* Monta a pasta dist/ só com o que vai ao ar: index.html e assets/.
   Uso: node scripts/publicar.mjs [--site-url=https://otaviocastelani.com.br]
   - roda scripts/verificar.mjs antes e não gera nada se houver erro;
   - troca __SITE_URL__ (canonical, og:image, JSON-LD) pelo endereço real;
   - nunca copia _privado/, dados/, qa/ nem scripts/. */
import { cpSync, rmSync, mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = process.argv.find((a) => a.startsWith('--site-url='));
const siteUrl = (arg ? arg.split('=')[1] : process.env.SITE_URL || 'https://otaviocastelani.com.br').replace(/\/+$/, '');
if (!/^https?:\/\/[^\s/]+/.test(siteUrl)) {
  console.error(`--site-url inválido: ${siteUrl}`);
  process.exit(1);
}

const check = spawnSync(process.execPath, [resolve(root, 'scripts/verificar.mjs')], { stdio: 'inherit' });
if (check.status !== 0) {
  console.error('\nVerificação com erro: dist/ não foi gerada.');
  process.exit(1);
}

const dist = resolve(root, 'dist');
if (existsSync(dist)) rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
cpSync(resolve(root, 'assets'), resolve(dist, 'assets'), { recursive: true });
const html = readFileSync(resolve(root, 'index.html'), 'utf8').replaceAll('__SITE_URL__', siteUrl);
writeFileSync(resolve(dist, 'index.html'), html);
console.log(`\ndist/ pronta para ${siteUrl}. Publique somente esta pasta.`);
