import numpy as np,json,subprocess,os
from scipy.signal import butter,sosfilt,fftconvolve
SR=48000;S=os.environ['S']+'/tr/';G='/home/user/Brickvers/frostwache/game/assets/sounds/'
CUT=json.load(open(S+'cut.json'));T={c[0]:c[1] for c in CUT};END=CUT[-1][1]+CUT[-1][2];N=int(SR*(END+.2));R=np.random.default_rng(4)
B={k:np.zeros((N,2)) for k in ('dry','rev','amb','fx')}
def put(bus,x,t,g=1,pan=0):
    i=int(t*SR);x=np.asarray(x)
    if x.ndim==1:x=np.stack([x*np.sqrt(.5-.5*pan)*1.414,x*np.sqrt(.5+.5*pan)*1.414],1)
    if i<0:x=x[-i:];i=0
    n=min(len(x),N-i)
    if n>0:B[bus][i:i+n]+=x[:n]*g
def flt(x,kind,f,o=2):return sosfilt(butter(o,f,kind,fs=SR,output='sos'),x,axis=0)
def tt(d):return np.arange(int(d*SR))/SR
def noise(d):return R.standard_normal(int(d*SR))
hz=lambda m:440*2**((m-69)/12)
def env(d,a,r):
    t=tt(d);return np.clip(t/a,0,1)**1.5*np.clip((d-t)/r,0,1)**1.5
def curve(d,pts):t=tt(d);return np.interp(t,[p[0] for p in pts],[p[1] for p in pts])
# ── instruments ──
def piano(m,d=5,v=1):
    t=tt(d);f=hz(m);x=0
    for k in range(1,9):
        fk=f*k*np.sqrt(1+.0004*k*k);x=x+np.sin(2*np.pi*fk*t+R.random()*6)*np.exp(-t*(.55+.35*k)*(f/220)**.4)*(v**(k*.3))/k**1.7
    x=x+flt(noise(d),'low',900)*np.exp(-t*60)*.25   # felt and key
    return x*np.clip(t/.006,0,1)*np.clip((d-t)/.3,0,1)*.5*v
def strings(ms,d,a=1.2,r=1.5,bright=1400,det=.007):
    out=np.zeros((int(d*SR),2));t=tt(d)
    for m in ms:
        for v in range(7):
            f=hz(m)*(1+R.uniform(-det,det));vib=1+.0035*np.sin(2*np.pi*(4.7+R.random())*t+R.random()*6)
            ph=np.cumsum(f*vib)/SR+R.random();s=2*(ph%1)-1;p=R.uniform(-.8,.8)
            out[:,0]+=s*(1-p)/2;out[:,1]+=s*(1+p)/2
    return flt(flt(out,'low',bright),'high',60)*env(d,a,r)[:,None]*.09
def sub(d,f0,f1,k=4):
    t=tt(d);f=f1+(f0-f1)*np.exp(-t*k);return np.sin(2*np.pi*np.cumsum(f)/SR)*np.clip(t/.004,0,1)
def boom(d=4,v=1):
    t=tt(d);x=sub(d,95,31,7)*np.exp(-t*1.3)+flt(noise(d),'low',260)*np.exp(-t*7)*1.1+flt(noise(d),'band',[400,3000])*np.exp(-t*26)*.22
    return np.tanh(x*1.6)*.75*v
def tom(m=38,v=1):
    t=tt(1.2);x=sub(1.2,hz(m)*1.9,hz(m),22)*np.exp(-t*5)+flt(noise(1.2),'band',[120,1400])*np.exp(-t*30)*.6;return np.tanh(1.4*x)*v*.7
def braam(ms,d=3.6,v=1):
    t=tt(d);out=np.zeros((len(t),2))
    for m in ms:
        for k in range(6):
            f=hz(m)*(1+R.uniform(-.006,.006));s=2*((np.cumsum(f*(1-.012*np.exp(-t*3)))/SR+R.random())%1)-1;p=R.uniform(-.7,.7);out[:,0]+=s*(1-p);out[:,1]+=s*(1+p)
    lo=flt(out,'low',240);hi=flt(out,'low',1700)*np.exp(-t*1.7)[:,None]
    return np.tanh((lo*.10+hi*.10))*(np.clip(t/.03,0,1)*np.exp(-t*.55)*np.clip((d-t)/.8,0,1))[:,None]*v
