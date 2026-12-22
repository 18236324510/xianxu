import { mountHands, handToggle, handPanel, widePanel } from './hands/viewer.js'
import notices from '../THIRD_PARTY.txt'
import logo from '../public/logo.svg'
import cover from '../public/cover.svg'
import baseAudio from '../local/practice/hometown.m4a'
import bars from '../local/practice/reference.json'
import wave from '../local/practice/wave.json'
import workerSource from '../local/generated/worker.generated.js'
import { icon, btn, esc, pretty, fmt, toggle, sectionLetter, $, $$ } from './ui.js'
import {
  clamp,
  barTime,
  barIndex,
  stepSec,
  barSec,
  dictionary,
  tuning,
  simplified,
  pattern,
  freq,
  pitch,
  chordAt,
  notesAt,
} from './music.js'
import { current, hand, score, diagram } from './score.js'
import {
  metronome,
  levelPanel,
  syncLevel,
  barLoop,
  stamp,
  loopPanel,
  switchLoopMode,
  readLoop,
} from './practice.js'
import { Player, unbase, estimatePitch } from './player.js'
import { allScores, saveScore, removeScore, getAudio, put, read } from './storage.js'
import { download, midi, musicXML } from './export.js'

const reference = {
  id: 'home',
  title: bars[0].study ? '日落练习曲' : '故乡',
  artist: bars[0].study ? '弦序' : '许巍',
  bpm: 71.03,
  offset: 0.35,
  capo: 3,
  beats: 4,
  key: 'Bb',
  bars,
  wave,
  duration: 315.07,
  sections: ['前奏', '主歌 A', '主歌 B', '副歌 A', '间奏', '主歌 C', '副歌 B', '副歌 C', '尾奏'].map(
    (name, i) => ({ name, start: [0, 16, 24, 32, 44, 52, 60, 72, 84][i] })
  ),
}
let library = [structuredClone(reference)],
  original,
  song,
  rawFile,
  homeFile
const playback = new Player()
const savedPractice = read('practice-settings', {})
playback.metro = savedPractice.metro ?? false
playback.count = savedPractice.count ?? false
playback.setMetroVolume(savedPractice.volume ?? 0.75)
let previousRange = null
function savePractice() {
  put('practice-settings', { metro: playback.metro, count: playback.count, volume: playback.metroVolume })
}
let prefs = {
  zoom: 100,
  diagrams: true,
  vocal: true,
  cross: false,
  follow: true,
  left: false,
  ...read('display', {}),
}
let easy = false,
  focus = false,
  page = 'studio',
  toastTimer,
  cleanup = null,
  activePop = '',
  hoverHold = 0,
  practiceClock = 0
const history = read('practice', {}),
  positions = read('positions', {})
const chevron = icon('ChevronDown', 15)
const modes = { guitar: '吉他示范', original: '原曲音频', mix: '原曲 + 吉他' }
const modeIcon = { guitar: 'Guitar', original: 'Headphones', mix: 'AudioLines' }
const coverArt = (s) =>
  s.id === 'home'
    ? cover
    : `<div class="alt-cover" style="--hue:${(s.title.codePointAt(0) * 73) % 360}">${icon('AudioLines', 36)}</div>`
document.body.innerHTML = `
<header><div class="wrap head">
  <div class="brand">${logo}弦序</div>
  <nav>${btn('studio', 'Guitar', '练习室', 'selected')}${btn('library', 'Library', '曲谱库')}${btn('stats', 'ChartNoAxesColumn', '练习记录')}</nav>
  <div class="spacer"></div>${btn('tune', 'Tune', '调音器', 'tool', '吉他调音器', 19)}<div class="vr"></div>${btn('import', 'Plus', '导入音频', 'primary')}
</div></header>
<main class="wrap">
 <div id="studio">
  <div class="song-title"><div class="art"></div><div class="titles"><div class="title-line"><h1></h1>${btn('heart', 'Heart', '', 'round', '收藏曲谱', 20)}</div><div id="meta"></div></div><div class="spacer"></div>
  ${btn('edit', 'SquarePen', '编辑曲谱', 'light')}${btn('export', 'Download', '导出' + chevron, 'light')}</div>
  <div class="desk">
   <section id="sheet">
    <div class="toolbar">
      <div class="tabs">${btn('normal', '', '原版谱', 'on')}${btn('easy', '', '简易谱')}</div>
      <div class="vr"></div>${btn('display', 'SlidersHorizontal', '显示' + chevron, 'tool')}
      <div class="spacer"></div><div class="zoom">${btn('smaller', 'Minus', '', 'round', '缩小', 16)}${btn('zoom', '', '100%', '', '还原缩放')}${btn('bigger', 'Plus', '', 'round', '放大', 16)}</div>
      <div class="vr"></div>${btn('focus', 'Maximize', '', 'round', '专注模式', 18)}
    </div>
    <div class="paper"><div id="music"></div></div>
    <div id="count" hidden></div><button class="locate" data-act="locate" hidden>${icon('Target', 16)} 回到播放位置</button>
   </section>
   <aside><section class="chord-card"><h2>${icon('Guitar', 19)} 和弦指法<div class="spacer"></div>${handToggle}${btn('guide', 'CircleHelp', '', 'round', '新手读谱指南', 17)}</h2><div id="hand"></div>${handPanel}</section>
    <section class="parts"><h2>${icon('ListMusic', 19)} 段落练习<div class="spacer"></div><small id="totalBars"></small></h2><div id="parts"></div></section>
   </aside>
  </div>
  ${widePanel}
 </div>
 <div id="other" hidden></div>
</main>
<footer><div class="wrap">
  <div class="track"><time id="elapsed">00:00</time><div class="wave" role="slider" aria-label="进度" tabindex="0"><canvas></canvas><i></i><div id="range"></div></div><time id="duration"></time></div>
  <div class="controls">
    <div class="left">${btn('mode', 'Guitar', '吉他示范' + chevron, 'tool')}<div class="vr"></div>${btn('speed', 'Gauge', '1.0×' + chevron, 'tool', '调整速度')}</div>
    <div class="transport">${btn('loop', 'Repeat', 'A–B<span>循环</span>', 'practice-tool', 'A–B 循环 (L)', 19)}${btn('prev', 'SkipBack', '', 'round', '上一小节 (←)', 21)}
    ${btn('play', 'Play', '', 'round bigplay', '播放 / 暂停（空格）', 24)}
    ${btn('next', 'SkipForward', '', 'round', '下一小节 (→)', 21)}${btn('count', 'Timer', '<span>预备</span>4 拍', 'practice-tool', '播放前预备 4 拍 (C)', 19)}</div>
    <div class="right">${metronome}<div class="vr"></div><div class="sound">${btn('mute', 'Volume2', '', 'round', '静音', 19)}<input id="volume" type="range" aria-label="总音量" min="0" max="100" value="76"></div><div class="vr"></div>${btn('keys', 'Keyboard', '', 'round', '快捷键', 21)}</div>
  </div>
</div></footer>
<div id="popover" hidden></div><dialog></dialog><div id="toast" role="status"></div><div id="print"></div><div id="drop" hidden>${icon('CloudUpload', 54)}松开来导入音频</div>`
const act = (id) => $('[data-act="' + id + '"]')
const paper = $('.paper'),
  pop = $('#popover'),
  dialog = $('dialog'),
  waveBox = $('.wave')
