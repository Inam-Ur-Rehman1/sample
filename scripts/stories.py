"""Validate pinned Stories and assemble approved 3D renders."""
import argparse, datetime, hashlib, json, subprocess
from pathlib import Path
from ready_release import current_slot, plan, fixture
import reference_music

def load(path):
    return json.loads(Path(path).read_bytes())

def validate(v):
    name=v['id']
    assert len(v['metadata']['title'])<65 and '#shorts' not in json.dumps(v['metadata']).lower()
    assert 62<=v['race']['seconds']<=75 and v['fps']==60
    lines=v['race']['voiceover']
    assert lines and lines[0]['at']<=0.3
    assert all(l['licence'].startswith('commercial:') and l['licence']!='commercial:free' and
               (Path('public/voiceovers')/l['file']).is_file() for l in lines)
    assert not reference_music.check(Path.cwd(), 'score-'+name+'.mp3', v)
    for ext in ['mp4','flac']:
        p=Path('approved')/(name+'.'+ext)
        assert hashlib.sha256(p.read_bytes()).hexdigest()==v['sha256'][ext]

def render(v):
    validate(v)
    name=v['id']
    out=Path('output')
    out.mkdir(exist_ok=True)
    subprocess.run(['ffmpeg','-v','error','-y','-i',f'approved/{name}.mp4','-i',f'approved/{name}.flac',
        '-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','224k','-ar','48000','-ac','2',
        '-movflags','+faststart',str(out/(name+'.mp4'))],check=True)
    (out/(name+'.json')).write_text(json.dumps(v['metadata'],ensure_ascii=False,indent=2))
    (out/'voice-licence.txt').write_text(name+' '+v['race']['voiceover'][0]['licence']+'\n')
    Path('scripts.json').write_text(json.dumps({'videos':[v]}))

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--check',action='store_true')
    p.add_argument('--simulate',type=int)
    p.add_argument('--render')
    p.add_argument('--record')
    a=p.parse_args()
    pins=load('config/slot-pins.json')
    hist=load('history/used-topics.json')
    used={r['video_id'] for r in hist['used']}
    assert not reference_music.check()
    releases=plan(pins,{},[],'00000000-00')
    assert len(releases)==sum(bool(fixture(v)) for v in pins.values())
    for pin in pins.values():
        if fixture(pin): validate(load(fixture(pin)))
    if a.simulate:
        start=datetime.datetime.strptime(current_slot(),"%Y%m%d-%H")
        sent=set()
        for i in range(a.simulate):
            slot=(start+datetime.timedelta(hours=i*6)).strftime('%Y%m%d-%H')
            assert plan({}, {}, [], slot)==[]
            for row in plan(pins,{},[],slot):
                name=load(fixture(pins[row['slot']]))['id']
                if name in used: continue
                assert name not in sent
                sent.add(name)
                used.add(name)
                assert plan(pins,pins,[],slot)==[]
        print(a.simulate,'windows simulated, no unpinned releases, unique queued:',sorted(sent))
    if a.render or a.record:
        slot=a.render or a.record
        v=load(fixture(pins[slot]))
        assert v['id'] not in used
        if a.render: render(v)
        else:
            hist['used'].append(dict(video_id=v['id'],slot=slot,title=v['metadata']['title'],
                                     pillar=v['pillar'],hook=v['hook'],source='daily'))
            Path('history/used-topics.json').write_text(json.dumps(hist,indent=2)+'\n')
    print('Verified',len(releases),'pins')

if __name__=='__main__': main()
