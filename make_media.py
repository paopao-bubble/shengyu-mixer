"""Rebuild seamless stereo nature loops."""
from pathlib import Path
import numpy as np
import subprocess
from scipy import signal
from synth import put, clock, SR, TAU

root = Path(__file__).parent / 'public'
(root/'sounds').mkdir(exist_ok=True)
rng = np.random.default_rng(23)


def environment(key):
    t = clock(18)
    buf = np.zeros((len(t),2))
    def breeze(lo, hi, level):
        filt = signal.butter(2,[lo,hi],fs=SR,btype='band',output='sos')
        for channel in buf.T:
            samples = signal.sosfilt(filt,rng.standard_normal(len(t)))
            channel += samples/samples.std()*level
    def scatter(count, sound):
        for _ in range(count):
            put(buf,rng.uniform(0,17.8),sound(),rng.uniform(-.9,.9))
    rand = rng.uniform
    if key == 'sea':
        swell = (.5+.5*np.sin(1.14*t+np.sin(.73*t)))**2
        breeze(40,400,.5+.5*swell)
        breeze(360,2500,.16+.65*swell)
        breeze(1800,6800,.32*swell**2)
    if key == 'rain':
        breeze(120,2300,.4)
        breeze(1200,9500,.26)
        def drop():
            x = clock(.03)
            return np.sin(TAU*rand(900,4100)*x*(1+18*x))*rand(.2,1.7)*np.exp(-230*x)
        scatter(4800,drop)
    if key == 'stream':
        breeze(180,3100,.38)
        def bubble():
            x = clock(rand(.02,.08))
            return np.sin(TAU*rand(310,1800)*x*(1+3*x))*np.sin(np.pi*x/x[-1])**3*rand(.2,1)
        scatter(1850,bubble)
    if key == 'fire':
        breeze(46,310,.48+.13*np.sin(6*t))
        breeze(500,3200,.14)
        def crackle():
            x = clock(.065)
            return rng.standard_normal(len(x))*np.exp(-x*rand(80,700))*rand(.2,2.6)
        scatter(490,crackle)
    if key == 'night':
        breeze(100,810,.23)
        def cricket():
            x = clock(.32)
            return np.sin(TAU*x*rand(3620,4110))*np.maximum(0,np.sin(TAU*26*x))**2*np.sin(10*x)*rand(.15,.72)
        scatter(70,cricket)
        for i in range(16):
            x = clock(.26)
            put(buf,i*1.07,np.sin(TAU*910*x+np.sin(170*x)*2)*np.sin(12*x)**2*.2,.1)
    if key == 'forest':
        breeze(140,1450,.22+.07*np.sin(1.65*t))
        breeze(2000,6100,.06)
        for _ in range(11):
            start, base, pan = rand(0,17),rand(1600,3400),rand(-.9,.9)
            for i in range(rng.integers(2,5)):
                x = clock(rand(.09,.21))
                put(buf,start+i*.22,np.sin(TAU*base*x*(1+rand(-1.4,1.9)*x)+np.sin(105*x)*2)
                    *np.sin(np.pi*x/x[-1])**2*rand(.18,.67),pan)
    buf[:SR] = buf[:SR]*t[:SR,None] + buf[-SR:]*(1-t[:SR,None])
    buf = buf[:-SR]
    buf *= min(.093/buf.std(),.93/np.abs(buf).max())
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','2',
                    '-i','pipe:0','-c:a','libvorbis','-q:a','5',root/'sounds'/(key+'.ogg')],
                   input=buf.astype('<f4').tobytes(),check=True)


if __name__ == '__main__':
    for item in ['forest','night','stream','sea','rain','fire']:
        environment(item)
