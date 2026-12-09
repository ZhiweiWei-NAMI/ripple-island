"""Integrate the frozen world geometry into the audited M1 f8 runtime.

The distributor is byte-checked before transformation. No source tree outside
this workspace is ever modified. The output remains a single offline HTML.
"""
import argparse
import hashlib
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[2]
P=argparse.ArgumentParser(description=__doc__)
P.add_argument('--base',type=Path,required=True,help='M1 single-file distribution, audited f8d12a7...')
P.add_argument('--scene',type=Path,help='Optional classic scene module defining createMorningMossArt')
P.add_argument('--front',type=Path,help='Optional classic front module defining createM2Front')
P.add_argument('--output',type=Path,default=ROOT/'dist'/'ripple-island-m2-world.html')
a=P.parse_args()
raw=a.base.read_bytes()
sha=hashlib.sha256(raw).hexdigest()
assert sha=='f8d12a7a12832df9722674ccb37d53ec8503269cb01e91d3eb0b3c63d825d8ba',f'Unknown base: {sha}'
s=raw.decode('utf8')
world=ROOT/'src'/'world'
bridge=(world/'m2-runtime.inc.js').read_text(encoding='utf8')
m=json.loads((world/'morning-moss.m2.json').read_text(encoding='utf8'))
assert m['status']=='frozen-m2-layout'
scene=(a.scene.read_text(encoding='utf8') if a.scene else '')
front=(a.front.read_text(encoding='utf8') if a.front else '')
if scene:assert 'createMorningMossArt' in scene
if front:assert 'createM2Front' in front
def rep(x,y):
    global s
    assert s.count(x)==1,(x[:110],s.count(x))
    s=s.replace(x,y,1)
def span(start,end,body):
    global s
    assert s.count(start)==1 and s.count(end)==1,(start,end)
    x=s.index(start);y=s.index(end,x+len(start))
    s=s[:x]+body+'\n'+s[y:]
pre='globalThis.MORNING_MOSS_LAYOUT='+json.dumps(m,ensure_ascii=False,separators=(',',':'))+';\n'
pre+=(world/'m2-kernel.js').read_text(encoding='utf8')+'\n'+scene+'\n'+front+'\n'
assert '</script' not in pre.lower(),'script injection boundary'
idx=s.index("'use strict';\n(()=>{")
s=s[:idx]+pre+s[idx:]
span('const ROOMS={','let store=null,',
'''const WORLD=globalThis.MORNING_MOSS_LAYOUT, M2=globalThis.createM2Kernel(WORLD);
const ROOMS=Object.fromEntries(Object.entries(WORLD.regions).map(([k,r],n)=>[k,{n:r.name,ix:n}]));
const names=Object.keys(ROOMS),pts=m2Points();
const key=WORLD.migration.newKey,oldKey=WORLD.migration.oldKey,
 fresh=()=>{const d=M2.pin('dock-spawn');return{version:2,room:'dock',x:d.x,y:d.y,hp:100,tea:2,teaCap:2,shards:0,nodes:[],grove:false,boss:false,clover:false,leaves:false,weapon:false,armor:false,talked:false,patch:false,assist:true,stacks:0,cozy:false,sound:true,seed:(Math.random()*4294967295)>>>0}};
''')
span('function checkSave(o){','let save=read()',
'''function checkSave(o){
 if(!o||(o.version!==1&&o.version!==2)||!Object.hasOwn(ROOMS,o.room)||!Array.isArray(o.nodes))return null;
 const d=fresh();d.teaCap=o.teaCap===3?3:2;
 d.nodes=[...new Set(o.nodes.filter(x=>['n1','n2','n3','n4'].includes(x)))];
 for(const k of ['grove','boss','clover','leaves','weapon','armor','talked','patch','assist','cozy','sound'])if(typeof o[k]==='boolean')d[k]=o[k];
 for(const [k,lo,hi] of [['hp',1,d.armor?115:100],['tea',0,d.teaCap],['shards',0,120],['stacks',0,5],['seed',0,4294967295]])if(Number.isFinite(o[k]))d[k]=clamp(o[k],lo,hi);
 d.shards=Math.floor(d.shards);d.tea=Math.floor(d.tea);d.stacks=Math.floor(d.stacks);
 const q=M2.savedPosition(o.room,o.x,o.y,d.boss,o.version===1);
 d.x=q.x;d.y=q.y;d.room=M2.markRegion(q.x,q.y);return d;
}
function read(){
 const parse=raw=>{try{return checkSave(JSON.parse(raw))}catch(e){return null}};
 try{return store?(parse(store.getItem(key))||parse(store.getItem(oldKey))):parse(mem)}catch(e){return parse(mem)}
}
''')
span('const ARENA_COLS=','const ARENA_PLAYER_R=',
'''const ARENA_COLS=WORLD.encounter.terrain.columns.map((q,i)=>({x:q.xy[0],y:q.xy[1],r:q.radius,h:i?55:51,variant:i}));
const ARENA_WATER=WORLD.encounter.terrain.pools.map(q=>({x:q.xy[0],y:q.xy[1],rx:q.rx,ry:q.ry}));''')
rep("if(room!=='arena'||m.kind!=='boss'||m.h<=0||m.phase==='leap'||m.z>7)return;",
'''if(!m2ArenaPermit(m)||m.h<=0||m.phase==='leap'||m.z>7)return;
 if(p.x<WORLD.encounter.retreatBuffer.untilX&&M2.insideMouth(p.y,ARENA_PLAYER_R))return;''')
