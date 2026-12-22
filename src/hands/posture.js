// Guitar space uses the nut as origin. The character is built in seated world
// coordinates, so leaning the instrument does not tip the stool or the floor.
import { Vector3, Matrix4, Quaternion, Euler } from 'three'
import { clamp } from '../music.js'
const v = (...p) => new Vector3(...p)
const M = () => new Matrix4()
const shift = (p) => M().makeTranslation(...p.toArray())
const spin = (x, y, z) => M().makeRotationFromEuler(new Euler(x, y, z, 'ZXY'))
const about = (p, r) => shift(p).multiply(r).multiply(shift(p.clone().negate()))
export const instrument = about(v(-537, 0, 0), spin(-0.145, -0.125, 0.177))
export const toRoom = (p) => p.clone().applyMatrix4(instrument)
const inverse = instrument.clone().invert()
export const toNeck = (p) => p.clone().applyMatrix4(inverse)
export const anatomy = {
  spine: [
    [-431, -225, -268],
    [-437, 233, -219],
  ],
  head: [
    [-437, 312, -206],
    [-437, 453, -190],
  ],
  upperL: [
    [-263, 215, -230],
    [-263, -93, -230],
  ],
  upperR: [
    [-611, 222, -208],
    [-611, -86, -208],
  ],
}
const down = v(0, -1, 0)
const upperLength = 308,
  foreLength = 259

// Sphere intersection with a pole on the player's side of each elbow.
// The upper arm hangs low on the neck side and clears the upper bout on the other.
export function posture(pose) {
  const beat = pose.beat ?? 0
  const look = clamp((pose.position - 2) / 8, 0, 1)
  const sway = Math.sin(beat * Math.PI * 0.5)
  const breath = Math.sin(beat * Math.PI * 0.25)
  const waist = v(...anatomy.spine[0])
  const spine = about(waist, spin(0.007 * breath + 0.019 * look, -0.009 * sway, 0.006 * sway + 0.02 * look))
  const head = spine
    .clone()
    .multiply(
      about(
        v(...anatomy.head[0]),
        spin(
          0.219 + 0.04 * look + 0.016 * Math.sin(beat * Math.PI),
          0.41 - 0.18 * look,
          -0.045 + 0.016 * sway
        )
      )
    )
  return { spine, head }
}
export function shoulderIK(left, wrist, pose) {
  const name = left ? 'upperL' : 'upperR'
  const torso = posture(pose)
  const origin = v(...anatomy[name][0])
  const shoulder = origin.clone().applyMatrix4(torso.spine)
  const end = toRoom(wrist)
  const axis = end.clone().sub(shoulder)
  const d = axis.length()
  axis.normalize()
  const length = Math.max(upperLength, d - foreLength + 0.01)
  const along = (d * d + length ** 2 - foreLength ** 2) / (2 * d)
  const radius = Math.sqrt(Math.max(0, length ** 2 - along ** 2))
  const pole = left ? v(-0.028, -1, -0.22) : v(-1, -0.235, 0.32)
  const offset = pole.clone().addScaledVector(axis, -axis.dot(pole)).normalize()
  const elbow = shoulder.clone().addScaledVector(axis, along).addScaledVector(offset, radius)
  const dir = elbow.clone().sub(shoulder).normalize()
  const turn = new Quaternion().setFromUnitVectors(down, dir)
  const upper = shift(shoulder)
    .multiply(M().makeRotationFromQuaternion(turn))
    .multiply(M().makeScale(1, length / upperLength, 1))
    .multiply(shift(origin.negate()))
  return { upper, shoulder, elbow: toNeck(elbow) }
}
