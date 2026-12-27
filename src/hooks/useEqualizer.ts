import { useEffect, useRef, useState } from 'react';

// Created only on an explicit user gesture for local object URLs.
// Never attach an external radio or podcast element to Web Audio.
export const presets = { 原声: [0, 0, 0], 温暖人声: [1, 2, -1], 深夜低音: [4, -1, -2], 轻柔现场: [-1, 1, 2] };
type Preset = keyof typeof presets;
function connect(audio: HTMLAudioElement, context: AudioContext) {
  const filters = [120, 1400, 7500].map((frequency, i) => {
    const node = context.createBiquadFilter();
    node.type = i === 0 ? 'lowshelf' : i === 1 ? 'peaking' : 'highshelf';
    node.frequency.value = frequency;
    return node;
  });
  const output = context.createGain();
  filters[0].connect(filters[1]).connect(filters[2]).connect(output).connect(context.destination);
  context.createMediaElementSource(audio).connect(filters[0]);
  return { context, filters, output };
}
export function useEqualizer(audio: HTMLAudioElement) {
  const graph = useRef<ReturnType<typeof connect> | null>(null);
  const [value, setValue] = useState<Preset>('原声');
  useEffect(
    () => () => {
      void graph.current?.context.close();
    },
    [],
  );
  async function change(name: Preset) {
    if (!audio.src.startsWith('blob:') || !window.AudioContext) return;
    const context = graph.current?.context ?? new AudioContext();
    try {
      await context.resume();
      const { filters, output } = (graph.current ??= connect(audio, context));
      const gains = presets[name];
      filters.forEach((f, i) => f.gain.setTargetAtTime(gains[i], context.currentTime, 0.035));
      output.gain.setTargetAtTime(10 ** (-Math.max(0, ...gains) / 20), context.currentTime, 0.035);
      setValue(name);
    } catch {
      if (!graph.current) void context.close();
    }
  }
  return { value, change };
}
