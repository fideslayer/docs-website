"""Unit tests for public/merge-hook.py. Standard library only; no network."""

import base64
import contextlib
import hashlib
import importlib.util
import io
import json
import os
import re
import subprocess
import tempfile
import threading
import time
import unittest
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from unittest import mock

HOOK = Path(__file__).resolve().parent.parent / "public" / "merge-hook.py"
spec = importlib.util.spec_from_file_location("merge_hook", HOOK)
hook = importlib.util.module_from_spec(spec)
spec.loader.exec_module(hook)


class FakeRegistry:
    """A loopback registry. Tests set the answers it returns."""

    def __init__(self):
        self.systems = (200, {"systems": []})
        self.validations = {}
        self.hits = []
        fake = self

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                fake.hits.append(self.path)
                if self.headers.get("Authorization") != "Bearer test-token":
                    return self._send(401, {"error": "unauthorized"})
                path = urllib.parse.urlsplit(self.path).path
                if path == "/api/v1/github-repositories/42/systems":
                    return self._send(*fake.systems)
                match = re.fullmatch(r"/api/v1/systems/([^/]+)/pr-validations", path)
                if match:
                    default = (404, {"error": "no_run"})
                    return self._send(*fake.validations.get(match[1], default))
                return self._send(404, {"error": "not_found"})

            def _send(self, status, body):
                raw = json.dumps(body).encode()
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)

            def log_message(self, *args):
                pass

        self.server = HTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.server.server_port}"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def close(self):
        self.server.shutdown()
        self.server.server_close()


