#!/usr/bin/env sh

set -eu

# Fail fast before booting Node if invoked in a production shell environment.
if [ "${NODE_ENV:-development}" = "production" ]; then
  echo "[seed] Refusing to seed when NODE_ENV=production."
  exit 1
fi

# Resolve the project root from this script's location.
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

cd "$PROJECT_ROOT"

if [ ! -d "node_modules" ]; then
  echo "[seed] Dependencies not installed. Run npm install first."
  exit 1
fi

echo "[seed] Starting local Writespace database seeding..."

exec npx ts-node -r tsconfig-paths/register src/scripts/seed/index.ts