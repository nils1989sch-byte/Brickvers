"""Pistol, crow, wings and the car radio (version 49).
 python3 <repo>/art/sounds/birds_radio.py   in the folder with pistol.wav, crow.wav and wings.wav
The radio needs only radio-clean.mp3 (the voice) and static.mp3 next to this file."""
import subprocess,numpy as np,os
HERE=os.path.dirname(os.path.abspath(__file__))+'/';OUT=HERE+'../../game/assets/sounds/';R=32000
def rd(f,r=R):return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-ac','1','-ar',str(r),'-f','f32le','-'],capture_output=True).stdout,np.float32).astype(np.float64)
def wr(n,a,r=R,peak=.89,br='64k'):
    a=a*peak/max(abs(a).max(),1e-6);p=subprocess.run(['ffmpeg','-y','-v','error','-f','f32le','-ar',str(r),'-ac','1','-i','-','-b:a',br,OUT+n+'.mp3'],input=a.astype(np.float32).tobytes());assert p.returncode==0
def band(a,r,lo,hi,n=3):
    F=np.fft.rfft(a);f=np.maximum(np.fft.rfftfreq(len(a),1/r),1);return np.fft.irfft(F/np.sqrt(1+(lo/f)**(2*n))/np.sqrt(1+(f/hi)**(2*n)),len(a))
def cut(a,t0,t1,fi=.004,fo=.1):
    b=a[int(t0*R):int(t1*R)].copy();n=int(fi*R);b[:n]*=np.linspace(0,1,n);n=int(fo*R);b[-n:]*=np.linspace(1,0,n)**1.5;return b
def pitch(a,k):return np.interp(np.arange(0,len(a)-1,k),np.arange(len(a)),a)
def far(a,wet,lp):                       # out over the snow: duller, with a soft echo from the woods
    g=np.random.default_rng(7);n=int(1.1*R);ir=band(g.normal(size=n),R,250,2200)*np.exp(-np.arange(n)/R*5.5);ir/=np.sqrt((ir**2).sum())
    N=len(a)+n;w=np.fft.irfft(np.fft.rfft(a,N)*np.fft.rfft(ir,N),N);d=np.zeros(N);d[:len(a)]=band(a,R,180,lp);return d+w*wet
if os.path.exists('pistol.wav'):
    wr('pistol',np.tanh(cut(rd('pistol.wav'),.6,1.35,fo=.35)*1.5))
    c=cut(rd('crow.wav'),3.22,3.8,.03,.12)
    # Crows call in short rows, each a little different in pitch and length.
    def row(calls):
        o=np.zeros(int(2.4*R))
        for t,k,v in calls:
            q=pitch(c,k);i=int(t*R);q=q[:len(o)-i];o[i:i+len(q)]+=q*v
        return far(o,.42,5200)
    wr('caw1',row([(0,.92,1),(.72,.95,.8)]),br='48k');wr('caw2',row([(0,1.06,.9),(.5,1.03,1),(1.02,1.0,.75)]),br='48k');wr('caw3',far(pitch(c,.84),.55,3600),br='48k')
    w=rd('wings.wav');wr('flutter',far(cut(w,.55,2.9,.12,1.),.18,6500),br='48k')
# ---- The car radio: a weak station on an old set.
r=24000;v=rd(HERE+'radio-clean.mp3',r);n=len(v);t=np.arange(n)/r;g=np.random.default_rng(3);s=rd(HERE+'static.mp3',r);s=np.tile(s,n//len(s)+1)[:n]
env=np.sqrt(np.convolve(v**2,np.ones(1200)/1200,'same'));env/=env.max();talk=np.clip(env*5,0,1);talk=np.convolve(talk,np.ones(2400)/2400,'same')
v=v/np.sqrt((v**2)[env>.1].mean())
# A tiny speaker: no bass, no treble, a nasal ring, driven too hard.
x=band(v,r,420,2700,4);x=x+.7*band(v,r,1100,1750,3);x=np.tanh(x*1.9)+.12*np.sign(x)*np.abs(np.tanh(x*3))**2
slow=lambda f,seed:np.interp(t,np.arange(0,n/r+2,1/f),np.random.default_rng(seed).uniform(0,1,int((n/r+2)*f)+2)[:len(np.arange(0,n/r+2,1/f))])
fade=.72+.28*slow(1.6,5)                                     # the signal comes and goes
drop=np.ones(n)
for a in (4.98,9.62,12.76,18.02,20.5): drop[int(a*r):int((a+.1)*r)]=.08   # lost between two sentences
for a in (7.1,15.45,19.3): i=int(a*r);drop[i:i+int(.045*r)]=.25            # and once in the middle of a word
drop=np.convolve(drop,np.ones(90)/90,'same')
hiss=band(s/np.sqrt((s**2).mean()),r,500,4200,2);noise=band(g.normal(size=n),r,900,5200,2);noise/=np.sqrt((noise**2).mean())
bed=(.42*hiss+.26*noise)*(1-.68*talk*fade)*(.7+.5*slow(3,11))+.5*hiss*(1-drop)
hum=.05*np.sin(2*np.pi*120*t)+.025*np.sin(2*np.pi*240*t)+.028*np.sin(2*np.pi*(2350+240*np.sin(t*.9))*t/1)*slow(.7,21)*(1-talk)
y=.62*x*fade*drop+.42*bed+hum
# Crackle: sharp ticks in clusters, thicker where the signal is weak.
rate=5+34*np.clip(slow(1.1,9)-.55,0,1)*2;hits=np.flatnonzero(g.random(n)<rate/r)
for i in hits:
    m=min(n-i,int(r*g.uniform(.0008,.005)));y[i:i+m]+=g.choice([-1,1])*g.uniform(.25,1.05)*np.exp(-np.arange(m)/(m*.28))*np.cos(np.arange(m)*g.uniform(.4,1.6))
# Switch and squelch: a click, a burst of static, the station locks in.
def burst(a,d,k):
    i=int(a*r);m=min(int(d*r),n-i);y[i:i+m]+=k*noise[i:i+m]*np.exp(-np.arange(m)/(m*.4))
    c=min(120,n-i);y[i:i+c]+=1.1*np.exp(-np.arange(c)/14)*np.cos(np.arange(c)*.5)
burst(.05,.5,1.0)
for a in (5.0,9.66,12.78,18.04,20.52): burst(a,.11,.55)
burst(22.6,.75,1.0)
i=int(.05*r);sw=int(.8*r);w=np.sin(2*np.pi*np.cumsum(np.linspace(2900,500,sw)+300*np.sin(np.arange(sw)/r*40))/r);y[i:i+sw]+=.16*w*np.hanning(sw) # turning the dial
y=band(np.tanh(y*1.05),r,300,4300,2);y[-int(.25*r):]*=np.linspace(1,0,int(.25*r));wr('radio',y,r,br='64k')
