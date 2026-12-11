# Sourced by the tapes inside a hidden section. Local demo values only.
export FIDESLAYER_API=http://127.0.0.1:8787
export TOKEN=local-demo-token
export AUTH="Authorization: Bearer $TOKEN"
export JSON="Content-Type: application/json"
# Private values (repo name, check-run id) come from a file outside this folder.
[ -f "$HOME/.config/fl-app-gate-videos/private.env" ] && . "$HOME/.config/fl-app-gate-videos/private.env"
