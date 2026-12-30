"""Builds Testwiese.html: the snowless test meadow in one file.   python3 wiese/bundle.py"""
import os,re
H=os.path.dirname(os.path.abspath(__file__));s=open(H+'/index.html').read()
def js(m):
    t=open(os.path.join(H,m[1])).read()
    if m[1].endswith('zombie-data.js'):t='\n'.join(l for l in t.split('\n') if 'HERO_DATA=' in l[:40]) # only the survivor
    return '<script>'+t.replace('</script','<\\/script')+'</script>'
s=re.sub(r'<script src="([^"]+)"></script>',js,s)
s=s.replace('<head>','<head>\n<!--\nPlants grown with TreeGen Studio (github.com/SamG-Coder/ProcThreeTree)\n'+open(H+'/LICENSE-TreeGen.txt').read()+'-->',1)
o=os.path.join(H,'../Testwiese.html');open(o,'w').write(s);print(os.path.getsize(o)//1024,'KB')
