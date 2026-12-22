import * as T from 'three'
import { loadInstrument, v } from './guitar.js'
import { fretX, stringY } from './motion.js'
import { toNeck } from './posture.js'
import { clamp } from '../music.js'

export const presets = { front: [0.08, 0.26], side: [0.89, 0.39], top: [-0.1, 1.07], back: [Math.PI, 0.15] }
const pi = Math.PI

function model(redraw) {
  const scene = new T.Scene()
  const key = new T.DirectionalLight(0xfff5ec, 2.03)
  key.position.set(-760, 1080, 1170)
  key.target.position.set(-348, 0, 0)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  Object.assign(key.shadow.camera, { left: -850, right: 850, top: 880, bottom: -985, near: 155, far: 2970 })
  key.shadow.normalBias = 0.66
  key.shadow.bias = -0.00019
  key.shadow.radius = 3
  const fill = new T.DirectionalLight(0xe2efff, 0.89)
  fill.position.set(450, 200, 415)
  const rim = new T.DirectionalLight(0xffdfc8, 1.15)
  rim.position.set(-360, 380, -310)
  scene.add(key, key.target, fill, rim, new T.HemisphereLight(0xfff9f3, 0xffebe1, 1.09))
  return { scene, ...loadInstrument(scene, redraw) }
}

