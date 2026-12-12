/* Synthetic response plots. Normalized u and v denote current and distance. */
window.createSprayPlot = function createSprayPlot(container, onPick, onProbe) {
  const canvas = document.createElement('canvas');
  const base = document.createElement('canvas');
  const ctx = canvas.getContext('2d'), pen = base.getContext('2d');
  canvas.style.cssText = 'display:block;width:100%;height:100%;position:absolute;inset:0';
  canvas.setAttribute('role', 'img');
  container.append(canvas);

  const ink = '#28465a', grid = '#c6d9e3', accent = '#0e3045';
  const clamp = (a, l = 0, h = 1) => Math.max(l, Math.min(h, a));
  const ramp = colors => Array.from({length: 256}, (_, i) => {
    const v = i / 255 * (colors.length - 1), k = Math.min(colors.length - 2, Math.floor(v));
    const endpoints = colors.slice(k, k + 2).map(c => parseInt(c, 16));
    return [16, 8, 0].map(shift => {
      const [a, b] = endpoints.map(n => n >> shift & 255);
      return Math.round(a + (b - a) * (v - k));
    });
  });
  const palettes = [
    ramp(['214283','246bac','198db6','24baba','80d8bd','f0e59b','ffb65f','ef723f','cd4028']),
    ramp(['232d74','21519c','186fa9','158db6','0ca9ad','41c29c','98d881','f9e66b'])
  ];
  const angle = () => ({az:37, el:36});
  let state, W, H, dpr, small, font, three, cam = angle(), bounds;
  let project, pick, hover, drag, frame, surface, key, destroyed = false;
  const N = 60;
  function sample(u, v) {
    const [, gas, h, , feed] = state.values;
    return state.simulate([300 + 400*u, gas, h, 80 + 100*v, feed])[state.metric];
  }
  function prepare() {
    let lo = Infinity, hi = -Infinity;
    surface = Array.from({length:N+1}, (_, i) => Array.from({length:N+1}, (_, j) => {
      const z = sample(i/N, j/N);
      lo = Math.min(lo, z); hi = Math.max(hi, z);
      return z;
    }));
    const target = Math.max(1, (hi-lo)/7);
    const mag = 10 ** Math.floor(Math.log10(target));
    const step = mag * [1, 2, 2.5, 5, 10].find(x => x * mag >= target);
    const min = Math.floor(lo/step)*step, max = Math.max(min+step,Math.ceil(hi/step)*step);
    const levels = Array.from({length:Math.round((max-min)/step)+1}, (_, i) => min+i*step);
    bounds = {min, max, levels, norm:z => (z-min)/(max-min)};
  }
  function line(c, points, color, width=1, dash=[]) {
    c.beginPath(); c.moveTo(...points[0]);
    for (let i=1; i<points.length; i++) c.lineTo(...points[i]);
    c.strokeStyle=color; c.lineWidth=width; c.setLineDash(dash); c.stroke();
  }
  function poly(points, fill, edge=grid, width=1) {
    pen.beginPath(); pen.moveTo(...points[0]);
    for (let i=1; i<points.length; i++) pen.lineTo(...points[i]);
    pen.closePath(); pen.fillStyle=fill; pen.fill();
    pen.lineWidth=width; pen.strokeStyle=edge; pen.stroke();
  }
  function text(label, x, y, align='center', bold=false, rotation=0) {
    pen.save(); pen.translate(x,y); pen.rotate(rotation);
    pen.textAlign=align; pen.textBaseline='middle'; pen.fillStyle=ink;
    pen.font=(bold ? '600 ' : '500 ')+font+'px system-ui,"Microsoft YaHei",sans-serif';
    pen.fillText(label,0,0); pen.restore();
  }
  function legend(x, y, h, left) {
    const grad=pen.createLinearGradient(0,y+h,0,y);
    palettes[state.metric].forEach((rgb,i) => grad.addColorStop(i/255,'rgb('+rgb+')'));
    const w=small?9:12, dir=left?-1:1, start=left?x:x+w, align=left?'right':'left';
    pen.fillStyle=grad; pen.fillRect(x,y,w,h);
    text(state.metric?'m/s':'°C',left?x+w:x,y-15,align,true);
    const {levels,norm}=bounds, count=levels.length-1;
    const stride=Math.max(1,Math.ceil(count*(font+7)/h));
    levels.forEach((z,i)=>{
      if(i!==0 && i!==count && (i%stride || count-i<stride)) return;
      const yy=y+(1-norm(z))*h;
      line(pen,[[start,yy],[start+dir*4,yy]],ink);
      text(z,start+dir*7,yy,align);
    });
  }
  const names=()=>state.en?['Current (A)','Stand-off (mm)']:['电流 (A)','喷距 (mm)'];

  function drawMap() {
    const l=small?51:68, t=26, w=W-l-(small?62:82), h=H-t-(small?51:57);
    const {norm,levels}=bounds, palette=palettes[state.metric];
    project=(u,v)=>[l+u*w,t+(1-v)*h];
    pick=(x,y)=>[(x-l)/w,1-(y-t)/h];
    // Canvas interpolation smooths this dense regularly sampled scalar field.
    const tile=document.createElement('canvas');
    tile.width=tile.height=N+1;
    const c=tile.getContext('2d'), image=c.createImageData(N+1,N+1);
    for(let i=0;i<=N;i++) for(let j=0;j<=N;j++) {
      const rgb=palette[Math.round(255*clamp(norm(surface[i][j])))];
      image.data.set([...rgb,255],4*((N-j)*(N+1)+i));
    }
    c.putImageData(image,0,0);
    pen.drawImage(tile,.5,.5,N,N,l,t,w,h);
    const nt=small?2:4;
    for(let i=0;i<=nt;i++) {
      const u=i/nt;
      line(pen,[project(u,0),project(u,1)],'#ffffff65',1,[3,4]);
      text(300+400*u,l+u*w,t+h+15);
    }
    for(let i=0;i<=5;i++){
      line(pen,[project(0,i/5),project(1,i/5)],'#ffffff65',1,[3,4]);
      text(80+i*20,l-8,t+h*(1-i/5),'right');
    }
    // Marching squares. Sample a label location away from edges and other labels.
    const labels=[];
    for(const [n,z] of levels.entries()){
      let best, score=Infinity;
      pen.beginPath();
      for(let i=0;i<N;i++) for(let j=0;j<N;j++) {
        const a=surface[i][j],b=surface[i+1][j],c=surface[i+1][j+1],d=surface[i][j+1];
        if(z<Math.min(a,b,c,d) || z>=Math.max(a,b,c,d)) continue;
        const cuts=[];
        if((a>z)!==(b>z)) cuts.push([(z-a)/(b-a),0]);
        if((b>z)!==(c>z)) cuts.push([1,(z-b)/(c-b)]);
        if((d>z)!==(c>z)) cuts.push([(z-d)/(c-d),1]);
        if((a>z)!==(d>z)) cuts.push([0,(z-a)/(d-a)]);
        if(cuts.length===4 && ((a+b+c+d)/4>z)!==(a>z)) cuts.unshift(cuts.pop());
        const pts=cuts.map(([u,v])=>project((i+u)/N,(j+v)/N));
        for(let k=0;k<pts.length;k+=2){
          const [x,y]=pts[k];
          pen.moveTo(x,y); pen.lineTo(...pts[k+1]);
          if(x<l+26 || x>l+w-26 || y<t+14 || y>t+h-14 ||
             labels.some(p=>Math.abs(p[0]-x)<50 && Math.abs(p[1]-y)<26)) continue;
          const dist=Math.hypot(x-l-w*(n%2?.36:.64),y-t-h*.5);
          if(dist<score){best=[x,y,z];score=dist;}
        }
      }
      pen.setLineDash([]); pen.strokeStyle='#12375094'; pen.lineWidth=1.1; pen.stroke();
      if(best) labels.push(best);
    }
    for(const [x,y,z] of labels){
      const lw=String(z).length*font*.65+8;
      pen.fillStyle='#fffffff2';pen.beginPath();pen.roundRect(x-lw/2,y-font*.8,lw,font*1.6,4);pen.fill();
      text(z,x,y,'center',true);
    }
    text(names()[0],l+w/2,H-10,'center',true);
    text(names()[1],small?10:15,t+h/2,'center',true,-Math.PI/2);
    legend(l+w+(small?11:19),t,h,false);
  }

  function drawMesh() {
    const a=cam.az*Math.PI/180, p=cam.el*Math.PI/180;
    const A=Math.cos(a), B=Math.sin(a), C=Math.sin(p), D=.78*Math.cos(p);
    const l=small?59:78, t=24, w=W-l-(small?14:28), h=H-t-(small?55:64);
    const {norm}=bounds, palette=palettes[state.metric];
    const box=(u,v,z=0)=>[l+w*(A*u+B*v)/(A+B), t+h*(1-(C*(B*u+A*(1-v))+D*z)/(C*(A+B)+D))];
    project=(u,v)=>box(u,v,norm(sample(u,v)));
    const far=box(1,0),left=box(0,0),right=box(1,1),front=box(0,1);
    const top=box(0,0,1),back=box(1,0,1);
    poly([far,left,front,right],'#eef5f9');
    poly([far,left,top,back],'#f3f8fa');
    poly([far,right,box(1,1,1),back],'#e8f1f6');
    for(let i=1;i<5;i++){
      const q=i/5;
      line(pen,[box(q,0,1),box(q,0),box(q,1)],grid);
      line(pen,[box(1,q,1),box(1,q),box(0,q)],grid);
      line(pen,[box(0,0,q),box(1,0,q),box(1,1,q)],grid);
    }
    const mesh=surface.map((row,i)=>row.map((z,j)=>box(i/N,j/N,norm(z))));
    // Paint from the far corner toward the viewer.
    for(let i=N-1;i>=0;i--) for(let j=0;j<N;j++){
      const z=(surface[i][j]+surface[i+1][j]+surface[i][j+1]+surface[i+1][j+1])/4;
      const color='rgb('+palette[Math.round(255*clamp(norm(z)))]+')';
      poly([mesh[i][j],mesh[i+1][j],mesh[i+1][j+1],mesh[i][j+1]],color,color,1.15);
    }
    const step=small?5:3;
    for(let i=0;i<=N;i+=step){
      const color=(i===0||i===N)?'#183e5d99':'#ffffff95';
      line(pen,mesh[i],color); line(pen,mesh.map(row=>row[i]),color);
    }
    function edge(to, side, title, ticks, value) {
      const dx=to[0]-front[0], dy=to[1]-front[1];
      line(pen,[front,to],'#738fa4',1.2);
      for(let k=0;k<=ticks;k++) {
        const x=front[0]+dx*k/ticks, y=front[1]+dy*k/ticks;
        line(pen,[[x,y],[x+3*side,y+5]],ink);
        text(value(k/ticks),x+(k===0?(small?17:20):2)*side,y+16);
      }
      text(title,front[0]+dx*.5+side*8,front[1]+dy*.5+(small?35:41),'center',true,Math.atan(dy/dx));
    }
    edge(right,1,names()[0],small?2:4,x=>300+400*x);
    edge(left,-1,names()[1],small?2:5,x=>180-100*x);
    legend(l-(small?16:23),top[1],left[1]-top[1],true);
    // Orthographic x is independent of height. Along the corresponding ray
    // the two demo surfaces increase in depth, so a scalar bisection suffices.
    pick=(x,y)=>{
      const k=(x-l)*(A+B)/w;
      let lo=Math.max(0,(k-B)/A), hi=Math.min(1,k/A);
      const ray=u=>(k-A*u)/B;
      if(hi<lo || y>project(lo,ray(lo))[1]+2 || y<project(hi,ray(hi))[1]-2) return null;
      for(let n=0;n<15;n++){
        const u=(lo+hi)/2;
        if(project(u,ray(u))[1]>y) lo=u; else hi=u;
      }
      return [lo,ray(lo)];
    };
    project.floor=box;
  }

  function show() {
    ctx.setTransform(1,0,0,1,0,0); ctx.drawImage(base,0,0);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    function mark(current,distance,probe) {
      const u=(current-300)/400, v=(distance-80)/100;
      const pos=project(u,v), color=probe?'#16375599':accent;
      const guide=path=>line(ctx,path,color,probe?1:1.4,[4,4]);
      if(three){
        const foot=project.floor(u,v);
        guide([project.floor(u,1),foot,project.floor(0,v)]);guide([foot,pos]);
      } else {
        guide([project(0,v),project(1,v)]); guide([project(u,0),project(u,1)]);
      }
      ctx.beginPath(); ctx.arc(...pos,probe?4:7,0,Math.PI*2);
      ctx.setLineDash([]);ctx.strokeStyle='#fff';ctx.lineWidth=probe?1.5:2.5;
      ctx.fillStyle=accent;ctx.shadowBlur=5;ctx.shadowColor='#16344b88';
      ctx.fill();ctx.stroke();ctx.shadowBlur=0;
    }
    if(hover) mark(...hover,true);
    mark(state.values[0],state.values[3],false);
  }
  function paint() {
    if(!state || destroyed) return;
    W=container.clientWidth; H=container.clientHeight;
    if(!W || !H) return;
    dpr=Math.min(window.devicePixelRatio||1,3);
    small=W<490; font=small?11:W<740?12:13;
    three=state.dim===3;
    const now=[W,H,dpr,state.en,three,cam.az,cam.el,state.metric,state.values[1],state.values[2],state.values[4]].join('/');
    if(now!==key){
      key=now;
      for(const c of [canvas,base]){c.width=Math.round(W*dpr);c.height=Math.round(H*dpr);}
      pen.setTransform(dpr,0,0,dpr,0,0);
      pen.fillStyle='#fbfdfe'; pen.fillRect(0,0,W,H);
      canvas.style.cursor=three?'grab':'crosshair';
      canvas.style.touchAction=three?'none':'pan-y';
      canvas.setAttribute('aria-label',names().join(' × ')+' · '+(state.metric?'m/s':'°C'));
      prepare();
      if(three) drawMesh(); else drawMap();
    }
    show();
  }
  function point(e) {
    const r=canvas.getBoundingClientRect();
    const p=pick?.((e.clientX-r.left)*W/r.width,(e.clientY-r.top)*H/r.height);
    if(!p || p.some(x=>x < -1e-6 || x>1.000001)) return null;
    return [300+10*Math.round(40*clamp(p[0])),80+5*Math.round(20*clamp(p[1]))];
  }
  function probe(p){
    if(String(p)===String(hover)) return;
    hover=p;
    if(p) onProbe(...p); else onProbe(null);
    if(project) show();
  }
  canvas.onpointerdown=e=>{
    if(!e.isPrimary || e.button!==0) return;
    canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,...cam};
  };
  canvas.onpointermove=e=>{
    if(!e.isPrimary) return;
    if(drag){
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(Math.hypot(dx,dy)>4) drag.moved=true;
      if(three && drag.moved){
        probe(null);
        cam={az:clamp(drag.az+dx*.24,23,64),el:clamp(drag.el-dy*.25,23,60)};
        cancelAnimationFrame(frame);
        frame=requestAnimationFrame(()=>{paint();if(drag) canvas.style.cursor='grabbing';});
        return;
      }
    }
    probe(point(e));
  };
  canvas.onpointerup=e=>{
    if(!drag || !e.isPrimary) return;
    const p=!drag.moved && point(e);
    drag=null;probe(null);
    canvas.style.cursor=three?'grab':'crosshair';
    if(p) onPick(...p);
  };
  canvas.onpointercancel=()=>{drag=null;probe(null);canvas.style.cursor=three?'grab':'crosshair';};
  canvas.onpointerleave=()=>{if(!drag) probe(null);};
  const observer=new ResizeObserver(paint);
  observer.observe(container);
  return {
    update(next){state=next;hover=null;paint();},
    resetView(){cam=angle();drag=null;hover=null;paint();},
    destroy(){destroyed=true;observer.disconnect();cancelAnimationFrame(frame);canvas.remove();}
  };
};
