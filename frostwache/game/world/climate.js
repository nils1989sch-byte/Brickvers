/* Weather. The calendar is a pure function of game time, so a save game brings
   its weather back without storing it; the visible state eases towards it.
     Climate.now      eased values the renderers read (see STATES)
     Climate.state    key of the current weather, Climate.label its German name
     Climate.force()  B key and ?wetter= hold a state for some game hours */
var Climate=(()=>{
 // snow   0..1 strength of the snowfall (Daycycle.snowfall: cover, tracks, haze)
 // flakes share of the particle budget, 2/3 is ordinary snowfall
 // gale   0..1 storm wind, fog 0..1 dense fog, low 0..1 ground fog
 // dim    share of the direct sun or moon light that is lost
 const STATES={
  klar:   {label:'Klar',            snow:.12,flakes:0,  gale:0, fog:0,  low:0,  dim:0,  weight:2},
  leicht: {label:'Leichter Schnee', snow:.38,flakes:.26,gale:0, fog:0,  low:0,  dim:.1, weight:3},
  schnee: {label:'Schneefall',      snow:.72,flakes:.67,gale:.12,fog:.06,low:0, dim:.4, weight:2.4},
  sturm:  {label:'Schneesturm',     snow:1,  flakes:1,  gale:1, fog:.5, low:0,  dim:.8, weight:1.5},
  nebel:  {label:'Nebel',           snow:.3, flakes:.06,gale:0, fog:1,  low:.35,dim:.75,weight:1.5},
  boden:  {label:'Bodennebel',      snow:.2, flakes:.04,gale:0, fog:.05,low:1,  dim:.12,weight:2}
 };
 const NOTE={klar:'Der Himmel klart auf',leicht:'Leichter Schneefall setzt ein',schnee:'Es schneit stärker',
  sturm:'Schneesturm! Die Sicht wird schlecht',nebel:'Dichter Nebel zieht auf',boden:'Bodennebel kriecht heran'};
 const KEYS=Object.keys(STATES),VALUES=['snow','flakes','gale','fog','low','dim'],SLOT=2.5;
 const hash=i=>{const s=Math.sin(i*91.7+17.3)*43758.5453;return s-Math.floor(s);};
 // One state per slot of two and a half game hours (minutes in real time),
 // never the same twice in a row. The first evening starts gently.
 const memo=['leicht'];
 function planned(total){
  const slot=Math.max(0,Math.floor(total/SLOT));
  for(let i=memo.length;i<=slot;i++){
   const list=KEYS.filter(k=>k!==memo[i-1]&&!(k==='sturm'&&i<2));
   let r=hash(i)*list.reduce((s,k)=>s+STATES[k].weight,0),pick=list[list.length-1];
   for(const k of list){r-=STATES[k].weight;if(r<0){pick=k;break;}}
   memo.push(pick);
  }
  return memo[slot];
 }
 const now={};for(const k of VALUES)now[k]=STATES.leicht[k];
 const C={STATES,KEYS,now,state:'leicht',push:[0,0],blow:[0,0],rush:0,held:null,until:0,fresh:true,
  planned,get label(){return STATES[this.state].label;},note(){return NOTE[this.state];},
  // creep: seconds until the new weather is fully there, at an even pace.
  force(state,total=0,hours=6,creep=0){if(!STATES[state])return this;this.held=state;this.until=total+hours;this.rush=creep?0:4;this.creep=creep;this.from=creep?{...now}:null;return this;},
  next(total){return this.force(KEYS[(KEYS.indexOf(this.state)+1)%KEYS.length],total);},
  // total: game hours since the start, dt: real seconds.
  update(total,dt){
   if(this.held&&total>this.until)this.held=null;
   this.state=this.held||planned(total);
   const goal=STATES[this.state];
   // Weather rolls in over about half a minute, quickly after a key press.
   if(this.creep>0&&!this.fresh){
    const q=this.creep,go=Math.min(1,dt/q);let left=0;
    for(const v of VALUES){const d=goal[v]-now[v],s=Math.abs(goal[v]-this.from[v])*go;now[v]+=Math.abs(d)<=s?d:Math.sign(d)*s;left+=Math.abs(goal[v]-now[v]);}
    if(left<1e-6)this.creep=0;
    this.push[0]+=now.gale*dt;this.push[1]+=dt*(.35+now.gale*7);return this;
   }
   const k=this.fresh?1:1-Math.exp(-dt/(this.rush>0?.9:9));this.fresh=false;this.rush-=dt;
   for(const v of VALUES)now[v]+=(goal[v]-now[v])*k;
   // Integrated wind paths: flakes and mist never jump when the wind changes.
   this.push[0]+=now.gale*dt;this.push[1]+=dt*(.35+now.gale*7);
   return this;
  }
 };
 try{const w=new URLSearchParams(location.search).get('wetter');if(STATES[w]){C.force(w,0,1e6);C.rush=0;}}catch{}
 return C;
})();
if(typeof window!=='undefined')window.Climate=Climate;
