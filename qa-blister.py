import json, subprocess
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
out=Path('release/blister.mp4'); assert out.stat().st_size
q=Path('final-qa'); q.mkdir(exist_ok=True)
times=[0.8,6,10,15.5,19,24,28,32,37,42,46,52,56,60,61,63]
sheet=Image.new('RGB',(8*216,2*410),'#021318')
dr=ImageDraw.Draw(sheet)
for i,t in enumerate(times):
 f=q/f'{i}.jpg'
 subprocess.run(['ffmpeg','-y','-v','error','-ss',str(t),'-i',str(out),'-frames:v','1','-vf','scale=216:384',str(f)],check=True)
 x,y=i%8*216,i//8*410;sheet.paste(Image.open(f),(x,y));dr.text((x+8,y+386),f'{t:.1f}s',fill='white')
sheet.save(q/'contact.jpg',quality=90)
def wav(p):
 b=subprocess.check_output(['ffmpeg','-v','error','-i',str(p),'-vn','-ac','1','-ar','8000','-f','f32le','-'])
 x=np.frombuffer(b,dtype='<f4').copy()
 x[1:]-=.9*x[:-1].copy()
 return x
mix=np.pad(wav(out),(480,480))
for cue in json.loads(Path('episode-input/timed-fixture.json').read_text())['race']['voiceover']:
 clip=wav(Path('episode-input')/cue['file']);clip=clip[:(len(clip)//4)*4].reshape(-1,4).mean(1)
 st=480+round(cue['at']*8000)
 def score(shift):
  x=mix[st+shift:st+shift+len(clip)*4].reshape(-1,4).mean(1)
  return float(np.dot(x,clip))/(np.linalg.norm(x)*np.linalg.norm(clip))
 offsets=range(-480,481,8)
 val,shift=max((score(x),x) for x in offsets)
 print(cue['file'],round(shift/8000,4),round(val,3))
 assert abs(shift/8000)<.045 and val>.65,(cue['file'],val,shift)