function toast(s) {
  clearTimeout(toastTimer)
  const host = dialog.open ? dialog : document.body
  host.append($('#toast'))
  $('#toast').textContent = s
  $('#toast').classList.add('show')
  toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 3200)
}
const hands = mountHands(playback, toast)
function modal(title, body, cls = '') {
  closePop()
  if (cleanup) {
    cleanup()
    cleanup = null
  }
  document.body.append($('#toast'))
  dialog.className = cls
  dialog.innerHTML =
    '<div class="modal-title">' +
    esc(title) +
    '<div class="spacer"></div>' +
    btn('close', 'X', '', 'round', '关闭', 20) +
    '</div>' +
    body
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}
function close() {
  cleanup?.()
  cleanup = null
  document.body.append($('#toast'))
  dialog.close()
  dialog.innerHTML = ''
}
dialog.addEventListener('cancel', (e) => {
  e.preventDefault()
  close()
})
dialog.addEventListener('click', (e) => {
  if (
    (e.target === dialog && e.clientX < dialog.getBoundingClientRect().left) ||
    (e.target === dialog && e.clientX > dialog.getBoundingClientRect().right)
  )
    close()
})
window.addEventListener('resize', positionPopup)
function closePop() {
  if (activePop) act(activePop)?.setAttribute('aria-expanded', 'false')
  pop.hidden = true
  activePop = ''
}
function popup(id, html) {
  if (activePop === id) {
    closePop()
    return
  }
  closePop()
  $('#toast').classList.remove('show')
  activePop = id
  act(id).setAttribute('aria-expanded', 'true')
  pop.innerHTML = html
  pop.hidden = false
  positionPopup()
}
function positionPopup() {
  if (!activePop) return
  const b = act(activePop).getBoundingClientRect(),
    above = b.top > innerHeight / 2,
    top = activePop === 'loop' ? waveBox.getBoundingClientRect().top : b.top
  pop.style.left =
    clamp(b.left + b.width / 2 - pop.offsetWidth / 2, 12, innerWidth - pop.offsetWidth - 12) + 'px'
  pop.style.top =
    clamp(above ? top - pop.offsetHeight - 12 : b.bottom + 9, 8, innerHeight - pop.offsetHeight - 8) + 'px'
}
const item = (id, i, label, selected = false) =>
  btn(
    id,
    i,
    label + (selected ? '<span class="spacer"></span>' + icon('Check', 16) : ''),
    'choice' + (selected ? ' checked' : '')
  )
function switchPage(p) {
  page = p
  $('#studio').hidden = p !== 'studio'
  $('#other').hidden = p === 'studio'
  $$('nav button').forEach((x) => x.classList.toggle('selected', x.dataset.act === p))
  if (p === 'studio') {
    renderScore()
    locate()
  }
  if (p === 'library') showLibrary()
  if (p === 'stats') stats()
}
async function persist(s, blob) {
  try {
    await saveScore(s, blob)
    return true
  } catch {
    toast('本地存储空间不足，修改仅在本次打开时有效。')
    return false
  }
}
async function openSong(s, blob, restore = false) {
  if (!s) return
  if (!blob && s.id === 'home') blob = homeFile ??= new Blob([unbase(baseAudio)], { type: 'audio/mp4' })
  if (!blob) blob = await getAudio(s.id)
  if (!blob) {
    toast('找不到本地原音，请重新导入。')
    if (!song) await openSong(library.find((x) => x.id === 'home'))
    return
  }
  if (song) savePosition()
  if (hands.expanded) hands.act('close')
  playback.pause()
  previousRange = null
  rawFile = blob
  original = s
  easy = false
  song = s
  const pos = restore ? positions[s.id] || 0 : 0
  playback.load(s, blob, pos >= s.duration - 1 ? 0 : pos)
  put('current', s.id)
  switchPage('studio')
  refreshTitle()
  drawWave()
  renderScore()
  locate()
}
function refreshTitle() {
  $('.art').innerHTML = coverArt(song)
  $('h1').textContent = song.title
  document.title = song.title + ' · 弦序吉他练习室'
  act('heart').classList.toggle('loved', !!song.favorite)
  act('heart').setAttribute('aria-pressed', String(!!song.favorite))
  act('heart').title = song.favorite ? '取消收藏' : '收藏曲谱'
  $('#meta').innerHTML =
    `<span>${esc(song.artist || '本地音频')}</span><i></i><span>${icon('Music2', 15)} ${Math.round(song.bpm)} BPM</span><i></i><span>${song.beats}/4 拍</span><i></i><span>原调 ${pretty(song.key)}</span><i></i><span>${song.capo ? '变调夹 ' + song.capo + ' 品' : '不夹变调夹'}</span>`
  $('#duration').textContent = fmt(song.duration)
  showSections()
  lastSection = -1
  update(true)
}
let barNodes = [],
  lastIndex = -1,
  lastChord = '',
  lastSection = -1,
  lastPaint = 0
