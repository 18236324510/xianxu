import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Vector3 } from 'three'
import { performance as solve } from '../src/hands/rig.js'
import { anatomy, toRoom } from '../src/hands/posture.js'
import { dictionary, barTime, notesAt, simplified } from '../src/music.js'
import { makeTrack, poseAt, fingering, plucks, fretX, stringY } from '../src/hands/motion.js'
import { armature, frettingHand, pickingHand } from '../src/hands/anatomy.js'

const bars = JSON.parse(fs.readFileSync('local/practice/reference.json'))
const song = { bars, offset: 0.35, bpm: 71.03, beats: 4, capo: 3, duration: 315.07 }

test('Each score attack has the same strings, frets, direction and onset in the 3D timeline', () => {
  for (const version of [song, simplified(song)]) {
    const track = makeTrack(version)
    for (const [i, bar] of version.bars.entries())
      for (const e of bar.events) {
        const at = barTime(version, i) + (15 * e.t) / version.bpm
        const f = poseAt(track, at, true).frame
        assert.equal(f.index, i)
        assert.equal(f.t, e.t)
        assert.deepEqual(f.notes, notesAt(bar, e))
        assert.equal(f.d, e.d || null)
        for (const [s, fret] of f.notes) {
          if (fret > 0)
            assert.ok(
              f.fingers.some((d) => d && d.s <= s && d.last >= s && d.f === fret),
              'missing contact in bar ' + (i + 1)
            )
          else assert.ok(!f.fingers.some((d) => d && d.s <= s && d.last >= s))
        }
      }
  }
})

test('All dictionary shapes, including barrés, match the numbered diagram', () => {
  for (const [name, { frets, fingers }] of Object.entries(dictionary)) {
    const grip = fingering(
      name,
      frets.flatMap((x, s) => (x < 0 ? [] : [[s, x]]))
    )
    for (const [s, f] of frets.entries())
      if (f > 0) {
        const d = grip.fingers[fingers[s] - 1]
        assert.ok(d && d.s <= s && d.last >= s && d.f === f, name + ' ' + s)
      }
  }
  assert.deepEqual(fingering('F', []).fingers[0], { s: 0, last: 5, f: 1 })
  assert.equal(fretX(12), -324)
  assert.ok(stringY(0, 0) > stringY(5, 0))
  assert.deepEqual(
    plucks([
      [2, 2],
      [0, 0],
    ]),
    [
      { s: 0, id: 0 },
      { s: 2, id: 1 },
    ]
  )
  for (let mask = 1; mask < 63; mask++) {
    const notes = [0, 1, 2, 3, 4, 5].filter((s) => (1 << s) & mask).map((s) => [s, 0])
    const pick = plucks(notes)
    assert.equal(new Set(pick.map((x) => x.id)).size, notes.length)
    assert.ok(pick.every((x) => x.id >= 0 && x.id <= 4))
  }
})

test('A solo TAB uses its actual positions and does not add chord tones', () => {
  const s = {
    ...song,
    style: 'tab',
    bars: [
      {
        changes: [{ t: 0, c: 'G' }],
        events: [
          { t: 0, n: [[2, 12]] },
          { t: 3, n: [[2, 0]] },
        ],
      },
    ],
  }
  const [start, end] = makeTrack(s)
  assert.deepEqual(start.fingers.filter(Boolean), [{ s: 2, last: 2, f: 12 }])
  assert.equal(end.fingers.filter(Boolean).length, 0)
  assert.equal(end.position, start.position)
})

const raw = fs.readFileSync('public/performance.mesh')
const dataStart = raw.readUInt32LE() + 4
const manifest = JSON.parse(raw.subarray(4, dataStart).toString())
const joints = JSON.parse(fs.readFileSync('model/joints.json'))

test('Blender meshes have indexed geometry, normalized skin weights and three complete rigs', () => {
  assert.deepEqual(manifest.bones, Object.keys(joints))
  assert.equal(manifest.bones.length, 21)
  assert.deepEqual(manifest.bodyBones, Object.keys(anatomy))
  for (const side of ['L', 'R']) {
    const parts = manifest.items.filter((x) => x.tag === side)
    assert.ok(parts.find((x) => x.name === 'Skin').count > 6500)
    assert.ok(parts.find((x) => x.name === 'Nail').count > 1000)
  }
  assert.equal(manifest.items.filter((x) => x.tag.startsWith('wire')).length, 6)
  for (const { stride, count, offset, indices, tag, name } of manifest.items) {
    const start = raw.byteOffset + dataStart + offset
    const values = new Float32Array(raw.buffer, start, count * stride)
    const ids = new Uint16Array(raw.buffer, start + values.byteLength, indices)
    assert.ok(values.every(Number.isFinite))
    assert.ok(ids.every((i) => i < count))
    assert.equal(indices % 3, 0)
    if (!['L', 'R', 'body'].includes(tag)) continue
    const boneCount = (tag === 'body' ? manifest.bodyBones : manifest.bones).length
    for (let i = stride; i <= values.length; i += stride) {
      const indices = values.subarray(i - 8, i - 4)
      assert.ok(indices.every((x) => Number.isInteger(x) && x >= 0 && x < boneCount))
      const weights = values.subarray(i - 4, i)
      assert.ok(weights.every((x) => x >= 0 && x <= 1))
      assert.ok(Math.abs(weights.reduce((sum, x) => sum + x, 0) - 1) < 1e-5, name)
    }
  }
})

