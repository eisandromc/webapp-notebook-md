#!/usr/bin/env bash
# Inicializa o MData: verifica o Node.js, gera dist/ e sobe o servidor local.
# Uso: ./start.sh            (porta padrão 4173)
#      PORT=8080 ./start.sh
#      HOST=0.0.0.0 ./start.sh   (expõe na rede local)
set -euo pipefail

cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "Erro: Node.js não encontrado. Instale o Node.js 20 ou superior: https://nodejs.org" >&2
  exit 1
fi

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if [ "$NODE_MAJOR" -lt 20 ]; then
  echo "Erro: Node.js $(node -v) detectado; é necessário o 20 ou superior." >&2
  exit 1
fi

echo "==> Gerando build em dist/..."
node scripts/build.mjs

echo "==> Iniciando servidor..."
exec node scripts/serve.mjs
