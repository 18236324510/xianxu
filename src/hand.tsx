import { memo, useId } from "react";
import { digits, grip, held, type Grip, type Press } from "./fingering";

// Front view of a right-handed guitar. The nut is to the viewer's right,
// the sixth string is at the top and the back of the left hand faces us.
const y = (string: number) => 94 + (6 - string) * 35;
const wire = (fret: number) => 756 - fret * 140;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
function ease(t: number) {
  t = Math.min(1, Math.max(0, t));
  return t * t * (3 - 2 * t);
}
function contact(p: Press, i: number) {
  // One stable offset per finger keeps an anchor fixed even if the
  // neighbouring fingers change (e.g. the ring finger on C → F).
  return wire(p.fret) + (p.strings.length > 1 ? 54 : [105, 77, 49, 22, 66][i]);
}
function pose(g: Grip, relaxed = false) {
  const xs = g.fingers.flatMap((p, i) =>
    p && i !== 4 ? [contact(p, i) - [83, 30, -17, -62][i]] : [],
  );
  const center = xs.reduce((a, b) => a + b, 0) / (xs.length || 1);
  const index = g.fingers[0];
  const pivot =
    index && index.strings.length > 1
      ? mix(center, contact(index, 0) - 80, 0.72)
      : center;
  const palm =
    Math.max(230, Math.min(640, pivot + g.shift * 140)) - g.shift * 140;
  const neighbors = g.fingers.flatMap((p, j) =>
    p && j < 4 ? [{ j, x: contact(p, j), y: y(p.strings[0]) }] : [],
  );
  return {
    palm,
    tips: g.fingers.map((p, i) => {
      if (p && !relaxed) return { x: contact(p, i), y: y(p.strings[0]) };
      if (i === 4) return { x: palm + 56, y: 22 };
      const home = palm + [85, 34, -15, -66][i];
      const near = neighbors.reduce<(typeof neighbors)[number] | undefined>(
        (best, n) =>
          n.j !== i && (!best || Math.abs(n.j - i) < Math.abs(best.j - i))
            ? n
            : best,
        undefined,
      );
      // Unused fingers curl alongside their nearest working neighbour.
      const tucked = near ? near.x + (near.j - i) * 47 : home;
      return {
        x: mix(home, Math.max(home - 33, Math.min(home + 33, tucked)), 0.62),
        y:
          [227, 222, 238, 266][i] +
          Math.max(-12, Math.min(22, ((near?.y ?? 189) - 180) * 0.22)),
      };
    }),
  };
}

function Materials({ id }: { id: string }) {
  const colors = {
    board: ["#321f19", "#6f4631", "#523021", "#603b2b", "#41261d", "#281916"],
    edge: ["#a06439", "#f6c585", "#b17342", "#77482d"],
    steel: ["#534640", "#fdf7df", "#b5ada2", "#78685a"],
    nut: ["#978069", "#fffbe0", "#ebd8b7", "#a68c74"],
    capo: ["#15201e", "#637166", "#26332d", "#131d18"],
    palm: ["#996955", "#c58b6d", "#d8a080", "#c89175", "#ac745e"],
    skin: ["#ab7661", "#d09b7f", "#e1ac8e", "#e6b599", "#dfab8f", "#bf856e"],
    nail: ["#d2a28e", "#edccba", "#e6bca8", "#cb9985"],
    sleeve: ["#112f2c", "#295249", "#446c5f", "#224a41", "#0f332e"],
  };
  return (
    <defs>
      <clipPath id={id + "crop"}>
        <rect x="-800" width="2460" height="510" />
      </clipPath>
      <linearGradient id={id + "turn"} x1="0%" y1="0%" x2="22%" y2="100%">
        <stop stopColor="#824d43" stopOpacity=".28" />
        <stop offset=".24" stopColor="#f2caad" stopOpacity=".18" />
        <stop offset=".58" stopColor="#fff3da" stopOpacity=".12" />
        <stop offset=".85" stopColor="#eec1a5" stopOpacity=".18" />
        <stop offset="1" stopColor="#8f5d51" stopOpacity=".20" />
      </linearGradient>
      <radialGradient id={id + "round"} cx="35%" cy="35%" r="74%">
        <stop stopColor="#ffdbbd" stopOpacity=".73" />
        <stop offset=".49" stopColor="#eabb9e" stopOpacity=".30" />
        <stop offset=".79" stopColor="#b87863" stopOpacity=".32" />
        <stop offset="1" stopColor="#925c4a" stopOpacity=".62" />
      </radialGradient>
      {Object.entries(colors).map(([key, stops]) => {
        const vertical = ["board", "edge"].includes(key);
        return (
          <linearGradient
            key={key}
            id={id + key}
            x2={vertical ? 0 : 1}
            y2={vertical ? 1 : 0}
          >
            {stops.map((color, i) => (
              <stop key={i} offset={i / (stops.length - 1)} stopColor={color} />
            ))}
          </linearGradient>
        );
      })}
      <pattern
        id={id + "grain"}
        width="281"
        height="58"
        patternUnits="userSpaceOnUse"
      >
        <path
          d="M0 1q87 8 159 2T281 1 M0 11q130 7 210 1l71-1 M0 36c75 0 96 7 174 3l107-3 M0 50q78-5 153-2t128 2"
          fill="none"
          stroke="#1c0e0a"
          strokeWidth="1.6"
        />
        <path
          d="M21 19q64 4 142-2l-65 5z M113 30q55-6 146 0z M18 44l67-1 47 4z"
          fill="#f2b280"
        />
      </pattern>
      <pattern
        id={id + "wind"}
        width="4"
        height="8"
        patternUnits="userSpaceOnUse"
      >
        <path d="M3 0L1 8" stroke="#67370b" opacity=".44" />
      </pattern>
    </defs>
  );
}

