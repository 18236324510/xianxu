import { dictionary, notesAt, chordAt, clamp, barTime, barSec, barIndex, stepSec } from './music.js'
import { esc, icon, btn, pretty, sectionLetter, $, $$ } from './ui.js'
const orange = '#fb5a25',
  ink = '#282729'
const line = (x, y, x2, y2, w = 1, color = 'currentColor') =>
  `<path d="M${x} ${y}L${x2} ${y2}" stroke="${color}" stroke-width="${w}" fill="none"/>`
const circle = (x, y, r, color, extra = '') =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" ${extra}/>`
const text = (x, y, t, size = 14, weight = 500, color = 'currentColor', extra = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle" font-weight="${weight}" fill="${color}" ${extra}>${t}</text>`
export function diagram(c, large = false, left = false) {
  const { frets, fingers } = dictionary[c]
  const start = Math.max(...frets) > 4 ? Math.min(...frets.filter((x) => x > 0)) : 1
  let g = '',
    dots = '',
    labels = ''
  const dx = large ? 34 : 7,
    dy = large ? 28 : 7,
    x0 = large ? 39 : 6,
    y0 = large ? 24 : 9
  for (let i = 0; i <= 4; i++) {
    const y = y0 + i * dy
    g += line(
      x0,
      y,
      x0 + 5 * dx,
      y,
      i === 0 && start === 1 ? (large ? 4 : 1.8) : large ? 1.4 : 0.9,
      large ? (i === 0 ? '#383633' : '#b8b6b3') : 'currentColor'
    )
    if (large && i < 4) g += text(13, y + dy / 2 + 4, start + i, 12, 500, '#918f8c')
  }
  if (!large && start > 1) g += text(2, 16, start, 7)
  for (let i = 0; i < 6; i++) {
    const x = x0 + (left ? 5 - i : i) * dx,
      y = y0 + (frets[i] - start + 0.5) * dy
    g += line(x, y0, x, y0 + 4 * dy, large ? 2.25 - i * 0.23 : 0.9, large ? '#75726e' : 'currentColor')
    if (frets[i] > 0) {
      dots += circle(x, y, large ? 12 : 2.8, large ? orange : 'currentColor')
      if (large) dots += text(x, y + 4.4, fingers[i], 13.5, 650, 'white')
    } else if (frets[i] === 0)
      dots += circle(
        x,
        large ? 9 : 3.4,
        large ? 4 : 1.9,
        'none',
        'stroke="currentColor" stroke-width="' + (large ? 1.45 : 1) + '"'
      )
    else dots += text(x, large ? 14 : 6.5, '×', large ? 18 : 10, 500)
    if (large)
      labels += `<g data-string="${i}" class="pluck">${line(x, y0, x, y0 + 4 * dy, 3, orange)}${text(x, 156, 'EADGBE'[i], 12, 550, '#777470')}<rect x="${x - 16}" y="0" width="32" height="164" fill="transparent"/></g>`
  }
  return `<svg class="${large ? 'chordmap' : 'mini'}" viewBox="0 0 ${large ? '240 164' : '47 39'}" aria-label="${esc(c)} 和弦图">${g + dots + labels}</svg>`
}
export function tabSvg(bar, w, size, options) {
  const pad = 13,
    spacing = (w - pad * 2) / (size - 1)
  const x = (t) => pad + t * spacing
  const y = (s) => 11 + 11 * (5 - s)
  const base = 87
  let staff = '',
    stems = '',
    marks = '',
    voice = ''
  for (let s = 0; s < 6; s++) staff += line(0, y(s), w, y(s), 0.85, '#696865')
  staff += line(w - 0.6, y(0), w - 0.6, y(5), 1.25, '#4c4b49')
  if (!bar.events.length)
    marks += '<rect x="' + (w / 2 - 6) + '" y="33" width="12" height="5" fill="currentColor"/>'
  const ev = bar.events
  ev.forEach((e, i) => {
    const xx = x(e.t),
      notes = notesAt(bar, e)
    let top = 67
    if (e.d) {
      const up = e.d === 'u',
        a = up ? 61 : 15,
        b = up ? 15 : 61
      marks +=
        line(xx, a, xx, b, 1.6) +
        `<path d="M${xx - 4.3} ${b + (up ? 9 : -9)} L${xx} ${b} L${xx + 4.3} ${b + (up ? 9 : -9)}" fill="none" stroke="currentColor" stroke-width="1.7"/>`
      top = 64
    } else {
      for (const [s, f] of notes) {
        const str = options.cross && e.n.some((v) => v[0] === s && v[1] < 0) ? '×' : String(f)
        top = Math.min(top, y(s) + 5)
        marks += text(
          xx,
          y(s) + 4.55,
          str,
          Math.min(str === '×' ? 16 : 13.5, spacing * (str.length === 2 ? 0.82 : 1.28)),
          600,
          'currentColor',
          'class="note"'
        )
      }
    }
    const gap = (ev[i + 1]?.t ?? size) - e.t
    if (gap < size || ev.length > 1) stems += line(xx, top, xx, base, 1.25)
    if (gap >= 8) marks += circle(xx, base, 2.8, 'var(--paper)', 'stroke="currentColor"')
    for (let k = 1; k <= 2; k++) {
      const flags = (d) => (k === 1 ? d < 4 : d === 1)
      if (!flags(gap)) continue
      const prev = ev[i - 1],
        next = ev[i + 1]
      const prevBeam = prev && flags(e.t - prev.t) && Math.floor(prev.t / 4) === Math.floor(e.t / 4)
      const nextBeam =
        next && flags((ev[i + 2]?.t ?? size) - next.t) && Math.floor(next.t / 4) === Math.floor(e.t / 4)
      const yy = base - (k - 1) * 5
      if (nextBeam) stems += line(xx - 0.6, yy, x(next.t) + 0.6, yy, 2.6)
      else if (!prevBeam) stems += line(xx, yy, xx + (e.t % 4 >= 2 ? -6 : 6), yy, 2.5)
    }
    if (gap === 3 || gap === 6) marks += circle(xx + 5, 74, 1.4, 'currentColor')
  })
  if (options.vocal && bar.vocal?.length) {
    for (const [t, num, word, dur, oct] of bar.vocal) {
      let xx = x(t),
        sz = Math.min(15, spacing * 1.08)
      if (num) voice += text(xx, 114, esc(num), sz, 500)
      if (word) voice += text(xx, 139, esc(word), Math.min(sz, 14), 400)
      if (oct) voice += circle(xx, oct > 0 ? 98 : dur < 2 ? 125 : 122, 1.2, 'currentColor')
      if (dur < 4) voice += line(xx - 4, 117, xx + 4, 117)
      if (dur < 2) voice += line(xx - 4, 120, xx + 4, 120)
      if (dur === 3) voice += circle(xx + 6, 110, 1.1, 'currentColor')
    }
  }
  return `<svg class="staff" viewBox="0 0 ${w} ${voice ? 145 : 92}">${staff + stems + marks + voice}</svg>`
}
function clef(beats, first) {
  return `<svg class="staff clef" viewBox="0 0 48 92">${Array.from({ length: 6 }, (_, i) => line(0, 11 + 11 * i, 48, 11 + 11 * i, 0.85, '#696865')).join('')}${line(0, 11, 0, 66, 2)}${line(47, 11, 47, 66, 1.4)}<rect x="${first ? 5 : 15}" y="13" width="17" height="51" fill="white"/>${[...'TAB'].map((a, j) => text(first ? 13 : 24, 28 + j * 16, a, 16, 750)).join('')}${first ? '<rect x="24" y="14" width="19" height="48" fill="#fff"/>' + text(33, 36, beats, 22, 700) + text(33, 56, 4, 22, 700) : ''}</svg>`
}
export function score(song, options, width, printing = false) {
  const zoom = printing ? 1 : options.zoom / 100
  const natural = width / zoom - 48
  const columns = natural >= 780 ? 4 : natural >= 570 ? 3 : natural < 305 ? 1 : 2
  let html = ''
  song.sections.forEach(({ name, start }, j) => {
    const stop = song.sections[j + 1]?.start ?? song.bars.length
    // Choose complete lines for print, leaving extra room for dense fingerpicking.
    const per = printing ? ((stop - start) % 3 === 0 ? 3 : 2) : columns
    const w = natural / per
    for (let i = start; i < stop; i += per) {
      const bars = song.bars.slice(i, Math.min(stop, i + per))
      const first = i === start
      html += '<div class="system">'
      if (first) html += `<div class="sec-title"><i>${sectionLetter(j)}</i>${esc(name)}<span></span></div>`
      html += `<div class="score-row" style="grid-template-columns:${48 * zoom}px repeat(${per},minmax(0,1fr));--scale:${zoom}"><div><div class="neck"></div>${clef(song.beats, i === 0)}</div>`
      bars.forEach((b, k) => {
        const index = i + k
        const chords = b.changes
          .map(
            ({ c, t }) =>
              `<div class="symbol" data-chord="${esc(c)}" title="试听 ${esc(c)}" style="left:${t === 0 ? 'max(17%, 28px)' : 'min(' + ((t / song.beats / 4) * 100 + 5) + '%, calc(100% - 26px))'}"><strong>${pretty(c)}</strong>${options.diagrams ? diagram(c, false, options.left) : ''}</div>`
          )
          .join('')
        html += `<div class="bar" data-index="${index}" aria-label="第 ${index + 1} 小节"><div class="neck">${chords}<small>${index + 1}</small></div>${tabSvg(b, w, 4 * song.beats, options)}<div class="needle"></div></div>`
      })
      html += '</div></div>'
    }
  })
  return html
}
export function current(song, time) {
  const index = barIndex(song, time),
    bar = song.bars[index]
  const t = clamp((time - barTime(song, index)) / stepSec(song), 0, 4 * song.beats)
  const c = chordAt(bar, t)
  const section = song.sections.findLastIndex((s) => s.start <= index)
  let next = bar.changes.find((v) => v.t > t && v.c !== c)?.c
  for (let j = index + 1; !next && j < song.bars.length; j++)
    next = song.bars[j].changes.find((v) => v.c !== c)?.c
  return { index, bar, t, c, section, next }
}
export function hand(c, next, left) {
  return `<div class="fingers"><div class="chord-header"><b>${pretty(c)}</b>${btn('listen', 'Volume2', '', 'round listen', '试听当前和弦', 17)}${next ? `<span class="next">下一个 ${icon('ArrowRight', 14)} <strong data-chord="${esc(next)}">${pretty(next)}</strong></span>` : ''}</div>
  ${diagram(c, true, left)}
  <div class="finger-key">${['食指', '中指', '无名指', '小指'].map((s, j) => `<span><i>${j + 1}</i>${s}</span>`).join('')}</div></div>`
}
