import * as tf from '@tensorflow/tfjs'
import { setWasmPaths } from '@tensorflow/tfjs-backend-wasm'
import { arrange } from './analyze.js'
import graph from '../node_modules/@spotify/basic-pitch/model/model.json'
import weights from '../node_modules/@spotify/basic-pitch/model/group1-shard1of1.bin'
import wasm from '../node_modules/@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm.wasm'
import simd from '../node_modules/@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm-simd.wasm'
const url = (b) => URL.createObjectURL(new Blob([b], { type: 'application/wasm' }))
const progress = (value) => postMessage({ value })
const windowSize = 43844,
  overlap = 15 * 256,
  hop = windowSize - 2 * overlap
async function transcribe(samples) {
  setWasmPaths(
    {
      'tfjs-backend-wasm.wasm': url(wasm),
      'tfjs-backend-wasm-simd.wasm': url(simd),
      'tfjs-backend-wasm-threaded-simd.wasm': url(simd),
    },
    true
  )
  try {
    if (!(await tf.setBackend('wasm'))) throw Error()
  } catch {
    await tf.setBackend('cpu')
  }
  await tf.ready()
  const model = await tf.loadGraphModel(
    tf.io.fromMemory({
      modelTopology: graph.modelTopology,
      weightSpecs: graph.weightsManifest[0].weights,
      weightData: weights.buffer,
    })
  )
  const frames = [],
    onsets = []
  // Crop model context on both sides of each window, preserving sample time.
  for (let start = 0; start < samples.length; start += hop) {
    const w = new Float32Array(windowSize)
    w.set(
      samples.subarray(Math.max(0, start - overlap), start + windowSize - overlap),
      Math.max(0, overlap - start)
    )
    tf.tidy(() => {
      const [p, o] = model.execute(tf.tensor3d(w, [1, windowSize, 1]), ['Identity_1', 'Identity_2'])
      const fp = p.dataSync(),
        op = o.dataSync()
      for (let k = 15; k < p.shape[1] - 15; k++) {
        frames.push(fp.slice(k * 88, k * 88 + 88))
        onsets.push(op.slice(k * 88, k * 88 + 88))
      }
    })
    progress(0.05 + 0.88 * Math.min(1, (start + hop) / samples.length))
  }
  const notes = [],
    dt = hop / (frames.length / Math.ceil(samples.length / hop)) / 22050
  for (let m = 28; m <= 88; m++) {
    const j = m - 21
    let start = -1,
      vol = 0,
      end = 0
    for (let i = 0; i <= frames.length; i++) {
      const p = frames[i]?.[j] || 0,
        o = onsets[i]?.[j] || 0
      const onset = o > 0.44 && o >= (onsets[i - 1]?.[j] || 0) && o > (onsets[i + 1]?.[j] || 0)
      if (start >= 0 && (i === frames.length || i - end > 4 || (onset && i - start > 6))) {
        if (end - start >= 4) notes.push({ m, at: start * dt, len: (end - start + 1) * dt, vol })
        start = -1
        vol = 0
      }
      if (start < 0 && ((onset && p > 0.16) || p > 0.37)) start = i
      if (start >= 0 && p > 0.22) {
        end = i
        vol = Math.max(vol, p)
      }
    }
  }
  return notes.sort((a, b) => a.at - b.at)
}
self.onmessage = async ({ data: { samples, options } }) => {
  try {
    const notes = await transcribe(samples)
    progress(0.96)
    postMessage({ song: arrange(samples, notes, options) })
  } catch (e) {
    console.error(e)
    postMessage({ error: e.message || String(e) })
  }
}