export function createScene(host) {
  const canvas = host.querySelector('canvas')
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, powerPreference: 'low-power' })
  if (!gl) return null
  const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  const { scene, guitar, performer } = model(redraw)
  const views = Array.from({ length: 3 }, () => new T.PerspectiveCamera(24, 1, 1, 5000))
  const overlay = host.querySelector('.annotations')
  const labels = []
  let used = 0,
    horiz = 0,
    vert = 0,
    zoom = 1,
    width = 0,
    height = 0,
    drag = null,
    last
  let clipTop = 0,
    clipHeight = 0
  function label(camera, p, text, cls, xOffset, w, mirror) {
    const ndc = p.clone().project(camera)
    if (Math.abs(ndc.x) > 0.97 || Math.abs(ndc.y) > 0.95 || ndc.z > 1) return
    const x = xOffset + (1 + ndc.x) * 0.5 * w
    const y = clipTop + (1 - ndc.y) * 0.5 * clipHeight
    if (cls === 'fret-index' && last?.wide && y < 61 && (mirror ? width - x : x) < 288) return
    if (!labels[used]) {
      const node = document.createElement('span')
      overlay.append(node)
      labels.push(node)
    }
    const node = labels[used++]
    node.hidden = false
    if (node.className !== cls) node.className = cls
    if (node.textContent !== text) node.textContent = text
    node.style.transform =
      'translate3d(' +
      Math.round(mirror ? width - x : x) +
      'px,' +
      Math.round(y) +
      'px,0) translate(-50%,-50%)'
  }

  function draw(data) {
    last = data
    const { pose, capo, view, angle, wide, mirror, marked } = data
    const w = host.clientWidth,
      h = host.clientHeight
    if (!w || !h || gl.isContextLost()) return
    if (w !== width || h !== height) {
      width = w
      height = h
      renderer.setPixelRatio(Math.min(devicePixelRatio, wide ? 1.7 : 2))
      renderer.setSize(w, h, false)
    }
    canvas.style.transform = mirror ? 'scaleX(-1)' : ''
    const { leftMarks, rightMarks } = guitar(capo, pose, view)
    used = 0
    const cw = Math.floor(Math.min(340, width * 0.255, (width - 0.91 * height) * 0.5 - 58))
    const ch = Math.floor(Math.min(cw * 0.6, height - 183))
    const top = Math.floor((height - ch) / 2 + 11)
    const sides = Math.round(width * 0.037)
    const details = wide && view === 'teacher' && marked && cw >= 193 && ch >= 112 && zoom < 1.28
    host.classList.toggle('with-details', details)
    if (details) {
      for (const [name, x] of Object.entries({ cw, ch, top, sides }))
        if (host.style.getPropertyValue('--' + name) !== x + 'px')
          host.style.setProperty('--' + name, x + 'px')
    }
    const modes = view === 'both' ? ['left', 'right'] : details ? ['teacher', 'right', 'left'] : [view]
    const split = view === 'both'
    renderer.shadowMap.needsUpdate = true
    renderer.setScissorTest(split || details)
    for (let i = 0; i < modes.length; i++) {
      const mode = modes[i],
        camera = views[i]
      const leftView = mode === 'left',
        teacher = mode === 'teacher',
        pov = mode === 'pov',
        full = mode === 'full'
      const mini = details && i > 0
      clipTop = mini ? top : 0
      clipHeight = mini ? ch : height
      const offset = mini ? (i === 1 ? sides : width - sides - cw) : i * Math.floor(width / 2)
      const sw = mini ? cw : split ? (i === 0 ? Math.floor(width / 2) : width - offset) : width
      const aspect = sw / clipHeight
      const target = teacher
        ? v(-372, -67, -105)
        : pov
          ? v(-362, -5, 0)
          : full
            ? v(-350, -4, 0)
            : leftView
              ? v(fretX(capo + pose.position - 0.28), -9, 4)
              : v(-527, 2, 15)
      const size = teacher
        ? Math.max(1420, 1430 / aspect)
        : pov
          ? Math.max(344, 844 / aspect)
          : full
            ? Math.max(509, 1155 / aspect)
            : leftView
              ? Math.max(110, 185 / aspect)
              : Math.max(161, 239 / aspect)
      const back = angle === 'back' && leftView
      const [a, b] = mini ? presets.front : presets[angle === 'back' && !leftView ? 'side' : angle]
      const pitch = clamp(
        (teacher && angle === 'front'
          ? 0.083
          : pov
            ? 1.015
            : full && angle === 'front'
              ? 0.08
              : mode === 'right' && angle !== 'top'
                ? -0.31
                : b) +
          (mini ? 0 : vert) * (pov ? -1 : 1),
        -1.39,
        1.49
      )
      const yaw =
        (teacher && angle === 'front' ? -0.2 : pov ? 0.07 : mode === 'right' ? a + 0.18 : a) +
        (mini ? 0 : horiz)
      camera.fov = pov ? 44 : teacher ? 18 : 24
      const dist = size / (2 * Math.tan((camera.fov * pi) / 360) * (mini ? 1 : zoom))
      const position = target
        .clone()
        .addScaledVector(
          v(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)),
          dist
        )
      camera.position.copy(teacher ? toNeck(position) : position)
      camera.up.copy(
        teacher
          ? toNeck(v(0, 1, 0))
              .sub(toNeck(v(0, 0, 0)))
              .normalize()
          : v(0, pov ? -1 : 1, 0)
      )
      camera.aspect = aspect
      camera.near = Math.max(1, dist * 0.2)
      camera.far = dist + 1900
      camera.lookAt(teacher ? toNeck(target) : target)
      camera.updateProjectionMatrix()
      renderer.setScissor(offset, height - clipTop - clipHeight, sw, clipHeight)
      renderer.setViewport(offset, height - clipTop - clipHeight, sw, clipHeight)
      performer.visible = teacher || full || pov
      renderer.render(scene, camera)
      if (!marked || full || teacher) continue
      const markings = pov ? [...leftMarks, ...rightMarks] : leftView ? leftMarks : rightMarks
      for (const mark of markings) {
        if ((mark.label === 'T') !== (back || (leftView && Math.cos(yaw) < -0.2))) continue
        label(
          camera,
          mark.pos,
          mark.label,
          'tip-dot' + (mini ? ' inset' : '') + (mark.hot ? ' sounding' : ''),
          offset,
          sw,
          mirror
        )
      }
      if (pov || mini) continue
      // Project a guide beside the strings only when they remain distinct.
      if (wide && Math.cos(yaw) > 0.42 && Math.abs(pitch) < 0.94) {
        const x = target.x + ((leftView ? -1 : 1) * size * aspect * 0.39) / zoom
        const point = (s) => v(x, stringY(s, x), 2.55)
        const spacing = (Math.abs(point(0).project(camera).y - point(1).project(camera).y) * height) / 2
        if (spacing > 16 && x < 0 && x > -648)
          for (let s = 0; s < 6; s++) {
            const hot = pose.frame.notes.some(([str]) => str === s)
            label(
              camera,
              point(s),
              6 - s + '弦',
              'string-index' + (hot ? ' sounding' : ''),
              offset,
              sw,
              mirror
            )
          }
      }
      if (leftView && Math.cos(yaw) > 0.2) {
        for (let f = Math.max(1, Math.round(pose.position) - 2); f <= Math.round(pose.position) + 2; f++) {
          if (capo + f > 20) continue
          const x = (fretX(capo + f) + fretX(capo + f - 1)) * 0.5
          label(
            camera,
            v(x, stringY(0, x) + 13, 1),
            String(f) + (wide ? ' 品' : ''),
            'fret-index',
            offset,
            sw,
            mirror
          )
        }
      }
    }
    for (let j = used; j < labels.length; j++) labels[j].hidden = true
  }
  function redraw() {
    if (last && host.offsetWidth) draw(last)
  }
  function reset() {
    horiz = vert = 0
    zoom = 1
  }
  canvas.onpointerdown = (e) => {
    if (e.button !== 0) return
    canvas.setPointerCapture(e.pointerId)
    drag = { x: e.clientX, y: e.clientY, horiz, vert }
  }
  canvas.onpointermove = (e) => {
    if (!drag || !canvas.hasPointerCapture(e.pointerId)) return
    horiz = drag.horiz + ((last.mirror ? 1 : -1) * (e.clientX - drag.x) * pi) / Math.min(700, width)
    vert = drag.vert + (((e.clientY - drag.y) * pi) / Math.min(640, height)) * 0.75
    redraw()
  }
  canvas.onlostpointercapture = () => (drag = null)
  canvas.ondblclick = () => {
    reset()
    redraw()
  }
  function scale(factor) {
    zoom = clamp(zoom * factor, 0.6, 2.35)
    redraw()
  }
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || e.metaKey) return
      e.preventDefault()
      scale(Math.exp(-e.deltaY * 0.0018))
    },
    { passive: false }
  )
  canvas.addEventListener('webglcontextrestored', () => {
    width = height = 0
    redraw()
  })
  new ResizeObserver(redraw).observe(host)
  return { draw, reset, scale }
}
