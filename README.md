## Remnawave Subscription Page (Custom Bento Redesign Fork)

Visual redesign fork of [Remnawave Subscription Page](https://github.com/remnawave/subscription-page) (`v8.0.1` base, compatible with Remnawave Panel `2.8.0`).
All backend logic, API contracts, localization, dynamic branding, platforms, clients, instructions, and configuration mechanisms remain managed by the Remnawave Panel without hardcoding.

Learn more about Remnawave [here](https://docs.rw/).

---

### Building the Docker Image

The `Dockerfile` uses a self-contained multi-stage build (frontend + backend + runtime) preserving the upstream runtime contract (`APP_PORT`, `HEALTHCHECK /internal/health`, `docker-entrypoint.sh`, `pm2-runtime`).

```bash
docker build -t remnawave-subscription-page-custom:local .
```

### Safe Update on an Existing Docker Server (`update.sh`)

`update.sh` updates **only** the subscription-page service in an existing Docker Compose deployment (`--no-deps`), preserving `.env`, networks, ports, domains, mounts, and all sibling services (Remnawave Panel, databases, nodes, reverse proxy, certificates).

1. **Dry run (recommended first step):**
   ```bash
   ./update.sh --path /opt/remnawave/subscription --dry-run
   ```

2. **Apply update (builds from this fork, backs up config with `0700`/`0600` permissions, pins the previous image, recreates only the target service, and checks readiness):**
   ```bash
   ./update.sh --path /opt/remnawave/subscription
   ```
   If multiple Compose services exist in the same file, specify `--service <name>` explicitly:
   ```bash
   ./update.sh --path /opt/remnawave/docker-compose.yml --service remnawave-subscription-page
   ```

3. **Manual rollback:**
   If startup or health checks fail, `update.sh` rolls back automatically. To roll back manually to the latest backup (or a specific backup directory):
   ```bash
   ./update.sh --path /opt/remnawave/subscription --rollback
   # or a specific backup directory:
   ./update.sh --path /opt/remnawave/subscription --rollback /opt/remnawave/subscription/.subpage-backups/<timestamp>
   ```

Run `./update.sh --help` for all supported options.

### Running Behind DDoS Protection / Multi-Hop Reverse Proxies

If Subscription Page sits behind a DDoS-protection proxy (Cloudflare, DDoS-Guard, StormWall, Qrator, etc.) **and** a local reverse proxy (Nginx / Caddy):

- **`TRUST_PROXY`**: set to `2` (or an explicit comma-separated list of trusted proxy IPs/CIDRs) so the real client IP is forwarded to Remnawave Panel instead of the DDoS proxy IP.
- **`X-Forwarded-Proto`**: make sure your reverse proxy forwards `https` (multi-hop values such as `https, https` and `X-Forwarded-Scheme` / `Forwarded` are handled automatically, while plain `http` remains rejected).
- **`HTTP_KEEP_ALIVE_TIMEOUT_MS`**: defaults to `65000` (65s) so Node does not close idle keep-alive connections before the upstream proxy (prevents intermittent `502 Bad Gateway` / `upstream prematurely closed connection`).
- **`DROP_REJECTED_REQUESTS`**: defaults to `true` (upstream stealth socket-drop behavior). If your DDoS protection marks dropped sockets on unknown routes or missing subscriptions as origin `502` failures, set `DROP_REJECTED_REQUESTS=false` to return standard HTTP statuses (`400`/`403`/`404`/`502`/`504`).

### Backend Regression Tests

```bash
cd backend && NODE_ENV=production npm run build && cd ..
node --test tests/backend/subscription-delivery.test.mjs
# or: make test-backend
```

### Automated Animation Verification

Run the Playwright + CDP animation verification suite against the local production build (builds `frontend/dist` first if needed):

```bash
cd frontend && npm run start:build && cd ..
AUDIT_PHASE=after node --test tests/animations/animation-audit.test.mjs
```

Additional verification commands:

```bash
# Development vs production animation parity check (starts temporary Vite dev server on port 3335)
node tests/animations/dev-parity.mjs

# High-FPS screencast capture & optional synchronized 2-cycle frame-by-frame comparison
node tests/animations/frame-compare.mjs
# (Optionally pass REF_URL=<reference-url> to run live side-by-side silhouette comparison)
```

Or via Make:

```bash
make test-animations
```

---

# Contributors

Check [open issues](https://github.com/remnawave/subscription-page/issues) to help the progress of this project.

<p align="center">
Thanks to the all contributors who have helped improve Remnawave:
</p>
<p align="center">
<a href="https://github.com/remnawave/subscription-page/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=remnawave/subscription-page" />
</a>
</p>
