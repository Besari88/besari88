#!/bin/sh
# Instalon (ose përditëson) serverin qendror të Hegart Media Hub në një LXC Debian 13.
# Ekzekutohet si root brenda LXC-së, nga dosja ku është shpaketuar kodi (me node_modules):
#   sh install-lxc.sh
# Të dhënat (/var/lib/mediahub) nuk preken gjatë përditësimit.
set -eu
SRC=$(cd "$(dirname "$0")" && pwd)
APP=/opt/mediahub
DATA=/var/lib/mediahub
PORT=${PORT:-8098}

if ! command -v node >/dev/null 2>&1; then
  apt-get update -qq
  apt-get install -y -qq nodejs >/dev/null
fi
node -e 'const [a]=process.versions.node.split(".").map(Number); if(a<20){console.error("Duhet Node.js >= 20");process.exit(1)}'

id mediahub >/dev/null 2>&1 || useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin mediahub
install -d -o mediahub -g mediahub -m 700 "$DATA"

# Kopje rezervë e të dhënave para çdo përditësimi.
if [ -f "$DATA/db.json" ]; then
  install -d -m 700 /root/mediahub-backup
  cp -a "$DATA/db.json" "/root/mediahub-backup/db-$(date +%Y%m%d-%H%M%S).json"
  ls -1t /root/mediahub-backup/db-*.json | tail -n +21 | xargs -r rm -f
fi

install -d "$APP"
rm -rf "$APP.new"
mkdir "$APP.new"
cp -a "$SRC/server.js" "$SRC/auth.js" "$SRC/store.js" "$SRC/protocol.js" "$SRC/files.js" "$SRC/update-sign.js" "$SRC/package.json" "$SRC/public" "$SRC/node_modules" "$APP.new/"
rm -rf "$APP.old"
[ -d "$APP" ] && mv "$APP" "$APP.old"
mv "$APP.new" "$APP"
chown -R root:root "$APP"

cat > /etc/systemd/system/mediahub.service <<UNIT
[Unit]
Description=Hegart Media Hub (serveri qendror)
After=network-online.target
Wants=network-online.target

[Service]
User=mediahub
Group=mediahub
WorkingDirectory=$APP
Environment=NODE_ENV=production
Environment=PORT=$PORT
Environment=DATA_DIR=$DATA
ExecStart=/usr/bin/node $APP/server.js
Restart=always
RestartSec=3
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=$DATA

[Install]
WantedBy=multi-user.target
UNIT

systemctl daemon-reload
systemctl enable --now mediahub >/dev/null 2>&1
systemctl restart mediahub
sleep 2
if curl -fsS "http://127.0.0.1:$PORT/hub/api/health" >/dev/null 2>&1 || node -e "fetch('http://127.0.0.1:$PORT/hub/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"; then
  echo "OK: Hegart Media Hub punon në portin $PORT"
else
  echo "GABIM: shërbimi nuk u nis"; journalctl -u mediahub -n 30 --no-pager; exit 1
fi
