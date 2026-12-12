# Video 1, part b. Real commands against the local FidesLayer Registry.
# Run from the videos folder: vhs setup/terminal-local-api.tape
Output raw/terminal-local-api.mp4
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
Show

Type "# Step 1. Get the numeric id of the example repository."
Enter
Type "REPO_ID=$(gh api repos/octocat/Hello-World --jq .id); echo $REPO_ID"
Enter
Sleep 4s

Type "# Step 2. Create a System for the repository."
Enter
Type `SYSTEM_ID=$(curl -s -X POST $FIDESLAYER_API/api/v1/systems -H "$AUTH" -H "$JSON" -d "{\"name\":\"acme-shop-$(date +%s)\",\"workspace_id\":\"workspace-local-demo\"}" | jq -r .id); echo $SYSTEM_ID`
Enter
Sleep 4s

Type "# Step 3. Link the System to the repository."
Enter
Type `curl -s -X PUT $FIDESLAYER_API/api/v1/systems/$SYSTEM_ID/github-repository -H "$AUTH" -H "$JSON" -d "{\"repository_id\":\"$REPO_ID\",\"repository\":\"octocat/Hello-World\"}" | jq .`
Enter
Sleep 4s

Type "# Step 4. Read the link back."
Enter
Type `curl -s $FIDESLAYER_API/api/v1/systems/$SYSTEM_ID/github-repository -H "$AUTH" | jq .`
Enter
Sleep 5s

Hide
Type "echo $SYSTEM_ID > .run/system_id"
Enter
Sleep 500ms
