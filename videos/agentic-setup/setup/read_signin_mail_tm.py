#!/usr/bin/env python3
"""Prints JSON {link, code} from the newest FidesLayer sign-in mail in a mail.tm test inbox.
Output holds a live secret. Pipe it straight into the recorder. Never log it.
Usage: read_signin_mail_tm.py <inbox.json>   (inbox.json holds {address, password, token})"""
import html, json, re, sys, urllib.request
inbox = json.load(open(sys.argv[1]))
def get(path):
    r = urllib.request.Request("https://api.mail.tm" + path, headers={"authorization": "Bearer " + inbox["token"]})
    return json.load(urllib.request.urlopen(r, timeout=30))
msgs = get("/messages")["hydra:member"]
if not msgs:
    sys.exit(3)
m = get("/messages/" + msgs[0]["id"])
body = html.unescape((m.get("text") or "") + " " + " ".join(m.get("html") or []))
links = re.findall(r"https://[^\s\"'<>)\]]+", body)
link = next((l for l in links if re.search(r"fideslayer\.com|auth0", l) and "unsubscribe" not in l), None)
code = re.search(r"(?<![\d#])(\d{6})(?!\d)", re.sub(r"https?://\S+", "", body))
print(json.dumps({"link": link, "code": code.group(1) if code else None, "id": msgs[0]["id"]}))
