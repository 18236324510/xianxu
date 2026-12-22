"""Read tablature marks and numbered notation from the supplied reference score."""
from pathlib import Path
import pdfplumber, json, sys
from math import isclose

bars=[]
def near(a,b,tol=0.1): return abs(a-b)<tol
def center(a): return (a["x0"]+a["x1"])/2
def at_y(a): return (a["top"]+a["bottom"])/2
def durations(xs,beams):
    def flags(x):return sum(any(l["x0"]<=x<=l["x1"] for l in g) for g in beams)
    ds=[4>>flags(x) for x in xs]
    if sum(ds)<16: ds[-1]+=16-sum(ds)
    return ds
for p in pdfplumber.open(sys.argv[1]).pages:
    for tab in [c for c in p.chars if c['text']=='T' and near(c['size'],10.6)]:
        y=round(tab['top']-1.69)
        bounds=sorted(set(a['x0'] for a in p.lines if near(a['top'],y) and near(a['height'],35) and a['width']==0 and a["x0"]>25 and a["linewidth"] not in (1.03,0.8)))
        for start,end in zip(bounds,bounds[1:]):
            lines=[a for a in p.lines if start<center(a)<end]
            chars=[c for c in p.chars if start<center(c)<end]
            curves=[a for a in p.curves if start<center(a)<end]
            labels=[w for w in p.extract_words() if start<center(w)<end and near(w["top"],y-40.8,1)]
            changes=[dict(t=round((center(w)-start-14)/(end-start-28)*16),c=w["text"]) for w in labels]
            changes[0]['t']=0
            # Stems end 13 points below the bottom string.
            xs=sorted(a['x0'] for a in lines if a['width']==0 and (near(a["bottom"],y+48) or near(a["bottom"],y+41)) and a["height"]>5)
            ds=durations(xs,[[a for a in lines if near(a['top'],y+h) and a['width']>2] for h in [48,44.1]])
            if len(changes)>1:
                changes[1]['t']=sum(ds[:min(range(len(xs)),key=lambda i:abs(xs[i]-center(labels[1])))])
            events=[]
            for j,x in enumerate(xs):
                notes=[]
                for a in lines:
                    if y-.1<=at_y(a)<=y+35.1 and near(a['width'],4.26) and near(center(a),x):
                        n=[5-round((at_y(a)-y)/7),-1]
                        if n not in notes:notes.append(n)
                for c in chars:
                    if near(c['size'],8.2) and near(center(c),x,0.4) and y-5<c['top']<y+36: notes.append([5-round((c['top']+3.6-y)/7),int(c['text'])])
                arrows=[a for a in lines if near(a['width'],2.22) and near(a["x0"],x) and y-.1<=a['top']<y+35]
                e=dict(t=sum(ds[:j]))
                if arrows:e["d"]="u" if near((arrows[0]["top"]-y)%7,0,.2) or near((arrows[0]["top"]-y)%7,7,.2) else "d"
                elif notes:e["n"]=notes
                else:print('missing',len(bars)+1,round(x,1),y)
                events.append(e)
            vocal=[]
            for c in sorted(chars,key=center):
                if near(c["size"],12.5) and near(c['top'],y+68.1,1):
                    x=center(c)
                    word=next((l['text'] for l in chars if near(l['size'],10.5) and near(center(l),x,.8) and near(l['top'],y+91.9,2)),'')
                    flags=sum(1 for l in lines if l['x0']<x<l['x1'] and y+80<l['top']<y+85)
                    dotted=any(near(a['width'],2) and near(center(a),x+5.8,.6) and near(a['top'],y+73.2,1) for a in curves)
                    dur=(4>>flags)*(1.5 if dotted else 1)
                    octave=sum((1 if a['top']<y+73 else -1) for a in curves if near(a['width'],1.7) and near(center(a),x,.8) and y+60<a['top']<y+90)
                    vocal.append([sum(v[3] for v in vocal),c['text'],word,round(dur),octave])
            if len(bars)==79: vocal[2:2]=[[4,'–','',4,0],[8,'–','',4,0]]
            if len(bars) in [80,81,82,83]: vocal.insert(1 if len(bars) in [80,82] else 2,[4,'–','',4,0])
            for i,v in enumerate(vocal): v[0]=sum(x[3] for x in vocal[:i])
            print(len(bars)+1,' '.join(c["c"]+'@'+str(c['t']) for c in changes),''.join(str(x) for x in ds),sum(ds),''.join(e.get("d","•") for e in events),sum(v[3] for v in vocal),''.join(v[2] for v in vocal))
            bars.append(dict(changes=changes,events=events,vocal=vocal))
assert len(bars)==92
Path('local/practice').mkdir(parents=True,exist_ok=True)
json.dump(bars,open('local/practice/reference.json','w'),ensure_ascii=False,separators=(',',':'))
