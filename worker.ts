import { analyze } from "./analyze";

onmessage = ({ data: { pcm, options } }) => {
  try {
    const song = analyze(pcm, options, (progress) => postMessage({ progress }));
    postMessage({ song });
  } catch (e) {
    postMessage({
      error: e instanceof Error ? e.message : "分析未成功，请尝试其他音频。",
    });
  }
};
