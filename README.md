# Otávio Castelani — Portfolio

**Live:** https://otaviocastelani.com.br · English by default, Portuguese via the EN/PT toggle or `?lang=pt`.

[![Portfolio preview](assets/img/og-image.png)](https://otaviocastelani.com.br)

A single static page in a *blueprint* style, with each section drawn as a technical-drawing sheet. It is plain HTML, CSS and JavaScript: no framework, no dependencies and no build step to run it. In production it is served by an unprivileged nginx container.

## Run it locally

All you need is Node.js 18 or newer for the checks. There is no `npm install`.

```bash
python -m http.server 8000      # or any static server; open http://localhost:8000
node scripts/verificar.mjs      # run before every commit
```

- **Mobile view:** DevTools → device toolbar → 375, 390 or 430 px. The site is mobile-first.
- **On a phone:** `python -m http.server 8000 --bind 0.0.0.0`, then open `http://YOUR-PC-IP:8000` on the same Wi-Fi.
- **Same as production** (security headers included):

  ```bash
  node scripts/publicar.mjs --site-url=http://localhost:8090
  docker compose build
  docker run --rm -p 127.0.0.1:8090:8080 portfolio-web:latest
  ```

  Then open http://localhost:8090. The compose file publishes no port: on the server, the reverse proxy reaches the container over a Docker network.

## Project layout

```
index.html              the page (English text; every number is a <span class="num" data-metric>)
robots.txt, sitemap.xml for search engines (__SITE_URL__ is filled in by the build)
assets/css/styles.css   mobile-first styles and sheet themes: dark, paper, hull, manual, orange
assets/js/main.js       language toggle, counters, scroll animations, copy-e-mail button
assets/js/i18n-pt.js    Portuguese strings, keyed by data-i18n
assets/fonts/           self-hosted fonts (OFL): Barlow, Barlow Condensed, IBM Plex Mono, Caveat Brush, Saira Stencil One
assets/img/             favicon, Apple icon, social preview (og-image.png, 1200×630)
assets/img/fotos/       photos as WebP (240–1600 px), stripped of metadata
assets/img/stack/       technology icons
assets/docs/            résumé and case studies (PDF, EN and PT; the button opens the page's language)
docs-fonte/             HTML sources of the PDFs (case studies in English, SAMAer article in EN and PT, résumé in EN and PT), with fonts and images (not published)
docs-fonte/og/          HTML source of the link-preview image (og-image.png)
dados/                  source of truth for every number on the page (not published)
scripts/verificar.mjs   consistency and privacy checks (see below)
scripts/gerar-pdfs.mjs  prints docs-fonte/*.html to assets/docs/*.pdf with headless Edge or Chrome
scripts/gerar-imagem-og.mjs  renders docs-fonte/og/og-image.html to assets/img/og-image.png (1200×630)
scripts/publicar.mjs    builds dist/ (index.html, robots.txt, sitemap.xml and assets/ only) and fills in __SITE_URL__
scripts/deploy-vps.sh   ships dist/ to the server and restarts the container
Dockerfile, docker-compose.yml, deploy/nginx.conf, .dockerignore   the container
.github/workflows/ci.yml   runs verificar.mjs and the build on every pull request and push to main
```

Code comments and script output are in Portuguese.

## How the page works

- **Text and translation:** English lives in `index.html`. Each translatable element has a `data-i18n` key, and the Portuguese text sits under the same key in `assets/js/i18n-pt.js`. Attributes such as `alt` use `data-i18n-attr="alt:key"`.
- **Numbers:** each number on the page has an entry in `dados/perfil.json` or `dados/projetos.json`. The entry holds the value, the source and a type: `verificado` (documented), `informado` (stated by the author) or `estimativa`. A visible tag next to the number shows that type.
- **Everything in `assets/` goes live.** The build copies the whole folder, so a file is reachable by URL even if the page never shows it. Anything that should not be public must stay out of `assets/`.

## Checks: `scripts/verificar.mjs`

Run it before every commit. GitHub Actions also runs it, together with the build, on every pull request and every push to `main` (the `verify` check). It exits with an error if any of these fail:

- every number on the page matches its JSON entry (value, decimals, type and tag);
- every `data-i18n` key has a Portuguese translation;
- no personal or internal data appears in the published files (unauthorized phone numbers, e-mail addresses, CPF, internal names);
- every referenced file exists, and every image has `alt`, `width` and `height`.

Some of the privacy patterns are sensitive themselves, so they are kept outside the repository. Without them the script still runs and prints a warning that it skipped that part.

## Contributing

1. Create a branch and open a pull request against `main`.
2. Run `node scripts/verificar.mjs` and look at the page at 375 px and 1280 px, in both EN and PT.
3. When you change a number, change it in `dados/*.json` and in `index.html` (`data-value` plus the visible text).
4. When you add text, add its key to `i18n-pt.js`.
5. Do not edit the inline `<script>` in `<head>`: the CSP in `deploy/nginx.conf` allows it by hash. If you must change it, update the hash too.
6. Never commit `_privado/`, `dist/` or `qa/`. All three are in `.gitignore`; if `git status` ever lists them, stop and check the ignore file.

Only the author publishes. Server access is not part of this repository.

## Deployment (author only)

`bash scripts/deploy-vps.sh` reads the server settings from a private `_privado/deploy.env`, which is not in git:

```
HOST=user@server
SITE_URL=https://your-domain
```

The script then:

1. runs the checks;
2. builds `dist/`;
3. sends only `dist/` and the container files;
4. runs `docker compose up -d --build`;
5. tests `/healthz` inside the server, then through the public HTTPS address.

- **Container:** unprivileged nginx, read-only filesystem, no capabilities, 64 MB memory limit.
- **Headers:** strict CSP, nosniff, frame deny, long cache for fonts, images and PDFs.
- **HTTPS:** handled by a reverse proxy already running on the server. It reaches the container over the `portfolio_default` Docker network; no port is published on the host, so the site is never served over plain HTTP.

## Accessibility and performance

- With `prefers-reduced-motion`, no animation runs and everything renders in its final state.
- Touch targets are at least 44 px, body text at least 16 px, and text contrast targets WCAG AA.
- Continuous animations run only on screens 1024 px and wider, and pause when off-screen.
- Images are lazy-loaded with fixed dimensions, so the layout does not shift while they load.
- There are no third-party requests: no trackers, cookies, analytics or external fonts.

## Usage and rights

You are welcome to read the code and learn from its structure.

The personal content is **not** licensed for reuse. This covers:

- photographs;
- texts, résumé and case studies;
- the visual identity.

All rights reserved, © Otávio Castelani. Fonts keep their own licenses (SIL Open Font License); technology icons belong to their respective owners.
