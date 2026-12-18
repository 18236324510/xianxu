import { Fragment, memo, useEffect, useMemo, useRef } from "react";
import {
  chordAt,
  shapes,
  sounded,
  tabMark,
  type Bar,
  type Song,
} from "./music";

const strings = [0, 1, 2, 3, 4, 5];
export function Diagram({
  chord,
  small = false,
  playing = [],
}: {
  chord: string;
  small?: boolean;
  playing?: number[];
}) {
  if (!Object.hasOwn(shapes, chord)) return null;
  const [frets, fingers] = shapes[chord];
  const numbers = [...frets].map(Number).filter((n) => n > 0);
  const start = Math.max(...numbers) > 4 ? Math.min(...numbers) : 1;
  const x = (i: number) => 25 + 26 * i;
  const y = (i: number) => 27 + 25 * i;
  return (
    <svg
      className={small ? "mini" : "diagram"}
      viewBox={small ? "0 2 178 132" : "0 2 180 153"}
      aria-label={`${chord} ${frets}`}
    >
      <g
        stroke={small ? "currentColor" : "#949c97"}
        strokeWidth={small ? 2.8 : 1}
      >
        {strings.map((i) => (
          <path
            key={i}
            d={`M${x(i)} 27v100`}
            strokeWidth={small ? 2.8 : 2 - i * 0.24}
          />
        ))}
        {[0, 1, 2, 3, 4].map((i) => (
          <path
            key={i}
            d={`M24 ${y(i)}h132`}
            strokeWidth={!i && start === 1 ? 5 : undefined}
            stroke={!i ? "currentColor" : undefined}
          />
        ))}
      </g>
      {playing.map((s) => (
        <path
          key={s}
          stroke="#e99537"
          strokeWidth="3"
          d={`M${x(6 - s)} 29v99`}
        />
      ))}
      {start > 1 && (
        <text x="1" y="45" fontSize="14">
          {start}
        </text>
      )}
      {strings.map((i) => {
        const f = frets[i],
          cy = y(+f - start + 0.5);
        return (
          <g key={i} textAnchor="middle" fill="currentColor">
            {f === "x" ? (
              <path
                d={`M${x(i) - 4} 8l8 8m0 -8l-8 8`}
                stroke="currentColor"
                strokeWidth={small ? 4 : 1.7}
              />
            ) : f === "0" ? (
              <circle
                cx={x(i)}
                cy="12"
                r="4.5"
                stroke="currentColor"
                fill="none"
                strokeWidth={small ? 3 : 1.45}
              />
            ) : (
              <>
                <circle
                  cx={x(i)}
                  cy={cy}
                  r={small ? 10.6 : 11.5}
                  fill={small ? "currentColor" : "var(--green)"}
                />
                {!small && (
                  <text
                    x={x(i)}
                    y={cy + 4.6}
                    fill="white"
                    fontSize="13"
                    fontWeight="700"
                  >
                    {fingers[i]}
                  </text>
                )}
              </>
            )}
            {!small && (
              <text x={x(i)} y="146" fontSize="11" fill="#747f78">
                {"EADGBE"[i]}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

const staff = 78,
  bottom = staff + 60,
  beam = bottom + 22;
const sy = (s: number) => staff + (s - 1) * 12;
function Measure({
  bar,
  index,
  width,
  tick,
  loop,
  last,
  numbers,
}: {
  bar: Bar;
  index: number;
  width: number;
  tick: number;
  loop: boolean;
  last: boolean;
  numbers: boolean;
}) {
  const x = (at: number) => width * (0.055 + (at * 0.92) / (bar.ticks ?? 16));
  const active = tick >= 0;
  const cursor = x(tick);
  const duration = (i: number) =>
    (bar.notes[i + 1]?.at ?? bar.ticks ?? 16) - bar.notes[i].at;
  const beamLength = (i: number) => (duration(i) === 3 ? 2 : duration(i));
  const group = (i: number) => Math.floor(bar.notes[i].at / 4);
  return (
    <g className="measure" data-bar={index + 1}>
      <rect
        className="wash"
        width={width}
        y="2"
        height={171}
        rx="7"
        fill={active ? "#e7f5ed" : loop ? "#f1f7f3" : "transparent"}
      />
      {strings.map((s) => (
        <path
          key={s}
          stroke="#566159"
          strokeWidth=".96"
          d={`M0 ${staff + s * 12}h${width}`}
        />
      ))}
      <text
        x="8"
        y="63"
        fill={active ? "var(--green)" : "#68766d"}
        fontSize="13"
        fontWeight="600"
      >
        {index + 1}
        {bar.uncertain ? " ?" : ""}
      </text>
      {bar.changes.map(([at, ch]) => {
        const xx = Math.min(
          width - 68,
          Math.max(
            x(at) + 4,
            19 + String(index + 1).length * 7 + (bar.uncertain ? 13 : 0),
          ),
        );
        return (
          <g
            key={at}
            color={
              active && chordAt(bar, tick) === ch ? "var(--green)" : "#263c34"
            }
          >
            <text
              x={xx + 20}
              y="20"
              textAnchor="middle"
              fontSize="18"
              fontWeight="700"
              fill="currentColor"
            >
              {ch}
            </text>
            <svg x={xx - 6} y="25" width="52" height="41">
              <Diagram chord={ch} small />
            </svg>
          </g>
        );
      })}
      <path
        d={`M0 ${staff}v60M${width} ${staff}v60`}
        stroke="#35433c"
        strokeWidth="1.3"
      />
      {last && (
        <path
          d={`M${width - 5} ${staff}v60`}
          stroke="#35433c"
          strokeWidth="3"
        />
      )}
      {active && (
        <g>
          <rect
            x={Math.min(width - 9, cursor) - 9}
            width="18"
            y="70"
            height="99"
            fill="#f4af55"
            opacity=".25"
            rx="4"
          />
          <path
            d={`M${cursor} 72v97M${cursor - 4} 68h8l-4 6z`}
            stroke="#db7b24"
            strokeWidth="1.8"
            fill="#db7b24"
          />
        </g>
      )}
      {!bar.notes.length && (
        <rect
          x={width * 0.5 - 7}
          y={staff + 12}
          width="14"
          height="6"
          fill="#333"
        />
      )}
      {bar.notes.map((hit, i) => {
        const xx = x(hit.at),
          len = duration(i);
        const chord = chordAt(bar, hit.at);
        const picks = sounded(hit, chord);
        const lowest = Math.max(...picks.map((p) => p[0]));
        const from = hit.sweep ? sy(Math.abs(hit.sweep)) : sy(lowest) + 5;
        const top = sy(hit.treble ?? 1);
        const play = active && Math.floor(tick) === hit.at;
        return (
          <g
            key={hit.at}
            fill="currentColor"
            color={play ? "#b6530e" : "#18251e"}
            stroke="currentColor"
          >
            {Number.isFinite(from) && len < 16 && (
              <path d={`M${xx} ${from}V${beam}`} strokeWidth="1.2" />
            )}
            {[3, 6, 12].includes(len) && (
              <circle cx={xx + 6} cy={beam - 8} r="1.3" />
            )}
            {len >= 8 && <circle cx={xx} cy={beam} r="3.5" fill="#fff" />}
            {len < 4 &&
              [2, 1].map((level) => {
                if (beamLength(i) > level) return null;
                const next =
                  i + 1 < bar.notes.length &&
                  group(i + 1) === group(i) &&
                  beamLength(i + 1) <= level;
                const prev =
                  i > 0 &&
                  group(i - 1) === group(i) &&
                  beamLength(i - 1) <= level;
                if (!next && prev) return null;
                const end = next
                  ? x(hit.at + len)
                  : xx + (hit.at % 4 >= 2 ? -9 : 9);
                return (
                  <path
                    key={level}
                    d={`M${xx} ${beam - (2 - level) * 5}H${end}`}
                    strokeWidth="3"
                  />
                );
              })}
            {hit.sweep ? (
              <path
                d={`M${xx} ${top}V${from} M${xx - 4} ${hit.sweep > 0 ? from - 9 : top + 9}l4 ${hit.sweep > 0 ? 9 : -9} 4 ${hit.sweep > 0 ? -9 : 9}`}
                strokeWidth="1.9"
                fill="none"
              />
            ) : (
              picks.map(([s, f]) => (
                <text
                  key={s}
                  aria-label={`${s} 弦 ${f} 品`}
                  x={xx}
                  y={sy(s) + 5}
                  fontSize="15.5"
                  fontWeight="650"
                  textAnchor="middle"
                  stroke={active ? "#e7f5ed" : "white"}
                  strokeWidth="4"
                  paintOrder="stroke"
                >
                  {tabMark(chord, s, f, numbers)}
                </text>
              ))
            )}
          </g>
        );
      })}
      {bar.voice?.map((v, i, all) => {
        const len = (all[i + 1]?.at ?? 16) - v.at;
        return (
          <g
            key={v.at}
            fill="#323b36"
            textAnchor="middle"
            fontSize="15"
            transform={`translate(${x(v.at)} 194)`}
          >
            <text>
              {v.n}
              {len === 3 ? "·" : ""}
            </text>
            {len < 4 && (
              <path
                d={`M-6 3h${all[i + 1] && Math.floor(v.at / 4) === Math.floor(all[i + 1].at / 4) ? x(v.at + len) - x(v.at) : 12}${len === 1 ? "M-6 6h12" : ""}`}
                stroke="currentColor"
              />
            )}
            {v.low && <circle cy={len === 1 ? 10 : len < 4 ? 7 : 4} r="1.25" />}
            <text
              y="32"
              fontSize="16"
              fill={
                tick >= v.at && tick < v.at + len ? "var(--green)" : undefined
              }
              fontWeight={tick >= v.at && tick < v.at + len ? 700 : 400}
            >
              {v.word}
            </text>
          </g>
        );
      })}
    </g>
  );
}

export const Line = memo(function Line({
  song,
  start,
  count,
  tick,
  a,
  b,
  numbers,
  onSeek,
  columns,
}: {
  song: Song;
  start: number;
  count: number;
  tick: number;
  a: number;
  b: number;
  numbers: boolean;
  onSeek?: (t: number) => void;
  columns: number;
}) {
  const bars = song.bars.slice(start, start + count);
  const view = columns === 1 ? 780 : columns === 3 ? 1090 : 980;
  const margin = 54,
    width = (view - margin - 6) / count;
  const hasVoice = bars.some((bar) => bar.voice?.length);
  return (
    <svg
      className={onSeek ? "line" : "print-line"}
      viewBox={`0 0 ${view} ${hasVoice ? 242 : 183}`}
      width={onSeek ? undefined : view}
      height={onSeek ? undefined : hasVoice ? 242 : 183}
      data-start={start}
      onClick={(event) => {
        if (!onSeek) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        const rel = Math.max(
          0,
          (((event.clientX - bounds.left) * view) / bounds.width - margin) /
            width,
        );
        if (rel >= bars.length) return;
        const slots = bars[Math.floor(rel)].ticks ?? 16;
        onSeek(
          (start + Math.floor(rel)) * 16 +
            Math.max(
              0,
              Math.min(
                slots - 1,
                Math.round((((rel % 1) - 0.055) * slots) / 0.92),
              ),
            ),
        );
      }}
    >
      {strings.map((s) => (
        <path
          key={s}
          stroke="#566159"
          strokeWidth=".96"
          d={`M1 ${staff + s * 12}h${margin - 1}`}
        />
      ))}
      <g
        fontFamily="Georgia, serif"
        fontWeight="bold"
        stroke="white"
        strokeWidth="5"
        paintOrder="stroke"
        textAnchor="middle"
        fill="#293830"
      >
        {["T", "A", "B"].map((c, i) => (
          <text key={c} x="13" y={staff + 16 + i * 18} fontSize="18">
            {c}
          </text>
        ))}
        {[0, 1].map((i) => (
          <text key={i} x="36" y={staff + 26 + i * 25} fontSize="28">
            4
          </text>
        ))}
      </g>
      {bars.map((bar, i) => (
        <g key={i} transform={`translate(${margin + i * width} 0)`}>
          <Measure
            bar={bar}
            index={start + i}
            width={width}
            tick={tick >= i * 16 && tick < (i + 1) * 16 ? tick - i * 16 : -1}
            loop={start + i >= a && start + i < b}
            last={start + i === song.bars.length - 1}
            numbers={numbers || song.kind === "旋律估计"}
          />
        </g>
      ))}
    </svg>
  );
});

export function Score({
  song,
  tick,
  a,
  b,
  numbers,
  columns,
  onSeek,
  follow,
}: {
  song: Song;
  tick: number;
  a: number;
  b: number;
  numbers: boolean;
  columns: number;
  onSeek: (t: number) => void;
  follow: boolean;
}) {
  const area = useRef<HTMLDivElement>(null);
  const lines = useMemo(
    () =>
      song.sections.flatMap(([at, label], i) => {
        const end = song.sections[i + 1]?.[0] ?? song.bars.length;
        const rows = [];
        for (let j = at; j < end; j += columns)
          rows.push({
            start: j,
            count: Math.min(columns, end - j),
            label: j === at ? label : "",
          });
        return rows;
      }),
    [song, columns],
  );
  const current = lines.findIndex(
    ({ start, count }) => tick >= start * 16 && tick < (start + count) * 16,
  );
  useEffect(() => {
    if (!follow || !area.current) return;
    const box = area.current;
    const row = box.querySelectorAll(".line")[current];
    if (!row) return;
    const r = row.getBoundingClientRect(),
      frame = box.getBoundingClientRect();
    if (
      r.bottom > frame.bottom - 5 ||
      r.top < frame.top + 2 ||
      lines[current].label
    )
      box.scrollTo({
        top:
          box.scrollTop + r.top - frame.top - (lines[current].label ? 50 : 18),
        behavior: "instant",
      });
  }, [lines, current, follow]);
  return (
    <div className="score" ref={area}>
      {lines.map(({ start, count, label }, i) => (
        <Fragment key={start}>
          {label && (
            <h3>
              <i />
              {label}
            </h3>
          )}
          <Line
            {...{ start, count, song, a, b, numbers, onSeek, columns }}
            tick={current === i ? tick - start * 16 : -1}
          />
        </Fragment>
      ))}
    </div>
  );
}