def pluck(m,v=1):
    t=tt(.34);s=sum((2*((hz(m)*q*t+R.random())%1)-1) for q in (1,1.004,.5));return flt(s,'low',500+900*v)*np.exp(-t*11)*np.clip(t/.004,0,1)*.22*v
def riser(d,v=1):
    t=tt(d);k=t/d;x=np.zeros((len(t),2))
    for i in range(12):
        f=hz(38+R.choice([0,3,7,10,12]))*2**(k*k*2.0)*(1+R.uniform(-.01,.01));s=2*((np.cumsum(f)/SR)%1)-1;p=R.uniform(-1,1);x[:,0]+=s*(1-p);x[:,1]+=s*(1+p)
    n=flt(noise(d),'high',1500)[:,None]*1.2
    return (flt(x,'low',2600)*.07+n*.10)*(k**2.6)[:,None]*np.clip((d-t)/.02,0,1)[:,None]*v
def wind(d,lo,hi,seed=0):
    out=[]
    for c in range(2):
        n=noise(d);t=tt(d);g=.5+.32*np.sin(2*np.pi*t/5.3+c+seed)+.18*np.sin(2*np.pi*t/2.1+2*c+seed)
        a=flt(n,'band',[lo,lo*2.6]);b=flt(n,'band',[hi,hi*1.5]);out.append(a*g+b*(g**3)*.55)
    return np.stack(out,1)*.6
def load(f):
    r=subprocess.run(['ffmpeg','-v','error','-i',G+f+'.mp3','-f','f32le','-ac','1','-ar',str(SR),'-'],capture_output=True).stdout
    x=np.frombuffer(r,'<f4').astype(float);return x/np.abs(x).max()
V={k:load(k) for k in ('groan','moan','wail','snarl','bark','crowd')}
def far(x,f=1500):return flt(x,'low',f)
# ── picture sounds ──
def span(n):return T[n],T[n]+[c[2] for c in CUT if c[0]==n][0]
def amb(name,x,g,a=.15,r=.15,pre=0):
    s,e=span(name);d=e-s+pre;put('amb',x[:int(d*SR)]*env(d,a,r)[:len(x),None],s-pre,g)
def step(t,g=.3,p=0):
    d=.22;q=tt(d);x=flt(noise(d),'band',[500,4200])*(np.exp(-q*28)+.7*np.exp(-((q-.09)/.025)**2))*(.6+.4*R.random(len(q)));put('dry',x,t,g*.5,p)
def shot(t,g=1):
    d=1.1;q=tt(d);x=flt(noise(d),'low',5200)*np.exp(-q*42)*1.6+sub(d,190,52,30)*np.exp(-q*17)*1.1+flt(noise(d),'band',[250,1400])*np.exp(-q*7)*.16
    x=np.tanh(x*2)*.5;put('dry',x,t,g,-.1);put('rev',x,t,g*.3)
def motor(d,sp,g=1):
    t=tt(d);v=np.interp(t,np.arange(len(sp))/24,sp);f=34+v*3.1+1.2*np.sin(t*9);ph=np.cumsum(f)/SR
    x=sum(a*np.sin(2*np.pi*ph*k+p) for k,a,p in ((.5,.8,0),(1,1,1),(1.5,.6,2),(2,.75,.4),(3,.4,1.8),(4,.3,.2),(6,.16,3)))
    x=np.tanh(x*1.3)*.4+flt(noise(d),'band',[90,420])*.5;tyre=flt(noise(d),'band',[600,3000])*.16*(v/15)
    l=x+tyre;return np.stack([l,np.roll(l,190)],1)*g
def thud(t,g=1,p=0):
    d=.5;q=tt(d);x=sub(d,120,45,25)*np.exp(-q*14)+flt(noise(d),'low',900)*np.exp(-q*30);put('dry',np.tanh(x*1.7)*.6,t,g,p)
ev=lambda n:json.load(open(S+f'ev_{n}.json'))
L=END
put('amb',wind(L,130,620),0,.075)
for n,g in (('schwarz',.2),('lamp',.10),('stau',.12),('zug',.12)):amb(n,wind(8,170,760,2),g,.4,.4)
amb('sturm',wind(5,260,1150,1),1.0,.05,.1);amb('sturm',motor(5,[9]*130),.32,.05,.1)
for a,s in (('lamp',.62),('stau',.5),('zug',.6)):
    t0,t1=span(a);t=t0+.2;i=0
    while t<t1-.1:step(t,.30,-.1+.2*(i%2));t+=s;i+=1
