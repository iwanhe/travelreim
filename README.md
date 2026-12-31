# TRAVELREIM — Personal Travel Reimbursement

Record business trip expenses and receipt photos, then print them as one A4 PDF. Single user, no approval workflow.

Production-oriented starter for **Next.js + NestJS + PostgreSQL + Prisma**, deployed natively on OCI Ubuntu **without Docker**.

## Selected profile
- Hybrid development: Windows 11 editor/browser/SSH; OCI is the remote build/runtime host.
- Production deployment on OCI.
- Receipt files stored on OCI VM private persistent disk at `/var/lib/travelreim/receipts`.
- PostgreSQL, Node.js, Nginx and systemd installed natively. PDF generation uses PDFKit (no Chromium).

## Laptop with 2 GB free
Use VS Code Remote-SSH and edit the checkout on OCI. Do not install Docker Desktop, WSL2, PostgreSQL, Node dependencies, or browser automation locally. The laptop is only the editor/terminal/browser; `node_modules`, build outputs, database and receipts stay on OCI.

## Quick bootstrap outline
1. Provision/verify OCI Ubuntu VM disk, memory, network and backups.
2. Install Node.js 22 LTS, PostgreSQL, Nginx and Git natively.
3. Create PostgreSQL DB/user and `/etc/travelreim/api.env` from `.env.example`; set strong secrets and real domains.
4. Clone this repository to `/opt/travelreim`; install dependencies with `npm ci`.
5. Run `prisma migrate deploy` (never `db push` in production).
6. Install systemd units and Nginx config from `deploy/`; enable services.
7. Configure TLS/Cloudflare Tunnel, private SSH, firewall, backups and monitoring.
8. Deploy by running `scripts/deploy-oci.sh` on the server. GitHub Actions only builds and tests; it has no access to the server.

Detailed runbook: [`docs/IMPLEMENTATION_BLUEPRINT.md`](docs/IMPLEMENTATION_BLUEPRINT.md).

## Account
There is no sign-up and no default account. Create the account, or reset its password, on the server:

```bash
cd /opt/travelreim
read -rs PASSWORD && printf %s "$PASSWORD" | npm run user:set --workspace=travelreim-api -- you@example.com "Your Name"; unset PASSWORD
```

`DATABASE_URL` must be set in that shell. The password needs at least 12 characters.

## Tests
The tests need a PostgreSQL database whose name ends in `_test`; **all its rows are deleted**.

```bash
npm ci
export DATABASE_URL=postgresql://USER:PASSWORD@127.0.0.1:5432/travelreim_test?schema=public
npm run prisma:generate --workspace=travelreim-api
npm run prisma:migrate:deploy --workspace=travelreim-api
npm test --workspace=travelreim-api

# Browser tests, phone and desktop size
npm run build --workspace=travelreim-api
npm run build --workspace=travelreim-web
npx playwright install --with-deps chromium
npm test --workspace=travelreim-web
```

Design and roadmap: [`docs/superpowers/specs/2026-12-27-travelreim-design.md`](docs/superpowers/specs/2026-12-27-travelreim-uat-design.md).

## Backup

"Unduh cadangan" on the home page downloads one ZIP with all data and photos. To restore it, create an account on an empty installation, then run on a computer with this repository:

```bash
export DATABASE_URL='...' BLOB_READ_WRITE_TOKEN='...'   # on a normal server: STORAGE_ROOT instead of the token
npm run backup:restore --workspace=travelreim-api -- "$PWD/TRAVELREIM-cadangan-2026-12-31.zip" you@example.com
```

It refuses an account that already has trips, and checks every photo.

## Important
This is still an MVP starter, not a certified production system. Complete the production readiness gates in the blueprint before storing real financial/employee data.

## Vercel and Neon

Two Vercel projects from this repository, both in region `sin1`, and one Neon database in Singapore:

| Project | Root directory | Environment variables (production) |
|---|---|---|
| API (preset NestJS) | `apps/api` | `DATABASE_URL` (direct, not pooled), `JWT_SECRET`, `JWT_EXPIRES_IN`, `SETUP_CODE`, and a connected **private** Blob store |
| Web (preset Next.js) | `apps/web` | `API_URL` = address of the API project |

Every production build of the API runs the pending migrations. Open `/setup` on the web address once to create the account, then remove `SETUP_CODE`. Without a Blob store, photos are kept on disk in `STORAGE_ROOT`, as on a normal server.
