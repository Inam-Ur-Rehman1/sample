import json,shutil
from pathlib import Path
p=Path('config/fixtures/calf.json')
d=json.loads(p.read_text())
dest=Path('episode-input');dest.mkdir(exist_ok=True)
for c in d['race']['voiceover']:
 words=[]
 for token,start,end in c['words']:
  if token in ('.',',','?','!'):
   words[-1][0]+=token
  else:words.append([token,start,end])
 assert ' '.join(w[0] for w in words)==c['text']
 c['words']=words
 shutil.copyfile(Path('public/voiceovers')/c['file'],dest/c['file'])
(dest/'timed-fixture.json').write_text(json.dumps(d,indent=2))
# Fit the short opening questions to their shots without changing pitch.
import subprocess
for c in d['race']['voiceover'][:2]:
 out=dest/c['file']
 subprocess.run(['ffmpeg','-v','error','-y','-i',str(Path('public/voiceovers')/c['file']),'-af','atempo=0.85','-b:a','192k',str(out)],check=True)
 c['dur']/=.85
 for w in c['words']:
  w[1]/=.85
  w[2]/=.85
(dest/'timed-fixture.json').write_text(json.dumps(d,indent=2))
