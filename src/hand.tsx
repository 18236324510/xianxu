import { memo, useId } from "react";
import { digits, grip, held, type Grip, type Press } from "./fingering";

// Front view of a right-handed guitar. The nut is to the viewer's right,
// the sixth string is at the top and the back of the left hand faces us.
const y = (string: number) => 94 + (6 - string) * 35;
const wire = (fret: number) => 756 - fret * 140;
const palmOutline =
  "M-140 389Q-143 344 -103 343Q-24 308 84 321Q154 302 151 364C153 411 126 449 155 526H-90C-80 484 -131 463 -140 389Z";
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
    p && i !== 4 ? [contact(p, i) - (1.5 - i) * 74] : [],
  );
  const center = xs.reduce((a, b) => a + b, 0) / xs.length;
  const index = g.fingers[0];
  const pivot =
    index && index.strings.length > 1
      ? mix(center, contact(index, 0) - 125, 0.72)
      : center;
  const palm =
    Math.max(243, Math.min(580, pivot + g.shift * 140)) - g.shift * 140;
  return {
    palm,
    tips: g.fingers.map((p, i) =>
      p && !relaxed
        ? { x: contact(p, i), y: y(p.strings[0]) }
        : {
            x: palm + [151, 53, -53, -150, 72][i],
            y: [240, 238, 266, 285, 10][i],
          },
    ),
  };
}

