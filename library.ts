import {
  chordAt,
  lesson,
  sounded,
  sweepDelay,
  timeline,
  tuning,
  type Song,
} from "./music";

export const embedded: Song[] = JSON.parse(
  document.getElementById("library")!.textContent!,
);
export type SourceBox = {
  page: number;
  left: number;
  top: number;
  width: number;
  height: number;
  positions: [number, number][];
};
export type SourcePDF = {
  file: File;
  pages: Blob[];
  boxes: SourceBox[];
  tempoRead: boolean;
  capoRead: boolean;
};
export type Entry = { song: Song; file?: Blob; pdf?: SourcePDF };
export const originals: Entry[] = [...embedded, lesson].map((song) => ({
  song,
}));
let included: string;
export function recording(entry: Entry) {
  if (entry.file) return URL.createObjectURL(entry.file);
  if (entry.song.recording !== "included") return;
  if (!included) {
    const bytes = Uint8Array.from(
      atob(document.getElementById("recording")!.textContent!),
      (ch) => ch.charCodeAt(0),
    );
    included = URL.createObjectURL(new Blob([bytes], { type: "audio/mpeg" }));
  }
  return included;
}

function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("xianxu-v1", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("scores", { keyPath: "song.id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
export async function library(entry?: Entry | string) {
  const db = await database();
  return new Promise<Entry[]>((resolve, reject) => {
    const tx = db.transaction("scores", entry ? "readwrite" : "readonly");
    const store = tx.objectStore("scores");
    if (typeof entry === "string") store.delete(entry);
    else if (entry)
      store.put(
        entry.song.linkOnly
          ? { song: { ...entry.song, recording: undefined } }
          : entry,
      );
    const all = entry ? null : store.getAll();
    tx.oncomplete = () => resolve(all?.result ?? []);
    tx.onabort = () => reject(tx.error);
    db.close();
  });
}

function delta(n: number) {
  const bytes = [n & 127];
  while ((n >>= 7)) bytes.unshift((n & 127) | 128);
  return bytes;
}
export function midi(song: Song) {
  const grid = timeline(song);
  const micros = Math.round(6e7 / song.bpm);
  const stagger = (sweepDelay * 480 * song.bpm) / 60;
  const data = [
    0,
    255,
    81,
    3,
    micros >> 16,
    (micros >> 8) & 255,
    micros & 255,
    0,
    192,
    25,
  ];
  let time = 0;
  const events: number[][] = [];
  song.bars.forEach((bar, i) =>
    bar.notes.forEach((hit, j) => {
      const end = bar.notes[j + 1]?.at ?? bar.ticks ?? 16;
      sounded(hit, chordAt(bar, hit.at)).forEach(([s, f], k) => {
        const note = tuning[6 - s] + f + song.capo;
        events.push(
          [
            grid.elapsed(i * 16 + hit.at) * 120 +
              (hit.sweep ? Math.round(k * stagger) : 0),
            144,
            note,
            95,
          ],
          [grid.elapsed(i * 16 + end) * 120, 128, note, 0],
        );
      });
    }),
  );
  events.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  for (const [t, ...bytes] of events) {
    data.push(...delta(t - time), ...bytes);
    time = t;
  }
  data.push(...delta(grid.length * 120 - time), 255, 47, 0);
  const n = data.length;
  const header = [
    77,
    84,
    104,
    100,
    0,
    0,
    0,
    6,
    0,
    0,
    0,
    1,
    1,
    224,
    77,
    84,
    114,
    107,
    n >>> 24,
    n >>> 16,
    n >>> 8,
    n,
  ];
  const url = URL.createObjectURL(
    new Blob([new Uint8Array(header), new Uint8Array(data)], {
      type: "audio/midi",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = song.title + ".mid";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}
