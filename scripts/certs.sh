#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")/.."
command -v mkcert >/dev/null || { echo 'Установите mkcert: brew install mkcert'; exit 1; }
mkdir -p .certs
mkcert -cert-file .certs/localhost.pem -key-file .certs/localhost-key.pem localhost 127.0.0.1 ::1
# В системное доверенное хранилище CA устанавливается отдельно: mkcert -install.
