"""Local stand-in for the private Auth Service, for the local demo stack only.

It answers the few routes Registry calls. It accepts any token and allows every
action. Never use it outside a local demo. Listens on 127.0.0.1:8788.
"""
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

LOCAL_USER = {
    "user_id": "local-demo-user",
    "auth0_sub": "auth0|local-demo",
    "email": None,
    "email_verified": True,
    "workspace_ids": ["workspace-local-demo"],
}
# Example repository. Its numeric id (1296269) comes from: gh api repos/octocat/Hello-World --jq .id.
DEMO_REPOSITORY = {"repository": "octocat/Hello-World", "repository_id": "1296269"}


class Handler(BaseHTTPRequestHandler):
    def _send(self, status, body):
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _body(self):
        length = int(self.headers.get("Content-Length") or 0)
        if length:
            self.rfile.read(length)

    def do_GET(self):
        if self.path.startswith("/v1/workspaces/"):
            workspace_id = self.path.rsplit("/", 1)[-1]
            return self._send(200, {"id": workspace_id, "name": "Local demo", "active": True})
        if self.path == "/v1/workspaces":
            return self._send(200, [{"id": "workspace-local-demo", "name": "Local demo"}])
        self._send(404, {"error": "not_found"})

    def do_POST(self):
        self._body()
        if self.path == "/v1/verify":
            return self._send(200, LOCAL_USER)
        if self.path == "/v1/authorize" or self.path == "/v1/service/workspace-actions/check":
            return self._send(200, {"allow": True})
        if self.path == "/v1/github-actions/verify":
            return self._send(200, DEMO_REPOSITORY)
        self._send(404, {"error": "not_found"})

    def log_message(self, fmt, *args):
        pass


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", 8788), Handler).serve_forever()
