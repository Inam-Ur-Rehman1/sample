from pathlib import Path
import json,hashlib,subprocess as sp
from PIL import Image
from io import BytesIO
sheet=Image.new('RGB',(4*180,4*320))
receipt={}
for i in range(8):
 p=Path(f'parts/step-counter-part-{i}.mp4')
 v,=json.loads(sp.check_output(['ffprobe','-loglevel','error','-show_streams','-of','json',str(p)]))['streams']
 assert (v['codec_name'],v['width'],v['height'],v['avg_frame_rate'],v['r_frame_rate'],v['nb_frames'],v['duration'],v['color_space'])==('h264',1080,1920,'60/1','60/1','540','9.000000','bt709')
 result=sp.run(['ffmpeg','-v','info','-xerror','-i',str(p),'-vf',f'blackdetect=d=0.1:pix_th=0.025,crop={"300:540:108:605" if i in (1,2,7) else "500:820:290:405"},freezedetect=n=-55dB:d=0.5','-f','null','-'],capture_output=True,check=True)
 assert b'black_start' not in result.stderr and b'freeze_start' not in result.stderr
 for k,t in enumerate([.55,6.7]):
  buf=sp.check_output(['ffmpeg','-v','error','-ss',str(t),'-i',str(p),'-frames:v','1','-vf','scale=180:320','-f','image2pipe','-vcodec','png','-'])
  sheet.paste(Image.open(BytesIO(buf)),(i%4*180,(i//4*2+k)*320))
 receipt[p.name]=dict(bytes=p.stat().st_size,sha256=hashlib.sha256(p.read_bytes()).hexdigest())
 print(p.name,'540 frames decoded',flush=True)
sheet.save('parts/contact.jpg',quality=93)
Path('parts/picture-only.json').write_text(json.dumps(receipt,indent=2))