function Neck({
  id,
  shift,
  capo,
  shape,
  compact,
  lit,
}: {
  id: string;
  shift: number;
  capo: number;
  shape: Grip;
  compact: boolean;
  lit: string;
}) {
  const paint = (key: string) => `url(#${id}${key})`;
  return (
    <>
      <rect
        x="-800"
        y="64"
        width="2460"
        height="249"
        rx="6"
        fill="#17352a"
        opacity=".14"
      />
      <rect x="-800" y="61" width="2460" height="240" fill={paint("edge")} />
      <rect x="-800" y="68" width="2460" height="222" fill={paint("board")} />
      <rect
        x="-800"
        y="68"
        width="2460"
        height="222"
        fill={paint("grain")}
        opacity=".25"
      />
      {Array.from({ length: 14 }, (_, f) => {
        const x = wire(f - shift);
        if (x < -800) return null;
        return (
          <g key={f}>
            <rect
              x={x - 6}
              y="68"
              width="13"
              height="222"
              fill="#28130f"
              opacity=".6"
            />
            <rect
              x={x - 5}
              y="68"
              width="10"
              height="222"
              rx="4"
              fill={paint("steel")}
            />
            {f > 0 && x + 70 <= 780 && x + 70 > 52 && (
              <>
                <text
                  x={x + 70}
                  y="30"
                  textAnchor="middle"
                  fontWeight="650"
                  fontSize={compact ? 34 : 26}
                  fill="#455d50"
                >
                  {f}
                </text>
                {[3, 5, 7, 9, 15].includes(f + capo) && (
                  <circle
                    cx={x + 70}
                    cy="181.5"
                    r="11"
                    fill="#f5e8c8"
                    opacity=".83"
                  />
                )}
              </>
            )}
          </g>
        );
      })}
      {!capo && (
        <g transform={`translate(${shift * 140} 0)`}>
          <path
            d="M761 63 Q802 64 821 39L1700 14V349L824 326Q811 300 761 300Z"
            fill="#643f2a"
            stroke="#3a251a"
            strokeWidth="4"
          />
          <path
            d="M761 67 Q805 68 826 46L1700 22V341L827 318Q810 296 761 296Z"
            fill={paint("board")}
            stroke="#ca955a"
            strokeWidth="3"
          />
          {[0, 1, 2].map((n) => (
            <g key={n} transform={`translate(${919 + 132 * n} 0)`}>
              {[78, 284].map((cy) => (
                <g key={cy}>
                  <rect
                    x="-11"
                    y={cy === 78 ? 17 : 284}
                    width="22"
                    height="59"
                    fill={paint("steel")}
                  />
                  <rect
                    x="-29"
                    y={cy === 78 ? 2 : 342}
                    width="58"
                    height="22"
                    rx="9"
                    fill={paint("steel")}
                    stroke="#5f4a38"
                    strokeWidth="2"
                  />
                  <circle
                    cy={cy}
                    r="25"
                    fill={paint("steel")}
                    stroke="#443726"
                    strokeWidth="4"
                  />
                  <circle
                    cy={cy}
                    r="12"
                    fill={paint("nut")}
                    stroke="#796147"
                    strokeWidth="5"
                  />
                </g>
              ))}
            </g>
          ))}
          <rect
            x="745"
            y="61"
            width="24"
            height="240"
            rx="4"
            fill={paint("nut")}
          />
        </g>
      )}
      {[6, 5, 4, 3, 2, 1].map((s) => {
        const h = 1.5 + s * 0.84,
          playing = lit.includes(String(s));
        const end = capo ? 1660 : 756 + 140 * shift;
        const d = `M-800 0H${end}l${163 + Math.min(6 - s, s - 1) * 132} ${(s > 3 ? 78 : 284) - y(s)}`;
        return (
          <g key={s} transform={`translate(0 ${y(s)})`}>
            <path
              d={d}
              transform="translate(0 4)"
              stroke="#261510"
              fill="none"
              strokeWidth={h + 1}
              opacity=".66"
            />
            <path
              d={d}
              fill="none"
              stroke={playing ? "#ffbb43" : s > 3 ? "#e2b676" : "#e2dcd0"}
              strokeWidth={playing ? h + 3 : h}
            />
            {s > 3 && (
              <rect
                x="-800"
                y={-h / 2}
                width={end + 800}
                height={h}
                fill={paint("wind")}
              />
            )}
            <path
              d={d}
              transform={`translate(0 ${-h * 0.28})`}
              fill="none"
              stroke="#fff7d6"
              opacity=".72"
            />
            <rect
              width="45"
              x="0"
              y="-17.5"
              height="35"
              fill={playing ? "#eead48" : "#261d19"}
            />
            <text
              x="22"
              y="9"
              fill={playing ? "#291804" : "#fff1d7"}
              fontWeight="600"
              textAnchor="middle"
              fontSize={compact ? 30 : 24}
            >
              {s}
            </text>
          </g>
        );
      })}
      {capo > 0 && (
        <g transform={`translate(${shift * 140} 0)`}>
          <rect
            x="762"
            y="49"
            width="40"
            height="281"
            rx="15"
            fill={paint("capo")}
            stroke="#17211b"
            strokeWidth="2"
          />
          <rect
            x="770"
            y="58"
            width="3"
            height="260"
            rx="2"
            fill="#b8ccc6"
            opacity=".46"
          />
          <circle cx="782" cy="308" r="8" fill={paint("steel")} />
        </g>
      )}
      <rect
        x="804"
        y="64"
        width="56"
        height="234"
        fill="#281e19"
        opacity=".95"
      />
      {[...shape.frets].map((f, i) => (
        <text
          key={i}
          x="832"
          y={y(6 - i) + 10}
          fontSize={compact ? 34 : 29}
          fill={f === "x" ? "#ffa789" : "#fcf4d5"}
          fontWeight="700"
          textAnchor="middle"
        >
          {f === "x" ? "×" : f === "0" ? "○" : "·"}
        </text>
      ))}
    </>
  );
}

