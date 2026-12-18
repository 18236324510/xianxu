import { rate } from "./spectrum";

// Both the local packager and the import dialog use the same browser decoder.
export async function decode(file: File, melody = false) {
  if (file.size > 100 * 1024 * 1024)
    throw Error("文件超过 100 MB，请先裁剪要练的部分。");
  const offline = new OfflineAudioContext(1, 1, rate);
  const decoded = await offline.decodeAudioData(await file.arrayBuffer());
  if (decoded.duration > 900) throw Error("单次最多分析 15 分钟，请分段导入。");
  const pcm = new Float32Array(decoded.length);
  for (let c = 0; c < decoded.numberOfChannels; c++) {
    const channel = decoded.getChannelData(c);
    for (let i = 0; i < pcm.length; i++)
      pcm[i] += channel[i] / decoded.numberOfChannels;
  }
  if (melody || decoded.numberOfChannels !== 2) return { pcm };
  const left = decoded.getChannelData(0);
  const side = new Float32Array(decoded.length);
  for (let i = 0; i < side.length; i++) side[i] = left[i] - pcm[i];
  return { pcm, side };
}
