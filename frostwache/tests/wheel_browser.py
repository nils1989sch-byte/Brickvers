"""Weapon wheel, laser ring and hologram map with real input."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

URL = os.environ.get('URL', 'http://127.0.0.1:3000/')
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM'), args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width': 640, 'height': 400})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(URL + '?start=spiel')
    page.wait_for_function("document.getElementById('loader').hidden", timeout=60000, polling=100)
    page.evaluate("()=>{window.requestAnimationFrame=()=>0;Horde.state.timer=1e9;enemies.length=0;for(let i=0;i<2;i++)redraw(.03,true)}")
    state = lambda: page.evaluate("[Wheel.open,player.weapon||'rifle',mode,Holo.open,player.shots]")
    page.keyboard.press('x')
    assert state() == [True, 'rifle', 'play', False, 0], state()
    x, y, w = page.evaluate("(()=>{const r=document.querySelector('.wheel-ring').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2,r.width]})()")
    page.mouse.click(x + w * .33, y)
    assert state() == [False, 'shotgun', 'play', False, 0], state()
    page.keyboard.down('x'); page.wait_for_timeout(400); page.mouse.move(x - w * .33, y); page.keyboard.up('x')
    assert state()[:2] == [False, 'rifle'], state()
    page.keyboard.press('x'); page.keyboard.press('Escape')
    assert state()[:3] == [False, 'rifle', 'play'], state()
    page.locator('#mag').click()
    assert state()[0]
    page.keyboard.press('2')
    assert state()[:2] == [False, 'shotgun'], state()
    page.keyboard.press('m')
    page.evaluate("for(let i=0;i<30;i++)Holo.update(.05);redraw(.05)")
    page.mouse.click(420, 150)
    assert page.evaluate("(()=>{const q=Holo.at(420,150);return target&&Math.hypot(q.x-target.x,q.z-target.z)<.5})()")
    a = page.evaluate('Holo.at(300,200,true)')
    page.mouse.move(300, 200); page.mouse.down(); page.mouse.move(360, 230, steps=4); page.mouse.up()
    b = page.evaluate('Holo.at(360,230,true)')
    assert abs(a['x'] - b['x']) + abs(a['z'] - b['z']) < 2, (a, b)
    page.mouse.wheel(0, 400)
    assert page.evaluate("(()=>{const o=Holo.view,t=Daycycle.time;for(let i=0;i<20;i++)Holo.update(.05);redraw(.1);return Holo.view>o*1.2&&Daycycle.time===t})()")
    page.keyboard.press('m')
    assert state()[2:4] == ['play', False], state()
    assert not errors, errors
    print('Weapon wheel and hologram map passed.')
    browser.close()
