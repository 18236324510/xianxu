import { shapes, type Bar, type Hit, type Pick } from "./music";
import type { SourceBox } from "./library";

export type Scan = {
  bars: Bar[];
  boxes: SourceBox[];
  chord: string;
  key: string;
  bpm?: number;
  capo?: number;
};
type Band = { a: number; b: number; c: number };
type Label = { text: string; x: number; y: number };
function groups(
  start: number,
  end: number,
  test: (i: number) => boolean,
  gap = 0,
) {
  const out: Band[] = [];
  for (let i = Math.round(start); i <= Math.round(end); i++) {
    if (!test(i)) continue;
    const prev = out.at(-1);
    if (prev && i - prev.b <= 1 + gap) {
      prev.b = i;
      prev.c = (prev.a + i) / 2;
    } else out.push({ a: i, b: i, c: i });
  }
  return out;
}
function image(ctx: CanvasRenderingContext2D) {
  const { width: w, height: h } = ctx.canvas;
  const data = ctx.getImageData(0, 0, w, h).data;
  const ink = new Uint8Array(w * h);
  const sums = new Uint32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let n = 0;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      ink[i] = +(data[4 * i + 1] < 182);
      n += ink[i];
      sums[(y + 1) * (w + 1) + x + 1] = sums[y * (w + 1) + x + 1] + n;
    }
  }
  function count(x: number, y: number, r: number, b: number) {
    x = Math.max(0, Math.round(x));
    y = Math.max(0, Math.round(y));
    r = Math.min(w - 1, Math.round(r));
    b = Math.min(h - 1, Math.round(b));
    if (x > r || y > b) return 0;
    const top = y * (w + 1),
      bot = (b + 1) * (w + 1);
    return (
      sums[bot + r + 1] - sums[bot + x] - sums[top + r + 1] + sums[top + x]
    );
  }
  return { w, h, count, ink };
}
type Image = ReturnType<typeof image>;

// Sample a glyph on a small normalized grid so fonts, print sizes and the
// slightly non-square pixels common in scans do not require fixed templates.
function glyph(
  im: Image,
  l: number,
  t: number,
  r: number,
  b: number,
  ignore?: number,
) {
  const { w, ink } = im;
  const pts: number[] = [];
  let minX = r,
    maxX = l,
    minY = b,
    maxY = t;
  for (let y = Math.max(0, Math.round(t)); y <= Math.round(b); y++) {
    if (ignore !== undefined && Math.abs(y - ignore) < (b - t) * 0.085)
      continue;
    for (let x = Math.round(l); x <= Math.round(r); x++)
      if (ink[y * w + x]) {
        pts.push(x, y);
        minX = Math.min(x, minX);
        maxX = Math.max(x, maxX);
        minY = Math.min(y, minY);
        maxY = Math.max(y, maxY);
      }
  }
  const width = maxX - minX + 1,
    height = maxY - minY + 1;
  const cells = new Float32Array(10 * 14);
  for (let i = 0; i < pts.length; i += 2) {
    const x = ((pts[i] - minX + 0.5) * 9) / width,
      y = ((pts[i + 1] - minY + 0.5) * 13) / height;
    for (let dy = 0; dy <= 1; dy++)
      for (let dx = 0; dx <= 1; dx++) {
        const X = Math.floor(x) + dx,
          Y = Math.floor(y) + dy;
        cells[Y * 10 + X] += (1 - Math.abs(x - X)) * (1 - Math.abs(y - Y));
      }
  }
  let scale = 0;
  for (let i = 0; i < cells.length; i++) scale += cells[i] ** 2;
  return { cells, width, height, scale: Math.sqrt(scale) || 1 };
}
type Glyph = ReturnType<typeof glyph>;
const fonts = new Map<string, Glyph[]>();
function classify(g: Glyph, chars: string, lined = false) {
  let best = "",
    score = 0;
  for (const ch of chars) {
    const key = ch + lined;
    let samples = fonts.get(key);
    if (!samples) {
      samples = [
        "Arial",
        "Georgia",
        "sans-serif",
        "serif",
        "Arial",
        "Verdana",
      ].map((font, i) => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 64;
        const ctx = canvas.getContext("2d")!;
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, 64, 64);
        ctx.fillStyle = "black";
        ctx.font = `${i >= 4 ? "bold " : ""}40px ${font}`;
        ctx.fillText(ch, 6, 48);
        return glyph(image(ctx), 0, 8, 63, 56, lined ? 34 : undefined);
      });
      fonts.set(key, samples);
    }
    for (const sample of samples) {
      let dot = 0;
      for (let i = 0; i < g.cells.length; i++)
        dot += g.cells[i] * sample.cells[i];
      const value = dot / (sample.scale * g.scale);
      if (value > score) {
        best = ch;
        score = value;
      }
    }
  }
  return { best, score };
}

