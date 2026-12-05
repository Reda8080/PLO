.PHONY: setup dev prod test test-backend test-frontend lint samples bench-quick bench-mvp audit repro openapi

VENV ?= .venv
PY := $(VENV)/bin/python

setup: ; ./run_local.sh setup
dev:   ; ./run_local.sh dev
prod:  ; ./run_local.sh prod
test: test-backend test-frontend

test-backend:
	cd backend && ../$(PY) -m pytest -q --cov=app

test-frontend:
	cd frontend && npm test -- --run

lint:
	cd backend && ../$(PY) -m ruff check app tests
	cd frontend && npm run lint

samples: ; ./scripts/gen_samples.sh

bench-quick:
	cd backend && ../$(PY) -m app.benchmark.cli --config ../experiments/configs/quick.yaml

bench-mvp:
	cd backend && ../$(PY) -m app.benchmark.cli --config ../experiments/configs/mvp.yaml

audit:
	cd backend && ../$(PY) -m app.services.audit

repro:
	$(PY) scripts/repro_check.py

openapi:
	cd backend && ../$(PY) -c "import json; from app.main import app; print(json.dumps(app.openapi(), indent=2))" > ../docs/openapi.json
