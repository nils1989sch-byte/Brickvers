"""Settings and gun switch in a real browser: every row, storage, menu and pause, keyboard, controller, touch."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None,
                                args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    context = browser.new_context(viewport={'width': 740, 'height': 400}, has_touch=True)
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' or 'Einstellung' in m.text else None)
    ready = "typeof mode!=='undefined'&&mode==='menu'&&document.getElementById('loader').hidden"
    page.goto('http://127.0.0.1:3000/?quality=low')
    page.wait_for_function(ready, timeout=60000, polling=100)
    page.evaluate('window.requestAnimationFrame=()=>0')  # frames only on demand: software rendering is slow
    page.click('#menuSettings')
    assert page.is_visible('#settings')
    state = '({mute:sound.level,sharp:v.sharp,fixed:v.fixed,shade:v.sun.castShadow,size:v.sun.shadow.mapSize.x,crowd:v.crowd,blood:Gore.level,laser:Aim.laser,ring:Aim.ring,cross:+document.body.dataset.cross,still:v.still,quiet:pad.quiet,hud:document.documentElement.style.getPropertyValue("--hud"),fps:!$("fps").hidden})'
    first = page.evaluate(state)
    assert first['mute'] == 1 and first['shade'] and first['crowd'] == 1 and first['blood'] == 2 and first['laser'] and first['ring'] and not first['cross'] and not first['fps'], first
    small = page.evaluate("[...document.querySelectorAll('#settings button')].filter(b=>b.offsetHeight<44||b.offsetWidth<90).length")
    assert small == 0, 'finger-sized rows'
    page.evaluate("document.querySelectorAll('#rows [data-set]').forEach(b=>b.click())")
    second = page.evaluate(state)
    assert second['mute'] == 0 and second['fixed'] and not second['shade'] and second['crowd'] == 1.4, second
    assert second['blood'] == 3.5 and not second['laser'] and second['cross'] == 1 and not second['ring'] and second['still'] and second['quiet'] and second['hud'] == '1.25' and second['fps'], second
    page.keyboard.press('Escape')
    assert not page.is_visible('#settings') and page.is_visible('#menu')
    # Kept over a reload, applied before the game starts.
    page.reload()
    page.wait_for_function(ready, timeout=60000, polling=100)
    page.evaluate('window.requestAnimationFrame=()=>0')  # frames only on demand: software rendering is slow
    assert page.evaluate(state) == {**second}, 'stored'
    page.click('#menuSettings')
    # The controls page: controller, on foot and at the wheel, keyboard, touch.
    page.click('#controlsOpen')
    assert page.evaluate("$('controlsView').querySelectorAll('.call').length") == 13 and 'Nachladen' in page.text_content('#controlsView')
    page.click('#controls [data-k=xbox]'); page.click('#controls [data-group=ride] [data-k="1"]')
    assert 'Handbremse' in page.text_content('#controlsView') and 'Nachladen' not in page.text_content('#controlsView')
    page.keyboard.press('Escape')
    assert page.evaluate("!Controls.open&&Settings.open&&document.activeElement.id==='controlsOpen'")
    page.click('#settingsReset')
    assert page.evaluate(state)['mute'] == 1
    page.click('#settingsBack')
    page.click('#playStory')
    # Guns: keys, and a tap on the gun.
    page.keyboard.press('2')
    assert page.evaluate('player.weapon') == 'shotgun'
    page.keyboard.press('1')
    assert page.evaluate('player.weapon') == 'rifle'
    page.tap('#mag')
    assert page.evaluate('Wheel.open')
    page.keyboard.press('2')
    assert page.evaluate('[player.weapon,player.shots]') == ['shotgun', 0]
    page.evaluate('redraw(.02,true)')
    assert page.evaluate("$('gun').textContent") == 'Schrotflinte'
    assert page.evaluate("Object.values(v.hero.userData.rig.upper.children).filter(o=>o.isMesh&&o.visible).length") >= 1
    # The laser ends at the zombie in front of the gun; at the wheel it is off.
    seen = page.evaluate('''()=>{mode='play';enemies.length=0;county.up=null;Object.assign(player,{x:-918,z:-275,yaw:0,hop:null,air:null});swap('rifle');
     redraw(.02,true);const free=Aim.end.z-player.z;spawn(-918,-268,'shambler',false);const e=enemies[0];e.x=-918;e.z=-268;redraw(.02,true);const hit=Aim.end.z-player.z;
     driving=true;redraw(.02,true);const off=Aim.end===null;driving=false;return [free,hit,off];}''')
    assert seen[0] > 12 and abs(seen[1] - 7) < .1 and seen[2], seen
    page.keyboard.press('Escape')
    page.click('#pauseSettings')
    page.keyboard.press('ArrowDown')
    page.keyboard.press('ArrowDown')
    page.keyboard.press('ArrowLeft')
    assert page.evaluate("Settings.values.quality") == .62 and page.evaluate("v.sharp") == .62
    page.keyboard.press('Escape')
    assert page.evaluate('mode') == 'pause' and page.is_visible('#overlay')
    page.keyboard.press('Escape')
    assert page.evaluate("['play','ready'].includes(mode)")
    assert not errors, errors
    browser.close()
print('Settings: rows, effects, storage, reset, pause, keyboard and gun switch passed.')
