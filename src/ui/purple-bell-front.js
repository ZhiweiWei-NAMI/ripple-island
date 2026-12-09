/* Purple Bell presentation, composed over the audited M2 camera/render helpers.
 * No input listeners, transitions, puzzles, persistence or movement here.
 * "Portal transition" below means a Canvas-opacity pass on an already changed world.
 */
(function (host) {
  'use strict';

  const LAYERS = {
    outside: { id:'purple-bell-outside', title:'外岛', air:'海风', wind:1,
      pin:'dungeon-seam', spec:'porchToInterior', w:1440, h:1100, backdrop:'#5d7886', map:'#343e56' },
    interior: { id:'purple-bell-interior', title:'地牢', air:'静室', wind:0,
      pin:'outside-seam', spec:'porchToExterior', w:1740, h:1150, backdrop:'#3c344d', map:'#39334d' }
  };
  const NOTE = Object.freeze({
    'big-chime': Object.freeze({pitch:'低音', label:'低', size:'大钟', scale:1, Hz:220}),
    'mid-chime': Object.freeze({pitch:'中音', label:'中', size:'中钟', scale:.72, Hz:330}),
    'small-chime': Object.freeze({pitch:'高音', label:'高', size:'小钟', scale:.50, Hz:495})
  });
  const TAU = Math.PI*2, owns = (a,k)=>Object.hasOwn(a,k);
  const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
  const num = (v,d=0)=>Number.isFinite(v)?v:d;
  const point = p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
  const inside = (s,b)=>!!s&&s.x>=b[0]&&s.x<=b[2]&&s.y>=b[1]&&s.y<=b[3];
  const visible = (v,x,y,p=24)=>x>=v.left-p&&x<=v.right+p&&y>=v.top-p&&y<=v.bottom+p;
  const dist = (s,p,k)=>Math.hypot(s.x-p[0],(s.y-p[1])/k);
  const other = k=>k==='outside'?'interior':'outside';
  const keyOf = s=>{const v=typeof s==='string'?s:s?.surface;return owns(LAYERS,v)?v:null;};
  const text = (el,value)=>{if(el&&el.textContent!==value)el.textContent=value;};
  const hide = (el,hidden)=>{if(el&&el.hidden!==hidden)el.hidden=hidden;};

  function trace(c,pts){
    c.beginPath();
    c.moveTo(pts[0][0],pts[0][1]);
    for(let i=1;i<pts.length;i++)c.lineTo(pts[i][0],pts[i][1]);
  }
  function line(c,pts,col,w){
    trace(c,pts);c.strokeStyle=col;c.lineWidth=w;c.stroke();
  }
  function poly(c,pts,fill,edge,w=1){
    trace(c,pts);c.closePath();c.fillStyle=fill;c.fill();
    if(edge){c.strokeStyle=edge;c.lineWidth=w;c.stroke();}
  }
  function ellipse(c,x,y,a,b,fill,edge,w=1){
    c.beginPath();c.ellipse(x,y,a,b,0,0,TAU);
    if(fill){c.fillStyle=fill;c.fill();}
    if(edge){c.strokeStyle=edge;c.lineWidth=w;c.stroke();}
  }
  function round(c,x,y,w,h,r){
    const d=Math.min(r,w/2,h/2);
    c.beginPath();c.moveTo(x+d,y);c.lineTo(x+w-d,y);c.quadraticCurveTo(x+w,y,x+w,y+d);
    c.lineTo(x+w,y+h-d);c.quadraticCurveTo(x+w,y+h,x+w-d,y+h);
    c.lineTo(x+d,y+h);c.quadraticCurveTo(x,y+h,x,y+h-d);
    c.lineTo(x,y+d);c.quadraticCurveTo(x,y,x+d,y);
  }
  function icon(c,x,y,k,r,col){
    if(k==='arena-spur'){
      poly(c,[[x,y-r],[x+r,y+r*.64],[x-r,y+r*.64]],col,'#4c3947',.8);
    }else if(k==='field-combat-spur'||k==='secret-spur'){
      poly(c,[[x,y-r],[x+r*.75,y],[x,y+r],[x-r*.75,y]],col,'#4c3947',.8);
    }else{ellipse(c,x,y,r*.78,r*.78,col,'#4c3947',.8);}
  }
  function doorIcon(c,x,y,r){
    // Frame + open edge + outward arrow. Still distinguishable in greyscale.
    line(c,[[x-r*.66,y+r*.75],[x-r*.66,y-r*.82],[x+r*.4,y-r*.82],[x+r*.4,y-r*.34]],'#362837',2.5);
    line(c,[[x-r*.66,y+r*.75],[x-r*.66,y-r*.82],[x+r*.4,y-r*.82],[x+r*.4,y-r*.34]],'#fff2c4',1.25);
    line(c,[[x-r*.13,y+r*.34],[x+r*.92,y+r*.34]],'#372938',2.75);
    line(c,[[x-r*.13,y+r*.34],[x+r*.92,y+r*.34]],'#fff2c4',1.3);
    line(c,[[x+r*.53,y-r*.08],[x+r*.92,y+r*.34],[x+r*.53,y+r*.72]],'#fff2c4',1.3);
  }
  function chevron(c,x,y,dx,dy,r,col){
    const v=Math.hypot(dx,dy)||1;dx/=v;dy/=v;
    const p=[[x-r*.52*dx-dy*r*.54,y-r*.52*dy+dx*r*.54],
      [x+r*.55*dx,y+r*.55*dy],
      [x-r*.52*dx+dy*r*.54,y-r*.52*dy-dx*r*.54]];
    line(c,p,'#554657',3.4);line(c,p,col,1.5);
  }
  function buffer(w,h){
    if(typeof OffscreenCanvas==='function')return new OffscreenCanvas(w,h);
    const el=host.document?.createElement('canvas');
    if(el){el.width=w;el.height=h;}
    return el;
  }

  function compat(map,key){
    // M2 has Moss-specific navigation on top of its shared camera/layer tools.
    // Supply only the aliases required for construction. Purple draws its own
    // signs/maps; the zero-sized outside clip is never reachable from its API.
    const all=map.regions, p=map.pins[LAYERS[key].pin];
    const r=key==='outside'?[all.stairs,all.terrace,all['low-sign'],all.entrance,all.stairs]:
      [all.vestibule,all['echo-wing'],all['middle-forge'],all['bell-hall'],all.secret];
    return {...map, regions:{dock:r[0],grove:r[1],mist:r[2],arena:r[3],cove:r[4]},
      corridors:[],pins:{...map.pins,'dock-spawn':p},
      encounter:map.encounter||{zone:[0,0,0,0],onlyGate:{center:[0,0],segment:[[0,0],[0,0]]}}};
  }
  function routeTangent(mouth,srcPoints,direction,scale){
    let closest=Infinity,result=[1,0];
    for(let i=1;i<srcPoints.length;i++){
      const p=srcPoints[i-1],q=srcPoints[i], dx=q[0]-p[0],dy=(q[1]-p[1])/scale,
        x=mouth[0]-p[0],y=(mouth[1]-p[1])/scale,den=dx*dx+dy*dy;
      if(!den)continue;
      const k=clamp((x*dx+y*dy)/den,0,1),d=(x-k*dx)**2+(y-k*dy)**2;
      if(d<closest){closest=d;const l=direction/Math.sqrt(den);result=[dx*l,dy*l*scale];}
    }
    return result;
  }
  function makeLayer(map,key,factory,dom){
    const a=LAYERS[key], p=map?.pins?.[a.pin], xs=map?.[a.spec], target=LAYERS[other(key)];
    if(map?.id!==a.id||map.world?.width!==a.w||map.world?.height!==a.h||map.world?.yScale!==.78||
       !point(p?.xy)||!point(p?.facingXY)||!map.regions?.[p.region]||!Array.isArray(map.corridors)||
       xs?.pin!==a.pin||xs.toPin!==target.pin||xs.toSurface!==target.id||xs.bidirectional!==true)
      throw new TypeError('Expected locked Purple Bell '+key+' geometry and paired walk doorway');
    const b=factory(compat(map,key),{canvas:dom.canvas,seaColor:a.backdrop,oceanTexture:false});
    const S=map.world.yScale;
    const nav=map.corridors.flatMap(e=>{
      if(!e.points?.every(point)||e.points.length<2||!point(e.mouthA)||!point(e.mouthB)||
         !map.regions[e.a]||!map.regions[e.b])throw new TypeError('Bad mouth '+e.id);
      return [[e.mouthA,e.a,e.b,1],[e.mouthB,e.b,e.a,-1]].map(([at,from,to,way])=>{
        const [dx,dy]=routeTangent(at,e.points,way,S);
        return {at,from,to,dx,dy,type:e.type,id:e.id+':'+from,
          peg:[at[0]-dy/S*24*way-8*dx,at[1]+dx*S*24*way-8*dy]};
      });
    });
    return {a,b,map,key,nav,S,gate:map.encounter?.onlyGate,portal:p,cache:null,keyBg:'',keyFrame:'',lastTick:-Infinity};
  }

  function createPurpleBellFront(layouts,dom={}){
    const shared=dom.sharedFactory||host.createM2Front;
    if(typeof shared!=='function')throw new TypeError('Load m2-front.js before purple-bell-front.js');
    const lay={
      outside: makeLayer(layouts?.outside,'outside',shared,dom),
      interior: makeLayer(layouts?.interior,'interior',shared,dom)
    };
    const z=lay.interior.map.encounter?.zone;
    const G=lay.interior.gate;
    if(!Array.isArray(z)||z.length!==4||!z.every(Number.isFinite)||!point(G?.center)||
       !point(G.segment?.[0])||!point(G.segment?.[1])||G.side!=='west')
      throw new TypeError('Expected locked bell-hall west gate');
    for(const id of Object.keys(NOTE))if(!point(lay.interior.map.pins?.[id]?.xy))
      throw new TypeError('Missing pitch marker '+id);
    const ep=lay.outside.portal.facingXY, ip=lay.interior.portal.facingXY;
    if(Math.abs(ep[0]+ip[0])>1e-8||Math.abs(ep[1]+ip[1])>1e-8||Math.hypot(...ep)!==1)
      throw new TypeError('Paired doorway faces must preserve the walking direction');
    const mini=dom.mapCanvas,mctx=mini?.getContext('2d'),mapButton=mini?.closest?.('button');
    let active='outside', usedCamera=false, lastView=null, sharedFrame=null;

    function pairedFrame(w,h){
      if(sharedFrame?.w===w&&sharedFrame.h===h)return sharedFrame;
      const ps=Object.values(lay);
      const L=Math.min(...ps.map(l=>l.portal.xy[0]-8)),R=Math.min(...ps.map(l=>l.a.w-8-l.portal.xy[0])),
            U=Math.min(...ps.map(l=>l.portal.xy[1]-8)),D=Math.min(...ps.map(l=>l.a.h-8-l.portal.xy[1]));
      // Same scale and anchor in either layer, even on a tall crop. Find the
      // allowed screen-position intersection instead of centering each layout
      // independently (that would jump by hundreds of CSS pixels).
      const scale=Math.max(w/(L+R),h/(U+D),w/(h>w?565:940),h/(h>w?1160:568))*1.035;
      return sharedFrame={w,h,scale,screen:[clamp(w*.50,w-R*scale,L*scale),clamp(h*.472,h-D*scale,U*scale)]};
    }
    function frameNearDoor(v,l,actor,opt){
      let k=clamp((175-dist(actor||{},l.portal.xy,l.S))/(175-38),0,1);
      if(!Number.isFinite(k)||k<=0||opt.portalFraming===false)return v;
      k=k*k*(3-2*k);
      const f=pairedFrame(v.screenW,v.screenH),[u,q]=f.screen,[x,y]=l.portal.xy;
      const scale=v.scale+(f.scale-v.scale)*k,w=v.screenW/scale,h=v.screenH/scale;
      const at=(p,b)=>p+(b-p)*k;
      const cx=clamp(at(v.cx,x-(u-v.screenW*.5)/f.scale),w*.5+8,l.a.w-w*.5-8);
      const cy=clamp(at(v.cy,y-(q-v.screenH*.5)/f.scale),h*.5+8,l.a.h-h*.5-8);
      const left=cx-w*.5,top=cy-h*.5;
      return {...v,scale,w,h,width:w,height:h,cx,cy,left,top,x:left,y:top,right:left+w,bottom:top+h,sx:-left*scale,sy:-top*scale};
    }
    const open = s=>s?.wall?.open===true;
    const keep = (item,s)=>item.type!=='secret-spur'||open(s);
    const boss = s=>keyOf(s)==='interior'&&s?.mode==='play'&&s.bossActive===true&&s.bossCleared!==true&&inside(s,z);

    function portalInfo(s){
      const k=keyOf(s);if(!k)return null;
      const l=lay[k], target=lay[other(k)];
      return {
        surface:k, at:l.portal.xy.slice(), approachFacing:l.portal.facingXY.slice(),
        region:l.portal.region, targetSurface:target.key, arrivalAt:target.portal.xy.slice(),
        arrivalFacing:l.portal.facingXY.slice(),
        label:k==='outside'?'步行进地牢':'出口 · 步行回外岛'
      };
    }
    function getSurfaceInfo(s){
      const k=keyOf(s);if(!k)return null;
      const a=lay[k].a;
      return {id:a.id, layer:k, title:a.title, air:a.air,windGain:a.wind,portal:portalInfo(k)};
    }
    function camera(actor,CW,CH,dt,opt={},s=null){
      const k=keyOf(s)||keyOf(opt)||keyOf(actor)||active;
      const reset=opt.reset===true||!usedCamera||k!==active;
      active=k;usedCamera=true;
      const l=lay[k],v=l.b.camera(actor,CW,CH,dt,{...opt,reset});
      lastView={...frameNearDoor(v,l,actor,opt),surface:k};
      return {...lastView};
    }
    function view(){return {...(lastView||lay[active].b.view()),surface:active};}
    function apply(c,v=view(),dpr=1,x=0,y=0){return lay[v.surface||active].b.apply(c,v,dpr,x,y);}
    function fillOcean(c,dpr=1,v=view(),t=0){return lay[v.surface||active].b.fillOcean(c,dpr,v,t);}
    function screenToWorld(p,v=view()){return lay[v.surface||active].b.screenToWorld(p,v);}
    function clipCombat(c,draw,s){if(boss(s))return lay.interior.b.clipCombat(c,draw,s);}

    function routeList(l,s){return l.nav.filter(n=>keep(n,s));}
    function routes(s){
      const k=keyOf(s);if(!k)return [];
      return routeList(lay[k],s).map(o=>({...o,at:o.at.slice(),peg:o.peg.slice()}));
    }
    function hintFor(s,interaction=''){
      if(interaction||s?.mode!=='play')return interaction;
      const l=lay[keyOf(s)];if(!l||!Number.isFinite(s.x)||!Number.isFinite(s.y))return '';
      if(dist(s,l.portal.xy,l.S)<83)return l.key==='outside'?'地牢 · 沿路穿过石门进入':'外岛出口 · 沿石门步行返回';
      if(l.key==='interior'){
        const at=dist(s,G.center,l.S);
        if(inside(s,z))return at<114?'钟殿内 · 可从西门走回，不必打完':'';
        if(s.x<z[0]&&at<151)return s.bossCleared?'钟殿支路已清理 · 西门仍可往返':'钟殿是支路 · 进门才开战，西门可退';
        if(s.region==='secret'&&open(s))return '纸墙后的支路 · 从原路返回';
      }
      const near=routeList(l,s).filter(n=>n.from!=='bell-hall'&&n.from!=='secret')
        .map(n=>[dist(s,n.at,l.S),n]).filter(v=>v[0]<116).sort((a,b)=>a[0]-b[0]);
      if(!near.length)return '';
      // Near a fork, don't let the side-bag replace the ordinary return route.
      const first=near[0];
      const main=near.find(q=>q[1].type==='loop'&&q[0]<=first[0]+13);
      const n=(main||first)[1];
      if(n.type==='arena-spur')return '钟殿是支路 · 主环不经过斗场';
      if(n.type==='field-combat-spur')return '敲钟练习台 · 可绕行，不挡主路';
      if(n.type==='secret-spur')return '选做支路 · 暖白纸墙';
      return '沿环路 · '+l.map.regions[n.to].name;
    }

    function sign(c,o,s,l,v){
      const [x,y]=o.at,[gx,gy]=o.peg;
      if(!visible(v,x,y,46)||o.from==='bell-hall'&&!inside(s,z))return;
      const clr=o.type==='loop'?(l.key==='outside'?'#ecdcae':'#ddd1b5'):
        o.type==='arena-spur'?'#e9a479':'#cdb1d9';
      c.save();c.lineCap='round';c.lineJoin='round';
      c.globalAlpha=dist(s,o.at,l.S)<135?.96:.68;
      ellipse(c,x,y,14,7.8,'#362a3a43');
      for(const t of [-3,6.6])chevron(c,x+o.dx*t,y+o.dy*t,o.dx,o.dy,6.1,clr);
      line(c,[[gx,gy+2],[gx,gy-13]],'#5c4554',2.8);
      line(c,[[gx-.5,gy+1],[gx-.5,gy-13]],'#c6a7a4',.8);
      icon(c,gx,gy-17,o.type,6,clr);c.restore();
    }
    function doorMark(c,s,l,v){
      const [x,y]=l.portal.xy,[dx,dy]=l.portal.facingXY;
      if(!visible(v,x,y,46))return;
      // Short guide on the approach side, not a painted obstacle across the actual seam.
      // Scene receives the pinned frame coordinates independently; don't redraw that frame.
      const px=x-dx*22,py=y-dy*22;
      c.save();c.lineCap='round';c.lineJoin='round';
      c.globalAlpha=dist(s,l.portal.xy,l.S)<95?1:.7;
      chevron(c,px,py,dx,dy,8.4,'#fff4d6');
      chevron(c,px-dx*9,py-dy*9,dx,dy,6.8,'#fff4d6');
      doorIcon(c,x-18,y-dy*28,6.2);c.restore();
    }
    function gateMark(c,s,v){
      const [x,y0]=G.segment[0],y1=G.segment[1][1];
      if(!visible(v,x,G.center[1],152))return;
      c.save();c.lineCap='round';
      const col=s.bossCleared?'#dbcba8':'#e6ab80';
      // Only mark the two wall shoulders, not the passable opening or safe pocket.
      for(const y of [y0-4,y1+4]){
        line(c,[[x+2,y-10],[x+2,y+10]],'#5b3c50',4.0);
        line(c,[[x+3,y-10],[x+3,y+10]],col,1.7);
      }
      c.restore();
    }
    function lastNote(s){
      const id=s?.bells?.last;return owns(NOTE,id)?{id,...NOTE[id],pulse:clamp(num(s.bells.pulse),0,1)}:null;
    }
    function chimeMarks(c,s,l,v){
      c.save();c.lineCap='round';c.textAlign='center';c.textBaseline='middle';
      const play=lastNote(s);
      for(const [id,n] of Object.entries(NOTE)){
        const [x,y]=l.map.pins[id].xy;
        if(!visible(v,x,y,23))continue;
        // Same high-contrast ink on all labels: typography and physical bell
        // size, not a red/green code, convey pitch (not the combination order).
        const yy=y+15;
        round(c,x-10,yy-8,20,16,5);
        c.fillStyle='#30263b';c.fill();
        c.strokeStyle='#ead5ac';c.lineWidth=1;c.stroke();
        c.fillStyle='#fff2d0';c.font='800 11px system-ui,"Noto Sans CJK SC",sans-serif';
        c.fillText(n.label,x,yy+.5);
        if(play?.id===id&&play.pulse>.04){
          const k=1-play.pulse;
          c.globalAlpha=play.pulse*.65;
          ellipse(c,x,y+4,10+k*11,5+k*5,null,'#ffdfaa',1.35);
          c.globalAlpha=1;
        }
      }
      c.restore();
    }
    function drawGround(c,s,v=view()){
      const k=keyOf(s),l=lay[k];if(!l||v.surface&&v.surface!==k)return;
      for(const o of routeList(l,s))sign(c,o,s,l,v);
      doorMark(c,s,l,v);
      if(k==='interior'){gateMark(c,s,v);chimeMarks(c,s,l,v);}
    }
    function drawTransition(c,s,options={}){
      const k=keyOf(s),p=s?.portal;
      if(!k||p?.active!==true||options.reducedMotion===true||
         (options.reducedMotion===undefined&&host.matchMedia?.('(prefers-reduced-motion: reduce)').matches))return;
      const alpha=clamp(num(p.opacity),0,.94);
      if(alpha<.012)return;
      c.save();c.setTransform(1,0,0,1,0,0);
      c.globalAlpha=alpha;c.fillStyle=k==='interior'?'#f1e3c1':'#eee3d1';
      c.fillRect(0,0,c.canvas.width,c.canvas.height);c.restore();
    }

    function overviewModel(s){
      const k=keyOf(s),l=lay[k];if(!l)return null;
      const m=l.map;
      return {surface:k,exit:portalInfo(s),
        roads:m.corridors.filter(e=>keep(e,s)).map(e=>({id:e.id,type:e.type,bossSpur:e.type==='arena-spur',width:e.width,points:e.points.map(p=>p.slice())})),
        pads:Object.entries(m.regions).filter(([id])=>id!=='secret'||open(s)).map(([id,r])=>({id,
          kind:r.classification, name:r.name, anchor:r.anchor.slice(), pad:{...r.walkPad,...(r.walkPad.bounds?{bounds:r.walkPad.bounds.slice()}:null)}}))
      };
    }
    function projector(l,w,h){
      const xMargin=Math.min(8,w*.09),yMargin=Math.min(8,h*.09);
      const a=Math.min(Math.max(1,w-xMargin*2)/l.a.w,Math.max(1,h-yMargin*2)/l.a.h);
      const ox=(w-l.a.w*a)*.5,oy=(h-l.a.h*a)*.5;
      return {a,xy:(x,y)=>[x*a+ox,y*a+oy]};
    }
    function mapPlate(c,s,l,w,h,large,project){
      const {a,xy}=project,bg=l.a.map,b=overviewModel(s);
      c.save();c.clearRect(0,0,w,h);round(c,1,1,w-2,h-2,8);c.fillStyle=bg;c.fill();c.clip();
      for(const e of b.roads){
        const p=e.points.map(f=>xy(...f)),safe=e.type==='loop',width=Math.max(1.8,e.width*a*.59);
        c.lineCap='round';c.lineJoin='round';
        line(c,p,'#2b2539',width+1.45);
        if(!safe)c.setLineDash(large?[5,4]:[2,2.5]);
        line(c,p,safe?'#d6c6a9':e.bossSpur?'#d19a84':'#ae95b6',width);
        c.setLineDash([]);
      }
      const seen=Array.isArray(s.seen)?s.seen:[];
      for(const r of b.pads){
        const [x,y]=xy(...r.anchor);
        if(r.pad.shape==='rect'){
          const v=r.pad.bounds,[x0,y0]=xy(v[0],v[1]),[x1,y1]=xy(v[2],v[3]);
          round(c,x0,y0,x1-x0,y1-y0,3);
          c.fillStyle=s.bossCleared?'#817263':'#784f61';c.fill();
          c.strokeStyle='#dcb28e';c.lineWidth=.95;c.stroke();
          if(l.gate)line(c,l.gate.segment.map(p=>xy(...p)),'#fff0c5',1.65);
          icon(c,x,y,'arena-spur',large?6.3:3.1,'#ebbb97');
        }else{
          ellipse(c,x,y,r.pad.radius*a,r.pad.radius*a*l.S,seen.includes(r.id)?'#ab9ba7':'#79738a','#baa7aa',.73);
          if(r.kind==='optional-field-combat'||r.kind==='optional-secret')
            icon(c,x,y,'field-combat-spur',large?5:2.85,'#e1c0da');
          else if(r.id!==l.portal.region)icon(c,x,y,'loop',large?4.4:2.25,'#eee0bd');
        }
        if(large){
          c.font='700 10px system-ui,"Noto Sans CJK SC",sans-serif';c.textAlign='center';
          c.lineWidth=2.8;c.strokeStyle=bg;c.fillStyle='#fff0ce';
          const name=r.id==='bell-hall'?'大音钟殿 · 支路':r.id==='optional-hunt'?'练习台 · 支路':r.name;
          c.strokeText(name,x,y+15);c.fillText(name,x,y+15);
        }
      }
      c.restore();
    }
    function mapOverlay(c,s,l,w,h,large,{xy}){
      const e=l.portal,[dx,dy]=xy(...e.xy),r=large?6.5:4.4;
      c.save();c.lineJoin='round';c.lineCap='round';
      if(Number.isFinite(s.x)&&Number.isFinite(s.y)){
        const [x,y]=xy(s.x,s.y),p=large?5.4:3.85,t=Math.atan2(num(s.dirY)*l.S,num(s.dirX,1));
        ellipse(c,x,y,p,p,'#fff2c4','#493c53',1.2);
        c.save();c.translate(x,y);c.rotate(t);
        poly(c,[[p+1.5,0],[-1.75,-p*.68],[-1.75,p*.68]],'#fff6dc','#493c53',.75);c.restore();
      }
      // Offset badge if the hero stands right on the doorway; never hide exit under the avatar dot.
      const lx=clamp(dx+(l.key==='interior'?-r:r)*1.22,r+2,w-r-3),ly=clamp(dy+(l.key==='interior'?r:-r)*1.32,r+2,h-r-4);
      ellipse(c,lx,ly,r+1.3,r+1.3,'#392d44','#e6cf9e',.78);
      doorIcon(c,lx,ly,r*.8);
      const label=l.key==='interior'?(large?'出口 · 步行回外岛':'出口'):(large?'门槛 · 步行进地牢':'入口');
      const font=large?12:13;
      c.font='800 '+font+'px system-ui,"Noto Sans CJK SC",sans-serif';c.textAlign='left';c.textBaseline='middle';
      const ww=c.measureText(label).width+7;
      const tx=clamp(lx+r+2,2,Math.max(2,w-ww-2)),ty=clamp(ly+2,font*.6,h-font*.64-1);
      round(c,tx,ty-font*.56,ww,font*1.12,3);
      c.fillStyle='#352b41';c.fill();c.fillStyle='#fff1cc';c.fillText(label,tx+3,ty+.1);
      c.restore();
    }
    function drawOverview(c,s,opts={}){
      const l=lay[keyOf(s)];if(!l)return;
      const w=opts.width||c.canvas.width,h=opts.height||c.canvas.height,large=opts.expanded===true;
      if(w<5||h<5)return;
      const p=projector(l,w,h);mapPlate(c,s,l,w,h,large,p);mapOverlay(c,s,l,w,h,large,p);
    }
    function renderMini(s,t=0,force=false){
      const l=lay[keyOf(s)];if(!l||!mini||!mctx)return;
      const w=mini.width,h=mini.height;if(w<5||h<5)return;
      const p=projector(l,w,h),[x,y]=p.xy(s.x,s.y),angle=Math.atan2(num(s.dirY)*l.S,num(s.dirX,1));
      const keyBG=[w,h,open(s),s.bossCleared,Array.isArray(s.seen)?s.seen.join(','):''].join(':');
      const switched=miniOwner!==l.key;
      if(switched&&mapButton)mapButton.setAttribute('aria-label',l.key==='interior'?'地宫步行图，标有回外岛的出口':'外岛步行图，标有地牢门槛');
      const sig=[keyBG,Math.round(x*2),Math.round(y*2),Math.round(angle*4)].join(':');
      if(!force&&!switched&&(sig===l.keyFrame||l.keyBg===keyBG&&t>=l.lastTick&&t-l.lastTick<.075))return;
      if(!l.cache||l.cache.width!==w||l.cache.height!==h){l.cache=buffer(w,h);l.keyBg='';}
      if(!l.cache){drawOverview(mctx,s);miniOwner=l.key;return;}
      if(force||l.keyBg!==keyBG)mapPlate(l.cache.getContext('2d'),s,l,w,h,false,p);
      mctx.setTransform(1,0,0,1,0,0);mctx.clearRect(0,0,w,h);mctx.drawImage(l.cache,0,0);mapOverlay(mctx,s,l,w,h,false,p);
      l.keyBg=keyBG;l.keyFrame=sig;l.lastTick=t;miniOwner=l.key;
    }
    let miniOwner=null;
    function bellText(s){
      const k=keyOf(s);if(k==='outside')return '外岛 · 海风';
      if(k!=='interior')return '';
      const note=lastNote(s);
      if(note&&note.pulse>.04)return note.size+' · '+note.pitch;
      return '地牢 · 静室';
    }
    function tick(s){
      const k=keyOf(s),l=lay[k], playing=!!l&&s.mode==='play';
      const showBoss=boss(s)&&Number.isFinite(s.bossHp)&&Number.isFinite(s.bossMaxHp)&&s.bossMaxHp>0;
      hide(dom.bossHud,!showBoss);hide(dom.bellLabel,!playing);
      if(showBoss&&dom.bossFill){
        const n=clamp(s.bossHp/s.bossMaxHp,0,1);
        const val='scaleX('+n.toFixed(4)+')';
        if(dom.bossFill.style.transform!==val)dom.bossFill.style.transform=val;
      }
      if(!playing)return;
      const name=l.map.regions[s.region]?.name||(k==='outside'?'石阶小径':'岛内连廊');
      text(dom.roomLabel,dom.bellLabel?name:l.a.title+' · '+name);
      text(dom.bellLabel,bellText(s));
      if(dom.hint&&s.hudOwnsHint!==true){
        const h=hintFor(s,s.contextHint||'');text(dom.hint,h);dom.hint.classList?.toggle('empty',!h);
      }
      renderMini(s,num(s.t));
    }

    const b=lay.interior.b;
    return Object.freeze({camera,view,apply,fillOcean,fillBackdrop:fillOcean,screenToWorld,
      drawGround,drawActors:b.drawActors,sortActors:b.sortActors,drawRoofAfter:b.drawRoofAfter,roofAlpha:b.roofAlpha,
      clipCombat,drawTransition,tick,renderMini,drawOverview,hintFor,getSurfaceInfo,portalInfo,overviewModel,routes,lastNote,bellText});
  }
  host.createPurpleBellFront=createPurpleBellFront;
  if(typeof module!=='undefined'&&module.exports)module.exports=createPurpleBellFront;
})(globalThis);
