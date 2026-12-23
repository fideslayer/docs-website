#!/usr/bin/env python3
"""FidesLayer merge hook for Claude Code. Python 3, standard library only.

Commands: install (copy here, add one PreToolUse entry, then login),
login, uninstall (remove only this entry), hook (default; reads JSON on stdin).
This hook is a local guard. It is not enforcement.
"""

import base64
import hashlib
import json
import os
import re
import secrets
import shlex
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

MCP_URL = "https://mcp.fideslayer.com"
REGISTRY_URL = "https://registry.fideslayer.com"
MARK = "merge-hook.py"
MATCHER = "Bash|mcp__.*merge_pull_request"
TIMEOUT = 15
CLI_MERGE = re.compile(r"\bgh\s+pr\s+merge\b([^;&|\n]*)")
GH_CALL = re.compile(r"\bgh\s+(?:pr\s+merge|api)\b")
API_CALL = re.compile(r"\bgh\s+api\b([^;&|\n]*)")
API_MERGE = re.compile(r"(?:repos/([^/\s{}]+)/([^/\s{}]+)/)?pulls/(\d+)/merge\b")
CD_PREFIX = re.compile(r"\s*cd\s+(.+?)\s*(?:&&|;)\s*")
UNSAFE_PREFIX = re.compile(r"\b(?:cd|pushd|popd)\b|[()`]|\$\(")
DYNAMIC_PATH = re.compile(r"[$`*?\[{]")
PR_URL = re.compile(r"https?://github\.com/([^/\s]+/[^/\s]+)/pull/(\d+)")
# gh pr merge options that take a value; that value is not the pull request.
VALUE_OPTIONS = {"-t", "--subject", "-b", "--body", "-F", "--body-file",
                 "--match-head-commit", "-A", "--author-email"}
API_FIELD_FLAGS = ("-f", "-F", "--field", "--raw-field", "--input")
RELOGIN = "run `python3 ~/.fideslayer/merge-hook.py login`"


class Unavailable(Exception):
    """FidesLayer gives no answer: signed out, unreachable or failing."""


def state_dir():
    return Path.home() / ".fideslayer"


def config_dir():
    return Path(os.environ.get("CLAUDE_CONFIG_DIR") or Path.home() / ".claude")


def load_json(path, default=None):
    try:
        return json.loads(Path(path).read_text())
    except (OSError, ValueError):
        return default


def save_json(path, data, mode=0o600):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    tmp = path.with_name(path.name + ".tmp")
    tmp.unlink(missing_ok=True)
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, mode)
    with os.fdopen(fd, "w") as f:
        json.dump(data, f, indent=2)
        f.write("\n")
    os.chmod(tmp, mode)
    os.replace(tmp, path)


def file_mode(path):
    """Keep the mode of an existing file. A new file is private."""
    return path.stat().st_mode & 0o777 if path.exists() else 0o600


