# TRAVELREIM — Travel Reimbursement Management System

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
3. Create PostgreSQL DB/user and `/etc/travelreim/{api,web}.env` from `.env.example`; set strong secrets and real domains.
4. Clone this repository to `/opt/travelreim`; install dependencies and generate/commit `package-lock.json`.
5. Create Prisma migration history and run `prisma migrate deploy` (never `db push` in production).
6. Install systemd units and Nginx config from `deploy/`; enable services.
7. Configure TLS/Cloudflare Tunnel, private SSH, firewall, backups and monitoring.
8. Configure GitHub secrets `OCI_HOST`, `OCI_USER`, `OCI_SSH_PRIVATE_KEY` for production deployment workflow.

Detailed runbook: [`docs/IMPLEMENTATION_BLUEPRINT.md`](docs/IMPLEMENTATION_BLUEPRINT.md).

## Important
This is still an MVP starter, not a certified production system. Complete the production readiness gates in the blueprint before storing real financial/employee data. Review all authorization and workflow code; do not use demo credentials in production.
