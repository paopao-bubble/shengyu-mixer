"""Run Demucs on overlapping windows, retaining only one tail in memory."""
from contextlib import ExitStack
from pathlib import Path
import hashlib
import os
import urllib.request

MODEL = '5c90dfd2-34c22ccb.th'
SHA = '34c22ccb381c6f9fdbf324f04e1e2fe21aaaf293f5ded163a162697ff9a02ddd'
KEYS = ['vocals', 'drums', 'bass', 'guitar', 'piano', 'other']
MARKER = 'demucs-6s-f32.json'
model = None


def weights():
    root = Path(__file__).resolve().parent / '.models'
    root.mkdir(exist_ok=True)
    dest = root / MODEL
    if not dest.exists():
        tmp = dest.with_suffix('.part')
        urllib.request.urlretrieve('https://dl.fbaipublicfiles.com/demucs/hybrid_transformer/' + MODEL, tmp)
        if hashlib.sha256(tmp.read_bytes()).hexdigest() != SHA:
            raise ValueError('模型下载不完整，请重试')
        tmp.replace(dest)
    if hashlib.sha256(dest.read_bytes()).hexdigest() != SHA:
        raise ValueError('模型校验失败')
    return dest


def separate(folder, progress):
    global model
    import numpy as np
    import soundfile as sf
    import torch
    from demucs.states import load_model
    from demucs.apply import apply_model

    if model is None:
        torch.set_num_threads(max(1, min(4, (os.cpu_count() or 2) // 2)))
        model = load_model(weights()).eval()
        assert set(KEYS) == set(model.sources)
    sr = model.samplerate
    size = int(model.segment * sr)
    overlap = sr
    fade = np.linspace(0, 1, overlap, dtype='float32')
    with ExitStack() as stack, torch.no_grad():
        audio = stack.enter_context(sf.SoundFile(folder / 'mix.wav'))
        assert audio.samplerate == sr
        files = [stack.enter_context(sf.SoundFile(folder / (k + '.wav'), 'w', sr, 2,
                                                   subtype='FLOAT')) for k in model.sources]
        peaks = {k: 0.0 for k in model.sources}
        tail = None
        for pos in range(0, len(audio), size - overlap):
            progress(round(100 * pos / len(audio)))
            audio.seek(pos)
            mix = torch.from_numpy(audio.read(size, dtype='float32').T.copy())
            ref = mix.mean(0)
            std, mean = ref.std(unbiased=False).clamp_min(1e-6), ref.mean()
            # Pad short endings so the transformer sees its trained window size.
            data = torch.nn.functional.pad((mix - mean) / std, (0, size - mix.shape[1]))
            stems = apply_model(model, data[None], shifts=0, split=False)[0, :, :, :mix.shape[1]]
            stems *= std
            # Keep unity-gain reconstruction faithful by putting residuals in Other.
            stems[model.sources.index('other')] += mix - stems.sum(0)
            out = stems.numpy()
            if tail is not None:
                out[:, :, :overlap] *= fade
                out[:, :, :overlap] += tail * (1 - fade)
            last = pos + size >= len(audio)
            for name, handle, track in zip(model.sources, files, out):
                chunk = track if last else track[:, :-overlap]
                peaks[name] = max(peaks[name], float(np.abs(chunk).max()))
                handle.write(chunk.T)
            if last:
                break
            tail = out[:, :, -overlap:].copy()
    return peaks


if __name__ == '__main__':
    print(weights())
