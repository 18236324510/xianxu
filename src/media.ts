import { allowedMedia, bounded, type Media, type Platform } from "./share";

export const maxBytes = 100 * 1024 * 1024;
export const webOrigin = "https://xianxu.vercel.app";

// A decoded audio-only WAV is the sole payload retained from a video or a
// captured tab. PCM at twice the analysis rate keeps 15 min stereo below 80 MB.
export async function audioTrack(input: Blob, title: string, seconds?: number) {
  if (input.size > maxBytes) throw Error("文件超过 100 MB，请先裁剪。");
  const decoder = new OfflineAudioContext(1, 1, 22050);
  const data = await decoder
    .decodeAudioData(await input.arrayBuffer())
    .catch(() => {
      throw Error(
        "没有可解码的音轨，请检查声音，或使用带 AAC 音轨的 MP4、WebM 或 WAV。",
      );
    });
  if (data.duration > 900) throw Error("单次最多分析 15 分钟，请先裁剪。");
  if (seconds !== undefined && Math.abs(data.duration - seconds) > 0.5)
    throw Error("媒体与官方试听时长不符，已停止导入。");
  if (data.duration < 1.5) throw Error("声音太短，请至少播放 1.5 秒。");
  const channels = Math.min(data.numberOfChannels, 2);
  const bytes = channels * data.length * 2;
  const view = new DataView(new ArrayBuffer(44 + bytes));
  function label(pos: number, s: string) {
    for (let i = 0; i < s.length; i++) view.setUint8(pos + i, s.charCodeAt(i));
  }
  label(0, "RIFF");
  view.setUint32(4, 36 + bytes, true);
  label(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, data.sampleRate, true);
  view.setUint32(28, data.sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  label(36, "data");
  view.setUint32(40, bytes, true);
  let peak = 0;
  for (let c = 0; c < channels; c++) {
    const pcm = data.getChannelData(c);
    for (let i = 0; i < pcm.length; i++) {
      const value = Math.min(1, Math.max(-1, pcm[i]));
      peak = Math.max(peak, Math.abs(value));
      view.setInt16(
        44 + 2 * (i * channels + c),
        Math.round(value * 32767),
        true,
      );
    }
  }
  if (peak < 0.001)
    throw Error("没有检测到声音，请确认已播放并勾选「同时分享标签页音频」。");
  return new File([view.buffer], title + ".wav", { type: "audio/wav" });
}

export async function fromFile(file: File) {
  if (
    file.type.startsWith("video/") ||
    /\.(mp4|m4v|mov|webm|mkv|avi|ogv)$/i.test(file.name)
  )
    return audioTrack(file, file.name.replace(/\.[^.]+$/, ""));
  return file;
}

export async function fromLink(
  link: { platform: Platform; url: string },
  signal: AbortSignal,
  report: (text: string) => void,
) {
  const endpoint =
    (location.protocol === "file:" || location.hostname === "18236324510.github.io"
      ? webOrigin
      : "") + "/api/share";
  report("正在核对官方分享页…");
  const response = await fetch(endpoint, {
    method: "POST",
    body: JSON.stringify({ url: link.url }),
    headers: { "Content-Type": "application/json" },
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
    signal,
  });
  if (!response.headers.get("content-type")?.includes("application/json"))
    throw Error("链接服务暂不可用，请联网重试或使用本地文件。");
  const result: Media & { error?: string } = await response.json();
  if (!response.ok) throw Error(result.error || "未找到公开音源。");
  if (
    result.platform !== link.platform ||
    !allowedMedia(result.media, link.platform)
  )
    throw Error("未找到可信的官方媒体。");
  const preview = link.platform === "汽水音乐";
  if (
    preview &&
    (typeof result.seconds !== "number" ||
      !Number.isFinite(result.seconds) ||
      result.seconds > 90 ||
      result.seconds < 1.5)
  )
    throw Error("未找到可用试听。");
  const source = preview
    ? `试听 ${Math.round(result.seconds!)} 秒`
    : "公开视频";
  report(`已识别${source}，正在提取音轨…`);
  const audio = await fetch(result.media, {
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
    signal,
  });
  const mime =
    audio.headers.get("content-type")?.split(";")[0].trim().toLowerCase() || "";
  if (
    audio.status !== 200 ||
    !/^(audio|video)\/(mp4|mpeg|webm|aac|wav|ogg)$/.test(mime)
  ) {
    await audio.body?.cancel();
    throw Error("官方未开放这段音频的直接读取。");
  }
  const body = await bounded(audio, preview ? 10 * 1024 * 1024 : maxBytes);
  signal.throwIfAborted();
  return audioTrack(
    body,
    `${result.title.slice(0, 26)} · ${source}`,
    result.seconds,
  );
}

// The browser requires a video track in its chooser. Disable it immediately,
// never attach it to a renderer/recorder, and stop every track on every exit.
export async function captureTab(
  signal: AbortSignal,
  started: (stop: () => void) => void,
  meter: (seconds: number, level: number) => void,
) {
  if (!navigator.mediaDevices?.getDisplayMedia || !window.MediaRecorder)
    throw Error("当前浏览器无法分享标签页声音，请使用桌面版 Chrome 或 Edge。");
  const options = {
    video: { displaySurface: "browser", frameRate: { max: 1 } },
    audio: { suppressLocalAudioPlayback: false },
    selfBrowserSurface: "exclude",
    systemAudio: "exclude",
    surfaceSwitching: "exclude",
    monitorTypeSurfaces: "exclude",
  };
  const stream = await navigator.mediaDevices
    .getDisplayMedia(options as DisplayMediaStreamOptions)
    .catch(() => {
      throw Error("未获得共享许可。请在弹窗中选择有权使用的浏览器标签页。");
    });
  let context: AudioContext | undefined;
  let timer = 0;
  let limit = 0;
  try {
    signal.throwIfAborted();
    const [video] = stream.getVideoTracks();
    for (const v of stream.getVideoTracks()) v.enabled = false;
    if (video?.getSettings().displaySurface !== "browser")
      throw Error("仅支持浏览器标签页，已停止共享。请勿选择窗口或整块屏幕。");
    const [audio] = stream.getAudioTracks();
    if (!audio)
      throw Error(
        "没有共享声音。请重新选择标签页并勾选「同时分享标签页音频」。",
      );
    const onlyAudio = new MediaStream([audio]);
    const recorder = new MediaRecorder(onlyAudio, {
      audioBitsPerSecond: 160000,
    });
    context = new AudioContext();
    const analyser = context.createAnalyser();
    context.createMediaStreamSource(onlyAudio).connect(analyser);
    const wave = new Float32Array(analyser.fftSize);
    const start = performance.now();
    return await new Promise<Blob>((resolve, reject) => {
      const chunks: Blob[] = [];
      let bytes = 0;
      function stop() {
        if (recorder.state !== "inactive") recorder.stop();
        stream.getTracks().forEach((t) => t.stop());
      }
      signal.addEventListener("abort", stop, { once: true });
      video.onended = audio.onended = stop;
      recorder.ondataavailable = (e) => {
        bytes += e.data.size;
        if (bytes > maxBytes) {
          reject(Error("音轨过大，已停止共享。"));
          stop();
        } else if (e.data.size) chunks.push(e.data);
      };
      recorder.onerror = () =>
        reject(Error("标签页录音失败，请改用本地文件。"));
      recorder.onstop = () => {
        signal.removeEventListener("abort", stop);
        if (signal.aborted) reject(signal.reason);
        else if (!chunks.length)
          reject(Error("未取得音频，请重新共享标签页声音。"));
        else resolve(new Blob(chunks, { type: recorder.mimeType }));
      };
      recorder.start(1000);
      timer = window.setInterval(() => {
        analyser.getFloatTimeDomainData(wave);
        meter(
          Math.floor((performance.now() - start) / 1000),
          Math.min(1, Math.max(...wave) * 3),
        );
      }, 200);
      limit = window.setTimeout(stop, 899000);
      started(stop);
    });
  } finally {
    clearInterval(timer);
    clearTimeout(limit);
    stream.getTracks().forEach((t) => t.stop());
    void context?.close();
  }
}