rep('p.x+=nx*gap;p.y+=ny*gap*.78;constrain(p);d=Math.sqrt(floorD2(p.x,p.y,m.x,m.y));if(d<rr-.02){m.x-=nx*(rr-d+.02);m.y-=ny*(rr-d+.02)*.78;constrain(m)}',
    'm2Position(p,p.x+nx*gap,p.y+ny*gap*.78);m2SyncRegion();if(!m2ArenaPermit(m))return;d=Math.sqrt(floorD2(p.x,p.y,m.x,m.y));if(d<rr-.02){m2Position(m,m.x-nx*(rr-d+.02),m.y-ny*(rr-d+.02)*.78)}')
rep('if(room!==\'arena\'||m.kind!==\'boss\')return;', "if(!m2ArenaPermit(m))return;")
rep('function arenaLanding(m){\n m.landedAt', 'function arenaLanding(m){\n if(!m2ArenaPermit(m))return true;\n m.landedAt')
rep("if(wet&&mode==='play'&&save.hp<oldHP)","if(wet&&m2ArenaPermit(m)&&save.hp<oldHP)")
rep("if(mode!=='play')return true; // hurt() can respawn into a different room.","if(!m2ArenaPermit(m))return true; // Exit or defeat invalidates the source epoch.")
# Geometry and room lifecycle only, preserve M1 mob spec.
start=s.index('const BLOCKS={');end=s.index('function vec(',start)
oa=s[s.index('function makeMob(',start):s.index('function restoreRoom(',start)]
s=s[:start]+oa+bridge+'\n'+s[end:]
rep('spin:Math.random()*TAU})', 'spin:Math.random()*TAU,enc:m2Tag()})')
rep('age:0});if(ripples.length', 'age:0,enc:m2Tag()});if(ripples.length')
rep('color,life:.84});','color,life:.84,enc:m2Tag()});')
rep('function hurt(amount,m){if(p.ifr', "function hurt(amount,m){if(m.kind==='boss'&&!m2ArenaPermit(m)||m.kind!=='boss'&&(room!=='grove'||m2Arena()))return;if(p.ifr")
rep('advance(p,x,y,11);burst', "advance(p,x,y,11);m2SyncRegion();if(m.kind==='boss'&&!m2ArenaPermit(m))return;burst")
rep("const a={x:m.tx,y:m.ty};constrain(a);m.tx=a.x;m.ty=a.y;", "const a={x:m.tx,y:m.ty,kind:m.kind,z:0,phase:'leap'};constrain(a);m.tx=a.x;m.ty=a.y;")
rep("if(m.kind==='boss')lockArenaCrash(m);m.hitPlayer=false", "if(m.kind==='boss'){lockArenaCrash(m);const q=M2.boundBoss({x:m.tx,y:m.ty});m.tx=q.x;m.ty=q.y;}m.hitPlayer=false")
rep("function impact(m){m.z=0;", "function impact(m){if(m.kind==='boss'&&!m2ArenaPermit(m))return;m.z=0;")
rep("function mobStep(m,dt){if(m.h<=0)", "function mobStep(m,dt){if(m.kind==='boss'&&!m2ArenaPermit(m))return;if(m.h<=0)")
rep("if(m.kind==='boss')arenaBodyContact(m)}", "if(m.kind==='boss'&&m2ArenaPermit(m)){m2ResolveBoss(m,false);arenaBodyContact(m);m2Event('boss-tick',{x:m.x,y:m.y,tx:m.tx,ty:m.ty,phase:m.phase,epoch:m.enc,playerIn:m2Arena(),age:m.age,landedAt:m.landedAt});}}")
rep("if(p.atk>0){p.atk=Math.max(0,p.atk-dt);", "m2SyncRegion();\n if(p.atk>0){p.atk=Math.max(0,p.atk-dt);")
rep("for(const m of mobs){if(mode!=='play')break;mobStep(m,dt)}",
    "for(const m of mobs){if(mode!=='play')break;m2RunMob(m,dt)}")
