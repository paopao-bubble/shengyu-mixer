"""Single-user, loopback-only mixer."""
import hashlib
import json
import logging
import os
import re
import shutil
import subprocess
import threading
import time
import uuid
import webbrowser
import zipfile
from pathlib import Path

from flask import Flask, abort, jsonify, request, send_file
from werkzeug.serving import make_server
from separate import separate, KEYS, MARKER
from arrange import arrange, MODES

BASE = Path(__file__).resolve().parent
ROOT = BASE / 'public'
CACHE = BASE / '.cache'
CACHE.mkdir(exist_ok=True)
app = Flask(__name__, static_folder=str(ROOT), static_url_path='')
app.config.update(MAX_CONTENT_LENGTH=300 * 1024**2, TRUSTED_HOSTS=['localhost', '127.0.0.1'])
jobs = {}
worker = threading.Lock()
names = ['forest', 'night', 'stream', 'rain', 'sea', 'fire']
# extension -> MIME type, user-facing encoding, output sample rate, FFmpeg arguments
FORMATS = {
    'wav': ('audio/wav', 'PCM 16 位', 44100, ['pcm_s16le']),
    'mp3': ('audio/mpeg', 'MP3 · 320 kbps', 44100, ['libmp3lame', '-b:a', '320k']),
    'flac': ('audio/flac', 'FLAC 无损', 44100, ['flac', '-sample_fmt', 's16']),
    'ogg': ('audio/ogg', 'Vorbis · Q6', 44100, ['libvorbis', '-q:a', '6']),
    'm4a': ('audio/mp4', 'AAC · 256 kbps', 44100, ['aac', '-b:a', '256k', '-movflags', '+faststart']),
    'aac': ('audio/aac', 'AAC / ADTS · 256 kbps', 44100, ['aac', '-b:a', '256k', '-f', 'adts']),
    'opus': ('audio/ogg', 'Opus · 192 kbps', 48000, ['libopus', '-b:a', '192k']),
    'wma': ('audio/x-ms-wma', 'WMA 2 · 192 kbps', 44100, ['wmav2', '-b:a', '192k']),
    'aiff': ('audio/aiff', 'PCM 16 位', 44100, ['pcm_s16be']),
    'wv': ('audio/wavpack', 'WavPack 无损', 44100, ['wavpack', '-sample_fmt', 's16p']),
    'ac3': ('audio/ac3', 'Dolby Digital · 384 kbps', 48000, ['ac3', '-b:a', '384k']),
    'webm': ('audio/webm', 'Opus · 192 kbps', 48000, ['libopus', '-b:a', '192k']),
}
input_options = ['-protocol_whitelist', 'file', '-format_whitelist',
                 'mp3,wav,flac,ogg,mov,mp4,m4a,3gp,3g2,mj2,aac,asf,ape,matroska,webm,aiff,wv,amr,ac3,caf,tta']


def run(args, timeout=150):
    return subprocess.run(list(map(str, args)), capture_output=True, timeout=timeout,
                          check=True, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0)).stdout


@app.before_request
def local_only():
    if request.method == 'POST' and request.headers.get('Origin', request.host_url[:-1]) != request.host_url[:-1]:
        abort(403)


@app.get('/')
def index():
    return send_file(ROOT / 'index.html')


@app.get('/formats')
def formats():
    return jsonify([dict(ext=ext, description=desc, rate=rate)
                    for ext, (_, desc, rate, _) in FORMATS.items()])


@app.errorhandler(413)
def large(e):
    return jsonify(error='文件超过 300 MB，请选择较小的歌曲'), 413


def folder(key):
    if not re.fullmatch('[a-f0-9]{64}', key) or not (CACHE / key / 'info.json').is_file():
        abort(404)
    return CACHE / key


