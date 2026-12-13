"""Experimental monophonic resynthesis and fixed-tempo rhythm replacement."""
import numpy as np
import soundfile as sf
from scipy import signal, ndimage
from synth import SR, put, note, percussion

MODES = {'piano': 'vocals', 'box': 'vocals', 'dance': 'drums', 'swing': 'drums'}


def melody(y, buf, mode):
    # Normalized autocorrelation in 60ms windows, 20ms hop at 11025 Hz.
    x = signal.resample_poly(y, 1, 4)
    hop, size = 220, 660
    frames = np.lib.stride_tricks.sliding_window_view(x, size)[::hop]
    floor = max(.002, np.std(x)*.27)
    pitch = []
    for start in range(0,len(frames),512):
        block = frames[start:start+512]
        ac = np.fft.irfft(abs(np.fft.rfft(block*np.hanning(size), n=1024))**2)
        ac /= np.maximum(ac[:, :1], 1e-8)
        for loud, row in zip(np.std(block,axis=1), ac):
            peaks = signal.find_peaks(row[:144], height=.48)[0] if loud > floor else []
            peaks = [p for p in peaks if p >= 11]
            if not peaks:
                pitch.append(0)
                continue
            k = next(k for k in peaks if row[k] > max(row[peaks])*.91)
            lag = k + .5*(row[k-1]-row[k+1])/(row[k-1]-2*row[k]+row[k+1])
            pitch.append(round(69+12*np.log2(11025/lag/440)))
    values = ndimage.median_filter(pitch, size=5)
    edges = np.flatnonzero(np.diff(np.r_[0, values, 0]))
    count = 0
    for a,b in zip(edges, edges[1:]):
        if b-a >= 4 and values[a]:
            freq = values[a] + (12 if mode == 'box' else 0)
            vol = np.clip(np.std(x[a*hop:b*hop])*2.8,.045,.23)
            put(buf,a*hop/11025,note(freq,(b-a)*hop/11025,mode)*vol)
            count += 1
    if not count:
        raise ValueError('没有识别到清晰的旋律，请换一首人声更清楚的歌')


def rhythm(y, buf, mode):
    # Fit a periodic pulse to the drum onset envelope, then find the downbeat.
    env = np.sqrt(np.mean(y[:len(y)//441*441].reshape(-1,441)**2,axis=1))
    env = np.maximum(0,np.diff(env,prepend=0))
    if np.max(env)<.001 or len(env)<200:
        raise ValueError('鼓点太少，无法估算节拍')
    times = np.arange(len(env))
    best = (-1,0,0)
    for bpm in np.arange(75,161,.1):
        length = 6000/bpm
        folded = np.bincount(np.round(times%length).astype(int),weights=env)
        folded = ndimage.gaussian_filter1d(folded,1.4,mode='wrap')
        score = folded.max()*length**.45
        if score > best[0]:
            best = (score,length,folded.argmax())
    _, length, phase = best
    low = signal.sosfilt(signal.butter(2,130,fs=SR,output='sos'),y)
    weights = np.zeros(4)
    for i,at in enumerate(np.arange(phase,len(env),length)):
        weights[i%4] += np.sum(low[round(at)*441:round(at+9)*441]**2)
    percussion(buf,length/100,(phase+weights.argmax()*length)/100,mode)
    buf *= np.clip(np.std(y)/max(.00001,np.std(buf)),.35,1.9)


def arrange(path, mode, dest):
    y, sr = sf.read(path,dtype='float32')
    assert sr == SR
    out = np.zeros_like(y)
    if len(y) < SR:
        raise ValueError('请换一段更长的音频')
    func = melody if MODES[mode] == 'vocals' else rhythm
    func(y.mean(axis=1), out, mode)
    sf.write(dest,out,SR)
