#!/usr/bin/env bash
# Starts the local FidesLayer Registry for the video recordings.
# Needs: docker, python3, the registry source at $REGISTRY_SRC (origin/develop, git archive).
# Creates: Postgres container fl-local-pg (port 55432), stub Auth Service (port 8788),
# Registry image fl-registry:local and container fl-local-registry (port 8787).
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
RUN_DIR="${RUN_DIR:-$HERE/../.run}"
REGISTRY_SRC="${REGISTRY_SRC:?set REGISTRY_SRC to the extracted origin/develop tree}"
PG_PASSWORD="${PG_PASSWORD:-local-dev-only-pass}"
mkdir -p "$RUN_DIR"

if ! docker ps -a --format '{{.Names}}' | grep -qx fl-local-pg; then
  docker run -d --name fl-local-pg -e POSTGRES_USER=fideslayer_api \
    -e POSTGRES_PASSWORD="$PG_PASSWORD" -e POSTGRES_DB=fideslayer_registry \
    -p 127.0.0.1:55432:5432 postgres:16-alpine >/dev/null
fi

if ! curl -s -o /dev/null http://127.0.0.1:8788/v1/workspaces; then
  nohup python3 -I "$HERE/mock_auth.py" > "$RUN_DIR/mock_auth.log" 2>&1 &
fi

docker build -t fl-registry:local "$REGISTRY_SRC" > "$RUN_DIR/registry-build.log" 2>&1

docker rm -f fl-local-registry >/dev/null 2>&1 || true
docker run -d --name fl-local-registry --network host \
  -e API_BIND_ADDR=127.0.0.1:8787 \
  -e API_DATABASE_URL="postgresql://fideslayer_api:${PG_PASSWORD}@127.0.0.1:55432/fideslayer_registry?sslmode=disable" \
  -e AUTH_SERVICE_URL=http://127.0.0.1:8788 \
  -e AUTH_SERVICE_API_KEY=local-demo-service-key \
  -e API_CORS_ALLOWED_ORIGINS=http://127.0.0.1:5173 \
  fl-registry:local >/dev/null

for _ in $(seq 1 60); do
  if curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8787/api-docs/openapi.json | grep -q 200; then
    echo "Registry is up at http://127.0.0.1:8787"
    exit 0
  fi
  sleep 1
done
docker logs --tail 40 fl-local-registry
exit 1