// Seen from in front of the instrument, the wrist approaches from the body
// side. Most of the web of the hand is on the far side of the neck.
function Palm({ id, x }: { id: string; x: number }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <path
        d="M-272 533 C-239 473 -206 431 -182 398 C-159 365 -155 341 -148 313 C-135 263 -100 236 -57 231 C-8 222 31 220 64 238 C92 250 116 275 115 301 C113 327 93 346 63 361 C28 377 -1 390 -37 399 C-61 406 -86 411 -104 431 C-126 454 -143 493 -151 533Z"
        fill={`url(#${id}palm)`}
        stroke="#a06b55"
        strokeWidth="2.4"
      />
      <path
        d="M-166 397 C-120 353 -112 348 -72 339 C-41 333 4 333 51 306 C19 354 -18 370 -52 380 C-95 393 -118 380 -156 411Z"
        fill="#975f4e"
        opacity=".15"
      />
      <path
        d="M-180 429 Q-138 390 -110 386 M-158 424 Q-128 396 -110 394"
        fill="none"
        stroke="#a77662"
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity=".44"
      />
      <path
        d="M-233 447 Q-190 468 -129 483 L-147 542 H-288Z"
        fill={`url(#${id}sleeve)`}
        stroke="#244d42"
        strokeWidth="3"
      />
      <path
        d="M-235 454 Q-190 475 -133 490"
        fill="none"
        stroke="#759689"
        strokeWidth="2.5"
      />
    </g>
  );
}

