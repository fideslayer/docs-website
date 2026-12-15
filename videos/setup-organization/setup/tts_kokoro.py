# Synthesizes every narration line with local Kokoro-82M (voice af_heart). No network after the first weights download, no API key.
# It is a lighter fallback for setup/tts_local.py when the Qwen3-TTS model is too slow on the machine.
#   python setup/tts_kokoro.py
# Writes voice/<id>.wav and voice/durations.json (seconds).
import json
from pathlib import Path
import numpy as np, soundfile as sf
from kokoro import KPipeline

ROOT = Path(__file__).resolve().parent.parent
VOICE = ROOT / "voice"
SR = 24000


def taper(wav, ms=12):
    n = int(SR * ms / 1000)
    wav = wav.astype(np.float32).copy()
    ramp = np.linspace(0, 1, n, dtype=np.float32)
    wav[:n] *= ramp
    wav[-n:] *= ramp[::-1]
    return wav


def main():
    VOICE.mkdir(exist_ok=True)
    scenes = json.loads((ROOT / "narration.json").read_text())["scenes"]
    pipe = KPipeline(lang_code="a")
    durations = {}
    for s in scenes:
        parts = [np.asarray(audio) for _, _, audio in pipe(s["text"], voice="af_heart", speed=0.95, split_pattern=r"\n+")]
        wav = taper(np.concatenate(parts))
        sf.write(VOICE / f"{s['id']}.wav", wav, SR)
        durations[s["id"]] = round(len(wav) / SR, 2)
        print(s["id"], durations[s["id"]], flush=True)
    (VOICE / "durations.json").write_text(json.dumps(durations, indent=1))


if __name__ == "__main__":
    main()