t0,_=span('stau');put('rev',far(V['moan']),t0+1.6,.16,.6);put('rev',far(V['groan']),t0+3.3,.18,-.6)
t0,_=span('zug');put('amb',(flt(noise(4),'high',900)*(R.random(4*SR)>.9993).astype(float)),t0,.0)
crk=np.zeros(4*SR);
for i in R.integers(0,4*SR-900,150):crk[i:i+900]+=flt(noise(900/SR),'high',1200)*np.exp(-np.arange(900)/110)*R.random()
amb('zug',np.stack([crk,np.roll(crk,300)],1),.16)
for n in ('gold','nacht'):amb(n,motor(6,ev(n)[1]+[15]*40),.36,.05,.08)
t0,_=span('nacht')
for e in ev('nacht')[0]:
    if e[1]=='hit':thud(t0+e[0],.8,R.uniform(-.4,.4))
put('dry',V['snarl'],t0+1.35,.28,-.4);put('dry',V['bark'],t0+2.2,.25,.4)
t0,t1=span('haus');amb('haus',np.tile(V['crowd'][3*SR:9*SR,None],(1,2)),.13)
put('rev',V['groan'],t0+.4,.3,-.5);put('rev',V['wail'],t0+1.7,.22,.3)
for q in (.9,1.5,1.75,2.7,3.0,3.2):thud(t0+q,.42,-.3)
t0,_=span('feuer');amb('feuer',np.tile(V['crowd'][12*SR:17*SR,None],(1,2)),.22)
for e in ev('feuer')[0]:
    if e[1]=='shoot':shot(t0+e[0],.55)
    if e[1]=='glass':
        q=tt(.7);x=sum(np.sin(2*np.pi*f*q)*np.exp(-q*R.uniform(12,40)) for f in R.uniform(2500,7500,14))*.05+flt(noise(.7),'high',3000)*np.exp(-q*22)*.3;put('dry',x,t0+e[0],.7,.3)
        q=tt(2.4);x=flt(noise(2.4),'low',700)*np.clip(q/.12,0,1)*np.exp(-q*1.5);put('dry',x,t0+e[0],.75,.2)
    if e[1]=='blast':
        x=boom(3.5,1);q=tt(3.5);x=np.tanh(x*1.5+flt(noise(3.5),'low',2200)*np.exp(-q*6));put('dry',x,t0+e[0],.95,.15);put('rev',x,t0+e[0],.35)
t0,_=span('sprung');put('dry',V['snarl'],t0+.35,.55,.4);put('dry',V['bark'],t0+1.2,.4,.2);put('dry',V['wail'][:int(1.35*SR)],t0+.95,.42,.1)
hitT=T['stille'];thud(hitT-.02,1.5);put('dry',boom(3,1),hitT-.02,.85)
# ── the finale ──
t0,t1=span('allein');d=t1-t0
c=np.concatenate([V['crowd'],V['crowd']])[:int(d*SR)];cr=np.stack([c,np.roll(c,int(.7*SR))],1)
g=curve(d,[(0,0),(2,0),(4,.05),(8,.24),(11.5,.55),(d,.8)])[:len(cr),None];put('dry',flt(cr,'low',4500)*g,t0,.75)
for q,k,g,p in ((1.7,'moan',.13,.8),(2.9,'groan',.17,-.8),(4,'moan',.2,-.4),(5.2,'groan',.24,.6),(6.1,'wail',.2,-.6),(7.3,'groan',.26,.2),(8.4,'snarl',.24,-.7),(9.3,'wail',.24,.7),(10.2,'bark',.26,-.3),(10.9,'snarl',.28,.5),(11.6,'wail',.26,-.2)):
    put('rev',V[k],t0+q,g*1.1,p);put('dry',V[k],t0+q,g*.6,p)
def beat(t,v):
    for o,k in ((0,1),(.27,.72)):
        q=tt(.4);put('dry',sub(.4,74,40,20)*np.exp(-q*12),t+o,v*k)
t=hitT+.35;gap=1.05
while t<t1-1.2:beat(t,.55 if t<t0+5 else .42);t+=gap;gap=max(.62,gap-.03)
for q in (.5,2.3,4.0):   # breath
    n=tt(1.1);put('dry',flt(noise(1.1),'band',[700,2600])*np.sin(np.pi*n/1.1)**2,t0+q-.6,.045)