class HomeTestCase(unittest.TestCase):
    """Run each test with a temporary HOME and Claude Code config folder."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.home = Path(tmp.name)
        env = mock.patch.dict(
            os.environ,
            {"HOME": str(self.home), "CLAUDE_CONFIG_DIR": str(self.home / ".claude")},
        )
        env.start()
        self.addCleanup(env.stop)

    def settings_path(self):
        return self.home / ".claude" / "settings.json"


def bash(command):
    return {"tool_name": "Bash", "tool_input": {"command": command}}


class DetectionTests(unittest.TestCase):
    def test_cli_merge_with_repo_flag_is_detected(self):
        target = hook.target_of(bash("gh pr merge 5 -R acme/api --squash"))
        self.assertEqual(target, {"repo": "acme/api", "pr": "5"})

    def test_merge_after_a_chain_with_pr_url_is_detected(self):
        command = "cd repo && gh pr merge https://github.com/acme/api/pull/7"
        self.assertEqual(hook.target_of(bash(command)), {"repo": "acme/api", "pr": "7"})

    def test_api_merge_call_is_detected(self):
        command = "gh api -X PUT repos/acme/api/pulls/9/merge"
        self.assertEqual(hook.target_of(bash(command)), {"repo": "acme/api", "pr": "9"})

    def test_other_gh_and_shell_commands_are_ignored(self):
        for command in ["gh pr view 5", "git status", "gh api repos/acme/api/pulls/9"]:
            with self.subTest(command=command):
                self.assertIsNone(hook.target_of(bash(command)))

    def test_option_values_are_not_the_pr_number(self):
        command = "gh pr merge -t 7 -b 8 -F 3 -A 4 --match-head-commit 6 5 -R acme/api"
        self.assertEqual(hook.target_of(bash(command)), {"repo": "acme/api", "pr": "5"})

    def test_branch_argument_is_kept_as_the_target(self):
        command = "gh pr merge feature-x -R acme/api"
        self.assertEqual(hook.target_of(bash(command)), {"repo": "acme/api", "pr": "feature-x"})

    def test_read_only_api_call_is_not_a_merge(self):
        for command in [
            "gh api repos/acme/api/pulls/9/merge",
            "gh api -X GET repos/acme/api/pulls/9/merge",
        ]:
            with self.subTest(command=command):
                self.assertIsNone(hook.target_of(bash(command)))

    def test_api_repo_comes_from_the_same_url_as_the_pr(self):
        command = "gh api repos/acme/api/pulls/1 && gh api -X PUT repos/other/lib/pulls/2/merge"
        self.assertEqual(hook.target_of(bash(command)), {"repo": "other/lib", "pr": "2"})

    def test_mcp_merge_tool_is_detected(self):
        event = {
            "tool_name": "mcp__github__merge_pull_request",
            "tool_input": {"owner": "acme", "repo": "api", "pull_number": 3},
        }
        self.assertEqual(hook.target_of(event), {"repo": "acme/api", "pr": "3"})

    def test_other_mcp_tools_are_ignored(self):
        event = {"tool_name": "mcp__github__get_pull_request", "tool_input": {}}
        self.assertIsNone(hook.target_of(event))


class SettingsTests(HomeTestCase):
    def test_install_keeps_other_settings_and_is_idempotent(self):
        original = {
            "model": "x",
            "hooks": {
                "PreToolUse": [
                    {"matcher": "Write", "hooks": [{"type": "command", "command": "echo keep"}]}
                ]
            },
        }
        self.settings_path().parent.mkdir(parents=True)
        self.settings_path().write_text(json.dumps(original))
        hook.write_hook()
        first = self.settings_path().read_text()
        hook.write_hook()
        self.assertEqual(self.settings_path().read_text(), first)
        data = json.loads(first)
        self.assertEqual(data["model"], "x")
        commands = [h["command"] for e in data["hooks"]["PreToolUse"] for h in e["hooks"]]
        self.assertIn("echo keep", commands)
        self.assertEqual(sum(hook.MARK in c for c in commands), 1)

    def test_invalid_settings_are_refused_and_not_overwritten(self):
        self.settings_path().parent.mkdir(parents=True)
        self.settings_path().write_text("{not json")
        with self.assertRaises(ValueError):
            hook.write_hook()
        self.assertEqual(self.settings_path().read_text(), "{not json")

    def test_uninstall_removes_only_the_hook(self):
        original = {"model": "x", "hooks": {"PreToolUse": [{"matcher": "Write", "hooks": [{"type": "command", "command": "echo keep"}]}]}}
        self.settings_path().parent.mkdir(parents=True)
        self.settings_path().write_text(json.dumps(original))
        hook.write_hook()
        hook.uninstall()
        self.assertEqual(json.loads(self.settings_path().read_text()), original)

    def test_install_keeps_existing_settings_mode(self):
        self.settings_path().parent.mkdir(parents=True)
        self.settings_path().write_text("{}")
        self.settings_path().chmod(0o640)
        hook.write_hook()
        self.assertEqual(self.settings_path().stat().st_mode & 0o777, 0o640)

    def test_uninstall_keeps_existing_settings_mode(self):
        self.settings_path().parent.mkdir(parents=True)
        self.settings_path().write_text("{}")
        self.settings_path().chmod(0o640)
        hook.write_hook()
        hook.uninstall()
        self.assertEqual(self.settings_path().stat().st_mode & 0o777, 0o640)

    def test_new_settings_file_is_mode_0600(self):
        hook.write_hook()
        self.assertEqual(self.settings_path().stat().st_mode & 0o777, 0o600)


class FakeOAuth(FakeRegistry):
    """Loopback OAuth server. Checks the PKCE verifier against the challenge."""

    def __init__(self):
        super().__init__()
        self.challenge = None
        fake = self

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                meta = {
                    "authorization_endpoint": fake.url + "/authorize",
                    "token_endpoint": fake.url + "/token",
                    "registration_endpoint": fake.url + "/register",
                }
                self._send(200, meta)

            def do_POST(self):
                form = urllib.parse.parse_qs(self.rfile.read(int(self.headers["Content-Length"])).decode())
                if self.path == "/register":
                    return self._send(201, {"client_id": "cid"})
                digest = hashlib.sha256(form["code_verifier"][0].encode()).digest()
                if base64.urlsafe_b64encode(digest).decode().rstrip("=") != fake.challenge:
                    return self._send(400, {"error": "invalid_grant"})
                self._send(200, {"access_token": "at", "refresh_token": "rt", "expires_in": 3600})

            def _send(self, status, body):
                raw = json.dumps(body).encode()
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)

            def log_message(self, *args):
                pass

        self.server.RequestHandlerClass = Handler


class LoginTests(HomeTestCase):
    def setUp(self):
        super().setUp()
        self.fake = FakeOAuth()
        self.addCleanup(self.fake.close)
        mcp = mock.patch.object(hook, "MCP_URL", self.fake.url)
        mcp.start()
        self.addCleanup(mcp.stop)

    def login_with(self, returned_state=None):
        """Simulate the browser: call back with the code and the state."""
        def browse(url):
            params = dict(urllib.parse.parse_qsl(urllib.parse.urlsplit(url).query))
            self.fake.challenge = params["code_challenge"]
            state = returned_state or params["state"]
            callback = f"{params['redirect_uri']}?code=abc&state={state}"
            threading.Thread(target=urllib.request.urlopen, args=(callback,)).start()
            return True

        with mock.patch.object(hook.webbrowser, "open", side_effect=browse):
            return hook.login()

    def test_login_stores_tokens_with_mode_0600(self):
        self.assertEqual(self.login_with(), 0)
        path = hook.state_dir() / "auth.json"
        self.assertEqual(json.loads(path.read_text())["access_token"], "at")
        self.assertEqual(path.stat().st_mode & 0o777, 0o600)

    def test_mismatched_state_is_refused(self):
        with self.assertRaises(hook.Unavailable):
            self.login_with(returned_state="forged")
        self.assertFalse((hook.state_dir() / "auth.json").exists())


class VerdictTests(HomeTestCase):
    def setUp(self):
        super().setUp()
        self.fake = FakeRegistry()
        self.addCleanup(self.fake.close)
        registry = mock.patch.object(hook, "REGISTRY_URL", self.fake.url)
        registry.start()
        self.addCleanup(registry.stop)
        resolver = mock.patch.object(
            hook, "resolve", return_value=("acme/api", "5", "abc123def456", 42)
        )
        self.resolve = resolver.start()
        self.addCleanup(resolver.stop)
        hook.save_json(
            hook.state_dir() / "auth.json",
            {
                "client_id": "c",
                "token_endpoint": self.fake.url + "/token",
                "access_token": "test-token",
                "refresh_token": "r",
                "expires_at": time.time() + 3600,
            },
        )

    def merge(self):
        return hook.evaluate(bash("gh pr merge 5 -R acme/api"))

    def track(self, repo="acme/api", rid=42):
        hook.save_json(hook.state_dir() / "tracked.json", {repo: rid}, 0o644)

    def test_no_systems_allows(self):
        self.assertEqual(self.merge()[0], 0)

    def test_approved_system_allows_and_tracks_repository(self):
        self.fake.systems = (200, {"systems": [{"system_id": "s1", "name": "Checkout"}]})
        self.fake.validations["s1"] = (200, {"status": "approved"})
        self.assertEqual(self.merge()[0], 0)
        self.assertEqual(hook.tracked_map(), {"acme/api": 42})

    def test_pending_validation_blocks(self):
        self.fake.systems = (200, {"systems": [{"system_id": "s1", "name": "Checkout"}]})
        self.fake.validations["s1"] = (200, {"status": "pending"})
        code, message = self.merge()
        self.assertEqual(code, 2)
        self.assertIn("pending", message)

    def test_missing_run_blocks(self):
        self.fake.systems = (200, {"systems": [{"system_id": "s1", "name": "Checkout"}]})
        code, message = self.merge()
        self.assertEqual(code, 2)
        self.assertIn("no_run", message)

    def test_one_unapproved_system_of_two_blocks(self):
        self.fake.systems = (
            200,
            {"systems": [{"system_id": "s1", "name": "A"}, {"system_id": "s2", "name": "B"}]},
        )
        self.fake.validations["s1"] = (200, {"status": "approved"})
        self.fake.validations["s2"] = (500, {})
        self.assertEqual(self.merge()[0], 2)

    def test_unreachable_tracked_repository_blocks(self):
        self.track()
        with mock.patch.object(hook, "REGISTRY_URL", "http://127.0.0.1:1"):
            self.assertEqual(self.merge()[0], 2)

    def test_unreachable_untracked_repository_allows_with_warning(self):
        with mock.patch.object(hook, "REGISTRY_URL", "http://127.0.0.1:1"):
            code, message = self.merge()
        self.assertEqual(code, 0)
        self.assertIn("Allowing it", message)

    def test_signed_out_tracked_repository_blocks(self):
        self.track()
        (hook.state_dir() / "auth.json").unlink()
        self.assertEqual(self.merge()[0], 2)

    def test_signed_out_untracked_repository_allows(self):
        (hook.state_dir() / "auth.json").unlink()
        self.assertEqual(self.merge()[0], 0)

    def test_unresolved_target_untracked_allows(self):
        self.resolve.side_effect = RuntimeError("no pull request found")
        self.assertEqual(self.merge()[0], 0)

    def test_unresolved_target_tracked_blocks(self):
        self.track()
        self.resolve.side_effect = RuntimeError("no pull request found")
        self.assertEqual(self.merge()[0], 2)

    def test_other_commands_make_no_network_call(self):
        self.assertEqual(hook.evaluate(bash("git status")), (0, ""))
        self.assertEqual(self.fake.hits, [])

    def test_expired_token_without_refresh_token_asks_for_login(self):
        hook.save_json(
            hook.state_dir() / "auth.json",
            {"access_token": "test-token", "refresh_token": "", "expires_at": time.time() - 10},
        )
        code, message = self.merge()
        self.assertEqual(code, 0)
        self.assertIn("merge-hook.py login", message)

    def test_registry_401_asks_for_login(self):
        self.fake.systems = (401, {"error": "unauthorized"})
        code, message = self.merge()
        self.assertEqual(code, 0)
        self.assertIn("merge-hook.py login", message)


class DirectoryTests(HomeTestCase):
    """The gh calls run in the directory of the merge command, never another one."""

    def setUp(self):
        super().setUp()
        self.fake = FakeRegistry()
        self.addCleanup(self.fake.close)
        registry = mock.patch.object(hook, "REGISTRY_URL", self.fake.url)
        registry.start()
        self.addCleanup(registry.stop)
        hook.save_json(
            hook.state_dir() / "auth.json",
            {"client_id": "c", "token_endpoint": self.fake.url + "/token",
             "access_token": "test-token", "refresh_token": "r",
             "expires_at": time.time() + 3600},
        )
        self.calls = []
        run = mock.patch.object(hook.subprocess, "run", side_effect=self.fake_gh)
        run.start()
        self.addCleanup(run.stop)

    def fake_gh(self, argv, **kwargs):
        self.calls.append((argv, kwargs.get("cwd")))
        if argv[1] == "pr":
            out = {"headRefOid": "abc123", "url": "https://github.com/acme/api/pull/5"}
        else:
            out = {"id": 42}
        return subprocess.CompletedProcess(argv, 0, stdout=json.dumps(out), stderr="")

    def view_calls(self):
        return [call for call in self.calls if call[0][1:3] == ["pr", "view"]]

    def merge(self, command, cwd="/work"):
        return hook.evaluate({"tool_name": "Bash", "cwd": cwd, "tool_input": {"command": command}})

    def test_merge_runs_gh_in_the_cd_directory(self):
        self.merge("cd repo && gh pr merge")
        self.assertEqual(self.view_calls()[0][1], os.path.join("/work", "repo"))

    def test_semicolon_cd_directory_is_used(self):
        self.merge("cd /srv/api; gh pr merge")
        self.assertEqual(self.view_calls()[0][1], "/srv/api")

    def test_merge_without_cd_runs_gh_in_the_event_cwd(self):
        self.merge("gh pr merge")
        self.assertEqual(self.view_calls()[0][1], "/work")

    def test_branch_argument_is_passed_to_pr_view(self):
        self.merge("gh pr merge feature-x")
        self.assertIn("feature-x", self.view_calls()[0][0])

    def test_unknown_directory_is_unverified_and_gh_is_not_run(self):
        code, message = self.merge("cd $HOME/api && gh pr merge 5")
        self.assertEqual(self.view_calls(), [])
        self.assertEqual(code, 0)
        self.assertIn("could not check", message)

    def test_chained_cd_is_unverified_and_gh_is_not_run(self):
        self.merge("cd a && cd b && gh pr merge 5")
        self.assertEqual(self.view_calls(), [])


class WarningTests(HomeTestCase):
    def run_hook_with(self, evaluated, event=None):
        event = event or bash("gh pr merge 5 -R acme/api")
        out, err = io.StringIO(), io.StringIO()
        with mock.patch.object(hook.sys, "stdin", io.StringIO(json.dumps(event))), \
                mock.patch.object(hook, "evaluate", return_value=evaluated), \
                contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = hook.run_hook()
        return code, out.getvalue(), err.getvalue()

    def test_allow_with_warning_prints_system_message_on_stdout(self):
        code, out, err = self.run_hook_with((0, "FidesLayer merge hook could not check this merge. Allowing it.\n"))
        self.assertEqual(code, 0)
        self.assertIn("could not check", json.loads(out)["systemMessage"])
        self.assertEqual(err, "")

    def test_block_message_goes_to_stderr_with_exit_2(self):
        code, out, err = self.run_hook_with((2, "FidesLayer merge hook blocked this merge.\n"))
        self.assertEqual(code, 2)
        self.assertIn("blocked", err)
        self.assertEqual(out, "")


if __name__ == "__main__":
    unittest.main()
