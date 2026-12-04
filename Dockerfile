# Portfólio estático servido por nginx sem privilégios de root.
# Antes do build: node scripts/publicar.mjs --site-url=https://otaviocastelani.com.br  (gera dist/)
FROM nginxinc/nginx-unprivileged:stable-alpine

COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY dist/ /usr/share/nginx/html/

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --retries=3 CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
