#!/usr/bin/env python3
"""Sintetiza o áudio embutido com o Piper (offline, código aberto) e grava Opus.

Uso: python3 scripts/synth_audio.py <jobs.json> <dir-de-saída> <dir-das-vozes>

Chamado por scripts/gen-audio.ts. Pula arquivos que já existem (cache do CI).
Vozes (CC0): de-kerstin-low (f) e de-thorsten-low (m), de
https://github.com/rhasspy/piper/releases/tag/v0.0.2
"""
import io
import json
import os
import subprocess
import sys
import wave
from multiprocessing import Pool

from piper import PiperVoice, SynthesisConfig

VOICE_CANDIDATES = {
    "f": ["de_DE-kerstin-medium", "de-kerstin-low"],
    "m": ["de_DE-thorsten-medium", "de-thorsten-low"],
}
# Corta o silêncio das pontas das palavras soltas (leitura palavra por palavra).
TRIM = "silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse"

_voices = {}
_out = ""


def _init(voices_dir, out_dir):
    global _out
    _out = out_dir
    for v, names in VOICE_CANDIDATES.items():
        path = None
        for name in names:
            cand = os.path.join(voices_dir, name, f"{name}.onnx")
            if os.path.exists(cand):
                path = cand
                break
        if not path:
            raise FileNotFoundError(f"Voz Piper não encontrada para {v!r} em {voices_dir} (esperado: {names[0]})")
        _voices[v] = PiperVoice.load(path)


def _synth(job):
    try:
        return _synth_one(job)
    except Exception as e:  # noqa: BLE001 - uma fala ruim não derruba o build
        print(f"  falhou: {job['text']!r}: {e}", flush=True)
        return -1


def _synth_one(job):
    path = os.path.join(_out, job["id"] + ".ogg")
    if os.path.exists(path):
        return 0
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        # Palavras soltas um pouco mais devagar: ficam mais claras para o aprendiz.
        cfg = SynthesisConfig(length_scale=1.1 if job["word"] else 1.0)
        _voices[job["voice"]].synthesize_wav(job["text"], w, syn_config=cfg)
    cmd = ["ffmpeg", "-v", "error", "-y", "-f", "wav", "-i", "pipe:0"]
    if job["word"]:
        cmd += ["-af", TRIM]
    cmd += ["-c:a", "libopus", "-b:a", "24k", "-ac", "1", "-application", "voip", "-f", "ogg", path + ".tmp"]
    subprocess.run(cmd, input=buf.getvalue(), check=True)
    os.replace(path + ".tmp", path)
    return 1


def main():
    jobs_file, out_dir, voices_dir = sys.argv[1:4]
    with open(jobs_file, encoding="utf-8") as f:
        jobs = json.load(f)
    os.makedirs(out_dir, exist_ok=True)
    todo = [j for j in jobs if not os.path.exists(os.path.join(out_dir, j["id"] + ".ogg"))]
    print(f"Piper: {len(jobs)} arquivos, {len(todo)} a gerar", flush=True)
    if not todo:
        return
    done = failed = 0
    with Pool(os.cpu_count() or 2, initializer=_init, initargs=(voices_dir, out_dir)) as pool:
        for n in pool.imap_unordered(_synth, todo, chunksize=16):
            if n < 0:
                failed += 1
                continue
            done += n
            if n and done % 500 == 0:
                print(f"  {done}/{len(todo)}", flush=True)
    # Falhas ficam fora do manifest (gen-audio.ts confere os arquivos): o app lê palavra por palavra.
    print(f"Piper: {done} gerados, {failed} falharam", flush=True)


if __name__ == "__main__":
    main()
