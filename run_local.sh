#!/usr/bin/env bash
# HawkFlow local launcher.
#   ./run_local.sh setup   install backend (venv) + frontend (npm) dependencies
#   ./run_local.sh dev     backend on :8000 (reload) + Vite dev server on :5173
#   ./run_local.sh prod    build the frontend, serve API + SPA from one process on :8000
#   ./run_local.sh test    backend pytest + frontend vitest
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VENV="${VENV:-$ROOT/.venv}"
PORT="${PORT:-8000}"
PY="${PYTHON:-python3}"

activate() {
  if [[ ! -x "$VENV/bin/python" ]]; then
    echo "No virtualenv at $VENV - run: ./run_local.sh setup" >&2; exit 1
  fi
  # shellcheck disable=SC1091
  source "$VENV/bin/activate"
}

case "${1:-dev}" in
  setup)
    "$PY" -m venv "$VENV"
    source "$VENV/bin/activate"
    pip install -r "$ROOT/backend/requirements.txt" -r "$ROOT/backend/requirements-dev.txt"
    if command -v npm >/dev/null; then (cd "$ROOT/frontend" && npm ci); else echo "npm not found: frontend skipped" >&2; fi
    [[ -f "$ROOT/.env" ]] || cp "$ROOT/.env.example" "$ROOT/.env"
    echo "Setup complete."
    ;;
  dev)
    activate
    (cd "$ROOT/backend" && uvicorn app.main:app --reload --port "$PORT") &
    API_PID=$!
    trap 'kill $API_PID 2>/dev/null || true' EXIT INT TERM
    cd "$ROOT/frontend" && npm run dev
    ;;
  prod)
    activate
    (cd "$ROOT/frontend" && npm run build)
    cd "$ROOT/backend"
    SERVE_FRONTEND=true HAWKFLOW_ENV=prod exec uvicorn app.main:app --host 127.0.0.1 --port "$PORT" --workers 1
    ;;
  test)
    activate
    (cd "$ROOT/backend" && pytest -q)
    (cd "$ROOT/frontend" && npm test -- --run)
    ;;
  *)
    echo "usage: $0 {setup|dev|prod|test}" >&2; exit 2 ;;
esac
