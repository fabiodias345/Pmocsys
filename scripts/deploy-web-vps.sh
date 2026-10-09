#!/usr/bin/env bash
set -Eeuo pipefail

app_root="${PMOCSYS_APP_ROOT:-/opt/pmocsys}"
source_dir="${PMOCSYS_SOURCE_DIR:-$app_root/source}"
branch="${PMOCSYS_DEPLOY_BRANCH:-master}"

exec 9>/run/lock/pmocsys-web-git-deploy.lock
flock -n 9 || exit 0

cd "$source_dir"
git fetch --quiet origin "$branch"

current_commit="$(git rev-parse HEAD)"
target_commit="$(git rev-parse "origin/$branch")"
if [[ "$current_commit" == "$target_commit" ]]; then
  exit 0
fi

if [[ -n "$(git status --porcelain)" ]]; then
  echo "Deploy interrompido: há alterações locais em $source_dir." >&2
  exit 1
fi

if ! git merge-base --is-ancestor "$current_commit" "$target_commit"; then
  echo "Deploy interrompido: origin/$branch não é avanço linear de HEAD." >&2
  exit 1
fi

git reset --hard "$target_commit"

docker compose \
  --project-name pmocsys \
  --project-directory "$source_dir" \
  --env-file "$app_root/.env" \
  -f "$source_dir/docker-compose.yml" \
  -f "$source_dir/compose.production.yml" \
  up -d --build --no-deps web

echo "Web atualizado para $target_commit"
