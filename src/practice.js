import { icon, btn, $, fmt } from './ui.js'
import { barTime, barIndex } from './music.js'

export const metronome = `<div class="metronome">
  ${btn('metro', 'Metro', '<span>节拍器</span>', 'tool', '节拍器 (M)', 19)}
  ${btn('metro-level', '', '<span id="metro-percent"></span>' + icon('ChevronDown', 14), 'tool', '调节节拍器音量')}
</div>`

export const levelPanel = `<div class="level-panel">
  <div><b>节拍器音量</b><output for="metro-volume"></output></div>
  <input id="metro-volume" type="range" min="0" max="100" aria-label="节拍器音量">
  <div><span>同时调节预备拍音量</span>${btn('tick', 'Volume2', '试听', '', '试听节拍音量', 15)}</div>
</div>`

export function syncLevel(value) {
  const percent = Math.round(value * 100)
  $('#metro-percent').textContent = percent + '%'
  const slider = $('#metro-volume')
  if (!slider) return
  slider.value = percent
  slider.style.setProperty('--v', percent + '%')
  slider.setAttribute('aria-valuetext', percent + '%')
  $('.level-panel output').textContent = percent + '%'
}

export function barLoop(song, from, to) {
  return {
    from,
    to,
    start: Math.max(0, barTime(song, from)),
    end: Math.min(song.duration, barTime(song, to + 1)),
    mode: 'bars',
  }
}
export function timeLoop(song, start, end) {
  return { from: barIndex(song, start), to: barIndex(song, end - 0.001), start, end, mode: 'time' }
}
export function stamp(seconds) {
  const cs = Math.round(seconds * 100)
  return fmt(cs / 100) + '.' + String(cs % 100).padStart(2, '0')
}
function parseStamp(text) {
  const match = text.trim().match(/^(?:(\d+)[：:])?(\d+(?:\.\d{1,2})?)$/)
  if (!match || (match[1] && +match[2] >= 60)) return NaN
  return Number(match[1] || 0) * 60 + Number(match[2])
}

export function loopPanel(player, range) {
  const size = player.song.bars.length
  return `<div class="loop-panel">
    <div class="loop-heading"><b>A–B 循环</b><span id="loop-status"></span>
      ${btn('loop-off', 'X', '取消循环', '', '取消循环 (L)', 14)}
    </div>
    <div class="tabs">
      ${btn('loop-bars', '', '按小节')}${btn('loop-time', '', '按时间')}
    </div>
    <div id="bar-fields" class="rangeInputs">
      <label>A<input type="number" min="1" max="${size}" value="${range.from + 1}" id="from" aria-label="开始小节"></label>
      <label>B<input type="number" min="1" max="${size}" value="${range.to + 1}" id="to" aria-label="结束小节"></label>
    </div>
    <div id="time-fields" class="rangeInputs">
      <label>A<input id="time-a" value="${stamp(range.start)}" aria-label="开始时间"></label>
      <label>B<input id="time-b" value="${stamp(range.end)}" aria-label="结束时间"></label>
      ${btn('mark-a', '', '取当前位置', '', '用当前播放时间设置 A 点')}
      ${btn('mark-b', '', '取当前位置', '', '用当前播放时间设置 B 点')}
    </div>
    <div class="loop-error" role="alert" hidden></div>
    <label class="increase"><input type="checkbox" id="autoRate" ${player.accelerate ? 'checked' : ''}>每 3 遍提速 5%，直到原速</label>
    ${player.rate >= 1 ? '<p class="speed-tip" hidden>勾选后将从 0.60× 开始</p>' : ''}
    <div class="row">${btn('loop-set', 'Repeat', '<span id="loop-label"></span>', 'primary wide', '', 16)}</div>
    <div class="quick-loops">${btn('loop-one', 'Repeat2', '仅当前小节', '', '', 15)}${btn('loop-part', 'ListMusic', '循环当前段落', '', '', 15)}</div>
  </div>`
}

export function switchLoopMode(mode) {
  for (const key of ['bars', 'time']) {
    const tab = $('[data-act="loop-' + key + '"]')
    tab.classList.toggle('on', mode === key)
    tab.setAttribute('aria-pressed', String(mode === key))
  }
  $('#time-fields').hidden = mode !== 'time'
  $('#bar-fields').hidden = mode !== 'bars'
  $('.loop-error').hidden = true
}

export function readLoop(song) {
  if (!$('#bar-fields').hidden) {
    const x = $('#from').valueAsNumber,
      y = $('#to').valueAsNumber
    if (!Number.isInteger(x) || !Number.isInteger(y) || x > y || x < 1 || y > song.bars.length)
      return '请输入 1 至 ' + song.bars.length + ' 之间的起止小节，B 不能早于 A'
    return barLoop(song, x - 1, y - 1)
  }
  const x = parseStamp($('#time-a').value),
    y = parseStamp($('#time-b').value)
  if (!Number.isFinite(x + y)) return '请输入分:秒或秒数，例如 01:23.50'
  if (x < 0 || y > song.duration + 0.005) return '时间范围为 00:00 至 ' + stamp(song.duration)
  if (Math.min(y, song.duration) - x < 0.2499) return 'B 点须在 A 点之后，间隔至少 0.25 秒'
  return timeLoop(song, x, Math.min(y, song.duration))
}
