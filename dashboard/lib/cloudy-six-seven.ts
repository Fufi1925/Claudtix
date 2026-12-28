/** Easter egg: 6, then 7, and Cloudy does the 6-7 gesture. */
export const SIX_SEVEN_WINDOW = 5000;
/** Pressing both keys at once may report them in either order. */
const CHORD_WINDOW = 200;
/** Eight beats at 140 BPM; the hands swap on every beat of the sound. */
export const SIX_SEVEN_DURATION = 3429;

/** Feed every plain key press; true once the pair is complete. */
export function createSixSevenDetector() {
  let six = -Infinity;
  let seven = -Infinity;
  return (key: string, now: number): boolean => {
    const hit =
      (key === "7" && now - six <= SIX_SEVEN_WINDOW) ||
      (key === "6" && now - seven <= CHORD_WINDOW);
    six = !hit && key === "6" ? now : -Infinity;
    seven = !hit && key === "7" ? now : -Infinity;
    return hit;
  };
}

let context: AudioContext | null = null;
let clip: Promise<ArrayBuffer | null> | null = null;
/** Called on the 6, so the sound is there when the 7 follows. */
export function loadSixSevenSound(): void {
  clip ||= fetch("/cloudy-67.mp3")
    .then((response) => (response.ok ? response.arrayBuffer() : null))
    .catch(() => null)
    .then((data) => {
      if (!data) clip = null;
      return data;
    });
}
/** The key press allows the sound. A late file joins in at the current beat. */
export async function playSixSeven(): Promise<void> {
  if (typeof AudioContext === "undefined" || document.hidden) return;
  try {
    const begun = performance.now();
    loadSixSevenSound();
    const audio = (context ||= new AudioContext());
    if (audio.state === "suspended") await audio.resume();
    const data = await clip;
    if (!data) return;
    // Decoding detaches the buffer, so keep the original for the next round.
    const buffer = await audio.decodeAudioData(data.slice(0));
    const late = (performance.now() - begun) / 1000;
    if (late >= buffer.duration || document.hidden) return;
    const source = audio.createBufferSource();
    const gain = audio.createGain();
    gain.gain.value = 0.5;
    source.buffer = buffer;
    source.connect(gain).connect(audio.destination);
    source.start(0, late);
  } catch {
    /* The gesture works without sound, too. */
  }
}
