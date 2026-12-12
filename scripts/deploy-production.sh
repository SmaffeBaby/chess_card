#!/usr/bin/env bash
set -euo pipefail
umask 077

cd /opt/deckmate
read -r revision
[[ "$revision" =~ ^[0-9a-f]{40}$ ]]

exec 9>/run/lock/deckmate-deploy.lock
flock -w 300 9

release_dir=$(mktemp -d /opt/deckmate/.release.XXXXXXXX)
trap 'rm -rf -- "$release_dir"' EXIT
python3 -c '
import sys, tarfile
with tarfile.open(fileobj=sys.stdin.buffer, mode="r|gz") as archive:
    archive.extractall(sys.argv[1], filter="data")
' "$release_dir"

templates=(confirmation.html recovery.html)
for template in "${templates[@]}"; do
    test -f "$release_dir/supabase/templates/$template"
done

compose=(docker compose -f compose.production.yml)
container=$("${compose[@]}" ps -q app)
previous_image=$(docker inspect --format '{{.Image}}' "$container")
if [[ $(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$previous_image") == "$revision" ]]; then
    curl -fsS --max-time 5 http://127.0.0.1:3000/api/ready -o /dev/null
    echo "Revision $revision is already running."
    exit 0
fi

public_key=$(sed -n 's/^SUPABASE_PUBLISHABLE_KEY=//p' infra/supabase/runtime/.env)
test -n "$public_key"
echo "Building revision $revision"
docker build --target production \
    --build-arg VITE_SUPABASE_URL=https://deckmate.ru \
    --build-arg VITE_SUPABASE_PUBLISHABLE_KEY="$public_key" \
    --label "org.opencontainers.image.revision=$revision" \
    -t deckmate:candidate "$release_dir"

CHESS_MIGRATIONS_DIR="$release_dir/supabase/migrations" python3 scripts/supabase.py migrate
docker image tag "$previous_image" deckmate:previous
docker image tag deckmate:candidate deckmate:production

if ! "${compose[@]}" up -d --no-deps --pull never app ||
   ! curl -fsS --max-time 5 --retry 8 --retry-connrefused --retry-delay 2 \
       http://127.0.0.1:3000/api/ready -o /dev/null; then
    echo 'Readiness check failed. Restoring the previous application image.' >&2
    docker image tag "$previous_image" deckmate:production
    "${compose[@]}" up -d --no-deps --pull never app
    exit 1
fi

for template in "${templates[@]}"; do
    install -m 644 "$release_dir/supabase/templates/$template" "supabase/templates/.$template.new"
    mv -f "supabase/templates/.$template.new" "supabase/templates/$template"
done
echo "Revision $revision deployed."
