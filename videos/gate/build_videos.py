#!/usr/bin/env python3
"""Assembles the two FidesLayer product videos and their WebVTT captions.

Run from the videos folder, inside nix-shell so ffmpeg and ffprobe are on PATH:
  nix-shell -p ffmpeg --run "python3 setup/build_videos.py"
Inputs (made by the other setup files): raw/page@*.webm, raw/terminal-*.mp4.
Outputs: out/gate-setup-humans.{mp4,vtt}, out/gate-agent-loop.{mp4,vtt}.
Every product frame is a real recording. Only title cards, lower thirds and the
blur over one private label are added here.
"""
import glob
import os
import subprocess
import sys

VIDEOS = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
RAW, OUT, RUN = (os.path.join(VIDEOS, d) for d in ("raw", "out", ".run"))
CAP = os.path.join(RUN, "cap")
NORM = os.path.join(RUN, "norm")
TITLE_SECONDS = 3.0
W, H = 1280, 720
# Browser blur: covers the developer (organization) label on the App page. Pixel box from the 1280x720 page.
BLUR_BOX = (814, 272, 92, 24)


def font_file():
    env = os.environ.get("FONT_FILE")
    if env:
        return env
    found = sorted(glob.glob("/nix/store/*dejavu-fonts-*/share/fonts/truetype/DejaVuSans.ttf"))
    if not found:
        sys.exit("No DejaVuSans.ttf found. Set FONT_FILE.")
    return found[0]


def run(args):
    subprocess.run(args, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def duration(path):
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
        check=True, capture_output=True, text=True).stdout
    return float(out.strip())


def write_text(name, text):
    os.makedirs(CAP, exist_ok=True)
    path = os.path.join(CAP, name)
    with open(path, "w", encoding="utf-8") as handle:
        handle.write(text)
    return path


def drawtext(text_path, y, enable=None, size=30):
    parts = [
        f"fontfile={FONT}", f"textfile={text_path}", f"fontsize={size}", "fontcolor=white",
        "box=1", "boxcolor=black@0.7", "boxborderw=14", "x=(w-text_w)/2", f"y={y}",
    ]
    if enable:
        parts.append(f"enable='between(t,{enable[0]:.2f},{enable[1]:.2f})'")
    return "drawtext=" + ":".join(parts)


def title_card(name, line1, line2):
    l1 = write_text(f"{name}-title1.txt", line1)
    l2 = write_text(f"{name}-title2.txt", line2)
    out = os.path.join(NORM, f"{name}-title.mp4")
    vf = ",".join([
        drawtext(l1, "(h/2)-60", size=52),
        drawtext(l2, "(h/2)+10", size=34),
    ])
    run(["ffmpeg", "-y", "-f", "lavfi", "-i", f"color=c=0x14181f:s={W}x{H}:d={TITLE_SECONDS}:r=30",
         "-vf", vf, "-c:v", "libx264", "-crf", "20", "-pix_fmt", "yuv420p", "-an", out])
    return out


def normalize(src, dst, blur=False, trim=0.0):
    base = f"scale={W}:{H}:force_original_aspect_ratio=decrease,pad={W}:{H}:(ow-iw)/2:(oh-ih)/2,fps=30,format=yuv420p"
    if blur:
        x, y, w, h = BLUR_BOX
        graph = (f"[0:v]{base}[base];[base]crop={w}:{h}:{x}:{y},boxblur=luma_radius=6:luma_power=4[bl];"
                 f"[base][bl]overlay={x}:{y}[v]")
        args = ["-filter_complex", graph, "-map", "[v]"]
    else:
        args = ["-vf", base]
    trim_args = ["-ss", f"{trim:.2f}"] if trim else []
    run(["ffmpeg", "-y", *trim_args, "-i", src, *args, "-an", "-c:v", "libx264", "-crf", "20", "-preset", "medium", dst])
    return dst


