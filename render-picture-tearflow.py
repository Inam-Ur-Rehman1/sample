import hashlib,json,subprocess as sp,sys
from pathlib import Path
root=Path.cwd()
files=['design/tearflow.html','capture-tearflow.py','design/anton.woff2','package-lock.json']
base_digest=hashlib.sha256(b''.join(Path(x).read_bytes() for x in files)).hexdigest()
parts=Path('parts');parts.mkdir(exist_ok=True)
def frames(p):
 if not p.is_file(): return 0
 try: return int(sp.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=nb_frames','-of','csv=p=0',str(p)]).decode().split(',')[0])
 except Exception: return 0
for i in range(8):
 sig=base_digest
 if i not in (0,4,5): sig=hashlib.sha256(b"".join(b"".join(z for z in Path(x).read_bytes().splitlines(True) if not z.startswith(b" if(i===4||i===5)")) if x.endswith(".html") else Path(x).read_bytes() for x in files)).hexdigest()
 final=parts/f'tearflow-part-{i}.mp4';stamp=final.with_suffix('.sha256')
 if frames(final)==495 and stamp.is_file() and stamp.read_text()==sig: continue
 pending=parts/f'part-{i}.pending.mp4'
 sp.run([sys.executable,'capture-tearflow.py','495',str(pending),str(i*495),'1.5'],check=True)
 assert frames(pending)==495
 pending.replace(final);stamp.write_text(sig)
print('Picture-only native segments complete; licensed score and final assembly remain required.')
