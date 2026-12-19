#!/usr/bin/env bash
set -euo pipefail

# ClassMate (class-meet) update script — CSky Infra Standard
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

echo "==> Pulling latest ClassMate changes..."
cd "${REPO_ROOT}"
git pull --ff-only

echo "==> Updating containers in infra/..."
cd "${REPO_ROOT}/infra"
docker compose pull || true
docker compose up -d --build --remove-orphans

echo "==> Status check..."
docker compose ps
echo "ClassMate update complete!"