function header(im: Image, bottom: number, d: number, out: Scan, text: string) {
  const tempo = Number(
    text
      .match(/(?:♩|BPM)\s*[:=]?\s*(\d{2,3})|(\d{2,3})\s*BPM/i)
      ?.slice(1)
      .find(Boolean),
  );
  if (tempo >= 40 && tempo <= 220) out.bpm = tempo;
  const capo = text.match(/(?:capo|变调夹(?:夹)?)\s*[:：]?\s*([0-7])\b/i);
  if (capo) out.capo = +capo[1];
  out.key =
    text.replace(/♭\s*([A-G])/g, "$1b").match(/\b1\s*=\s*([A-G][b♭#]?)/)?.[1] ??
    "";
  const { w, count } = im;
  const bands = groups(0, bottom, (y) => count(0, y, w, y) > d * 0.3, 2);
  for (const row of bands) {
    if (row.b - row.a < d * 0.8 || row.b - row.a > 4 * d) continue;
    const symbols = groups(0, w - 1, (x) => count(x, row.a, x, row.b) > 0);
    if (symbols.length < 4 || symbols.length > 60) continue;
    const chars = symbols.map(({ a, b }) => glyph(im, a, row.a, b, row.b));
    const matches = (i: number, word: string) =>
      [...word].every(
        (ch, k) => chars[i + k] && classify(chars[i + k], ch).score > 0.72,
      );
    for (let i = 0; i < chars.length - 2; i++) {
      if (out.capo === undefined && matches(i, "Capo")) {
        const n = chars
          .slice(i + 4, i + 6)
          .find((c) => c.width > d * 0.4 && c.height > d * 0.7);
        if (n) {
          const { best, score } = classify(n, "01234567");
          if (score > 0.78) out.capo = Number(best);
        }
      }
      if (
        !out.key &&
        chars[i].width < d &&
        chars[i + 1].height < d * 0.85 &&
        chars[i + 1].width > chars[i + 1].height &&
        matches(i + 1, "=")
      ) {
        const { best, score } = classify(chars[i + 2], "ABCDEFG");
        const next = symbols[i + 3];
        if (score > 0.76)
          out.key =
            best +
            (next &&
            next.a - symbols[i + 2].b < 0.35 * d &&
            classify(chars[i + 3], "b").score > 0.58
              ? "b"
              : "");
      }
    }
  }
}

// A chord box is six regularly spaced verticals and 4–5 crossbars. Measure
// filled dots between frets; distinguish open circles from muted crosses.
function diagrams(im: Image, top: number, d: number) {
  const { w, count } = im;
  const chords: { x: number; name: string }[] = [];
  const verticals = groups(
    0,
    w - 1,
    (x) => count(x, top - 4.5 * d, x, top - 0.35 * d) > 1.9 * d,
  );
  for (let i = 0; i + 5 < verticals.length; i++) {
    const v = verticals.slice(i, i + 6).map((s) => s.c);
    const dx = (v[5] - v[0]) / 5;
    if (
      dx < 0.35 * d ||
      dx > 1.2 * d ||
      v.some((x, k) => Math.abs(x - v[0] - k * dx) > dx * 0.24)
    )
      continue;
    const lines = groups(
      top - 5 * d,
      top - 0.2 * d,
      (y) => count(v[0], y, v[5], y) > dx * 4.15,
    );
    if (lines.length < 4 || lines.length > 6) continue;
    const dy = (lines.at(-1)!.c - lines[0].c) / (lines.length - 1);
    if (dy < dx * 0.7 || dy > dx * 1.8) continue;
    const frets = v
      .map((x) => {
        for (let f = 1; f < lines.length; f++) {
          const y = lines[0].c + (f - 0.5) * dy;
          if (
            count(x - 0.27 * dx, y - 0.22 * dy, x + 0.27 * dx, y + 0.22 * dy) >
            0.14 * dx * dy
          )
            return String(f);
        }
        const y = lines[0].c;
        const middle = count(
          x - 0.09 * dx,
          y - 0.58 * dx,
          x + 0.09 * dx,
          y - 0.2 * dx,
        );
        return middle > dx * 0.58 ? "x" : "0";
      })
      .join("");
    const name =
      Object.keys(shapes).find((ch) => shapes[ch][0] === frets) ??
      Object.keys(shapes).find(
        (ch) =>
          shapes[ch][0].replaceAll("x", "0") === frets.replaceAll("x", "0"),
      );
    chords.push({ x: v[0], name: name ?? "" });
    i += 5;
  }
  return chords;
}

// In this notation the arrow on the six-line staff points toward the strings
// struck last. A separate stem below it carries the beams. Keep both ranges.
function symbol(
  im: Image,
  x: number,
  top: number,
  d: number,
  chord: string,
  labels: Label[],
): Omit<Hit, "at"> | undefined {
  const { count } = im;
  function strong(a: number, b: number) {
    let n = 0;
    for (let y = Math.round(top + a * d); y <= top + b * d; y++)
      if (count(x - 0.065 * d, y, x + 0.065 * d, y)) n++;
    return n > (b - a) * d * 0.68;
  }
  const head = (line: number, sign: number) => {
    const y = top + line * d;
    let sum = 0;
    for (const side of [-1, 1])
      for (let j = 2; j <= 6; j++) {
        const u = x + side * d * 0.05 * j,
          v = y + sign * d * (j * 0.11 - 0.06);
        if (count(u - 0.06 * d, v - 0.09 * d, u + 0.06 * d, v + 0.09 * d))
          sum++;
      }
    return sum;
  };
  if (chord) {
    // Some engravers connect the arrow to its stem and put the
    // downstroke tip at the bottom. Find the wings, not the stem end.
    if (strong(5.13, 5.56)) {
      const wing = (s: number) =>
        [-1, 1].every((side) => {
          const a = x + side * 0.2 * d,
            b = x + side * 0.41 * d;
          return (
            count(
              Math.min(a, b),
              top + (s + 0.34) * d,
              Math.max(a, b),
              top + (s + 0.82) * d,
            ) >
            0.019 * d * d
          );
        });
      for (let s = 0; s < 5; s++) {
        if (!wing(s) || !strong(s + 0.1, s + 0.85)) continue;
        let split = false;
        for (let k = s + 1; k < 5; k++)
          if (!strong(k + 0.32, k + 0.89)) split = true;
        if (split) continue;
        if (s === 0 && head(0, 1) >= 6) return { picks: [], sweep: -3 };
        if (s > 0 && head(s + 1, -1) >= 6) return { picks: [], sweep: s + 2 };
      }
    }
    if (
      head(0, 1) >= 6 &&
      !strong(1.12, 1.84) &&
      [1, 2, 3].every(
        (k) =>
          count(
            x - 0.19 * d,
            top + (k - 0.7) * d,
            x + 0.19 * d,
            top + (k - 0.15) * d,
          ) >
          0.02 * d * d,
      )
    ) {
      let end = 3;
      while (
        end < 5 &&
        count(
          x - 0.19 * d,
          top + (end + 0.28) * d,
          x + 0.19 * d,
          top + (end + 0.8) * d,
        ) >
          0.02 * d * d
      )
        end++;
      return { picks: [], sweep: end + 1 };
    }
    for (let s = 0; s < 4; s++) {
      if (!strong(s + 0.22, s + 0.85) || !strong(s + 1.1, s + 1.82)) continue;
      let end = s + 2;
      while (end < 5 && strong(end + 0.14, end + 0.84)) end++;
      if (end === 5 && strong(5.12, 5.55)) continue;
      const down = head(s, 1),
        up = head(end, -1);
      if (Math.max(down, up) >= 5)
        return {
          picks: [],
          sweep: (down >= up ? 1 : -1) * (end + 1),
          treble: s + 1,
        };
      break;
    }
  }
  const picks: Pick[] = [];
  for (let s = 0; s < 6; s++) {
    const y = top + s * d;
    const label = labels.find(
      (l) =>
        Math.abs(l.y - y - 0.33 * d) < 0.31 * d &&
        Math.abs(l.x - x) < d * 0.4 &&
        /^(?:[01]?\d|2[0-4])$/.test(l.text),
    );
    if (label) {
      picks.push([s + 1, Number(label.text)]);
      continue;
    }
    const g = glyph(
      im,
      x - 0.43 * d,
      y - 0.49 * d,
      x + 0.43 * d,
      y + 0.49 * d,
      y,
    );
    const cross =
      [-1, 1].every((a) =>
        [-1, 1].every((b) => {
          const X = x + a * 0.245 * d,
            Y = y + b * 0.245 * d;
          return (
            count(X - 0.086 * d, Y - 0.086 * d, X + 0.086 * d, Y + 0.086 * d) >
            0.006 * d * d
          );
        }),
      ) &&
      [-1, 1].every(
        (a) =>
          count(
            x - 0.075 * d,
            y + a * 0.25 * d - 0.04 * d,
            x + 0.075 * d,
            y + a * 0.25 * d + 0.04 * d,
          ) <
          0.01 * d * d,
      );
    if (
      cross &&
      (g.width >= 0.69 * d ||
        (labels.length && g.width >= 0.62 * d) ||
        (count(x - 0.07 * d, y - 0.13 * d, x + 0.07 * d, y + 0.13 * d) >
          0.025 * d * d &&
          [-1, 1].every(
            (side) =>
              count(
                x + side * 0.25 * d - 0.075 * d,
                y - 0.16 * d,
                x + side * 0.25 * d + 0.075 * d,
                y + 0.16 * d,
              ) <
              0.014 * d * d,
          )))
    ) {
      if (shapes[chord] && shapes[chord][0][5 - s] !== "x")
        picks.push([s + 1, -1]);
      continue;
    }
    if (g.width < 0.2 * d || g.width > 0.94 * d || g.height < 0.35 * d)
      continue;
    const { best: match, score } = classify(g, "0123456789×", true);
    let best = match;
    if (best === "8" && classify(g, "0", true).score > score - 0.018)
      best = "0";
    if (score < 0.6) continue;
    if (best === "×") {
      if (shapes[chord] && shapes[chord][0][5 - s] !== "x")
        picks.push([s + 1, -1]);
    } else picks.push([s + 1, Number(best)]);
  }
  return picks.length ? { picks } : undefined;
}

function row(
  im: Image,
  page: number,
  top: number,
  d: number,
  out: Scan,
  labels: Label[],
) {
  const { w, h, count } = im;
  const baseline = top + 5 * d;
  const stems = groups(
    0,
    w - 1,
    (x) => count(x, baseline + 0.7 * d, x, baseline + 1.42 * d) > 0.46 * d,
  );
  // A hollow note head can create two very close vertical candidates.
  // Its center is on the stem, not on either edge of the circle.
  const hollow = groups(
    0,
    w - 1,
    (x) =>
      count(x, baseline + 0.1 * d, x, baseline + 0.88 * d) > 0.66 * d &&
      !count(x, baseline + 1.13 * d, x, baseline + 1.31 * d) &&
      [-1, 1].every(
        (side) =>
          count(
            x + side * 0.29 * d - 0.09 * d,
            baseline + 1.02 * d,
            x + side * 0.29 * d + 0.09 * d,
            baseline + 1.4 * d,
          ) >
          0.018 * d * d,
      ),
  ).map((s) => s.c);
  const xs = stems
    .filter(
      (s) =>
        s.b - s.a < 0.32 * d &&
        !hollow.some((x) => Math.abs(x - s.c) < 0.49 * d),
    )
    .map((s) => s.c)
    .concat(hollow)
    .sort((a, b) => a - b);
  if (xs.length < 2 || xs.length > 100) return;
  const bars = groups(
    0,
    w - 1,
    (x) =>
      count(x, top, x, baseline) > 4.68 * d &&
      (count(x, baseline + 0.2 * d, x, baseline + 0.85 * d) < 0.24 * d ||
        count(x, baseline + 1.9 * d, x, baseline + 2.7 * d) > 0.6 * d),
    Math.round(0.72 * d),
  ).filter(
    (b) =>
      b.b - b.a > 0.4 * d ||
      !xs.some((x) => Math.abs(x - b.c) < 0.25 * d) ||
      count(b.c - 1, baseline + 1.9 * d, b.c + 1, baseline + 2.7 * d) > 0.6 * d,
  );
  const dashes = groups(
    0,
    w - 1,
    (x) => count(x, top + 2.39 * d, x, top + 2.61 * d) > 0,
  ).filter((s) => s.b - s.a > 0.46 * d && s.b - s.a < 1.2 * d);
  const diagramsHere = diagrams(im, top, d);
  for (const label of labels) {
    if (
      label.y < top - 7 * d ||
      label.y > top - 1.4 * d ||
      !Object.hasOwn(shapes, label.text)
    )
      continue;
    const box = diagramsHere.find(
      (c) => c.x > label.x - 4 * d && c.x < label.x + d,
    );
    if (box) {
      box.name = label.text;
      // Printed labels are usually centered on the change, whereas the
      // left grid edge can fall over the preceding sixteenth.
      box.x = label.x;
    } else diagramsHere.push({ x: label.x, name: label.text });
  }
  const tabLabels = labels.filter((l) => l.y > top - d && l.y < baseline + d);
  for (let i = 0; i + 1 < bars.length; i++) {
    const l = bars[i].c,
      r = bars[i + 1].c;
    if (r - l < d * 3) continue;
    const positions = xs.filter((x) => x > l + 0.55 * d && x < r - 0.55 * d);
    const diagramsIn = diagramsHere.filter(
      (c) => c.x >= l - d * 0.25 && c.x < r - d * 0.25,
    );
    const bar: Bar = { notes: [], changes: [] };
    const points: [number, number][] = [];
    let at = 0;
    for (const [j, x] of positions.entries()) {
      const change = diagramsIn.find(
        (c) =>
          positions.reduce((a, b) =>
            Math.abs(c.x - a) < Math.abs(c.x - b) ? a : b,
          ) === x,
      );
      if (change) out.chord = change.name;
      if ((!at || change) && out.chord) bar.changes.push([at, out.chord]);
      const hit = symbol(im, x, top, d, out.chord, tabLabels);
      if (hit && at < 16) {
        bar.notes.push({ ...hit, at });
        points.push([at, x / w]);
      } else bar.uncertain = true;
      const beams = groups(baseline + 0.45 * d, baseline + 2.15 * d, (y) => {
        const left = count(x - 0.69 * d, y, x - 0.12 * d, y),
          right = count(x + 0.12 * d, y, x + 0.69 * d, y);
        return Math.max(left, right) > 0.46 * d;
      });
      const dotted =
        beams.length === 1 &&
        count(
          x + 0.15 * d,
          baseline + 0.58 * d,
          x + 0.44 * d,
          baseline + 1.04 * d,
        ) >
          0.018 * d * d;
      at += hollow.includes(x)
        ? 8
        : beams.length >= 2
          ? 1
          : dotted
            ? 3
            : beams.length
              ? 2
              : 4;
      const holds = dashes.filter(
        (s) => s.c > x + 0.6 * d && s.c < (positions[j + 1] ?? r) - 0.6 * d,
      ).length;
      if (holds) bar.uncertain = true;
      at += 4 * holds;
    }
    if (!positions.length) continue;
    if (at === 8) bar.ticks = 8;
    else if (at !== 16) bar.uncertain = true;
    bar.changes = bar.changes.filter(([t]) => t < 16);
    out.bars.push(bar);
    out.boxes.push({
      page,
      left: l / w,
      top: (top - 0.65 * d) / h,
      width: (r - l) / w,
      height: (8 * d) / h,
      positions: points,
    });
  }
}

export function scanPage(
  ctx: CanvasRenderingContext2D,
  page: number,
  out: Scan,
  labels: Label[],
) {
  const im = image(ctx);
  const { w, h, count } = im;
  const lines = groups(0, h - 1, (y) => count(0, y, w, y) > 0.46 * w);
  let first = true;
  for (let i = 0; i + 5 < lines.length; i++) {
    const top = lines[i].c,
      d = (lines[i + 5].c - top) / 5;
    if (
      d < 7 ||
      d > w / 25 ||
      lines
        .slice(i, i + 6)
        .some((b, k) => Math.abs(b.c - top - k * d) > d * 0.12)
    )
      continue;
    if (first && !page)
      header(
        im,
        top - 5 * d,
        d,
        out,
        labels
          .filter((l) => l.y < top)
          .map((l) => l.text)
          .join(" "),
      );
    first = false;
    row(
      im,
      page,
      top,
      d,
      out,
      labels.filter((l) => l.y > top - 7 * d && l.y < top + 6 * d),
    );
    i += 5;
  }
}