rep("苔林静下来了。东边的小径可以走了。","苔林静下来了。两条路始终可以通行。")
rep("function effects(c){for(const e of ripples){","function effects(c,arena){for(const e of ripples){if(!!e.enc!==arena)continue;")
rep(" for(const f of fx){c.save();"," for(const f of fx){if(!!f.enc!==arena)continue;c.save();")
rep(" for(const l of labels){c.save();"," for(const l of labels){if(!!l.enc!==arena)continue;c.save();")
span('function nearestCtx(){','function step(dt)',
'''function nearestCtx(){let best=null,d0=61;
 for(const [id,text,x,y] of pts[room]){
  if(id[0]==='n'&&id!=='none'&&save.nodes.includes(id)||id==='seal'&&!save.boss||id==='leaves'&&save.leaves||id==='cove'&&save.clover)continue;
  const d=dist(p,{x,y});if(d<d0){d0=d;best={id,text,x,y}}
 }
 return best;
}''')
# Keep exact anchor for code invocation; the previous draw was room-canvas only.
span('function draw(){const c=ctx,t=clock,preview=','const hudLast=','')
span('function miniMap(){','let back=null,',
'''function miniMap(){
 if(m2Front&&m2Front.tick){m2Front.tick({...m2FrontState(),t:clock,dirX:p.dirX,dirY:p.dirY,hudOwnsHint:true});return;}
 const c=mc,kx=132/WORLD.world.width,ky=78/WORLD.world.height;
 c.clearRect(0,0,144,88);c.save();c.translate(6,5);
 c.lineCap='round';c.lineJoin='round';
 for(const e of WORLD.corridors){if(e.type==='secret-spur'&&!m2CoveFound)continue;
   ln(c,e.points.map(([x,y])=>[x*kx,y*ky]),e.type==='loop'?'#8eccc0':'#d7ab7f',1.7);}
 for(const [k,q] of Object.entries(WORLD.regions)){
   if(k==='cove'&&!m2CoveFound)continue;
   ell(c,q.anchor[0]*kx,q.anchor[1]*ky,k==='arena'?4:3,k==='arena'?4:3,
          k===room?'#ffe49f':k==='arena'?'#db9b87':'#b5c9ae');
 }
 ell(c,p.x*kx,p.y*ky,2.1,2.1,'#fff4c2');c.restore();
}''')
rep("const o=nearestCtx();contextObj=o;const blocked=o&&o.id==='right'&&room==='grove'&&!save.grove,\n hint=hiddenCove?(save.clover?'水帘后的纸签已收入行囊':'水帘后，果然藏着一只箱子'):o?(blocked?'清掉两只苔怪，再向东走':o.id==='ake'?'阿壳的修伞摊':o.text):'',",
'''const o=nearestCtx();contextObj=o;const blocked=false,
 hint=o?(o.id==='ake'?'阿壳的修伞摊':o.text):
 m2Front&&m2Front.hintFor?m2Front.hintFor(m2FrontState(),''):
 (room==='arena'?'沿西口步行可以撤回纸雾小径。':room==='cove'?'从水帘原路返回。':'');''')