function Materials({ id, palm }: { id: string; palm: number }) {
  const colors = {
    board: ["#321f19", "#6f4631", "#523021", "#603b2b", "#41261d", "#281916"],
    edge: ["#a06439", "#f6c585", "#b17342", "#77482d"],
    steel: ["#534640", "#fdf7df", "#b5ada2", "#78685a"],
    nut: ["#978069", "#fffbe0", "#ebd8b7", "#a68c74"],
    capo: ["#15201e", "#637166", "#26332d", "#131d18"],
    palm: ["#bd7556", "#eaa17a", "#f6bb90", "#f2b188", "#e0946c", "#bf7255"],
    skin: [
      "#bd7556",
      "#e69a77",
      "#fdbd90",
      "#ffcea1",
      "#fab488",
      "#e18e67",
      "#bc6952",
    ],
    nail: ["#f1a182", "#ffe0c1", "#f7c1a1", "#dc8a69"],
    knuckle: ["#ffc296", "#ffe6b7", "#ffcc98", "#ee9969"],
    sleeve: ["#112f2c", "#295249", "#446c5f", "#224a41", "#0f332e"],
  };
  return (
    <defs>
      <clipPath id={id + "crop"}>
        <rect x="-800" width="2460" height="510" />
      </clipPath>
      <linearGradient id={id + "blend"} x2="0" y2="1">
        <stop offset=".02" stopColor="white" />
        <stop offset=".2" stopColor="#494949" />
        <stop offset=".46" stopColor="black" />
      </linearGradient>
      <mask
        id={id + "soft"}
        maskUnits="userSpaceOnUse"
        x="-900"
        width="1900"
        height="510"
      >
        <rect x="-900" width="1900" height="510" fill="white" />
        <path
          d={palmOutline}
          transform={`translate(${palm} 0)`}
          fill={`url(#${id}blend)`}
        />
      </mask>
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

function Palm({ id, x }: { id: string; x: number }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <path
        d={palmOutline}
        fill={`url(#${id}palm)`}
        stroke="#b36b50"
        strokeWidth="3"
      />
      <path
        d="M134 385Q133 419 90 480Q127 449 134 385 M-128 389Q-107 458 -61 480Q-106 435 -128 389"
        fill="#9c432b"
        opacity=".21"
      />
      {[103, 37, -38, -105].map((x, i) => (
        <path
          key={i}
          d={`M${x - 19} 386q14 -25 33 -2 Q${x * 0.77} 415 ${x * 0.34 + 38} 489Q${x * 0.7 - 22} 409 ${x - 19} 386`}
          fill="#ffdcba"
          opacity=".13"
        />
      ))}
      <path
        d="M-108 487Q28 515 156 468L173 534H-112Z"
        fill={`url(#${id}sleeve)`}
        stroke="#133e34"
        strokeWidth="5"
      />
      <path
        d="M-105 495Q28 523 157 476"
        fill="none"
        stroke="#86ab98"
        strokeWidth="3"
        opacity=".7"
      />
    </g>
  );
}

// A tapered silhouette through the knuckle, first joint, distal joint and
// fingertip. The bend increases as a finger lifts away from the fretboard.
function Finger({
  id,
  i,
  base,
  x,
  tip,
  bend,
  straight,
}: {
  id: string;
  i: number;
  base: number;
  x: number;
  tip: number;
  bend: number;
  straight: number;
}) {
  const bottom = [352, 350, 365, 381][i];
  const w = [33, 34, 31, 27][i] + bend * 2;
  const len = bottom - tip;
  const arc =
    (1 - straight) * ((i < 2 ? 1 : -1) * (12 + bend * 12) + (base - x) * 0.08);
  const dip = x + (base - x) * 0.21 * (1 - 0.9 * straight) + arc * 0.64;
  const pip = x + (base - x) * 0.56 * (1 - 0.73 * straight) + arc;
  const a = tip + len * 0.29,
    b = tip + len * (0.59 + 0.12 * straight);
  const drift = (base - x) * 0.12 * (1 - 0.6 * straight);
  const edge = (side: number) => {
    const r = w * side;
    return `${x + r * 0.81} ${tip}
      C${x + r * 0.85} ${tip + len * 0.14} ${dip + r * 0.93 - drift} ${a - len * 0.09} ${dip + r * 0.93} ${a}
      S${pip + r - drift} ${b - len * 0.1} ${pip + r} ${b}
      S${base + r * 1.05} ${bottom - len * 0.13} ${base + r * 1.05} ${bottom}`;
  };
  const path = `M${edge(-1)} Q${base} ${bottom + 55} ${base + w * 1.05} ${bottom}
    C${base + w * 1.05} ${bottom - len * 0.13} ${pip + w + drift} ${b + len * 0.1} ${pip + w} ${b}
    S${dip + w * 0.93 + drift} ${a + len * 0.09} ${dip + w * 0.93} ${a}
    S${x + w * 0.85} ${tip + len * 0.14} ${x + w * 0.81} ${tip}
    C${x + w * 0.81} ${tip - w * 1.06} ${x - w * 0.81} ${tip - w * 1.06} ${x - w * 0.81} ${tip}Z`;
  const nailAngle = (Math.atan2(x - dip, a - tip) * 180) / Math.PI;
  return (
    <g data-digit={digits[i]}>
      <path
        d={path}
        fill="#743720"
        transform={`translate(${4 + bend * 8} ${6 + bend * 13})`}
        opacity=".38"
      />
      <path
        d={path}
        fill={`url(#${id}skin)`}
        stroke="#ad583d"
        strokeWidth="2.5"
      />
      <path
        d={`M${edge(-1)}`}
        fill="none"
        stroke="#743321"
        strokeWidth="2.4"
        opacity=".35"
      />
      {[
        [dip, a, 0.8],
        [pip, b, 1],
        [base, bottom, 1.12],
      ].map(([cx, cy, scale], j) => (
        <g
          key={j}
          transform={`translate(${cx} ${cy}) rotate(${nailAngle * 0.55}) scale(${(scale * w) / 32})`}
        >
          <ellipse
            rx="24"
            ry={Math.min(len * 0.09, 19)}
            fill={`url(#${id}knuckle)`}
            opacity=".29"
          />
          <path
            d="M-20 0 Q-2 6 18 -1 M-13 6 Q-4 9 9 6"
            fill="none"
            stroke="#ac5b3c"
            strokeWidth="2"
            opacity={j === 2 ? ".15" : ".46"}
            strokeLinecap="round"
          />
          <path
            d="M-17 -5 Q-6 -8 8 -6"
            fill="none"
            stroke="#ffddab"
            strokeWidth="3"
            opacity=".66"
            strokeLinecap="round"
          />
        </g>
      ))}
      <g
        transform={`translate(${x} ${tip}) rotate(${nailAngle}) scale(${w / 32} ${Math.min(0.98, len / 151)})`}
      >
        <path
          d="M-16 -10Q0 -20 16 -10Q22 5 15 21Q0 33 -15 21Q-21 3 -16 -10Z"
          fill={`url(#${id}nail)`}
          stroke="#ce7c5d"
          strokeWidth="2"
        />
        <path
          d="M-15 -8Q0 -17 15 -8M-10 -1Q-11 6 -8 13"
          stroke="#fff0db"
          opacity=".75"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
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
    const base = palm + [115, 37, -38, -105][i];
    const straight = mix(
      (prev?.strings.length ?? 0) > 1 ? 1 : 0,
      (p?.strings.length ?? 0) > 1 ? 1 : 0,
      t,
    );
    return { i, x, tip, base, bend, straight };
  });
  return (
    <svg
      className="hand-art"
      viewBox="0 0 860 510"
      role="img"
      aria-label={`左手指法 ${shape.name}，6 到 1 弦 ${shape.frets}，${capo ? `变调夹 ${capo} 品` : "无变调夹"}`}
    >
      <Materials id={id} palm={palm} />
      <g clipPath={`url(#${id}crop)`}>
        <g transform={`translate(${thumb + shift * 140} 23)`}>
          <path
            d="M-50 145Q-38 80 -34 54C-29 3 33 10 35 54L43 142Z"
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
          <Palm id={id} x={palm} />
          <g mask={`url(#${id}soft)`}>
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
