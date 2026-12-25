import json,subprocess, numpy as np
from pathlib import Path
v=json.loads(Path('episode-input/timed-fixture.json').read_text())['race']['voiceover']
last=0
gaps=[]
for i,c in enumerate(v):
 b=subprocess.check_output(['ffmpeg','-v','error','-i','episode-input/'+c['file'],'-ac','1','-ar','16000','-f','f32le','-'])
 a=np.frombuffer(b,'<f4')
 rms=np.sqrt(np.mean(a[:len(a)//160*160].reshape(-1,160)**2,axis=1))
 active=np.where(rms>.005)[0]/100+c['at']
 gaps.append(active[0]-last)
 gaps.extend(np.diff(active))
 last=active[-1]
 print(i,round(active[0],3),round(last,3),len(c['words']))
 assert all(0<=w[1]<w[2]<=c['dur']+.03 for w in c['words'])
 assert all(x[1]<=y[1] for x,y in zip(c['words'],c['words'][1:]))
gaps.append(70-last)
print('onset',gaps[0],'longest gap',max(gaps))
assert gaps[0]<=.30 and max(gaps)<=2.50
