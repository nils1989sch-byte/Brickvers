"""Simulate a standard-mapped DualSense at the browser API, including the actual HUD."""
from playwright.sync_api import sync_playwright
import os

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),
        args=['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={'width':1280,'height':800})
    errors=[]
    page.on('pageerror', lambda e:errors.append(str(e)))
    page.on('console', lambda m:errors.append(m.text) if m.type=='error' else None)
    page.add_init_script('''{
        const raf=requestAnimationFrame.bind(window);
        window.requestAnimationFrame=f=>f.name==='frame'?0:raf(f);
        const device=window.deviceSim={mapping:'standard',connected:true,index:0,
             id:'DualSense (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)',
             axes:[0,0,0,0],buttons:Array.from({length:18},()=>({pressed:false,value:0}))};
        navigator.getGamepads=()=>[device,null,null,null];
        window.readStick=()=>pollController(1/60,performance.now());
        window.tapButton=i=>{
            device.buttons[i]={pressed:true,value:1};readStick();
            device.buttons[i]={pressed:false,value:0};readStick();
        };
    }''')
    page.goto('http://127.0.0.1:3000/?start=spiel')
    page.wait_for_function("mode==='ready'",timeout=60000,polling=100)
    # The game opens indoors; step out onto the street by the pickup for the gait check.
    assert page.evaluate("!!county.roomAt(player.x,player.z)&&v.zoom===ZOOM_FAR")
    page.evaluate("Object.assign(player,{x:-2.7,z:2.55});county.reveal(player.x,player.z,false)")
    page.evaluate('readStick();deviceSim.axes[0]=.57;deviceSim.axes[3]=-1;readStick();for(let i=0;i<60;i++)tick(1/120);redraw(.01,true)')
    assert page.evaluate("pad.active&&!$('controller').hidden&&mode==='play'&&player.pace>2&&player.pace<2.1")
    assert page.evaluate("""$('keys').querySelector('[data-key=R2] svg')&&$('enter').querySelector('kbd svg')?.getAttribute('aria-label')==='✕'&&getComputedStyle($('toss').querySelector('.pad-key')).display==='block'
        &&$('keys').getBoundingClientRect().right < (document.querySelector('.weapon')?.getBoundingClientRect().left??innerWidth)""")
    # Square reloads (the key hints say so), the HUD line refills in ember.
    page.evaluate("deviceSim.axes.fill(0);readStick();player.mag=12")
    page.evaluate('tapButton(2)')
    assert page.evaluate("player.reload>0&&$('keys').innerText.includes('Nachladen')")
    page.evaluate('for(let i=0;i<200;i++)tick(1/120);redraw(.01,true)')
    assert page.evaluate("player.mag===30&&player.reload===0")
    page.evaluate('deviceSim.axes.fill(0);readStick();tapButton(5)')
    assert page.evaluate("!player.light&&$('light').getAttribute('aria-pressed')==='false'")
    page.evaluate('tapButton(10)')
    assert page.evaluate('player.crouch')
    page.evaluate('tapButton(10);tapButton(9)')
    assert page.evaluate("mode==='pause'&&document.activeElement===$('resume')")
    page.evaluate('tapButton(1);tapButton(11)')
    assert page.evaluate("Bag.open&&document.activeElement.dataset.tile!=null")
    # The d-pad walks the slots, ✕ opens a menu, ○ closes it, then the page.
    page.evaluate("document.querySelector('[data-tile=rifle]').focus();tapButton(15)")
    assert page.evaluate("document.activeElement.dataset.tile==='shotgun'"), page.evaluate("document.activeElement.outerHTML")
    page.evaluate('tapButton(0);tapButton(0)')
    assert page.evaluate("player.weapon==='shotgun'&&Bag.open")
    page.evaluate('tapButton(14)')
    assert page.evaluate("document.activeElement.dataset.tile==='rifle'")
    page.evaluate('tapButton(0);tapButton(0);tapButton(0);tapButton(1)')
    assert page.evaluate("Bag.open&&!document.querySelector('.slot-menu')")
    page.evaluate('tapButton(1)')
    assert page.evaluate("!Bag.open&&mode==='play'&&player.weapon==='rifle'")
    # The find: the d-pad picks, ✕ takes one, □ all, ○ closes; the game goes on meanwhile.
    assert page.evaluate("""()=>{window.find=()=>Trove.show({id:'t1',kind:'shelf',name:'Regal',x:player.x,z:player.z},{metal:2,tape:3,tech:1});find();const a=Trove.at;tapButton(15);const b=Trove.at,n=player.mats.metal+player.mats.tape+player.mats.tech;
      tapButton(0);const one=Trove.list.length===2&&player.mats.metal+player.mats.tape+player.mats.tech>n;tapButton(1);const shut=!Trove.open&&mode==='play'&&!(player.dash>0)&&!!player.left.t1;find();tapButton(2);return a!==b&&one&&shut&&!Trove.list.length&&player.reload<=0&&player.looted.includes('t1');}""")
    page.evaluate('Trove.close(true)')
    page.evaluate('tapButton(9)')
    page.evaluate('tapButton(0);tapButton(12)')
    assert page.evaluate("mode==='map'&&Holo.open&&$('overlay').hidden")
    page.evaluate('tapButton(0)')
    assert page.evaluate('target!==null')
    page.evaluate('tapButton(1);tapButton(0)')
    assert page.evaluate("driving&&mode==='play'&&$('keys').innerText.includes('Lenken')")
    assert not errors,errors
    print('Browser DualSense simulation passed, including analog gait, overlay focus, light, map and truck.')
    browser.close()
