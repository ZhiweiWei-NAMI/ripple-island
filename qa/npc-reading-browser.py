"""Actual offline NPC ink/close hit-ownership regression, using an earned 阿壳 save.

Example: python qa/npc-reading-browser.py --html dist/ripple-archipelago.html --sha256 SHA
  --chromium /path/to/chromium --save /path/to/earned-morning-moss.json --case edge844 --out /tmp/proof
Cases: edge844, touch568, touch667, desktop. --expect-old-close runs the rejected candidate
on the historical, numeric in-ink coordinate. Playwright clock only; never inject game input/state.
"""
import argparse, base64, hashlib, json, os, re, time, traceback
from pathlib import Path
from playwright.sync_api import sync_playwright

cli=argparse.ArgumentParser(description=__doc__)
for name in ('html','chromium','save','out'): cli.add_argument('--'+name,type=Path,required=True)
cli.add_argument('--case',choices=['edge844','touch568','touch667','desktop'],required=True)
cli.add_argument('--sha256',required=True)
cli.add_argument('--expect-old-close',action='store_true')
cli.add_argument('--more-gestures',action='store_true',help='After the main matrix, check a long press, real arrow and stale thumb across reopen')
a=cli.parse_args()
sha=lambda f: hashlib.sha256(f.read_bytes()).hexdigest()
assert sha(a.html)==a.sha256
assert sha(a.save)=='981b6f03999af54b177b379f62e48da6fe5714cd4ec0f1520992d10a9b8e0b37', 'expected the pinned, earned first-trade save'
assert not a.expect_old_close or a.case=='edge844'
assert not a.more_gestures or (not a.expect_old_close and a.case!='desktop')
a.out.mkdir(parents=True,exist_ok=False)
w,h={'edge844':(844,390),'touch568':(568,320),'touch667':(667,375),'desktop':(1280,720)}[a.case]
mobile=a.case!='desktop'
motion='no-preference' if a.case in ('touch568','desktop') else 'reduce'
report=dict(html=sha(a.html),save=sha(a.save),size=[w,h],motion=motion,actions={},frames={},network=[],pageErrors=[])
state="""()=>{const o=window.__TIDE_OBSERVE__?.();if(!o)return null;
 const s=o.state,j=o.diary.journey,n=document.querySelector('.ri-npc-talk'),q=c=>n?.querySelector(c);
 return {t:s.tick,panel:o.hud.panel,loaded:o.render.webgl2&&!o.hud.loading,npc:s.context?.id,island:s.journey?.island,
  hp:s.hero.hp,stamina:s.hero.stamina,hero:s.hero.phase,id:n?.dataset.line,page:n?.dataset.page,phase:n&&!n.hidden?n.dataset.phase:null,
  done:n?.dataset.inkComplete==='true',ink:q('.ri-npc-ink')?.textContent,text:q('.ri-npc-announcement')?.textContent,
  footer:q('.ri-npc-turn')?.ariaLabel,focus:document.activeElement?.className,fit:n?.hasAttribute('data-overhead-fit'),
  earned:[j?.tradeStep,j?.flags,j?.crystals,j?.owned,j?.equipment,j?.materials],
  events:s.events.map(e=>[e.kind,e.source,e.id,e.tick]),talks:s.events.filter(e=>e.kind==='npc-talk').map(e=>[e.id,e.tick])};}"""
# Both nominated target and original geometric owner are recorded, before React or pointer capture.
watch="""(()=>{window.__printProof=[];for(const k of ['pointerdown','pointerup','pointermove','pointercancel','click','keydown'])addEventListener(k,e=>{
 if(!e.isTrusted)return;const cls=n=>n?.getAttribute?.('class')??n?.nodeName??null,geom=Number.isFinite(e.clientX)?document.elementFromPoint(e.clientX,e.clientY):null;
 window.__printProof.push({k,pointer:e.pointerId??null,type:e.pointerType??null,key:e.key,detail:e.detail,x:e.clientX,y:e.clientY,target:cls(e.target),geometric:cls(geom),tick:window.__TIDE_OBSERVE__?.()?.state.tick});
 },true);})();"""
geom="""xy=>{const n=document.querySelector('.ri-npc-talk'),rect=c=>n.querySelector(c).getBoundingClientRect().toJSON(),hit=document.elementFromPoint(...xy);
 return {xy,actual:hit.className,insideCard:!!hit.closest('.ri-npc-card'),button:hit.closest('button')?.className??null,ink:rect('.ri-npc-ink'),line:rect('.ri-npc-line'),exit:rect('.ri-npc-exit'),arrow:rect('.ri-npc-turn'),card:rect('.ri-npc-card')};}"""