// Build a tapered ribbon normal to its centreline. The proximal phalanx
// comes around the underside of the neck toward the viewer; the next two
// phalanges turn back towards the string. They overlap in projection, so
// the silhouette is not a straight line between the fingertip and palm.
type Point = { x: number; y: number };
function segment(a: Point, b: Point, wa: number, wb: number, bow: number) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    d = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / d,
    ny = dx / d;
  const point = (t: number, side: number) => {
    const w = mix(wa, wb, t) * (1 - 0.09 * Math.sin(Math.PI * t));
    const offset = 4 * t * (1 - t) * bow + side * w;
    return `${mix(a.x, b.x, t) + nx * offset} ${mix(a.y, b.y, t) + ny * offset}`;
  };
  return `M${point(0, 1)} Q${point(0.5, 1)} ${point(1, 1)} A${wb} ${wb} 0 0 0 ${point(1, -1)} Q${point(0.5, -1)} ${point(0, -1)} A${wa} ${wa} 0 0 0 ${point(0, 1)}Z`;
}

function Finger({
  id,
  i,
  base,
  x,
  tip,
  bend,
  straight,
  idle,
}: {
  id: string;
  i: number;
  base: number;
  x: number;
  tip: number;
  bend: number;
  straight: number;
  idle: number;
}) {
  const w = [26, 29, 27, 21][i];
  const root = { x: base, y: [319, 329, 340, 340][i] };
  const reach = root.y - tip;
  const folded = 1 - straight;
  const pip = {
    x: mix(x, base, 0.52) + folded * ([38, 51, 36, 20][i] + 4 * idle),
    y:
      mix(
        root.y + [2, -20, -14, -2][i] + idle * 17,
        Math.max(282, tip + reach * 0.86),
        straight,
      ) -
      bend * 15,
  };
  const dip = {
    x: mix(x, pip.x, 0.46) + folded * (15 + idle * 6),
    y:
      tip +
      (pip.y - tip) * (0.3 + straight * 0.1) -
      (idle * 8 + bend * 6) * folded,
  };
  const angle = (Math.atan2(dip.y - tip, dip.x - x) * 180) / Math.PI - 90;
  const rTip = w * 0.78,
    rDip = w * 0.96,
    rPip = w * 1.07;
  // Follow the tangent where the fingertip turns into the middle segment.
  // Keeping the longer shaft continuous avoids a seam between two capsules.
  const u = (p: Point, q: Point) => {
    const d = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    return { x: (q.y - p.y) / d, y: (p.x - q.x) / d };
  };
  const at = (p: Point, n: Point, s: number) =>
    `${p.x + n.x * s} ${p.y + n.y * s}`;
  const end = { x, y: tip },
    n0 = u(end, dip),
    n1 = u(end, pip),
    n2 = u(dip, pip);
  const face = `M${at(end, n0, -rTip)} Q${at(dip, n1, -rDip * 0.94)} ${at(dip, n1, -rDip)} C${at({ x: mix(dip.x, pip.x, 0.28), y: mix(dip.y, pip.y, 0.28) }, n1, -w * 0.92)} ${at({ x: mix(dip.x, pip.x, 0.78), y: mix(dip.y, pip.y, 0.78) }, n2, -w * 0.96)} ${at(pip, n2, -rPip)} A${rPip} ${rPip} 0 0 0 ${at(pip, n2, rPip)} Q${at(dip, n1, rDip * 0.98)} ${at(dip, n1, rDip)} Q${at({ x: mix(x, dip.x, 0.32), y: mix(tip, dip.y, 0.32) }, n0, rTip * 0.98)} ${at(end, n0, rTip)} A${rTip} ${rTip} 0 0 0 ${at(end, n0, -rTip)}Z`;
  return (
    <g data-digit={digits[i]}>
      <path
        d={segment(root, pip, w * 1.12, rPip, 8)}
        fill={`url(#${id}palm)`}
      />
      <path
        d={face}
        transform={`translate(${3 + bend * 4} ${4 + bend * 4})`}
        fill="#563a31"
        opacity=".20"
      />
      <path
        d={face}
        fill={`url(#${id}skin)`}
        stroke="#a06a55"
        strokeWidth="2.1"
      />
      <path d={face} fill={`url(#${id}turn)`} />
      <path d={face} fill={`url(#${id}round)`} opacity=".72" />
      <path
        d={`M${at(end, n0, -rTip * 0.72)} Q${at(dip, n1, -rDip * 0.88)} ${at(dip, n1, -rDip * 0.77)} T${at(pip, n2, -rPip * 0.7)} Q${at(dip, n1, -rDip * 0.42)} ${at(dip, n1, -rDip * 0.7)}Z`}
        fill="#8b5140"
        opacity=".18"
      />
      <path
        d={`M${at(dip, n1, w * 0.4)} Q${at({ x: mix(dip.x, pip.x, 0.58), y: mix(dip.y, pip.y, 0.58) }, n2, w * 0.63)} ${at(pip, n2, w * 0.45)}`}
        stroke="#f6d3b5"
        opacity=".42"
        fill="none"
        strokeWidth={w * 0.17}
        strokeLinecap="round"
      />
      <g
        transform={`translate(${pip.x} ${pip.y - 2}) rotate(${angle * 0.55 - 9}) scale(${w / 25})`}
      >
        <path
          d="M-17 -4 C-8 -8 3 -8 13 -5 M-12 0 Q-2 -3 7 -1"
          fill="none"
          stroke="#9b6c5a"
          opacity=".44"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          d="M-13 -9 Q-2 -13 8 -10"
          fill="none"
          stroke="#f4cead"
          opacity=".56"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </g>
      <g
        transform={`translate(${dip.x} ${dip.y}) rotate(${angle}) scale(${w / 26})`}
      >
        <path
          d="M-15 2 Q-3 -2 10 0 M-9 6 Q-1 4 5 5"
          fill="none"
          stroke="#986a57"
          opacity=".4"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </g>
      <g
        transform={`translate(${x} ${tip + 2}) rotate(${angle}) scale(${w / 25} ${0.52 + 0.29 * idle + 0.22 * straight})`}
      >
        <path
          d="M-13 -8 C-8 -15 7 -15 13 -9 Q16 0 12 10 Q0 18 -12 10 Q-15 3 -13 -8Z"
          fill={`url(#${id}nail)`}
          stroke="#b88570"
          strokeWidth="1.4"
        />
        <path
          d="M-10 -8 Q0 -12 10 -8"
          stroke="#f9e0c9"
          fill="none"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </g>
    </g>
  );
}

