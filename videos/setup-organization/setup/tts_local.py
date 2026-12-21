# Synthesizes every narration line with local Qwen3-TTS (CustomVoice, speaker Aiden). No network, no API key.
# Run with the Python 3.12 venv that has qwen-tts installed:
#   $TTS_PYTHON setup/tts_local.py     (env TTS_MODEL = folder of Qwen3-TTS-12Hz-1.7B-CustomVoice)
# Writes voice/<id>.wav and voice/durations.json (seconds).
import json, os
from pathlib import Path
import numpy as np, soundfile as sf, torch
from qwen_tts import Qwen3TTSModel

ROOT = Path(__file__).resolve().parent.parent
VOICE = ROOT / "voice"
INSTRUCT = "Speak calmly and clearly, like a teacher walking a new user through a product."

def taper(wav, sr, ms=12):
    n = int(sr * ms / 1000)
    wav = wav.astype(np.float32).copy()
    ramp = np.linspace(0, 1, n, dtype=np.float32)
    wav[:n] *= ramp
    wav[-n:] *= ramp[::-1]
    return wav

def main():
    VOICE.mkdir(exist_ok=True)
    scenes = json.loads((ROOT / "narration.json").read_text())["scenes"]
    model = Qwen3TTSModel.from_pretrained(os.environ["TTS_MODEL"], device_map="mps" if torch.backends.mps.is_available() else "cuda" if torch.cuda.is_available() else "cpu",
                                          dtype=getattr(torch, os.environ.get("TTS_DTYPE", "float32")), attn_implementation="sdpa")
    durations = {}
    for s in scenes:
        wavs, sr = model.generate_custom_voice(text=s["text"], language="English", speaker="Aiden", instruct=INSTRUCT)
        sf.write(VOICE / f"{s['id']}.wav", taper(wavs[0], sr), sr)
        durations[s["id"]] = round(len(wavs[0]) / sr, 2)
        print(s["id"], durations[s["id"]], flush=True)
    (VOICE / "durations.json").write_text(json.dumps(durations, indent=1))

if __name__ == "__main__":
    main()
