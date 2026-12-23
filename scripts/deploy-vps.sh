#!/usr/bin/env bash
# Publica o portfólio na VPS como container, sem tocar no proxy reverso (80/443) nem nos outros projetos.
# Uso (Git Bash ou Linux):  bash scripts/deploy-vps.sh
# O servidor vem de _privado/deploy.env (fora do git) ou das variáveis HOST e SITE_URL.
# O container não publica porta no host: o proxy chega a ele pela rede Docker portfolio_default.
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
SITE_URL="${SITE_URL:?Defina SITE_URL em _privado/deploy.env ou no ambiente}"
REMOTE_DIR="${REMOTE_DIR:-/opt/portfolio}"

# 1) verifica e monta dist/ com o endereço real nas tags de prévia
node scripts/publicar.mjs --site-url="$SITE_URL"

# 2) envia só o necessário (nunca _privado/, dados/ ou qa/)
echo "Enviando para o servidor (${REMOTE_DIR}) ..."
tar -czf - Dockerfile .dockerignore docker-compose.yml deploy/nginx.conf dist \
  | ssh "$HOST" "set -e; mkdir -p ${REMOTE_DIR}; rm -rf ${REMOTE_DIR}/dist ${REMOTE_DIR}/.env; tar -xzf - -C ${REMOTE_DIR}"

# 3) build e subida do container
ssh "$HOST" "set -e; cd ${REMOTE_DIR}; docker compose up -d --build; docker compose ps"

# 4) confere o container por dentro do servidor (sem porta exposta)
echo "Conferindo o /healthz dentro do servidor ..."
if ! ssh "$HOST" 'for i in $(seq 1 15); do docker exec portfolio-web wget -qO- http://127.0.0.1:8080/healthz >/dev/null 2>&1 && exit 0; sleep 1; done; exit 1'; then
  echo "O container subiu, mas o /healthz não respondeu. Veja: ssh ${HOST} docker logs portfolio-web" >&2
  exit 1
fi

# 5) confere o caminho público inteiro: DNS -> HTTPS -> proxy -> container
if curl -fsS --max-time 15 "${SITE_URL%/}/healthz" >/dev/null; then
  echo "No ar: ${SITE_URL}"
else
  echo "O container responde, mas ${SITE_URL%/}/healthz não. Confira o proxy reverso (rede portfolio_default)." >&2
  exit 1
fi
