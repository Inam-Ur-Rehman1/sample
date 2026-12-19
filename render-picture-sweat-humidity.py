import hashlib,json,subprocess as sp,sys
from pathlib import Path
root=Path.cwd()
assert root.name=='sample-e06'
src=json.loads(Path('episode-input/timed-fixture.json').read_text())
assert src['episode_id']=='E06_SWEAT_HUMIDITY'
Path('design/sweat-humidity-cues.json').write_text(json.dumps(src['race']['voiceover'],ensure_ascii=False,indent=2))
files=['design/sweat-humidity.html','design/sweat-humidity-cues.json','capture-sweat-humidity.py','design/anton.woff2','package-lock.json']
sig=hashlib.sha256(b''.join(Path(x).read_bytes() for x in files)).hexdigest()
parts=Path('parts');parts.mkdir(exist_ok=True)
def frames(p):
 if not p.is_file(): return 0
 try: return int(sp.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=nb_frames','-of','csv=p=0',str(p)]).decode().split(',')[0])
 except Exception: return 0
for i in range(8):
 final=parts/f'sweat-humidity-part-{i}.mp4';stamp=final.with_suffix('.sha256')
 if frames(final)==540 and stamp.is_file() and stamp.read_text()==sig: continue
 pending=parts/f'part-{i}.pending.mp4'
 sp.run([sys.executable,'capture-sweat-humidity.py','540',str(pending),str(i*540),'1.5'],check=True)
 assert frames(pending)==540
 pending.replace(final);stamp.write_text(sig)
print('Picture-only native segments complete; licensed score and final assembly remain required.')
