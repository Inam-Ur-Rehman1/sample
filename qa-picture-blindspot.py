from pathlib import Path
import json,hashlib,subprocess as sp
from PIL import Image
from io import BytesIO
sheet=Image.new('RGB',(4*180,4*320))
receipt={}
for i in range(8):
 p=Path(f'parts/blindspot-part-{i}.mp4')
 v,=json.loads(sp.check_output(['ffprobe','-loglevel','error','-show_streams','-of','json',str(p)]))['streams']
 assert (v['codec_name'],v['width'],v['height'],v['avg_frame_rate'],v['r_frame_rate'],v['nb_frames'],v['duration'],v['color_space'])==('h264',1080,1920,'60/1','60/1','525','8.750000','bt709')
 result=sp.run(['ffmpeg','-v','info','-xerror','-i',str(p),'-vf',f'blackdetect=d=0.1:pix_th=0.025,freezedetect=n=-55dB:d=0.5','-f','null','-'],capture_output=True,check=True)
 assert b'black_start' not in result.stderr
 if i in (4,5,6): assert b'freeze_start' not in result.stderr
 else:
  # Fixation targets must be static. Check the moving time indicator independently.
  motion=sp.run(['ffmpeg','-v','info','-xerror','-i',str(p),'-vf','crop=840:36:120:1028,freezedetect=n=-55dB:d=0.5','-f','null','-'],capture_output=True,check=True)
  assert b'freeze_start' not in motion.stderr
 for k,t in enumerate([.55,6.7]):
  buf=sp.check_output(['ffmpeg','-v','error','-ss',str(t),'-i',str(p),'-frames:v','1','-vf','scale=180:320','-f','image2pipe','-vcodec','png','-'])
  sheet.paste(Image.open(BytesIO(buf)),(i%4*180,(i//4*2+k)*320))
 receipt[p.name]=dict(bytes=p.stat().st_size,sha256=hashlib.sha256(p.read_bytes()).hexdigest())
 print(p.name,'525 frames decoded',flush=True)
sheet.save('parts/contact.jpg',quality=93)
Path('parts/picture-only.json').write_text(json.dumps(receipt,indent=2))
