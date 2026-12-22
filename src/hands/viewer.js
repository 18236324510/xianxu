import { icon, btn, esc, pretty, $, $$ } from '../ui.js'
import { clamp, digitName, tuning } from '../music.js'
import { read, put } from '../storage.js'
import { tabSvg, current } from '../score.js'
import { makeTrack, poseAt, pickingNames, frameIndex } from './motion.js'
import { createScene } from './scene.js'

const modes = ['teacher', 'left', 'right', 'both', 'full', 'pov']
const fingers = ['拇指', '食指', '中指', '无名指', '小指']
export const handToggle = `<div class="tabs hand-switch">${btn('hands-chart', '', '指法图')}${btn('hands-model', 'Box', '动态', '', '动态手指视图', 14)}</div>`
export const handPanel = `<div id="small-hands" hidden>
  <div class="model-slot"></div>
  <div class="compact-views"></div>
</div>`
export const widePanel = `<section id="wide-hands" hidden>
  <div class="hands-title"><h2>${icon('Box', 19)}动态指法</h2><span id="model-song"></span>
    <div class="wide-views"></div>
    ${btn('hands-close', 'Minimize2', '返回曲谱', 'tool', '返回曲谱 (Esc)', 16)}
  </div>
  <div class="model-slot"></div>
  <div class="lesson">
    <div class="lesson-name"><div><b id="shown-chord"></b>${btn('listen', 'Volume2', '', 'round listen', '试听当前和弦', 16)}<span id="shown-next"></span></div><span id="step-info"></span></div>
    <div id="lesson-score"></div>
    <div class="lesson-step">${btn('hands-prev', 'ChevronLeft', '上一音', 'light', '上一音 ( , )', 15)}${btn('hands-next', 'ChevronRight', '下一音', 'light', '下一音 ( . )', 15)}</div>
  </div>
</section>`

function viewTabs(mirror, wide) {
  const keys = mirror ? ['right', 'left'] : ['left', 'right']
  const names = wide
    ? [
        '人物全景',
        keys[0] === 'left' ? '左手按弦' : '右手按弦',
        keys[1] === 'right' ? '右手拨弦' : '左手拨弦',
        '双手同屏',
        '吉他全景',
        '第一人称',
      ]
    : [
        '人物',
        keys[0] === 'left' ? '左手' : '右手',
        keys[1] === 'right' ? '右手' : '左手',
        '双手',
        '吉他',
        '第一人称',
      ]
  return '<div class="tabs">' + modes.map((k, i) => btn('hands-' + k, '', names[i])).join('') + '</div>'
}

function instructions(frame, pick = false) {
  const holding = frame.fingers.flatMap((d, i) =>
    d
      ? [
          `${digitName[i + 1]} ${6 - d.s}${d.last > d.s ? '–' + (6 - d.last) : ''}弦 ${d.f}品${d.last > d.s ? '横按' : ''}`,
        ]
      : []
  )
  let picking = frame.picking.map(({ s, id }) => `${pickingNames[id]} ${fingers[id]} ${6 - s}弦`)
  if (frame.d)
    picking = [
      (pick ? '拨片 ' : '') +
        (frame.d === 'u' ? '↑ 上扫' : '↓ 下扫') +
        '　' +
        (6 - frame.notes[0][0]) +
        ' 弦 → ' +
        (6 - frame.notes.at(-1)[0]) +
        ' 弦',
    ]
  return [holding.join(' · ') || '松开按弦手指', picking.join(' · ') || '休止']
}

