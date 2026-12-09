module.exports=async({p,ctx,st,seek,move,act,button,shot,report,assert,log})=>{
 const arrow=async keys=>{for(const key of ['w','a','s','d'])if(!keys.includes(key))await p.keyboard.up(key);for(const key of keys)await p.keyboard.down(key)};
 const D=(a,b)=>Math.hypot(a.x-b.x,(a.y-b.y)/.78);
 async function fight(kind,done,maxMs,cozy=false){
  let started=Date.now(), attacks=0, seen=new Set(), first, lastHP=null, taken=false, tookShot=false, dodgeT=0;
  for(let t=0;Date.now()-started<maxMs;t++){
    const a=await st();if(!first)first=a;
    if(a.save.hp<first.save.hp)taken=true;
    if(done(a)){await arrow([]);await p.keyboard.up('j');return {attacks,seen:[...seen],tookDamage:taken}}
    if(a.mode!=='play'){await arrow([]);await p.keyboard.up('j');throw Error('combat stopped: '+JSON.stringify(a).slice(0,950));}
    const live=a.mobs.filter(m=>m.h>0).sort((u,v)=>D(a.p,u)-D(a.p,v));
    if(!live.length){await p.waitForTimeout(100);continue}
    const target=live[0], d=D(a.p,target),dx=target.x-a.p.x,dy=target.y-a.p.y;
    seen.add(target.phase);
    if(lastHP===null||target.h<lastHP)attacks++;lastHP=target.h;
    if(!tookShot&&kind==='boss'&&target.phase==='tell'){await shot('journey-boss-tell');tookShot=true;}
    const approach=[];if(Math.abs(dx)>30)approach.push(dx<0?'a':'d');if(Math.abs(dy)>23)approach.push(dy<0?'w':'s');
    if(target.phase==='tell'&&kind==='boss'&&target.timer<.27&&D(a.p,{x:target.tx,y:target.ty})<66&&a.p.sp>25&&Date.now()-dodgeT>700&&!cozy){
      await p.keyboard.up('j');
      const avoid=a.p.y<316?'w':'s';await arrow([avoid]);await p.keyboard.press('k');dodgeT=Date.now();await p.waitForTimeout(175);continue;
    }
    await arrow(d>48?approach:[]);
    if(d<100&&target.z<42)await p.keyboard.down('j');else await p.keyboard.up('j');
    if(a.save.hp<65&&a.save.tea>0){await p.keyboard.press('e')}
    await p.waitForTimeout(135);
  }
  await arrow([]);await p.keyboard.up('j');throw Error(kind+' fight timed out '+JSON.stringify(await st()).slice(0,900));
 }
 const before=await st();
 const opened=await fight('grove',s=>s.save.grove,45000);
 assert(opened.attacks>0&&opened.seen.some(x=>x!=='idle'));
 log.grove=opened;report('defeated both live grove enemies through movement and attack controls');
 await act(822,307);await seek(s=>s.room==='mist');await act(447,214);await seek(s=>s.cove);await p.keyboard.press('e');await seek(s=>s.save.clover);await shot('journey-secret');report('walked behind the waterfall and opened the optional clover chest');
 if(await button(['把纸签收好']))await seek(s=>s.mode==='play');await p.keyboard.press('e');await seek(s=>!s.cove);
 await act(822,307);await seek(s=>s.room==='arena');
 // Standard-mode evade once and verify real stamina debit.
 const a=await st();await p.keyboard.press('k');const d=await seek(s=>s.p.dodge>0&&s.p.sp<a.p.sp-17,1600);assert(d.p.ifr>0);report('dodge spends stamina and starts the invulnerability window');
 let b;
 try{b=await fight('boss',s=>s.save.boss,90000)}
 catch(e){log.normalFightFailure=e.message;throw e}
 assert(b.attacks>0&&b.seen.includes('tell'));
 log.arena=b;
 await seek(s=>s.save.boss);await p.waitForTimeout(850);await shot('journey-victory');report('defeated live 3-hop boss, earned seal and skill');
 await p.reload();await p.waitForFunction(()=>typeof window.__rippleQA==='function');
 assert(await button([/继续|返航|回到岛上/]),'continue button missing on reload');await seek(s=>s.mode==='play');
 const after=await st();assert(after.save.boss&&after.save.clover&&after.save.grove&&after.save.nodes.includes('n1'));assert.equal(after.room,'arena');
 report('reloaded same local file and continued, secret, room, grove and boss persisted');
};
