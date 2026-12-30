"""Make the canvas, blast, record and creature effects as mono MP3s. Requires numpy and ffmpeg."""
import subprocess
import sys
from pathlib import Path
import numpy as np

out = Path('src/sounds/dream')
rate = 32000
rng = np.random.default_rng(36800)

def render(name, seconds, effect):
    t = np.arange(int(rate*seconds)) / rate
    fft = np.fft.rfft(rng.normal(0,1,len(t)))
    freq = np.fft.rfftfreq(len(t),1/rate)
    def noise(low, high):
        shape = (1-np.exp(-(freq/low)**2)) * np.exp(-(freq/high)**2)
        track = np.fft.irfft(fft*shape,len(t))
        return track / max(.01,track.std())
    def pulse(start, attack, decay):
        d = np.maximum(0,t-start)
        return (1-np.exp(-d/attack))*np.exp(-d/decay)
    def sweep(hz, end):
        return np.sin(2*np.pi*(t*hz + (end-hz)*t*t/(2*seconds)))
    y = effect(t, noise, pulse, sweep)
    y *= np.clip((seconds-t)*30,0,1)
    y = (.95*np.tanh(y)).astype('<f4')
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(rate),'-ac','1',
                    '-i','-','-q:a','5',str((out.parent/'campground' if name == 'bugle' else out)/('dream_'+name+'.mp3'))],input=y.tobytes(),check=True)

def knock(t,n,p,s):
    return (n(105,640)*.32+s(140,70)*.8)*p(0,.003,.044)+(n(340,2850)*.26)*p(.012,.003,.048)

def slam(t,n,p,s):
    return n(260,4400)*(.16*p(0,.07,.17)+.40*p(.18,.008,.13))+s(99,39)*.85*p(.18,.005,.12)

def lift(t,n,p,s):
    return n(65,1200)*p(0,.20,.95)*(.34+.13*s(26,9))+n(780,4300)*.4*(p(.06,.01,.08)+p(.24,.008,.09)+p(.45,.01,.13))

def yell(t,n,p,s):
    phase = 2*np.pi*(338*t-131*t*t+12*t**3+1.5*np.sin(t*31))
    voice = sum(np.sin(phase*i)*(1/i**.57) for i in range(1,14))
    return (voice*.21+n(530,3500)*.16)*p(0,.032,.24)

def blast(t,n,p,s):
    return n(14,95)*.54*p(.09,.18,2.85)+n(48,720)*.6*p(.07,.024,.62)+n(400,4800)*.37*p(.03,.015,.31)+s(45,21)*.26*p(0,.13,2.3)

def scratch(t,n,p,s):
    return (n(290,4900)*.26 + s(2800,350)*.42)*p(0,.003,.085)+(n(320,6000)*.29+s(1150,110)*.34)*p(.10,.016,.1)

def drone(t,n,p,s):
    return (s(43,40)*.17+s(47,49)*.12+n(12,160)*.09)*p(0,.50,65)

def horn(t,n,p,s):
    # Tuba and two bass trombones form a single open fifth. Early reflections and a diffused tail follow the attack.
    choir = np.zeros_like(t)
    for base, level, formant in [(41.203,.37,240),(61.735,.17,370),(82.407,.24,515)]:
        for detune, pan in [(-.13,.52),(.11,.48)]:
            phase = 2*np.pi*((base+detune)*t+.003*np.sin(t*11+base))
            for harmonic in range(1,22):
                f = harmonic*base
                bloom = .6 + .95*np.exp(-((f-formant)/(formant*.73))**2)
                choir += level*pan*bloom*np.sin(harmonic*phase+.12*harmonic**2)/(harmonic**.96)
    held = (1-np.exp(-t/.105))*np.clip((5.40-t)/.56,0,1)
    direct = .82*(choir+.020*n(120,1300))*held
    wet = np.zeros_like(t)
    room = np.random.default_rng(821)
    for delay in np.r_[.061,.117,.183,.252,.341,room.uniform(.093,1.47,74)]:
        lag = round(delay*rate)
        wet[lag:] += direct[:-lag]*np.exp(-delay*2.65)*room.uniform(-.093,.096)
    return direct+wet*np.clip((6.05-t)/.48,0,1)

def hum(t,n,p,s):
    phase = 2*np.pi*(51*t+14*t*t+1.6*t**3+.035*np.sin(t*26))
    wings = sum(np.sin(i*phase+.18*i*i)*(.65 if i%2 else 1)/i for i in range(1,9))
    return (.24*wings+.035*n(140,2250))*(1-np.exp(-t/.12))*np.clip((1.29-t)/.42,0,1)

def bugle(t,n,p,s):
    track = np.zeros_like(t)
    for start, end, hz in [(0,.19,392),(.23,.46,523.25),(.50,1.08,493.88)]:
        d = np.maximum(0,t-start)
        phase = 2*np.pi*(hz*d+.018*np.sin(d*28))
        brass = sum(np.sin(i*phase+.11*i*i)/(i**1.22) for i in range(1,9))
        envelope = (1-np.exp(-d/.021))*np.clip((end-t)/.055,0,1)
        track += (brass*.22+n(380,3300)*.012)*envelope
    return track

def drop(t,n,p,s):
    return n(130,2500)*.19*p(0,.08,.54)+(n(45,720)*.46+s(95,44)*.49)*p(.26,.006,.14)

for name,duration,effect in [('knock',.32,knock),('slam',.63,slam),('lift',2.25,lift),
        ('yell',.78,yell),('impact',8,blast),('scratch',.48,scratch),('drone',45,drone),('drop',1,drop),('horn',6.05,horn),('hum',1.29,hum),('bugle',1.15,bugle)]:
    if not sys.argv[1:] or name in sys.argv[1:]:
        render(name,duration,effect)
