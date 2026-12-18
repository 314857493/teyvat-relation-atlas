#!/usr/bin/env bash
set -euo pipefail

if [[ -z "${HOST:-}" ]]; then
  echo "请先设置 HOST，例如：HOST=your-server.example SSH_USER=ubuntu bash deploy/deploy.sh" >&2
  exit 1
fi
SSH_USER="${SSH_USER:-ubuntu}"
PORT="${PORT:-31486}"
APP_ROOT="/home/${SSH_USER}/teyvat-relation-atlas"
SITE_DIR="${APP_ROOT}/site"
CONTAINER="teyvat-relation-atlas"

if [[ ! -f dist/index.html ]]; then
  echo "dist/index.html not found; run pnpm build first" >&2
  exit 1
fi

echo "==> Prepare remote directories"
if ! ssh -o BatchMode=yes -o ConnectTimeout=10 "${SSH_USER}@${HOST}" "mkdir -p '${SITE_DIR}'"; then
  cat >&2 <<'MSG' >&2
无法通过 SSH 连接服务器。常见原因：
  1) 主机密钥未记录 —— 先执行
     ssh-keyscan -H <HOST> >> ~/.ssh/known_hosts
  2) 免密未配置 —— 确认公钥已写入服务器 ~/.ssh/authorized_keys
MSG
  exit 1
fi

echo "==> Upload static site"
rsync -az --delete -e "ssh -o BatchMode=yes" dist/ "${SSH_USER}@${HOST}:${SITE_DIR}/"

echo "==> Upload Caddyfile"
scp -q deploy/Caddyfile "${SSH_USER}@${HOST}:${APP_ROOT}/Caddyfile"

echo "==> Start Caddy container on :${PORT}"
ssh -o BatchMode=yes "${SSH_USER}@${HOST}" "set -e
  sudo docker rm -f '${CONTAINER}' >/dev/null 2>&1 || true
  sudo docker run -d \
    --name '${CONTAINER}' \
    --restart unless-stopped \
    --security-opt no-new-privileges:true \
    -p '${PORT}:80' \
    -v '${SITE_DIR}:/srv:ro' \
    -v '${APP_ROOT}/Caddyfile:/etc/caddy/Caddyfile:ro' \
    -v 'teyvat_caddy_data:/data' \
    caddy:2-alpine
  sleep 2
  sudo docker ps --filter name='${CONTAINER}' --format '{{.Names}} {{.Status}} {{.Ports}}'
"

# 注意：不要写成 `curl ... | head -c 120`。
# 管道会把退出码换成 head 的（永远是 0），curl 失败时脚本也会静默通过。
echo "==> Verify from server"
remote_body="$(ssh -o BatchMode=yes "${SSH_USER}@${HOST}" "curl -fsS --max-time 10 'http://127.0.0.1:${PORT}/'")"
echo "${remote_body:0:120}"

echo
echo "==> Verify from this machine"
if local_body="$(curl -fsS --max-time 20 "http://${HOST}:${PORT}/")"; then
  echo "${local_body:0:120}"
else
  echo
  echo "WARN: 本机无法访问公网地址；服务器本地校验已通过。" >&2
fi

# 确认线上真正拿到了新构建，而不是旧的缓存文件
remote_index="$(ssh -o BatchMode=yes "${SSH_USER}@${HOST}" "curl -fsS --max-time 10 'http://127.0.0.1:${PORT}/'")"
local_hash="$(grep -oE 'assets/index-[^"]+\.js' dist/index.html | head -1)"
if [[ -n "${local_hash}" && "${remote_index}" == *"${local_hash}"* ]]; then
  echo "==> Verified build ${local_hash} is live"
else
  echo "WARN: 线上首页未引用本地构建 ${local_hash:-<unknown>}，可能仍在提供旧版本。" >&2
  exit 1
fi

echo
echo "Deployed: http://${HOST}:${PORT}/"
