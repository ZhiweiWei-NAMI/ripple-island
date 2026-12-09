/* M2 candidate cosmetic layer; no room map, collision, progression or damage state here. */
(function boot(g,f){const x=f();if(typeof module==='object'&&module.exports)module.exports=x;else g.RippleSceneCues=x;})(globalThis,function(){
  'use strict';
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),lerp=(a,b,k)=>a+(b-a)*k;
  const TAU=Math.PI*2,unit=(a)=>a-Math.floor(a);
  const val=(x,d)=>Number.isFinite(x)?x:d;
  const rnd=(i,seed)=>unit(Math.sin(seed*.00117+i*127.081)*13758.5453);
  const pair=(v)=>Array.isArray(v)&&v.length===2&&v.every(Number.isFinite);
  function linkedPins(world){
    if(world?.schema!=='ripple.world-layout.v1'||!world.pins)throw Error('need world-layout lock');
    const p={};
    for(const [k,id] of Object.entries({sail:'dock-sail',fall:'waterfall-front',leaf:'leaves',pit:'boss-spawn'})){
      const xy=world.pins[id]?.xy;
      if(!pair(xy))throw Error('missing sidecar pin '+id);
      p[k]=[...xy];
    }
    return p;
  }
  function sample(world,snapshot){
    const hz=val(snapshot.fixedHz,world.world?.fixedHz||60);
    if(hz<=0)throw Error('cosmetic snapshot hz');
    const tick=Math.max(0,val(snapshot.simTick,0));
    const t=tick/hz,seed=world.acceptance?.seed??20261209, pins=linkedPins(world);
    const [dx,dy]=pins.sail, [wx,wy]=pins.fall, [lx,ly]=pins.leaf;
    const dockWind=0.49+.21*Math.sin(t*TAU/5.2)+.12*Math.sin(t*TAU/2.33);
    const mistWind=.31+.23*Math.sin(t*TAU/6.8+.62);
    const windLines=Array.from({length:7},(_,i)=>{
      const q=unit(t/(1.6+rnd(i,seed)*1.4)+rnd(i+41,seed));
      const x=dx-70+145*q, y=dy-29-i*6+rnd(i+151,seed)*7+3*Math.sin(q*Math.PI);
      return {x,y,len:11+15*dockWind,alpha:.12*Math.sin(q*Math.PI)};
    });
    const ribbons=Array.from({length:8},(_,i)=>{
      const q=unit(t*1.25+rnd(i+11,seed));
      return {x:wx-16+i*4.5+Math.sin(q*6+i)*.9,y:wy-58+q*68,
        len:9+q*7,alpha:.19+.26*Math.sin(q*Math.PI)};
    });
    const foam=Array.from({length:5},(_,i)=>{
      const q=unit(t*.9+i*.21);
      return {x:wx+Math.sin(i*2+.3)*4,y:wy+q*6,rx:5+q*24,ry:2+q*8,alpha:.46*(1-q)};
    });
    // An unopened cove remains closed to visual navigation. A revealed route comes from the game.
    const gameFlags=snapshot.flags||{};
    const cleared=gameFlags.leaves===true;
    const leaves=Array.from({length:cleared?3:9},(_,i)=>{
      const q=unit(t/(3+rnd(i+51,seed)*1.2)+rnd(i+53,seed));
      return {x:lx+rnd(i+52,seed)*43-20+q*37*mistWind,y:ly+rnd(i+54,seed)*30-18-13*q,
        spin:-1.3+2*q+rnd(i+55,seed),alpha:.56*Math.sin(q*Math.PI)};
    });
    const events=[],zone=world.encounter?.zone;
    const level='arena', arena=snapshot.activeEncounter;
    // Only the state machine can create an effect, permit local visibility or change the epoch.
    if(zone&&arena?.active===true&&snapshot.region===level&&Number.isFinite(arena.epoch)){
      for(const e of snapshot.events||[]){
        if(!e||e.epoch!==arena.epoch||!pair(e.xy)||!Number.isFinite(e.startTick)||
           !Number.isFinite(e.durationTicks)||e.durationTicks<=0||!['tell','impact','column-crack'].includes(e.type))continue;
        const [x,y]=e.xy;
        if(x<zone[0]||x>zone[2]||y<zone[1]||y>zone[3])continue;
        const p=(tick-e.startTick)/e.durationTicks;
        if(p<0||p>=1)continue;
        const r=clamp(val(e.radius,0),0,world.encounter.groundEffectRadiusMax);
        if(!r)continue;
        events.push({type:e.type,x,y,p,r,rx:e.type==='impact'?lerp(.18,1,p)*r:r,clip:[...zone],
          alpha:e.type==='impact'?.52*(1-p):e.type==='tell'?.28+.29*p:.73*(1-p)});
      }
    }
    return {tick,t,pins,windLines,ribbons,foam,leaves,events,dockWind,mistWind,
      coveHint:gameFlags.coveRevealed===true,clearLeaves:cleared};
  }
  function draw(ctx,frame,pass='back'){
    ctx.save();
    ctx.lineCap='round';
    const line=(a,b,col,w=1)=>{ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.strokeStyle=col;ctx.lineWidth=w;ctx.stroke()};
    if(pass==='back'){
      for(const v of frame.windLines){ctx.globalAlpha=v.alpha;line([v.x,v.y],[v.x+v.len,v.y-1],'#fff4cd',1.5);}
      for(const o of frame.leaves){ctx.globalAlpha=o.alpha;ctx.save();ctx.translate(o.x,o.y);ctx.rotate(o.spin);ctx.fillStyle='#d5a05f';ctx.beginPath();ctx.moveTo(-4,0);ctx.quadraticCurveTo(0,-5,5,0);ctx.quadraticCurveTo(1,4,-4,0);ctx.fill();ctx.restore()}
      for(const e of frame.events){ctx.save();ctx.beginPath();ctx.rect(e.clip[0],e.clip[1],e.clip[2]-e.clip[0],e.clip[3]-e.clip[1]);ctx.clip();
        ctx.globalAlpha=e.alpha;ctx.strokeStyle=e.type==='tell'?'#c26743':'#f4d59a';ctx.lineWidth=2;
        if(e.type==='tell')ctx.setLineDash([7,5]); ctx.beginPath();ctx.ellipse(e.x,e.y,e.rx,e.rx*.78,0,0,TAU);ctx.stroke();
        if(e.type==='tell'){ctx.setLineDash([]);ctx.beginPath();ctx.ellipse(e.x,e.y,e.rx*e.p,e.rx*.78*e.p,0,0,TAU);ctx.stroke()}
        if(e.type==='column-crack')for(let i=0;i<5;i++){const a=i*TAU/5;line([e.x,e.y],[e.x+Math.cos(a)*e.r*.5,e.y+Math.sin(a)*e.r*.5],'#fff1c7',2);}
        ctx.restore();}
    }else if(pass==='front'){
      // Call after actors only for the designated waterfall-front occluder band.
      for(const b of frame.ribbons){ctx.globalAlpha=b.alpha;line([b.x,b.y],[b.x-1,b.y+b.len],'#e4f7e5',3.2)}
      for(const f of frame.foam){ctx.globalAlpha=f.alpha;ctx.strokeStyle='#edfcf1';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(f.x,f.y,f.rx,f.ry,0,0,TAU);ctx.stroke()}
      if(frame.coveHint){const [x,y]=frame.pins.fall;ctx.globalAlpha=.36+.18*Math.sin(frame.t*2);line([x-13,y-10],[x-6,y-14],'#fff0b5',3);}
    }
    ctx.restore();
  }
  return Object.freeze({linkedPins,sample,draw});
});
