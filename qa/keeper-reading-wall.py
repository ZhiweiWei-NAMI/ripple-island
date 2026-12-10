"""Foreground, native key and real wall-clock proof of a persistent reader; never steps or writes the game."""
import argparse, base64, hashlib, json, re, sys, time, traceback
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from _qa_browser_runtime import add_browser_args, renderer_lock, launch

cli=argparse.ArgumentParser(description=__doc__)
for name in ('html','save','out'): cli.add_argument('--'+name,required=True,type=Path)
cli.add_argument('--sha256',required=True)
add_browser_args(cli);a=cli.parse_args()
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
assert sha(a.html)==a.sha256
assert sha(a.save)=='981b6f03999af54b177b379f62e48da6fe5714cd4ec0f1520992d10a9b8e0b37'
a.out.mkdir(parents=True,exist_ok=False)
report=dict(html=sha(a.html),earned_save=sha(a.save),size=[960,540],clock='native wall time; no clock overrides',events=[],errors=[],network=[],shots={},samples=[])
read="""()=>{const o=window.__TIDE_OBSERVE__?.();if(!o)return null;
const s=o.state,j=s.journey,n=document.querySelector('.ri-npc-talk'),q=c=>n?.querySelector(c);
return {tick:s.tick,epoch:s.epoch,loaded:!!o.render.webgl2&&!o.hud.loading,panel:o.hud.panel,hidden:document.hidden,ctx:s.context?.id,region:j.region,
 id:n?.dataset.line,page:n?.dataset.page,footer:q('.ri-npc-turn')?.getAttribute('aria-label'),full:q('.ri-npc-announcement')?.textContent,
 ink:q('.ri-npc-ink')?.textContent,done:n?.dataset.inkComplete==='true',present:!!n&&!n.hidden&&n.dataset.phase==='present',
 x:s.hero.x,z:s.hero.z,hp:s.hero.hp,sp:s.hero.stamina,phase:s.hero.phase,trade:j.tradeStep,flags:j.flags,crystals:j.crystals,owned:j.owned,
 actions:s.events.filter(e=>['npc-talk','swing','hit','whiff','guard','dodge','heavy-start','heavy-impact','charge'].includes(e.kind)).map(e=>[e.kind,e.id,e.tick,e.source])};}"""