@app.post('/import')
def upload():
    src = CACHE / uuid.uuid4().hex
    digest = hashlib.sha256()
    try:
        with src.open('wb') as f:
            while chunk := request.stream.read(1024 * 512):
                digest.update(chunk)
                f.write(chunk)
        key = digest.hexdigest()
        d = CACHE / key
        info = d / 'info.json'
        if info.exists():
            return jsonify(json.loads(info.read_text(encoding='utf8')))
        d.mkdir(exist_ok=True)
        probe = json.loads(run(['ffprobe', '-v', 'error', *input_options,
                                '-show_format', '-show_streams', '-of', 'json', src]))
        stream = next((s for s in probe['streams'] if s.get('codec_type') == 'audio'), {})
        tags = {k.lower(): v for src_tags in [stream, probe['format']]
                for k, v in src_tags.get('tags', {}).items()}
        if float(probe['format'].get('duration', 0)) > 600:
            return jsonify(error='单首支持 10 分钟以内，请先截取片段'), 400
        cmd = ['ffmpeg', '-nostdin', '-v', 'error', '-y', *input_options, '-i', src]
        run(cmd + ['-map', '0:a:0', '-ar', 44100, '-ac', 2, '-t', 601, d / 'mix.wav'])
        import wave
        with wave.open(str(d / 'mix.wav')) as f:
            if not 0 < f.getnframes() <= 600 * 44100:
                return jsonify(error='请导入 10 分钟以内的有效音频'), 400
        for stream in probe['streams']:
            if stream.get('disposition', {}).get('attached_pic'):
                try:
                    run(cmd + ['-map', '0:' + str(stream['index']), '-frames:v', 1,
                               '-vf', 'scale=256:256:force_original_aspect_ratio=decrease', d / 'cover.jpg'])
                except subprocess.SubprocessError:
                    (d / 'cover.jpg').unlink(missing_ok=True)
                break
        result = dict(id=key, title=tags.get('title'), artist=tags.get('artist'),
                      cover=(d / 'cover.jpg').exists())
        info.write_text(json.dumps(result), encoding='utf8')
        return jsonify(result)
    except (ValueError, KeyError, subprocess.SubprocessError, OSError):
        app.logger.exception('Import failed')
        return jsonify(error='无法读取音频，请检查格式与 FFmpeg 安装'), 400
    finally:
        src.unlink(missing_ok=True)


@app.get('/audio/<key>/<name>')
def audio(key, name):
    d = folder(key)
    if name not in ['cover.jpg', 'mix.wav'] and (
            name not in [k + '.wav' for k in KEYS] or not (d / MARKER).is_file()):
        abort(404)
    return send_file(d / name)


def split(key, state):
    def report(value):
        if state.get('cancelled'):
            raise InterruptedError
        state.update(phase='running', progress=value)
    with worker:
        try:
            report(0)
            d = folder(key)
            peaks = separate(d, report)
            if not state.get('cancelled'):
                # Publish metadata only after all float WAVs have been closed.
                pending = d / 'peaks.tmp'
                pending.write_text(json.dumps(peaks), encoding='utf8')
                pending.replace(d / MARKER)
                state.update(phase='done', progress=100)
        except InterruptedError:
            pass
        except Exception:
            app.logger.exception('Separation failed')
            state.update(phase='error')


@app.route('/split/<key>', methods=['GET', 'POST'])
def split_status(key):
    d = folder(key)
    if (d / MARKER).exists():
        return jsonify(phase='done', progress=100)
    state = jobs.get(key, dict(phase='idle', progress=0))
    if request.method == 'POST':
        if request.args.get('cancel'):
            state.update(phase='idle', cancelled=True)
        elif state['phase'] in ('idle', 'error'):
            jobs[key] = state = dict(phase='queued', progress=0)
            threading.Thread(target=split, args=(key, state), daemon=True).start()
    return jsonify(state)


def number(value, lo, hi):
    n = float(value)
    if not lo <= n <= hi:
        raise ValueError()
    return n


@app.post('/arrange/<key>/<mode>')
def change(key, mode):
    d = folder(key)
    if mode not in MODES or not (d / MARKER).exists():
        abort(400)
    path = d / ('alt32-' + mode + '.wav')
    path.parent.mkdir(exist_ok=True)
    if not path.exists():
        temp = CACHE / (uuid.uuid4().hex + '.wav')
        try:
            arrange(d / (MODES[mode] + '.wav'), mode, temp)
            temp.replace(path)
        except ValueError as err:
            return jsonify(error=str(err)), 400
        finally:
            temp.unlink(missing_ok=True)
    return send_file(path)


