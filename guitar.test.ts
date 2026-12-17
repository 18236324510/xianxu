import test from "node:test";
import assert from "node:assert/strict";
import { analyze, pitch, rate } from "./analyze";
import { example } from "./fixtures";
import { arrange, hz, lesson, root, shapes, sounded, tuning } from "./music";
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
