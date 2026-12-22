import * as T from 'three'
import bones from '../../model/joints.json' with { type: 'json' }
import { fretX, stringY, mix, pickingNames, ease } from './motion.js'
import { shoulderIK, posture } from './posture.js'
import { clamp } from '../music.js'

const v = (...p) => new T.Vector3(...p)
const M = () => new T.Matrix4()
const axisX = v(1, 0, 0),
  axisZ = v(0, 0, 1)
const rel = (a, b) => a.clone().sub(b)
const lerp = (a, b, t) => a.clone().lerp(b, t)
const unit = (p) => p.clone().normalize()
function basis(x, y) {
  const z = unit(v().crossVectors(x, y))
  return M().makeBasis(unit(v().crossVectors(y, z)), unit(y), z)
}
function affine(rotation, from, to) {
  const offset = rel(to, from.clone().applyMatrix4(rotation))
  return rotation.setPosition(offset)
}
function segment(start, end, a, b, across, side) {
  const from = basis(v(side, 0, 0), rel(end, start))
  const to = basis(across, rel(b, a))
  const scale = a.distanceTo(b) / end.distanceTo(start)
  return affine(to.multiply(M().makeScale(1, scale, 1)).multiply(from.invert()), start, a)
}
// Solve a three-link finger in its own flexion plane. The middle and
// terminal joints bend together. A nearly straight barre uses a shallower arc.
function curl(root, target, lengths, normal, flat) {
  const [a, b, c] = lengths
  const reach = rel(target, root)
  const distance = reach.length()
  const axis = unit(reach)
  const outward = unit(normal.clone().addScaledVector(axis, -normal.dot(axis)))
  const ratio = 0.64
  const projected = (bend) => a + b * Math.cos(bend) + c * Math.cos(bend * (1 + ratio))
  const raised = (bend) => b * Math.sin(bend) + c * Math.sin(bend * (1 + ratio))
  let lo = 0,
    hi = 2.05
  for (let k = 0; k < 13; k++) {
    const theta = (lo + hi) * 0.5
    if (Math.hypot(projected(theta), raised(theta)) > distance) lo = theta
    else hi = theta
  }
  const bend = lo
  const base = Math.atan2(raised(bend), projected(bend))
  const scale = distance / Math.max(0.001, Math.hypot(projected(bend), raised(bend)))
  const advance = (p, len, angle) =>
    p
      .clone()
      .addScaledVector(axis, scale * len * Math.cos(angle))
      .addScaledVector(outward, scale * len * Math.sin(angle))
  const joint = advance(root, a, base)
  const dip = advance(joint, b, base - bend)
  if (flat) {
    // Keep the distal pad parallel to the fingerboard on a barre. Fold
    // the two proximal segments around the neck instead of shortening them.
    const distal = target.clone().add(v(0, -c, 0.45))
    const base = rel(distal, root)
    const d = clamp(base.length(), Math.abs(a - b) + 0.01, a + b)
    const normal = unit(
      v()
        .crossVectors(base, v(0, 0, 1))
        .cross(base)
    )
    const t = (a * a - b * b + d * d) / (2 * d)
    const knuckle = root
      .clone()
      .addScaledVector(base, t / d)
      .addScaledVector(normal, Math.sqrt(Math.max(0, a * a - t * t)))
    joint.lerp(knuckle, flat)
    dip.lerp(distal, flat)
  }
  return [root, joint, dip, target]
}

const rest = [1, -1].map((side) =>
  Object.fromEntries(Object.entries(bones).map(([k, p]) => [k, p.map(([x, y, z]) => v(side * x, y, z))]))
)

