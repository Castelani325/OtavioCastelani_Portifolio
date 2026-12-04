# Portfólio — Otávio Castelani

Página única e estática, em inglês com alternância para português, na estética *blueprint* (folhas de desenho técnico). Só HTML, CSS e JavaScript, sem framework e sem build. Sobe como um container nginx na VPS.

## Ver localmente

```bash
# na pasta do projeto
python -m http.server 8000      # abra http://localhost:8000
```

- **Versão mobile:** F12 → Ctrl+Shift+M → 375, 390 ou 430 px (o botão de girar mostra a paisagem).
- **No celular:** `python -m http.server 8000 --bind 0.0.0.0` e abra `http://IP-DO-PC:8000` na mesma rede Wi-Fi.
- **Português:** botão EN/PT no topo ou `?lang=pt`. A escolha fica salva no navegador.
- **Igual à produção (com os cabeçalhos de segurança):** `node scripts/publicar.mjs --site-url=http://localhost:8090` e depois `docker compose up -d --build` → http://localhost:8090.

## Estrutura

```
index.html              a página (inglês no HTML; todo número marcado com data-metric)
assets/css/styles.css   estilos mobile-first (folhas marinho/papel, marcas de corte, sombras duras)
assets/js/main.js       idioma, contadores, animações, fórmulas por toque, copiar e-mail
assets/js/i18n-pt.js    textos em português
assets/fonts/           Barlow, Barlow Condensed, IBM Plex Mono, Caveat Brush (OFL), locais
assets/img/             favicon, ícone Apple, imagem de prévia (og-image.png, 1200×630)
assets/img/fotos/       fotos recortadas em WebP (320 e 480 px), sem metadados; originais ficam em _privado/
assets/docs/            currículo EN (sem telefone) e estudos de caso (PDF)
dados/                  fonte da verdade dos números (não é publicada)
scripts/verificar.mjs   confere números × JSON, traduções, dados sensíveis e arquivos
scripts/publicar.mjs    gera dist/ (só index.html + assets/) e troca __SITE_URL__ pelo endereço real
scripts/deploy-vps.sh   envia dist/ para a VPS e sobe o container
Dockerfile, docker-compose.yml, deploy/nginx.conf, .dockerignore   o container
qa/capturas/            capturas de revisão (não publicar)
```

## Trocar um número

1. Altere o valor em `dados/projetos.json` ou `dados/perfil.json`.
2. Altere o mesmo número no `index.html` (`data-value` e o texto do `<span class="num">`). Se for estimativa, ajuste a fórmula (`f1`–`f7`) no HTML e em `i18n-pt.js`.
3. Rode `node scripts/verificar.mjs`. Ele aponta qualquer número fora do JSON e qualquer nome interno da Venttos na página.

## Publicar na VPS

1. Copie o modelo abaixo para `_privado/deploy.env` (a pasta `_privado/` fica fora do git):

   ```
   HOST=usuario@servidor
   PORTFOLIO_PORT=8090
   SITE_URL=https://seu-dominio
   ```

2. Rode `bash scripts/deploy-vps.sh`.

O script roda a verificação, monta `dist/` com o domínio nas tags de prévia, envia só `dist/` e os arquivos do container, sobe o container com `docker compose up -d --build` e testa o `/healthz`.

- **Container:** nginx sem root, sistema de arquivos só leitura, sem capabilities, 64 MB de memória.
- **Cabeçalhos:** CSP restrita, nosniff, frame-deny; cache longo para fontes e PDFs.
- **O que nunca vai para a imagem:** `_privado/` e `dados/` (o `.dockerignore` só deixa entrar `dist/` e a configuração do nginx).
- **HTTPS e DNS:** feitos por um proxy reverso já existente na VPS; os detalhes ficam em `_privado/README-servidor.md`.

## Pasta privada

`_privado/` guarda tudo o que é pessoal ou confidencial e nunca é versionado: material de apoio (currículos, propostas, documentos de trabalho, fotos originais), a configuração de publicação e os padrões sensíveis que `scripts/verificar.mjs` procura. Sem essa pasta, o site roda e a verificação funciona, só sem a varredura privada.

## Acessibilidade e desempenho

- **`prefers-reduced-motion`:** nenhuma animação roda; tudo aparece no estado final.
- **Fórmulas das estimativas:** abrem por toque, fecham tocando fora ou com Esc e funcionam pelo teclado.
- **Copiar e-mail:** funciona também em HTTP sem domínio (há uma alternativa para quando o navegador bloqueia a área de transferência).
- **Toque e texto:** alvos de toque ≥ 44 px; texto corrido ≥ 16 px; contraste AA nas folhas marinho, papel e laranja.
- **Sem dependências de JavaScript.** Animações contínuas só em telas ≥ 1024 px, pausadas fora da tela.
