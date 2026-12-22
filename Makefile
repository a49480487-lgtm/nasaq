.PHONY: setup train api web test
setup:
	pip install -e ".[dev,api]"
	python scripts/train_all.py
train:
	python scripts/train_all.py
api:
	uvicorn api.main:app --reload --port 8000
web:
	cd frontend && npm run dev
test:
	pytest -q