function renderScore() {
  if (!song || page !== 'studio') return
  const node = $('#music')
  act('normal').classList.toggle('on', !easy)
  act('easy').classList.toggle('on', easy)
  act('zoom').textContent = prefs.zoom + '%'
  node.classList.toggle('compact', !prefs.diagrams)
  node.innerHTML = score(song, prefs, node.clientWidth)
  barNodes = $$('.bar', node)
  lastIndex = -1
  lastChord = ''
  update(true)
}
function locate(scroll = false) {
  if (page !== 'studio' || !song) return
  const b = barNodes[barIndex(song, playback.time)]
  if (!b) return
  const sys = b.closest('.system'),
    r = paper.getBoundingClientRect(),
    br = sys.getBoundingClientRect()
  if (br.bottom > r.bottom - 10 || br.top < r.top + 2 || !scroll) {
    const top = br.top - r.top + paper.scrollTop - 20
    paper.scrollTo({ top, behavior: scroll ? 'smooth' : 'instant' })
  }
  hoverHold = 0
  $('.locate').hidden = true
}
function update(force = false) {
  if (!song) return
  const t = playback.time,
    p = clamp(t / song.duration, 0, 1)
  $('#elapsed').textContent = fmt(t)
  if (activePop === 'loop') updateLoopStatus(t)
  waveBox.style.setProperty('--p', p * 100 + '%')
  waveBox.setAttribute('aria-valuenow', Math.round(p * 100))
  const lead = playback.lead
  $('#count').hidden = !lead
  if (lead) $('#count').textContent = lead
  if (force) {
    syncLevel(playback.metroVolume)
    act('play').innerHTML = icon(playback.active ? 'Pause' : 'Play', 24, true)
    for (const k of ['metro', 'loop', 'count']) {
      act(k).classList.toggle('active', !!playback[k])
      act(k).setAttribute('aria-pressed', String(!!playback[k]))
    }
    act('mode').innerHTML = icon(modeIcon[playback.mode]) + modes[playback.mode] + chevron
    act('speed').innerHTML =
      icon('Gauge') +
      (Number.isInteger(playback.rate) ? playback.rate.toFixed(1) : playback.rate) +
      '×' +
      chevron
    act('mute').innerHTML = icon(playback.volume ? 'Volume2' : 'VolumeX', 19)
    $('#volume').value = playback.volume * 100
    $('#volume').style.setProperty('--v', playback.volume * 100 + '%')
    const [a, b] = playback.bounds
    $('#range').style.cssText = playback.loop
      ? 'left:' + (a / song.duration) * 100 + '%;width:' + ((b - a) / song.duration) * 100 + '%'
      : 'display:none'
    drawWave()
  }
  if (page !== 'studio') return
  const { index, c, section, next, t: step, bar: measure } = current(song, t)
  if (!barNodes[index]) return
  if (force || lastIndex !== index) {
    barNodes[lastIndex]?.classList.remove('current')
    barNodes[index].classList.add('current')
    if (playback.active && prefs.follow && performance.now() > hoverHold && lastIndex !== index) locate(true)
    lastIndex = index
    if (force)
      barNodes.forEach((v, i) =>
        v.classList.toggle('looped', !!playback.loop && i >= playback.loop.from && i <= playback.loop.to)
      )
  }
  if (lastChord !== c + '|' + next) {
    $('#hand').innerHTML = hand(c, next, prefs.left)
    lastChord = c + '|' + next
  }
  hands.update(song, t, playback.active && !lead, prefs.left, force)
  const event = measure.events.findLast((e) => e.t <= step)
  const hit = playback.active && !lead && t >= song.offset && event && step - event.t < 0.85
  const hitKey = hit ? index + '/' + event.t : ''
  if (force || $('#hand').dataset.hit !== hitKey) {
    $('#hand').dataset.hit = hitKey
    const notes = hit ? notesAt(measure, event) : []
    $$('.pluck').forEach((g) =>
      g.classList.toggle(
        'hit',
        notes.some(([i]) => i === +g.dataset.string)
      )
    )
  }
  if (section !== lastSection) {
    highlightSection(section)
    lastSection = section
  }
  const bar = barNodes[index],
    w = bar.clientWidth
  const start = (13 * prefs.zoom) / 100
  const x = clamp(start + ((w - 2 * start) * step) / (song.beats * 4 - 1), 0, w - 2)
  bar.style.setProperty('--cursor', x + 'px')
  if (hoverHold && performance.now() > hoverHold && prefs.follow && playback.active) locate(true)
}
function drawWave() {
  if (!song) return
  const cv = $('canvas', waveBox),
    ctx = cv.getContext('2d'),
    w = waveBox.clientWidth,
    h = waveBox.clientHeight
  const d = devicePixelRatio
  cv.width = w * d
  cv.height = h * d
  ctx.scale(d, d)
  ctx.lineWidth = 2.4
  ctx.lineCap = 'round'
  const n = Math.ceil(w / 4)
  for (let k = 0; k < n; k++) {
    const v = song.wave[Math.floor((k / n) * song.wave.length)]
    const amp = 1 + (v * (h - 4)) / 205
    ctx.strokeStyle = k / n < playback.time / song.duration ? '#fc602b' : '#c7c7c6'
    ctx.beginPath()
    ctx.moveTo(2 + 4 * k, h / 2 - amp)
    ctx.lineTo(2 + 4 * k, h / 2 + amp)
    ctx.stroke()
  }
}
function loopFrame(now) {
  if (playback.active) {
    update()
    if (now - lastPaint > 110) {
      drawWave()
      lastPaint = now
    }
  }
  requestAnimationFrame(loopFrame)
}
function savePosition() {
  if (!song) return
  positions[song.id] = playback.time
  put('positions', positions)
  put('practice', history)
}
function dayKey(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
setInterval(() => {
  if (!playback.active || playback.lead) return
  const d = (history[dayKey()] ??= {})
  const entry = (d[song.id] ??= { name: song.title, seconds: 0 })
  entry.seconds++
  if (++practiceClock % 5 === 0) {
    savePosition()
    if (page === 'stats') stats()
  }
}, 1000)
window.addEventListener('pagehide', savePosition)
waveBox.onpointerdown = (e) => {
  waveBox.setPointerCapture(e.pointerId)
  scrub(e)
}
waveBox.onpointermove = (e) => {
  if (waveBox.hasPointerCapture(e.pointerId)) scrub(e)
}
function scrub(e) {
  playback.seek(((e.clientX - waveBox.getBoundingClientRect().left) / waveBox.clientWidth) * song.duration)
  locate()
}
pop.oninput = (e) => {
  if (activePop === 'loop') {
    $('.loop-error').hidden = true
    updateLoopPanel()
    return
  }
  if (e.target.id !== 'metro-volume') return
  playback.setMetroVolume(+e.target.value / 100)
  syncLevel(playback.metroVolume)
  savePractice()
}
$('#volume').oninput = (e) => {
  playback.setVolume(e.target.value / 100)
  update(true)
}
paper.onwheel = () => {
  hoverHold = performance.now() + 5000
  $('.locate').hidden = false
}
paper.onscroll = () => {
  const r = barNodes[lastIndex]?.getBoundingClientRect(),
    s = paper.getBoundingClientRect()
  $('.locate').hidden = !r || (r.bottom > s.top && r.top < s.bottom)
}
new ResizeObserver(() => {
  if (song && page === 'studio') {
    renderScore()
    locate()
  }
  drawWave()
}).observe($('.desk'))
function selectVersion(simple) {
  if (easy === simple) return
  easy = simple
  song = easy ? simplified(original) : original
  const pos = playback.time,
    loop = playback.loop,
    play = playback.active
  playback.load(song, rawFile, pos)
  playback.loop = loop
  renderScore()
  locate()
  if (play) playback.play(false)
  if (simple) toast('简易谱 · 每拍向下扫一次，先练稳换和弦')
}
function setLoop(a, b) {
  applyLoop(barLoop(song, a, b))
}
function applyLoop(range) {
  if (range.end <= range.start) return toast('此位置已超出音频范围')
  const wasPlaying = playback.active
  playback.repeats = 0
  playback.loop = range
  previousRange = range
  playback.seek(range.start)
  locate()
  const label =
    range.mode === 'time'
      ? stamp(range.start) + ' – ' + stamp(range.end)
      : '第 ' + (range.from + 1) + (range.from === range.to ? '' : ' – ' + (range.to + 1)) + ' 小节'
  toast('循环 ' + label + (wasPlaying ? '' : ' · 按空格播放'))
}
function cancelLoop() {
  playback.loop = null
  update(true)
  toast('已取消循环')
}
function jump(i) {
  playback.seek(barTime(song, clamp(i, 0, song.bars.length - 1)))
  locate(true)
}
function highlightSection(index) {
  const list = $('#parts')
  if (!list) return
  $$('#parts button').forEach((b, i) => b.classList.toggle('active', index === i))
  const b = act('part-' + index)
  if (
    b &&
    (b.offsetTop + b.offsetHeight > list.scrollTop + list.clientHeight || b.offsetTop < list.scrollTop)
  )
    list.scrollTop = b.offsetTop - 8
}
function showSections() {
  const sections = song.sections
    .map(
      (s, j) =>
        `<button data-act="part-${j}"><i>${sectionLetter(j)}</i>${esc(s.name)}<span class="spacer"></span><span class="playing">${icon('AudioLines', 16)}</span><time>${fmt(j ? barTime(song, s.start) : 0)}</time></button>`
    )
    .join('')
  $('#totalBars').textContent = '共 ' + song.bars.length + ' 小节'
  $('#parts').innerHTML = sections
}
function showDisplay() {
  popup(
    'display',
    '<h3>谱面显示</h3>' +
      [
        ['diagrams', '和弦图'],
        ['vocal', '简谱与歌词'],
        ['cross', '用 × 表示按和弦拨弦'],
        ['left', '左手吉他和弦图'],
        ['follow', '自动跟随播放'],
      ]
        .map(([k, s]) => toggle('pref-' + k, s, prefs[k]))
        .join('')
  )
}
function showLoop() {
  const i = barIndex(song, playback.time)
  const range = playback.loop || previousRange || barLoop(song, i, Math.min(song.bars.length - 1, i + 1))
  popup('loop', loopPanel(playback, range))
  if (activePop === 'loop') {
    switchLoopMode(range.mode)
    updateLoopPanel()
  }
}
function updateLoopStatus(t) {
  $('#loop-status').textContent = !$('#time-fields').hidden
    ? stamp(t)
    : playback.loop
      ? '已练 ' + playback.repeats + ' 遍'
      : ''
  act('loop-off').hidden = !playback.loop
  $('#loop-label').textContent = playback.loop ? '更新循环' : '设置循环'
}
function updateLoopPanel() {
  updateLoopStatus(playback.time)
  const tip = $('.speed-tip', pop)
  if (tip) tip.hidden = !$('#autoRate').checked
  positionPopup()
}
function handleLoopAction(action, now) {
  if (action === 'loop-off') {
    closePop()
    return cancelLoop()
  }
  if (action === 'loop-bars' || action === 'loop-time') {
    switchLoopMode(action.slice(5))
    return updateLoopPanel()
  }
  if (action === 'mark-a' || action === 'mark-b') {
    $('#time-' + action.slice(-1)).value = stamp(playback.time)
    $('.loop-error').hidden = true
    return updateLoopPanel()
  }
  let range
  if (action === 'loop-one') range = barLoop(song, now.index, now.index)
  if (action === 'loop-part')
    range = barLoop(
      song,
      song.sections[now.section].start,
      (song.sections[now.section + 1]?.start ?? song.bars.length) - 1
    )
  if (action === 'loop-set') range = readLoop(song)
  if (typeof range === 'string') {
    $('.loop-error').textContent = range
    $('.loop-error').hidden = false
    return updateLoopPanel()
  }
  if (!range) return
  playback.accelerate = $('#autoRate').checked
  if (playback.accelerate && playback.rate >= 1) playback.rate = 0.6
  closePop()
  applyLoop(range)
}
function toggleFocus() {
  focus = !focus
  document.body.classList.toggle('focus', focus)
  act('focus').innerHTML = icon(focus ? 'Minimize' : 'Maximize')
  act('focus').title = focus ? '退出专注模式' : '专注模式'
  if (!focus) highlightSection(lastSection)
}
document.addEventListener('pointerdown', (e) => {
  // Keep both time marks editable while the user seeks or pauses to find B.
  if (
    activePop === 'loop' &&
    !$('#time-fields').hidden &&
    e.target.closest('.wave,[data-act="play"],[data-act="prev"],[data-act="next"]')
  )
    return
  if (!pop.hidden && !pop.contains(e.target) && !e.target.closest('[data-act="' + activePop + '"]'))
    closePop()
})
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-act]')?.dataset.act
  const chord = e.target.closest('[data-chord]'),
    str = e.target.closest('[data-string]'),
    bar = e.target.closest('.bar')
  if (!song) return
  const now = current(song, playback.time)
  if (chord) return playback.preview(chord.dataset.chord, song.capo)
  if (str) return playback.preview(now.c, song.capo, +str.dataset.string)
  if (bar) {
    const i = +bar.dataset.index
    if (e.shiftKey) setLoop(Math.min(now.index, i), Math.max(now.index, i))
    else {
      const rect = bar.getBoundingClientRect()
      const step = clamp(
        Math.round(((e.clientX - rect.left - 13) / (rect.width - 26)) * (4 * song.beats - 1)),
        0,
        4 * song.beats - 1
      )
      const at = e.target.closest('.staff') ? step : 0
      playback.seek(barTime(song, i) + at * stepSec(song))
      if (!playback.active && e.target.closest('.staff')) {
        const b = song.bars[i],
          ev = b.events.find((v) => v.t === at)
        if (ev)
          playback.init().then(() => {
            for (const [s, f] of notesAt(b, ev))
              playback.pluck(tuning[s] + song.capo + f, playback.ctx.currentTime, 0.65, 0.9)
          })
      }
    }
    return
  }
  if (!a) return
  if (a === 'metro-level') {
    popup(a, levelPanel)
    syncLevel(playback.metroVolume)
    return
  }
  if (a === 'tick') return playback.init().then(() => playback.tick(playback.ctx.currentTime + 0.01, true))
  if (pop.contains(e.target) && activePop === 'loop') return handleLoopAction(a, now)
  if (pop.contains(e.target) && !a.startsWith('pref-')) closePop()
  if (a.startsWith('hands-')) return hands.act(a.slice(6))
  if (a === 'close') return close()
  if (['studio', 'library', 'stats'].includes(a)) return switchPage(a)
  if (a === 'play') {
    if (page !== 'studio') switchPage('studio')
    if (!playback.active && prefs.follow) locate(true)
    return playback.active ? playback.pause() : playback.play()
  }
  if (a === 'next' || a === 'prev') return jump(now.index + (a === 'next' ? 1 : -1))
  if (a === 'mode')
    return popup(
      a,
      '<h3>播放音源</h3>' +
        Object.keys(modes)
          .map((k) => item('audio-' + k, modeIcon[k], modes[k], playback.mode === k))
          .join('')
    )
  if (a.startsWith('audio-'))
    return playback.restart(() => {
      playback.mode = a.slice(6)
      playback.setVolume(playback.volume)
    })
  if (a === 'speed')
    return popup(
      a,
      '<h3>播放速度</h3>' +
        [0.4, 0.5, 0.6, 0.75, 0.85, 1, 1.25, 1.5]
          .map((x) =>
            item('rate-' + x, '', x + '×　' + Math.round(song.bpm * x) + ' BPM', x === playback.rate)
          )
          .join('')
    )
  if (a.startsWith('rate-')) return playback.restart(() => (playback.rate = +a.slice(5)))
  if (a === 'mute') {
    if (playback.volume) playback.oldVol = playback.volume
    playback.setVolume(playback.volume ? 0 : playback.oldVol || 0.76)
    update(true)
    return
  }
  if (a === 'metro' || a === 'count') {
    playback[a] = !playback[a]
    if (a === 'count' && !playback.count && playback.lead) playback.restart()
    savePractice()
    update(true)
    toast((a === 'metro' ? '节拍器' : '预备 4 拍') + (playback[a] ? '已开启' : '已关闭'))
    return
  }
  if (a === 'loop') return showLoop()
  if (a === 'listen') return playback.preview(now.c, song.capo)
  if (a === 'locate') return locate()
  if (a === 'normal' || a === 'easy') return selectVersion(a === 'easy')
  if (a === 'focus') return toggleFocus()
  if (a === 'display') return showDisplay()
  if (a.startsWith('pref-')) {
    const k = a.slice(5)
    prefs[k] = !prefs[k]
    put('display', prefs)
    if (activePop === 'display') {
      activePop = ''
      showDisplay()
    }
    renderScore()
    if (k !== 'cross') locate()
    return
  }
  if (['zoom', 'bigger', 'smaller'].includes(a)) {
    prefs.zoom = a === 'zoom' ? 100 : clamp(prefs.zoom + (a === 'bigger' ? 10 : -10), 80, 150)
    put('display', prefs)
    renderScore()
    locate()
    return
  }
  if (a.startsWith('part-')) {
    playback.loop = null
    previousRange = null
    jump(song.sections[+a.slice(5)].start)
    return
  }
  if (a === 'heart') {
    song.favorite = original.favorite = !original.favorite
    persist(original)
    refreshTitle()
    return toast(song.favorite ? '已收藏到曲谱库' : '已取消收藏')
  }
  if (a === 'import') return importDialog()
  if (a === 'tune') return tuner()
  if (a === 'guide' || a === 'keys') return help(a)
  if (a === 'export')
    return popup(
      a,
      item('pdf', 'Printer', '打印 / 存为 PDF') +
        item('xml', 'FileMusic', '导出 MusicXML') +
        item('midi', 'Music2', '导出 MIDI')
    )
  if (a === 'pdf') return printScore()
  if (a === 'midi' || a === 'xml')
    return download(
      song.title + (easy ? ' - 简易谱' : '') + (a === 'midi' ? '.mid' : '.musicxml'),
      a === 'midi' ? midi(song) : musicXML(song)
    )
  if (a === 'edit') return editBar(now.index)
  if (a.startsWith('open-'))
    return openSong(
      library.find((s) => s.id === a.slice(5)),
      null,
      true
    )
  if (a.startsWith('delete-')) return confirmDelete(a.slice(7))
  if (a === 'about') return about()
})
document.addEventListener('keydown', (e) => {
  if (activePop && e.code === 'Escape') {
    e.preventDefault()
    act(activePop).focus()
    closePop()
    return
  }
  if (e.key === 'Enter' && activePop === 'loop' && e.target.tagName === 'INPUT') {
    e.preventDefault()
    act('loop-set').click()
    return
  }
  if (
    dialog.open ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey
  )
    return
  if (e.code === 'Escape') {
    if (hands.expanded) hands.act('close')
    else if (focus) toggleFocus()
    return
  }
  if (
    page === 'studio' &&
    (e.code === 'KeyH' || (hands.expanded && ['Comma', 'Period', 'KeyF'].includes(e.code)))
  ) {
    e.preventDefault()
    closePop()
    return hands.act(
      e.code === 'Comma' ? 'prev' : e.code === 'Period' ? 'next' : hands.expanded ? 'close' : 'open'
    )
  }
  const k = {
    Space: 'play',
    ArrowRight: 'next',
    ArrowLeft: 'prev',
    KeyM: 'metro',
    KeyL: 'loop',
    KeyC: 'count',
    KeyF: 'focus',
    KeyT: 'tune',
    KeyE: 'edit',
    Slash: 'keys',
  }[e.code]
  if (k && page === 'studio') {
    e.preventDefault()
    if (k === 'loop' && playback.loop) {
      closePop()
      cancelLoop()
    } else act(k).click()
  }
})
async function boot() {
  try {
    const saved = await allScores()
    library = [
      ...saved.filter((s) => s.id !== 'home').reverse(),
      saved.find((s) => s.id === 'home') || structuredClone(reference),
    ]
  } catch {
    toast('浏览器禁用了本地存储，曲谱只在本次打开时可用。')
  }
  await openSong(library.find((s) => s.id === read('current', 'home')) || library.at(-1), null, true)
  playback.onchange = () => {
    update(true)
    if (!playback.active) savePosition()
  }
  playback.onlap = (n, r) => toast('已循环 ' + n + ' 遍 · 已提速至 ' + Math.round(r * 100) + '%')
  playback.onError = toast
  requestAnimationFrame(loopFrame)
}
boot()
function importDialog(initial) {
  playback.pause()
  modal(
    '导入音频',
    `<p class="sub">选择一段录音，在这台电脑上生成吉他谱。音频不会上传。</p>
    <input type="file" id="file" accept="audio/*,.mp3,.wav,.m4a,.flac,.ogg,.aac" hidden>
    <button class="dropzone" id="browse">${icon('CloudUpload', 32)}<b>点击选择或拖入音频</b><span>MP3、M4A、WAV、FLAC、OGG</span></button>
    <h3>选择转谱方式</h3>
    <div class="styles">
    ${[
      ['pick', '分解和弦', '按识别的和弦编配八分音符伴奏，适合弹唱'],
      ['strum', '扫弦伴奏', '用常用扫弦节奏编配，适合练习节拍和换把'],
      ['tab', '逐音六线谱', '保留检测到的音高与节奏，适合清晰的独奏录音'],
    ]
      .map(
        ([k, s, d], i) =>
          `<label><input type="radio" name="arr" value="${k}" ${!i ? 'checked' : ''}><div><b>${s}</b><p>${d}</p></div></label>`
      )
      .join('')}</div>
    <div class="fields"><label>拍号<select id="meter"><option value="4">4/4 拍</option><option value="3">3/4 拍</option><option value="2">2/4 拍</option></select></label>
    <label>速度（BPM）<input id="tempo" type="number" min="35" max="240" placeholder="自动检测"></label></div>
    <p id="err" class="err"></p><div class="actions">${btn('close', '', '取消', 'light')}<button class="primary" id="start" disabled>${icon('AudioLines')} 生成吉他谱</button></div>`,
    'import'
  )
  let file
  function choose(f) {
    if (!f) return
    file = f
    $('#browse').innerHTML =
      icon('FileAudio', 28) +
      '<b>' +
      esc(f.name) +
      '</b><span>' +
      (f.size / 1048576).toFixed(1) +
      ' MB · 点击更换音频</span>'
    $('#start').disabled = false
  }
  $('#browse').onclick = () => $('#file').click()
  $('#file').onchange = (e) => choose(e.target.files[0])
  $('#start').onclick = () => {
    const tempo = +$('#tempo').value
    if (!$('#tempo').checkValidity()) {
      $('#err').textContent = '速度应为 35 至 240 之间的整数。'
      return
    }
    if (file) analyze(file, { style: $('[name=arr]:checked').value, beats: +$('#meter').value, bpm: tempo })
  }
  if (initial) choose(initial)
}
async function analyze(file, options) {
  modal(
    '正在生成吉他谱',
    `<div class="processing">${icon('AudioLines', 48)}<b>${esc(file.name)}</b><span id="progressText">读取本地音频…</span><progress max="1" value=".01"></progress></div><div class="actions">${btn('close', '', '取消生成', 'light')}</div>`
  )
  let cancelled = false,
    worker,
    url
  cleanup = () => {
    cancelled = true
    worker?.terminate()
    if (url) URL.revokeObjectURL(url)
  }
  function fail(msg) {
    if (cancelled) return
    modal(
      '没有完成转谱',
      '<p class="sub">' +
        esc(msg) +
        '</p><div class="actions">' +
        btn('import', 'FolderOpen', '重新选择', 'primary') +
        '</div>'
    )
  }
  try {
    const ctx = new OfflineAudioContext(1, 1, 22050)
    const decoded = await ctx.decodeAudioData(await file.arrayBuffer())
    if (cancelled) return
    if (decoded.duration < 1) return fail('请使用至少 1 秒的录音，以便识别音高和节奏。')
    const samples = new Float32Array(decoded.length)
    for (let ch = 0; ch < decoded.numberOfChannels; ch++) {
      const x = decoded.getChannelData(ch)
      for (let i = 0; i < x.length; i++) samples[i] += x[i] / decoded.numberOfChannels
    }
    url = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }))
    worker = new Worker(url)
    worker.onerror = () => fail('本地模型未能运行。请尝试较短的录音或重启应用。')
    worker.onmessage = async ({ data }) => {
      if (cancelled) return
      if (data.error) return fail(data.error)
      if (data.value) {
        $('progress').value = data.value
        $('#progressText').textContent =
          (data.value > 0.93 ? '匹配和弦与指法' : '分析音高与节拍') +
          ' · ' +
          Math.round(data.value * 100) +
          '%'
      }
      if (!data.song) return
      const s = {
        ...data.song,
        id: crypto.randomUUID(),
        title: file.name.replace(/\.[^.]+$/, ''),
        artist: '本地音频',
      }
      close()
      library.unshift(s)
      const saved = await persist(s, file)
      await openSong(s, file)
      if (saved) toast('已生成 ' + s.bars.length + ' 小节练习谱 · 可在「编辑曲谱」中校准')
    }
    worker.postMessage({ samples, options }, [samples.buffer])
  } catch (e) {
    console.error(e)
    fail('无法解码这个文件，请试试未受保护的 MP3、M4A 或 WAV 音频。')
  }
}
window.addEventListener('dragover', (e) => {
  e.preventDefault()
  if (!dialog.open) $('#drop').hidden = false
})
window.addEventListener('dragleave', (e) => {
  if (!e.relatedTarget) $('#drop').hidden = true
})
window.addEventListener('drop', (e) => {
  e.preventDefault()
  $('#drop').hidden = true
  if ((!dialog.open || $('#browse')) && e.dataTransfer.files.length) importDialog(e.dataTransfer.files[0])
})
function showLibrary() {
  $('#other').innerHTML =
    `<div class="page-head"><h1>曲谱库</h1>${btn('about', 'Info', '关于弦序', 'tool')}</div><section class="collection"><div class="row"><div class="tabs"><button id="all" class="on">全部曲谱</button><button id="fav">我的收藏</button></div><div class="spacer"></div><label class="search">${icon('Search', 17)}<input placeholder="搜索歌名或歌手"></label></div><div id="list"></div></section>`
  let fav = false
  function refresh() {
    $('#all').classList.toggle('on', !fav)
    $('#fav').classList.toggle('on', fav)
    const str = $('.search input').value.trim().toLowerCase()
    const rows = library.filter(
      (s) => (!fav || s.favorite) && (s.title + s.artist).toLowerCase().includes(str)
    )
    $('#list').innerHTML =
      rows
        .map(
          (s) => `<div class="entry">
      <button class="open-song" data-act="open-${s.id}"><div class="art">${coverArt(s)}</div><div><b>${esc(s.title)} ${s.favorite ? icon('Heart', 15, true) : ''}</b><p>${esc(s.artist)} · ${s.bars.length} 小节</p></div></button>
      <span>${{ pick: '分解和弦', strum: '扫弦伴奏', tab: '逐音六线谱' }[s.style] || '内置弹唱谱'}</span><span>${Math.round(s.bpm)} BPM</span><time>${fmt(s.duration)}</time>
      ${btn('open-' + s.id, 'CirclePlay', '开始练习', 'light')}${s.id === 'home' ? '<div class="round"></div>' : btn('delete-' + s.id, 'Trash2', '', 'round', '删除曲谱')}
    </div>`
        )
        .join('') || '<div class="empty">没有找到曲谱</div>'
  }
  $('#all').onclick = () => {
    fav = false
    refresh()
  }
  $('#fav').onclick = () => {
    fav = true
    refresh()
  }
  $('.search input').oninput = refresh
  refresh()
}
function confirmDelete(id) {
  const target = library.find((s) => s.id === id)
  if (!target || id === 'home') return
  modal(
    '从曲谱库删除？',
    '<p>将删除《' +
      esc(target.title) +
      '》和它在应用内的音频副本，电脑上的原始文件会保留。</p><div class="actions">' +
      btn('close', '', '取消', 'light') +
      '<button id="confirm" class="primary">删除</button></div>'
  )
  $('#confirm').onclick = async () => {
    try {
      await removeScore(id)
    } catch {
      toast('删除失败，请重试。')
      return
    }
    library = library.filter((s) => s.id !== id)
    close()
    if (id === song.id) await openSong(library.find((s) => s.id === 'home'))
    switchPage('library')
    toast('已删除曲谱')
  }
}
function stats() {
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - 6 + i)
    return dayKey(d)
  })
  const amounts = days.map((d) => Object.values(history[d] || {}).reduce((n, j) => n + j.seconds, 0))
  const sum = amounts.reduce((a, b) => a + b, 0)
  const track = {}
  days.forEach((d) =>
    Object.entries(history[d] || {}).forEach(([id, v]) => {
      track[id] = { name: v.name, n: (track[id]?.n || 0) + v.seconds }
    })
  )
  const duration = (n) => (n >= 60 ? Math.floor(n / 60) + ' 分 ' + (n % 60) + ' 秒' : n + ' 秒')
  $('#other').innerHTML =
    `<div class="page-head"><h1>练习记录</h1><span class="sub">按实际播放时长统计 · 仅保存在本机</span></div>
    <div class="stats"><section><h2>${icon('ChartColumn')} 最近七天</h2>
      <div class="metrics"><div>今日练习<b>${duration(amounts[6])}</b></div><div>七天累计<b>${duration(sum)}</b></div><div>练习天数<b>${amounts.filter(Boolean).length} 天</b></div></div>
      <div class="chart">${days.map((d, i) => `<div title="${duration(amounts[i])}"><i style="height:${4 + (amounts[i] * 135) / Math.max(60, ...amounts)}px"></i>${i === 6 ? '今天' : d.slice(5).replace('-', '/')}</div>`).join('')}</div>
    </section><section><h2>${icon('Guitar')} 本周练习曲目</h2>${
      Object.entries(track)
        .sort((a, b) => b[1].n - a[1].n)
        .map(
          ([id, v]) =>
            `<div class="played"><b>${esc(v.name)}</b><span>${duration(v.n)}</span>${library.some((s) => s.id === id) ? btn('open-' + id, 'CirclePlay', '', 'round', '继续练习') : ''}</div>`
        )
        .join('') || '<p class="empty">播放一首曲谱后，这里会记录练习时长。</p>'
    }</section></div>`
}
function help(a) {
  if (a === 'keys')
    return modal(
      '键盘快捷键',
      Object.entries({
        播放或暂停: '空格',
        '上一小节 / 下一小节': '←　→',
        'A–B 循环': 'L',
        '预备 4 拍': 'C',
        节拍器: 'M',
        调音器: 'T',
        编辑当前小节: 'E',
        放大或收起动态指法: 'H',
        '动态指法上一音 / 下一音': ',　.',
        专注模式: 'F',
        快捷键: '?',
        退出窗口: 'Esc',
      })
        .map(([s, k]) => '<div class="shortcut">' + s + '<kbd>' + k + '</kbd></div>')
        .join('')
    )
  modal(
    '新手读谱指南',
    `<div class="guide">
    <h3>先调弦，再夹变调夹</h3><p>先取下变调夹，打开调音器。从最粗的 6 弦到最细的 1 弦，依次调到 E A D G B E。${song.capo ? '本曲再夹第 ' + song.capo + ' 品，夹子右边第一格就是谱上的 1 品。' : '本曲不用夹变调夹。'}</p>
    <h3>左手看和弦图</h3><p>竖线是琴弦，横线是品丝。○ 代表空弦，× 代表不弹。圆点上的 1 到 4 分别是食指、中指、无名指和小指。点击图上的弦，逐个听清每个音。</p>
    <h3>右手看六线谱</h3><p>最上面是最细的 1 弦，最下面是最粗的 6 弦。数字代表品位，0 为空弦。同一列同时拨，↓ 从粗弦扫到细弦，↑ 反过来。六线谱里的 × 表示按上方和弦拨这根弦。一条连线是八分音符，两条是十六分音符。</p>
    <h3>动态指法</h3><p>点「动态」查看指板和双手，按 H 放大。拖动模型可换角度，滚轮缩放，双击复位。数字 1 至 4 对应按弦的食指到小指。拨弦的 P、i、m、a 分别对应拇指、食指、中指和无名指。右手分工和手型是根据曲谱推算的练习建议。用逗号、句号键逐音试听。</p>
    <h3>一次只练两个小节</h3><p>点一下起始小节，再按住 Shift 点结束小节即可循环。也可以点播放栏的「A–B 循环」，按小节或时间设置起点和终点。循环菜单里可以勾选每三遍提速 5%，从慢速练到原速。先跟着预备拍练下扫，连续三遍不掉拍后，把速度加到 0.75×。</p>
    </div><div class="actions">${btn('close', '', '知道了', 'light')}<button class="primary" id="firstSteps">半速练当前两小节</button></div>`
  )
  $('#firstSteps').onclick = () => {
    close()
    const i = barIndex(song, playback.time)
    playback.pause()
    selectVersion(true)
    playback.rate = 0.5
    playback.count = true
    playback.metro = true
    savePractice()
    playback.mode = 'guitar'
    setLoop(i, Math.min(song.bars.length - 1, i + 1))
    $('#toast').classList.remove('show')
    playback.play()
  }
}
function about() {
  modal(
    '弦序 · 吉他练习室',
    `<div class="guide"><p>版本 1.5 · 本地运行。曲谱、音频副本和练习时长保存在本机。清理应用数据或浏览器存储会删除这些记录。</p>
    <h3>自动转谱的边界</h3><p>模型提取多声音高，程序据此估算速度和和弦。伴奏按常用手型及节奏重新编配。独奏模式将音符量化到十六分音符。人声、鼓和多乐器混音可能造成错音。请对照原音校准。</p>
    <h3>音源与致谢</h3><p>${bars[0].study ? '《日落练习曲》由程序合成，用于分解和弦与扫弦训练。' : '内置《故乡》按用户提供的录音和弹唱谱整理，仅供个人练习。'}吉他采样来自 Iowa，由 nbrosowsky 的 tonejs-instruments 项目整理，CC BY 3.0 授权，播放时裁掉起始静音并变调。模型使用 Spotify Basic Pitch，推理使用 TensorFlow.js，图标来自 Lucide。</p><details><summary>第三方许可</summary><pre>${esc(notices)}</pre></details></div>`
  )
}
function tuner() {
  playback.pause()
  modal(
    '吉他调音器',
    `<div class="sub">标准调弦 · A4 = 440 Hz　请先取下变调夹</div>
  <div class="meter">
    <div id="tuneNote">—</div><div id="hz">拨一根空弦，让琴声自然延续</div>
    <div class="tuning-scale"><i></i><span></span></div>
    <div class="meter-label"><span>偏低 −50</span><b>0</b><span>+50 偏高</span></div>
    <div id="feedback">也可以点击下方琴弦试听标准音</div></div>
    <div class="strings">${tuning.map((n, i) => `<button data-midi="${n}"><b>${pitch(n)}</b>${6 - i} 弦</button>`).join('')}</div>
    <button id="mic" class="primary wide">${icon('Mic')} 开启麦克风调音</button>
    <p class="privacy">音频仅实时分析，关闭窗口后停止监听。</p>`
  )
  let stream,
    raf,
    closed = false
  cleanup = () => {
    closed = true
    cancelAnimationFrame(raf)
    stream?.getTracks().forEach((t) => t.stop())
    playback.quiet()
  }
  const select = (m) =>
    $$('.strings button').forEach((b) => b.classList.toggle('active', +b.dataset.midi === m))
  $$('.strings button').forEach(
    (b) =>
      (b.onclick = async () => {
        const m = +b.dataset.midi
        playback.quiet()
        await playback.init()
        select(m)
        playback.pluck(m, playback.ctx.currentTime, 1, 2.8)
        if (!stream) {
          $('#tuneNote').textContent = pitch(m)
          $('#hz').textContent = freq(m).toFixed(1) + ' Hz · 标准音'
        }
      })
  )
  $('#mic').onclick = async () => {
    try {
      if (stream) return close()
      $('#mic').disabled = true
      await playback.init()
      if (closed) return
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, autoGainControl: false, noiseSuppression: false },
      })
      if (closed) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      const ctx = playback.ctx,
        an = ctx.createAnalyser()
      an.fftSize = 4096
      ctx.createMediaStreamSource(stream).connect(an)
      const a = new Float32Array(4096)
      let stamp = 0,
        signal = 0
      $('#mic').disabled = false
      $('#mic').textContent = '结束调音'
      $('#feedback').textContent = '正在听，请拨弦'
      const detect = (ms) => {
        raf = requestAnimationFrame(detect)
        if (ms - stamp < 70) return
        stamp = ms
        an.getFloatTimeDomainData(a)
        const f = estimatePitch(a, ctx.sampleRate)
        if (!f) {
          if (ms - signal > 1200) {
            $('#feedback').textContent = '等待清晰的单音…'
            $('#tuneNote').textContent = '—'
            $('#hz').textContent = '请单独拨响一根空弦'
            select(0)
          }
          return
        }
        signal = ms
        const m = tuning.reduce((x, y) =>
          Math.abs(Math.log(f / freq(x))) < Math.abs(Math.log(f / freq(y))) ? x : y
        )
        const cents = Math.round(1200 * Math.log2(f / freq(m)))
        select(m)
        $('#tuneNote').textContent = pitch(m)
        $('#hz').textContent = f.toFixed(1) + ' Hz　' + (cents > 0 ? '+' : '') + cents + ' 音分'
        $('.tuning-scale i').style.left = clamp(cents + 50, 1, 99) + '%'
        $('.meter').classList.toggle('ok', Math.abs(cents) <= 5)
        $('#feedback').textContent =
          Math.abs(cents) <= 5 ? '音准合适' : cents > 0 ? '音偏高，稍微放松琴弦' : '音偏低，缓慢拧紧琴弦'
      }
      raf = requestAnimationFrame(detect)
    } catch {
      if (!closed) {
        $('#feedback').textContent = '无法访问麦克风，请检查系统权限或用标准音调弦。'
        $('#mic').disabled = false
      }
    }
  }
}
function editBar(index) {
  playback.pause()
  const s = original,
    bar = structuredClone(s.bars[index])
  const size = s.beats * 4
  const changes = bar.changes,
    sec = s.sections.findLast((x) => x.start <= index)
  const chordOptions = (c) =>
    Object.keys(dictionary)
      .map(
        (k) => '<option value="' + esc(k) + '" ' + (c === k ? 'selected' : '') + '>' + pretty(k) + '</option>'
      )
      .join('')
  modal(
    '编辑曲谱',
    `
    <div class="fields details"><label>曲名<input id="title" maxlength="80" value="${esc(s.title)}"></label><label>歌手<input id="artist" maxlength="26" value="${esc(s.artist)}"></label>
    <label>原调<input id="key" maxlength="8" value="${esc(s.key)}"></label>
    <label>速度 BPM<input id="bpm" type="number" step=".01" min="30" max="260" value="${s.bpm}"></label>
    <label>首拍偏移（秒）<input id="offset" type="number" step=".001" min="0" max="${s.duration}" value="${s.offset.toFixed(3)}"></label>
    <label>变调夹（品）<input id="capo" type="number" value="${s.capo}" min="0" max="12"></label></div>
    <hr><div class="row"><h2>第 ${index + 1} 小节</h2><span class="sub">修改原版谱 · ${esc(sec.name)}</span><div class="spacer"></div>
    <button id="audition" class="light">${icon('Volume2', 16)} 试听本小节</button></div>
    <div class="fields"><label>起始和弦<select id="chord">${chordOptions(changes[0].c)}</select></label>
    <label>第二和弦<select id="chord2"><option value="">不切换</option>${chordOptions(changes[1]?.c)}</select></label>
    <label>切换位置<select id="changeAt">${Array.from({ length: size - 1 }, (_, i) => `<option value="${i + 1}" ${i + 1 === (changes[1]?.t ?? size / 2) ? 'selected' : ''}>第 ${(i + 1) / 4 + 1} 拍</option>`).join('')}</select></label>
    <label>节奏型<select id="pattern"><option value="keep">原有指法</option><option value="basic">每拍下扫</option><option value="pick">分解和弦</option><option value="strum">扫弦伴奏</option><option value="rest">清空本小节</option></select></label></div>
    <div id="editor"></div><p class="sub">点击格子输入 0–20 品，× 跟随和弦，删除数字清空。点最下行切换下扫、上扫或清除。</p>
    <div class="fields"><label>段落名称<input id="sectionName" maxlength="20" value="${esc(sec.name)}"></label><label style="flex:2">本小节歌词<input id="lyrics" maxlength="${size}" value="${esc(bar.vocal.map((v) => v[2]).join(''))}" placeholder="可选，按音节自动分配"></label></div>
    <div class="actions">${s.id === 'home' ? '<button class="tool" id="restoreHome">恢复内置谱</button>' : ''}<button class="tool" id="resetBar">${icon('RotateCcw', 16)} 撤销本次修改</button><div class="spacer"></div>${btn('close', '', '取消', 'light')}<button class="primary" id="saveEdit">保存修改</button></div>`,
    'edit'
  )
  const origLyrics = $('#lyrics').value
  const readChords = () => {
    bar.changes = [{ t: 0, c: $('#chord').value }]
    if ($('#chord2').value) bar.changes.push({ t: +$('#changeAt').value, c: $('#chord2').value })
  }
  function grid() {
    const ticks = Array.from({ length: size }, (_, i) => i)
    const event = (t) => bar.events.find((e) => e.t === t)
    $('#editor').innerHTML =
      '<div class="editor" style="grid-template-columns:34px repeat(' +
      size +
      ',1fr)"><i>拍</i>' +
      ticks.map((t) => '<i>' + (t % 4 === 0 ? t / 4 + 1 : '·') + '</i>').join('') +
      [5, 4, 3, 2, 1, 0]
        .map(
          (j) =>
            '<i>' +
            (6 - j) +
            ' 弦</i>' +
            ticks
              .map((t) => {
                const f = event(t)?.n?.find(([s]) => s === j)?.[1]
                return `<input aria-label="${6 - j}弦第${t + 1}格" data-slot="${t}" data-s="${j}" maxlength="2" class="${t % 4 ? '' : 'boundary'}" value="${f === -1 ? '×' : (f ?? '')}">`
              })
              .join('')
        )
        .join('') +
      '<i>扫</i>' +
      ticks
        .map((t) => '<button data-dir="' + t + '">' + { u: '↑', d: '↓' }[event(t)?.d] + '</button>')
        .join('')
        .replaceAll('undefined', '·') +
      '</div>'
    $$('#editor input').forEach((el) => {
      el.onfocus = () => el.select()
      el.onchange = () => {
        const t = +el.dataset.slot,
          j = +el.dataset.s
        const value = el.value.trim()
        const f = /^[xX×]$/.test(value) ? -1 : Number(value)
        if (value && (!Number.isInteger(f) || f < -1 || f > 20)) {
          el.value = ''
          toast('请输入 0 至 20，或 ×')
        }
        const n = (event(t)?.n || []).filter((v) => v[0] !== j)
        if (el.value.trim()) n.push([j, f])
        if (event(t)?.d && n.length) $('[data-dir="' + t + '"]').textContent = '·'
        bar.events = bar.events.filter((e) => e.t !== t)
        if (n.length) bar.events.push({ t, n })
        bar.events.sort((a, b) => a.t - b.t)
      }
    })
    $$('#editor button').forEach(
      (el) =>
        (el.onclick = () => {
          const t = +el.dataset.dir,
            d = event(t)?.d
          bar.events = bar.events.filter((e) => e.t !== t)
          if (d !== 'u') bar.events.push({ t, d: d ? 'u' : 'd' })
          bar.events.sort((a, b) => a.t - b.t)
          grid()
        })
    )
  }
  function remap() {
    readChords()
    const type = $('#pattern').value
    if (type !== 'keep') bar.events = pattern(bar.changes, type, s.beats)
    else if (this?.id === 'pattern') bar.events = structuredClone(s.bars[index].events)
    grid()
  }
  for (const key of ['#chord', '#chord2', '#changeAt', '#pattern']) $(key).onchange = remap
  grid()
  $('#resetBar').onclick = () => editBar(index)
  if ($('#restoreHome'))
    $('#restoreHome').onclick = () => {
      modal(
        '恢复《' + reference.title + '》内置谱？',
        '<p>将撤销对这首曲谱的全部编辑，练习时长与收藏状态会保留。</p><div class="actions">' +
          btn('close', '', '取消', 'light') +
          '<button class="primary" id="restore">恢复原谱</button></div>'
      )
      $('#restore').onclick = async () => {
        const fresh = { ...structuredClone(reference), favorite: s.favorite }
        library[library.indexOf(s)] = fresh
        close()
        await persist(fresh)
        await openSong(fresh, rawFile)
      }
    }
  cleanup = () => playback.quiet()
  $('#audition').onclick = async () => {
    playback.quiet()
    if (!$('#bpm').checkValidity() || !+$('#bpm').value) return
    await playback.init()
    const start = playback.ctx.currentTime
    for (const e of bar.events)
      notesAt(bar, e).forEach(([j, f], i) =>
        playback.pluck(
          tuning[j] + f + clamp(+$('#capo').value, 0, 12),
          start + (e.t * 15) / $('#bpm').value + (e.d ? i * 0.018 : 0),
          e.d ? 0.42 : 0.73,
          1.15
        )
      )
  }
  $('#saveEdit').onclick = async () => {
    for (const q of ['#title', '#key', '#bpm', '#offset', '#capo', '#sectionName']) {
      const el = $(q)
      if (!el.value.trim() || !el.checkValidity()) {
        el.focus()
        toast('请检查曲谱信息')
        return
      }
    }
    const updated = structuredClone(s)
    for (const key of ['title', 'artist', 'key', 'bpm', 'offset', 'capo'])
      updated[key] = typeof s[key] === 'number' ? +$('#' + key).value : $('#' + key).value.trim()
    if (updated.offset >= s.duration) {
      toast('首拍必须在音频结束前')
      return
    }
    updated.sections.find((x) => x.start === sec.start).name = $('#sectionName').value.trim()
    if ($('#lyrics').value !== origLyrics) {
      const words = [...$('#lyrics').value]
      const sounding = bar.vocal.filter((v) => v[2])
      if (words.length === sounding.length) words.forEach((w, i) => (sounding[i][2] = w))
      else {
        bar.vocal.forEach((v) => (v[2] = ''))
        words.forEach((w, i) => {
          const t = Math.floor((i * size) / words.length),
            v = bar.vocal.find((x) => x[0] === t)
          if (v) v[2] = w
          else bar.vocal.push([t, '', w, 4, 0])
        })
      }
    }
    updated.bars[index] = bar
    if (updated.bpm !== s.bpm || updated.offset !== s.offset) {
      // Preserve all edited measures even when the new grid runs beyond the recording.
      updated.duration = Math.max(rawDuration(s), barTime(updated, updated.bars.length))
      updated.recordedDuration = rawDuration(s)
    }
    library[library.indexOf(s)] = updated
    close()
    await persist(updated)
    await openSong(updated, rawFile)
    jump(index)
    toast('曲谱已更新')
  }
}
function rawDuration(s) {
  return s.recordedDuration ?? s.duration
}
function printScore() {
  playback.pause()
  closePop()
  $('#print').innerHTML =
    `<h1>${esc(song.title)}</h1><p>${esc(song.artist)}　·　${song.beats}/4　·　♩ = ${Math.round(song.bpm)}　·　原调 ${pretty(song.key)}　·　变调夹 ${song.capo} 品　·　${easy ? '简易谱' : '原版谱'}</p><div class="${prefs.diagrams ? '' : 'compact'}">${score(song, prefs, 703, true)}</div>`
  window.print()
}
window.onafterprint = () => {
  $('#print').innerHTML = ''
}
