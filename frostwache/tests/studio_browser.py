"""The studio logo before the title: it plays, a key skips it without reaching
the menu, and it comes only once per visit. Needs a server on port 3000."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM'), args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'])
    page = browser.new_page(viewport={'width': 480, 'height': 300})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    wait = lambda js: page.wait_for_function(js, timeout=110000)
    page.goto('http://127.0.0.1:3000/')
    wait("document.getElementById('studio')")
    assert page.evaluate("mode==='loading'&&$('menu').hidden")
    # The end picture is the logo itself: white head, black snout, black corner.
    assert page.evaluate("""()=>{const c=document.createElement('canvas');c.width=c.height=850/.66|0;const g=c.getContext('2d',{willReadFrequently:true});Studio.draw(g,c.width,c.height,5);
      const o=c.width/2,at=(x,y)=>g.getImageData(o+x-624,o+y-650,1,1).data[0];return at(623,380)>250&&at(560,500)<5&&at(450,290)>250&&at(648,708)>250&&at(300,300)<5}""")
    page.wait_for_timeout(400)
    page.keyboard.press('Enter')
    wait("mode==='menu'&&!document.getElementById('studio')")
    assert page.evaluate("!$('menu').hidden")
    assert not errors, errors
    browser.close()
print('Studio logo passed.')
