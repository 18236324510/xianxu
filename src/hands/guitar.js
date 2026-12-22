import * as T from 'three'
import { armature, deform } from './anatomy.js'
import { performance as solve } from './rig.js'
import { instrument } from './posture.js'
import { fretX } from './motion.js'
import source from '../../public/performance.mesh'
import spruce from '../../public/Spruce.png'
import rosewood from '../../public/Rosewood.png'
import tortoise from '../../public/Tortoiseshell.png'

export const v = (x, y, z) => new T.Vector3(x, y, z)
const textures = { Spruce: spruce, Rosewood: rosewood, Tortoiseshell: tortoise }
const hot = new T.Color(0xff5717)
export function loadInstrument(scene, redraw) {
  const length = new DataView(source.buffer, source.byteOffset).getUint32(0, true)
  const manifest = JSON.parse(new TextDecoder().decode(source.subarray(4, 4 + length)))
  const rigs = {
    L: armature(manifest.bones),
    R: armature(manifest.bones),
    body: armature(manifest.bodyBones),
  }
  const performer = new T.Group()
  performer.matrixAutoUpdate = false
  performer.matrix.copy(instrument).invert()
  scene.add(performer)
  let plectrum
  const capo = new T.Group()
  scene.add(capo)
  const strings = []
  for (const part of manifest.items) {
    const { stride, count, indices, name, base, rough, metal, tag, uv } = part
    const start = source.byteOffset + length + 4 + part.offset
    const verts = new Float32Array(source.buffer, start, count * stride)
    const geo = new T.BufferGeometry()
    const buffer = new T.InterleavedBuffer(verts, stride)
    const attr = (target, size, offset) =>
      geo.setAttribute(target, new T.InterleavedBufferAttribute(buffer, size, offset))
    attr('position', 3, 0)
    attr('normal', 3, 3)
    geo.setIndex(new T.BufferAttribute(new Uint16Array(source.buffer, start + verts.byteLength, indices), 1))
    const mat = new T.MeshStandardMaterial({
      color: new T.Color(...base),
      roughness: rough,
      metalness: metal,
    })
    if (name === 'Skin') {
      attr('color', 3, 6)
      mat.color.set(0xffffff)
      mat.vertexColors = true
      mat.roughness = 0.68
    }
    if (uv.length) {
      const coords = new Float32Array(count * 2)
      for (let j = 0; j < count; j++) {
        coords[2 * j] = (verts[j * stride] - uv[0]) / uv[2]
        coords[2 * j + 1] = (verts[j * stride + 1] - uv[1]) / uv[3]
      }
      geo.setAttribute('uv', new T.BufferAttribute(coords, 2))
      mat.map = new T.TextureLoader().load(textures[name], redraw)
      mat.map.colorSpace = T.SRGBColorSpace
      mat.map.anisotropy = 4
    }
    let obj
    if (rigs[tag]) {
      attr('skinIndex', 4, stride - 8)
      attr('skinWeight', 4, stride - 4)
      obj = new T.SkinnedMesh(geo, mat)
      obj.bindMode = T.DetachedBindMode
      obj.bind(rigs[tag], new T.Matrix4())
      obj.frustumCulled = false
    } else obj = new T.Mesh(geo, mat)
    obj.name = tag + ' ' + name
    obj.castShadow = obj.receiveShadow = true
    if (tag.startsWith('wire')) {
      obj.castShadow = false
      strings[+tag.slice(4)] = { obj, mat, base: mat.color.clone() }
    }
    if (tag === 'pick') {
      plectrum = obj
      obj.matrixAutoUpdate = false
    }
    const parent = tag === 'body' || tag === 'seat' ? performer : tag === 'capo' ? capo : scene
    parent.add(obj)
  }
  function guitar(n, pose, view) {
    const { L, R, body } = solve(n, pose)
    const leftMarks = deform(rigs.L, L)
    const rightMarks = deform(rigs.R, R)
    performer.visible = ['teacher', 'full', 'pov'].includes(view)
    if (performer.visible) deform(rigs.body, { matrices: body })
    plectrum.visible = !!R.pick
    if (R.pick) {
      plectrum.matrix.copy(R.pick)
      plectrum.matrixWorldNeedsUpdate = true
    }
    capo.visible = !!n
    capo.position.x = fretX(n) + 7
    strings.forEach(({ obj, mat, base }, s) => {
      const rank = pose.frame.notes.findIndex(([i]) => i === s)
      const hit = rank >= 0 && (!pose.moving || !pose.frame.d || pose.age >= 0.015 * rank)
      const k = hit ? pose.attack : 0
      mat.color.copy(base).lerp(hot, k)
      mat.emissive.copy(hot).multiplyScalar(k * 0.68)
      obj.position.z = pose.moving ? k * Math.sin(pose.age * 156) * 0.46 : 0
    })
    return { leftMarks, rightMarks }
  }
  return { guitar, performer }
}
