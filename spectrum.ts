import FFT from "fft.js";

export const rate = 11025;
export const hop = 220;
export const fps = rate / hop;

// Reuse the transform and scratch arrays. Consume each result before the next call.
export function spectrum(size: number, width: number) {
  const fft = new FFT(size);
  const window = Array.from(
    { length: width },
    (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / width),
  );
  const samples = Array<number>(size).fill(0),
    out = fft.createComplexArray(),
    mag = Array<number>(size / 2).fill(0);
  return (pcm: Float32Array, center: number) => {
    for (let i = 0; i < width; i++)
      samples[i] = (pcm[center + i - width / 2] ?? 0) * window[i];
    fft.realTransform(out, samples);
    for (let i = 0; i < mag.length; i++)
      mag[i] = Math.sqrt(out[i * 2] ** 2 + out[i * 2 + 1] ** 2);
    return mag;
  };
}
