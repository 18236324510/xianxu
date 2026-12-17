"""Convert the supplied five-page vector score locally. No general PDF/OCR claims."""
import json
import sys

import pymupdf


def read_page(page):
    strokes = [(round(obj["width"] or 0, 2), obj["rect"]) for obj in page.get_drawings()]
    spans = []
    for block in page.get_text("rawdict")["blocks"]:
        for line in block.get("lines", []):
            for s in line["spans"]:
                groups = [s['chars']] if 'Times' in s['font'] else [[c] for c in s['chars']]
                for group in groups:
                    t = ''.join(c['c'] for c in group).strip()
                    if t:
                        spans.append((s['font'], t, (group[0]['bbox'][0]+group[-1]['bbox'][2])/2, s['origin'][1]))
    lines = [(r.x0, r.y0) for w, r in strokes if w == .86 and abs(r.height-35) < .1]
    for left, top in lines:
        right = min([x for x, y in lines if y == top and x > left] + [576])
        marks = [(w, r) for w, r in strokes if left < (r.x0+r.x1)/2 < right]
        text = [(font, s, x, y-top) for font, s, x, y in spans if left < x < right]
        chords = [(x, s) for font, s, x, y in text if 'Times' in font and -40 < y < -25]
        stems = sorted(r.x0 for w, r in marks if w == .76 and 40 < r.y1-top < 49)
        changes = []
        notes = []
        time = 0
        for x in stems:
            beams = len({w for w, r in marks if w in (1.9, 1.65) and r.x0 <= x <= r.x1 and 43 < r.y0-top < 49})
            half = any(w == .76 and abs(r.x0-x)<.1 and abs(r.y1-top-41)<.1 for w,r in marks)
            duration = 8 if half else 4 >> beams
            for cx, chord in chords:
                if min(stems, key=lambda t: abs(t-cx)) == x:
                    changes.append([time, chord])
            dots = {1+round(((r.y0+r.y1)/2-top)/7): -1 for w, r in marks
                    if w == .82 and abs((r.x0+r.x1)/2-x) < .15 and -3 < r.y0-top < 36}
            for font, s, px, y in text:
                if 'Arial-Bold' in font and abs(px-x) < 1 and 0 < y < 40:
                    dots[1+round((y-3)/7)] = int(s)
            arrow = next((1+round((r.y1-top)/7) for w, r in marks
                          if w == 1.03 and abs(r.x0-x) < .15 and abs(r.y0-top) < 36), None)
            event = {"at": time, "picks": list(dots.items())}
            if arrow:
                up = any(w == 1.05 and abs(r.y0-top) < .15 and r.x0 <= x <= r.x1 for w, r in marks)
                event["sweep"] = -arrow if up else arrow
            notes.append(event)
            time += duration
        voice = []
        vt = 0
        text.extend(('Arial', '–', (r.x0+r.x1)/2, 78) for w,r in marks
                    if w == .82 and not r.height and 73 < r.y0-top < 75)
        for font, s, x, y in sorted(text, key=lambda t: t[2]):
            if not ('Arial' in font and 76 < y < 80):
                continue
            beams = sum(w == .86 and r.x0 < x < r.x1 and 79 < r.y0-top < 85
                        for w, r in marks)
            dotted = any(not w and abs(r.width-2)<.05 and 3 < r.x0-x < 9 and 72 < r.y0-top < 74
                         for w, r in marks)
            low = any(not w and abs(r.width-1.7)<.1 and abs(r.x0+.85-x)<.5 and 78 < r.y0-top < 91
                      for w, r in marks)
            syllable = next((t for f, t, px, py in text if 'Song' in f and abs(px-x)<1 and 99<py<104), '')
            voice.append({"at": vt, "n": s, "low": low, "word": syllable})
            vt += (4 >> beams) * (1.5 if dotted else 1)
        yield dict(changes=changes, notes=notes, voice=voice), time, vt


bars = []
for pdf_page in pymupdf.open(sys.argv[1]):
    for bar, ticks, vocal in read_page(pdf_page):
        bars.append(bar)
        assert ticks == 16 and vocal in (0, 16) and bar["changes"][0][0] == 0, (len(bars), ticks, vocal)
        assert all(e["picks"] or e.get("sweep") for e in bar["notes"])
assert len(bars) == 92
print(json.dumps(bars, ensure_ascii=False))
