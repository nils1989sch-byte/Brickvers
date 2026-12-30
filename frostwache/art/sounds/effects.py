"""Cuts the generated raw recordings (wav, in the current folder) into the short
sounds and loops of game/assets/sounds: python3 <repo>/art/sounds/effects.py"""
import subprocess,numpy as np,os
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../game/assets/sounds/');R=32000
def rd(f,lp=None):
    return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-ac','1','-ar',str(R),'-f','f32le','-'],capture_output=True).stdout,np.float32).copy()
def wr(n,a,peak=.89,br='64k'):
    a=a*peak/max(abs(a).max(),1e-6);p=subprocess.run(['ffmpeg','-y','-v','error','-f','f32le','-ar',str(R),'-ac','1','-i','-','-b:a',br,OUT+n+'.mp3'],input=a.astype(np.float32).tobytes());assert p.returncode==0
def cut(a,t0,t1,fi=.004,fo=.06):
    b=a[int(max(0,t0)*R):int(t1*R)].copy();n=int(fi*R);b[:n]*=np.linspace(0,1,n);n=min(len(b),int(fo*R));b[-n:]*=np.linspace(1,0,n)**1.5;return b
def soft(a,g):return np.tanh(a*g)
one={'shoot':('rifle',0.02,1.5,.7,1.6),'shotgun':('shotgun',0.01,2.2,.9,1.4),'reload':('reload',.22,1.95,.1,2.2),'blast':('blast',0,3.4,1.2,1.3),'crash':('crash',0,5.9,.8,1.2),'skid':('skid',0,2.45,.5,1),'slam':('slam',0,3,.6,1),'breaker':('breaker',0,2.4,.8,1.3),'glass':('glass',0,1.45,.4,1.4),'roar':('roar',0,4,1.6,1)}
for n,(f,a,b,fo,g) in one.items(): wr(n,soft(cut(rd(f+'.wav'),a,b,fo=fo),g))
for n,f,ts,L in [('step','snow',[.79,1.83,2.7,3.91,4.67],.42),('floor','floor',[.97,1.79,3.11,4.31,5.59],.36),('hit','flesh',[.37,1.72,3.15],.5),('chop','axe',[.07,2.04],.7),('grunt','grunt',[.25,1.35,3.65],.6)]:
    a=rd(f+'.wav')
    for i,t in enumerate(ts,1): wr(f'{n}{i}',cut(a,t-.05,t+L,fo=.14))
def loop(n,f,t0,t1,x=1.0,g=1,br='64k',hp=0):
    a=rd(f)[int(t0*R):int(t1*R)]
    if hp:
        F=np.fft.rfft(a);fr=np.fft.rfftfreq(len(a),1/R);F*=1/(1+(hp/np.maximum(fr,1))**4);a=np.fft.irfft(F,len(a))
    k=int(x*R);w=np.linspace(0,1,k);L=len(a)-k;b=a[:L].copy();b[:k]=a[:k]*np.sqrt(w)+a[L:]*np.sqrt(1-w)
    e=int(.2*R);wr(n,soft(np.concatenate([b[-e:],b,b[:e]]),g),br=br);print(n,'loop',round(L/R,3))
loop('winter','wind.wav',0,10,1.5);loop('engine','engine.wav',0,6,1.);loop('horde','horde.wav',.4,10.8,1.4);loop('pound','pound.wav',0,8,.8);loop('tunnel','tunnel.wav',.1,10,1.5,hp=45);loop('chase','chase.mp3',0,48,.6,br='80k')