@app.post('/export/<key>')
def export(key):
    d = folder(key)
    body = request.get_json()
    ext = body.get('format', 'wav')
    source = body.get('source', 'mix')
    if not isinstance(ext, str) or ext not in FORMATS or source not in ['mix', 'bundle', *KEYS]:
        return jsonify(error='请选择有效的音轨与导出格式'), 400
    if (source != 'mix' or body.get('split')) and not (d / MARKER).is_file():
        return jsonify(error='请先完成音轨分离'), 409
    mime, _, sample_rate, codec = FORMATS[ext]
    dest = CACHE / (uuid.uuid4().hex + '.' + ext)
    try:
        if source == 'bundle':
            dest = dest.with_suffix('.zip')
            mime, ext = 'application/zip', 'zip'
            with zipfile.ZipFile(dest, 'w') as archive:
                for track in KEYS:
                    archive.write(d / (track + '.wav'), track + '.wav')
        elif source != 'mix':
            # Direct stem export bypasses every mixer control and optional arrangement.
            args = ['ffmpeg', '-nostdin', '-v', 'error', '-y', '-i', d / (source + '.wav'), '-map', '0:a:0']
            peak = json.loads((d / MARKER).read_text(encoding='utf8'))[source]
            if ext == 'wav':
                codec = ['pcm_f32le']
            elif peak > 1:
                args += ['-af', f'volume={0.999/peak}']
        else:
            args = mix_command(d, body)
        if source != 'bundle':
            run(args + ['-ar', sample_rate, '-ac', 2, '-c:a', *codec, dest], timeout=600)
        response = send_file(dest, as_attachment=True, mimetype=mime, download_name=f'{source}.{ext}')
        response.direct_passthrough = False
        response.call_on_close(lambda: dest.unlink(missing_ok=True))
        return response
    except (subprocess.SubprocessError, ValueError, TypeError, IndexError, KeyError, OSError):
        dest.unlink(missing_ok=True)
        app.logger.exception('Export failed')
        return jsonify(error='导出失败，请检查磁盘空间和 FFmpeg'), 400


def mix_command(d, body):
    rate = number(body['rate'], .5, 2)
    pitch = number(body['pitch'], -12, 12)
    volume = number(body['master'], 0, 1)
    env = body['env']
    tracks = KEYS if body['split'] else ['mix']
    args = ['ffmpeg', '-nostdin', '-v', 'error', '-y']
    fx = []
    region = body.get('region')
    if region:
        begin = number(region['a'], 0, 601)
        end = number(region['b'], begin, 601)
        if begin >= end:
            raise ValueError()
    for i, track in enumerate(tracks):
        path = d / (track + '.wav')
        mode = body.get('modes', {}).get(track)
        if mode and MODES.get(mode) == track:
            path = d / ('alt32-' + mode + '.wav')
        args += ['-i', path]
        gain = number(body['levels'][i], 0, 1.5)
        effect = f'volume={gain}'
        if region:
            local = number(region['levels'][i], 0, 2.25)
            if local != 1:
                effect += (f",aeval=exprs='val(ch)*if(between(n,{round(begin*44100)},"
                           f"{round(end*44100)-1}),{local},1)':c=same")
        fx.append(f'[{i}:a]{effect}[t{i}]')
    graph = ''.join(f'[t{i}]' for i in range(len(tracks)))
    graph += f'amix=inputs={len(tracks)}:normalize=0'
    if pitch or rate != 1:
        graph += f',rubberband=tempo={rate}:pitch={2**(pitch/12)}'
    if env in names:
        args += ['-stream_loop', '-1', '-i', ROOT / 'sounds' / (env + '.ogg')]
        fx.append(graph + '[music]')
        fx.append(f'[{len(tracks)}:a]volume={number(body["ambient"], 0, 1)}[bg]')
        graph = '[music][bg]amix=inputs=2:duration=first:normalize=0'
    graph += f',volume={volume},alimiter=limit=0.98:level=0:latency=1'
    if region and body.get('selectionOnly'):
        graph += f',atrim=start={begin/rate}:end={end/rate},asetpts=PTS-STARTPTS'
    fx.append(graph + '[out]')
    return args + ['-filter_complex', ';'.join(fx), '-map', '[out]']


if __name__ == '__main__':
    logging.getLogger('werkzeug').setLevel(logging.WARNING)
    for path in CACHE.iterdir():
        if time.time() - path.stat().st_mtime > 7 * 86400:
            if path.is_dir() and re.fullmatch('[a-f0-9]{64}', path.name):
                shutil.rmtree(path, ignore_errors=True)
            elif path.is_file() and re.fullmatch(r'[a-f0-9]{32}', path.stem) and (
                    not path.suffix or path.suffix == ".zip" or path.suffix[1:] in FORMATS):
                path.unlink(missing_ok=True)
    url = 'http://127.0.0.1:8765/'
    if not os.environ.get('NO_BROWSER'):
        import urllib.request
        try:
            if b'sound-desk' in urllib.request.urlopen(url, timeout=1).read():
                webbrowser.open(url)
                raise SystemExit
        except OSError:
            pass
    http = make_server('127.0.0.1', 8765, app, threaded=True)
    print('Mixer ready at', url, flush=True)
    if not os.environ.get('NO_BROWSER'):
        webbrowser.open(url)
    http.serve_forever()