rep("set('msg',hint?(blocked?hint:(touched?'':'E · ')+hint):''","set('msg',hint?((o&&!touched)?'E · ':'')+hint:''")
rep("set('room',room,v=>$('roomTag').innerHTML='<small>0'+(ROOMS[v].ix+1)+' / 04</small>'+ROOMS[v].n);",
    "set('room',room,v=>$('roomTag').innerHTML='<small>晨苔岛 M2</small>'+ROOMS[v].n);")
rep("set('use',o?(o.id==='left'||o.id==='right'?'通行':o.id==='waterfall'?'穿过':o.id==='cove'?(save.clover?'离开':'开箱'):o.id==='ake'?'交谈':'互动'):'喝茶',v=>$('use').querySelector('span').textContent=v);",
    "set('use',o?(o.id==='cove'?'开箱':o.id==='ake'?'交谈':'互动'):'喝茶',v=>$('use').querySelector('span').textContent=v);\n if(m2Front||clock-m2LastUpdate>.12||force){miniMap();m2LastUpdate=clock;}")
rep("一把漏风的纸伞，一只不肯让路的抹茶团子。","一座能从两边走回码头的小岛。苔冠斗场是独立支路。")
rep("沿岛路往东：<b>码头营地 → 苔林广场 → 纸雾小径 → 苔冠斗场。</b><br>","沿地面走：<b>码头营地 ⇄ 苔林广场 ⇄ 纸雾小径 ⇄ 码头营地。</b> 探索不必清怪。斗场和水帘密室可原路返回。<br>")
rep("往东走，在石路尽头按「通行」。","沿石路可去苔林，从北路也能绕回码头。")
rep("从码头重新出发？","从码头重新出发？")  # Assert audited reset pane shape
rep("save=fresh();restoreRoom('dock',275,309);","save=fresh();restoreRoom('dock',save.x,save.y);")
rep("restoreRoom(atBoss?'mist':'dock',atBoss?753:292,306);","{const q=m2Pin(atBoss?'arena-return-safe':'dock-spawn');restoreRoom(atBoss?'mist':'dock',q.x,q.y);}")
rep("['回纸雾小径试招',()=>{resumeGame();transition('mist','back');toast('在小径南边的落叶旁：先闪，再按攻击。',3)},'primary'],['留在斗场',resumeGame]",
    "['继续冒险',()=>{resumeGame();toast('步行回纸雾小径的落叶旁：先闪，再按攻击。',3)},'primary']")
span(" case 'left':transition("," case 'ake':shop()", '')
span(" case 'waterfall':hiddenCove=true;"," case 'leaves':toast(",
''' case 'cove':if(!save.clover){
    save.clover=true;save.shards+=4;write();chime();modalBack=resumeGame;
    panel('dialog','HIDDEN CACHE　／　水帘之后','四叶草纸签','箱底放着 4 枚涟漪晶和一张压扁的四叶草。',
         [['把纸签收好',()=>{resumeGame();toast('宝箱已开启；从水帘原路出去。')},'primary']],'可步行回纸雾小径。');
   }break;
''')
# Existing chart mode is only a read-only preview. Avoid legacy 960×540 snapshot warp.
rep("anchorTransition=fromDock&&room==='dock';","anchorTransition=false;")
rep('/* ROOT_QA_HOOK */','/* M2_WORLD_QA_HOOK */')
a.output.parent.mkdir(parents=True,exist_ok=True);a.output.write_text(s,encoding='utf8')
print(f'{a.output.name} {len(s.encode())} bytes sha256={hashlib.sha256(s.encode()).hexdigest()} scene={bool(scene)} front={bool(front)}')
