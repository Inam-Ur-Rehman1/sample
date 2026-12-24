import json,shutil
from pathlib import Path
p=Path('config/fixtures/nail.json')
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
d['race']['voiceover'][3]['at'] -= .45
(dest/'timed-fixture.json').write_text(json.dumps(d,indent=2))
