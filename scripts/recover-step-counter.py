"""Read only matching E07 narration already synthesized in run 50753822948."""
import os, runpy, json, tempfile, re
from pathlib import Path
from voice_align import trim_and_time
mod=runpy.run_path('scripts/generate-race-vo.py')
gv=mod['gv']
key=os.environ['ELEVENLABS_API_KEY']
licence,_=gv.check_licence(key)
path=Path('config/fixtures/step-counter.json')
data=json.loads(path.read_text())
lines=data['race']['voiceover'][:3]
status,body=gv._request('/history?page_size=30&voice_id=3m7vfX9Fk5ZT5FdTpGPy',key)
if status!=200:raise SystemExit(f'History unavailable HTTP {status}. No synthesis attempted.')
saved=0
for n,line in enumerate(lines):
 dst=Path('public/voiceovers')/f'step-counter-{n:02}.mp3'
 if dst.exists():continue
 matches=[x for x in body['history'] if x.get('text')==line['text'] and x.get('voice_id')=='3m7vfX9Fk5ZT5FdTpGPy' and x.get('model_id') in (None,'','eleven_v4') and 1797839083<=x.get('date_unix',0)<=1797839130]
 print('Exact E07 text matches',n,sum(x.get('text')==line['text'] for x in body['history']),'eligible',len(matches))
 if len(matches)!=1:continue
 item=matches[0]['history_item_id']
 assert re.fullmatch('[a-zA-Z0-9_-]+',item)
 status,audio=gv._request('/history/'+item+'/audio',key,raw=True)
 if status!=200:print('Audio GET HTTP',status);continue
 with tempfile.TemporaryDirectory() as td:
  src=Path(td)/'clip.mp3'
  src.write_bytes(audio)
  dur,starts=trim_and_time(str(src),str(dst),line['text'],pad_in=.08)
 tokens=line['text'].split()
 assert len(tokens)==len(starts)
 line.update(dur=dur,model='eleven_v4',licence=licence,hash=mod['line_hash'](line['text'],line['voice'],'eleven_v4'),words=list(zip(tokens,starts,starts[1:]+[dur])),timing='local pause alignment')
 saved+=1
path.write_text(json.dumps(data,indent=2,ensure_ascii=False)+'\n')
print('Recovered E07 clips:',saved)