def build(name, segments, cues):
    """segments: list of (path, is_blurred, trim_seconds). cues: list of (segment_index, start, end, text).
    Cue times are offsets inside a segment, in seconds. Segment 0 is the title card."""
    os.makedirs(NORM, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    parts, starts, t = [], [], 0.0
    for index, (path, blur, trim) in enumerate(segments):
        starts.append(t)
        if path.endswith("-title.mp4"):
            parts.append(path)
            t += TITLE_SECONDS
            continue
        dst = os.path.join(NORM, f"{name}-seg{index}.mp4")
        normalize(path, dst, blur=blur, trim=trim)
        parts.append(dst)
        t += duration(dst)
    total = t
    concat_list = os.path.join(RUN, f"{name}-concat.txt")
    with open(concat_list, "w", encoding="utf-8") as handle:
        for part in parts:
            handle.write(f"file '{part}'\n")
    joined = os.path.join(NORM, f"{name}-joined.mp4")
    run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", concat_list, "-c", "copy", joined])

    filters, vtt = [], ["WEBVTT", ""]
    for number, (seg_index, start, end, text) in enumerate(cues, 1):
        abs_start = starts[seg_index] + start
        seg_len = duration(parts[seg_index]) if not parts[seg_index].endswith("-title.mp4") else TITLE_SECONDS
        abs_end = starts[seg_index] + (seg_len - 0.5 if end == "end" else end)
        text_file = write_text(f"{name}-cue{number:02d}.txt", text)
        filters.append(drawtext(text_file, "h-95", enable=(abs_start, abs_end)))
        vtt += [str(number), f"{fmt(abs_start)} --> {fmt(abs_end)}", text, ""]
    mp4 = os.path.join(OUT, f"{name}.mp4")
    run(["ffmpeg", "-y", "-i", joined, "-vf", ",".join(filters) if filters else "null",
         "-c:v", "libx264", "-preset", "slow", "-crf", "27", "-pix_fmt", "yuv420p",
         "-movflags", "+faststart", "-an", mp4])
    with open(os.path.join(OUT, f"{name}.vtt"), "w", encoding="utf-8") as handle:
        handle.write("\n".join(vtt))
    print(f"{name}.mp4 {total:.1f}s {os.path.getsize(mp4)/1e6:.2f} MB")


def fmt(seconds):
    h, rest = divmod(seconds, 3600)
    m, s = divmod(rest, 60)
    return f"{int(h):02d}:{int(m):02d}:{s:06.3f}"


def main():
    global FONT
    FONT = font_file()
    os.makedirs(NORM, exist_ok=True)
    browser = glob.glob(os.path.join(RAW, "page@*.webm"))[0]
    api = os.path.join(RAW, "terminal-local-api.mp4")
    check = os.path.join(RAW, "terminal-check-run.mp4")
    agent = os.path.join(RAW, "terminal-agent-loop.mp4")

    # Video 1: setup for humans.
    build(
        "gate-setup-humans",
        segments=[
            (title_card("gate-setup-humans", "Set up the FidesLayer App gate",
                        "One repository. One System. One check."), False, 0.0),
            (browser, True, 0.0),
            (api, False, 0.0),
            (check, False, 0.0),
        ],
        cues=[
            (1, 0.5, 8.0, "Open the public FidesLayer App page on GitHub."),
            (1, 8.5, 16.0, "The App posts a check named validation on each commit."),
            (1, 16.5, "end", "Install it on one repository. Choose Only select repositories."),
            (2, 0.5, 9.0, "Get the numeric id of the repository. Then create a System."),
            (2, 10.0, 18.5, "Create a System for the repository."),
            (2, 19.0, 27.5, "A System links to exactly one GitHub repository."),
            (2, 28.0, "end", "Read the link back to confirm it is saved."),
            (3, 0.5, 6.5, "Read the App check on a real pull request."),
            (3, 7.0, "end", "The check is named validation, and it passed."),
        ],
    )

    # Video 2: the agent loop. The first 7.8 s of the raw take show the setup lines, so they are cut.
    # Cue offsets are measured from the start of the trimmed clip (output second 3.0).
    build(
        "gate-agent-loop",
        segments=[
            (title_card("gate-agent-loop", "The agent loop for each pull request",
                        "Local demo. Product API. Auth is stubbed for this recording."), False, 0.0),
            (agent, False, 7.8),
        ],
        cues=[
            (1, 0.0, 12.5, "The agent lists the Flows of the System."),
            (1, 13.0, 27.0, "It creates a run for the pull request head commit."),
            (1, 27.5, 34.0, "FidesLayer does not run the local agent. The agent does."),
            (1, 35.0, 51.0, "The agent runs its own tests, then submits the result."),
            (1, 52.0, 64.0, "The agent records its verdict as pass."),
            (1, 65.0, "end", "The gate reads the verdict for the head commit. It is approved."),
        ],
    )


if __name__ == "__main__":
    main()
