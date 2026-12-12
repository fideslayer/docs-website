# Video 1, part c. Reads a real App check run on a real pull request.
# The repository name and check-run id come from ~/.config/fl-app-gate-videos/private.env
# and are never typed on screen.
Output raw/terminal-check-run.mp4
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

Type "# Step 5. Read the App check on a real pull request."
Enter
Type `gh api repos/$PRIVATE_REPO/check-runs/$CHECK_RUN_ID --jq '{name,conclusion,title:.output.title}'`
Enter
Sleep 6s
