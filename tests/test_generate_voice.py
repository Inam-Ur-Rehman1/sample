"""Voiceover rules: licensed ElevenLabs narration only (paid plan verified, no edge-tts), natural-narrator settings,
150 ms dead-air trim, per-clip licence records.
Run: python3 -m unittest discover -s tests -v
"""
import base64
import hashlib
import importlib.util
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("voice", ROOT / "scripts" / "generate-voice.py")
voice = importlib.util.module_from_spec(spec)
spec.loader.exec_module(voice)
sys.path.insert(0, str(ROOT / "scripts"))
import voice_align as va  # noqa: E402

# Simulated failures in these tests must not show up as real ::warning / ::error annotations or step-summary lines on the
# GitHub Actions run page (the daily workflow runs this suite before the real voice step).
_quiet = mock.patch.dict(os.environ, {"GITHUB_STEP_SUMMARY": "", "GITHUB_ACTIONS": ""})


def setUpModule():
    _quiet.start()
    voice.GHA = False


def tearDownModule():
    _quiet.stop()


VIDEO = {"id": "unit-test-video", "voice": "eleven", "scenes": [{"text": "A brand new line that has never been voiced."}]}
PAID = "commercial:starter"


def ctx(**kw):
    return {"key": "k", "voice": voice.ELEVEN_DEFAULT, "model": voice.ELEVEN_MODEL, "voice_name": "George",
            "licence": PAID, "licence_error": None, **kw}


def subscription(tier, status):
    return lambda path, key, *a, **k: (200, {"tier": tier, "status": status}) if path == "/user/subscription" else (404, {})


def make_mp3(path, seconds=2.0):
    expr = "if(between(t,0.3,1.7),0.2*sin(2*PI*220*t)*(1+0.5*sin(2*PI*3*t)),0)"
    subprocess.run(va.ffmpeg() + ["-loglevel", "error", "-y", "-f", "lavfi", "-i", f"aevalsrc=exprs='{expr}':s=44100:d={seconds}",
                                  "-c:a", "libmp3lame", "-b:a", "160k", path], check=True)


