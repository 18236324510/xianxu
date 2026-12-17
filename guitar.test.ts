import test from "node:test";
import assert from "node:assert/strict";
import { analyze, pitch, rate } from "./analyze";
import { example, mixedExample } from "./fixtures";
import {
  arrange,
  chordAt,
  hz,
  lesson,
  root,
  shapes,
  sounded,
  tabMark,
  tuning,
  type Bar,
} from "./music";
import { paginate } from "./pages";

test("estimates independent 96 BPM chords without supplied metadata", () => {
  const song = analyze(example());
  assert.ok(Math.abs(song.bpm - 96) < 0.2);
  assert.equal(song.key, "C");
  const chords = song.bars.map((b) => b.changes[0][1]);
  assert.deepEqual(
    chords.map((c) => [(root(c) + song.capo) % 12, c.endsWith("m")]),
    [
      [0, false],
      [7, false],
      [9, true],
      [5, false],
    ],
  );
  assert.deepEqual(
    analyze(example(), { capo: 0, bpm: 96 }).bars.map((b) => b.changes),
    ["C", "G", "Am", "F"].map((c) => [[0, c]]),
  );
});
test("mixed strokes and plucks follow the recording, including rests, dyads and offbeats", () => {
  const { pcm, bpm, events } = mixedExample();
  const song = analyze(pcm);
  assert.ok(Math.abs(song.bpm - bpm) < 0.25);
  assert.equal(song.capo, 0);
  assert.deepEqual(
    song.bars.map((b) => b.changes),
    ["A", "E", "D", "A", "E", "A"].map((c) => [[0, c]]),
  );
  const hits = song.bars.flatMap((bar, i) =>
    bar.notes.map((hit) => ({
      tick: i * 16 + hit.at,
      pitches: sounded(hit, chordAt(bar, hit.at)).map(
        ([s, f]) => tuning[6 - s] + f,
      ),
      sweep: hit.sweep,
    })),
  );
  assert.deepEqual(
    hits.map((h) => h.tick),
    events.map(([t]) => t),
  );
  let direction = 0;
  hits.forEach(({ pitches, sweep }, i) => {
    const expected = events[i][1];
    assert.equal(!!sweep, expected.length >= 3);
    if (sweep && Math.sign(sweep) === Math.sign(expected[1] - expected[0]))
      direction++;
    assert.deepEqual(
      pitches.sort((a, b) => a - b),
      expected.slice().sort((a, b) => a - b),
    );
  });
  assert.ok(direction >= 24);
  assert.deepEqual(
    song.sections.map((s) => s[0]),
    [0, 2],
  );
});

test("a held chord does not become a pattern; no notes on white noise or a silent gap", () => {
  const opts = { bpm: 60, offset: 0, capo: 0 };
  const held = Float32Array.from(
    { length: rate * 8 },
    (_, i) =>
      [110, 138.59, 164.81, 220, 277.18].reduce(
        (x, f) => x + 0.1 * Math.sin((2 * Math.PI * f * i) / rate),
        0,
      ) * Math.exp((-i / rate) * 0.2),
  );
  const song = analyze(held, opts);
  assert.equal(song.bars.flatMap((b) => b.notes).length, 1);
  assert.ok(song.bars[0].uncertain);
  const gap = example();
  gap.fill(0, Math.round(rate * 2.5), rate * 5);
  assert.deepEqual(analyze(gap, { ...opts, bpm: 96 }).bars[1].notes, []);
  let seed = 10;
  const noise = Float32Array.from(
    { length: rate * 5 },
    () => (seed = (Math.imul(seed, 1664525) + 1013904223) | 0) / 2 ** 32,
  );
  assert.throws(() => analyze(noise, opts), /清晰的起音/);
});

