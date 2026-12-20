"use client";

const KEY = "pact.sound";
let ctx: AudioContext | null = null;

export const soundEnabled = () =>
  typeof window !== "undefined" && localStorage.getItem(KEY) === "on";
export const setSoundEnabled = (on: boolean) => localStorage.setItem(KEY, on ? "on" : "off");

/** A quiet projector-shutter click, synthesised with Web Audio (no audio files). */
export function shutterClick() {
  if (!soundEnabled()) return;
  try {
    ctx ??= new AudioContext();
    const t = ctx.currentTime;
    for (const offset of [0, 0.045]) {
      const len = Math.floor(ctx.sampleRate * 0.02);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 2200;
      const gain = ctx.createGain();
      gain.gain.value = 0.12;
      src.connect(filter).connect(gain).connect(ctx.destination);
      src.start(t + offset);
    }
  } catch {
    /* audio unavailable */
  }
}
