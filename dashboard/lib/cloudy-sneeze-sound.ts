/**
 * "Ha… tschi!" built from filtered noise and a small voice, so no audio file is
 * loaded. Timing follows the sneeze animation: inhale to 50 %, burst at 54 %.
 */
export function scheduleSneeze(context: BaseAudioContext, seconds: number, start = context.currentTime): number {
  const burst = start + seconds * 0.54;
  const length = Math.ceil(context.sampleRate * 0.9);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) samples[i] = Math.random() * 2 - 1;
  const out = context.createGain();
  out.gain.value = 0.32;
  out.connect(context.destination);
  const breath = (at: number, duration: number, from: number, to: number, volume: number, attack: number) => {
    const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
    source.buffer = buffer;
    filter.type = "bandpass";
    filter.Q.value = 0.9;
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + duration);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    source.connect(filter).connect(gain).connect(out);
    source.start(at);
    source.stop(at + duration);
  };
  const voice = (at: number, duration: number, from: number, to: number, volume: number) => {
    const tone = context.createOscillator(), gain = context.createGain();
    tone.type = "triangle";
    tone.frequency.setValueAtTime(from, at);
    tone.frequency.exponentialRampToValueAtTime(to, at + duration);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + duration * 0.25);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    tone.connect(gain).connect(out);
    tone.start(at);
    tone.stop(at + duration);
  };
  // Two short gasps, then the sneeze itself.
  breath(start + seconds * 0.08, seconds * 0.13, 700, 1500, 0.22, 0.12);
  breath(start + seconds * 0.27, seconds * 0.22, 800, 2100, 0.34, 0.26);
  voice(start + seconds * 0.27, seconds * 0.2, 430, 640, 0.12);
  breath(burst, 0.09, 5200, 3600, 1, 0.006);
  breath(burst + 0.05, 0.34, 3200, 900, 0.8, 0.02);
  voice(burst + 0.02, 0.26, 980, 420, 0.4);
  return burst + 0.4;
}

let audio: AudioContext | null = null;
/** Call from a click or tap only; browsers keep sound off otherwise. */
export function playSneeze(durationMs: number): void {
  if (typeof AudioContext === "undefined" || document.hidden) return;
  try {
    audio ||= new AudioContext();
    if (audio.state === "suspended") void audio.resume().catch(() => {});
    scheduleSneeze(audio, durationMs / 1000);
  } catch {
    /* The trick works without sound, too. */
  }
}
