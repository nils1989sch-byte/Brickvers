"""Start screen in a real browser: horde mode, back to the menu, main game."""
import os
import time
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None,
                                args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width': 480, 'height': 300})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.goto('http://127.0.0.1:3000/?quality=low')
    start = time.time()

    def wait(js):
        page.wait_for_function(js, timeout=60000, polling=100)
        print(f'{time.time()-start:5.1f} s', js[-60:], flush=True)

    wait("typeof mode!=='undefined'&&typeof Swarm!=='undefined'&&mode==='menu'")
    assert page.is_visible('#menu') and not page.is_visible('#hud')
    page.keyboard.press('w')
    assert page.evaluate('mode') == 'menu', 'keys must not start the game behind the menu'
    # The list runs in a circle by arrow keys; a fresh visitor has nothing to continue.
    assert page.inner_text('#playTale').lower() == 'story' and not page.is_visible('#taleNew') and page.inner_text('#playStory').lower() == 'freies spiel' and not page.is_visible('#playNew')
    page.evaluate("$('playStory').focus()")
    page.keyboard.press('ArrowDown')
    assert page.evaluate('document.activeElement.id') == 'playHorde'
    page.keyboard.press('ArrowUp'); page.keyboard.press('ArrowUp'); page.keyboard.press('ArrowUp')
    assert page.evaluate('document.activeElement.id') == 'menuSettings'
    assert page.evaluate("getComputedStyle($('logo')).backgroundImage.includes('logo.webp')&&$('flakes').width>=innerWidth&&$('logo').getBoundingClientRect().right<$('playStory').getBoundingClientRect().left") and page.get_attribute('#logo', 'aria-label') == 'Still Here'
    saved = page.evaluate("localStorage.getItem('frostwache.maine.1')")
    page.click('#menu [data-n="1000"]')
    page.click('#playHorde')
    wait("typeof mode!=='undefined'&&typeof Swarm!=='undefined'&&mode==='ready'&&Swarm.count===1000")
    page.keyboard.down('d')
    wait("typeof mode!=='undefined'&&typeof Swarm!=='undefined'&&mode==='play'")
    page.keyboard.up('d')
    # Software rendering is far too slow for a thousand: the crowd must shrink.
    wait('Swarm.count<1000')
    page.evaluate('player.inv=99')
    page.keyboard.press('Escape')
    wait("typeof mode!=='undefined'&&typeof Swarm!=='undefined'&&mode==='pause'")
    assert page.is_visible('#toMenu')
    page.click('#pauseGuide')
    assert page.is_visible('#controls') and len(page.inner_text('#controlsView')) > 100 and page.locator('#pauseMap').count() == 0
    page.keyboard.press('Escape')
    assert page.evaluate("mode==='pause'&&document.activeElement.id==='pauseGuide'") and not page.is_visible('#controls')
    page.click('#again')
    if page.evaluate('mode') == 'pause':
        page.click('#again')
    wait("typeof mode!=='undefined'&&mode!=='pause'&&player.kills===0&&Swarm.on")
    assert page.evaluate("localStorage.getItem('frostwache.maine.1')") == saved, 'horde mode touched the save'
    page.keyboard.press('Escape')
    wait("typeof mode!=='undefined'&&typeof Swarm!=='undefined'&&mode==='pause'")
    page.click('#toMenu')
    wait("typeof mode!=='undefined'&&typeof Swarm!=='undefined'&&mode==='menu'&&!Swarm.on")
    page.click('#playStory')
    wait("typeof mode!=='undefined'&&typeof Swarm!=='undefined'&&mode==='ready'&&!Swarm.on")
    assert page.is_visible('#hud')
    # Zombies on a hill (17 m up) are drawn the moment they enter the picture.
    hill = page.evaluate('''()=>{
        window.requestAnimationFrame=()=>0;enemies.length=0;Object.assign(player,{x:-476,z:-742});redraw(.02,true);
        for(let i=0;i<8;i++)spawn(player.x+(i%4-1.5)*2,player.z+(i<4?3:-3),'shambler');
        redraw(.02,true);return [ground(player.x,player.z),enemies.length,enemies.filter(e=>e.m.visible).length];
    }''')
    assert hill[0] > 10 and hill[1] >= 6 and hill[2] == hill[1], hill
    assert not errors, errors
    print('Start screen and horde mode passed.')
    browser.close()
