import { scanPage, type Scan } from "./scan";
import type { Entry } from "./library";
import { type Change } from "./music";

export const isPDF = (file?: File) =>
  file?.type === "application/pdf" || !!file?.name.match(/\.pdf$/i);

function snapshot(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((ok, fail) =>
    canvas.toBlob(
      (b) => (b ? ok(b) : fail(Error("页面转换失败。"))),
      "image/jpeg",
      0.94,
    ),
  );
}

// Render local bytes to inert images. No PDF viewer, form/annotation layer,
// document actions, links, external resources or scripting sandbox.
export async function readPDF(
  file: File,
  signal: AbortSignal,
  progress: (s: string) => void,
  tempo?: number,
  capo?: number,
): Promise<Entry> {
  if (file.size > 30 * 1024 * 1024)
    throw Error("PDF 超过 30 MB，请先按章节拆分。");
  if (!(await file.slice(0, 1024).text()).includes("%PDF-"))
    throw Error("不是有效的 PDF 文件。");
  // esbuild keeps this import in the single HTML but defers browser feature
  // checks until a PDF is selected. Earlier browsers can still use audio.
  const { AnnotationMode, getDocument, PDFWorker } =
    await import("pdfjs-dist").catch(() => {
      throw Error("请在新版 Chrome 或 Edge 中重新导入 PDF。");
    });
  const bytes = await file.arrayBuffer();
  signal.throwIfAborted();
  const url = URL.createObjectURL(
    new Blob([document.getElementById("pdf-worker")!.textContent!], {
      type: "text/javascript",
    }),
  );
  const port = new Worker(url);
  const worker = PDFWorker.create({ port });
  const loading = getDocument({
    data: bytes,
    worker,
    disableWorkerRendering: true,
    useWasm: false,
    useWorkerFetch: false,
    enableXfa: false,
    stopAtErrors: true,
    maxImageSize: 32_000_000,
  });
  const failed = Promise.withResolvers<never>();
  const cancel = () => failed.reject(Error("PDF 读取已取消或超时。"));
  port.onerror = () =>
    failed.reject(Error("请在新版 Chrome 或 Edge 中重新导入 PDF。"));
  signal.addEventListener("abort", cancel, { once: true });
  const timeout = window.setTimeout(cancel, 90000);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  try {
    const doc = await Promise.race([loading.promise, failed.promise]);
    if (!doc.numPages || doc.numPages > 24)
      throw Error("每次可导入 1 至 24 页，请先拆分较长的曲集。");
    const pages: Blob[] = [];
    const result: Scan = { bars: [], boxes: [], chord: "", key: "" };
    const sections: Change[] = [];
    for (let i = 0; i < doc.numPages; i++) {
      progress(`正在读取原谱 ${i + 1} / ${doc.numPages} 页…`);
      const page = await Promise.race([doc.getPage(i + 1), failed.promise]);
      const view = page.getViewport({ scale: 1 });
      const scale = Math.min(
        2600 / view.width,
        3600 / view.height,
        Math.sqrt(8_000_000 / (view.width * view.height)),
      );
      const viewport = page.getViewport({ scale });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      if (!canvas.width || !canvas.height) throw Error("PDF 页面尺寸异常。");
      await Promise.race([
        page.render({
          canvas,
          viewport,
          annotationMode: AnnotationMode.DISABLE,
        }).promise,
        failed.promise,
      ]);
      signal.throwIfAborted();
      const start = result.bars.length;
      const content = await Promise.race([
        page.getTextContent().catch(() => null),
        failed.promise,
      ]);
      const labels =
        content?.items.flatMap((item) => {
          if (!("str" in item) || !item.str.trim()) return [];
          const [x, y] = viewport.convertToViewportPoint(
            item.transform[4] + item.width / 2,
            item.transform[5],
          );
          return [{ text: item.str.trim(), x, y }];
        }) ?? [];
      // A page that cannot be transcribed must remain readable. Do not
      // propagate its partial detections or stale harmony to the next page.
      try {
        scanPage(ctx, i, result, labels);
      } catch {
        result.bars.length = start;
        result.boxes.length = start;
      }
      if (result.bars.length === start) result.chord = "";
      if (result.bars.length > start) sections.push([start, `第 ${i + 1} 页`]);
      const thumb = document.createElement("canvas");
      const ratio = Math.min(1, 1800 / canvas.width, 2450 / canvas.height);
      thumb.width = Math.round(canvas.width * ratio);
      thumb.height = Math.round(canvas.height * ratio);
      thumb
        .getContext("2d")!
        .drawImage(canvas, 0, 0, thumb.width, thumb.height);
      pages.push(await snapshot(thumb));
      thumb.width = 0;
      page.cleanup();
      signal.throwIfAborted();
    }
    const { bars, boxes } = result;
    const playable =
      bars.some((b) => b.notes.length >= 2) &&
      bars.filter((b) => b.notes.length && !b.uncertain).length >=
        bars.length * 0.55;
    return {
      song: {
        id: crypto.randomUUID(),
        title: file.name.replace(/\.pdf$/i, "") || "未命名曲谱",
        kind: playable ? "PDF 识谱" : "PDF 原谱",
        key: result.key || "待核对",
        bpm: tempo ?? result.bpm ?? 80,
        capo: capo ?? result.capo ?? 0,
        offset: 0,
        bars: playable ? bars : [],
        sections: playable ? sections : [],
      },
      pdf: {
        file,
        pages,
        boxes: playable ? boxes : [],
        tempoRead: !!(tempo || result.bpm),
        capoRead: (capo ?? result.capo) !== undefined,
      },
    };
  } catch (e) {
    if (e instanceof Error && e.name === "PasswordException")
      throw Error("PDF 有密码保护，请选择你有权使用的未加密本地副本。");
    if (e instanceof Error && /[\u4e00-\u9fa5]/.test(e.message)) throw e;
    throw Error("PDF 损坏、格式不支持或解析超时，请换一份可读的 PDF。");
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", cancel);
    canvas.width = 0;
    void loading.destroy().catch(() => {});
    worker.destroy();
    port.terminate();
    URL.revokeObjectURL(url);
  }
}
