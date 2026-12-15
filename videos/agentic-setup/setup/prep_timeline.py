#!/usr/bin/env python3
"""Builds the Remotion timeline (remotion/src/data.json), cuts the raw footage to the narration, and writes the WebVTT file.

Usage: python3 setup/prep_timeline.py <terminal.webm> <web.webm>
Inputs: narration.json, voice/*.wav + voice/durations.json, edits.json (which part of the raw footage each scene shows).
Outputs: remotion/public/{foot/*.mp4,voice/*.wav}, remotion/src/data.json, out/setup-agentic.vtt, out/transcript.txt.
Every product frame is recorded footage. A scene speeds up the wait for the model and holds the last frame; nothing is invented.
"""
import json, re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FPS = 30
CARD_LEAD, LEAD, TAIL = 0.6, 0.5, 1.3
MAX_SPEED = 12.0


def ffmpeg(*args):
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", *args], check=True)


def display(text):
    text = re.sub(r"^Step \d+\. ", "", text)
    return text.replace("M C P", "MCP")


def sentences(text):
    return [s.strip() for s in re.findall(r"[^.]+\.", display(text)) if s.strip()]


def cues(text, start_f, audio_s):
    sents = sentences(text)
    total = sum(len(s) for s in sents)
    out, t = [], start_f
    for s in sents:
        d = round(audio_s * FPS * len(s) / total)
        out.append({"from": t, "to": t + d, "text": s})
        t += d
    return out


def stamp(frames):
    sec = frames / FPS
    return f"{int(sec // 3600):02d}:{int(sec % 3600 // 60):02d}:{sec % 60:06.3f}"


def cut(src, a, b, seconds, dest):
    """Footage a..b of src, sped up to fit `seconds` (never slower than real time), then the last frame held."""
    speed = min(MAX_SPEED, max(1.0, (b - a) / seconds))
    vf = f"trim=start={a}:end={b},setpts=(PTS-STARTPTS)/{speed},fps={FPS},scale=1920:1080,tpad=stop_mode=clone:stop_duration={seconds}"
    ffmpeg("-i", str(src), "-vf", vf, "-t", f"{seconds:.3f}", "-an", "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p", str(dest))
    return speed


def main():
    term, web = Path(sys.argv[1]), Path(sys.argv[2])
    narr = json.loads((ROOT / "narration.json").read_text())["scenes"]
    dur = json.loads((ROOT / "voice" / "durations.json").read_text())
    edits = json.loads((ROOT / "edits.json").read_text())
    pub = ROOT / "remotion" / "public"
    (pub / "voice").mkdir(parents=True, exist_ok=True)
    (pub / "foot").mkdir(parents=True, exist_ok=True)
    (ROOT / "out").mkdir(exist_ok=True)
    steps = [s for s in narr if s.get("step")]
    scenes, t, vtt, transcript = [], 0, ["WEBVTT", ""], []
    for s in narr:
        ffmpeg("-i", str(ROOT / "voice" / f"{s['id']}.wav"), "-af", "loudnorm=I=-19:TP=-2", "-ar", "24000", str(pub / "voice" / f"{s['id']}.wav"))
        audio = dur[s["id"]]
        e = edits.get(s["id"])
        lead = LEAD if e else CARD_LEAD
        seconds = round(lead + audio + TAIL, 2)
        frames = round(seconds * FPS)
        scene = {"id": s["id"], "kind": "foot" if e else "card", "title": s["title"], "start": t, "frames": frames,
                 "audio": f"voice/{s['id']}.wav", "audioDelay": round(lead * FPS), "audioSeconds": audio,
                 "cues": cues(s["text"], round(lead * FPS), audio)}
        if s.get("subtitle"): scene["subtitle"] = s["subtitle"]
        if s.get("step"): scene["step"] = s["step"]
        if e:
            speed = cut(term if e["src"] == "terminal" else web, e["a"], e["b"], frames / FPS, pub / "foot" / f"{s['id']}.mp4")
            scene["footage"] = f"foot/{s['id']}.mp4"
            scene["speed"] = round(speed, 2)
        if s["id"] == "intro": scene["points"] = ["Your agent reads the public onboarding skill", "You review and approve its proposal", "The agent creates the System and Flows through the MCP"]
        if s["id"] == "recap": scene["points"] = ["One System and three Flows, created by your agent", "Next: add an Environment, then start a Run"]
        for c in scene["cues"]:
            vtt += [f"{stamp(t + c['from'])} --> {stamp(t + c['to'])}", c["text"], ""]
        transcript.append((f"Step {s['step']}: " if s.get("step") else "") + s["title"] + "\n" + " ".join(sentences(s["text"])))
        scenes.append(scene)
        t += frames
    (ROOT / "remotion" / "src" / "data.json").write_text(json.dumps({"fps": FPS, "totalFrames": t, "stepCount": len(steps), "scenes": scenes}, indent=1))
    (ROOT / "out" / "setup-agentic.vtt").write_text("\n".join(vtt))
    (ROOT / "out" / "transcript.txt").write_text("\n\n".join(transcript) + "\n")
    print("total seconds", round(t / FPS, 1), [(s["id"], s.get("speed")) for s in scenes])


if __name__ == "__main__":
    main()
