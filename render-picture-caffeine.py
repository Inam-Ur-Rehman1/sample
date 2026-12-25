import hashlib,json,subprocess as sp,sys
from pathlib import Path
root=Path.cwd()
files=['design/caffeine.html','capture-caffeine.py','design/anton.woff2','package-lock.json']
base_digest=hashlib.sha256(b''.join(Path(x).read_bytes() for x in files)).hexdigest()
parts=Path('parts');parts.mkdir(exist_ok=True)
def frames(p):
 if not p.is_file(): return 0
 try: return int(sp.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=nb_frames','-of','csv=p=0',str(p)]).decode().split(',')[0])
 except Exception: return 0
for i in range(8):
 sig=base_digest
 final=parts/f'caffeine-part-{i}.mp4';stamp=final.with_suffix('.sha256')
 if frames(final)==480 and stamp.is_file() and stamp.read_text()==sig: continue
 pending=parts/f'part-{i}.pending.mp4'
 sp.run([sys.executable,'capture-caffeine.py','480',str(pending),str(i*480),'1.5'],check=True)
 assert frames(pending)==480
 pending.replace(final);stamp.write_text(sig)
print('Picture-only native segments complete; licensed score and final assembly remain required.')