class LicenceTests(unittest.TestCase):
    def test_paid_plan_is_a_commercial_licence(self):
        with mock.patch.object(voice, "_request", subscription("starter", "active")):
            lic, note = voice.check_licence("k")
        self.assertEqual(lic, "commercial:starter")
        self.assertIn("commercial licence", note)

    def test_free_plan_is_refused(self):
        for tier, status in (("free", "free"), ("free", "active"), ("starter", "free_disabled")):
            with mock.patch.object(voice, "_request", subscription(tier, status)):
                with self.assertRaises(voice.VoiceError) as e:
                    voice.check_licence("k")
            self.assertIn("no commercial licence", str(e.exception), (tier, status))

    def test_inactive_subscription_is_refused(self):
        with mock.patch.object(voice, "_request", subscription("creator", "incomplete")):
            with self.assertRaises(voice.VoiceError) as e:
                voice.check_licence("k")
        self.assertIn("not active", str(e.exception))

    def test_key_that_cannot_read_the_plan_is_refused(self):
        denied = lambda *a, **k: (401, {"detail": {"status": "missing_permissions", "message": "The API key you used is missing the permission user_read to execute this operation."}})
        with mock.patch.object(voice, "_request", denied):
            with self.assertRaises(voice.VoiceError) as e:
                voice.check_licence("k")
        self.assertIn("User: Read", str(e.exception))

    def test_unverified_plan_blocks_new_voiceovers(self):
        called = []
        with mock.patch.object(voice, "eleven_synth", lambda *a, **k: called.append(a)):
            with self.assertRaises(voice.VoiceError) as e:
                voice.voice_video(VIDEO, ctx(licence=None, licence_error="this ElevenLabs account is on the free plan"), {})
        self.assertIn("free plan", str(e.exception))
        self.assertEqual(called, [])

    def test_edge_tts_is_gone_and_old_voice_keys_use_the_narrator(self):
        for name in ("EDGE", "edge_synth", "edge_allowed"):
            self.assertFalse(hasattr(voice, name), name)
        source = (ROOT / "scripts" / "generate-voice.py").read_text(encoding="utf-8")
        self.assertNotIn("import edge_tts", source)
        self.assertNotIn("ALLOW_EDGE_TTS_FALLBACK", source)
        for old in voice.RETIRED_VOICES:
            self.assertEqual(voice.voice_key({"id": "x", "voice": old}), "eleven")
        self.assertEqual(voice.voice_key({"id": "x", "voice": "none"}), "none")
        self.assertEqual(voice.voice_key({"id": "x"}), "eleven")

    def test_unlicensed_cached_clip_is_revoiced_and_licensed_clip_is_reused(self):
        c = ctx()
        tag = voice.settings_tag(c)
        text = VIDEO["scenes"][0]["text"]
        clip = {"file": "voiceovers/unit-test-video-s1.mp3", "duration": 2.0, "words": [0.1] * 8, "text": text,
                "hash": hashlib.sha1(f"{tag}|{text}".encode()).hexdigest()[:12], "provider": "edge:christopher"}
        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(voice, "OUT", tmp):
            Path(tmp, "unit-test-video-s1.mp3").write_bytes(b"old")

            def synth(*a, **k):
                raise voice.VoiceError("synth called")
            with mock.patch.object(voice, "eleven_synth", synth):
                with self.assertRaises(voice.VoiceError) as e:  # same text + hash, but no licence → voiced again
                    voice.voice_video(VIDEO, c, {VIDEO["id"]: {"scenes": [clip]}})
                self.assertIn("synth called", str(e.exception))
                licensed = {**clip, "provider": f"elevenlabs:{c['voice']}:{c['model']}", "licence": PAID}
                self.assertEqual(voice.voice_video(VIDEO, c, {VIDEO["id"]: {"scenes": [licensed]}}), [licensed])
                connector = {**clip, "provider": "elevenlabs:connector:george", "hash": "other", "licence": PAID}
                self.assertEqual(voice.voice_video(VIDEO, c, {VIDEO["id"]: {"scenes": [connector]}}), [connector])
                with self.assertRaises(voice.VoiceError):  # a connector clip without a licence is not kept either
                    voice.voice_video(VIDEO, c, {VIDEO["id"]: {"scenes": [{**connector, "licence": None}]}})

    def test_new_clip_records_its_licence(self):
        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(voice, "OUT", tmp):
            src = os.path.join(tmp, "tone.mp3")
            make_mp3(src)
            words = [(w, 0.3 + i * 0.15, 0.4 + i * 0.15) for i, w in enumerate(VIDEO["scenes"][0]["text"].split())]

            def synth(text, voice_id, model, path, key):
                Path(path).write_bytes(Path(src).read_bytes())
                return words, dict(voice.ELEVEN_SETTINGS)
            with mock.patch.object(voice, "eleven_synth", synth):
                [scene] = voice.voice_video(VIDEO, ctx(), {})
        self.assertEqual(scene["licence"], PAID)
        self.assertTrue(scene["provider"].startswith("elevenlabs:"))
        self.assertRegex(scene["licensed_on"], r"^\d{4}-\d{2}-\d{2}$")

    def test_licence_file_lists_every_video(self):
        videos = [{"id": "a"}, {"id": "b"}, {"id": "c"}]
        manifest = {"a": {"scenes": [{"licence": PAID}, {"licence": PAID}]}, "b": {"scenes": [{"licence": PAID}, {}]}}
        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(voice, "LICENCE_FILE", os.path.join(tmp, "voice-licence.txt")):
            voice.write_licence_file(videos, {"a": "eleven", "b": "eleven", "c": "none"}, manifest)
            lines = Path(tmp, "voice-licence.txt").read_text(encoding="utf-8").splitlines()
        self.assertEqual(lines[1:], ["a commercial:starter", "b UNLICENSED", "c no-voice"])

    def test_check_licence_mode_uses_no_credits(self):
        calls = []
        def fake(path, key, body=None, method="GET", timeout=120, raw=False):
            calls.append((method, path))
            if path == "/user/subscription":
                return 200, {"tier": tier, "status": "active"}
            if path.startswith("/voices/"):
                return 200, {"name": "George"}
            return 200, [{"model_id": "eleven_v4", "name": "Eleven v4"}, {"model_id": "eleven_multilingual_v2", "name": "Multilingual v2"}]
        env = {"ELEVENLABS_API_KEY": "k", "ELEVENLABS_VOICE_ID": "", "ELEVENLABS_MODEL_ID": ""}
        for tier in ("starter", "free"):
            with mock.patch.object(voice, "_request", fake), mock.patch.dict(os.environ, env), \
                    mock.patch.object(sys, "argv", ["generate-voice.py", "--check-licence"]):
                if tier == "starter":
                    self.assertIsNone(voice.main())
                else:
                    with self.assertRaises(SystemExit) as e:
                        voice.main()
                    self.assertIn("free plan", str(e.exception.code))
        self.assertTrue(all(m == "GET" for m, _ in calls), calls)  # read-only: no text-to-speech request
        with mock.patch.dict(os.environ, {"ELEVENLABS_API_KEY": ""}), mock.patch.object(sys, "argv", ["generate-voice.py", "--check-licence"]):
            with self.assertRaises(SystemExit) as e:
                voice.main()
        self.assertIn("ELEVENLABS_API_KEY is not set", str(e.exception.code))

    def test_import_refuses_free_plan_audio(self):
        r = subprocess.run([sys.executable, str(ROOT / "scripts" / "import-voice.py"), "x", "1", "clip.mp3", "elevenlabs:connector", "--plan", "free"],
                           capture_output=True, text=True)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("no commercial licence", r.stderr + r.stdout)


