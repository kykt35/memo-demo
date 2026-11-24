#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
if [ -e .env ]; then
  echo '.env は設定済みです。'
  exit 0
fi
umask 077
temp=$(mktemp .env.setup.XXXXXX)
trap 'rm -f "$temp"' EXIT
for name in JWT_SECRET ALICE_PASSWORD BOB_PASSWORD ADMIN_PASSWORD; do
  value=$(openssl rand -hex 32)
  printf '%s=%s\n' "$name" "$value" >> "$temp"
done
ln "$temp" .env
echo '初期パスワードと署名鍵を .env に保存しました。'
