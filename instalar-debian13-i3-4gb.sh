#!/usr/bin/env bash
# ==============================================================================
# Instalador Ligero: Centro de Monitoreo & CRM Radar Chile (V6)
# Optimizado para Notebook Intel Core i3 · 4 GB RAM · 128 GB SSD · Debian 13
# Red local (LAN): accesible desde tu Mac en http://<IP-DEBIAN>:3000
# ==============================================================================
set -euo pipefail

echo "==> [1/5] Instalando PostgreSQL y compresión de memoria zram (ideal para 4 GB RAM)..."
sudo apt-get update -qq
sudo apt-get install -y zram-tools postgresql postgresql-contrib curl unzip ca-certificates

PG_CONF=$(sudo -u postgres psql -t -P format=unaligned -c 'SHOW config_file;')
sudo sed -i "s/^#*shared_buffers.*/shared_buffers = 256MB/" "$PG_CONF"
sudo sed -i "s/^#*work_mem.*/work_mem = 4MB/" "$PG_CONF"
sudo sed -i "s/^#*max_connections.*/max_connections = 30/" "$PG_CONF"
sudo systemctl restart postgresql

echo "==> [2/5] Configurando base de datos PostgreSQL local app_db..."
sudo -u postgres psql -tc "SELECT 1 FROM pg_roles WHERE rolname='postgres'" | grep -q 1 || sudo -u postgres psql -c "CREATE USER postgres WITH SUPERUSER PASSWORD 'postgres';"
sudo -u postgres psql -c "ALTER USER postgres WITH PASSWORD 'postgres';"
sudo -u postgres psql -tc "SELECT 1 FROM pg_database WHERE datname='app_db'" | grep -q 1 || sudo -u postgres createdb -O postgres app_db

echo "==> [3/5] Verificando Node.js 22 LTS..."
if ! command -v node >/dev/null 2>&1; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi

echo "==> [4/5] Instalando dependencias y aplicando esquema con límite de RAM seguro..."
if [ ! -f .env ]; then
  echo 'DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:5432/app_db"' > .env
fi
npm install
NODE_OPTIONS="--max-old-space-size=1024" npx drizzle-kit push --force
NODE_OPTIONS="--max-old-space-size=1024" npm run build

APP_DIR=$(pwd)
cat << EOF | sudo tee /etc/systemd/system/radar-crm.service >/dev/null
[Unit]
Description=Centro de Monitoreo & CRM Radar Chile (4GB RAM LAN)
After=network.target postgresql.service

[Service]
Type=simple
User=$USER
WorkingDirectory=$APP_DIR
Environment=NODE_ENV=production
Environment=PORT=3000
Environment=HOSTNAME=0.0.0.0
Environment=NODE_OPTIONS=--max-old-space-size=768
ExecStart=$(command -v npm) run start -- -H 0.0.0.0 -p 3000
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

echo "==> [5/5] Activando servicio en red local..."
sudo systemctl daemon-reload
sudo systemctl enable --now radar-crm

IP_LAN=$(hostname -I | awk '{print $1}')
echo "=================================================================="
echo " LISTO: Servidor corriendo en tu red local."
echo " Abre en tu Mac: http://$IP_LAN:3000"
echo "=================================================================="