class VoiceTests(unittest.TestCase):
    def test_declan_sage_on_eleven_v4_defaults(self):
        self.assertEqual(voice.ELEVEN_DEFAULT, "kqVT88a5QfII1HNAEPTJ")  # Declan Sage
        self.assertEqual(voice.ELEVEN_MODEL, "eleven_v4")
        self.assertEqual(voice.FALLBACK_MODEL, "eleven_multilingual_v2")
        self.assertEqual(voice.eleven_settings("eleven_v4"), {"stability": 0.32, "similarity_boost": 0.78})
        self.assertEqual(voice.eleven_settings("eleven_multilingual_v2"),
                         {"stability": 0.32, "similarity_boost": 0.78, "style": 0.42, "use_speaker_boost": True})
        self.assertIn("Declan Sage", voice.KNOWN_VOICES[voice.ELEVEN_DEFAULT])

    def test_voice_id_can_be_overridden(self):
        env = {"ELEVENLABS_API_KEY": "", "ELEVENLABS_VOICE_ID": "JBFqnCBsd6RMkjVDRZzb", "ELEVENLABS_MODEL_ID": ""}
        seen = {}
        def fake_video(v, c, old):
            seen.update(c)
            raise voice.VoiceError("stop")
        with mock.patch.dict(os.environ, env), mock.patch.object(sys, "argv", ["generate-voice.py"]), \
                mock.patch.object(voice, "voice_video", fake_video):
            with self.assertRaises(SystemExit):
                voice.main()
        self.assertEqual((seen["voice"], seen["model"]), ("JBFqnCBsd6RMkjVDRZzb", "eleven_v4"))

    def test_raw_http_request_is_well_formed(self):
        captured = {}
        class Resp:
            status = 200
            def __enter__(self): return self
            def __exit__(self, *a): return False
            def read(self): return json.dumps({"audio_base64": "", "alignment": {}}).encode()
        def fake_urlopen(req, timeout=0):
            captured.update(url=req.full_url, method=req.get_method(), headers=dict(req.header_items()), body=json.loads(req.data))
            return Resp()
        with mock.patch.object(voice.urllib.request, "urlopen", fake_urlopen), mock.patch("builtins.open", mock.mock_open()):
            voice.eleven_synth("You're not lazy... you're overloaded.", voice.ELEVEN_DEFAULT, "eleven_v4", "/dev/null", "secret-key")
        self.assertEqual(captured["url"], "https://api.elevenlabs.io/v1/text-to-speech/kqVT88a5QfII1HNAEPTJ/with-timestamps?output_format=mp3_44100_128")
        self.assertEqual(captured["method"], "POST")
        self.assertEqual(captured["headers"]["Content-type"], "application/json")
        self.assertEqual(captured["headers"]["Xi-api-key"], "secret-key")
        self.assertEqual(captured["body"], {"text": "You're not lazy... you're overloaded.", "model_id": "eleven_v4",
                                            "voice_settings": {"stability": 0.32, "similarity_boost": 0.78}})

    def test_fallback_payload_adds_style_and_speaker_boost(self):
        sent = []
        def fake(path, key, body=None, method="GET", timeout=120, raw=False):
            sent.append(body)
            return 200, {"audio_base64": base64.b64encode(b"mp3").decode(), "alignment": {}}
        with mock.patch.object(voice, "_request", fake), mock.patch("builtins.open", mock.mock_open()):
            voice.eleven_synth("Hello.", voice.ELEVEN_DEFAULT, "eleven_multilingual_v2", "/dev/null", "k")
        self.assertEqual(sent[0]["model_id"], "eleven_multilingual_v2")
        self.assertEqual(sent[0]["voice_settings"], {"stability": 0.32, "similarity_boost": 0.78, "style": 0.42, "use_speaker_boost": True})

    def test_describe_falls_back_when_v4_is_not_offered(self):
        def fake(path, key, *a, **k):
            if path.startswith("/voices/"):
                return 200, {"name": "Declan Sage - Wise, Deliberate, Captivating"}
            return 200, [{"model_id": "eleven_multilingual_v2", "name": "Eleven Multilingual v2"}]
        with mock.patch.object(voice, "_request", fake):
            name, model, model_name = voice.describe(voice.ELEVEN_DEFAULT, "eleven_v4", "k")
        self.assertEqual((model, model_name), ("eleven_multilingual_v2", "Eleven Multilingual v2"))

    def test_library_voice_without_metadata_is_not_fatal_but_unusable_voice_is(self):
        def fake(path, key, *a, **k):
            if path.startswith("/voices/"):
                return 404, {"detail": {"status": "voice_not_found", "message": "A voice with this id was not found."}}
            return 200, [{"model_id": "eleven_v4", "name": "Eleven v4"}]
        with mock.patch.object(voice, "_request", fake):
            name, model, _ = voice.describe(voice.ELEVEN_DEFAULT, "eleven_v4", "k")
        self.assertEqual((name, model), (voice.KNOWN_VOICES[voice.ELEVEN_DEFAULT], "eleven_v4"))
        tts_404 = lambda *a, **k: (404, {"detail": {"status": "voice_not_found", "message": "A voice with the voice_id was not found."}})
        with mock.patch.object(voice, "_request", tts_404):
            with self.assertRaises(voice.VoiceError) as e:
                voice.eleven_synth("Hello.", "unknownvoice", "eleven_multilingual_v2", "/dev/null", "k")
        self.assertIn("My Voices", str(e.exception))

    def test_new_line_without_key_raises(self):
        with self.assertRaises(voice.VoiceError) as e:
            voice.voice_video(VIDEO, ctx(key=""), {})
        self.assertIn("ELEVENLABS_API_KEY", str(e.exception))

    def test_script_stops_loudly_without_key(self):
        manifest = ROOT / "public" / "voiceovers" / "manifest.json"
        before = hashlib.sha1(manifest.read_bytes()).hexdigest()
        env = {k: v for k, v in os.environ.items() if k not in ("ELEVENLABS_API_KEY", "GITHUB_ACTIONS", "GITHUB_STEP_SUMMARY")}
        r = subprocess.run([sys.executable, str(ROOT / "scripts" / "generate-voice.py")], env=env, capture_output=True, text=True)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("ELEVENLABS_API_KEY", r.stderr + r.stdout)
        self.assertEqual(before, hashlib.sha1(manifest.read_bytes()).hexdigest(), "nothing may be written when the run stops")

    def test_request_uses_tuned_settings_and_model(self):
        sent = []
        def fake(path, key, body=None, method="GET", timeout=120, raw=False):
            sent.append((path, body))
            return 200, {"audio_base64": base64.b64encode(b"mp3").decode(),
                         "alignment": {"characters": list("Hi you"), "character_start_times_seconds": [0.2, 0.3, 0.4, 0.5, 0.6, 0.7],
                                       "character_end_times_seconds": [0.3, 0.4, 0.5, 0.6, 0.7, 0.8]}}
        with mock.patch.object(voice, "_request", fake), mock.patch("builtins.open", mock.mock_open()):
            words, used = voice.eleven_synth("Hi you", voice.ELEVEN_DEFAULT, voice.ELEVEN_MODEL, "/dev/null", "k")
        path, body = sent[0]
        self.assertIn("/with-timestamps", path)
        self.assertEqual(body["model_id"], "eleven_v4")
        self.assertEqual(body["voice_settings"], {"stability": 0.32, "similarity_boost": 0.78})  # no style / speaker boost on v4
        self.assertEqual([w[0] for w in words], ["Hi", "you"])

    def test_api_error_is_raised_not_swallowed(self):
        with mock.patch.object(voice, "_request", lambda *a, **k: (401, {"detail": {"status": "quota_exceeded", "message": "quota exceeded"}})):
            with self.assertRaises(voice.VoiceError) as e:
                voice.eleven_synth("Hello there.", voice.ELEVEN_DEFAULT, voice.ELEVEN_MODEL, "/dev/null", "k")
        self.assertIn("quota", str(e.exception))

    def test_stability_preset_retry_for_v3(self):
        calls = []
        def fake(path, key, body=None, method="GET", timeout=120, raw=False):
            calls.append(dict(body["voice_settings"]))
            if len(calls) == 1:
                return 422, {"detail": {"message": "stability must be one of 0.0, 0.5, 1.0"}}
            return 200, {"audio_base64": base64.b64encode(b"mp3").decode(), "alignment": {}}
        with mock.patch.object(voice, "_request", fake), mock.patch("builtins.open", mock.mock_open()):
            _, used = voice.eleven_synth("Hello.", voice.ELEVEN_DEFAULT, "eleven_v3", "/dev/null", "k")
        self.assertEqual(calls[0]["stability"], 0.32)
        self.assertEqual(used["stability"], 0.5)

    def test_v4_rejection_signals_fallback(self):
        for msg in ("eleven_v4 is not available for this voice", "This voice is not compatible with the selected model"):
            with mock.patch.object(voice, "_request", lambda *a, m=msg, **k: (400, {"detail": {"message": m}})):
                with self.assertRaises(voice.ModelUnavailable, msg=msg):
                    voice.eleven_synth("Hello there.", voice.ELEVEN_DEFAULT, "eleven_v4", "/dev/null", "k")

    def test_video_is_revoiced_on_fallback_model(self):
        models = []
        def fake_synth(text, voice_id, model, path, key):
            models.append(model)
            if model == "eleven_v4":
                raise voice.ModelUnavailable("eleven_v4 can't be used here")
            raise voice.VoiceError("stop after the fallback call")  # no real audio needed for this check
        c = ctx(model="eleven_v4")
        with mock.patch.object(voice, "eleven_synth", fake_synth):
            with self.assertRaises(voice.VoiceError):
                voice.voice_video(VIDEO, c, {})
        self.assertEqual(models, ["eleven_v4", "eleven_multilingual_v2"])
        self.assertEqual(c["model"], "eleven_multilingual_v2")

    def test_studio_mic_finish_runs_and_keeps_inner_pauses(self):
        import numpy as np
        self.assertIn("highpass=f=80", va.STUDIO)
        self.assertIn("equalizer=f=180:t=q:w=1:g=2", va.STUDIO)
        self.assertIn("acompressor=", va.STUDIO)
        with tempfile.TemporaryDirectory() as tmp:
            src, dst = os.path.join(tmp, "in.mp3"), os.path.join(tmp, "out.mp3")
            # 0.6 s silence · 0.8 s "speech" · 0.5 s mid-line pause · 0.8 s "speech" · 0.7 s silence
            expr = "if(between(t,0.6,1.4)+between(t,1.9,2.7),0.2*sin(2*PI*220*t)*(1+0.5*sin(2*PI*3*t)),0)"
            subprocess.run(va.ffmpeg() + ["-loglevel", "error", "-y", "-f", "lavfi", "-i", f"aevalsrc=exprs='{expr}':s=44100:d=3.4",
                                          "-c:a", "libmp3lame", "-b:a", "160k", src], check=True)
            cut = voice.trim(src, dst, 0.6, 2.7)
            self.assertAlmostEqual(cut, 0.45, places=2)  # 600 ms lead-in → 150 ms kept
            a = va.decode(dst)
            self.assertAlmostEqual(len(a) / va.SR, 2.4, delta=0.08)  # 0.15 + 2.1 + 0.15
            mid = a[int(1.05 * va.SR):int(1.35 * va.SR)]  # original 1.5–1.8 s: the pause inside the line is still there
            self.assertLess(np.abs(mid).max(), 0.02)

    def test_only_dead_air_beyond_150ms_is_trimmed(self):
        self.assertEqual(voice.cut_points(0.50, 3.00, 3.60), (0.35, 3.15))  # 500 ms lead / 600 ms tail → keep 150 ms each
        self.assertEqual(voice.cut_points(0.10, 3.50, 3.55), (0.0, 3.55))   # short silences are left untouched


if __name__ == "__main__":
    unittest.main()
