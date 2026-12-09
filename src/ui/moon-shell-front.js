/* Moon Shell presentation only. Composition over the audited Morning Moss camera/depth API.
 * No handlers for movement, travel, combat, gate mutation, tide timers or save keys.
 */
(function(host){
  'use strict';
  const ID='moon-shell',TIDE={high:'涨潮',low:'低潮',rising:'潮涨中',falling:'潮退中',unknown:'潮位未同步'};
  const tint={paper:'#f4d893',deep:'#294c50',dry:'#f4e8a9',darkGold:'#9c7146',amber:'#efad76',tide:'#7dc8c3',white:'#fff6d1'};
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const tlerp=(x,y,t)=>x+(y-x)*t;
  const PI=Math.PI, FULL=PI*2;
  const val=(x,y)=>Number.isFinite(x)?x:y;
  const wrect=(v,x,y,p=35)=>x>=v.left-p&&x<=v.right+p&&y>=v.top-p&&y<=v.bottom+p;
  const metric=(dy,s)=>(dy/s);
  const chain=(c,p)=>{c.beginPath();p.forEach(([x,y],j)=>j?c.lineTo(x,y):c.moveTo(x,y))};
  const line=(c,p,col,w=1)=>{chain(c,p);c.strokeStyle=col;c.lineWidth=w;c.stroke()};
  const fill=(c,p,col,edge,w=1)=>{chain(c,p);c.closePath();c.fillStyle=col;c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=w;c.stroke()}};
  const el=(c,x,y,a,b,col,edge,w=1)=>{c.beginPath();c.ellipse(x,y,a,b,0,0,FULL);c.fillStyle=col;c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=w;c.stroke()}};
  function rrect(c,x,y,w,h,r){
    r=Math.min(r,w*.5,h*.5);c.beginPath();
    c.moveTo(x+r,y);c.lineTo(x+w-r,y);c.quadraticCurveTo(x+w,y,x+w,y+r);
    c.lineTo(x+w,y+h-r);c.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
    c.lineTo(x+r,y+h);c.quadraticCurveTo(x,y+h,x,y+h-r);c.lineTo(x,y+r);
    c.quadraticCurveTo(x,y,x+r,y);c.closePath();
  }
  function maker(w,h){
    if(typeof OffscreenCanvas==='function')return new OffscreenCanvas(w,h);
    if(!host.document)return null;
    const v=host.document.createElement('canvas');v.width=w;v.height=h;return v;
  }
  function moonTide(state){
    const t=state?.tide;
    // On absent/unknown runtime data fail closed rather than invent a low tide.
    const phase=t&&Object.hasOwn(TIDE,t.phase)?t.phase:'unknown';
    const egress=t?.egress===true;
    const physicalOpen=(t?.open??t?.branchOpen)===true;
    const open=phase==='low'&&physicalOpen&&!egress;
    const rem0=t?.remainingSec??t?.remaining;
    const rem=Number.isFinite(rem0)&&rem0>=0?Math.ceil(rem0):null;
    return {phase,open,physicalOpen,egress,level:clamp(val(t?.level??t?.blend,phase==='low'?.18:phase==='unknown'?.5:.85),0,1),
      remaining:rem,area:t?.area||null,inPocket:t?.inside===true||state?.region==='tide-hide'||state?.region==='low-tide-pocket',
      onExit:t?.canExit===true||egress,closedHint:phase==='unknown'?'潮位未同步 · 旱路可走':
      phase==='low'?'低潮 · 浅滩支路尚未开放':phase==='rising'?'潮涨中 · 回到旱岸':
      phase==='falling'?'潮退中 · 旱路可走':'涨潮 · 浅滩封闭，旱路可走'};
  }
  function moonTideText(state){
    const q=moonTide(state);
    return q.egress?'回潮 · 仅可沿原岸撤出':q.open?'低潮 · 浅滩支路开放':q.closedHint;
  }
  function makeSharedInput(map){
    // Shared factory keeps Moss-specific chrome labels. Feed its compatibility
    // shape, but never use its Moss route/minimap/hints or copy that source.
    const r=map.regions;
    return {...map,regions:{
      dock:r.market,grove:r['tide-maze'],mist:r['echo-cave'],arena:r.duel,cove:r.secret
    },corridors:[],pins:{...map.pins,'dock-spawn':map.pins.dock}};
  }
  function statusBadge(opt,mini){
    const d=mini?.ownerDocument||opt.hud?.ownerDocument||host.document;
    if(opt.tideLabel)return opt.tideLabel;
    const hud=opt.hud||(mini?.closest('#hud'));
    if(!d||!hud)return null;
    let s=hud.querySelector('[data-ripple-moon-tide]');
    if(s)return s;
    s=d.createElement('aside');s.setAttribute('data-ripple-moon-tide','');
    s.setAttribute('role','status');s.setAttribute('aria-live','polite');s.hidden=true;
    s.style.cssText='position:absolute;top:max(74px, calc(13vh + 13px));right:0;z-index:1;'+
      'pointer-events:none;padding:4px 7px;border-radius:9px 3px 9px 4px;border:1px solid #f5d88f;'+
      'background:#214951dd;color:#fff2c8;font:700 clamp(10px,1.75vh,13px)/1.15 system-ui,sans-serif;'+
      'letter-spacing:.04em;text-shadow:none;white-space:nowrap;box-shadow:0 2px 3px #17394466';
    hud.append(s);return s;
  }
  function createMoonShellFront(map,opt={}){
    if(map?.id!==ID||map?.world.width!==1780||map?.world.height!==1300||!map.pins?.['wet-pocket'])
      throw new TypeError('Expected locked Moon Shell 1780×1300 layout');
    const shared=(opt.sharedFactory||host.createM2Front);
    if(typeof shared!=='function')throw new TypeError('Load shared m2-front.js before moon-shell-front.js');
    const base=shared(makeSharedInput(map),{canvas:opt.canvas,seaColor:opt.seaColor||'#4b99a4',oceanTexture:opt.oceanTexture===true});
    const s=map.world.yScale,R=map.regions,W=map.world.width,H=map.world.height;
    const g=map.encounter.onlyGate.center,zone=map.encounter.zone,portal=map.encounter.onlyGate.segment;
    const pin=map.pins['wet-pocket'].xy,fold=map.pins['folded-back-stairs'].xy,drawCache=new Map();
    const mini=opt.mapCanvas,mc=mini?.getContext('2d');
    const badge=statusBadge(opt,mini);
    if(mini){mini.style.objectFit='contain';mini.setAttribute('aria-hidden','true')}
    let lastMapKey='',lastMapDraw='',lastMapT=-99,lastText='',lastStatus='',badgeWasHidden=false;
    const NAV=map.corridors.flatMap(e=>[[e.mouthA,e.a,e.b,1],[e.mouthB,e.b,e.a,-1]].map(([p,src,dst,sg])=>{
      let n=Infinity,dx=1,dy=0;
      for(let j=0;j<e.points.length-1;j++){
        const a=e.points[j],b=e.points[j+1],x=b[0]-a[0],y=metric(b[1]-a[1],s);
        const rr=x*x+y*y;if(!rr)continue;
        const t=clamp(((p[0]-a[0])*x+metric(p[1]-a[1],s)*y)/rr,0,1);
        const r=Math.hypot(p[0]-a[0]-t*x,metric(p[1]-a[1],s)-t*y);
        if(r<n){n=r;const z=Math.sqrt(rr)*sg;dx=x/z;dy=y*s/z}
      }
      return {id:e.id+':'+src,region:src,target:dst,name:e.name,type:e.type,at:p.slice(),dx,dy,
        post:[p[0]-dy/s*24*sg-dx*9,p[1]+dx*s*24*sg-dy*9]};
    }));
    const secretSeen=state=>state?.secretFound===true||state?.secretSeen===true||state?.foldOpened===true||state?.secretOpened===true;
    const show=(x,state)=>{
      if(x.type==='secret-spur')return secretSeen(state);
      if(x.type==='tide-spur'){
        const q=moonTide(state);
        // An egress-only lane only points out from the wet area. Never show a green entry cue.
        return q.open||q.egress&&x.region==='tide-hide';
      }
      return true;
    };
    function branchPin(state){
      const a=moonTide(state).area, q=a?.entrance||a?.mouth||a?.mark||map.tide?.area?.entrance||map.tide?.mouth||map.corridors.find(e=>e.type==='tide-spur')?.mouthA;
      return Array.isArray(q)&&q.length===2&&q.every(Number.isFinite)?q:pin;
    }
    const d=(x,y,[a,b])=>Math.hypot(x-a,metric(y-b,s));
    const within=(state,r)=>state.x>=r[0]&&state.x<=r[2]&&state.y>=r[1]&&state.y<=r[3];
    const areaShape=(q)=>{
      if(!q||!Array.isArray(q.polygon)||q.polygon.length<3||q.polygon.length>64)return null;
      const p=q.polygon;
      if(!p.every(x=>Array.isArray(x)&&Number.isFinite(x[0])&&Number.isFinite(x[1])&&x[0]>=0&&x[0]<=W&&x[1]>=0&&x[1]<=H))return null;
      return p;
    };
    function nearest(state,range=125){
      return NAV.filter(n=>show(n,state) && n.region!=='duel' && n.region!=='secret').map(n=>({n,r:d(state.x,state.y,n.at)}))
        .filter(x=>x.r<=range).sort((a,b)=>a.r-b.r);
    }
    function hintFor(state,interaction=''){
      if(interaction||state.mode!=='play')return interaction;
      const t=moonTide(state),x=state.x,y=state.y;
      if(state.region==='secret')return '贝背支路 · 沿折纸梯原路返回';
      if(within(state,zone))return d(x,y,g)<108?'场内 · 可从西门沿原路撤回':'';
      if(x<zone[0]&&d(x,y,g)<146)return state.bossCleared?'拍浪浅滩已清理 · 西门仍可原路进出':'拍浪浅滩是支路 · 进门才开战，西门可撤';
      if(t.inPocket)return t.open?'浅滩支路 · 原路回潮上堤':'回潮 · 原路先回旱岸';
      const one=nearest(state)[0],rs=one?.r??Infinity,td=Math.min(d(x,y,pin),d(x,y,branchPin(state)));
      if(td<100&&td<rs+4)return moonTideText(state);
      if(!one)return '';
      const n=one.n;
      if(n.type==='tide-spur')return moonTideText(state);
      if(n.type==='arena-spur')return '支路 '+R.duel.name+' · 不拦干路';
      if(n.type==='field-combat-spur')return state.fieldCleared?'外礁已探索 · 仍可沿高径绕过':'外礁可选挑战 · 沿高径可绕过';
      if(n.type==='secret-spur')return '选做 · 贝背折纸梯';
      return '旱路 · '+n.name+' → '+(n.target==='shell-terrace'?'巨贝拱廊':R[n.target].name);
    }
    const arrow=(c,x,y,nx,ny,color='#f8ebb5',z=7)=>{
      const l=Math.hypot(nx,ny)||1;nx/=l;ny/=l;
      const q=[ [x-z*nx-z*.60*ny,y-z*ny+z*.60*nx],[x+z*.45*nx,y+z*.45*ny],[x-z*nx+z*.60*ny,y-z*ny-z*.60*nx] ];
      line(c,q,'#574e37',3.6);line(c,q,color,1.55);
    };
    function shape(c,x,y,k,col,scale=1){
      if(k==='boss')fill(c,[[x,y-7*scale],[x+7*scale,y+5*scale],[x-7*scale,y+5*scale]],col,'#fff2bc');
      else if(k==='field')fill(c,[[x,y-5.5*scale],[x+5.5*scale,y],[x,y+5.5*scale],[x-5.5*scale,y]],col,'#fff2bc');
      else if(k==='tide'){
        c.lineCap='round';line(c,[[x-6*scale,y+2*scale],[x-3*scale,y-2*scale],[x,y],[x+3*scale,y-2*scale],[x+6*scale,y]],col,2.3*scale);
      }else el(c,x,y,5.2*scale,4.4*scale,col,'#fff2bc',1.0);
    }
    function sign(c,sn,state,v){
      const [x,y]=sn.at;if(!wrect(v,x,y))return;
      if(!show(sn,state)||sn.region==='duel'&&!within(state,zone))return;
      const [px,py]=sn.post,kind=sn.type==='arena-spur'?'boss':sn.type==='field-combat-spur'?'field':sn.type==='tide-spur'?'tide':'road';
      const a=kind==='road'?tint.dry:kind==='boss'?tint.amber:kind==='tide'?tint.tide:'#c38eac';
      c.save(); c.lineCap='round';c.lineJoin='round';
      c.globalAlpha=d(state.x,state.y,sn.at)<148?1:.74;
      el(c,x,y,15.9,8.4,'#414b4048');
      for(const r of [-3,6.8])arrow(c,x+sn.dx*r,y+sn.dy*r,sn.dx,sn.dy,a,6.7);
      el(c,px,py+2,8,4,'#54423768');line(c,[[px+1,py+2],[px,py-13]],'#79543d',3.0);
      line(c,[[px-.4,py],[px-1,py-13]],'#e3bc82',.9);shape(c,px,py-17,kind,a);
      c.restore();
    }
    const dryHoles=(()=>{
      if(typeof Path2D!=='function')return [];
      const out=[],box=(x0,y0,x1,y1)=>[x0,y0,x1,y1],outer=()=>{const p=new Path2D();p.rect(-2,-2,W+4,H+4);return p;};
      for(const [id,r] of Object.entries(R)){
        if(id==='tide-hide')continue;const pad=r.walkPad,p=outer();
        if(pad.shape==='rect'){const [x,y,z,v]=pad.bounds;p.rect(x,y,z-x,v-y);out.push({p,rect:pad.bounds});}
        else{const [x,y]=r.anchor,n=pad.radius;p.ellipse(x,y,n,n*s,0,0,FULL);out.push({p,rect:box(x-n,y-n*s,x+n,y+n*s)});}
      }
      // Every capsule subtracts independently; overlapping shoulders cannot cancel out
      // a keep-dry cut-out as they could in one combined even/odd path.
      for(const e of map.corridors){
        if(e.type==='tide-spur'||e.type==='secret-spur')continue;
        for(let j=1;j<e.points.length;j++){
          const a=e.points[j-1],b=e.points[j],r=e.width*.5,ang=Math.atan2((b[1]-a[1])/s,b[0]-a[0]);
          if(a[0]===b[0]&&a[1]===b[1])continue;
          const p=outer(),slope=[[a,ang+PI/2],[b,ang-PI/2]];let first=true;
          for(const [xy,head] of slope)for(let k=0;k<=10;k++){
            const th=head+k*PI/10,x=xy[0]+r*Math.cos(th),y=xy[1]+r*s*Math.sin(th);
            if(first){p.moveTo(x,y);first=false}else p.lineTo(x,y);
          }
          p.closePath();
          out.push({p,rect:box(Math.min(a[0],b[0])-r,Math.min(a[1],b[1])-r*s,Math.max(a[0],b[0])+r,Math.max(a[1],b[1])+r*s)});
        }
      }
      return out;
    })();
    function tideAtGround(c,state,v,t=0){
      const q=moonTide(state),area=opt.externalTidePaint||state.externalTidePaint?null:areaShape(q.area||map.tide?.area);
      c.save();try{
        if(area){
          chain(c,area);c.closePath();c.clip();
          const xs=area.map(p=>p[0]),ys=area.map(p=>p[1]);
          const x0=Math.min(...xs),y0=Math.min(...ys),x1=Math.max(...xs),y1=Math.max(...ys);
          if(x0<=v.right&&x1>=v.left&&y0<=v.bottom&&y1>=v.top){
            for(const {p,rect:b} of dryHoles)if(x0<=b[2]&&x1>=b[0]&&y0<=b[3]&&y1>=b[1])c.clip(p,'evenodd');
            c.fillStyle=q.open?'#dfb97969':q.egress?'#6fa7a069':`rgba(66,156,171,${.26+q.level*.31})`;
            c.fillRect(x0,y0,x1-x0,y1-y0);
            // Marks strictly clipped to actual authored wet footprint, never to route bounding boxes.
            c.lineCap='round';
            if(!q.open){
              for(let y=y0+9;y<y1;y+=13)for(let x=x0+7;x<x1;x+=21){
                c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+6,y-3+2*Math.sin(t+y*0.07),x+13,y);
                c.strokeStyle='#cceee47c';c.lineWidth=1.35;c.stroke();
              }
            }
          }
        }
      }finally{c.restore()}
      const [x,y]=branchPin(state);
      if(!wrect(v,x,y,35))return;
      c.save();c.lineCap='round';c.lineJoin='round';
      el(c,x+14,y+4,10,4,'#58523c45');
      line(c,[[x+14,y+4],[x+14,y-19]],'#785845',3.1);
      const col=q.open?tint.paper:tint.tide;
      fill(c,[[x+2,y-30],[x+25,y-31],[x+29,y-21],[x+26,y-12],[x+2,y-11],[x-1,y-21]],'#3d695e','#f9e6aa',1.25);
      shape(c,x+14,y-21,q.open?'road':'tide',col);
      c.restore();
    }
    function gateDraw(c,state,v){
      if(!wrect(v,g[0],g[1],195))return;
      const [x,y0]=portal[0],y1=portal[1][1];
      const col=state.bossCleared?'#ced28f':'#e5a971',end=state.bossCleared?'#8c986d':'#936956';
      c.save();c.lineCap='round';c.lineJoin='round';c.setLineDash([4.5,7]);
      line(c,[[x+3,zone[1]+6],[x+3,y0-4]],col,1.6);line(c,[[x+3,y1+4],[x+3,zone[3]-6]],col,1.6);
      c.setLineDash([]);
      for(const y of [y0,y1]){
        el(c,x+1,y+1,7,3,'#594b386b');
        fill(c,[[x,y+1],[x+6,y+2],[x+9,y-14],[x+3,y-16]],end,'#f2d09a',.85);
        fill(c,[[x+3,y-16],[x+9,y-14],[x+10,y-19],[x+4,y-21]],col,'#fff2cb',.8);
      }
      // Visible single entrance sill. The gap itself never receives a wall line or blocker.
      for(let j=1;j<6;j++){
        const y=tlerp(y0,y1,j/6);line(c,[[x+3,y-1],[x+11,y+1]],col,1.2);
      }
      c.restore();
    }
    function drawGround(c,state,view=base.view()){
      tideAtGround(c,state,view,val(state.t,0));for(const sn of NAV)sign(c,sn,state,view);gateDraw(c,state,view);
    }
    function project(w,h){
      const s1=Math.min((w-15)/(W-86),(h-12)/(H-76)),ox=(w-(W-86)*s1)*.5,oy=(h-(H-76)*s1)*.5;
      return {s:s1,xy:(x,y)=>[ox+(x-43)*s1,oy+(y-38)*s1]};
    }
    function plate(c,w,h,state,expand){
      const tide=moonTide(state),{s:ds,xy}=project(w,h),read=Array.isArray(state.seen)?state.seen:[],wc='#275763';
      c.save();c.clearRect(0,0,w,h);rrect(c,1,1,w-2,h-2,Math.min(10,h*.10));c.fillStyle=wc;c.fill();c.clip();
      if(expand){for(let y=18;y<h;y+=18)line(c,[[0,y],[w,y]],'#63919043',.8)}
      for(const e of map.corridors){
        if(e.type==='secret-spur'&&!secretSeen(state))continue;
        if(e.type==='tide-spur'&&!tide.open&&!tide.egress)continue;
        const path=e.points.map(p=>xy(...p)),isRoad=e.type==='loop',
          width=Math.max(1.9,e.width*ds*.66);
        c.lineCap='round';c.lineJoin='round';
        if(e.type==='secret-spur'||e.type==='field-combat-spur'||e.type==='tide-spur')c.setLineDash(expand?[4,3]:[2,2.2]);
        line(c,path,'#173e48',width+1.9);
        line(c,path,isRoad?'#d8bd82':e.type==='arena-spur'?'#d89b72':e.type==='field-combat-spur'?'#ac86a3':e.type==='tide-spur'?(tide.egress?'#e0aa80':'#7bc2bc'):'#a8caae',width);
        c.setLineDash([]);
      }
      for(const [id,r] of Object.entries(R)){
        if(id==='secret'&&!secretSeen(state))continue;
        if(id==='tide-hide'&&!tide.open&&!tide.egress&&!state.tideFound)continue;
        const [x,y]=xy(...r.anchor),b=r.walkPad;
        if(b.shape==='rect'){
          const a=xy(b.bounds[0],b.bounds[1]),z=xy(b.bounds[2],b.bounds[3]);
          rrect(c,a[0],a[1],z[0]-a[0],z[1]-a[1],3);
          c.fillStyle=state.bossCleared?'#788d67':'#92675b';c.fill();c.strokeStyle='#eab781';c.lineWidth=1.05;c.stroke();
          line(c,[xy(...portal[0]),xy(...portal[1])],'#fff0b4',1.35);
          shape(c,x,y,'boss','#e7aa84',expand?.77:.40);
        }else {
          el(c,x,y,b.radius*ds,b.radius*ds*s,read.includes(id)?'#b9aa72':id==='optional-hunt'?'#876e82':'#9e9c79','#e6d8a3b2',.7);
          shape(c,x,y,id==='optional-hunt'?'field':'road',id==='optional-hunt'?'#dca2ba':'#ffe7a4',expand?.69:.37);
        }
        if(expand){
          c.font='700 11px system-ui,"Noto Sans CJK SC",sans-serif';c.textAlign='center';
          const text=id==='shell-terrace'?'巨贝拱廊':id==='optional-hunt'?'外礁选做':r.name;
          c.strokeStyle=wc;c.lineWidth=3;c.strokeText(text,x,y+19);c.fillStyle='#fff0bc';c.fillText(text,x,y+19);
        }
      }
      const [tx,ty]=xy(...branchPin(state));
      shape(c,tx+(expand?13:5.5),ty-(expand?11:5),tide.open?'road':'tide',tide.open?'#f8d783':'#b3e5d7',expand?.66:.35);
      c.restore();return xy;
    }
    function head(c,state,xy,large){
      if(!Number.isFinite(state.x)||!Number.isFinite(state.y))return;
      const [x,y]=xy(state.x,state.y),z=large?6.7:4.6;
      el(c,x,y,z,z,'#fff1b4','#234f59',large?1.9:1.25);
      c.save();c.translate(x,y);c.rotate(Math.atan2(val(state.dirY,0)*s,val(state.dirX,1)));
      fill(c,[[z+.8,0],[-1.7,-z*.58],[-1.7,z*.58]],'#fff8d4','#45655e',.73);c.restore();
    }
    function drawOverview(c,state,o={}){
      const w=o.width||c.canvas.width,h=o.height||c.canvas.height;
      const f=plate(c,w,h,state,o.expanded===true);head(c,state,f,o.expanded===true);
    }
    function renderMini(state,t=0,force=false){
      if(!mc||!mini)return;
      const w=mini.width,h=mini.height,pt=project(w,h).xy,m=moonTide(state),
        pkey=[w,h,state.secretFound,state.secretSeen,state.foldOpened,state.secretOpened,m.open,m.egress,state.tideFound,state.bossCleared,(state.seen||[]).join(',')].join(':');
      const [x,y]=pt(state.x,state.y),a=Math.atan2(val(state.dirY,0)*s,val(state.dirX,1));
      const drawKey=[pkey,Math.round(x*2),Math.round(y*2),Math.round(a*4)].join(':');
      if(!force&&(drawKey===lastMapDraw||lastMapKey===pkey&&t>0&&t-lastMapT<.075))return;
      let cache=drawCache.get('plate');
      if(!cache||cache.width!==w||cache.height!==h){cache=maker(w,h);drawCache.set('plate',cache);lastMapKey=''}
      if(!cache){drawOverview(mc,state);return}
      if(force||pkey!==lastMapKey)plate(cache.getContext('2d'),w,h,state,false);
      mc.setTransform(1,0,0,1,0,0);mc.clearRect(0,0,w,h);mc.drawImage(cache,0,0);head(mc,state,pt,false);
      lastMapDraw=drawKey;lastMapKey=pkey;lastMapT=t;
    }
    function renderTideBadge(state){
      if(!badge)return;
      if(state.mode!=='play'||state.disabled===true){badge.hidden=true;badgeWasHidden=true;return}
      const q=moonTide(state),name=q.egress?'回潮':TIDE[q.phase],sub=q.egress?'沿岸撤出':q.open?'浅滩开放':q.phase==='unknown'?'旱路通行':q.phase==='rising'?'回旱岸':'旱路可走';
      const text=name+' · '+sub;
      if(badgeWasHidden||badge.hidden){badge.hidden=false;badgeWasHidden=false;}
      if(lastStatus!==text||badge.textContent!==text){badge.textContent=text;badge.title=moonTideText(state);lastStatus=text;}
      badge.dataset.phase=q.phase;badge.dataset.open=q.open?'1':'0';
    }
    function tick(state){
      renderTideBadge(state);
      if(state.mode!=='play')return;
      if(opt.roomLabel){
        const k=state.region||'';let n=R[k]?.name||'月贝岛 · 旱路';
        if(k==='shell-terrace')n='巨贝拱廊';if(k==='optional-hunt')n='外礁可选挑战';if(k==='tide-hide')n='潮线下的隐滩';
        if(opt.roomLabel.textContent!==n)opt.roomLabel.textContent=n;
      }
      if(opt.hint&&state.hudOwnsHint!==true){
        const text=hintFor(state,state.contextHint||'');if(text!==lastText||opt.hint.textContent!==text){
          opt.hint.textContent=text;opt.hint.classList.toggle('empty',!text);lastText=text;
        }
      }
      renderMini(state,val(state.t,0));
    }
    return Object.freeze({
      camera:base.camera,view:base.view,screenToWorld:base.screenToWorld,fillOcean:base.fillOcean,apply:base.apply,
      drawActors:base.drawActors,sortActors:base.sortActors,drawRoofAfter:base.drawRoofAfter,roofAlpha:base.roofAlpha,clipCombat:base.clipCombat,
      drawGround,drawOverview,renderMini,tick,hintFor,tideStatus:moonTide,tideText:moonTideText,branchPin,
      routes:state=>NAV.filter(n=>show(n,state)).map(n=>({...n,at:n.at.slice(),post:n.post.slice()}))
    });
  }
  host.createMoonShellFront=createMoonShellFront;
  if(typeof module!=='undefined'&&module.exports)module.exports=createMoonShellFront;
})(globalThis);
