"""E07 only. Keep each completed clip even if a subsequent request fails."""
import json
import os
from pathlib import Path
import runpy

base = Path(__file__).resolve().parents[1]
fixture = base / 'config/fixtures/step-counter.json'


def produce(path, api, key):
    episode = json.loads(path.read_text())
    if episode['episode_id'] != 'E07_STEP_COUNTER':
        raise ValueError('Wrong episode')
    lines = episode['race']['voiceover']
    if [x['file'] for x in lines] != [f'step-counter-{n:02}.mp3' for n in range(8)]:
        raise ValueError('Unexpected E07 filenames')
    pending = api['pending'](lines)
    if not pending:
        return
    gv = api['gv']
    gv.require_studio_filters()
    licence, _ = gv.check_licence(key)
    status, info = gv._request('/user/subscription', key)
    if status != 200 or int(info['character_limit']) - int(info['character_count']) < sum(len(x['text']) for x in pending):
        raise RuntimeError('Insufficient or unverified narration quota. No synthesis started.')
    for line in pending:
        api['voice_line'](line, key, licence, gv.ELEVEN_MODEL)
        tmp = path.with_suffix('.tmp')
        tmp.write_text(json.dumps(episode, indent=2, ensure_ascii=False)+'\n')
        tmp.replace(path)


if __name__ == '__main__':
    produce(fixture, runpy.run_path(str(base/'scripts/generate-race-vo.py')), os.environ['ELEVENLABS_API_KEY'])
