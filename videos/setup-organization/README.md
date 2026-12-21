Re-record the "Set up FidesLayer in your organization" video.

# Re-record the setup video

One video. Every product frame is a real recording. Browser steps use Playwright `recordVideo` on the running app. The terminal step uses VHS and the real Claude Code command line. Remotion only adds title cards, the step counter, highlights, zoom and captions. The voice-over comes from a local text-to-speech model.

| Step | Source |
| --- | --- |
| 1-6 and 8 | `pw/record_web.cjs` records `https://app.fideslayer.com` with a new account |
| 7 | `pw/record_web.cjs` records the public GitHub App page |
| 9 | `setup/terminal-connect-agent.tape` records `claude mcp add` and `claude mcp list` |

## Requirements

- macOS or Linux with `node`, `python3`, `ffmpeg`, `vhs` and the `claude` command line.
- A mailbox that you control, with plus-address aliases. `setup/read_signin_mail.py` reads the sign-in email through `himalaya`. The mailbox account must be named `personal`, or set `HIMALAYA_ACCOUNT` to its name. The recorder blurs the address in the page.
- A Python 3.12 environment with `qwen-tts`, and the Qwen3-TTS CustomVoice model folder in `TTS_MODEL`.

## Run

    cd pw && npm i && npx playwright install chromium && cd ..
    (cd remotion && npm i)
    # setup/tts_kokoro.py is a lighter fallback for the next line when the model is too slow.
    TTS_DTYPE=bfloat16 TTS_MODEL=<model folder> python setup/tts_local.py
    DUR=voice/durations.json node pw/record_web.cjs <you+alias@example.com> .run/rec
    vhs setup/terminal-connect-agent.tape
    python3 setup/prep_timeline.py .run/rec .run/terminal-connect-agent.mp4
    setup/render_chunks.sh   # resumable; writes out/setup-organization-new.mp4

Each recording creates a real workspace in the account you sign in with. Use a throwaway account.

## Files

- `narration.json`: the narration text. Edit it first, then re-run the text-to-speech step.
- `setup/prep_timeline.py`: builds the timeline, the WebVTT file and the converted footage.
- `remotion/`: the composition. Brand values come from the design-system tokens.