export function mountHands(player, toast) {
  const small = $('#small-hands'),
    wide = $('#wide-hands'),
    card = $('.chord-card')
  const stage = document.createElement('div')
  stage.className = 'fret-stage'
  stage.innerHTML = `<canvas aria-label="吉他与双手三维模型，拖动旋转，滚轮缩放，双击复位"></canvas><div class="annotations"></div>
    <div class="canvas-controls">
      ${btn('hands-reset', 'RotateCcw', '', '', '复位视角', 15)}
      ${btn('hands-open', 'Maximize2', '放大', '', '放大动态指法 (H)', 14)}
    </div>
    <div class="view-tools">
      <div class="tabs">${btn('hands-front', '', '正面')}${btn('hands-side', '', '侧面')}${btn('hands-top', '', '俯视')}${btn('hands-back', '', '琴颈背面')}</div>
      ${btn('hands-tags', 'Tags', '指法标记', '', '显示或隐藏指法标记', 15)}
      ${btn('hands-pick', 'Guitar', '拨片扫弦', '', '扫弦时切换手指或拨片', 15)}
    </div>
    <div class="view-zoom">${btn('hands-less', 'Minus', '', '', '缩小模型', 16)}${btn('hands-more', 'Plus', '', '', '放大模型', 16)}${btn('hands-home', 'RotateCcw', '', '', '复位视角', 16)}</div>
    <div class="detail-cards">${['right', 'left'].map((k) => `<button class="live-hand" data-act="hands-detail-${k}"><b></b>${icon('Maximize2', 14)}<span></span></button>`).join('')}</div>
    <div class="side-info"><div><b></b><span></span></div><div><b></b><span></span></div></div>
    <span class="view-hint">拖动旋转　滚轮缩放　双击复位</span>
    <div class="view-count" hidden></div>`
  $('.model-slot', small).append(stage)
  let scene,
    frames,
    song,
    mirror,
    expanded = false,
    angle = 'front',
    pick = read('sweep-pick', false),
    marked = true
  let view = read('hand-view', 'left'),
    enabled = read('dynamic-hands', true)
  if (!modes.includes(view)) view = 'left'
  let data,
    prev,
    scoreKey,
    at = 0,
    noGL = false,
    restoreChart = false
  function select(key, flag) {
    for (const b of $$('[data-act=hands-' + key + ']')) {
      b.classList.toggle('on', flag)
      b.setAttribute('aria-pressed', String(flag))
    }
  }
  function sync() {
    small.hidden = !enabled
    card.classList.toggle('dynamic', enabled)
    wide.hidden = !expanded
    $('#studio').classList.toggle('hands-wide', expanded)
    select('chart', !enabled)
    select('model', enabled)
    for (const k of modes) select(k, k === view)
    for (const k of ['front', 'side', 'top', 'back']) select(k, k === angle)
    select('tags', marked)
    select('pick', pick)
    const tags = $('[data-act=hands-tags]', stage)
    tags.lastChild.textContent = view === 'teacher' ? '双手特写' : '指法标记'
    tags.title = view === 'teacher' ? '显示或隐藏两侧的同步特写' : '显示或隐藏指法标记'
    tags.setAttribute('aria-label', tags.title)
    $('[data-act=hands-back]', stage).hidden = !['left', 'both'].includes(view)
    $('[data-act=hands-pick]', stage).hidden = view === 'left'
    $('.view-tools .tabs', stage).hidden = view === 'pov'
    stage.classList.toggle('split', view === 'both')
    stage.dataset.view = view
    stage.dataset.angle = angle
    stage.classList.toggle('mirror', !!mirror)
    $('[data-act=hands-tags]').disabled = view === 'full'
    prev = null
    scoreKey = ''
  }
  function unavailable() {
    noGL = true
    enabled = false
    if (expanded) expand(false)
    sync()
    toast('当前设备无法启动 WebGL 2，已切回指法图。请检查硬件加速设置。')
  }
  function expand(on) {
    expanded = on
    $('.model-slot', on ? wide : small).append(stage)
    scene?.reset()
    angle = 'front'
    sync()
  }
  function scoreRow(frame) {
    const total = song.bars.length,
      n = Math.min(total, innerWidth < 1180 ? 2 : 3)
    const start = clamp(frame.index - 1, 0, total - n)
    const key = [start, n].join('-')
    if (scoreKey !== key) {
      const strip = $('#lesson-score')
      strip.innerHTML = song.bars
        .slice(start, start + n)
        .map(
          (b, i) =>
            `<button class="lesson-bar" data-measure="${start + i}" aria-label="第 ${start + i + 1} 小节"><small>${start + i + 1}　${b.changes.map((c) => pretty(c.c)).join('　')}</small>${tabSvg(b, 280, song.beats * 4, {})}<i></i></button>`
        )
        .join('')
      for (const svg of $$('.lesson-bar svg')) svg.setAttribute('preserveAspectRatio', 'none')
      scoreKey = key
    }
    for (const el of $$('.lesson-bar')) {
      el.classList.toggle('current', +el.dataset.measure === frame.index)
      el.style.setProperty('--at', ((13 + (254 * frame.t) / (4 * song.beats - 1)) / 280) * 100 + '%')
    }
  }
  function caption(frame) {
    stage.dataset.strings = frame.notes.map((n) => 6 - n[0]).join(',')
    stage.dataset.step = String(frame.seq)
    $('canvas', stage).setAttribute(
      'aria-label',
      [frame.c, ...instructions(frame, pick), '拖动旋转，滚轮缩放，双击复位'].join('，')
    )
    stage.dataset.handChord = frame.c
    stage.dataset.stroke = frame.d || ''
    if (!expanded) return
    $('#model-song').textContent = song.title + (song.capo ? ' · 变调夹 ' + song.capo + ' 品' : '')
    $('#shown-chord').innerHTML = pretty(frame.c)
    const next = current(song, frame.at + 0.0001).next
    $('#shown-next').innerHTML = next ? icon('ArrowRight', 14) + pretty(next) : ''
    $('#step-info').textContent =
      '第 ' + (frame.index + 1) + ' 小节 · 第 ' + (Math.floor(frame.t / 4) + 1) + ' 拍'
    const text = instructions(frame, pick)
    if (angle === 'back') text[0] = 'T 拇指 · 支撑琴颈背面'
    $$('.live-hand', stage).forEach((el, i) => {
      $('b', el).textContent = ((i === 1) !== mirror ? '左手' : '右手') + (i === 1 ? '按弦' : '拨弦')
      $('span', el).textContent = text[1 - i] + (i === 1 && frame.partial ? '（部分指法）' : '')
    })
    $$('.side-info>div', stage).forEach((el, i) => {
      const side = (i === 0) !== mirror ? '左手' : '右手'
      $('b', el).textContent = side + (i === 0 ? '按弦' : '拨弦')
      $('span', el).textContent = text[i] + (frame.partial && !i ? '（部分指法）' : '')
    })
    scoreRow(frame)
  }
  window.addEventListener('resize', () => {
    if (expanded && prev) scoreRow(prev)
  })
  function update(s, time, moving, left, force = false) {
    data = [s, time, moving, left]
    if (song !== s) {
      song = s
      frames = makeTrack(s)
      prev = null
      scoreKey = ''
    }
    if (mirror !== left) {
      mirror = left
      $('.wide-views').innerHTML = viewTabs(left, true)
      $('.compact-views').innerHTML = viewTabs(left, false)
      sync()
    }
    if (!enabled || !stage.offsetWidth || !frames.length) return
    if (!scene) {
      try {
        scene = createScene(stage)
      } catch (e) {
        console.warn('WebGL', e)
      }
      if (!scene) return unavailable()
    }
    const now = performance.now()
    const pose = poseAt(frames, time, moving)
    pose.pick = pick
    const frame = pose.frame
    if (frame !== prev || force) caption(frame)
    if (expanded) {
      const count = $('.view-count', stage)
      count.hidden = !player.lead
      if (player.lead) count.textContent = player.lead
    }
    if (!force && prev === frame && (now - at < (expanded ? 16 : 30) || player.lead)) return
    at = now
    scene.draw({ pose, capo: s.capo, view, angle, wide: expanded, mirror, marked })
    prev = frame
  }
  async function go(frame) {
    if (!frame) return
    if (player.active) player.pause()
    player.seek(frame.at)
    await player.init()
    if (player.active || Math.abs(player.time - frame.at) > 0.001) return
    const when = player.ctx.currentTime + 0.01
    frame.notes.forEach(([s, f], n) =>
      player.pluck(tuning[s] + f + song.capo, when + (frame.d ? n * 0.015 : 0), frame.d ? 0.46 : 0.72, 1.08)
    )
  }
  $('#lesson-score').onclick = (e) => {
    const bar = e.target.closest('.lesson-bar')
    if (!bar) return
    const box = bar.getBoundingClientRect()
    const t = clamp((((e.clientX - box.left) / box.width) * 280 - 13) / 254, 0, 1) * (song.beats * 4 - 1)
    const list = frames.filter((f) => f.index === +bar.dataset.measure)
    go(list.sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t))[0])
  }
  function act(key) {
    if (!data) return
    if (noGL && key !== 'chart') return unavailable()
    if (key === 'chart' || key === 'model') {
      enabled = key === 'model'
      put('dynamic-hands', enabled)
    }
    if (key === 'open' || key === 'close') {
      if (key === 'open') {
        restoreChart = !enabled
        enabled = true
      } else if (restoreChart) enabled = false
      expand(key === 'open')
    }
    if (key.startsWith('detail-')) key = key.slice(7)
    if (key === 'pick') {
      pick = !pick
      put('sweep-pick', pick)
      if (!prev?.d) toast(pick ? '遇到扫弦时将使用拨片，分解和弦仍用手指' : '已恢复手指扫弦')
    }
    if (modes.includes(key)) {
      view = key
      put('hand-view', view)
      angle = 'front'
      scene?.reset()
    }
    if (key === 'tags') {
      marked = !marked
      if (view === 'teacher' && marked) scene?.reset()
    }
    if (['side', 'front', 'top', 'back', 'home', 'reset'].includes(key)) {
      angle = ['home', 'reset'].includes(key) ? 'front' : key
      scene?.reset()
    }
    if (key === 'less' || key === 'more') return scene.scale(key === 'more' ? 1.2 : 1 / 1.2)
    if (key === 'prev' || key === 'next') {
      const delta = key === 'prev' ? -1 : 1
      let i = frameIndex(frames, player.time)
      do {
        i += delta
      } while (frames[i] && !frames[i].notes.length)
      if (!frames[i]) return toast(delta < 0 ? '已是第一个音' : '已是最后一个音')
      return go(frames[i])
    }
    sync()
    update(...data, true)
  }
  sync()
  return {
    act,
    update,
    get expanded() {
      return expanded
    },
  }
}
