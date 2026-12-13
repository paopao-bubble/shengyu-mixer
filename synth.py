"""Small offline instrument and percussion bank. All sounds are synthesized."""
import numpy as np

SR = 44100
TAU = 2*np.pi


def clock(sec):
    return np.arange(round(sec*SR)) / SR


def put(buf, at, wave, pan=0):
    start = round(at*SR)
    length = min(len(wave), len(buf) - start)
    if length > 0 and start >= 0:
        buf[start:start+length] += wave[:length, None] * np.sqrt([1-pan, 1+pan])


def note(midi, duration, kind):
    t = clock(duration + .32)
    f = 440 * 2**((midi-69)/12)
    a = TAU*f*t
    if kind == 'voice':
        # A vowel-like lead for the demo, with portamento and delayed vibrato.
        a += .45*np.sin(TAU*5.2*t)*np.minimum(1,t*3) + 2*np.exp(-t*23)
        wave = sum(np.sin(a*h)*(.8/h + .6*np.exp(-((h*f-720)/220)**2)
                   + .27*np.exp(-((h*f-1210)/180)**2)) for h in range(1,10))
        wave *= .52*(1-np.exp(-t*24))*np.exp(-.9*t)
    elif kind == 'box':
        wave = (np.sin(a)+.44*np.sin(2.01*a)*np.exp(-6*t)+.31*np.sin(5.41*a)*np.exp(-8*t))*np.exp(-3.7*t)
    elif kind == 'bass':
        wave = (.9*np.sin(a)+.34*np.sin(2*a)+.18*np.sin(3*a)*np.exp(-t*9))*np.exp(-1.8*t)
    elif kind == 'guitar':
        wave = sum(np.cos(a*h*(1+.00004*h*h))*np.exp(-t*(3+h))/h**.85 for h in range(1,9))
    elif kind == 'pad':
        wave = (np.sin(a)+np.sin(a*.997)+.4*np.sin(a*2.005))*(1-np.exp(-t*2))*.5
    else:
        wave = sum(np.sin(a*h*(1+.00008*h*h))*np.exp(-t*(1.25+h*.72))/h**1.3 for h in range(1,8))
        wave += .28*np.sin(a*1.002)*np.exp(-t*2)
    return wave * np.minimum(1,t*240) * np.exp(-np.maximum(t-duration,0)*17)


def percussion(buf, beat, offset, style):
    rng = np.random.default_rng(9)
    t = clock(.45)
    kick = np.sin(TAU*(49*t-2.25*np.exp(-t*47))) * np.exp(-t*11)
    noise = rng.normal(size=len(t))
    snare = (noise*.38 + .64*np.sin(TAU*183*t)*np.exp(-t*20))*np.exp(-t*16)
    hat = np.diff(noise, prepend=0)*.21*np.exp(-t*61)
    for b in range(-4, int(len(buf)/SR/beat)+1):
        at = offset+b*beat
        if style == 'dance' or b%4 in (0,2):
            put(buf, at, kick*.32)
        if style != 'dance' and b%4 == 3:
            put(buf, at+beat*.54, kick*.18)
        if b%2:
            put(buf, at, snare*.21, .1)
            if style == 'dance':
                put(buf, at+.018, snare*.16, -.15)
        put(buf, at+beat*(.59 if style == 'swing' else .5), hat*.19, -.24)
        put(buf, at, hat*.09, .2)
        if style == 'swing' and b%4 == 2:
            put(buf, at+beat*.76, hat*.1, .3)
