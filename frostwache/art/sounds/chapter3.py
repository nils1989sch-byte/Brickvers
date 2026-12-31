"""Sounds of chapter 3 from CC0 recordings of Freesound (https://freesound.org).

    python3 art/sounds/chapter3.py FOLDER     FOLDER keeps the downloaded previews

Loops are cut so that the first and the last 0.2 s of the file are the same
(audio.js LOOPS holds the length in between). Needs ffmpeg and numpy."""
import subprocess,sys,urllib.request
from pathlib import Path
import numpy as np
RATE=32000
OUT=Path(__file__).resolve().parents[2]/'game/assets/sounds'
# sound id: path of the preview
SRC={453462:'453/453462_612689',162116:'162/162116_2155835',272265:'272/272265_4965320',861369:'861/861369_8154783',486282:'486/486282_2524442',131599:'131/131599_823769',637583:'637/637583_612689',886836:'886/886836_19512113'}
def read(folder,i):
    f=folder/f'{i}.mp3'
    if not f.exists():
        q=urllib.request.Request(f'https://cdn.freesound.org/previews/{SRC[i]}-hq.mp3',headers={'User-Agent':'Mozilla/5.0'});f.write_bytes(urllib.request.urlopen(q,timeout=60).read())
    raw=subprocess.run(['ffmpeg','-v','error','-i',f,'-ac','1','-ar',str(RATE),'-f','f32le','-'],capture_output=True,check=True).stdout
    return np.frombuffer(raw,'<f4').astype(float)
def write(name,a,peak):
    a=a/np.abs(a).max()*peak
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(RATE),'-ac','1','-i','-','-b:a','64k',OUT/f'{name}.mp3'],input=a.astype('<f4').tobytes(),check=True)
def loop(name,a,start,length,rms):
    n=int(length*RATE);x=int(.7*RATE);s=int(start*RATE);p=a[s:s+n+x].copy()
    k=np.sqrt(np.linspace(0,1,x));p[:x]=p[:x]*k+p[n:n+x]*k[::-1];p=p[:n]   # the end runs into the beginning
    p=np.concatenate([p,p[:int(.4*RATE)]]);p*=rms/np.sqrt((p**2).mean());write(name,p,min(.95,np.abs(p).max()))
def cut(name,a,start,length,peak,fade=.08):
    p=a[int(start*RATE):int((start+length)*RATE)].copy();i=int(.004*RATE);o=int(fade*RATE);p[:i]*=np.linspace(0,1,i);p[-o:]*=np.linspace(1,0,o);write(name,p,peak)
if __name__=='__main__':
    folder=Path(sys.argv[1]);folder.mkdir(exist_ok=True);a={i:read(folder,i) for i in SRC}
    loop('steam',a[453462],8,6,.13)
    loop('drips',a[162116],27,20,.05)
    loop('fan',a[272265],4,8,.16)
    cut('lever',a[131599],.1,1.7,.9)
    cut('gate',a[637583],.2,4.6,.9,.6)
    cut('halt',a[886836],2.6,5.8,.8,.5)
    cut('valve',a[486282],7.0,1.5,.8,.2)
    # single splashes: the loudest starts, apart from one another
    w=a[861369];h=RATE//50;e=np.array([np.sqrt((w[i:i+h]**2).mean()) for i in range(0,len(w)-h,h)]);rise=np.maximum(0,e[3:]-e[:-3]);at=[]
    for i in np.argsort(-rise):
        if all(abs(i-j)>24 for j in at) and i<len(e)-30: at.append(i)
        if len(at)==4: break
    for n,i in enumerate(sorted(at),1): cut(f'wade{n}',w,max(0,i/50-.03),.5,.8,.2)