test('Joint matrices stay finite and finger targets land on TAB strings and frets', () => {
  const l = armature(manifest.bones),
    r = armature(manifest.bones)
  const left = frettingHand(l),
    right = pickingHand(r)
  function tip(rig, id) {
    const name = 'finger' + id + '-3'
    const [x, y, z] = joints[name][1]
    return new Vector3(rig === l ? x : -x, y, z).applyMatrix4(rig.getBoneByName(name).matrixWorld)
  }
  const track = makeTrack(song)
  for (const step of track) {
    for (const delta of [-0.06, 0, 0.08]) {
      const pose = poseAt(track, step.at + delta, true)
      left(song.capo, pose)
      right(pose)
      for (const rig of [l, r]) {
        for (const bone of rig.bones) {
          const m = bone.matrixWorld
          assert.ok(m.elements.every(Number.isFinite) && m.determinant() > 0, bone.name + ' ' + step.c)
        }
      }
      if (delta !== 0) continue
      step.fingers.forEach((d, i) => {
        if (!d) return
        const pt = tip(l, i + 2)
        assert.ok(pt.x > fretX(song.capo + d.f) && pt.x < fretX(song.capo + d.f - 1))
        assert.ok(Math.abs(pt.y - stringY(d.s, pt.x)) < 1e-6)
        assert.ok(pt.z >= 3 && pt.z < 7)
      })
      for (const { id, s } of step.picking) {
        const pt = tip(r, id + 1)
        assert.ok(Math.abs(pt.y - stringY(s, pt.x)) < 1e-6)
        assert.ok(pt.z >= 3 && pt.z < 5)
      }
    }
  }
})

test('Each hand remains attached to a constant-length arm in the seated pose', () => {
  const track = makeTrack(song)
  for (const step of track) {
    const pose = poseAt(track, step.at - 0.063, true)
    const solution = solve(3, pose)
    for (const side of ['L', 'R']) {
      const { elbow, wrist, shoulder, upper, matrices } = solution[side]
      const [a, b] = anatomy['upper' + side]
      const actual = (p) => new Vector3(...p).applyMatrix4(upper)
      assert.ok(actual(a).distanceTo(shoulder) < 0.001)
      assert.ok(actual(b).distanceTo(toRoom(elbow)) < 0.001)
      assert.ok(Math.abs(shoulder.distanceTo(toRoom(elbow)) - 308) < 0.001)
      assert.ok(Math.abs(wrist.distanceTo(elbow) - 259) < 0.001)
      for (const [k, m] of Object.entries(matrices)) {
        if (k.startsWith('finger')) assert.ok(Math.abs(m.determinant() - 1) < 0.07, step.c + ' ' + k)
      }
    }
  }
})
test('A held finger remains on its string during a C to Am change', () => {
  const track = makeTrack({
    ...song,
    bars: ['C', 'Am'].map((c) => ({ changes: [{ t: 0, c }], events: [{ t: 0, d: 'd' }] })),
  })
  const start = solve(3, poseAt(track, track[0].at, false)).L.markers
  for (let j = 1; j <= 12; j++) {
    const marks = solve(3, poseAt(track, track[1].at - j * 0.02, true)).L.markers
    for (const i of [0, 1]) {
      assert.ok(Math.abs(marks[i].pos.y - start[i].pos.y) < 0.05)
      assert.ok(marks[i].pos.z < 4)
    }
  }
})
test('Strumming and pick strokes follow the audio string order at 15 ms intervals', () => {
  const track = makeTrack({
    ...song,
    bars: ['d', 'u'].map((d) => ({ changes: [{ t: 0, c: 'G' }], events: [{ t: 0, d }] })),
  })
  for (const frame of track)
    for (const pick of [true, false]) {
      for (const [j, [s]] of frame.notes.entries()) {
        const pose = poseAt(track, frame.at + j * 0.015, true)
        const r = solve(3, { ...pose, pick }).R
        const tip = pick ? new Vector3().applyMatrix4(r.pick) : r.markers[0].pos
        assert.ok(Math.abs(tip.y - stringY(s, tip.x)) < 0.001)
        assert.equal(!!r.pick, pick)
      }
    }
})
