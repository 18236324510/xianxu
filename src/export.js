import { tuning, notesAt, timeline, stepSec, pcs } from './music.js'
import { esc } from './ui.js'
export function download(title, data) {
  const a = document.createElement('a')
  a.download = title.replace(/[\\/:*?"<>|]/g, '_')
  a.href = URL.createObjectURL(
    new Blob([data], { type: typeof data === 'string' ? 'application/xml' : 'audio/midi' })
  )
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 20000)
}
function vlq(n) {
  const out = [n & 127]
  while ((n >>= 7)) out.unshift(128 | (n & 127))
  return out
}
const bytes = (v, n) => Array.from({ length: n }, (_, i) => (v >> ((n - i - 1) * 8)) & 255)
const ascii = (s) => [...s].map((c) => c.charCodeAt())
export function midi(song) {
  const tempo = Math.round(60000000 / song.bpm)
  const track = [0, 255, 81, 3, ...bytes(tempo, 3), 0, 255, 88, 4, song.beats, 2, 24, 8, 0, 192, 25]
  const events = []
  const ticks = 120 / stepSec(song)
  for (const n of timeline(song)) {
    const start = Math.max(0, Math.round((n.at - song.offset) * ticks))
    events.push(
      [start, 144, n.m, Math.round(106 * n.vol)],
      [start + Math.max(1, Math.round(n.len * ticks) - 1), 128, n.m, 0]
    )
  }
  let last = 0
  for (const [t, ...message] of events.sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
    track.push(...vlq(t - last), ...message)
    last = t
  }
  track.push(0, 255, 47, 0)
  return new Uint8Array([
    ...ascii('MThd'),
    0,
    0,
    0,
    6,
    0,
    0,
    0,
    1,
    1,
    224,
    ...ascii('MTrk'),
    ...bytes(track.length, 4),
    ...track,
  ])
}
function tone(m, tag = '') {
  const n = pcs[m % 12]
  return (
    '<' +
    tag +
    'step>' +
    n[0] +
    '</' +
    tag +
    'step>' +
    (n.length > 1 ? '<' + tag + 'alter>' + (n[1] === '#' ? 1 : -1) + '</' + tag + 'alter>' : '') +
    '<' +
    tag +
    'octave>' +
    (Math.floor(m / 12) - 1) +
    '</' +
    tag +
    'octave>'
  )
}
function harmony(name) {
  if (name === 'N.C.') return ''
  const [main, bass] = name.split('/'),
    [, root, quality] = main.match(/^([A-G][b#]?)(.*)$/)
  const type =
    {
      m: 'minor',
      maj7: 'major-seventh',
      7: 'dominant',
      m7: 'minor-seventh',
      sus2: 'suspended-second',
      sus4: 'suspended-fourth',
      5: 'power',
    }[quality] || 'major'
  const letter = (n, t) =>
    '<' +
    t +
    '><' +
    t +
    '-step>' +
    n[0] +
    '</' +
    t +
    '-step>' +
    (n[1] ? '<' + t + '-alter>' + (n[1] === '#' ? 1 : -1) + '</' + t + '-alter>' : '') +
    '</' +
    t +
    '>'
  return (
    '<harmony>' +
    letter(root, 'root') +
    '<kind text="' +
    quality +
    '">' +
    type +
    '</kind>' +
    (bass ? letter(bass, 'bass') : '') +
    '</harmony>'
  )
}
export function musicXML(song) {
  const size = song.beats * 4
  let xml = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="4.0"><work><work-title>${esc(song.title)}</work-title></work><identification><creator type="composer">${esc(song.artist)}</creator></identification>
<part-list><score-part id="P1"><part-name>Guitar TAB</part-name><score-instrument id="G1"><instrument-name>Steel Guitar</instrument-name></score-instrument><midi-instrument id="G1"><midi-channel>1</midi-channel><midi-program>26</midi-program></midi-instrument></score-part></part-list><part id="P1">`
  song.bars.forEach((bar, i) => {
    xml += '<measure number="' + (i + 1) + '">'
    if (!i)
      xml += `<attributes><divisions>4</divisions><time><beats>${song.beats}</beats><beat-type>4</beat-type></time><clef><sign>TAB</sign><line>5</line></clef><staff-details><staff-lines>6</staff-lines>${tuning.map((v, j) => '<staff-tuning line="' + (j + 1) + '">' + tone(v, 'tuning-') + '</staff-tuning>').join('')}<capo>${song.capo}</capo></staff-details></attributes><direction placement="above"><direction-type><words>Capo ${song.capo}</words></direction-type><sound tempo="${song.bpm}"/></direction>`
    const times = [...new Set([...bar.events, ...bar.changes].map((x) => x.t).concat([0, size]))].sort(
      (a, b) => a - b
    )
    for (let k = 0; k < times.length - 1; k++) {
      const t = times[k],
        e = bar.events.find((x) => x.t === t)
      const change = bar.changes.find((x) => x.t === t)
      if (change) xml += harmony(change.c)
      const notes = e ? notesAt(bar, e) : []
      let remain = times[k + 1] - t
      if (!notes.length) {
        xml += '<note><rest/><duration>' + remain + '</duration></note>'
        continue
      }
      let first = true
      while (remain > 0) {
        const dur = [16, 12, 8, 6, 4, 3, 2, 1].find((v) => v <= remain)
        const type = {
          16: 'whole',
          12: 'half',
          8: 'half',
          6: 'quarter',
          4: 'quarter',
          3: 'eighth',
          2: 'eighth',
          1: '16th',
        }[dur]
        notes.forEach(([s, f], j) => {
          const ties = (!first ? '<tie type="stop"/>' : '') + (remain > dur ? '<tie type="start"/>' : '')
          const word = bar.vocal?.find((x) => x[0] === t)?.[2]
          xml +=
            '<note>' +
            (j ? '<chord/>' : '') +
            '<pitch>' +
            tone(tuning[s] + f + song.capo) +
            '</pitch><duration>' +
            dur +
            '</duration>' +
            ties +
            '<type>' +
            type +
            '</type>' +
            ([3, 6, 12].includes(dur) ? '<dot/>' : '') +
            '<notations>' +
            ties.replaceAll('<tie ', '<tied ') +
            '<technical>' +
            (e.d && !j && first ? (e.d === 'u' ? '<up-bow/>' : '<down-bow/>') : '') +
            '<string>' +
            (6 - s) +
            '</string><fret>' +
            f +
            '</fret></technical></notations>' +
            (word && !j && first ? '<lyric><text>' + esc(word) + '</text></lyric>' : '') +
            '</note>'
        })
        remain -= dur
        first = false
      }
    }
    xml += '</measure>'
  })
  return xml + '</part></score-partwise>'
}
