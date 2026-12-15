# Re-record the agentic setup video

One video. It shows an AI agent (Claude Code) onboarding a small demo repository to FidesLayer through the public onboarding skill and the FidesLayer MCP. Every product frame is a real recording. The terminal comes from a real Claude Code session in `tmux`, shown in a browser terminal (`ttyd`) and captured by Playwright `recordVideo`. The web app comes from Playwright on `https://app.fideslayer.com`. Remotion only adds title cards, the step counter and captions. The voice-over comes from a local text-to-speech model.

## Requirements

- macOS or Linux with `node`, `python3`, `ffmpeg`, `tmux`, `ttyd` and the `claude` command line.
- A UTF-8 locale. Without it `tmux` draws the Claude Code symbols as underscores.
- A test mailbox that you control. `setup/read_signin_mail_tm.py` reads the sign-in email from a throwaway `mail.tm` inbox. Use a new account, never a real one.
- A demo repository folder at `/tmp/demo/acme-shop` with a few source files, a test and a CI file.
- A Python 3.12 environment with `qwen-tts` and the Qwen3-TTS CustomVoice model folder in `TTS_MODEL`.

## Run

1. `cd pw && npm i && npx playwright install chromium && cd ..`
2. Sign in the test account once and approve the MCP sign-in URL: `INBOX=<inbox.json> node pw/auth_mcp.cjs <email> <state.json> <sign-in-url>`.
3. Start the demo shell: `setup/rec_session.sh 160 38`.
4. Serve it in a browser: `ttyd -W -p 7681 -t fontSize=22 tmux -u attach -t rec`.
5. Start the recorder: `node pw/record_terminal.cjs rec/take http://localhost:7681 /tmp/demo/rec_done`.
6. Start the driver: `python3 setup/driver.py rec/take 3`. It types the prompt and the approval and waits for the agent.
7. Record the web app: `node pw/record_agentic_web.cjs <state.json> rec/web`.
8. Synthesize the voice: `TTS_DTYPE=bfloat16 TTS_MODEL=<model folder> python setup/tts_local.py`.
9. Cut the footage and build the timeline: `python3 setup/prep_timeline.py rec/take/terminal.webm rec/web/web.webm`.
10. Render: `setup/render_chunks.sh`. It is resumable and writes `out/setup-agentic.mp4`.

The driver writes `marks.json` with the time of each step. `edits.json` says which part of the raw footage each scene shows. Each recording creates a real System and Flows in the account that you sign in with. Delete them before the next take.
