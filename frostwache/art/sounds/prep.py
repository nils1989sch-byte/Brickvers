"""Cuts the user's zombie recordings into single voices and one endless crowd.

python3 prep.py <moan.mp3> <solo.mp3> <group.mp3> <work folder>
writes game/assets/sounds/*.mp3 (needs ffmpeg and numpy)
"""
import subprocess,sys,wave
from pathlib import Path
import numpy as np
OUT=Path(__file__).resolve().parents[2]/'game/assets/sounds';R=32000
# name: file, start, end, fade out (seconds)
CUT={'moan':(0,.32,3.75,.5),'groan':(1,.2,2.93,.15),'snarl':(1,3.24,4.32,.08),'bark':(1,4.3,5.22,.08),'wail':(1,5.55,7.98,.5)}
CROWD=((0,8.7),(10.35,19.3),(21,29.2),(31.45,39.7))
def read(src,work):
    out=work/(Path(src).stem+'.wav');subprocess.run(['ffmpeg','-v','error','-y','-i',src,'-ac','1','-ar',str(R),str(out)],check=True)
    w=wave.open(str(out));return np.frombuffer(w.readframes(w.getnframes()),'<i2')/32768.
def write(name,a,work,hz=R,rate='64k'):
    f=work/(name+'_.wav')
    with wave.open(str(f),'w') as o:o.setnchannels(1);o.setsampwidth(2);o.setframerate(R);o.writeframes((np.tanh(a)*32000).astype('<i2').tobytes())
    subprocess.run(['ffmpeg','-v','error','-y','-i',str(f),'-ar',str(hz),'-b:a',rate,str(OUT/(name+'.mp3'))],check=True)
level=lambda a,k:a/np.sqrt((a**2).mean())*k
def main(files,work):
    OUT.mkdir(exist_ok=True);work.mkdir(exist_ok=True);src=[read(f,work) for f in files]
    for name,(k,a,b,out) in CUT.items():
        p=level(src[k][int(a*R):int(b*R)],.2);i,o=int(.03*R),int(out*R);p[:i]*=np.linspace(0,1,i);p[-o:]*=np.linspace(1,0,o)**1.5;write(name,p,work)
    parts=[level(src[2][int(a*R):int(b*R)],.13) for a,b in CROWD];F=int(1.1*R);t=np.linspace(0,np.pi/2,F);c,s=np.cos(t),np.sin(t);loop=parts[0]
    for p in parts[1:]:loop=np.concatenate([loop[:-F],loop[-F:]*c+p[:F]*s,p[F:]])
    loop=np.concatenate([loop[-F:]*c+loop[:F]*s,loop[F:-F]]);print('crowd loop %.2f s'%(len(loop)/R))
    # A little of the start follows the end: the loop points stay clear of the padding mp3 adds.
    write('crowd',np.concatenate([loop,loop[:int(.3*R)]]),work,24000,'56k')
if __name__=='__main__':main(sys.argv[1:4],Path(sys.argv[4]))
