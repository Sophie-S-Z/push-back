# Recipes avoid `cd` and shell-specific syntax so they run under cmd.exe and sh alike.
.PHONY: setup check test build serve fixtures bench e2e

setup:
	uv sync
	npm --prefix web ci

check:
	uv run ruff check .
	uv run ruff format --check .
	uv run pytest -q
	npm --prefix web run lint
	npm --prefix web run typecheck
	npm --prefix web run test

test:
	uv run pytest -q
	npm --prefix web run test

build:
	npm --prefix web run build

serve: build
	uv run python -m pushback serve

fixtures:
	uv run python -m pushback serve --fixtures

bench:
	uv run python -m pushback bench

e2e:
	npm --prefix web run e2e
