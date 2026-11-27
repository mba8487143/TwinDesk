#!/usr/bin/env bash
# Installs the BeckScreen relay as a systemd service on Ubuntu/Debian.
#   sudo bash install.sh [port]
# Run it from this folder (relay/deploy) on the VPS. Prints the key to enter in BeckScreen.
set -euo pipefail
PORT="${1:-47100}"
HERE="$(cd "$(dirname "$0")" && pwd)"
[ "$(id -u)" = 0 ] || { echo "Run with sudo"; exit 1; }

# Node 18+ (the relay needs 16+ and no packages)
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 16 ]; then
  # A third-party repo with a changed label (e.g. ondrej/php) must not stop the install.
  apt-get update -y --allow-releaseinfo-change || apt-get update -y || true
  apt-get install -y nodejs
  if [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 16 ]; then
    echo "This system's nodejs is older than 16. Install Node 18+ first (e.g. Ubuntu 24.04, or nodesource.com)."; exit 1
  fi
fi

id beckscreen-relay >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin beckscreen-relay
install -d -m 755 /opt/beckscreen-relay
install -m 644 "$HERE/../beckscreen-relay.js" /opt/beckscreen-relay/beckscreen-relay.js

if [ ! -f /etc/beckscreen-relay.env ]; then
  KEY="$(head -c 24 /dev/urandom | base64 | tr -d '/+=' | cut -c1-32)"
  printf 'RELAY_PORT=%s\nRELAY_HOST=0.0.0.0\nRELAY_KEY=%s\n' "$PORT" "$KEY" > /etc/beckscreen-relay.env
  chmod 600 /etc/beckscreen-relay.env
fi
install -m 644 "$HERE/beckscreen-relay.service" /etc/systemd/system/beckscreen-relay.service
systemctl daemon-reload
systemctl enable --now beckscreen-relay
systemctl restart beckscreen-relay

PORT="$(grep ^RELAY_PORT= /etc/beckscreen-relay.env | cut -d= -f2)"
if command -v ufw >/dev/null && ufw status | grep -q active; then ufw allow "$PORT/tcp"; fi

sleep 1
systemctl --no-pager --lines=3 status beckscreen-relay || true
IP="$(curl -4 -s --max-time 5 https://api.ipify.org || hostname -I | awk '{print $1}')"
echo
echo "Relay is running. In BeckScreen on the computer: General > Your own relay"
echo "  Address: $IP:$PORT"
echo "  Key:     $(grep ^RELAY_KEY= /etc/beckscreen-relay.env | cut -d= -f2)"
echo "Also open TCP $PORT in your cloud provider's firewall / security group."
