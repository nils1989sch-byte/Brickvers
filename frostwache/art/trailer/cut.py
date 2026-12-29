import json,os
L=[('schwarz',1.5),('lamp',5),('zeit',4.5),('karte1',1.8),('stau',5),('zug',3.5),('gold',4.5),('nacht',5),('sturm',3.5),('haus',4),('karte2',1.5),('feuer',4),('sprung',2.25),('stille',1.25),('allein',13),('karte3',2),('titel',7)]
t=0;o=[]
for n,d in L:o.append([n,round(t,3),d]);t+=d
json.dump(o,open(os.environ['S']+'/tr/cut.json','w'));print(t)
