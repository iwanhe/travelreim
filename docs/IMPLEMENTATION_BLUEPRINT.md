# TRAVELREIM — Production Implementation Blueprint (No Docker)

## 1. Confirmed deployment profile
- Environment: **Hybrid** — Windows 11 is the thin client/editor; OCI Ubuntu is the build and runtime host.
- Deployment: **Production**.
- Receipt storage: **OCI VM local persistent filesystem** (`/var/lib/travelreim/receipts`), not the laptop and not a public web directory.
- Stack: Next.js + NestJS + PostgreSQL + Prisma; native Node.js services managed by systemd; Nginx reverse proxy; HTTPS via Cloudflare Tunnel or a trusted TLS ingress.
- No Docker/Compose, no local PostgreSQL, no Playwright/Chromium.

## 2. Architecture

```text
Windows 11 laptop (2 GB free)
  VS Code / Git / Browser / SSH
  optional VS Code Remote-SSH (recommended)
          | SSH / Git push
          v
GitHub main + Actions CI/CD
          | SSH deploy trigger
          v
OCI Ubuntu ARM64 VM (existing OCI environment)
  Nginx :80/:443 or Cloudflare Tunnel
    |-- Next.js :3000 (127.0.0.1)
    |-- NestJS :4000 (127.0.0.1)
    |-- PostgreSQL :5432 (localhost only)
    |-- /var/lib/travelreim/receipts (private files)
    `-- /var/lib/travelreim/backups (encrypted backups)
```

The app processes, `node_modules`, builds, database and uploaded receipts live on OCI. The laptop needs only the editor, Git, browser and SSH client. Do not run `npm install`, PostgreSQL, Docker Desktop, WSL distributions, or Chromium locally. Remote-SSH places the project and dependencies on the OCI host while the editor UI remains on Windows.

## 3. OCI sizing and disk policy
- Start with the already provisioned OCI Ubuntu VM; confirm available RAM, boot volume and free disk before production deployment.
- For a small internal workload, target at least 2 vCPU and 8–12 GB RAM if available; PostgreSQL and both Node services share the VM. Keep PostgreSQL on localhost.
- Keep OS/app/runtime on boot volume; receipts under `/var/lib/travelreim/receipts`; backups should preferably be copied off-VM to OCI Object Storage or another independent target.
- Set upload quota and retention policy. Monitor `df -h`, `du -sh /var/lib/travelreim/*`, PostgreSQL size and backup age. Disk capacity is a deployment gate, not an assumption.

## 4. Native server installation (Ubuntu)

```bash
sudo apt update
sudo apt install -y nginx postgresql postgresql-contrib git curl ca-certificates
# Install supported Node.js 22 LTS for the VM architecture using the official NodeSource/Node.js instructions.
node --version && npm --version
sudo adduser --system --group --home /opt/travelreim travelreim
sudo mkdir -p /opt/travelreim /var/lib/travelreim/receipts /var/lib/travelreim/backups /etc/travelreim
sudo chown -R travelreim:travelreim /opt/travelreim /var/lib/travelreim
sudo chmod 750 /var/lib/travelreim /var/lib/travelreim/receipts
```

Create PostgreSQL role/database with a strong unique password; bind PostgreSQL to `127.0.0.1` only. Create `/etc/travelreim/api.env` and `/etc/travelreim/web.env` from `.env.example`; set `DATABASE_URL`, a cryptographically random `JWT_SECRET`, exact `WEB_ORIGIN`, and public API URL. Files must be owned by root and mode `600`.

```bash
sudo chown root:root /etc/travelreim/*.env
sudo chmod 600 /etc/travelreim/*.env
```

## 5. Deployment
1. Push source to GitHub `main`; Actions runs CI.
2. Provision SSH deploy key for GitHub Actions as repository secrets: `OCI_HOST`, `OCI_USER`, `OCI_SSH_PRIVATE_KEY`. Restrict that account/key to the deployment host and protect `main` with required CI review.
3. Clone repository to `/opt/travelreim`; install workspace dependencies on OCI (`npm ci` after generating and committing the root lockfile, or `npm install` for initial bootstrap).
4. Copy service files from `deploy/` into `/etc/systemd/system/`; configure Nginx with the real hostname; enable services.
5. Run Prisma migrations with `prisma migrate deploy`; do not use `prisma db push` in production. Ensure migration history exists and is committed.
6. Deploy via `scripts/deploy-oci.sh`; validate API health and web response.
7. Configure HTTPS. If using Cloudflare Tunnel, route the hostname to Nginx on localhost; keep SSH private (Tailscale or restricted source IP) and do not expose PostgreSQL.

```bash
sudo cp deploy/travelreim-api.service /etc/systemd/system/
sudo cp deploy/travelreim-web.service /etc/systemd/system/
sudo cp deploy/nginx-travelreim.conf /etc/nginx/sites-available/travelreim
sudo ln -s /etc/nginx/sites-available/travelreim /etc/nginx/sites-enabled/travelreim
sudo nginx -t && sudo systemctl reload nginx
sudo systemctl daemon-reload
sudo systemctl enable --now travelreim-api travelreim-web
```

## 6. Receipt storage and security
- Persistent root: `/var/lib/travelreim`; receipts are not in the repository, web root, or laptop.
- Database stores receipt metadata only: generated storage name, original display name, MIME, byte size, SHA-256 and expense relation.
- Validate file signature and decode/re-encode images server-side; strip EXIF; generate random names; limit count and size; clean temporary files if database writes fail.
- Implement authenticated receipt download endpoint with ownership/role checks; never map the receipt directory as static public content.
- Encrypt backups; test restore; consider malware scanning and immutable audit events before broader production use.

## 7. A4 PDF
PDFKit generates A4 directly in Node.js; no headless browser is required. Summary page includes MEAL, TRANSPORT and LAUNDRY totals. Evidence pages support 2, 4 or 6 receipts per page, preserve image aspect ratio, and paginate based on receipt count. Verify long descriptions, large images, missing/corrupt files and zero-receipt cases.

## 8. Backup and operations
- Daily `pg_dump` custom-format plus receipt directory backup; encrypt and copy off the VM (OCI Object Storage recommended).
- Retention example: 7 daily + 4 weekly + 12 monthly, subject to policy and available capacity.
- Monitor disk, memory, CPU, service restarts, HTTP health, PostgreSQL availability, backup freshness and upload failures.
- Restore drill before go-live and at least quarterly. Never count a backup on the same boot volume as the only backup.

## 9. Laptop storage budget (2 GB remaining)
- Keep source checkout small; use VS Code Remote-SSH so `node_modules`, `.next`, `dist`, PostgreSQL data and receipts stay on OCI.
- Disable automatic workspace dependency installation on Windows; do not install Docker Desktop/WSL2 or local database.
- Avoid downloading receipt archives or generated PDFs in bulk; view/print them through the app.
- Keep only one working copy and prune obsolete downloads. Ensure Windows has adequate free space for updates; 2 GB is critically low, so free additional space before major Windows updates.

## 10. Production readiness gates
Before real employee/finance data: complete role/ownership authorization tests, secure receipt download, login/upload rate limits, password reset and session lifecycle, approval state machine + audit trail, CSRF strategy if cookie auth, HTTPS, secret rotation, DB migrations, encrypted offsite backups and restore test, monitoring/alerting, dependency/security scans, and user acceptance testing. Demo credentials must never be used in production.
