import json,subprocess as sp,sys,re,hashlib
from pathlib import Path
from tempfile import TemporaryDirectory
root=Path.cwd()
assets=root
fix=json.loads((assets/'episode-input/timed-fixture.json').read_text())
vo=fix['race']['voiceover']
assert len(vo)==8 and fix['id']=='heartbeat-breathing' and all(c.get('licence','').startswith('commercial:') for c in vo)
worst=max((vo[i]['at']+vo[i]['dur']-vo[i+1]['at'] for i in range(len(vo)-1)),default=0)
assert worst<=.14, f'Retime audio cues before muxing; overlap up to {worst:.3f} s'
assert vo[-1]['at']+vo[-1]['dur']<=64
music=assets/'public/audio/score-heartbeat-breathing.mp3'
manifest=json.loads((assets/'public/audio/race-tracks.json').read_text())['tracks']
licensed=[x for x in manifest if x.get('file')==music.name]
assert len(licensed)==1
l=licensed[0]
assert l['source']=='elevenlabs:music' and l['model']=='music_v2' and l['instrumental'] and l['licence'].startswith('commercial:') and l['music_length_ms']==64000
assert hashlib.sha256(music.read_bytes()).hexdigest()==l['sha256']
(root/'design/heartbeat-breathing-cues.json').write_text(json.dumps(vo,ensure_ascii=False,indent=2))
def run(a):return sp.run(a,check=True)
with TemporaryDirectory(dir=root) as td:
 D=Path(td); premix=D/'mix.wav'
 cmd=['ffmpeg','-v','error','-y']; filters=[]
 for i,cue in enumerate(vo):
  p=assets/'episode-input'/cue['file'];assert p.stat().st_size>0
  cmd+=['-i',str(p)]
  filters.append(f'[{i}:a]aformat=sample_rates=48000:channel_layouts=stereo,adelay={round(cue["at"]*1000)}:all=1[v{i}]')
 cmd+=['-i',str(music)]; n=len(vo)
 filters += [f'[{n}:a]atrim=duration=64,aresample=48000,volume=-9dB,afade=t=out:st=63.1:d=0.9[m]', ''.join(f'[v{i}]' for i in range(n))+f'[m]amix=inputs={n+1}:normalize=0,acompressor=threshold=0.18:ratio=2.4:attack=4:release=95,apad,atrim=end=64[x]']
 run(cmd+['-filter_complex',';'.join(filters),'-map','[x]','-c:a','pcm_f32le',str(premix)])
 norm='loudnorm=I=-14:TP=-3.1:LRA=7'
 j=json.loads(re.findall(r'\{[^{}]+\}',sp.run(['ffmpeg','-hide_banner','-i',str(premix),'-af',norm+':print_format=json','-f','null','-'],capture_output=True,text=True,check=True).stderr)[-1])
 params=':'.join(y+'='+j[x] for x,y in zip(('input_i','input_tp','input_lra','input_thresh','target_offset'),('measured_I','measured_TP','measured_LRA','measured_thresh','offset')))
 run(['ffmpeg','-v','error','-y','-i',str(premix),'-af',norm+':'+params+':linear=true,aresample=48000','-c:a','aac','-b:a','320k','episode-audio.m4a'])
if '--audio-only' in sys.argv:sys.exit()
parts=root/'parts';parts.mkdir(exist_ok=True)
def frame_count(p):
 try:return int(json.loads(sp.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=nb_frames','-of','json',str(p)]))['streams'][0]['nb_frames'])
 except Exception:return 0
picture_digest=hashlib.sha256(b''.join(Path(x).read_bytes() for x in ['design/heartbeat-breathing.html','design/heartbeat-breathing-cues.json','capture-heartbeat-breathing.py','design/anton.woff2','package-lock.json'])).hexdigest()
for i in range(8):
 p=parts/f'heartbeat-breathing-part-{i}.mp4'
 stamp=p.with_suffix('.sha256')
 if frame_count(p)==480 and stamp.exists() and stamp.read_text()==picture_digest:continue
 pending=parts/f'part-{i}.pending.mp4'
 run([sys.executable,'capture-heartbeat-breathing.py','480',str(pending),str(i*480),'1.5'])
 assert frame_count(pending)==480
 pending.replace(p)
 stamp.write_text(picture_digest)
(parts/'concat.txt').write_text(''.join(f"file 'heartbeat-breathing-part-{i}.mp4'\n" for i in range(8)))
release=root/'release';release.mkdir(exist_ok=True);out=release/'heartbeat-breathing.mp4'
run(['ffmpeg','-v','error','-xerror','-y','-f','concat','-safe','0','-i',str(parts/'concat.txt'),'-i','episode-audio.m4a','-map','0:v','-map','1:a','-c','copy','-movflags','faststart',str(out)])
run(['ffmpeg','-v','error','-xerror','-i',str(out),'-map','0:v','-map','0:a','-f','null','-'])
media=json.loads(sp.check_output(['ffprobe','-v','error','-show_entries','stream=codec_name,width,height,avg_frame_rate,nb_frames,duration,channels,sample_rate','-of','json',str(out)]))
v,a=media['streams'];assert (v['codec_name'],v['width'],v['height'],v['avg_frame_rate'],v['nb_frames'])==('h264',1080,1920,'60/1','3840')
assert abs(float(v['duration'])-64)<.001 and abs(float(a['duration'])-64)<.025 and a['channels']==2 and a['sample_rate']=='48000'
av=sp.run(['ffmpeg','-hide_banner','-i',str(out),'-vn','-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True,check=True).stderr.rsplit('Summary:',1)[1]
lu=float(re.search(r'I:\s*([-\d.]+) LUFS',av)[1]);peak=float(re.search(r'Peak:\s*([-\d.]+) dBFS',av)[1]);assert -14.3<=lu<=-13.7 and peak<=-2, (lu,peak)
meta=fix['metadata'];assert len(meta['title'])<65 and '#shorts' not in json.dumps(meta).lower()
meta['description']+=' Illustrative 3D graphics, synthetic narration and an original AI-generated instrumental.'
(release/'heartbeat-breathing.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n')
receipt={'media':media,'lufs':lu,'true_peak':peak,'files':{p.name:{'bytes':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()}for p in release.glob('heartbeat-breathing.*')}}
Path('release-qa.json').write_text(json.dumps(receipt,indent=2)+'\n')
print(json.dumps(receipt,indent=2))
