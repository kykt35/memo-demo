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
secret=$(openssl rand -hex 32)
sed "s/^JWT_SECRET=\$/JWT_SECRET=$secret/" .env.example > "$temp"
ln "$temp" .env
echo '初期パスワードと署名鍵を .env に保存しました。'
