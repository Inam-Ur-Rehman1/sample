import json,subprocess,torch,numpy as np,soundfile as sf
from pathlib import Path
from kokoro import KPipeline
torch.set_num_threads(2)
torch.manual_seed(7)
pipe=KPipeline(lang_code='a',repo_id='hexgrad/Kokoro-82M',device='cpu')
path=Path('config/fixtures/tearflow.json')
f=json.loads(path.read_text())
for i,c in enumerate(f['race']['voiceover']):
    if i != 6: continue
    c["text"]="Most nights include four to six sleep cycles. Each trip through the tearflow can look a little different."
    speed=1.
    for turn in range(4):
        r,=list(pipe(c['text'],voice='am_michael',speed=speed))
        a=r.audio.numpy().reshape(-1)
        start=max(0,int(np.flatnonzero(abs(a)>.005)[0])-960)
        end=min(len(a),int(np.flatnonzero(abs(a)>.005)[-1])+1920)
        dur=(end-start)/24000
        if 6.55<=dur<=7.65: break
        speed=float(np.clip(speed*dur/7.1,.76,1.24))
    print(f'::notice::cue {i} duration {dur}',flush=True)
    assert 5.5<dur<9.8
    words=[]
    for t in r.tokens:
        if t.start_ts is None:continue
        words.append([t.text,max(0,t.start_ts-start/24000),min(dur,t.end_ts-start/24000)])
    assert words
    sf.write('clip.wav',a[start:end],24000)
    subprocess.run(['ffmpeg','-y','-loglevel','error','-i','clip.wav','-b:a','192k','public/voiceovers/'+c['file']],check=True)
    c.update(voice='am_michael',model='Kokoro-82M',licence='Apache-2.0',dur=dur,words=words)
path.write_text(json.dumps(f,indent=2,ensure_ascii=False)+'\n')
