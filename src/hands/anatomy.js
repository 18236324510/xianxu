// The armature, skin weighting and surface data are authored in model/studio.py.
// All matrices are rest-to-pose transforms, so the GPU's inverse binds are identity.
import * as T from 'three'
import { leftRig, rightRig } from './rig.js'
export function armature(names) {
  const bones = names.map((name) => {
    const bone = new T.Bone()
    bone.name = name
    bone.matrixAutoUpdate = false
    return bone
  })
  return new T.Skeleton(
    bones,
    bones.map(() => new T.Matrix4())
  )
}
export function deform(skeleton, rig) {
  for (const bone of skeleton.bones) bone.matrixWorld.copy(rig.matrices[bone.name])
  return rig.markers
}
export function frettingHand(skeleton) {
  return (capo, pose) => deform(skeleton, leftRig(capo, pose))
}
export function pickingHand(skeleton) {
  return (pose) => deform(skeleton, rightRig(pose))
}
