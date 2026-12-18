import json
import unittest
from pathlib import Path

class Hydration(unittest.TestCase):
    def test_narration(self):
        fixture=json.loads(Path('config/fixtures/why-body-needs-water.json').read_text())
        cues=json.loads(Path('src/water/words.json').read_text())
        self.assertEqual(fixture['episode_id'],'E01_WHY_BODY_NEEDS_WATER')
        self.assertEqual(len(cues),20)
        self.assertEqual(len(fixture['race']['voiceover']),len(cues))
        last=0
        for clip,cue in zip(fixture['race']['voiceover'],cues):
            self.assertEqual(clip['voice'],'q0PCqBlLEWqtUZJ2DYn7')
            self.assertEqual(clip['file'],cue['file'])
            self.assertEqual(clip['text'].split(),[w[0] for w in cue['words']])
            self.assertTrue(0<=cue['at']-last<=2.5)
            last=cue['at']+clip['dur']/cue['speed']
        self.assertLessEqual(last,64)
    def test_score(self):
        score=next(row for row in json.loads(Path('public/audio/race-tracks.json').read_text())['tracks'] if row['file']=='score-why-body-needs-water.mp3')
        self.assertEqual(score['model'],'music_v2')
        self.assertTrue(score['instrumental'])
        self.assertEqual(score['music_length_ms'],64000)
