import json, subprocess
from pathlib import Path
assets=Path('episode-input')
assets.mkdir(exist_ok=True)
src=json.loads(Path('config/fixtures/step-counter.json').read_text())
assert src['id']=='step-counter' and src['episode_id']=='E07_STEP_COUNTER'
cuts=[0,9,18,27,36,45,54,63,72]
for n,cue in enumerate(src['race']['voiceover']):
 assert (cue['licence'],cue['model'],cue['voice'])==('Apache-2.0','Kokoro-82M','am_michael')
 # Align the original written words to Kokoro's timed subword tokens.
 clean=lambda s: ''.join(c for c in s.lower() if c.isalnum())
 tokens=[t for t in cue['words'] if clean(t[0])]
 words=[]
 for word in cue['text'].split():
  current=''
  first=tokens[0][1]
  while current!=clean(word):
   piece,_,last=tokens.pop(0)
   current+=clean(piece)
   assert clean(word).startswith(current),(word,current)
  words.append([word,first,last])
 assert not tokens
 cue['words']=words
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
