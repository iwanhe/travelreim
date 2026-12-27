#!/usr/bin/env bash
set -euo pipefail
APP_DIR=/opt/travelreim
cd "$APP_DIR"
git fetch origin main
git checkout main
git reset --hard origin/main
npm install --workspaces --include-workspace-root
npm run prisma:generate --workspace=travelreim-api
npm run build --workspace=travelreim-api
set -a
source /etc/travelreim/web.env
set +a
npm run build --workspace=travelreim-web
# Production migrations only; never use prisma db push on production.
npm run prisma:migrate:deploy --workspace=travelreim-api
sudo systemctl restart travelreim-api
sudo systemctl restart travelreim-web
curl --fail --silent http://127.0.0.1:4000/api/health >/dev/null
curl --fail --silent http://127.0.0.1:3000/ >/dev/null
echo "TRAVELREIM deployment completed."
