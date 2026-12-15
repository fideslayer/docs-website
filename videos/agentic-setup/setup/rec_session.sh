#!/bin/bash
# Starts a clean demo shell in the detached tmux session 'rec'. Usage: setup/rec_session.sh [cols] [rows]
# Needs CLAUDE_CONFIG_DIR (a clean Claude Code config with the FidesLayer MCP added) and CLAUDE_CODE_OAUTH_TOKEN in the environment.
# The shell starts in /tmp/demo/acme-shop, so the recording shows no personal path.
set -eu
: "${CLAUDE_CONFIG_DIR:?set CLAUDE_CONFIG_DIR}" "${CLAUDE_CODE_OAUTH_TOKEN:?set CLAUDE_CODE_OAUTH_TOKEN}"
tmux kill-session -t rec 2>/dev/null || true
tmux -u new-session -d -s rec -x "${1:-160}" -y "${2:-38}" -c /tmp/demo/acme-shop \
  "env PS1='\$ ' HOME=$HOME PATH=$PATH LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 TERM=xterm-256color DISABLE_AUTOUPDATER=1 CLAUDE_CONFIG_DIR=$CLAUDE_CONFIG_DIR CLAUDE_CODE_OAUTH_TOKEN=$CLAUDE_CODE_OAUTH_TOKEN bash --norc --noprofile -i"
tmux set-option -t rec status off
