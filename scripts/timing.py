import json,subprocess as sp
from pathlib import Path
lines=json.load(open('config/fixtures/blackout-floor-30.json'))['race']['voiceover']
lines[1]['at']=2.78
lines[5]['at']=13.24
lines[6]['at']=16.53
lines[17]['at']=45.08
lines[21]['at']=54.75
output=[]
for i,l in enumerate(lines):
    start=l['at']
    end=lines[i+1]['at'] if i<24 else 64
    speed=max(1,l['dur']/(end-start-.14))
    output.append(dict(at=start,file=l['file'],speed=speed,words=[[w,round(start+a/speed,3),round(start+b/speed,3)] for w,a,b in l['words']]))
Path('src/words.json').write_text(json.dumps(output,indent=2))