def request(url, data=None, form=False, headers=None):
    """Return (status, body dict). Raise Unavailable when no HTTP answer arrives."""
    headers = dict(headers or {})
    body = None
    if data is not None:
        body = urllib.parse.urlencode(data).encode() if form else json.dumps(data).encode()
        headers["Content-Type"] = (
            "application/x-www-form-urlencoded" if form else "application/json"
        )
    req = urllib.request.Request(url, data=body, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
            return resp.status, parse_body(resp.read())
    except urllib.error.HTTPError as err:
        try:
            return err.code, parse_body(err.read())
        finally:
            err.close()
    except (OSError, ValueError) as err:
        raise Unavailable(f"cannot reach FidesLayer ({err})") from err


def parse_body(raw):
    try:
        body = json.loads(raw)
    except ValueError:
        return {}
    return body if isinstance(body, dict) else {}


def access_token():
    path = state_dir() / "auth.json"
    auth = load_json(path)
    if not auth or "access_token" not in auth:
        raise Unavailable(f"signed out, {RELOGIN}")
    if auth.get("expires_at", 0) > time.time() + 60:
        return auth["access_token"]
    if not auth.get("refresh_token"):
        raise Unavailable(f"sign-in expired, {RELOGIN}")
    refresh = {"grant_type": "refresh_token", "refresh_token": auth["refresh_token"],
               "client_id": auth["client_id"]}
    status, tokens = request(auth["token_endpoint"], data=refresh, form=True)
    if status != 200 or "access_token" not in tokens:
        raise Unavailable(f"sign-in expired, {RELOGIN}")
    auth.update(access_token=tokens["access_token"],
                refresh_token=tokens.get("refresh_token", auth["refresh_token"]),
                expires_at=time.time() + int(tokens.get("expires_in", 3600)))
    save_json(path, auth)
    return auth["access_token"]


def split(args):
    try:
        return shlex.split(args)
    except ValueError:
        return args.split()


def cli_target(args):
    """Return {"repo", "pr"}; "pr" is a number, a URL's number or a branch name."""
    tokens = iter(split(args))
    repo = pr = None
    for token in tokens:
        if token in VALUE_OPTIONS:
            next(tokens, None)
        elif token in ("-R", "--repo"):
            repo = next(tokens, None)
        elif token.startswith("--repo="):
            repo = token[len("--repo=") :]
        elif token.startswith("-R") and len(token) > 2:
            repo = token[2:]
        elif token.startswith("-"):
            continue
        elif pr is None:
            pr = token
    url = PR_URL.match(pr or "")
    return {"repo": url[1], "pr": url[2]} if url else {"repo": repo, "pr": pr}


def api_writes(args):
    """True for a non-GET method or any field flag. The merge endpoint needs one."""
    tokens = iter(split(args))
    method = "GET"
    for token in tokens:
        if token in ("-X", "--method"):
            method = next(tokens, "GET")
        elif token.startswith("--method="):
            method = token.split("=", 1)[1]
        elif token.startswith("-X"):
            method = token[2:]
        elif token.startswith(API_FIELD_FLAGS):
            return True
    return method.upper() != "GET"


def target_of(event):
    """Return {"repo", "pr"} for a merge call, else None. Either value may be None."""
    tool = event.get("tool_name", "")
    data = event.get("tool_input") or {}
    if tool.startswith("mcp__") and tool.endswith("merge_pull_request"):
        owner, name = data.get("owner"), data.get("repo")
        number = data.get("pull_number")
        repo = f"{owner}/{name}" if owner and name else None
        return {"repo": repo, "pr": str(number) if number else None}
    if tool != "Bash":
        return None
    command = str(data.get("command", ""))
    cli = CLI_MERGE.search(command)
    if cli:
        return cli_target(cli[1])
    for call in API_CALL.finditer(command):
        match = API_MERGE.search(call[1])
        if match and api_writes(call[1]):
            repo = f"{match[1]}/{match[2]}" if match[1] else None
            return {"repo": repo, "pr": match[3]}
    return None


def merge_dir(event):
    """Return the directory the merge runs in, or None when it is not certain."""
    cwd = event.get("cwd") or None
    command = str((event.get("tool_input") or {}).get("command", ""))
    start = GH_CALL.search(command)
    before = command[: start.start()] if start else ""
    if not UNSAFE_PREFIX.search(before):
        return cwd
    cd = CD_PREFIX.fullmatch(before)
    if not cd:
        return None
    try:
        parts = shlex.split(cd[1])
    except ValueError:
        return None
    raw = parts[0] if len(parts) == 1 else ""
    if not raw or raw == "-" or DYNAMIC_PATH.search(raw) or "~" in raw[1:]:
        return None
    target = os.path.expanduser(raw)
    if os.path.isabs(target):
        return os.path.normpath(target)
    return os.path.normpath(os.path.join(cwd, target)) if cwd else None


def gh(*args, cwd=None):
    done = subprocess.run(["gh", *args], capture_output=True, text=True, timeout=TIMEOUT,
                          cwd=cwd)
    if done.returncode:
        raise RuntimeError(done.stderr.strip() or f"gh {args[0]} failed")
    return done.stdout


def resolve(target, cwd):
    """Return (repo, pr, head_sha, numeric repository id) for the merge target."""
    if cwd is None and not (target["repo"] and target["pr"]):
        raise Unavailable("cannot tell which directory the merge runs in")
    view = ["pr", "view"]
    if target["pr"]:
        view.append(target["pr"])
    if target["repo"]:
        view += ["-R", target["repo"]]
    info = json.loads(gh(*view, "--json", "headRefOid,url", cwd=cwd))
    url = PR_URL.match(info["url"])
    repo_id = json.loads(gh("api", f"repos/{url[1]}", cwd=cwd))["id"]
    return url[1], url[2], info["headRefOid"], int(repo_id)


def tracked_map():
    return load_json(state_dir() / "tracked.json", {})


def verdict(repo, pr, sha, rid):
    """Return (exit_code, message) from the registry answer. Exit 2 blocks."""
    auth = {"Authorization": f"Bearer {access_token()}"}
    status, body = request(
        f"{REGISTRY_URL}/api/v1/github-repositories/{rid}/systems", headers=auth
    )
    if status == 401:
        raise Unavailable(f"sign-in was refused, {RELOGIN}")
    if status != 200 or "systems" not in body:
        raise Unavailable(f"systems lookup returned HTTP {status}")
    systems = body["systems"]
    if not systems:
        return 0, ""
    tracked = tracked_map()
    tracked[repo] = rid
    save_json(state_dir() / "tracked.json", tracked, 0o644)
    query = urllib.parse.urlencode({"sha": sha, "repository_id": rid})
    problems = []
    for system in systems:
        sid = urllib.parse.quote(str(system["system_id"]), safe="")
        status, body = request(
            f"{REGISTRY_URL}/api/v1/systems/{sid}/pr-validations?{query}", headers=auth
        )
        if status == 401:
            raise Unavailable(f"sign-in was refused, {RELOGIN}")
        if status == 200 and body.get("status") == "approved":
            continue
        reason = body.get("error") or body.get("status") or f"HTTP {status}"
        problems.append(f"- {system.get('name') or sid}: {reason}")
    if not problems:
        return 0, ""
    return 2, (
        f"FidesLayer merge hook blocked this merge: {repo}#{pr} at {sha[:12]} is not approved.\n"
        + "\n".join(problems)
        + "\nAgent: create and submit a FidesLayer run for this exact commit through "
        "the FidesLayer MCP server, then retry the merge.\n"
    )


def unverified(repo, rid, why):
    """Block when the repository is tracked; otherwise allow with a warning."""
    tracked = tracked_map()
    if (repo and repo in tracked) or (rid is not None and rid in tracked.values()):
        return 2, (
            f"FidesLayer merge hook blocked this merge: {why}.\n"
            "This repository is tracked. Fix the cause, then retry.\n"
        )
    return 0, f"FidesLayer merge hook could not check this merge: {why}. Allowing it.\n"


def evaluate(event):
    """Return (exit_code, message). Exit 2 blocks the merge."""
    repo = rid = None
    try:
        target = target_of(event)
        if target is None:
            return 0, ""
        repo = target["repo"]
        repo, pr, sha, rid = resolve(target, merge_dir(event))
        return verdict(repo, pr, sha, rid)
    except Unavailable as err:
        return unverified(repo, rid, str(err))
    except Exception as err:  # the hook must never crash a merge check
        return unverified(repo, rid, f"the check failed ({err})")


def run_hook():
    try:
        event = json.load(sys.stdin)
    except ValueError:
        return 0
    code, message = evaluate(event)
    if message and code:
        print(message, end="", file=sys.stderr)
    elif message:
        print(json.dumps({"systemMessage": message.strip()}))
    return code


def read_settings(path):
    if not path.exists():
        return {}
    try:
        settings = json.loads(path.read_text())
    except ValueError:
        settings = None
    if not isinstance(settings, dict):
        raise ValueError(f"{path} is not a valid JSON object; fix it, then install again")
    return settings


def without_ours(entries):
    kept = []
    for entry in entries:
        inner = entry.get("hooks")
        if inner is None:
            kept.append(entry)
            continue
        left = [h for h in inner if MARK not in str(h.get("command", ""))]
        if left or not inner:
            kept.append({**entry, "hooks": left})
    return kept


def write_hook():
    """Copy this file into place and point one PreToolUse entry at it."""
    dst = state_dir() / MARK
    dst.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    if Path(__file__).resolve() != dst.resolve():
        shutil.copyfile(__file__, dst)
    dst.chmod(0o755)
    path = config_dir() / "settings.json"
    settings = read_settings(path)
    hooks = settings.setdefault("hooks", {})
    entry = {"matcher": MATCHER, "hooks": [{"type": "command", "command": f'python3 "{dst}"'}]}
    hooks["PreToolUse"] = without_ours(hooks.get("PreToolUse", [])) + [entry]
    save_json(path, settings, file_mode(path))
    return path


def install():
    print(f"Installed the hook in {write_hook()}.")
    return login()


def uninstall():
    path = config_dir() / "settings.json"
    if not path.exists():
        print("No Claude Code settings found. Nothing to remove.")
        return 0
    settings = read_settings(path)
    pre = settings.get("hooks", {}).get("PreToolUse")
    if pre is not None:
        settings["hooks"]["PreToolUse"] = without_ours(pre)
    save_json(path, settings, file_mode(path))
    print(f"Removed the hook from {path}.")
    return 0


class Callback(BaseHTTPRequestHandler):
    def do_GET(self):
        url = urllib.parse.urlsplit(self.path)
        if url.path != "/callback":
            self.send_error(404)
            return
        self.server.result = dict(urllib.parse.parse_qsl(url.query))
        self.send_response(200)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.end_headers()
        self.wfile.write(b"FidesLayer sign-in is complete. You can close this tab.\n")

    def log_message(self, *args):
        pass


def login():
    status, meta = request(f"{MCP_URL}/.well-known/oauth-authorization-server")
    if status != 200:
        raise Unavailable(f"sign-in metadata returned HTTP {status}")
    server = HTTPServer(("127.0.0.1", 0), Callback)
    try:
        redirect = f"http://127.0.0.1:{server.server_port}/callback"
        reg = {"client_name": "FidesLayer merge hook", "redirect_uris": [redirect],
               "grant_types": ["authorization_code", "refresh_token"],
               "response_types": ["code"], "token_endpoint_auth_method": "none"}
        status, client = request(meta.get("registration_endpoint", ""), data=reg)
        if status not in (200, 201) or "client_id" not in client:
            raise Unavailable(f"client registration returned HTTP {status}")
        verifier = secrets.token_urlsafe(64)
        digest = hashlib.sha256(verifier.encode()).digest()
        challenge = base64.urlsafe_b64encode(digest).decode().rstrip("=")
        state = secrets.token_urlsafe(24)
        params = {"response_type": "code", "client_id": client["client_id"],
                  "redirect_uri": redirect, "code_challenge": challenge,
                  "code_challenge_method": "S256", "state": state}
        url = f"{meta['authorization_endpoint']}?{urllib.parse.urlencode(params)}"
        print(f"Sign in at this address if the browser does not open:\n{url}")
        webbrowser.open(url)
        server.result = None
        server.timeout = 300
        server.handle_request()
    finally:
        server.server_close()
    result = server.result or {}
    if result.get("state") != state:
        raise Unavailable("sign-in state did not match, run login again")
    if "error" in result:
        raise Unavailable(f"sign-in was refused ({result['error']})")
    if "code" not in result:
        raise Unavailable("sign-in timed out")
    exchange = {"grant_type": "authorization_code", "code": result["code"],
                "redirect_uri": redirect, "client_id": client["client_id"],
                "code_verifier": verifier}
    status, tokens = request(meta["token_endpoint"], data=exchange, form=True)
    if status != 200 or "access_token" not in tokens:
        raise Unavailable(f"token exchange returned HTTP {status}")
    save_json(state_dir() / "auth.json", {
        "client_id": client["client_id"], "token_endpoint": meta["token_endpoint"],
        "access_token": tokens["access_token"],
        "refresh_token": tokens.get("refresh_token", ""),
        "expires_at": time.time() + int(tokens.get("expires_in", 3600))})
    print("Signed in. Tokens are stored in ~/.fideslayer/auth.json.")
    return 0


def main(argv):
    commands = {"install": install, "login": login, "uninstall": uninstall, "hook": run_hook}
    name = argv[1] if len(argv) > 1 else "hook"
    if name not in commands:
        print(__doc__, file=sys.stderr)
        return 2
    try:
        return commands[name]() or 0
    except (Unavailable, OSError, ValueError) as err:
        print(f"merge-hook: {err}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv))
