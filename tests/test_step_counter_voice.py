import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock
from scripts.step_counter_voice import produce, fixture


class Checkpoint(unittest.TestCase):
    def test_quota_failure_and_resume(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)/'episode.json'
            path.write_bytes(fixture.read_bytes())
            data=json.loads(path.read_text())
            for line in data['race']['voiceover']:
                line.pop('licence',None)
            path.write_text(json.dumps(data))
            gv=Mock()
            gv.check_licence.return_value=('commercial:test','')
            gv._request.return_value=(200,dict(character_limit=44,character_count=0))
            calls=[]
            def synth(line,*args):
                calls.append(line['file'])
                if len(calls)==4:
                    raise RuntimeError('interrupted')
                line['licence']='commercial:test'
            api=dict(gv=gv,pending=lambda lines:[x for x in lines if 'licence' not in x],voice_line=synth)
            with self.assertRaisesRegex(RuntimeError,'quota'):
                produce(path,api,None)
            self.assertFalse(calls)
            gv._request.return_value=(200,dict(character_limit=10000,character_count=0))
            with self.assertRaisesRegex(RuntimeError,'interrupted'):
                produce(path,api,None)
            produce(path,api,None)
            produce(path,api,None)
            self.assertEqual(len(calls),9)
            self.assertEqual(calls[3],calls[4])
            self.assertEqual(len(set(calls)),8)
