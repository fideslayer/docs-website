# Records the real Claude Code CLI adding the FidesLayer MCP server. It uses a throwaway config folder.
Output .run/terminal-connect-agent.mp4
Set Shell "bash"
Set FontFamily "Menlo"
Set FontSize 28
Set Width 1920
Set Height 1080
Set Padding 40
Set TypingSpeed 55ms
Set Framerate 30
Set Theme "Dracula"

Hide
Type "rm -rf /tmp/demo && mkdir -p /tmp/demo && cd /tmp/demo && export CLAUDE_CONFIG_DIR=/tmp/demo/.config && export PS1='$ ' && clear"
Enter
Sleep 1s
Show

Sleep 2s
Type "claude mcp add --transport http fideslayer https://mcp.fideslayer.com/mcp"
Sleep 800ms
Enter
Sleep 4s
Type "claude mcp list"
Sleep 800ms
Enter
Sleep 10s
