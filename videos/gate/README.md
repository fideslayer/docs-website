Re-record the Gate pull requests videos.

# Re-record the FidesLayer gate videos

Two videos. Both use the real local FidesLayer Registry and real recordings.

| File | What it shows |
| --- | --- |
| `gate-setup-humans.mp4` | Public App page (browser), local API setup (terminal), real App check run (terminal) |
| `gate-agent-loop.mp4` | Agent lists Flows, creates a run with GitHub fields, submits, reads the verdict |

## Requirements

- NixOS with `docker`, `python3`, `node`, `gh` (logged in), `jq`, `curl`.
- The registry source at `origin/develop`, extracted to a folder. Set `REGISTRY_SRC` to it.
- `cd <videos> && npm i playwright && npx playwright install chromium` in `pw/`.
- A private file `~/.config/fl-app-gate-videos/private.env` (outside this folder, never committed) with:
  `PRIVATE_REPO`, `CHECK_RUN_ID`, `PR_NUMBER`. These stay hidden on screen.

## Run

    REGISTRY_SRC=<extracted registry tree> bash setup/record_all.sh

## Files

- `start_local_stack.sh`: Postgres (port 55432), stub Auth Service (port 8788), Registry (port 8787).
- `mock_auth.py`: stub for the private Auth Service. Accepts any token. Local demo only.
- `record_browser.cjs`: Playwright recording of the public App page, logged out.
- `terminal-local-api.tape`, `terminal-check-run.tape`, `terminal-agent-loop.tape`: VHS scripts.
- `seed_flows.sh`: creates two Flows for a System (idempotent).
- `env.sh`: sets `FIDESLAYER_API` and the local token. Sourced inside hidden tape sections.
- `build_videos.py`: title cards, lower-third captions, blur, WebVTT, encoding.

## Facts the videos rely on

- Registry routes: `POST /api/v1/systems`, `PUT|GET /api/v1/systems/{id}/github-repository`,
  `POST /api/v1/flows`, `GET /api/v1/flows`, `POST /api/v1/flows/{id}/runs`,
  `POST /api/v1/runs/{id}/execute` (`execution_target: local_agent`),
  `POST /api/v1/runs/{id}/result`, `POST /api/v1/runs/{id}/review` (`decision: pass`),
  `GET /api/v1/systems/{id}/pr-validations?sha=`.
- A `done` run with no review stays `pending`. The `review` call with `pass` makes it `approved`.
- The pr-validations route expects a GitHub Actions token in production. The stub accepts any token.
- Demo repository: `octocat/Hello-World`, id `1296269` (from `gh api repos/octocat/Hello-World --jq .id`).
  Demo PR `#11850`, head `10e5d5c00032cb6834ead236de9c597dc4d253fc`.
- The logged-out App page shows no Install button. Sign in to see it. The page fits one screen, so it does not scroll.

## Timing notes

- `build_videos.py` cuts the first 7.8 s of the raw agent take (setup lines before the first step). Caption times are measured on the trimmed clip. Re-check them with `setup/blur_check_sheets.sh` after a re-record.
- Title cards, lower thirds and the one blur box are the only non-recorded pixels. The blur box covers the developer label on the App page.
- Stop the local stack: `docker rm -f fl-local-registry fl-local-pg`, then stop `python3 setup/mock_auth.py`.