# ── music, D minor ──
def seq(notes,t,g=1):
    for dt,m,v in notes:put('rev',piano(m,5,v),t+dt,.62*g);put('dry',piano(m,4,v),t+dt,.34*g)
put('rev',strings([26,38],T['zeit']+4.6,3,3,240),.3,1.0)
A=T['lamp'];seq([(.4,62,.55),(1.4,65,.5),(2.4,69,.6),(3.9,67,.5)],A)
Z=T['zeit'];seq([(.1,38,.5),(.1,62,.6),(1.0,65,.5),(1.9,70,.62),(2.8,69,.55),(3.7,64,.5)],Z)
put('rev',strings([50,57,62,65],4.9,1.5,1.2,900),Z,.55)
K=T['karte1'];put('dry',boom(4,.8),K,.8);put('rev',boom(3,.5),K,.4)
Q=T['stau'];put('rev',strings([38,45,50],Q and T['gold']-Q+.6,2,1,420),Q,1.1);seq([(.6,61,.42),(2.6,62,.42),(5.4,57,.45),(6.9,61,.45)],Q)
put('rev',strings([73],4,2.5,1,2500,.012),T['zug']-.5,.35);put('dry',riser(2.6,.9),T['gold']-2.6,.8)
# pulse from the drive on
g0,g1=T['gold'],T['karte2'];nb=int(round((g1-g0)/.25))
prog=[(26,[50,57,62,65]),(22,[50,58,62,65]),(29,[53,57,60,65]),(24,[52,55,60,64])]
for i in range(nb):
    t=g0+i*.25;b=prog[(i//16)%4][0];lvl=.5+.5*i/nb
    put('dry',pluck(b+12+(12 if i%8 in (3,6) else 0),lvl),t,.9,-.15);put('rev',pluck(b+24,lvl),t,.28,.3)
    if i%2==0 and t>=T['nacht']:put('dry',pluck(b+19,lvl),t+.125,.5,.35)
    if i%4==0:put('dry',tom(33 if i%8==0 else 38,.55+.35*lvl),t,.62);
    if t>=T['nacht'] and i%8 in (3,6,7):put('dry',tom(43,.5),t,.42,.3)
    if t>=T['sturm'] and i%2==1:put('dry',flt(noise(.06),'high',6000)*np.exp(-tt(.06)*70),t,.10,.2)
for k in range(int(np.ceil((g1-g0)/4))):
    b,ch=prog[k%4];d=min(4,g1-g0-4*k);put('rev',strings(ch,d+.5,.5,.5,1100+350*k),g0+4*k,.62+.1*k);put('dry',strings([b,b+12],d+.3,.2,.3,300),g0+4*k,.9)
mel=[(0,62),(1.5,65),(3,69),(4.5,70),(6.5,69),(8,65),(9.5,64),(11,69),(12.5,74),(14.5,73)]
for (q,m),n in zip(mel,mel[1:]+[(g1-g0,0)]):
    if q>=4.5:put('rev',strings([m,m-12],n[0]-q+.5,.25,.5,2300),g0+q,.6)
for n in ('gold','nacht','sturm'):put('rev',braam([26,33,38],3.4,.8),T[n],.55);put('dry',boom(2.6,.7),T[n],.6)
put('dry',riser(3.2,1),g1-3.2,.75)
K=T['karte2'];put('dry',braam([26,38,41],2.2,1),K,.9);put('dry',boom(3,1),K,.8)
# fight
F0,F1=T['feuer'],hitT;i=0;t=F0
while t<F1-.12:
    put('dry',tom([33,40,38,45,33,43,38,47][i%8],1 if i%4==0 else .6),t,.72,[-.2,.3,0,.4][i%4]);put('dry',pluck([38,38,41,38,39,38,44,41][i%8],1),t,.85);t+=.125 if t>F0+4 else .25;i+=1
for q,ch in ((0,[26,38,50,53]),(2,[27,39,51,54]),(4,[26,38,50,56])):
    d=min(2,F1-F0-q);put('dry',strings(ch,d+.05,.05,.05,2100),F0+q,.75);put('rev',braam(ch[:3],2.2,.8),F0+q,.4)
put('dry',riser(2.2,1),F1-2.2,.8)
# finale: one chord that never resolves, growing with the crowd
for ms,s,g,br in (([26,38],0,.9,260),([50,57],2.8,.5,700),([62,65],5,.5,1300),([69,70],7.2,.42,2200),([74,77,81],9.2,.4,3400)):
    d=t1-t0-s;x=strings(ms,d,min(4,d*.7),.03,br);put('dry',x,t0+s,g*.75);put('rev',x,t0+s,g*.5)
seq([(.7,62,.45),(2.2,65,.4),(3.7,69,.42)],t0,.9)
put('dry',riser(6.5,1.15),t1-6.5,.95)
for q in (4,7,9,10.5,11.5,12.2):put('dry',boom(3,.6),t0+q,.5)
# the cut to nothing, one note, the name
C=T['karte3'];seq([(.35,62,.6)],C,1.1)
E_=T['titel'];put('dry',boom(5,1),E_,1.0);put('rev',boom(4,.8),E_,.5);put('dry',braam([26,33,38,45],5,.9),E_,.75)
put('rev',strings([38,50,57,62,65,69],6.4,.4,4.5,1500),E_,.95);seq([(1.2,74,.6),(2.0,77,.55),(2.8,81,.6),(4.0,74,.55)],E_,1)
# ── room and master ──
q=tt(3.4);ir=np.stack([flt(noise(3.4),'low',5000)*np.exp(-q*1.9) for _ in range(2)],1);ir[:int(.018*SR)]=0;ir/=np.sqrt((ir**2).sum(0))
wet=np.stack([fftconvolve(B['rev'][:,c],ir[:,c])[:N] for c in range(2)],1)
# hard silence where the picture cuts to black
m=np.ones(N);
def hush(a,b,v,f=.04):
    x=np.interp(np.arange(N)/SR,[a-.001,a+f,b-.02,b],[1,v,v,1]);m[:]=m*x
hush(t1,T['titel'],.10,.06)
wet*=m[:,None];wet+=np.stack([fftconvolve(B['rev'][:,c]*((np.arange(N)/SR>C)&(np.arange(N)/SR<T['titel'])),ir[:,c])[:N] for c in range(2)],1)*(1-m)[:,None]
B['amb']*=m[:,None]
x=B['dry']+wet*.8+B['amb'];x=flt(x,'high',26)
# slow compressor, then a soft ceiling
e=np.sqrt(np.maximum(1e-9,sosfilt(butter(1,2.5,'low',fs=SR,output='sos'),(x**2).mean(1))));gn=np.minimum(1,(.22/np.maximum(e,1e-4))**.45)
x=x*gn[:,None]
want={'schwarz':-34,'lamp':-25,'zeit':-22,'karte1':-20,'stau':-24,'zug':-20,'gold':-17,'nacht':-14.5,'sturm':-13.5,'haus':-13,'karte2':-14,'feuer':-10.5,'sprung':-10,'stille':-17,'karte3':-24,'titel':-13}
pt=[];pv=[]
for n,a,d in CUT:
    if n=='allein':
        for o0,o1,db in ((0,3,-27),(3,6,-22),(6,9,-17),(9,11,-13),(11,13,-10)):
            lv=20*np.log10(np.sqrt((x[int((a+o0)*SR):int((a+o1)*SR)]**2).mean())+1e-9);pt+=[a+(o0+o1)/2];pv+=[db-lv]
        pt+=[a+d-.01];pv+=[pv[-1]];continue
    lv=20*np.log10(np.sqrt((x[int(a*SR):int((a+d)*SR)]**2).mean())+1e-9);pt+=[a+.02,a+d-.1];pv+=[want[n]-lv]*2
x=x*10**(np.interp(np.arange(N)/SR,pt,pv)/20)[:,None]*1.35;x=x/max(1,np.percentile(np.abs(x),99.99)/1.6);x=np.tanh(x*1.05)*.93
f=np.interp(np.arange(N)/SR,[0,.3,END-1.4,END],[0,1,1,0]);x*=f[:,None]
import wave
w=wave.open(S+'score.wav','wb');w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes((x*32767).astype('<i2').tobytes());w.close()
r=lambda a,b:round(20*np.log10(np.sqrt((x[int(a*SR):int(b*SR)]**2).mean())+1e-9),1)
print('len',END,{c[0]:r(c[1],c[1]+c[2]) for c in CUT})
