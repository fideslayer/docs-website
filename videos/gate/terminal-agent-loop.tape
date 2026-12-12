# Video 2. The customer agent handles one pull request on the local Registry.
# Uses the Product API. The MCP tool create_run_for_flow does not take the GitHub fields yet.
# Needs raw/ .run/system_id from terminal-local-api.tape (run that first).
# Run from the videos folder: vhs setup/terminal-agent-loop.tape
Output raw/terminal-agent-loop.mp4
Set Shell "bash"
Set FontFamily "DejaVu Sans Mono"
Set FontSize 22
Set Width 1280
Set Height 720
Set Padding 24
Set TypingSpeed 40ms
Set Framerate 30
Set Theme "Dracula"

Hide
Type "cd ~/work/fl-app-gate/videos && source setup/env.sh && export PS1='$ ' && clear"
Enter
Sleep 1s
Type "export SYSTEM_ID=$(cat .run/system_id) REPO_ID=1296269 DEMO_SHA=10e5d5c00032cb6834ead236de9c597dc4d253fc"
Enter
Type `./setup/seed_flows.sh $SYSTEM_ID && FLOW_ID=$(curl -s $FIDESLAYER_API/api/v1/flows -H "$AUTH" | jq -r --arg s $SYSTEM_ID '.[] | select(.system_id==$s and .name=="checkout") | .id') && clear`
Enter
Sleep 2s
Show

Type "# Step 1. List the Flows of the System. The agent picks the Flows for the change."
Enter
Type `curl -s $FIDESLAYER_API/api/v1/flows -H "$AUTH" | jq -r --arg s $SYSTEM_ID '.[] | select(.system_id==$s) | .name'`
Enter
Sleep 5s

Type "# Step 2. Create a run for the pull request head commit."
Enter
Type `RUN_ID=$(curl -s -X POST $FIDESLAYER_API/api/v1/flows/$FLOW_ID/runs -H "$AUTH" -H "$JSON" -d "{\"github\":{\"repository_id\":\"$REPO_ID\",\"repository\":\"octocat/Hello-World\",\"pr_number\":11850,\"head_sha\":\"$DEMO_SHA\"}}" | jq -r .id); echo $RUN_ID`
Enter
Sleep 4s

Type "# Step 3. Start the run on the local agent. FidesLayer does not run the agent."
Enter
Type `curl -s -X POST $FIDESLAYER_API/api/v1/runs/$RUN_ID/execute -H "$AUTH" -H "$JSON" -d '{"execution_target":"local_agent"}' | jq -r .status`
Enter
Sleep 4s

Type "# Step 4. The agent runs its own tests. Then it submits the result."
Enter
Type `curl -s -X POST $FIDESLAYER_API/api/v1/runs/$RUN_ID/result -H "$AUTH" -H "$JSON" -d '{"steps":[{"key":"sign-in","status":"passed"},{"key":"checkout","status":"passed"}],"report":"Both Flows passed.","confidence":0.93}' | jq -r .status`
Enter
Sleep 4s

Type "# Step 5. The agent records its verdict as pass."
Enter
Type `curl -s -X POST $FIDESLAYER_API/api/v1/runs/$RUN_ID/review -H "$AUTH" -H "$JSON" -d '{"decision":"pass"}' | jq -r .review_decision`
Enter
Sleep 4s

Type "# Step 6. Read the gate verdict for the head commit."
Enter
Type `curl -s "$FIDESLAYER_API/api/v1/systems/$SYSTEM_ID/pr-validations?sha=$DEMO_SHA" -H "$AUTH" | jq .`
Enter
Sleep 7s
