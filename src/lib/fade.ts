// A new transport command supersedes an unfinished ramp on the same element.
const ramps = new WeakMap<HTMLAudioElement, number>();
export function cancelRamp(audio: HTMLAudioElement) {
  window.clearInterval(ramps.get(audio));
  ramps.delete(audio);
}
export function ramp(audio: HTMLAudioElement, target: number, done?: () => void) {
  cancelRamp(audio);
  const start = performance.now(),
    from = audio.volume;
  if (!audio.readyState || audio.paused || audio.ended || target === from) {
    audio.volume = target;
    done?.();
    return;
  }
  ramps.set(
    audio,
    window.setInterval(() => {
      const fraction = Math.min(1, (performance.now() - start) / 220);
      audio.volume = Math.max(0, Math.min(1, from + (target - from) * fraction));
      if (fraction === 1) {
        cancelRamp(audio);
        done?.();
      }
    }, 16),
  );
}
export function fadeIn(audio: HTMLAudioElement, volume: () => number) {
  cancelRamp(audio);
  audio.volume = 0;
  const enter = () => {
    audio.onplaying = null;
    // The volume may change while the browser is still buffering.
    ramp(audio, volume());
  };
  if (!audio.paused && audio.readyState >= 3) enter();
  else audio.onplaying = enter;
}
