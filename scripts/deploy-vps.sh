#!/usr/bin/env bash
# Publica o portfólio na VPS como container, sem tocar no proxy reverso (80/443) nem nos outros projetos.
# Uso (Git Bash ou Linux):  bash scripts/deploy-vps.sh
# O servidor vem de _privado/deploy.env (fora do git) ou das variáveis HOST, PORTFOLIO_PORT e SITE_URL.
set -euo pipefail

cd "$(dirname "$0")/.."

if [ -f _privado/deploy.env ]; then
  # variáveis já definidas no ambiente têm prioridade sobre o arquivo
  while IFS='=' read -r k v; do
    case "$k" in ''|\#*) continue ;; esac
    [ -z "${!k:-}" ] && export "$k=$v"
  done < _privado/deploy.env
fi

HOST="${HOST:?Defina HOST (usuario@servidor) em _privado/deploy.env ou no ambiente}"
PORT="${PORTFOLIO_PORT:-8090}"
SITE_URL="${SITE_URL:?Defina SITE_URL em _privado/deploy.env ou no ambiente}"
REMOTE_DIR="${REMOTE_DIR:-/opt/portfolio}"

# 1) verifica e monta dist/ com o endereço real nas tags de prévia
node scripts/publicar.mjs --site-url="$SITE_URL"

# 2) envia só o necessário (nunca _privado/, dados/ ou qa/)
echo "Enviando para o servidor (${REMOTE_DIR}) ..."
tar -czf - Dockerfile .dockerignore docker-compose.yml deploy/nginx.conf dist \
  | ssh "$HOST" "set -e; mkdir -p ${REMOTE_DIR}; rm -rf ${REMOTE_DIR}/dist; tar -xzf - -C ${REMOTE_DIR}; printf 'PORTFOLIO_PORT=%s\n' '${PORT}' > ${REMOTE_DIR}/.env"

# 3) build e subida do container
ssh "$HOST" "set -e; cd ${REMOTE_DIR}; docker compose up -d --build; docker compose ps"

# 4) confere de fora (não depende do DNS)
sleep 3
HEALTH_URL="${HEALTH_URL:-http://${HOST#*@}:${PORT}/healthz}"
if curl -fsS "$HEALTH_URL" >/dev/null; then
  echo "Container no ar. Endereço público: ${SITE_URL}"
else
  echo "Container subiu, mas o /healthz não respondeu de fora. Confira o firewall (porta ${PORT})." >&2
  exit 1
fi
