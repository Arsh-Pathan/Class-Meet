# Deploying ClassMate (`class-meet`) on CSky VPS (`meet.arsh-io.info`)

This deployment strictly follows the CSky Infrastructure Standard (`infra/docker-compose.yml`, `nginx-proxy` + `acme-companion`, `proxy` network, explicit `PUID`/`PGID`, standardized logging).

## 1. DNS Record
Point `meet.arsh-io.info` to your VPS IP (`51.79.249.143`):
- **Type:** `A`
- **Name:** `meet`
- **Content:** `51.79.249.143`
- **Proxy status:** DNS only (recommended for Let's Encrypt HTTP-01 challenge + WebSockets)

## 2. Prepare Host Directories & Environment
```bash
git clone https://github.com/Arsh-Pathan/Class-Meet.git /srv/services/class-meet
cd /srv/services/class-meet
mkdir -p data data/logs keys backups
chown -R csky:csky data keys backups
chmod -R 775 data keys backups
chmod g+s data data/logs
```

Create `infra/.env` from `infra/.env.example`:
```bash
cp infra/.env.example infra/.env
```
Populate:
- `PUID` and `PGID` from `id -u csky` and `id -g csky` (never hardcode `1000`).
- `JWT_SECRET`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` (strong random values).
- `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.
- `VIRTUAL_HOST=meet.arsh-io.info`, `LETSENCRYPT_HOST=meet.arsh-io.info`, `LETSENCRYPT_EMAIL=admin@arsh-io.info`.

## 3. Firewall Ports (if UFW is enabled)
- `80/tcp`, `443/tcp` (already used by `nginx-proxy`)
- `7881/tcp` (LiveKit ICE/TCP fallback)
- `50000:50200/udp` (LiveKit WebRTC media — avoids `sway-coturn` range `49152:49200`)

## 4. Deploy
```bash
cd /srv/services/class-meet/infra
docker compose up -d --build --remove-orphans
```

## 5. Verify Deployment
```bash
docker compose ps
docker compose logs --tail=50
curl -s http://localhost/health -H "Host: meet.arsh-io.info"
# Expected: {"status":"ok"}
curl -I https://meet.arsh-io.info
docker inspect class-meet --format '{{.Config.User}} {{.HostConfig.RestartPolicy.Name}}'
ls -la /srv/services/class-meet/data /srv/services/class-meet/data/logs
```

## 6. Updating & Rollbacks
```bash
cd /srv/services/class-meet/infra
git pull --ff-only
docker compose pull   # if using GHCR images
docker compose up -d --build --remove-orphans
```

To roll back:
```bash
git checkout <previous-commit>
cd infra && docker compose up -d --build --remove-orphans
```
