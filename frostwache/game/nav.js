/* Foot positions, in the unscaled coordinates of yard.webp. The boundary
   includes clearance for shoulders at the cars and boots at the curbs. */
const nav = (() => {
  const outline = [
    [636,50],[842,50],[984,140],[1072,173],[1220,119],
    [1317,186],[1479,100],[1516,73],[1516,262],
    [1390,393],[1328,485],[1305,579],[1116,719],[1099,792],
    [1141,896],[1263,1000],[344,1000],[164,882],[141,813],
    [20,706],[20,601],[112,552],[133,583],[211,618],
    [415,511],[407,449],[382,432],[420,379],[515,323],
    [655,245],[660,196],[608,120]
  ];
  const edges = outline.map(([x,y],i) => {
    const [u,v] = outline[(i+1) % outline.length];
    const dx=u-x, dy=v-y;
    return {x,y,u,v,dx,dy,len2:dx*dx+dy*dy};
  });

  function inside(x,y) {
    let odd = false;
    for (const e of edges) {
      if ((e.y > y) !== (e.v > y) && x < e.x + e.dx*(y-e.y)/e.dy) odd=!odd;
    }
    return odd;
  }

  function move(actor,dx,dy) {
    // Limit step size so a dash cannot tunnel through a corner.
    const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/12));
    for (let i=0;i<steps;i++) {
      const x=actor.x+dx/steps, y=actor.y+dy/steps;
      if (inside(x,y)) {
        actor.x=x; actor.y=y;
        continue;
      }
      // Project onto the closest edge, preserving motion along it.
      let min=Infinity, wall, px, py;
      for (const e of edges) {
        const f=((x-e.x)*e.dx+(y-e.y)*e.dy)/e.len2;
        const t=Math.max(0,Math.min(1,f));
        const u=e.x+t*e.dx, v=e.y+t*e.dy;
        const d=(x-u)**2+(y-v)**2;
        if (d<min) { min=d; wall=e; px=u; py=v; }
      }
      // Tiny inward bias avoids unstable point classification on the edge.
      const k=.001/Math.sqrt(wall.len2);
      actor.x=px-wall.dy*k; actor.y=py+wall.dx*k;
      if (!inside(actor.x,actor.y)) {
        // At an acute corner both bordering walls constrain the movement.
        const j=edges.indexOf(wall);
        const adjacent=edges[(j+(px===wall.x && py===wall.y ? edges.length-1 : 1))%edges.length];
        const h=.001/Math.sqrt(adjacent.len2);
        actor.x-=adjacent.dy*h;
        actor.y+=adjacent.dx*h;
      }
    }
  }

  // Both ends are interior points. A street segment is clear if it never
  // crosses a wall. This also handles narrow lines of sight past the cars.
  function visible(a,b) {
    const dx=b.x-a.x,dy=b.y-a.y;
    for (const e of edges) {
      const den=dx*e.dy-dy*e.dx;
      if (!den) continue;
      const ex=e.x-a.x,ey=e.y-a.y;
      const u=(ex*dy-ey*dx)/den;
      if (u<0 || u>1) continue;
      const t=(ex*e.dy-ey*e.dx)/den;
      if (t>1e-8 && t<1-1e-8) return false;
    }
    return true;
  }
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const corners=[];
  for (let i=0;i<edges.length;i++) {
    const p=edges[(i+edges.length-1)%edges.length], q=edges[i];
    if (p.dx*q.dy-p.dy*q.dx>=0) continue;
    // Shift reflex corners into free space so walking past a waypoint by a
    // few pixels still leaves the next part of the route unobstructed.
    const h=12/Math.sqrt(p.len2), k=12/Math.sqrt(q.len2);
    corners.push({x:q.x-p.dy*h-q.dy*k,y:q.y+p.dx*h+q.dx*k});
  }
  const paths=corners.map(a=>corners.map(b=>visible(a,b)?dist(a,b):Infinity));
  const n=corners.length;
  for (let k=0;k<n;k++) for (let i=0;i<n;i++) for (let j=0;j<n;j++)
    paths[i][j]=Math.min(paths[i][j],paths[i][k]+paths[k][j]);

  // Cache all routes ending at the same target for the entire horde.
  let tx,ty;
  const costs=new Float64Array(n);
  function steer(actor,target) {
    let goal=target;
    if (!visible(actor,target)) {
      if (tx!==target.x || ty!==target.y) {
        tx=target.x; ty=target.y;
        costs.fill(Infinity);
        for (let j=0;j<n;j++) {
          const via=corners[j];
          if (!visible(via,target)) continue;
          const tail=dist(via,target);
          for (let i=0;i<n;i++) costs[i]=Math.min(costs[i],paths[i][j]+tail);
        }
      }
      let best=Infinity;
      for (let i=0;i<n;i++) {
        const c=corners[i], d=dist(actor,c);
        if (d<.001 || d+costs[i]>=best || !visible(actor,c)) continue;
        goal=c;
        best=d+costs[i];
      }
    }
    const length=dist(actor,goal)||1;
    return {x:(goal.x-actor.x)/length, y:(goal.y-actor.y)/length};
  }

  return {outline,inside,move,steer};
})();
