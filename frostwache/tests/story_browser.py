"""Story mode with real clicks and keys: menu, radio message, skipping, pause,
a note, the end of the chapter. Two independent halves: `start` and `end`,
without an argument both. Needs a server for game/ on port 3000."""
import os
import sys
from playwright.sync_api import sync_playwright

part = sys.argv[1] if len(sys.argv) > 1 else ''
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM'), args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
    page = browser.new_page(viewport={'width': 480, 'height': 300})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    wait = lambda js, t=120000: page.wait_for_function(js, timeout=t)
    if part != 'end':
        page.goto('http://127.0.0.1:3000/')
        wait("typeof mode!=='undefined'&&typeof Story!=='undefined'&&mode==='menu'")
        page.click('#playTale')
        wait("Story.on&&Story.cut==='drive'&&mode==='play'")
        assert page.evaluate("driving&&document.body.classList.contains('in-cut')")
        # The message has been loaded, plays, and its first words can be read.
        wait("sound.records?.has('radio')&&sound.records.get('radio').duration>20")
        wait("sound.held?.playbackRate&&$('taleLine').classList.contains('on')&&$('taleLine').textContent.length>10")
        page.keyboard.press('Escape')
        wait("mode==='pause'")
        assert page.evaluate("sound.held.playbackRate.value===0") and page.is_visible('#resume') and not page.is_visible('#pauseNotes')
        page.keyboard.press('Escape')
        wait("mode==='play'")
        page.keyboard.press('e')
        wait("!Story.cut&&driving")
        assert page.evaluate("!document.body.classList.contains('in-cut')&&!sound.held")
        # A note: read it, close it, find it again in the pause menu.
        page.evaluate("Story.start(3);Object.assign(player,{x:Story.NOTES[0].x+.9,z:Story.NOTES[0].z,inv:99})")
        page.keyboard.press('e')
        wait("mode==='read'")
        assert page.is_visible('#note') and 'Ben' in page.inner_text('#noteText')
        page.keyboard.press('e')
        wait("mode==='play'")
        assert not page.is_visible('#note')
        page.keyboard.press('Escape')
        wait("mode==='pause'")
        page.click('#pauseNotes')
        assert page.is_visible('#note')
        page.keyboard.press('Escape')
        assert not page.is_visible('#note') and page.evaluate("mode==='pause'")
    if part != 'start':
        page.goto('http://127.0.0.1:3000/assets/OFL.txt')
        page.evaluate("localStorage.setItem('frostwache.story.1',JSON.stringify({version:1,cp:3,notes:['n1'],player:{hp:80,kills:4}}))")
        page.goto('http://127.0.0.1:3000/')
        wait("typeof mode!=='undefined'&&typeof Story!=='undefined'&&mode==='menu'")
        assert page.inner_text('#playTale').lower() == 'story fortsetzen' and page.is_visible('#taleNew')
        page.click('#playTale')
        wait("Story.on&&!Story.cut&&!driving&&Story.cp===3&&mode==='play'&&player.kills===4")
        # The end of the chapter leads back to the menu.
        page.evaluate("{const q=Story.route[Story.route.length-2];Object.assign(player,{x:q.x,z:q.z,inv:99})}")
        wait("Story.cut==='end'")
        wait("!$('taleEnd').hidden")
        page.click('#taleHome')
        wait("typeof mode!=='undefined'&&typeof Story!=='undefined'&&mode==='menu'&&!Story.on")
        assert page.inner_text('#playTale').lower() == 'story' and not page.is_visible('#taleNew')
    assert not errors, errors
    browser.close()
print('Story in the browser passed.')
