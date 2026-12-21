import { memo, useId, useLayoutEffect, useRef } from "react";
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
      const home = palm + [115, 42, -20, -64][i];
      const near = neighbors.reduce<(typeof neighbors)[number] | undefined>(
        (best, n) =>
          n.j !== i && (!best || Math.abs(n.j - i) < Math.abs(best.j - i))
            ? n
            : best,
        undefined,
      );
      // Unused fingers curl alongside their nearest working neighbour.
      const tucked = near ? near.x + (near.j - i) * 74 : home;
      return {
        x: mix(home, Math.max(home - 33, Math.min(home + 33, tucked)), 0.62),
        y:
          [201, 204, 227, 245][i] +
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
      <linearGradient id={id + "arm"} x1="0" y1="0" x2=".04" y2="1">
        <stop stopColor="#ba8c75" />
        <stop offset=".46" stopColor="#dba98d" />
        <stop offset=".78" stopColor="#d29e83" />
        <stop offset="1" stopColor="#b9826c" />
      </linearGradient>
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

/*! Mesh adapted from the WebXR Input Profiles generic left hand,
 * https://github.com/immersive-web/webxr-input-profiles/tree/main/packages/assets/profiles/generic-hand
 * MIT License
 *
 * Copyright (c) 2019 Amazon
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is furnished
 * to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice (including the next
 * paragraph) shall be included in all copies or substantial portions of the
 * Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS
 * FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS
 * OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
 * WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF
 * OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
 */
const restJ: V[] = [
  [-60.045, -81.9207, 15.5625],
  [-57.0688, -70.417, 16.3523],
  [-50.4814, -51.4167, 19.2069],
  [-43.168, -17.9096, 23.633],
  [-31.1125, 21.9127, 27.9043],
  [-43.6366, -107.5859, 22.3819],
  [-41.3061, -95.9017, 23.1555],
  [-34.875, -70.3282, 26.4394],
  [-25.5792, -28.7075, 30.7949],
  [-16.3798, 28.9957, 31.6177],
  [-15.4163, -121.4215, 28.5608],
  [-13.7999, -109.3694, 27.5314],
  [-10.7542, -82.1293, 30.3027],
  [-6.388, -35.6604, 34.781],
  [-4.8548, 26.8799, 31.6177],
  [11.3111, -113.4312, 25.165],
  [12.5777, -101.9338, 24.5551],
  [13.908, -77.7682, 26.7737],
  [15.4367, -36.01, 30.0077],
  [1.3779, 19.5827, 31.8361],
  [69.7847, -35.6918, -11.588],
  [58.7986, -27.137, -6.3877],
  [36.8418, -3.2324, 3.0165],
  [19.9146, 20.0278, 18.1664],
  [-8.1139, 55.9862, 37.3242],
];
const vertexCount = 1360;
const packedHand =
  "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BQAoAAgABQAHAB0AAgAdABwAAgAJAAsALQALABkALQANABEADgARABIADgAZAAsAGgALAAwAGgASABoADgAaAAwADgBEAEUAGwBFACwAGwAbABQARAAUABUARAA4ADoARgA6AEcARgBIAEkASgBJAEMASgBLAEwATQBNAE4ASwBPAFAAUQBQAFIAUQAPABYAEwATABAADwBQAE8AHwBPAB4AHwArAEsATgBOACoAKwBTAFQAVQBUAFYAVQBXAFgAWQBYAFoAWQBYAFcAVgBXAFUAVgBbAFwAXQBdAF4AXwBgAGEAYgBhAGMAYgBkAGUAZgBlAGcAZgBoAGkAagBpAGsAagBsAG0AaABtAGkAaABuAG8AcABvAHEAcAByAHMAdABzAHUAdABwAHEAdABxAHIAdAB2AHcAeAB3AHkAeAB2AHoAdwB6AHsAdwB8AHMAfQBzAHIAfQB+AH8AgAB/AIEAgABvAG4AggBuAIMAggCEAIUAhgCFAIcAhgCEAIYAiACGAIkAiABpAIoAawCKAIsAawB1AIwAdACMAI0AdAB0AI0AcACNAI4AcABwAI4AbgCOAI8AbgCDAG4AkABuAI8AkABpAG0AigBtAJEAigCSAJMAlACTAJUAlACUAJYAkgCWAJcAkgCYAJkAmgCZAJsAmgCZAJwAmwCcAJ0AmwCeAJ8AoACfAKEAoACeAKAAmgCgAJgAmgCiAKMApACjAKUApACmAKQApwCkAKUApwCoAKkAqgCpAKsAqgCsAKoArQCqAKsArQCuAKwArwCsAK0ArwCwAK4AsQCuAK8AsQCyALMAogCzAKMAogCHAIUAoQCFAKAAoQCcAJkAiQCZAIgAiQCgAIUAmACFAIQAmACZAJgAiACYAIQAiAB2AHgAkgB4AJMAkgCSAJcAdgCXAHoAdgCBAH8AtAB/ALUAtABxALYAcgC2AH0AcgC3ALgAuQC4ALoAuQBvAIIAuwCCALwAuwBqAL0AaAC9AL4AaABsAGgAvwBoAL4AvwBxAG8AtgBvALsAtgC0ALUAtwC1ALgAtwDAAMEAwgDBAMMAwgDDAMQAwgDEAMUAwgC+AL0AwgC9AMAAwgDFAL8AwgC/AL4AwgC0ALYAgQC2ALsAgQC2ALQAfQC0ALcAfQB9ALcAfAC3ALkAfAC8AIAAuwCAAIEAuwDGAMcAxQDHAL8AxQDIAMAAyQDAAL0AyQDKAMsAzADLAM0AzADOAM8AygDPAMsAygDQANEA0gDRANMA0gDKAMwA1ADMANUA1ADKANQAzgDUANYAzgDRANAA1wDQANgA1wDZANoA2wDaANwA2wDdAN4A2QDeANoA2QDfAOAA4QDgAOIA4QDjANgA5ADYAOUA5ADmAOcA6ADnAOkA6ADqAOsA7ADrAO0A7ADqAOwA7gDsAO8A7gDoAPAA5gDwAOEA5gDhAPAA3wDwAPEA3wDyAPMA0gDzAPQA0gDSAPQA0AD0APUA0ADYANAA5QDQAPUA5QD2AOIA9wDiAPgA9wD5APoA+wD6APwA+wD7AP0A+QD9AP4A+QDnAP8A6QD/AAAB6QDNAMsAAQHLAAIBAQEDAQQBAQEEAc0AAQHzAAUB9AAFAQYB9AD0AAYB9QAGAQcB9QD1AAcB5QAHAQgB5QDlAAgB5AAIAQkB5ADLAM8AAgHPAAoBAgHtAOsAAAHrAOkAAAHvAPEA7gDxAPAA7gDpAOsA6ADrAOoA6ADwAOgA7gDoAOoA7gDZANsA+QDbAPoA+QD+AN0A+QDdANkA+QACAQsBAQELAQwBAQEBAQwBAwEMAQ0BAwEFAQ4BBgEOAQ8BBgEPARABBgEQAQcBBgEQAREBBwERAQgBBwERARIBCAESAQkBCAEKARMBAgETAQsBAgHjABQB2AAUAdcA2ADXABUB0QAVAfcA0QAWAfsAFwH7APwAFwEYAfIA0wDyANIA0wDUANUAGQHVABoBGQEbAdYAGQHWANQAGQEWARkBHAEZARoBHAEXARsBFgEbARkBFgEdAR4BHwEeARUBHwHgACAB4gAgAfgA4gD3ABUB9gAVAR4B9gDTANEA+ADRAPcA+AAYAdMAIAHTAPgAIAEVAdcAHwHXABQBHwEhASIBFwEiARsBFwHhAOIA5gDiAPYA5gD7ABYB/QAWARwB/QD/AOcAHQHnAB4BHQHmAPYA5wD2AB4B5wAjASQBJQEkASYBJQEjAScBJAEnASgBJAEpASoBKwEqASwBKwEtAS4BLwEuATABLwEtAS8BMQEvATIBMQEqASkBMwEpATQBMwE1ATMBNgEzATcBNgE4ATkBOgE5ATsBOgE6ATwBOAE8AT0BOAE+ASoBNQEqATMBNQE+AT8BKgE/ASwBKgE3AUABNgFAAUEBNgFCAUMBRAFDAUUBRAFGAUcBSAFHAUkBSAFEAUUBSgFFAUsBSgEwAS4BQQEuATYBQQEyAT8BMQE/AT4BMQE2AS4BNQEuAS0BNQE+ATUBMQE1AS0BMQEjASUBOAElATkBOAE9AScBOAEnASMBOAFMAU0BTgFNAU8BTgFQAVEBTAFRAU0BTAFSAVMBVAFTAVUBVAFWAVcBWAFXAVkBWAFaAVsBVgFbAVcBVgFPAVwBTgFcAV0BTgFCAUQBXgFEAV8BXgFgAUIBYQFCAV4BYQFiAWMBZAFjAWUBZAFiAWQBZgFkAWcBZgFmAWcBSAFnAWgBSAFIAWgBRgFoAWkBRgFKAWoBRAFqAV8BRAFrAWwBbQFsAW4BbQE0ASkBbQEpAW8BbQFwAXEBcgFxAXMBcgF0AXUBcAF1AXEBcAFyAXYBcAF2AXcBcAFwAXcBdAF3AXgBdAF5AXoBewF6AW4BewFvASkBfAEpASsBfAF6ATQBbgE0AW0BbgFvAX0BbQF9AWsBbQF8AX4BbwF+AX0BbwFsAX8BbgF/AXsBbgGAAV4BgQFeAV8BgQFhAV4BggFeAYABggGDAWQBhAFkAWUBhAGFAWcBgwFnAWQBgwGGAWgBhQFoAWcBhQGHAWkBhgFpAWgBhgGBAV8BiAFfAWoBiAF2ATwBdwE8AToBdwE7AXgBOgF4AXcBOgF6AXkBNwF5AUABNwF6ATcBNAE3ATMBNAGJAYoBiwGKAYwBiwGNAY4BiQGOAYoBiQGPAZABkQGQAZIBkQGPAZMBkAGTAZQBkAGVAZYBlwGWAZgBlwGZAZoBmwGaAZwBmwGZAZsBnQGbAZ4BnQGfAaABoQGgAaIBoQGjAaQBpQGkAaYBpQGnAaEBqAGhAakBqAGqAasBrAGrAa0BrAGtAa4BrAGuAa8BrAGwAZ8BpwGfAaEBpwGwAbEBnwGxAbIBnwGoAakBswGpAbQBswG1AbYBtwG2AbgBtwGaAagBnAGoAbMBnAGeAbEBnQGxAbABnQGoAZoBpwGaAZkBpwGwAacBnQGnAZkBnQGsAY8BqgGPAZEBqgGsAa8BjwGvAZMBjwG5AboBuwG6AbwBuwG9AaABsgGgAZ8BsgG+Aa0BvwGtAasBvwHAAcEBwgHBAcMBwgGuAa0BxAGtAb4BxAGpAcUBtAHFAcYBtAGhAaIBqQGiAcUBqQHHAcgByQHIAcoByQHJAcoBywHKAcwBywHJAc0BxwHNAc4BxwHPAdAB0QHQAdIB0QHTAdQB1QHUAdYB1QHVAdcB0wHXAdgB0wHZAdoB0wHaAdQB0wHbAdwB3QHcAd4B3QHfAeAB4QHgAeIB4QFQAUwB4wFMAeQB4wHlAeMB5gHjAeQB5gHnAegB6QHoAeoB6QHqAesB7AHrAe0B7AHuAeQBTgHkAUwBTgFdAe8BTgHvAe4BTgFdAfAB8QHwAfIB8QHzAfQBVgH0AVoBVgFYAfUBVgH1AfMBVgFSAfYBWAH2AfUBWAFUAfcBUgH3AfYBUgH4AfkB+gH5AfsB+gH7AfwB+gH8Af0B+gHfAeEB/gHhAf8B/gEAAv4BAQL+AQICAQIDAgQC3wEEAuAB3wEFAgYCBwIGAggCBwIJAgoCCwIKAgwCCwINAg4CCQIOAgoCCQIPAhACZwAQAmYAZwARAhICYAASAmEAYAATAhQCDwIUAhACDwJlABUCZwAVAhYCZwBnABYCDwIWAhECDwIPAhECEwIRAmAAEwJYABcCWgAXAhgCWgAZAhoCGwIaAhwCGwIbAl0AGQJdAB0CGQIeAh8CHAIfAhsCHAIUAhMCIAITAiECIAJiACECYAAhAhMCYABdABsCWwAbAh8CWwA3ADgAIgI4AEYAIgIXADQAMwAzABgAFwA+AD8AUgA/AFEAUgAzADcAGAA3ACICGABMADAALwAvAE0ATAAVABMAIgITABgAIgJFAEQARwBEAEYARwAiAkYAFQBGAEQAFQAjAiQCJQIkAiYCJQIkAmMAJgJjAGEAJgInAigCKQIoAioCKQIrAiwCLQIsAi4CLQIvAjACMQIwAjICMQIrAjMCNAIzAjUCNAI2AjcCOAI3AjkCOAI3AjYCOgI2AjsCOgI8Aj0CPgI9Aj8CPgI9AjwCQAI8AkECQAJAAkECQgJBAkMCQgIqAkQCRQJEAkYCRQJHAkgCSQJIAkoCSQJLAkwCRwJMAkgCRwJMAksCTQJLAk4CTQJPAlACUQJQAlICUQJTAlQCTwJUAlACTwIsAisCVQIrAjQCVQJWAlcCRgJXAkUCRgJYAgQAWQIEAAEAWQJaAlkCAABZAgEAAABbAlwCXQJcAl4CXQJfAmACYQJgAmICYQIAAFsCWgJbAl0CWgJjAmQCJABkAiUAJABlAmYCZwJmAmgCZwJcAmkCXgJpAmoCXgIdAmsCbAJrAm0CbAJuAm8CcAJvAnECcAJyAnMCYAJzAmICYAJ0AnUC7gF1AuQB7gF2AncCeAJ3AnkCeAJ6AuoBewLqAewBewJ8AukBegLpAeoBegJ9An4CfwJ+AoACfwKBAoIC8gGCAvEB8gH1AYMC8wGDAoQC8wGFAoYCZACGAmUAZACHAogCiQKIAooCiQKLAowChwKMAogChwKNAo4CiwKOAowCiwKPApACkQKQApICkQKTApQCkQKUApUCkQKRApUCjwKVApYCjwKXApgClgKYAo8ClgKZApUCmgKVApQCmgKbApYCmQKWApUCmQKcApcCmwKXApYCmwIjAJ0CIgCdAp4CIgBBAJ8CQwCfAkoAQwCgAqECIQChAiMAIQBCAEMAogJDAEkAogJqAmkCcgJpAnMCcgKjAqECSAChAkkASAChAqMCIwCjAp0CIwBZAKQCpQKkAlkAWgCkAloApgJaABgCpgIXAlgApwJYAFYApwKhAqACSQCgAqICSQCoAiIAqQIiAJ4CqQIgACIAqgIiAKgCqgKrAqUCMwKlAqQCMwIzAqQCNQKkAqYCNQIVAmUArAJlAIYCrAISAq0CYQCtAiYCYQCtAq4CJgKuAiUCJgISAhECrwIRAhYCrwKtAhICsAISAq8CsAKwArECrQKxAq4CrQIVArICFgKyAq8CFgKwAq8CswKvArICswKzArQCsAK0ArECsAK1ArYCsgK2ArMCsgK2ArcCswK3ArQCswK4Ag0CuQINAgkCuQK6ArsCvAK7Ar0CvAK+Ar8CwAK/AsECwALCAr4CwwK+AsACwwLEAsUCxgLFAscCxgLIAsICyQLCAsMCyQK8Ar0CygK9AssCygLMAs0CvgLNAr8CvgK+AsICzALCAs4CzALPAtACOQLQAjgCOQK8AtECugLRAtICugLKAtMCvALTAtECvAIwAtQCMgLUAtUCMgLWAtcC2ALXAtkC2ALYAtkC2gLZAtsC2gLRAtwC0gLcAt0C0gLTAt4C0QLeAtwC0QLfAuAC1QLgAjIC1QLgAt8C4QLfAuIC4QLjAl8A5AJfAOMCawLXAuUC2QLlAuYC2QLnAtsC5gLbAtkC5gLoAukC6gLpAusC6gLsAu0C7gLtAu8C7gLwAu8C8QLvAu0C8QLyAvMC9ALzAvUC9AJeAPYC9wL2AvgC9wL5AvoC5AL6AuMC5ALpAvkC6wL5AuQC6wLyAtwC+wLcAt4C+wLwAvwC7wL8Av0C7wL+Au4C/QLuAu8C/QL9Av8C/gL/AgAD/gL8AgED/QIBA/8C/QICA94BAwPeAdwBAwMEA9YBBQPWAdQBBQPIAccBBgPHAQcDBgPWAQQDCAMEAwkDCAMKAwsDAgMLA94BAgMMAw0DDgMNAw8DDgMQAxEDEgMRAxMDEgMUAxUDFgMVAxcDFgMWAwMCFAMDAt8BFAMYA8gBGQPIAQYDGQPQAc8BGgPPARsDGgMcA9ABHQPQARoDHQMeAx8DIAMfAyEDIAMaAxsDIgMbAyMDIgMdAxoDJAMaAyIDJAMPAyUDHgMlAx8DHgMNAyYDDwMmAyUDDwMnAyUDKAMlAyYDKAMSAxMDKQMTAyoDKQMTAysDKgMrAywDKgMRAy0DEwMtAysDEwMuAy8DMAMvAzEDMAP7AS8D/AEvAy4D/AEyA8oBGAPKAcgBGAPKATIDzAEyAzMDzAE0AzUDmgI1A5kCmgI2A5sCNQObApkCNQM3A5wCNgOcApsCNgOyAhUCOAMVAqwCOAOyAjgDtQI4AzkDtQI3AzYDOgM2AzsDOgM8Az0D1QE9A9cB1QHVAdYBPAPWAQgDPAN/Aj4DfQI+Az8DfQJAA0EDfwJBAz4DfwLFAkIDxwJCA0MDxwJEA0IDuQJCA8UCuQJFA0QDCQJEA7kCCQIJAgsCRQMLAkYDRQNHA0gDfQJIA34CfQJJA0oDSwNKA0wDSwNNA+sB6AHrAeoB6AHrAU4D7QFOA08D7QHtAU8DSQNPA0oDSQPsAe0BUAPtAUkDUAMAAgUCFAMFAhUDFAP+Af8BAgL/AVEDAgL+AQAC3wEAAhQD3wEFAgACBgIAAgECBgIHAlIDBQJSAxUDBQJTAz8DVAM/Az4DVANVA0MDVgNDA0IDVgNCA0QDVgNEA1cDVgNEA0UDVwNFA1gDVwNFA0YDWANGA1kDWANaA1sDUwNbAz8DUwNPAU0BXANNAV0DXANeA1UBXwNVAVMBXwNfA1MBYANTAVkBYANgA1kBYQNZAVcBYQNhA1cBYgNXAVsBYgNcA2MDTwFjA1wBTwFkA2UDuQFlA2YDuQG5AWYDugFmA2cDugFoA2kDagNpA2sDagNrA2wDagNsA20DagNsA24DbQNuA28DbQNuA3ADbwNwA3EDbwNyA3MDZANzA2UDZAPrAU0DTgNNA3QDTgMxAHUDdgN2Ay4AMQA1AHcDeAN4AzIANQAyAHgDeQN5AzYAMgA2AHkDegN6AzkANgB6A3sDOQB7AzsAOQB8A30DPAB9Az0APABBAEAAfgNAAH8DfgN9A4ADPQCAA2ECPQB+A4EDQQCBA58CQQCAA4IDYQKCA18CYQKDA4QDhQOEA3YChQOGA3MDhwNzA4gDhwOJA4QDZQOEA2YDZQN3AnYCiQN2AoQDiQN3AokDigOJA4YDigOJA2UDhgNlA3MDhgOLA4wDbgOMA3ADbgP7AfkBiwP5AYwDiwONA44DjwOOAzEDjwNpA40DawONA48DawNsA2sDkANrA48DkAOQA48DLwOPAzEDLwOQA4sDbAOLA24DbAMvA/sBkAP7AYsDkAORA4wBkgOMAYoBkgOSA4oBkwOKAY4BkwOSA5QDkQOUA5UDkQOTA5YDkgOWA5QDkgOXA5gDmQOYA5oDmQOXA5kDmwOZA5wDmwOdA54DnwOeA6ADnwOdA7YBngO2AZgBngOfA6EDnQOhA6IDnQO2AZ0DuAGdA6IDuAG2AbUBmAG1AZcBmAGfA6ADowOgA6QDowOlA6YDlQOmA5EDlQOjA6cDnwOnA6EDnwPAAaUBwQGlAaYBwQGjAagDpAGoA6kDpAGqA6sDnAOrA5sDnAOsA2QDuwFkA7kBuwFoA2oDrQNqA64DrQOuA2oDrwNqA20DrwNtA28DrwNvA7ADrwNvA3EDsANxA7EDsAOyA3IDrANyA2QDrANdA7MDgAGzA4IBgAG0A2sBtQNrAX0BtQO1A30BtgN9AX4BtgNxAbcDcwG3A7gDcwF1AbkDcQG5A7cDcQG6A2wBtANsAWsBtAN/AWwBuwNsAboDuwO1A7wDtAO8A70DtAO8A7UDvgO1A7YDvgNDAbgDRQG4A7cDRQFFAbcDSwG3A7kDSwG9A0kBtANJAboDtAO6A0kBuwNJAUcBuwO9A2YBSQFmAUgBSQG+A2MBvANjAWIBvAO8A2IBvQNiAWYBvQO/A6UAwAOlAKMAwAOnAKUAwQOlAL8DwQPCA6sAwwOrAKkAwwOtAKsAxAOrAMIDxAOvAK0AxQOtAMQDxQPFA8YDrwDGA7EArwDAA6MAxwOjALMAxwOkAcgDpgHIA8kDpgHIA6QBygOkAakDygOJAYsBlwOLAZgDlwOJAZcDjQGXA5sDjQHJA5YBpgGWAcEBpgHJA54DlgGeA5gBlgGgA8gDpAPIA8oDpAPIA6ADyQOgA54DyQPBAZYBwwGWAZUBwwGKAKIAiwCiAKQAiwCLAKQAywOkAKYAywOMAKgAjQCoAKoAjQCNAKoAjgCqAKwAjgCsAK4AjgCuAI8AjgCuALAAjwCwAJAAjwCRALIAigCyAKIAigCaAJsAtQCbALgAtQDBAJYAwwCWAJQAwwCUAJUAwwCVAMQAwwCbAJ0AuACdALoAuACfAJ4AfgCeAH8AfgCeAJoAfwCaALUAfwDMAwwBzQMMAQsBzQPOAw0BzAMNAQwBzAPPAw8B0AMPAQ4B0APRAxABzwMQAQ8BzwPSAxEB0QMRARAB0QPTAxIB0gMSAREB0gPNAwsB1AMLARMB1APbAd0BwALdAcMCwALAAsEC2wHBAtUD2wErAy0DugItA7sCugIsAysD0gIrA7oC0gLdAtYD0gLWAywD0gIqAywD1wMsA9YD1wPdAd4B2APeAQsD2APZA9oD2wPaA9wD2wPbA9wD3QPcA94D3QPdA94D3wPeA+AD3wPfA+AD4QPgA+ID4QPjA+QD5QPkA+YD5QPnA+MD6APjA+UD6APpA+oD6APqA+cD6APrA+wD7QPsA+4D7QPvA/AD8QPwA/ID8QPzA/QD9QP0A/YD9QP3A9wD+APcA9oD+AP5A94D9wPeA9wD9wP6A+AD+QPgA94D+QP7A+ID+gPiA+AD+gPkA+MD/APjA/0D/AP9A+MD/gPjA+cD/gP+A+cD/wPnA+oD/wPiA/sD6gP7A/8D6gPsAwAE7gMABAEE7gPwA+8DAgTvAwMEAgT0A/MDBATzAwUEBATzAwYEBQQGBAcEBQQIBAkECgQJBAsECgQMBCMCDQQjAiUCDQT4AwwE9wMMBA0E9wMNBCUCDgQlAq4CDgT3Aw0E+QMNBA4E+QP5Aw4E+gMOBA8E+gMOBK4CDwSuArECDwT6Aw8E+wMPBBAE+wMPBLECEASxArQCEAQgAyEDEQQhAxIEEQQRBBIE/QMSBPwD/QMTBBQEEQQUBCADEQT+AxME/QMTBBEE/QMVBLcCEwS3AhQEEwT/AxUE/gMVBBME/gO3AhUEtAIVBBAEtAL7AxAE/wMQBBUE/wP4AhYE9wIWBBcE9wIABBcEAQQXBBYEAQToAuoCGATqAhkEGAQYBBkEAwQZBAIEAwTtAuwCGgTsAhsEGgQaBBsEBQQbBAQEBQTxAu0CHATtAhoEHAQFBAcEGgQHBBwEGgT0AvUCHQT1Ah4EHQQJBAgEHwQIBCAEHwQfBCAE1gMgBNcD1gMhBCIEIwQiBCQEIwQlBHYDdQN1AyYEJQR+A38DJAR/AyMEJAQkBCcEfgMnBIEDfgMoBCkEKgQpBCsEKgQqBCsELAQrBC0ELAQsBC0ELgQtBC8ELgQuBC8EMAQvBDEEMAQyBDMENAQzBDUENAQsBHkDeAN4AyoELAQuBHoDeQN5AywELgQwBHsDegN6Ay4EMAQ0BH0DfAN8AzIENAQqBHgDdwN3AygEKgQpBDYEKwQ2BDcEKwQrBDcELQQ3BDgELQQtBDgELwQ4BDkELwQvBDkEMQQ5BDoEMQQzBDsENQQ7BDwENQQ9BFQAIQRUACIEIQQiBD4EJAQ+BCcEJAQ/BEAEQQRABEIEQQRDBEQEKQREBDYEKQQlBCYERQQmBEYERQTCAsgCzgLIAkcEzgJIBEkESgRJBEsESgRKBEsETARLBE0ETAROBE8EUARPBFEEUARQBFEEUgRRBFMEUgRSBFMEVARTBFUEVARWBFcEWARXBFkEWAQ4AkgENgJIBEoENgJMBDsCSgQ7AjYCSgQ+Ak4EPAJOBFAEPAJSBEECUARBAjwCUARUBEMCUgRDAkECUgRYBFkEKQJZBCcCKQJXAlYERQJWBFgERQJIBDgCWgQ4AtACWgTXAtYCWwTWAlwEWwQqAkUCKQJFAlgEKQLhAl0E4AJdBF4E4AJJAi8CRwIvAjECRwJRAlwETwJcBNYCTwJPAtYCUwLWAtgCUwJVAl8ELAJfBGAELAIsAmAELgJgBGEELgIxAjICXgQyAuACXgRdBE4CXgROAksCXgRgBGIEYQRiBGMEYQRkBFYCYgRWAkYCYgRfBGQEYARkBGIEYARIAkACSgJAAkICSgJMAj0CSAI9AkACSAJNAj8CTAI/Aj0CTAJQAjcCUgI3AjoCUgI3AlACOQJQAlQCOQJEAmMERgJjBGIERgKBAmUEggJlBGYEggLNAssCvwLLAr0CvwL0AfMBZwTzAYQCZwQ+BCIEUwAiBFQAUwBoBGkEawBpBGoAawDIAGoEwABqBMEAwAC/AMcAbADHAGsEbACWAGwElwBsBG0ElwBsAGsEbQBrBG4EbQDLA2gEiwBoBGsAiwBtAG4EkQBuBG8EkQBwBHEEkwBxBJUAkwCXAG0EegBtBHsAegByBHMEsgBzBLMAsgB5AHAEeABwBJMAeABpBMkAagDJAL0AagDEAHQExQB0BMYAxQAEAXUEzQB1BMwAzQD9AHYE/gB2BHcE/gDMAHUE1QB1BHgE1QB5BHoE1gB6BM4A1gB6BHsEzgB7BM8AzgB8BH0E+gB9BPwA+gD+AHcE3QB3BN4A3QDPAHsECgF7BH4ECgHcAHwE2wB8BPoA2wB+BH8ECgF/BBMBCgHVAHgEGgF4BIAEGgH8AH0EFwF9BCEBFwGABIEEGgGBBBwBGgEiAXkEGwF5BNYAGwEcAYEE/QCBBHYE/QCCBIMEOwGDBHgBOwE8AYQEPQGEBIUEPQF1AYYEuQOGBIcEuQNDAUIBiARCAWABiASJBIIEOQGCBDsBOQE9AYUEJwGFBCgBJwEmAYkEJQGJBDkBJQFcAYoEXQGKBPABXQGLBIwESgGMBGoBSgGNBI4EcwGOBHIBcwGDBI8EeAGPBHQBeAGOBJAEcgGQBHYBcgGPBIYEdAGGBHUBdAF2AZAEPAGQBIQEPAGLAYwBkQSMAZIEkQSuAZMErwGTBJQErwGrA5UEmwOVBI0BmwOWBJcEqgGXBKsBqgGvAZQEkwGUBJQBkwGYBJkEjgGZBJMDjgGSAZYEkQGWBKoBkQFyA7IDmgSyA5sEmgScBJ0EmAOdBJoDmAO/AasBngSrAZcEngTEAZ8ErgGfBJMErgEoAyYDoAQmA9kBoAQbA80BIwPNAaEEIwPPAc4BGwPOAc0BGwPLAaEEyQGhBM0ByQHRAaIEzwGiBM4BzwHHAc4BBwPOAaIEBwMmAw0D2QENA9oB2QHTAdgB2QHYAaAE2QGjBNUDEQPVAy0DEQPVA6ME2wGjBNwB2wGFA3YCpAR2AqUEpARLA6YESQOmBFADSQNGBEAEjgJABKcEjgJTAtgCqATYAtoCqASoBKkEUwKpBFQCUwI1BDwEqgQ8BKsEqgSsBEADgAJAA38CgALxAYICrQSCAq4ErQSvBLAEsQSTApECkgJFBEYEjQJGBI4CjQKQArIEkgKzBLQEsQSYApcChQKXAoYChQKsAoYCnAKGApcCnAK1BKoEtgSqBKsEtgTzArcE9QK3BLgE9QK5BLoEuwS6BB4EuwTzArwEtwS9BPwC8AK+BKMEEAOjBBEDEAMDA9wBvgTcAaMEvgS/BNoBDAPaAQ0DDAMFA9QBvwTUAdoBvwScAjcDrAI3AzgDrAI4AzcDOQM3AzoDOQNHA1sDwARbA8EEwARUAz4DwgQ+A0EDwgTBBFsDwwRbA1oDwwRdA00BswNNAVEBswOKBFwBxARcAWMDxASaBIgDcgOIA3MDcgOEA4MDZgODA2cDZgOKA4YDxQSGA4cDxQSmA5IEkQOSBIwBkQOZBMYEkwPGBJYDkwNjA4gBxASIAccExASHBMgEuQPIBEsBuQPJBI0EuAONBHMBuAOIBMkEQwHJBLgDQwHIBIsESwGLBEoBSwGRBJwEiwGcBJgDiwGVBJgEjQGYBI4BjQFvBHIEkQByBLIAkQDEAJUAdASVAHEEdATBAGoElgBqBGwElgDBArsC1QO7Ai0D1QPKBMsEzATLBM0EzATLBMoEuQTKBLoEuQT1ArgEHgS4BLsEHgQ2BGQANwRkAGYANwQ3BGYAOARmABACOAQ4BBACOQQQAhQCOQQ5BBQCOgQUAiACOgQ7BB4CPAQeAhwCPAS2BKsEzgSrBBoCzgSnAlYAPQRWAFQAPQRxAowCpwSMAo4CpwREBIUCNgSFAmQANgTPBEkEWgTPBNAESQSpBM8CVALPAjkCVAK/Ar0CwQK9ArsCwQLRBNIEkALSBLIEkAJEBEME0QRDBNIE0QTRBJgCRASYAoUCRASQAo8C0QSPApgC0QTTBE0E1ARNBEsE1ARJBNAESwTQBNQESwTVBFME1gRTBFEE1gRPBNcEUQTXBNYEUQTYBFUE1QRVBFME1QTZBCgC2gQoAicC2gTaBCcC2wQnAlkE2wTaBHkC2QR5AtwE2QTVBHsC2AR7At0E2ATWBHoC1QR6AnsC1QTXBHwC1gR8AnoC1gRXBN4EWQTeBNsEWQTbBHgC2gR4AnkC2gTQBIAC1ASAAn4C1ATUBH4C0wR+AkgD0wTeBN8E2wTfBHgC2wRnBIQC4ASEAuEE4ATiBMQC4wTEAsYC4wTPBKwE0ASsBIAC0ATJAuIEyALiBOMEyAIEAgMC5AQDAuUE5ATkBOUECQPlBAgDCQMOAg0C5gQNAucE5gTmBOcECgPnBAsDCgP8AegE/QHoBOkE/QEzAzID6gQyA+sE6gTrBC4D6gQuAzAD6gToBPwB6wT8AS4D6wQYA+gEMgPoBOsEMgPsBO0EPAPtBD0DPAM8AwgD7AQIA+UE7AQDAhYD5QQWA+wE5QTuBOcEuALnBA0CuALhBIQC7wSEAoMC7wToBBgD6QQYAxkD6QQWAxcD7AQXA+0E7ASaAuEENAPhBO8ENAPYAwsD7gQLA+cE7gTgBOEElALhBJoClAJHBMgC4wRJBEgEWgSUApMC4ASwBGYEZQTvAfAE7gHwBHQC7gHwBPEEdALxBPIEdALxBPAE8wTwBPQE8wTyBPUEdAL1BHUCdAL2BPcE+AT3BPkE+AT6BPsE/AT7BP0E/AT8BP0E/gT9BP8E/gTyBAAF9QQABQEF9QQCBfYEAwX2BPgEAwWvBAQFZgRmBLAErwRmBAUFggIFBa4EggItAqsCKwKrAjMCKwIGBQIFBwUCBQMFBwUBBQAF+gQABfsE+gQIBf4ECQX+BP8ECQWJAooC9gSKAvcE9gQKBQsFBgUGBQkFCgX7BPEE/QTxBPME/QTxBPsE8gT7BAAF8gQGBQsFiQILBQwFiQL5BPcEDQX3BIoCDQUOBQ8FZQIPBWYCZQImACcAWAInAAQAWAJnAmgCYwJoAmQCYwJBBEIEEAVCBBEFEAXOBBoCEgUaAhkCEgUSBRkCbAIZAh0CbAIPBTEAZgIxADAAZgIlACsAJwArACkAJwAcAB4AWwIeAFwCWwInACkABAApAAUABABiAj8AYQI/AD0AYQICABwAAAAcAFsCAAA8BBwCqwQcAhoCqwRmAjAAaAIwAEwAaAJRAHMCTwBzAmkCTwCAA30DEwV9AzQEEwVPAGkCHgBpAlwCHgAlAGQCKwBkAksAKwBdAF8AHQJfAGsCHQImBEIERgRCBEAERgRvAogCcQKIAowCcQI/AGICUQBiAnMCUQBMAEsAaAJLAGQCaALUAm0C1QJtAmsC1QLVAmsC3wJrAuMC3wL0At0C8gLdAtwC8gIUBRUFHQQVBRYFHQT6AuIC4wLiAt8C4wL7ArwE8gK8BPMC8gL/AuUCAAPlAhcFAAPlAv8C5gL/AgED5gLmAgED5wIBAxgF5wIPBQ4FEQUOBRAFEQUPBREFdQN1AzEADwUVBRQFGQUUBRoFGQXKBBoFugQaBRQFugTdAvQCFgX0Ah0EFgW6BBQFHgQUBR0EHgQmBHUDEQURBUIEJgQ0BDUEEwU1BKoEEwWCA4ADGwWAAxMFGwUbBRMFtQQTBaoEtQQcBacEPwSnBEAEPwT8Ar0EAQO9BBgFAQNwAnECHAVxAqcEHAUNBYoCbwKKAogCbwJbBBcF1wIXBeUC1wJcA10DgQFdA4ABgQGEAV4DgwFeA18DgwGDAV8DhQFfA2ADhQGFAWADhgFgA2EDhgGGAWEDhwFhA2IDhwFjA1wDiAFcA4EBiAG7AZUDrAOVA5QDrAOlA5UDvAGVA7sBvAGuA6EDrQOhA6cDrQOvA6IDrgOiA6EDrgO4AaIDsAOiA68DsAOxA7cBsAO3AbgBsAOyA5YDmwSWA8YEmwSUA5YDrAOWA7IDrAPAA08DvwNPA04DvwNOA3QDvwN0A8EDvwMIAgYCwwMGAsIDwwMGAgECwgMBAsQDwgMBAgICxAMCAsUDxAMCAlEDxQNRA8YDxQMdBUwDxwNMA0oDxwPHA0oDwANKA08DwAPNA1MDzANTA1QDzAPMA1QDzgNUA8IEzgPQA1UDzwNVA1YDzwNWA1cDzwNXA9EDzwNXA1gD0QNYA9ID0QNYA1kD0gNZA9MD0gPDBFoDHgVaA9QDHgXUA1oDzQNaA1MDzQOIAWoBxwRqAYwExwTHA7MAHQWzAHMEHQXUAxMBHgUTAX8EHgUdAxQEHAMUBLcCHAPvAV0BrQRdAfEBrQT0BB8F8wQfBSAF8wT9BPME/wTzBCAF/wQKBQkFIAUJBf8EIAUIBQkFBwUJBQYFBwVHAjECSwIxAl4ESwJeAF0AXABcAPYCXgDEAZoDnwSaA50EnwTEAb4BmgO+AZkDmgO/AZwDvgGcA5kDvgGeBKoDvwGqA5wDvwHFAcABxgHAAcIBxgGlAcABogHAAcUBogGgAaMBogGjAaUBogGjAaABqAOgAb0BqAO3ArYCHAO2AiEFHAMgAxQEJAMUBB0DJAPXAyIFKgMiBSkDKgPdAdgDwwLYA8kCwwLiBMkC7gTJAtgD7gS4AsQC7gTEAuIE7gTEArgCxQK4ArkCxQJfAF4A5AJeAOsC5AJeAPcC6wL3AuoC6wL3AhcE6gIXBBkE6gICBBkEAAQZBBcEAAQCBAAE8AMABOwD8APwA+wD8gPsA+sD8gNYAVkBUgFZAVMBUgGDAvUBIwX1AfYBIwXvBIMCJAWDAiMFJAUkBSUF7wQlBTQD7wQ1AzQDJgU0AyUFJgUmBTsDNQM7AzYDNQPSAdABIQXQARwDIQV1AicF5AEnBeYB5AF9Aj8DRwM/A1sDRwPfBKUEeAKlBHYCeAKKA9wEdwLcBHkCdwJ1AvUEJwX1BCgFJwX1BAEFKAUBBSkFKAUqBSkF+gQpBQEF+gRQA90E7AHdBHsC7AErBSoF/AQqBfoE/AQsBSsF/gQrBfwE/gQtBSwFCAUsBf4ECAUuBS0FBwUtBQgFBwUHBQMFLgUDBS8FLgUDBfgELwX4BDAFLwX4BPkEMAX5BDEFMAUxBfkEMgX5BA0FMgVvAm4CDQVuAjIFDQUpBCgEQwQoBDMFQwQ0BdIEMwXSBEMEMwXSBDQFsgSNAosCswSHArQEiwK0BLMEiwKvBAwFBAUMBQsFBAUKBSAFHwUfBTUFCgWtBPQE7wH0BPAE7wGtBK4E9ASuBB8F9AQ1BR8FBQUfBa4EBQU1BQQFCwULBQoFNQVmBAQFBQUEBTUFBQW0BIcCDAWHAokCDAUMBa8EtASvBLEEtASJAvYEBgX2BAIFBgUlAycDHwMnAyIFHwPXAyEDIgUhAx8DIgUhA9cDEgTXAyAEEgQSBCAE/AMgBAgE/AMKBOQDCATkA/wDCATkAwoE5gMKBDYF5gMOAw8DNwUPAx4DNwUgAyQDHgMkAzcFHgMWBR8E3QIfBNYD3QIVBQkEFgUJBB8EFgUJBBUFCwQVBRkFCwThA+ID6QPiA+oD6QP1AzgF8wM4BQYE8wM5BTYFCwQ2BQoECwQ6BTsFGgU7BRkFGgXMBDoFygQ6BRoFygQ7BTkFGQU5BQsEGQU8BT0FPgU9BT8FPgU+BT8FQAU/BUEFQAVABUEFQgVCBUEFQwVDBUEFRAVBBUUFRAVEBUUFRgVFBUcFRgVGBUcFSAVIBUcFSQVHBUoFSQVJBUoFSwVLBUoFTAVMBUoFTQVKBU4FTQVNBU4FTwX2AfcB+gH3AfgB+gH6Af0B9gH9ASMF9gH9AekEIwXpBCQFIwXiAeABjgPgATEDjgMEAjAD4AEwAzED4AEwAwQC6gQEAuQE6gQMAgoCUgMKAhUDUgMOAhcDCgIXAxUDCgIXAw4C7QQOAuYE7QSKA8UE5gHFBOUB5gHmAScFigMnBdwEigMnBSgF3AQoBdkE3AQoBSkF2QQpBSgC2QSkBKUEpgSlBFADpgTdBFAD3wRQA6UE3wTYBN0E3gTdBN8E3gRVBNgEVwTYBN4EVwRHA8AE6QHABOcB6QFIA0cDfAJHA+kBfALTBEgD1wRIA3wC1wRNBNMETwTTBNcETwQJAzMD5AQzA+oE5AQEA8wBCQPMATMDCQMKAz0D5gQ9A+0E5gQCA9cBCgPXAT0DCgPpBBkDJAUZAyUFJAUZAwYDJQUGAyYFJQUGAwcDJgUHAzsDJgUHA6IEOwOiBDoDOwM5AzoD0QE6A6IE0QHRAdIBOQPSAbUCOQO2ArUCIQW1AtIBIQUFA8sBBAPLAcwBBAOhBMsBvwTLAQUDvwQjA6EEDAOhBL8EDAMiAyMDDgMjAwwDDgMkAyIDNwUiAw4DNwUDA9gBAgPYAdcBAgO+BKAEAwOgBNgBAwOgBL4EKAO+BBADKAMSAycDEAMnAygDEAMiBScDKQMnAxIDKQNMBE0ETgRNBE8ETgQ7AkwEPgJMBE4EPgI+Aj8COwI/AjoCOwJSAjoCTQI6Aj8CTQJNAk4CUgJOAlECUgJcBFECXQRRAk4CXQRbBFwE4QJcBF0E4QLhAuICWwTiAhcFWwQAAxcF+gIXBeIC+gL+AgAD+QIAA/oC+QLuAv4C6QL+AvkC6QLuAukC7ALpAugC7AIYBBsE6AIbBOwC6AIbBBgEBAQYBAMEBATvA/QDAwT0AwQEAwT0A+8D9gPvA/ED9gNEAioCKwUqAioFKwVjBEQCLAVEAisFLAVhBGMELQVjBCwFLQUuAmEELgVhBC0FLgUuBS8FLgIvBS0CLgIvBTAFLQIwBasCLQIwBTEFqwIxBaUCqwIyBVkAMQVZAKUCMQVuAlcAMgVXAFkAMgVwAlUAbgJVAFcAbgIcBVMAcAJTAFUAcAI/BD4EHAU+BFMAHAVBBCcEPwQnBD4EPwQnBEEEgQNBBBAFgQMOBZ8CEAWfAoEDEAVlAkoADgVKAJ8CDgVKAGUCSABlAmcCSABIAGcCowJnAmMCowIkAJ0CYwKdAqMCYwImAJ4CJACeAp0CJACeAiYAqQImAFgCqQKoAqkCWQKpAlgCWQKqAqgCWgKoAlkCWgJaAl0CqgJdAiAAqgJdAl4CIABeAiEAIABeAmoCIQBqAqACIQByAqICagKiAqACagJgAkIAcgJCAKICcgJCAGACQABgAl8CQACCA38DXwJ/A0AAXwLOBKcCtgSnAj0EtgRsAm0CGAJtAqYCGAIwAi8CNAIvAlUCNAJUBFUEVgRVBFcEVgRDAlQEVwJUBFYEVwJCAkMCVgJDAlcCVgJKAkICZARCAlYCZARJAkoCXwRKAmQEXwQvAkkCVQJJAl8EVQI0AjUCMAI1AtQCMAJtAtQCpgLUAjUCpgIXAhIFGAISBWwCGAKnAs4EFwLOBBIFFwIhBLUEPQS1BLYEPQQjBBsFIQQbBbUEIQR/A4IDIwSCAxsFIwQpBSoFKAIqBSoCKAI=";
// Coordinate system: x along the strings toward the nut, y down the board,
// z toward the viewer. The strings lie in z=0. All bones share a single skin.
type V = [number, number, number];
type DigitPose = {
  i: number;
  x: number;
  tip: number;
  idle: number;
  bend: number;
  straight: number;
};
const plus = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V) => mul(a, 1 / (Math.hypot(...a) || 1));
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const lerpV = (a: V, b: V, t: number): V => plus(a, mul(sub(b, a), t));
const limits = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
// A right-handed frame: along the bone, lateral to it, and dorsal.
function frame(a: V, b: V, side: V) {
  const h = unit(sub(b, a));
  const n = unit(cross(side, h));
  return [unit(cross(h, n)), h, n];
}
const chainIds = [
  [18, 17, 16, 15],
  [13, 12, 11, 10],
  [8, 7, 6, 5],
  [3, 2, 1, 0],
  [22, 21, 20],
];
const restNext = restJ.map((_, i) =>
  i === 24 ? 13 : i % 5 === 0 && i < 20 ? i : i - 1,
);
restNext[23] = 22;
restNext[20] = 20;
function rig(fingers: DigitPose[], palm: number, thumb: number, wrap: number) {
  const out: V[] = Array(25);
  const wide = fingers[0].straight;
  // MCP joints describe an oblique, continuous knuckle row. A wide grip
  // spreads that row, but does not pin each knuckle to its own fingertip.
  const responsive = fingers.map((f, i) =>
    mix(palm + [93, 38, -17, -68][i], f.x, 0.23),
  );
  const roots: V[] = fingers.map((f, i) => [
    responsive[i] + [12, 18, 25, 14][i],
    [338, 354, 364, 363][i] + wide * 47,
    48 + 8 * i,
  ]);
  for (let i = 1; i < 4; i++)
    roots[i][0] = Math.min(roots[i][0], roots[i - 1][0] - 34);
  const wrist: V = [palm - 107, 346 + wide * 79, -141];
  out[24] = wrist;
  for (let i = 0; i < 4; i++) {
    const f = fingers[i],
      idx = chainIds[i],
      root = roots[i];
    const end: V = [f.x, f.tip, 6 + f.idle * 50 + f.bend * 88];
    const height = root[1] - end[1];
    const pip: V = [
      mix(end[0], root[0], 0.63) +
        [26, 26, 15, 5][i] * (1 - f.straight) +
        f.idle * (i === 0 ? 21 : 4),
      mix(
        end[1] + height * 0.54,
        Math.max(278, end[1] + height * 0.61),
        f.straight,
      ),
      mix(100 + f.idle * 23 + f.bend * 35, 32, f.straight),
    ];
    const dip: V = [
      mix(end[0], pip[0], 0.47) + (i === 0 ? 4 : 0),
      end[1] + (pip[1] - end[1]) * (0.24 + 0.18 * f.straight),
      mix(69 + f.idle * 18 + f.bend * 54, 24, f.straight),
    ];
    // The terminal bone points into the board, rather than along its face.
    out[idx[0]] = root;
    out[idx[1]] = pip;
    out[idx[2]] = dip;
    out[idx[3]] = end;
    out[idx[0] + 1] = plus(
      lerpV(wrist, root, [0.32, 0.31, 0.34, 0.38][i]),
      mul([1, 0, 0], (1.5 - i) * 10),
    );
  }
  // The thumb stays behind the neck unless explicitly called for on string 6.
  const tx = thumb,
    ty = mix(63, 94, wrap);
  out[23] = [palm + 38, 295, -128];
  out[22] = [tx - 23, 200, -125];
  out[21] = [tx - 8, 89, -88];
  out[20] = [tx, ty, mix(-59, 13, wrap)];
  return out;
}
let geom: ReturnType<typeof unpack> | undefined;
function unpack() {
  const raw = Uint8Array.from(atob(packedHand), (c) => c.charCodeAt(0));
  const view = new DataView(raw.buffer);
  const pos: V[] = [],
    dirs: V[] = [],
    joints: number[][] = [],
    weights: number[][] = [];
  let off = 0;
  for (let i = 0; i < vertexCount; i++) {
    pos.push(
      [0, 1, 2].map(() => {
        const n = view.getInt16(off, true) / 16;
        off += 2;
        return n;
      }) as V,
    );
    dirs.push([0, 1, 2].map(() => view.getInt8(off++) / 127) as V);
    joints.push([...raw.slice(off, off + 4)]);
    off += 4;
    weights.push([...raw.slice(off, off + 4)].map((k) => k / 255));
    off += 4;
  }
  const tri: number[] = [];
  for (; off < raw.length; off += 2) tri.push(view.getUint16(off, true));
  return { pos, dirs, joints, weights, tri };
}
// Local frames change with the pose; weighted positions and normals are shared
// across the knuckle and palm seams. No independent fingertip or joint sprites.
function deform(target: V[]) {
  const g = (geom ??= unpack());
  const mats = restJ.map((r, i) => {
    let a = i,
      b = restNext[i];
    if (a === b) {
      a = i + 1;
      b = i;
    }
    const isRoot = i >= 23 || [4, 9, 14, 19].includes(i);
    const restSide: V = [1, 0, 0];
    const side = isRoot ? unit(sub(target[18], target[3])) : restSide;
    const rf = frame(restJ[a], restJ[b], restSide),
      tf = frame(target[a], target[b], side);
    const stretch = limits(
      Math.hypot(...sub(target[b], target[a])) /
        Math.max(1, Math.hypot(...sub(restJ[b], restJ[a]))),
      2.2,
      6.0,
    );
    const width = isRoot ? 3.34 : 4.25;
    return { rf, tf, stretch, width };
  });
  return {
    tri: g.tri,
    points: g.pos.map((p, i) => {
      const v: V = [0, 0, 0],
        n: V = [0, 0, 0];
      for (let k = 0; k < 4; k++) {
        const w = g.weights[i][k];
        if (!w) continue;
        const j = g.joints[i][k],
          m = mats[j],
          d = sub(p, restJ[j]);
        for (let h = 0; h < 3; h++) {
          v[h] += target[j][h] * w;
          for (let c = 0; c < 3; c++) {
            v[h] +=
              dot(d, m.rf[c]) *
              m.tf[c][h] *
              (c === 1 ? m.stretch : m.width) *
              w;
            n[h] += dot(g.dirs[i], m.rf[c]) * m.tf[c][h] * w;
          }
        }
      }
      const norm = unit(n);
      const light = limits(
        0.32 + 0.64 * dot(norm, [-0.52, -0.55, 0.65]) + 0.12 * norm[2],
        0,
        1,
      );
      return { v, light };
    }),
  };
}
// Small software z-buffer, independent of WebGL/driver support. It paints the
// two sides of the neck correctly, including the thumb, at print/card sizes.
function paintHand(canvas: HTMLCanvasElement, target: V[], pixels: number) {
  const { tri, points } = deform(target);
  const xMin = Math.floor(Math.min(...points.map((p) => p.v[0]))) - 2,
    xMax = Math.ceil(Math.max(...points.map((p) => p.v[0]))) + 2;
  const yMin = Math.max(
      0,
      Math.floor(Math.min(...points.map((p) => p.v[1]))) - 2,
    ),
    yMax = Math.min(510, Math.ceil(Math.max(...points.map((p) => p.v[1]))) + 2);
  const width = Math.max(1, Math.ceil((xMax - xMin) * pixels)),
    height = Math.max(1, Math.ceil((yMax - yMin) * pixels));
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  canvas.width = width;
  canvas.height = height;
  canvas.style.left = `${(xMin / 860) * 100}%`;
  canvas.style.top = `${(yMin / 510) * 100}%`;
  canvas.style.width = `${(width / pixels / 860) * 100}%`;
  canvas.style.height = `${(height / pixels / 510) * 100}%`;
  const image = ctx.createImageData(width, height),
    depth = new Float32Array(width * height);
  depth.fill(-Infinity);
  const verts = points.map(({ v, light }) => [
    (v[0] - xMin) * pixels,
    (v[1] - yMin) * pixels,
    v[2],
    light,
  ]);
  for (let f = 0; f < tri.length; f += 3) {
    const a = verts[tri[f]],
      b = verts[tri[f + 1]],
      c = verts[tri[f + 2]];
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 0.001) continue;
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))),
      x1 = Math.min(width - 1, Math.ceil(Math.max(a[0], b[0], c[0]))),
      y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))),
      y1 = Math.min(height - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    const ux = (b[1] - c[1]) / area,
      uy = (c[0] - b[0]) / area,
      vx = (c[1] - a[1]) / area,
      vy = (a[0] - c[0]) / area;
    for (let y = y0; y <= y1; y++) {
      const yy = y + 0.5;
      for (let x = x0; x <= x1; x++) {
        const xx = x + 0.5;
        const u = ux * (xx - c[0]) + uy * (yy - c[1]);
        const v = vx * (xx - c[0]) + vy * (yy - c[1]);
        const t = 1 - u - v;
        if (u < 0 || v < 0 || t < 0) continue;
        const z = u * a[2] + v * b[2] + t * c[2],
          sy = yMin + yy / pixels;
        if (z < 0 && sy >= 61 && sy <= 301) continue;
        const i = y * width + x;
        if (z < depth[i]) continue;
        depth[i] = z;
        const l = u * a[3] + v * b[3] + t * c[3];
        const o = i * 4;
        image.data[o] = 145 + 101 * l;
        image.data[o + 1] = 91 + 116 * l;
        image.data[o + 2] = 77 + 107 * l;
        image.data[o + 3] = 255;
      }
    }
  }
  ctx.putImageData(image, 0, 0);
  // Paint tiny dorsal details on their own depth-tested regions; a nail on
  // a folded-away finger must not float in front of its neighbour.
  ctx.save();
  ctx.scale(pixels, pixels);
  ctx.translate(-xMin, -yMin);
  for (let i = 0; i < 5; i++) {
    const ids = chainIds[i],
      last = ids.length - 1,
      end = target[ids[last]],
      dip = target[ids[last - 1]],
      joint = target[ids[Math.max(0, last - 2)]];
    const w = [24, 27, 24, 18, 27][i];
    const isThumb = i === 4;
    const visible = (x: number, y: number, z: number, tol: number) => {
      const ix = Math.round((x - xMin) * pixels),
        iy = Math.round((y - yMin) * pixels);
      if (ix < 0 || iy < 0 || ix >= width || iy >= height) return false;
      const front = depth[iy * width + ix];
      return Number.isFinite(front) && Math.abs(front - z) < tol;
    };
    const angle = Math.atan2(dip[1] - end[1], dip[0] - end[0]) - Math.PI / 2;
    const nx = mix(end[0], dip[0], 0.34),
      ny = mix(end[1], dip[1], 0.34) + 3,
      nz = mix(end[2], dip[2], 0.34);
    if (visible(nx, ny, nz, isThumb ? 62 : 72)) {
      ctx.save();
      ctx.translate(nx, ny);
      ctx.rotate(angle);
      ctx.scale(w / 24, isThumb ? 0.76 : 0.65);
      ctx.beginPath();
      ctx.moveTo(-12, -8);
      ctx.bezierCurveTo(-10, -15, 8, -16, 12, -9);
      ctx.bezierCurveTo(16, 0, 12, 11, 8, 13);
      ctx.bezierCurveTo(-4, 18, -13, 12, -14, 7);
      ctx.quadraticCurveTo(-15, -2, -12, -8);
      const fill = ctx.createLinearGradient(-12, 0, 12, 5);
      fill.addColorStop(0, "#cc9a86");
      fill.addColorStop(0.46, "#eed0b8");
      fill.addColorStop(1, "#d5a58e");
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(147,91,79,.38)";
      ctx.stroke();
      ctx.restore();
    }
    if (!isThumb && visible(joint[0], joint[1], joint[2] + 17, 34)) {
      ctx.save();
      ctx.translate(joint[0], joint[1]);
      ctx.rotate(
        Math.atan2(joint[1] - dip[1], joint[0] - dip[0]) - Math.PI / 2,
      );
      ctx.strokeStyle = "rgba(125,77,65,.25)";
      ctx.lineWidth = 1.5;
      ctx.lineCap = "round";
      for (const d of [0, 4]) {
        ctx.beginPath();
        ctx.moveTo(-w * (d ? 0.27 : 0.41), d);
        ctx.quadraticCurveTo(0, d - 4, w * (d ? 0.17 : 0.36), d - 1);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  ctx.restore();
  // Feather just the cut edge of the wrist onto its forearm, not the fingers.
  const wrist = target[24];
  const seam = (wrist[0] - xMin) * pixels;
  const fade = ctx.createLinearGradient(
    seam - 85 * pixels,
    0,
    seam + 8 * pixels,
    0,
  );
  fade.addColorStop(0, "rgba(0,0,0,0)");
  fade.addColorStop(1, "#000");
  ctx.save();
  ctx.beginPath();
  ctx.rect(
    0,
    (wrist[1] - 47 - yMin) * pixels,
    Math.max(0, seam + 8 * pixels),
    97 * pixels,
  );
  ctx.clip();
  ctx.globalCompositeOperation = "destination-in";
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}
function ModelHand({
  fingers,
  palm,
  thumb,
  wrap,
  compact,
}: {
  fingers: DigitPose[];
  palm: number;
  thumb: number;
  wrap: number;
  compact: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    last = useRef("");
  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const scale = compact ? 1.15 : 1.65;
    const key = [
      palm,
      thumb,
      wrap,
      ...fingers.flatMap((f) => [f.x, f.tip, f.bend, f.idle, f.straight]),
      scale,
    ]
      .map((n) => Math.round(n * 50))
      .join(",");
    if (last.current === key) return;
    last.current = key;
    paintHand(canvas, rig(fingers, palm, thumb, wrap), scale);
  }, [fingers, palm, thumb, wrap, compact]);
  return (
    <>
      <g aria-hidden="true">
        {fingers.map((f) => (
          <g key={f.i} data-digit={digits[f.i]} />
        ))}
      </g>
      <foreignObject
        x="-860"
        y="0"
        width="2580"
        height="510"
        style={{ pointerEvents: "none" }}
      >
        <div
          style={{
            position: "relative",
            marginLeft: "33.333333%",
            width: "33.333333%",
            height: "100%",
          }}
        >
          <canvas
            ref={ref}
            aria-hidden="true"
            style={{ position: "absolute" }}
          />
        </div>
      </foreignObject>
    </>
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

    const idle = mix(prev ? 0 : 1, p ? 0 : 1, t);
    const straight = mix(
      (prev?.strings.length ?? 0) > 1 ? 1 : 0,
      (p?.strings.length ?? 0) > 1 ? 1 : 0,
      t,
    );
    return { i, x, tip, bend, straight, idle };
  });
  return (
    <svg
      className="hand-art"
      data-pose="skinned"
      viewBox="0 0 860 510"
      role="img"
      aria-label={`左手指法 ${shape.name}，6 到 1 弦 ${shape.frets}，${capo ? `变调夹 ${capo} 品` : "无变调夹"}`}
    >
      <Materials id={id} />
      <g clipPath={`url(#${id}crop)`}>
        <g
          transform={`translate(${palm + shift * 140} ${fingers[0].straight * 79})`}
        >
          <path
            d="M-1250 202 C-880 223 -535 242 -320 269 C-239 281 -186 291 -130 298 Q-100 304 -72 326 L-66 365 Q-93 389 -125 395 C-192 402 -252 410 -335 406 C-598 395 -887 371 -1250 358Z"
            fill={`url(#${id}arm)`}
          />
        </g>
        <Neck {...{ id, shift, capo, shape, compact, lit }} />
        <g transform={`translate(${shift * 140} 0)`}>
          <ModelHand {...{ fingers, palm, thumb, wrap, compact }} />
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
