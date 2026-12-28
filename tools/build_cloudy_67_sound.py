#!/usr/bin/env python3
"""
Cloudys 6-7-Ruf erzeugen: ``dashboard/public/cloudy-67.mp3``.

Eigene Aufnahme im Stil des Memes, kein Ausschnitt aus einem Song: eine
hochgestimmte Computerstimme ruft "Six ... seveeen!", darunter liegt ein
selbst berechneter Beat mit 140 BPM. Acht Schläge, passend zur Animation.

Braucht ``pico2wave`` (libttspico-utils), ``ffmpeg`` mit rubberband und numpy.

    python tools/build_cloudy_67_sound.py
"""

from __future__ import annotations

import os
import subprocess
import tempfile

import numpy as np

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(REPO, "dashboard", "public", "cloudy-67.mp3")
RATE = 44100
BEAT = 60 / 140
LENGTH = 8 * BEAT


def voice(folder: str, word: str, pitch: float, seconds: float) -> np.ndarray:
    """Ein Wort sprechen, höher stimmen und auf die gewünschte Länge ziehen."""
    raw = os.path.join(folder, "raw.wav")
    subprocess.run(["pico2wave", "-l", "en-US", "-w", raw, word], check=True)
    trim = "silenceremove=start_periods=1:start_threshold=-54dB"
    trimmed = f"aresample={RATE},{trim},areverse,{trim},areverse"

    def render(filters: str) -> np.ndarray:
        data = subprocess.run(
            ["ffmpeg", "-v", "error", "-i", raw, "-af", filters, "-ac", "1", "-f", "f32le", "-"],
            check=True, capture_output=True,
        ).stdout
        return np.frombuffer(data, np.float32).copy()

    tempo = len(render(trimmed)) / RATE / seconds
    sound = render(f"{trimmed},rubberband=pitch={pitch}:tempo={tempo:.4f}:formant=preserved,"
                   "highpass=f=160,treble=g=9:f=3500,acompressor=threshold=-24dB:ratio=4:attack=3:release=60:makeup=2")
    return sound / np.abs(sound).max()


def main() -> None:
    mix = np.zeros(int(LENGTH * RATE))
    noise = np.random.default_rng(67)

    def add(sound: np.ndarray, beat: float, volume: float) -> None:
        start = int(beat * BEAT * RATE)
        part = sound[: len(mix) - start]
        mix[start : start + len(part)] += part * volume

    def clock(seconds: float) -> np.ndarray:
        return np.arange(int(seconds * RATE)) / RATE

    def bass(start: float, end: float, seconds: float) -> np.ndarray:
        """Gleitender 808-Bass; die Sättigung macht ihn auf Laptops hörbar."""
        t = clock(seconds)
        pitch = end + (start - end) * np.exp(-t * 9)
        wave = np.tanh(2.6 * np.sin(2 * np.pi * np.cumsum(pitch) / RATE))
        return wave * np.exp(-t * 3.2) * np.minimum(1, t / 0.004) * np.minimum(1, (seconds - t) / 0.03)

    def doot(pitch: float) -> np.ndarray:
        t = clock(0.17)
        bend = pitch * (1 - 0.12 * np.exp(-t * 60))
        phase = 2 * np.pi * np.cumsum(bend) / RATE
        wave = np.sin(phase) + 0.45 * np.sin(2 * phase) + 0.3 * np.sin(3 * phase)
        return wave / 1.6 * np.minimum(1, t / 0.008) * np.minimum(1, (0.17 - t) / 0.05)

    def hat() -> np.ndarray:
        t = clock(0.05)
        return np.diff(noise.uniform(-1, 1, len(t) + 1)) * 0.5 * np.exp(-t * 90)

    def clap() -> np.ndarray:
        t = clock(0.16)
        body = np.diff(noise.uniform(-1, 1, len(t) + 3), n=1)[: len(t)]
        body = np.convolve(body, np.ones(4) / 4, "same")
        return body * np.exp(-t * 26)

    with tempfile.TemporaryDirectory() as folder:
        six = voice(folder, "Six!", 1.35, 0.4)
        seven = voice(folder, "Seven!", 1.4, 0.6)
        long_seven = voice(folder, "Seven!", 1.4, 0.75)

    # Eine Hand je Schlag: 6, 7, doot, doot -- und noch einmal, länger gezogen.
    for bar, last in ((0, seven), (4, long_seven)):
        add(six, bar, 0.8)
        add(last, bar + 1, 0.8)
        add(bass(150, 55, 0.62), bar, 0.17)
        add(bass(170, 65, 0.8), bar + 1, 0.17)
        add(clap(), bar + 2, 0.26)
    for beat, pitch in ((2.5, 523.25), (3, 523.25), (6.75, 523.25), (7.25, 622.25)):
        add(doot(pitch), beat, 0.24)
    for step in range(16):
        add(hat(), step / 2, 0.05 if step % 2 else 0.08)

    fade = int(0.06 * RATE)
    mix[-fade:] *= np.linspace(1, 0, fade)
    mix = np.tanh(mix * 1.15)
    mix *= 0.8 / np.abs(mix).max()
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-",
         "-b:a", "96k", "-map_metadata", "-1", OUT],
        input=mix.astype(np.float32).tobytes(), check=True,
    )
    print(f"{OUT}: {os.path.getsize(OUT)} Bytes, {LENGTH:.2f} s")


if __name__ == "__main__":
    main()
