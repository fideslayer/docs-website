#!/usr/bin/env bash
# Creates two Flows for one System, once. Usage: seed_flows.sh <system_id>
set -euo pipefail
API="${FIDESLAYER_API:-http://127.0.0.1:8787}"
AUTH="Authorization: Bearer ${TOKEN:-local-demo-token}"
SYSTEM_ID="$1"
existing="$(curl -s "$API/api/v1/flows" -H "$AUTH" | jq -r --arg s "$SYSTEM_ID" '.[] | select(.system_id==$s) | .name')"
for pair in "sign-in|Open the sign-in page and sign in with the test account." \
            "checkout|Add one item to the cart and check the cart total."; do
  name="${pair%%|*}"; text="${pair#*|}"
  if grep -qx "$name" <<<"$existing"; then continue; fi
  curl -s -X POST "$API/api/v1/flows" -H "$AUTH" -H "Content-Type: application/json" \
    -d "$(jq -n --arg s "$SYSTEM_ID" --arg n "$name" --arg i "$text" '{system_id:$s,name:$n,instructions:$i}')" >/dev/null
done
echo "Flows ready for system $SYSTEM_ID"
