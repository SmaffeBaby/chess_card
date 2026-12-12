SHELL := /bin/sh
.PHONY: certs up down logs test fmt build supabase-init supabase-up supabase-down migrate
certs:
	sh scripts/certs.sh
up:
	docker compose up -d --build
down:
	docker compose down
logs:
	docker compose logs -f --tail=100
test:
	docker compose run --rm --no-deps server cargo test --workspace --locked
	cd apps/web && npm ci && npm run build
fmt:
	docker compose run --rm --no-deps server cargo fmt --all
build:
	docker build --target production -t chess-platform .
supabase-init:
	python3 scripts/supabase.py init
supabase-up:
	python3 scripts/supabase.py up
supabase-down:
	python3 scripts/supabase.py down
migrate:
	python3 scripts/supabase.py migrate