export const HandView = memo(function HandView({
  from = "",
  to,
  progress = 1,
  capo,
  compact = false,
  lit = "",
}: {
  from?: string;
  to: string;
  progress?: number;
  capo: number;
  compact?: boolean;
  lit?: string;
}) {
  const id = useId();
  const target = grip(to),
    source = grip(from);
  if (!target || (from && !source)) return null;
  const end = pose(target);
  const start = source ? pose(source) : pose(target, true);
  const t = ease((progress - 0.16) / 0.68);
  const shift = mix(source?.shift ?? target.shift, target.shift, t);
  const palm = mix(start.palm, end.palm, t);
  const moving = progress > 0 && progress < 1;
  const shape = progress < 0.5 && source ? source : target;
  const thumb = mix(start.tips[4].x, end.tips[4].x, t);
  const wrap = mix(source?.fingers[4] ? 1 : 0, target.fingers[4] ? 1 : 0, t);
  const fingers = target.fingers.slice(0, 4).map((p, i) => {
    const prev = source?.fingers[i];
    const fixed = held(prev, p);
    const bend = fixed
      ? 0
      : prev || p
        ? ease(progress / 0.24) * ease((1 - progress) / 0.24)
        : 0;
    const x = mix(start.tips[i].x, end.tips[i].x, t);
    const tip = mix(start.tips[i].y, end.tips[i].y, t) - bend * 39;
    const base = palm + [81, 33, -16, -64][i];
    const idle = mix(prev ? 0 : 1, p ? 0 : 1, t);
    const straight = mix(
      (prev?.strings.length ?? 0) > 1 ? 1 : 0,
      (p?.strings.length ?? 0) > 1 ? 1 : 0,
      t,
    );
    return { i, x, tip, base, bend, straight, idle };
  });
  return (
    <svg
      className="hand-art"
      data-pose="arched"
      viewBox="0 0 860 510"
      role="img"
      aria-label={`左手指法 ${shape.name}，6 到 1 弦 ${shape.frets}，${capo ? `变调夹 ${capo} 品` : "无变调夹"}`}
    >
      <Materials id={id} />
      <g clipPath={`url(#${id}crop)`}>
        <Palm id={id} x={palm + shift * 140} />
        <g transform={`translate(${thumb + shift * 140} 26)`}>
          <path
            d="M-62 108Q-53 72 -43 51C-34 31 -15 21 7 20C26 18 39 30 37 45Q34 63 21 82L20 109Z"
            fill={`url(#${id}skin)`}
            stroke="#ab553c"
            strokeWidth="3"
          />
        </g>
        <Neck {...{ id, shift, capo, shape, compact, lit }} />
        <g transform={`translate(${shift * 140} 0)`}>
          {wrap > 0 && (
            <g
              transform={`translate(${thumb} ${-20 * (1 - wrap)})`}
              opacity={wrap}
            >
              <path
                d="M-33 64 Q-31 39 0 41 Q36 41 30 94C28 129 -28 133 -32 94Z"
                fill={`url(#${id}skin)`}
                stroke="#ab553c"
                strokeWidth="3"
              />
              <path
                d="M-20 60q18 -8 39 0m-32 -7q13 -5 24 0"
                stroke="#b6644a"
                fill="none"
                strokeWidth="2"
              />
            </g>
          )}
          <g>
            {fingers
              .sort((a, b) => a.tip - b.tip)
              .map((f) => (
                <Finger key={f.i} id={id} {...f} />
              ))}
          </g>
          {shape.fingers.map((p, i) => {
            if (!p) return null;
            const fixed = held(source?.fingers[i], target.fingers[i]);
            const ghost = moving && !fixed;
            const ink = fixed && from !== to ? "#a45609" : "#086146";
            const x = contact(p, i);
            if (ghost && (x + shift * 140 < 63 || x + shift * 140 > 744))
              return null;
            const first = y(p.strings[0]),
              last = y(p.strings.at(-1)!);
            const r = compact ? 16.5 : 15;
            return (
              <g
                key={i}
                transform={`translate(${x} 0)`}
                data-press={digits[i]}
                data-held={fixed}
                data-fret={p.fret}
              >
                {first !== last && (
                  <path
                    d={`M0 ${first}V${last}`}
                    stroke={ink}
                    strokeWidth="25"
                    opacity=".57"
                    strokeLinecap="round"
                  />
                )}
                {p.strings.map((s) => (
                  <g key={s} data-string={s} transform={`translate(0 ${y(s)})`}>
                    <circle
                      r={r}
                      fill={ghost ? "#fff8e9" : ink}
                      stroke={ghost ? ink : "white"}
                      strokeWidth="2.6"
                      strokeDasharray={ghost ? "5 3" : undefined}
                    />
                    <text
                      y={compact ? 10 : 8}
                      textAnchor="middle"
                      fontSize={compact ? 29 : 23}
                      fontWeight="700"
                      fill={ghost ? ink : "white"}
                    >
                      {digits[i]}
                    </text>
                  </g>
                ))}
              </g>
            );
          })}
        </g>
      </g>
    </svg>
  );
});
