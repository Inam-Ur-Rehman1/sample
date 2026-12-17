import hashlib
import json
from pathlib import Path
import unittest

class BlackoutTests(unittest.TestCase):
    def setUp(self):
        self.v=json.loads(Path('config/fixtures/blackout-floor-30.json').read_text())
        self.lines=self.v['race']['voiceover']
        self.cues=json.loads(Path('src/words.json').read_text())

    def test_script_and_timing(self):
        self.assertEqual(len(self.cues),25)
        self.assertEqual(len(self.lines),len(self.cues))
        self.assertEqual(self.v['fps']*self.v['race']['seconds'],3840)
        end=0
        for line,cue in zip(self.lines,self.cues):
            self.assertEqual(line['file'],cue['file'])
            self.assertEqual(line['text'].split(),[v[0] for v in cue['words']])
            self.assertTrue(0<=cue['at']-end<=2.5)
            self.assertTrue(1<=cue['speed']<=1.16)
            self.assertEqual(line['model'],'eleven_v4')
            self.assertTrue(line['licence'].startswith('commercial:'))
            end=cue['at']+line['dur']/cue['speed']
        self.assertLessEqual(end,64)

    def test_no_drafts_or_dupes(self):
        pins=json.loads(Path('config/slot-pins.json').read_text())
        paths=[pin['fixture'] for pin in pins.values() if not pin.get('hold')]
        self.assertEqual(len(paths),len(set(paths)))
        for path in paths:
            item=json.loads(Path(path).read_text())
            self.assertEqual(set(item['sha256']),{'flac','mp4'})
            self.assertEqual(path,'config/fixtures/'+item['id']+'.json')
            self.assertNotIn('#shorts',json.dumps(item['metadata']).lower())
            self.assertLess(len(item['metadata']['title']),65)

    def test_score(self):
        row=next(t for t in json.loads(Path('public/audio/race-tracks.json').read_text())['tracks'] if t['file']=='score-blackout-floor-30.mp3')
        self.assertEqual(row['model'],'music_v2')
        self.assertTrue(row['instrumental'])
        self.assertEqual(row['music_length_ms'],64000)
        self.assertEqual(hashlib.sha256((Path('public/audio')/row['file']).read_bytes()).hexdigest(),row['sha256'])
