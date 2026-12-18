import json, subprocess
from pathlib import Path
assets=Path('episode-input')
src=json.loads(Path('config/fixtures/strength-adaptation.json').read_text())
assert src['id']=='strength-adaptation' and src['episode_id']=='E04_STRENGTH_ADAPTATION'
cuts=[0,7,14,21,30,40,50,58,64]
for n,cue in enumerate(src['race']['voiceover']):
 assert cue['licence'].startswith('commercial:') and cue['model']=='eleven_v4'
 clip=Path('public/voiceovers')/cue['file']
 d=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',str(clip)]).decode())
 span=cuts[n+1]-cuts[n]-.19
 ratio=max(1.0,d/span)
 assert ratio<=1.20, f'Cue {n} needs rewrite, not heavy speed-up: {ratio}'
 dst=assets/clip.name
 if ratio>1:
  subprocess.run(['ffmpeg','-v','error','-y','-i',str(clip),'-af',f'atempo={ratio:.6f}','-c:a','libmp3lame','-b:a','192k',str(dst)],check=True)
 else: dst.write_bytes(clip.read_bytes())
 cue['at']=round(cuts[n]+(.12 if n==0 else .08),3)
 cue['dur']=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',str(dst)]).decode())
 cue['words']=[[w,round(a/ratio,3),round(b/ratio,3)] for w,a,b in cue['words']]
 if cue['at']+cue['dur']>cuts[n+1]+.015: raise ValueError((n,cue['at'],cue['dur'],cuts[n+1]))
 print(n,cue['file'],round(cue['dur'],2),round(ratio,3))
(assets/'timed-fixture.json').write_text(json.dumps(src,ensure_ascii=False,indent=2))