function arm(isLeft, center, X, Y, pose) {
  const side = isLeft ? 1 : -1
  const rack = rest[isLeft ? 0 : 1]
  const palm = affine(basis(X.clone().multiplyScalar(side), Y), rack['finger3-1'][0], center)
  const wrist = v().applyMatrix4(palm)
  const { elbow, upper, shoulder } = shoulderIK(isLeft, wrist, pose)
  const fore = unit(rel(wrist, elbow))
  const foreMatrix = affine(
    basis(X.clone().multiplyScalar(side), fore).multiply(
      basis(axisX, rel(...rack.lowerarm02.slice().reverse())).invert()
    ),
    v(),
    wrist
  )
  const matrices = { wrist: palm, lowerarm02: foreMatrix }
  for (let i = 1; i < 5; i++) matrices['metacarpal' + i] = palm
  const markers = []
  function digit(id, target, bendAxis, across, label, hot, flat = 0) {
    const names = [1, 2, 3].map((i) => 'finger' + id + '-' + i)
    const parts = names.map((k) => rack[k])
    const lengths = parts.map(([a, b]) => a.distanceTo(b))
    const root = parts[0][0].clone().applyMatrix4(palm)
    // The ulnar edge of a real hand cups towards the strings. Articulate
    // the ring and little metacarpals when the span approaches full reach.
    if (id >= 4) {
      const name = 'metacarpal' + (id - 1)
      const [a, b] = rack[name]
      const base = a.clone().applyMatrix4(palm)
      const extend = clamp(root.distanceTo(target) - lengths.reduce((x, y) => x + y), 0, id === 5 ? 8.5 : 4)
      if (extend > 0) {
        root.addScaledVector(unit(rel(target, root)), extend)
        const turn = new T.Quaternion().setFromUnitVectors(
          unit(rel(b, a)).transformDirection(palm),
          unit(rel(root, base))
        )
        const local = basis(axisX, rel(b, a))
        const rot = M().makeRotationFromQuaternion(turn).multiply(M().extractRotation(palm))
        const scale = base.distanceTo(root) / a.distanceTo(b)
        rot
          .multiply(local)
          .multiply(M().makeScale(1, scale, 1))
          .multiply(local.clone().invert())
        matrices[name] = affine(rot, a, base)
      }
    }
    const points = curl(root, target, lengths, bendAxis, flat)
    for (let i = 0; i < 3; i++) {
      const [a, b] = parts[i]
      if (id === 1) {
        // Preserve thumb opposition while turning the distal pad in toward the string.
        const q = new T.Quaternion().setFromUnitVectors(
          unit(rel(b, a)).transformDirection(palm),
          unit(rel(points[i + 1], points[i]))
        )
        const rot = M().makeRotationFromQuaternion(q).multiply(M().extractRotation(palm))
        const stretch = points[i].distanceTo(points[i + 1]) / a.distanceTo(b)
        const dir = unit(rel(b, a))
        const local = basis(axisX, dir)
        rot
          .multiply(local)
          .multiply(M().makeScale(1, stretch, 1))
          .multiply(local.clone().invert())
        matrices[names[i]] = affine(rot, a, points[i])
      } else matrices[names[i]] = segment(a, b, points[i], points[i + 1], across, side)
    }
    if (label) markers.push({ label, pos: target, hot })
  }
  return { digit, matrices, markers, wrist, elbow, upper, shoulder }
}

