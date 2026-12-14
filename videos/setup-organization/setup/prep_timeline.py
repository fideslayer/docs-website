#!/usr/bin/env python3
"""Builds the Remotion timeline (remotion/src/data.json), converts the raw footage, and writes the WebVTT file.

Usage: python3 setup/prep_timeline.py <web-rec-dir> <terminal.mp4>
Inputs: narration.json, voice/*.wav + voice/durations.json, <web-rec-dir>/web.webm + marks.json.
Outputs: remotion/public/{web.mp4,terminal.mp4,voice/*.wav}, remotion/src/data.json, out/setup-organization.vtt.
Every product frame is recorded footage. Only title cards, step counters, highlights, zoom and captions are added.
"""
import json, math, os, re, shutil, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FPS = 30
CARD_SECONDS = 2.5
LEAD = 0.4   # seconds before narration starts inside a scene
TAIL = 1.2   # seconds after narration ends
LEADIN = 1.0  # seconds of earlier footage before a scene whose first click comes at once, so the zoom does not start cut
WEB_STEPS = ["sign-in", "workspace", "system", "environment", "flow", "run", "github", "token"]
STEP_ORDER = ["sign-in", "workspace", "system", "environment", "flow", "run", "github", "token", "agent"]
INTRO_POINTS = ["A workspace for your organization", "A System, an Environment and a Flow", "A first Run", "GitHub and your agent connected"]
RECAP_POINTS = ["Workspace, System, Environment, Flow, first Run", "Next: link your repository, require the validation check"]


def ffmpeg(*args):
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", *args], check=True)


def display(text):
    text = re.sub(r"^Step \d+\. ", "", text)
    return text.replace("M C P", "MCP")


def cues(text, start_f, audio_s):
    sents = re.findall(r"[^.]+\.", display(text))
    sents = [s.strip() for s in sents if s.strip()]
    total = sum(len(s) for s in sents)
    out, t = [], start_f
    for s in sents:
        d = round(audio_s * FPS * len(s) / total)
        out.append({"from": t, "to": t + d, "text": s})
        t += d
    return out


def vtt_time(frames):
    sec = frames / FPS
    return f"{int(sec // 3600):02d}:{int(sec % 3600 // 60):02d}:{sec % 60:06.3f}"


def main():
    rec = Path(sys.argv[1])
    term = Path(sys.argv[2])
    narr = {s["id"]: s for s in json.loads((ROOT / "narration.json").read_text())["scenes"]}
    dur = json.loads(Path(os.environ.get("DUR_FILE", ROOT / "voice" / "durations.json")).read_text())
    marks = json.loads((rec / "marks.json").read_text())
    pub = ROOT / "remotion" / "public"
    (pub / "voice").mkdir(parents=True, exist_ok=True)
    for f in (ROOT / "voice").glob("*.wav"):
        ffmpeg("-i", str(f), "-af", "loudnorm=I=-19:TP=-2", "-ar", "24000", str(pub / "voice" / f.name))
    if not os.environ.get("SKIP_MEDIA"):  # SKIP_MEDIA=1 rebuilds only the timeline from the converted files
        ffmpeg("-i", str(rec / "web.webm"), "-r", str(FPS), "-c:v", "libx264", "-crf", "17", "-pix_fmt", "yuv420p", "-an", str(pub / "web.mp4"))
        ffmpeg("-i", str(term), "-r", str(FPS), "-c:v", "libx264", "-crf", "17", "-pix_fmt", "yuv420p", "-an", str(pub / "terminal.mp4"))
    term_len = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(pub / "terminal.mp4")], capture_output=True, text=True, check=True).stdout)

    scenes, t = [], 0

    def add(scene):
        nonlocal t
        scene["start"] = t
        t += scene["frames"]
        scenes.append(scene)

    def narrated(sid, kind, **extra):
        a = dur[sid]
        return {"id": sid, "kind": kind, "audio": f"voice/{sid}.wav", "audioDelay": round(LEAD * FPS), "audioSeconds": a,
                "cues": cues(narr[sid]["text"], round(LEAD * FPS), a), "clicks": [], **extra}

    s = narrated("intro", "card", title=narr["intro"]["title"], subtitle=narr["intro"]["subtitle"], points=INTRO_POINTS)
    s["frames"] = math.ceil((LEAD + dur["intro"] + 2.0) * FPS)
    add(s)
    for i, sid in enumerate(STEP_ORDER, 1):
        n = narr[sid]
        add({"id": f"{sid}-card", "kind": "card", "step": i, "title": n["title"], "audio": "", "audioDelay": 0, "cues": [], "clicks": [], "frames": round(CARD_SECONDS * FPS)})
        if sid in WEB_STEPS:
            m = marks["steps"][sid]
            foot = m["end"] - m["start"]
            clicks = [{"t": round(c["t"] - m["start"], 2), "label": c["label"], "rect": c["rect"]} for c in marks["clicks"] if c["step"] == sid]
            lead = round(LEADIN * FPS) if clicks and clicks[0]["t"] < LEADIN and m["start"] >= LEADIN else 0
            clicks = [{**c, "t": round(c["t"] + lead / FPS, 2)} for c in clicks]
            s = narrated(sid, "web", step=i, title=n["title"], footage="web.mp4", footFrom=round(m["start"] * FPS) - lead, clicks=clicks)
            s["audioDelay"] += lead
            s["cues"] = [{**c, "from": c["from"] + lead, "to": c["to"] + lead} for c in s["cues"]]
            s["frames"] = math.ceil(max(foot, LEAD + dur[sid] + TAIL) * FPS) + lead
        else:
            s = narrated(sid, "term", step=i, title=n["title"], footage="terminal.mp4", footFrom=0)
            s["frames"] = math.ceil(max(min(term_len, 60), LEAD + dur[sid] + TAIL) * FPS)
        add(s)
    s = narrated("recap", "card", title=narr["recap"]["title"], subtitle="", points=RECAP_POINTS)
    s["frames"] = math.ceil((LEAD + dur["recap"] + 2.0) * FPS)
    add(s)

    data = {"fps": FPS, "totalFrames": t, "stepCount": len(STEP_ORDER), "scenes": scenes}
    (ROOT / "remotion" / "src" / "data.json").write_text(json.dumps(data, indent=1))
    vtt, n = ["WEBVTT", ""], 0
    for sc in scenes:
        for c in sc["cues"]:
            n += 1
            vtt += [str(n), f"{vtt_time(sc['start'] + c['from'])} --> {vtt_time(sc['start'] + c['to'])}", c["text"], ""]
    (ROOT / "out").mkdir(exist_ok=True)
    (ROOT / "out" / "setup-organization.vtt").write_text("\n".join(vtt))
    print(f"total {t / FPS:.1f}s, {len(scenes)} scenes")


if __name__ == "__main__":
    main()
