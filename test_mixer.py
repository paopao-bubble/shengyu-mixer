r"""Run with .venv\Scripts\python.exe -m unittest. Set TEST_DEMUCS=1 for CPU inference."""
import os
import json
from pathlib import Path
import tempfile
import unittest
from io import BytesIO
import numpy as np
import soundfile as sf
import server


class MixerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(tmp.cleanup)
        cls.addClassCleanup(setattr, server, 'CACHE', server.CACHE)
        server.CACHE = Path(tmp.name)
        cls.web = server.app.test_client()

    def load(self, path):
        response = self.web.post('/import', data=path.read_bytes(), content_type='application/octet-stream')
        self.assertEqual(response.status_code, 200, response.data)
        return response.json['id']

    def test_import(self):
        for extension in ['m4a', 'wav', 'mp3', 'flac', 'ogg']:
            path = server.CACHE / ('test.' + extension)
            server.run(['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', 'sine=duration=1', path])
            key = self.load(path)
            self.assertTrue((server.CACHE / key / 'mix.wav').exists())
        with self.assertLogs(server.app.logger, level='ERROR'):
            self.assertEqual(self.web.post('/import', data=b'broken', content_type='audio/mpeg').status_code,400)

    def test_export(self):
        key = self.load(server.ROOT / 'sounds' / 'forest.ogg')
        settings = dict(split=False, levels=[0], pitch=2, rate=1.25, env='sea', ambient=.3, master=.8)
        with self.web.post('/export/'+key, json=settings) as response:
            self.assertEqual(response.status_code,200)
            a, sr = sf.read(BytesIO(response.data))
            self.assertEqual(sr,44100)
            self.assertAlmostEqual(len(a)/sr,17/1.25,delta=.1)
            self.assertGreater(a.std(),.005)
            self.assertGreater(a[-sr:].std(),.005)
        for source in server.KEYS:
            self.assertEqual(self.web.post('/export/'+key, json={'source':source}).status_code,409)
        self.assertEqual(self.web.post('/export/'+key, json={'format':'bad'}).status_code,400)
        self.assertEqual(self.web.post('/split/demo').status_code,404)

    def test_roundtrip(self):
        codecs = dict(mp3='mp3', wav='pcm_s16le', flac='flac', ogg='vorbis', m4a='aac', aac='aac',
                      opus='opus', wma='wmav2', aiff='pcm_s16be', wv='wavpack', ac3='ac3', webm='opus')
        self.assertEqual(set(server.FORMATS), set(codecs))
        path = server.CACHE / 'input.wav'
        server.run(['ffmpeg','-v','error','-i',server.ROOT / 'sounds' / 'sea.ogg','-t',3,path])
        key = self.load(path)
        for ext, codec in codecs.items():
            with self.subTest(extension=ext):
                settings = dict(split=False, levels=[1], pitch=0, rate=1, env='', master=.8, format=ext)
                with self.web.post('/export/'+key, json=settings) as result:
                    self.assertEqual(result.status_code,200)
                    self.assertTrue(result.headers['Content-Disposition'].endswith('mix.'+ext))
                    path = server.CACHE / ('result.'+ext)
                    path.write_bytes(result.data)
                streams = json.loads(server.run(['ffprobe','-v','error','-show_streams','-of','json',path]))
                self.assertEqual(streams['streams'][0]['codec_name'], codec)
                data,sr = sf.read(server.CACHE / self.load(path) / 'mix.wav')
                self.assertAlmostEqual(len(data)/sr,3,delta=.15)
                self.assertGreater(data.std(),.001)

    @unittest.skipUnless(os.environ.get('TEST_DEMUCS'), 'optional CPU test')
    def test_split(self):
        path = server.CACHE / 'sample.mp3'
        src = os.getenv('TEST_AUDIO',server.ROOT / 'sounds' / 'forest.ogg')
        server.run(['ffmpeg','-v','error','-i',src,'-t',9,path])
        d = server.CACHE / self.load(path)
        state = {}
        server.split(d.name, state)
        self.assertEqual(state['phase'],'done')
        mix = sf.read(d / 'mix.wav')[0]
        rebuilt = sum(sf.read(d / (key+'.wav'))[0] for key in server.KEYS)
        self.assertLess(np.abs(rebuilt-mix).max(),.0002)
        for k in server.KEYS:
            with self.web.post('/export/'+d.name, json=dict(source=k,format='wav')) as result:
                audio,_ = sf.read(BytesIO(result.data))
                np.testing.assert_array_equal(audio,sf.read(d / (k+'.wav'))[0])