// Hand-authored wrist and palm references in neck coordinates. Offsets from
// position centre, knuckle rake, wrist rotation, thumb offset, idle finger curl.
const neutral = [4, -37, 10, 0.07, -0.08, 0.62, 5, 4, 0]
export const grips = {
  Em: [6, -34, 10, 0.01, -0.03, 0.67, 7, 7, 2],
  E: [1, -35, 11, 0.06, -0.04, 0.67, 4, 7, 2],
  C: [-1, -36, 11, -0.12, 0.11, 0.68, 1, 5, 0],
  G: [-4, -35, 9, -0.1, 0.19, 0.69, 7, 5, -3],
  'D/F#': [8, -37, 10, -0.083, -0.04, 0.64, 8, 3, 0],
  D: [-1, -42, 12, 0.12, -0.11, 0.61, 8, 0, 3],
  Am: [1, -40, 10, 0.07, -0.07, 0.6, 6, 2, 1],
  A: [-2, -39, 12, 0.13, -0.04, 0.59, 8, 3, 0],
  F: [4, -44, 9, -0.22, -0.05, 0.69, 9, 0, 0],
  Bm: [2, -45, 10, -0.2, -0.08, 0.72, 8, -2, 0],
  Dm7: [-6, -50, 15, -0.14, -0.03, 0.76, 9, -5, 0],
}
const families = {
  'D5/A': 'D',
  'D/A': 'D',
  Dsus2: 'D',
  Dsus4: 'D',
  'C/E': 'C',
  Cmaj7: 'C',
  Fmaj7: 'C',
  Am7: 'Am',
  Em7: 'Em',
  G7: 'G',
}
const isBar = (d) => Number(!!d && d.last > d.s)
function press(frame, capo) {
  const bar = frame.fingers.some(isBar)
  const grip = frame.solo ? neutral : grips[families[frame.c] || frame.c] || (bar ? grips.Bm : neutral)
  const origin = fretX(capo + frame.position - 0.32)
  const tips = frame.fingers.map((d, i) => {
    if (!d) {
      // Keep spare fingers rounded, hovering above the neighbouring strings.
      const dx = [24, 5, -13, -37][i]
      return v(origin + dx + grip[0], [-6, -14, -14, -22][i] + grip[8], [14, 15, 16, 15][i])
    }
    const peers = frame.fingers.map((k, j) => (k?.f === d.f ? j : -1)).filter((j) => j >= 0)
    const gap = fretX(capo + d.f - 1) - fretX(capo + d.f)
    const offset = peers.length > 1 ? mix(0.71, 0.16, peers.indexOf(i) / (peers.length - 1)) : 0.21
    const x = fretX(capo + d.f) + gap * offset
    return v(x, stringY(d.s, x), 3.55 + isBar(d) * 3)
  })
  return { origin, tips, grip }
}
export function leftRig(capo, pose) {
  const { frame, next, lift, attack } = pose
  const a = press(frame, capo),
    b = press(next, capo)
  const x = mix(a.origin, b.origin, lift)
  const [dx, y, z, rake, twist, bend, thumb, ty] = a.grip.map((n, i) => mix(n, b.grip[i], lift))
  const X = v(1, rake, 0.025)
  const hand = arm(true, v(x + dx, y, z), X, v(twist, 0.83, bend), pose)
  for (let i = 0; i < 4; i++) {
    const d = frame.fingers[i],
      nextD = next.fingers[i]
    const same = d && d.s === nextD?.s && d.f === nextD.f && d.last === nextD.last
    const delay = [0, 0.08, 0.14, 0.19][i]
    const t = ease((lift - delay) / (1 - delay))
    const flat = mix(isBar(d), isBar(nextD), t)
    const tip = lerp(a.tips[i], b.tips[i], t)
    const hot = !!d && frame.notes.some(([s, f]) => s >= d.s && s <= d.last && f === d.f)
    if (!same) tip.z += Math.sin(Math.PI * t) * Math.min(a.tips[i].distanceTo(b.tips[i]) * 0.4, 11)
    if (hot) tip.z -= attack * 0.42
    // Let the index roll slightly toward its outside edge on a barre.
    const side = v(1, rake, 0.05 + flat * 0.34)
    hand.digit(
      i + 2,
      tip,
      v([0.11, 0.02, -0.06, -0.17][i], 0.02, 1),
      side,
      d ? String(i + 1) : null,
      hot,
      flat
    )
  }
  hand.digit(1, v(x + thumb, ty, -29.5 + 0.01 * ty * ty), v(0.42, 0, -1), X, 'T', false)
  return hand
}
export function rightRig(pose) {
  const { frame, next, stroke, lift, pull } = pose
  const pick = !!pose.pick
  const sweep = (f, t) => {
    if (!f.d) return 0
    const u = t * (f.notes.length - 1),
      i = Math.floor(u)
    const string = mix(f.notes[i][0], f.notes[Math.ceil(u)][0], u - i)
    const x = -536 + (pick ? 39 : 25)
    return stringY(string, x) / (1 + (0.18 * (2.5 - string) * 3.8) / 648)
  }
  const recovery = pose.moving && frame.d ? ease((pose.age - 0.015 * (frame.notes.length - 1)) / 0.062) : 0
  const coast = (frame.d === 'u' ? 1 : -1) * recovery * 8
  const dy = mix(sweep(frame, stroke) + coast, sweep(next, 0), lift)
  const bass = (f) => f.picking.find((n) => n.id === 0)?.s || 0
  const bassShift = mix(bass(frame), bass(next), lift)
  const strum = mix(+!!frame.d, +!!next.d, lift)
  const roll = dy * 0.008
  const x = -536 + dy * 0.18
  const X = v(0.88, 0.46 + roll, -0.29 + roll)
  const follow = strum * Math.sin(Math.PI * lift) + 0.36 * recovery * (1 - lift)
  const hand = arm(
    false,
    v(x, 7 + dy * 0.76 - 4 * bassShift, 53 + follow * 10 + strum * 4),
    X,
    v(0.36 + roll + strum * 0.08, -0.85, -0.16 + roll * 0.4),
    pose
  )
  for (let i = 0; i < 5; i++) {
    const hit = frame.picking.find((p) => p.id === i)
    function target(f) {
      const mark = f.picking.find((p) => p.id === i)
      if (f.d) {
        const q = pick
          ? [
              [34, 20, 12],
              [25, 5, 24],
              [4, -1, 27],
              [-13, -5, 30],
              [-30, -9, 36],
            ]
          : [
              [33, 16, 16],
              [25, 0, 4],
              [4, -8, 19],
              [-13, -11, 24],
              [-31, -12, 31],
            ]
        const [u, h, w] = q[i]
        return v(x + u, dy + h, w + follow * 13)
      }
      const px = x + [36, 20, 3, -15, -31][i]
      const s = mark?.s ?? [0, 3, 4, 5, 5][i]
      if (!mark && i === 4) return v(px, -19, 35)
      return v(px, stringY(s, px) + (mark ? 0 : [2, 1, 0, -1, 0][i]), mark ? 4.6 : [12, 10, 10, 12, 16][i])
    }
    const tip = lerp(target(frame), target(next), lift)
    if (hit) {
      // Flex towards the palm, then return above the next attack.
      tip.z += pull * (i === 0 ? 8 : 13)
      tip.x -= pull * (i === 0 ? 2 : 4)
      tip.y += pull * (i === 0 ? -7 : 8)
    }
    const out = i === 0 ? v(0.94, 0.66, -0.12) : v(0.28, -0.87, 0.33)
    hand.digit(
      i + 1,
      tip,
      out,
      X,
      hit ? pickingNames[i] : i === 1 && frame.d ? (frame.d === 'u' ? '↑' : '↓') : null,
      true
    )
  }
  if (pick && frame.d) {
    const pt = v(x + 39, dy, 3 + follow * 13)
    hand.pick = M()
      .makeRotationX(-0.79 + roll * 0.4)
      .setPosition(pt)
    hand.markers[0].pos = pt.clone().add(v(5, 6, 2))
  }
  return hand
}
export function performance(capo, pose) {
  const L = leftRig(capo, pose),
    R = rightRig(pose)
  return { L, R, body: { ...posture(pose), upperL: L.upper, upperR: R.upper } }
}