test("a chord mark is specific to the current string and fret, not the pitch name", () => {
  const d = lesson.bars[3];
  const picks = d.notes.flatMap((hit) => sounded(hit, "D"));
  assert.deepEqual(
    picks.map(([s, f]) => tabMark("D", s, f, true)),
    ["0", "2", "3", "2", "2", "2", "3", "2"],
  );
  assert.deepEqual(
    picks.map(([s, f]) => tabMark("D", s, f, false)),
    Array(8).fill("×"),
  );
  const bar: Bar = {
    changes: [
      [0, "D"],
      [8, "Dsus4"],
    ],
    notes: [
      {
        at: 4,
        picks: [
          [1, 2],
          [2, 0],
        ],
      },
      {
        at: 8,
        picks: [
          [1, 2],
          [2, 3],
        ],
      },
    ],
  };
  assert.deepEqual(
    bar.notes.map((n) =>
      n.picks.map(([s, f]) => tabMark(chordAt(bar, n.at), s, f, false)),
    ),
    [
      ["×", "0"],
      ["2", "×"],
    ],
  );
  assert.equal(tabMark("D", 5, 5, false), "5"); // Same sounding D as string 4 open, muted here.
  assert.equal(tabMark("D", 4, 12, false), "12");
  assert.equal(tabMark("", 1, 0, false), "0");
  assert.equal(tabMark("unknown", 1, 0, false), "0");
});

test("monophonic transcription recovers strings, pitches and onset grid", () => {
  const song = analyze(example(true), { melody: true });
  assert.ok(Math.abs(song.bpm - 120) < 0.4);
  const hits = song.bars.flatMap((bar) => bar.notes);
  assert.deepEqual(
    hits.map((n) => n.at),
    [0, 4, 8, 12, 0, 4, 8, 12],
  );
  assert.deepEqual(
    hits.map((n) => n.picks[0]),
    [
      [6, 0],
      [5, 0],
      [4, 0],
      [3, 0],
      [2, 0],
      [1, 0],
      [1, 3],
      [1, 5],
    ],
  );
});
test("no fabricated notes on silent, short or invalid input", () => {
  assert.throws(() => analyze(new Float32Array(rate * 2)), /音量/);
  assert.throws(() => analyze(new Float32Array(100)), /过短/);
  assert.throws(() => analyze(example(), { offset: 12 }), /起拍/);
  assert.deepEqual(
    arrange([[8, "D"]]).map((e) => e.at),
    [8, 10, 12, 14],
  );
});
test("tuner across six strings and silence", () => {
  assert.equal(pitch(new Float32Array(4096), 48000), 0);
  for (const midi of tuning) {
    const f = hz(midi);
    const y = Float32Array.from({ length: 4096 }, (_, i) =>
      Math.sin((2 * Math.PI * f * i) / 48000),
    );
    assert.ok(Math.abs(pitch(y, 48000) - f) < 0.1);
  }
});
test("voicings and generated patterns never sound a muted string", () => {
  for (const [ch, [frets]] of Object.entries(shapes)) {
    for (const simple of [true, false]) {
      const notes = arrange([[0, ch]], simple);
      assert.equal(notes.length, simple ? 4 : 8);
      for (const n of notes) {
        const picks = sounded(n, ch);
        assert.ok(picks.length);
        for (const [s, f] of picks) assert.equal(String(f), frets[6 - s]);
      }
    }
  }
});
test("A4 pagination keeps full measures and section labels together, including odd lengths", () => {
  for (const size of [1, 5, 16, 92, 111, 825]) {
    const bars = Array.from({ length: size }, (_, i) => ({
      ...lesson.bars[i % 16],
      voice: i % 3 === 0 ? [{ at: 0, n: "1", word: "唱", low: false }] : [],
    }));
    const sections = Array.from(
      { length: Math.ceil(size / 13) },
      (_, i): [number, string] => [i * 13, `段${i}`],
    );
    const pages = paginate({ ...lesson, bars, sections });
    let cursor = 0;
    for (const rows of pages) {
      assert.ok(rows.length > 0);
      let last = 0;
      for (const row of rows) {
        assert.equal(row.start, cursor);
        if (cursor % 13 === 0) assert.equal(row.label, `段${cursor / 13}`);
        assert.ok(row.top - (row.label ? 42 : 0) >= last);
        last = row.top + row.height;
        assert.ok(last < 1494);
        cursor += row.count;
      }
    }
    assert.equal(cursor, size);
  }
});
