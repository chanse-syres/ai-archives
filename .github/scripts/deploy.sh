#!/usr/bin/env bash
set -euo pipefail

: "${RUNNER_TEMP:?Missing runner temporary directory}"
: "${SSH_PRIVATE_KEY:?Missing SSH_PRIVATE_KEY}"
: "${SSH_KNOWN_HOSTS:?Missing pinned SSH_KNOWN_HOSTS}"
: "${SERVER_HOST:?Missing SERVER_HOST}"
: "${SERVER_USER:?Missing SERVER_USER}"

# Keep the SSH identity and host configuration outside the deployment artifacts.
umask 077
temporary=$(mktemp -d "$RUNNER_TEMP/ai-archives.XXXXXXXX")
trap 'rm -rf -- "$temporary"' EXIT
printf '%s\n' "$SSH_PRIVATE_KEY" > "$temporary/identity"
printf '%s\n' "$SSH_KNOWN_HOSTS" > "$temporary/known_hosts"
unset SSH_PRIVATE_KEY SSH_KNOWN_HOSTS

# The configuration values each occupy one OpenSSH directive.
[[ "$SERVER_HOST" =~ ^[a-zA-Z0-9:][a-zA-Z0-9.:-]*$ && "$SERVER_USER" =~ ^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$ ]]
ssh-keygen -F "$SERVER_HOST" -f "$temporary/known_hosts" >/dev/null || {
  echo 'No pinned SSH host key matches SERVER_HOST.' >&2
  exit 1
}
cat > "$temporary/ssh_config" <<EOF
Host archive-deploy
    HostName $SERVER_HOST
    User $SERVER_USER
    IdentityFile "$temporary/identity"
    IdentitiesOnly yes
    BatchMode yes
    StrictHostKeyChecking yes
    UpdateHostKeys no
    GlobalKnownHostsFile /dev/null
    UserKnownHostsFile "$temporary/known_hosts"
EOF
connect=(ssh -F "$temporary/ssh_config")
if ! "${connect[@]}" archive-deploy 'test ! -e ~/app/deploy_key && test ! -L ~/app/deploy_key'; then
  echo 'Deployment preflight failed. Verify the server identity and remove any legacy deployment key from the application directory after rotation.' >&2
  exit 1
fi

# Stage only the tracked application inputs. Production credentials never enter this tree.
umask 022
mkdir "$temporary/release"
git archive HEAD -- app components lib public types package.json package-lock.json \
  next.config.ts postcss.config.mjs tsconfig.json eslint.config.mjs | tar -x -C "$temporary/release"
mkdir "$temporary/release/.next"
rsync -a --exclude '/cache/' .next/ "$temporary/release/.next/"
"${connect[@]}" archive-deploy 'mkdir -p ~/app'
rsync -az --delete --exclude '/deploy_key' --exclude '/.env*' --exclude '/node_modules/' \
  --exclude '/.local-conversations.json' -e "ssh -F '$temporary/ssh_config'" \
  "$temporary/release/" archive-deploy:~/app/
"${connect[@]}" archive-deploy 'cd ~/app && npm ci && sudo systemctl restart aiarchives'
