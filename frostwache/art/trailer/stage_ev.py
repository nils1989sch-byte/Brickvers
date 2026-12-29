import os,sys,time
from playwright.sync_api import sync_playwright
S=os.environ['S'];shot=sys.argv[1];W,H=map(int,sys.argv[2].split('x'));mode=sys.argv[3] # stills:t,t,t | film
A=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-unsafe-webgpu','--use-webgpu-adapter=swiftshader','--enable-features=Vulkan,WebGPU']
def swarm(r):
    t=open('/home/user/Brickvers/frostwache/game/world/swarm.js').read();k=' Object.assign(S,{start,';assert t.count(k)==1
    r.fulfill(body=t.replace(k,' S._={px,py,pz,ox,oy,oz,vx,vz,yaw,speed,state,fixed,base,wallAt,cellOf:(x,z)=>cellOf(x,z)};\n'+k),content_type='text/javascript')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ['CHROMIUM'],args=A);g=b.new_page(viewport={'width':W,'height':H});E=[]
    g.on('pageerror',lambda e:E.append(str(e)[:300]));g.route('**/swarm.js*',swarm)
    g.add_init_script("const q=WebGL2RenderingContext.prototype.getParameter;WebGL2RenderingContext.prototype.getParameter=function(k){const r=q.call(this,k);return k===37446?'GeForce':r;};")
    g.goto('http://127.0.0.1:3000/?start='+('horde' if shot=='allein' else 'spiel'))
    g.wait_for_function("document.getElementById('loader').hidden&&!!v.gpu&&v.gpu.ready",timeout=170000,polling=200)
    g.add_style_tag(content='body *{visibility:hidden!important}canvas#view,canvas#gpu,canvas.lens,canvas{visibility:visible!important}#flakes,#radar,#holo,#bag,#holo canvas,#radar canvas,.fw-hud canvas{display:none!important}')
    g.add_script_tag(path=S+'/tr/shots.js');t0=time.time()
    g.evaluate("n=>D.begin(n)",shot);print('begin',round(time.time()-t0),g.evaluate("JSON.stringify([window.INFO,SHOTS[D.shot&&Object.keys(SHOTS).find(k=>SHOTS[k]===D.shot)].dur,enemies.length,[...document.querySelectorAll('canvas')].map(c=>c.id+c.className+c.width)])"),E,flush=True)
    done="async n=>{for(let i=0;i<n;i++)D.frame(i===n-1);await v.gpu.device?.queue.onSubmittedWorkDone();}"
    if mode=='events':
        r=g.evaluate("()=>{const L=[];const o=sound.play;sound.play=(n,p,a)=>{if(D.t>=0)L.push([+D.t.toFixed(2),n,+(p||0).toFixed(2),+(a??1).toFixed(2)]);};const n=D.shot.dur*24,V=[];for(let i=0;i<n;i++){D.frame(false);V.push(+(driving?car.speed:0).toFixed(1));}return JSON.stringify([L,V]);}")
        open(f'{S}/tr/ev_{shot}.json','w').write(r)
    elif mode.startswith('stills:'):
        f=0
        for t in map(float,mode[7:].split(',')):
            n=max(1,round(t*24)-f);f+=n;T=time.time();g.evaluate(done,n);print('t',t,round(time.time()-T,1),flush=True);g.screenshot(path=f'{S}/tr/s_{shot}_{t}.jpg',type='jpeg',quality=90)
    else:
        d=f'{S}/tr/f_{shot}';os.makedirs(d,exist_ok=True);n=round(g.evaluate("D.shot.dur")*24)
        for i in range(n):
            g.evaluate(done,1);g.screenshot(path=f'{d}/{i:04d}.jpg',type='jpeg',quality=95)
            if i%24==0:print(i,n,round(time.time()-t0),flush=True)
    print('done',shot,g.evaluate('JSON.stringify(window.INFO??null)'),round(time.time()-t0),E,flush=True);b.close()
