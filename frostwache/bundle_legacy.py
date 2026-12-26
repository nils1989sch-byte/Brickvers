"""Build the portable HTML edition and ZIP from the multi-file web app."""
from pathlib import Path
from base64 import b64encode
import re
from zipfile import ZipFile, ZIP_DEFLATED
root=Path(__file__).parent
game=root/'game'
def read(file):
    return (game/file).read_text(encoding="utf-8")
def data(name,mime):
    return 'data:'+mime+';base64,'+b64encode((game/'assets'/name).read_bytes()).decode('ascii')
html=read('kreuzung.html')
css=read('style.css').replace('assets/barlow.ttf',data('barlow.ttf','font/ttf'))
html=html.replace('<link rel="stylesheet" href="style.css">','<style>'+css+'</style>')
for module in ['nav','game','audio','render']:
    src=read(module+'.js')
    if module=='render':
        sprites={f.stem:data(f.name,'image/webp') for f in (game/'assets').glob('*.webp')}
        src=src.replace("'assets/'+name+'.webp'",str(sprites)+'[name]')
    html,n=re.subn(rf'<script src="{module}\.js(?:\?[^"]*)?"></script>',lambda _: '<script>\n'+src+'\n</script>',html)
    assert n==1, module
html=html.replace('</body>', '<!--\n'+read('assets/OFL.txt')+'\n-->\n</body>')
(root/'Kreuzung.html').write_text(html,encoding='utf-8')
with ZipFile(game/'Kreuzung.zip','w',compression=ZIP_DEFLATED,compresslevel=7) as package:
    package.writestr('Kreuzung.html',html)
    package.write(root/'Liesmich_legacy.txt','Liesmich_legacy.txt')
    package.write(game/'assets/OFL.txt','OFL.txt')
