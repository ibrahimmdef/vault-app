#!/bin/sh
# Tells Chrome where the bridge program is and which extension may talk to it.
# Run once: sh extension/host/install-linux.sh
set -e
HOST="$(cd "$(dirname "$0")" && pwd)/vault-host.cjs"
for DIR in "$HOME/.config/google-chrome" "$HOME/.config/chromium"; do
  [ -d "$DIR" ] || continue
  mkdir -p "$DIR/NativeMessagingHosts"
  cat > "$DIR/NativeMessagingHosts/com.vault.host.json" <<JSON
{
  "name": "com.vault.host",
  "description": "Vault bridge",
  "path": "$HOST",
  "type": "stdio",
  "allowed_origins": ["chrome-extension://nnjgeiaojpgpfehpgobabipfdnbaggno/"]
}
JSON
  echo "Installed for $DIR"
done