def run(b):
 c=b.new_context(offline=True,is_mobile=mobile,has_touch=mobile,locale='zh-CN',viewport={'width':w,'height':h},device_scale_factor=1,reduced_motion=motion)
 c.add_init_script(watch);p=c.new_page();cd=c.new_cdp_session(p);p.set_default_timeout(6000)
 p.on('pageerror',lambda e:report['pageErrors'].append(str(e)));p.on('request',lambda r:report['network'].append(r.url) if r.url.startswith(('http:','https:','ws:','wss:')) else None)
 p.clock.install(time='2026-12-10T01:00:00Z');p.clock.pause_at('2026-12-10T01:00:02Z');p.goto(a.html.resolve().as_uri()+'#observe',wait_until='load')
 now=lambda:p.evaluate(state);ms=p.clock.run_for
 def note(key,shot=False):
  s=now();report['actions'][key]=s
  if shot:
   f=a.out/(key+'.png');f.write_bytes(base64.b64decode(cd.send('Page.captureScreenshot',{'format':'png','fromSurface':True})['data']));report['frames'][f.name]=sha(f)
  print(key,s['t'],s['id'],s['page'],s['phase'],s['ink'],flush=True);return s
 def until(predicate):
  for _ in range(110):
   s=now()
   if s and predicate(s):return s
   ms(18)
  raise AssertionError(now())
 def loc(v): return p.locator(v).first if isinstance(v,str) else v
 def center(v):
  r=loc(v).bounding_box();assert r,v;return [r['x']+r['width']/2,r['y']+r['height']/2]
 def hitxy(xy):(p.touchscreen.tap if mobile else p.mouse.click)(*xy)
 def hit(v):
  e=loc(v);e.evaluate("el=>el.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})");xy=center(e)
  assert e.evaluate('(n,p)=>n.contains(document.elementFromPoint(...p))',xy), (v,xy)
  hitxy(xy)
 def named(s):return p.get_by_role('button',name=re.compile('^'+s+'$')).first
 def finger(t,points=()):cd.send('Input.dispatchTouchEvent',{'type':'touch'+t,'touchPoints':[{'id':i,'x':x,'y':y} for i,x,y in points]})
 def fresh():
  if mobile:hit('button[data-command=interact]')
  else:p.keyboard.press('e')
  return until(lambda z:z['phase']=='present' and not z['done'])
 def safe():
  return p.locator('.ri-npc-line').evaluate("n=>{const r=n.getBoundingClientRect();return [r.left+.19*r.width,r.top+.43*r.height]}")
 def inkspot():
  return p.locator('.ri-npc-ink').evaluate("n=>{const r=document.createRange(),t=n.firstChild;r.setStart(t,t.length-1);r.setEnd(t,t.length);const g=r.getBoundingClientRect();return [g.left+g.width/2,g.top+g.height/2]}")
 def trace(key,i):report.setdefault('gestures',{})[key]=p.evaluate('i=>__printProof.slice(i)',i)
 def assert_live(s,page,done):
  assert (s['phase'],s['id'],s['page'],s['done'],s['earned'],s['hp'],s['stamina'],s['hero'])==('present',first,str(page),done,reward,100,100,'idle'),s
 def missed(key):
  ms(35);s=note(key);assert_live(s,1,True);assert len(s['talks'])==1
 try:
  until(lambda z:z['loaded'] and z['panel']=='title');hit('.ripple-launch-play');ms(100);until(lambda z:z['panel']=='playing');hit('.pf-pause');ms(35);hit(named('管理游记'));ms(35)
  with p.expect_file_chooser() as choose:hit(named('导入 JSON'))
  choose.value.set_files(str(a.save));ms(80);hit(named('确认读入'));ms(75);until(lambda z:z['panel']=='pause' and z['island']=='morning-moss')
  hit(p.get_by_role('button',name=re.compile('^继续前行')).first);ms(240);until(lambda z:z['panel']=='playing' and z['npc']=='trade')
  s=note('00-stall');assert s['earned'][0]==0 and s['phase'] is None
  fresh();s=note('01-partial',True);reward=s['earned'];first=s['id'];assert_live(s,1,False);assert 0<len(s['ink'])<len(s['text']) and reward[:2]==[1,['trade:0']]
  if mobile:hitxy(safe())
  else:p.keyboard.press('e')
  ms(35);s=note('02-full');assert_live(s,1,True);assert s['ink']==s['text'] and len(s['talks'])==1
  if a.case=='edge844':
   for _ in range(55):
    if now()['t']>=26:break
    ms(4)
   s=note('03-exact-before',True);assert s['t']==26
   xy=[434.375,225.359375];g=p.evaluate(geom,xy);report['edge']=g
   assert g['actual']=='ri-npc-ink' and g['button'] is None and 0<g['exit']['top']-xy[1]<14,g
   i=p.evaluate('__printProof.length');hitxy(xy);ms(35);s=note('04-exact-after',True);trace('exact',i)
   ev=report['gestures']['exact'];assert ev[0]['k']=='pointerdown' and abs(ev[0]['x']-xy[0])<.01 and abs(ev[0]['y']-xy[1])<.01
   if a.expect_old_close:
    assert s['phase']!='present' and s['page']=='1' and ev[0]['target']=='ri-npc-exit' and ev[-1]['target']=='ri-npc-exit' and ev[-1]['y']>=g['exit']['top'],(s,ev)
    report['result']='Reproduced old, adjusted × from inside ink';return
  elif mobile:
   # Native cancellation and excursions cannot advance the paper or fire × on return.
   for key,point in [('body',safe()),('x',center('.ri-npc-exit'))]:
    finger('Start',[(51,*point)]);finger('Cancel');missed(key+'-cancel')
    point=safe() if key=='body' else center('.ri-npc-exit');finger('Start',[(52,*point)]);finger('Move',[(52,point[0]+34,point[1])]);finger('Move',[(52,*point)]);finger('End');missed(key+'-drag-return')
   s=note('03-safe-before',True);xy=inkspot();g=p.evaluate(geom,xy);assert g['insideCard'] and g['button'] is None,g
   report['smallInk']=g;i=p.evaluate('__printProof.length')
   if a.more_gestures:hit('.ri-npc-turn')
   else:hitxy(xy)
   ms(35);s=note('04-safe-after',True);trace('physical-arrow' if a.more_gestures else 'small-ink',i)
  else:
   focus=[]
   for _ in range(80):
    p.keyboard.press('Tab')
    f=p.evaluate("()=>{const n=document.activeElement;return n.closest('.ri-npc-talk')?[n.className,n.matches(':focus-visible'),getComputedStyle(n).outlineWidth]:null}")
    if f and (not focus or focus[-1][0]!=f[0]):
     focus.append(f);note('focus-'+f[0],True)
    if len(focus)==2:break
   assert [x[0] for x in focus]==['ri-npc-exit','ri-npc-turn'] and all(x[1] and x[2]!='0px' for x in focus),focus
   report['focus']=focus;p.keyboard.press('Enter');ms(35);s=note('04-enter-turned',True)
  assert_live(s,2,False);assert len(s['talks'])==2
  if mobile:hitxy(safe())
  else:p.keyboard.press('e')
  ms(35);s=note('05-final-ink');assert_live(s,2,True)
  for _ in range(2):hitxy(inkspot());ms(35)
  s=note('06-final-ink-stays',True);assert_live(s,2,True);assert len(s['talks'])==2
  if mobile:
   # A held first thumb over attack plus an explicit X on another thumb.
   attack=[71,*center('button[data-command=attack]')];finger('Start',[attack]);ms(18)
   xy=center('.ri-npc-exit');g=p.evaluate(geom,xy);assert g['button']=='ri-npc-exit';report['x']=g
   i=p.evaluate('__printProof.length');other=[72,*xy];finger('Start',[attack,other]);finger('End',[other]);ms(220)
   s=note('07-real-x');trace('explicit-second-x',i);assert s['phase']!='present';finger('End');ms(105)
  else:p.keyboard.press('e');ms(180);s=note('07-terminal-e');assert s['phase']!='present'
  s=fresh();assert s['id']!=first and s['page']=='1' and s['earned']==reward
  xy=center('.ri-npc-exit');report['positiveX']=p.evaluate(geom,xy);i=p.evaluate('__printProof.length')
  hit('.ri-npc-exit');ms(35);s=note('08-direct-x-closes',True);trace('explicit-center',i)
  assert s['phase']!='present' and s['earned']==reward and s['hp']==s['stamina']==100 and s['hero']=='idle'
  assert len(s['talks'])==3 and not [e for e in s['events'] if e[0] in ('swing','slash','charge','attack','dodge','sprint','block','hit','pickup')]
  if a.more_gestures:
   ms(180);s=fresh();second=s['id'];hit('.ri-npc-turn');ms(35);s=note('09-physical-arrow-reveals');assert (s['id'],s['done'],s['page'])==(second,True,'1')
   held=[81,*safe()];finger('Start',[held]);ms(475);time.sleep(.49);finger('End');ms(35);s=note('10-hold-does-not-turn');assert s['page']=='1' and s['phase']=='present'
   # This is an earned revisit: its guidance is a single page, unlike the first trade.
   # Its footer correctly says close, not next. The earlier first-trade arm exercised next.
   assert s['footer']=='合上对话'
   held=[82,*safe()];finger('Start',[held]);other=[83,*center('.ri-npc-turn')];finger('Start',[held,other]);finger('End',[other]);ms(200)
   s=note('11-second-arrow-closes');assert s['phase']!='present'
   other=[84,*center('button[data-command=interact]')];finger('Start',[held,other]);finger('End',[other])
   q=until(lambda z:z['phase']=='present' and z['id']!=second and not z['done']);finger('End');ms(35);s=note('14-old-thumb-no-new-read')
   assert s['id']==q['id'] and s['page']=='1' and not s['done'] and s['earned']==reward and s['hp']==s['stamina']==100
  report['result']='PASS scoped native paper, explicit controls, earned reward unchanged (not a formal tick)'
 finally:
  report['trustedInput']=p.evaluate('__printProof');c.close()
try:
 with sync_playwright() as pw:
  path=a.chromium.resolve()
  b=pw.chromium.launch(executable_path=str(path),args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking'],env=dict(os.environ,LD_LIBRARY_PATH=str(path.parent),VK_ICD_FILENAMES=str(path.parent/'vk_swiftshader_icd.json')))
  report['browser']=b.version
  try:run(b)
  finally:b.close()
 assert not report['pageErrors'] and not report['network'],report
except Exception:
 report['exception']=traceback.format_exc();raise
finally:(a.out/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=1))
