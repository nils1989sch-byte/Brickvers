"""Regression checks for focus changes during touch input.
Run from the workspace with the game served on port 3000.
"""
import os
from zipfile import ZipFile
from playwright.sync_api import sync_playwright

def test_controls(browser, offline=False):
    page = browser.new_page(viewport={'width': 390, 'height': 844},
                            is_mobile=True, has_touch=True)
    errors = []
    page.on('pageerror', lambda e: errors.append(e))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    # Control game time explicitly so the test also works on software adapters.
    freeze = '''{
        const raf = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = f => {
            if(f.name === 'frame') {window.animateOnce=f;return 0}
            return raf(f);
        };
    }'''
    if offline:
        page.evaluate(freeze + ";void 0")
        with ZipFile('game/Frostwache.zip') as archive:
            page.context.set_offline(True)
            page.set_content(archive.read("Frostwache.html").decode())
    else:
        page.add_init_script(freeze)
        page.goto('http://127.0.0.1:3000/?start=spiel')
    page.wait_for_selector('#loader', state='hidden', timeout=60000)
    if offline: # the single file has no address to skip the start screen with
        page.tap('#playStory')
    session = page.context.new_cdp_session(page)

    def send(event, *points):
        session.send('Input.dispatchTouchEvent', {'type':'touch'+event, 'touchPoints':list(points)})

    def at(control, finger, offset=0):
        box=page.locator('#'+control).bounding_box()
        return dict(x=box['x']+box['width']/2+offset, y=box['y']+box['height']/2, id=finger)

    def check_playing():
        assert page.evaluate("mode==='play' && $('overlay').hidden"), page.evaluate("mode")

    def blur():
        page.evaluate("window.dispatchEvent(new Event('blur'))")
        check_playing()

    def visibility(hidden):
        page.evaluate("""value=>{
           Object.defineProperty(document,'hidden',{value,configurable:true});
           document.dispatchEvent(new Event('visibilitychange'));
        }""", hidden)

    # The game opens indoors; the touch checks run on the street by the pickup.
    assert page.evaluate("!!county.roomAt(player.x,player.z)&&v.zoom===ZOOM_FAR")
    page.evaluate("Object.assign(player,{x:-2.7,z:2.55});county.reveal(player.x,player.z,false)")
    # The reload button sits by the fire stick and reloads a part-spent magazine.
    page.evaluate("player.mag=5")
    page.tap('#reload')
    assert page.evaluate("player.reload>0"), page.evaluate("[mode,player.reload,player.mag]")
    page.evaluate('for(let i=0;i<200;i++)tick(1/120)')
    assert page.evaluate("player.mag===30")
    right=at('move',1,27)
    shoot=at('fire',2,27)
    send('Start',right)
    blur()
    page.evaluate('for(let i=0;i<36;i++)tick(1/120)')
    assert page.evaluate('player.x > -2.4')
    send('End')
    send('Start',shoot)
    blur()
    page.evaluate('for(let i=0;i<36;i++)tick(1/120)')
    assert page.evaluate('player.shots > 2')
    send('End')
    send('Start',right,shoot)
    blur()
    assert page.evaluate("sticks.move.id!=null && sticks.fire.id!=null")
    x,shots=page.evaluate('[player.x,player.shots]')
    page.evaluate('for(let i=0;i<24;i++)tick(1/120)')
    assert page.evaluate(f'player.x>{x+.1} && player.shots>{shots}')
    send('Cancel')
    page.wait_for_function('sticks.move.id==null && sticks.fire.id==null',timeout=5000,polling=50)
    page.touchscreen.tap(185,350)
    blur()
    visibility(True)
    frozen=page.evaluate("clock")
    page.evaluate('animateOnce(last+100)')
    assert page.evaluate('clock')==frozen
    visibility(False)
    check_playing()
    page.evaluate('animateOnce(last+100)')
    assert page.evaluate('clock')>frozen
    page.tap('#pause')
    visibility(True)
    visibility(False)
    assert page.evaluate("mode==='pause' && !$('overlay').hidden")
    page.tap('#resume')
    check_playing()
    page.set_viewport_size({'width':844,'height':390})
    page.wait_for_function("innerWidth===844 && v.camera.right>v.camera.top")
    send('Start',at('move',1,-25),at('fire',2,-25))
    blur()
    send('End')
    page.tap('#pause')
    assert page.evaluate("mode==='pause'")
    assert not errors,errors
    print('Touch pause checks passed:', 'offline' if offline else 'preview')
    page.close()

if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'), args=['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader'])
        test_controls(browser)
        test_controls(browser, True)
        browser.close()
