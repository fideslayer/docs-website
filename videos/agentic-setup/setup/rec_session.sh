#!/bin/bash
# Starts a clean demo shell in the detached tmux session 'rec'. Usage: setup/rec_session.sh [cols] [rows]
# Needs CLAUDE_CONFIG_DIR (a clean Claude Code config with the FidesLayer MCP added) and CLAUDE_CODE_OAUTH_TOKEN in the environment.
# The shell starts in /tmp/demo/acme-shop, so the recording shows no personal path.
set -eu
: "${CLAUDE_CONFIG_DIR:?set CLAUDE_CONFIG_DIR}" "${CLAUDE_CODE_OAUTH_TOKEN:?set CLAUDE_CODE_OAUTH_TOKEN}"
tmux kill-session -t rec 2>/dev/null || true
# Pass the environment in a private file, never on the tmux command line, so `ps` shows no token.
envfile=$(umask 077; mktemp)
trap 'rm -f "$envfile"' ERR
{
  printf "export PS1=%q HOME=%q PATH=%q LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 TERM=xterm-256color DISABLE_AUTOUPDATER=1\\n" "\\$ " "$HOME" "$PATH"
  printf "export CLAUDE_CONFIG_DIR=%q CLAUDE_CODE_OAUTH_TOKEN=%q\\n" "$CLAUDE_CONFIG_DIR" "$CLAUDE_CODE_OAUTH_TOKEN"
  printf "rm -f %q\\n" "$envfile"
} > "$envfile"
tmux -u new-session -d -s rec -x "${1:-160}" -y "${2:-38}" -c /tmp/demo/acme-shop \
  "bash --noprofile -i --init-file $(printf %q "$envfile")"
tmux set-option -t rec status off