watch="""window.__b04Keys=[];for(const kind of ['keydown','keyup'])addEventListener(kind,e=>{if(e.isTrusted)window.__b04Keys.push({kind,code:e.code,repeat:e.repeat,t:Math.round(performance.now()),tick:window.__TIDE_OBSERVE__?.()?.state.tick})},true);"""
def run(browser):
 c=browser.new_context(offline=True,viewport={'width':960,'height':540},device_scale_factor=1,locale='zh-CN',reduced_motion='no-preference')
 c.add_init_script(watch);p=c.new_page();cd=c.new_cdp_session(p);p.set_default_timeout(17500)
 p.on('pageerror',lambda e:report['errors'].append(str(e)))
 p.on('request',lambda r:report['network'].append(r.url) if re.match('^(https?|wss?):',r.url) else None)
 get=lambda:p.evaluate(read)
 def wait(fn,label,timeout=40):
  end=time.monotonic()+timeout
  while time.monotonic()<end:
   q=get()
   if q is not None and fn(q):return q
   p.wait_for_timeout(47)
  raise AssertionError((label,get()))
 def hit(q):
  if isinstance(q,str):q=p.locator(q).first
  q.wait_for(state='visible');q.evaluate("n=>n.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})")
  r=q.bounding_box();assert r;pt=[r['x']+r['width']/2,r['y']+r['height']/2]
  assert q.evaluate('(n,pt)=>n.contains(document.elementFromPoint(...pt))',pt)
  p.mouse.click(*pt)
 def named(n):return p.get_by_role('button',name=re.compile('^'+n+'$')).first
 def shot(label):
  f=a.out/(label+'.png');f.write_bytes(base64.b64decode(cd.send('Page.captureScreenshot',{'format':'png','fromSurface':True})['data']))
  report['shots'][f.name]=sha(f)
 def record(label,q=None):
  q=get() if q is None else q;report['events'].append({'case':label,'wall':round(time.monotonic()-start,3),'state':q})
  print(label,q['tick'],q.get('id'),q.get('page'),q['present'],q['panel'],flush=True);return q
 start=time.monotonic()
 try:
  p.goto(a.html.resolve().as_uri()+'#observe',wait_until='load')
  wait(lambda q:q['panel']=='title' and q['loaded'],'title');hit('.ripple-launch-play')
  wait(lambda q:q['panel']=='playing','start');hit('.pf-pause');hit(named('管理游记'))
  with p.expect_file_chooser() as picker:hit(named('导入 JSON'))
  picker.value.set_files(str(a.save));hit(named('确认读入'))
  wait(lambda q:q['panel']=='pause' and q['ctx']=='trade','freshly imported stall')
  hit(p.get_by_role('button',name=re.compile('^继续前行')).first)
  q=wait(lambda q:q['panel']=='playing' and q['ctx']=='trade','live stall')
  assert not q['present'] and q['trade']==0;record('stall',q)
  p.keyboard.press('e');q=wait(lambda q:q['present'],'rendered first line');record('open',q)
  line=q['id'];t=q['tick'];w0=time.monotonic();snap=(q['x'],q['z']);earned=(q['trade'],q['flags'],q['crystals'],q['owned'])
  assert earned[0]==1 and q['page']=='1' and q['hp']==q['sp']==100
  shot('01-open');times=[];maxd=0
  while True:
   z=get();w=time.monotonic()-w0;d=((z['x']-snap[0])**2+(z['z']-snap[1])**2)**.5;maxd=max(maxd,d)
   assert z['present'] and not z['hidden'] and z['panel']=='playing' and (z['id'],z['page'])==(line,'1'),z
   assert (z['trade'],z['flags'],z['crystals'],z['owned'])==earned and z['hp']==z['sp']==100 and d<.02,z
   times.append(w);report['samples'].append([z['tick'],round(w,3),z['id'],z['page'],z['done']])
   if z['tick']-t>=930:break
   assert w<105,('insufficient unmodified ticks',z);p.wait_for_timeout(78)
  report['idle']={'ticks':z['tick']-t,'real_s':round(w,3),'samples':len(times),'max_drift_m':round(maxd,7)}
  record('still-reading',z);assert z['done'] and z['full']==z['ink'];shot('02-still-after-930')
  # Explicit next and terminal E each resolve through the same game entry.
  p.keyboard.press('e');q=wait(lambda q:q['present'] and q['id']==line and q['page']=='2' and q['done'],'turned, visible complete page two')
  record('explicit-page-2',q);shot('03-turned')
  while q['footer']=='下一句':
   prev=q['page'];p.keyboard.press('e');q=wait(lambda n:n['present'] and n['id']==line and n['page']!=prev and n['done'],'turned extra page')
  assert q['footer']=='合上对话';p.keyboard.press('e');record('explicit-terminal-e',wait(lambda q:not q['present'],'terminal E closed'))
  p.keyboard.press('e');q=record('revisit',wait(lambda q:q['present'] and q['id']!=line,'new session'))
  assert (q['trade'],q['flags'],q['crystals'],q['owned'])==earned
  p.keyboard.down('j');q=wait(lambda z:z['tick']>=q['tick']+3,'held J in reader')
  p.keyboard.down('Escape');p.keyboard.down('Escape')  # second Chromium keydown carries repeat=true; no release yet
  q=record('one-escape-no-pause',wait(lambda q:not q['present'] and q['panel']=='playing','Esc closed only paper'))
  q=record('held-and-autorepeated',wait(lambda z:z['tick']>=q['tick']+18,'stale J beyond lock'))
  assert not q['present'] and q['panel']=='playing' and not any(e[0] in ('swing','hit','charge','heavy-start') for e in q['actions'])
  assert q['hp']==q['sp']==100 and (q['trade'],q['flags'],q['crystals'],q['owned'])==earned;shot('04-esc-still-playing')
  p.keyboard.up('Escape');p.keyboard.up('j');q=wait(lambda z:z['tick']>=q['tick']+2,'released')
  p.keyboard.press('j');q=record('fresh-j-only',wait(lambda z:len([e for e in z['actions'] if e[0]=='swing'])==1,'fresh swing'))
  p.keyboard.press('Escape');q=record('no-reader-escape-pauses',wait(lambda z:z['panel']=='pause','normal pause'))
  assert not q['present'];shot('05-normal-pause')
  report['keys']=p.evaluate('window.__b04Keys')
  assert [k['repeat'] for k in report['keys'] if k['kind']=='keydown' and k['code']=='Escape']==[False,True,False],report['keys']
  assert not report['errors'] and not report['network']
  report['result']='PASS: observed idle/paging, keyboard cancel alone and fresh pause; not a formal plan tick'
 finally:c.close()
print('Waiting for per-case renderer lock',flush=True)
try:
 with renderer_lock(a.renderer_lock),sync_playwright() as pw:
  b=launch(pw,a,['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking'])
  report['browser']=b.version
  try:run(b)
  finally:b.close()
except Exception:
 report['exception']=traceback.format_exc();raise
finally:(a.out/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=1))
