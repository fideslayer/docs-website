#!/usr/bin/env python3
"""Prints JSON {link, code, id} from the newest FidesLayer sign-in mail newer than <min_id>.
Output holds a live secret. Pipe it straight into the recorder. Never log it.
Usage: read_signin_mail.py <himalaya-account> <min_envelope_id>"""
import html, json, re, subprocess, sys
acct, min_id = sys.argv[1], int(sys.argv[2])
table = subprocess.run(["himalaya", "--account", acct, "envelope", "list", "--page-size", "10"],
                       capture_output=True, text=True).stdout
ids = [int(m.group(1)) for m in re.finditer(r"│\s*(\d+)\s*┆[^┆]*┆\s*[^┆]*(?:sign-in|verify)[^┆]*┆", table, re.I)]
ids = [i for i in ids if i > min_id]
if not ids:
    sys.exit(3)
raw = subprocess.run(["himalaya", "--account", acct, "message", "read", str(max(ids))],
                     capture_output=True, text=True).stdout
body = html.unescape(raw)
links = re.findall(r"https://[^\s\"'<>)\]]+", body)
link = next((l for l in links if re.search(r"fideslayer\.com|auth0", l) and "unsubscribe" not in l), None)
code = re.search(r"(?<![\d#])(\d{6})(?!\d)", re.sub(r"https?://\S+", "", body))
print(json.dumps({"link": link, "code": code.group(1) if code else None, "id": max(ids)}))
