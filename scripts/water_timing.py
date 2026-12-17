import json,subprocess as sp
from pathlib import Path
lines=json.load(open('config/fixtures/why-body-needs-water.json'))['race']['voiceover']
output=[]
for i,l in enumerate(lines):
    start=l['at']
    end=lines[i+1]['at'] if i+1<len(lines) else 64
    speed=max(1,l['dur']/(end-start-.14))
    output.append(dict(at=start,file=l['file'],speed=speed,words=[[w,round(start+a/speed,3),round(start+b/speed,3)] for w,a,b in l['words']]))
Path('src/water/words.json').write_text(json.dumps(output,indent=2))
