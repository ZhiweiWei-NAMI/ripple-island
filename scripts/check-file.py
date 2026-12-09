"""Black-box checks for the single shipped file, entirely offline.
Usage: python scripts/check-file.py dist/ripple-archipelago.html [--browser PATH]
Python Playwright is needed by this optional test only. All actions are browser
keys, pointer contacts and menu actions. #observe only returns detached copies.
"""
import argparse, hashlib, json, math, re, time
from pathlib import Path
from playwright.sync_api import sync_playwright
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('file',type=Path);p.add_argument('--browser');p.add_argument('--out',type=Path,default=Path('qa/device-check'));p.add_argument('--mode',choices=['all','desktop','touch','blocked'],default='all');p.add_argument('--shots',action='store_true')
a=p.parse_args();src=a.file.resolve();a.out.mkdir(parents=True,exist_ok=True)
report={'sha256':hashlib.sha256(src.read_bytes()).hexdigest(),'bytes':src.stat().st_size,'runs':{}}
metrics="""(()=>{const storage=[],attempts=[],db=[],actualInputs=[];try{if(localStorage.getItem('unrelated-era')===null)localStorage.setItem('unrelated-era','old/value:そのまま');for(const m of ['getItem','setItem','removeItem','clear']){const o=Storage.prototype[m];Storage.prototype[m]=function(...k){storage.push([m,k[0]||'']);return o.apply(this,k)}}}catch{};const old=window.fetch;window.fetch=function(...v){attempts.push('fetch:'+String(v[0]).slice(0,70));return old.apply(this,v)};const xo=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(...v){attempts.push('xhr:'+String(v[1]).slice(0,70));return xo.apply(this,v)};const op=IDBFactory.prototype.open;IDBFactory.prototype.open=function(name,...v){db.push(name);return op.call(this,name,...v)};for(const k of ['keydown','keyup','pointerdown','pointerup'])window.addEventListener(k,e=>{if(e.isTrusted){actualInputs.push(e.code||e.pointerType);if(actualInputs.length>100)actualInputs.shift()}},{capture:true});window.__offlineTestLog=()=>({attempts:[...attempts],db:[...db],storage:[...storage],actualInputs:[...actualInputs]})})()"""
def obs(p): return p.evaluate('window.__TIDE_OBSERVE__()')
def wait(p,s,arg=None,timeout=17000):p.wait_for_function("(arg)=>{const o=window.__TIDE_OBSERVE__?.();return !!o&&("+s+")}",arg=arg,timeout=timeout,polling=23)
def snap(p,log,name):
 d=obs(p);s=d['state'];j=s['journey'];h=s['hero'];log.setdefault('steps',[]).append(dict(label=name,t=s['tick'],region=j['region'],travel=j['travel'],island=j['island'],cx=round(h['x'],3),cz=round(h['z'],3),phase=h['phase'],keys=len(j['keys']),tea=d['diary']['tea'],render=d['render'],input=d['hud']['input']))
 if a.shots:p.screenshot(path=str(a.out/(log['name']+'-'+name+'.png')),timeout=16000)
 return d
def run(browser,mode):
 touch=mode=='touch';blocked=mode=='blocked';ctx=browser.new_context(offline=True,viewport={'width':844 if touch else 920,'height':390 if touch else 530},is_mobile=touch,has_touch=touch,device_scale_factor=1,accept_downloads=True)
 ctx.add_init_script(metrics)
 if blocked:ctx.add_init_script("Object.defineProperty(window,'indexedDB',{configurable:true,get(){throw new DOMException('Storage unavailable in this profile','SecurityError')}})")
 pg=ctx.new_page();log={'name':mode,'requests':[],'errors':[],'console':[]};report['runs'][mode]=log
 pg.on('request',lambda r:log['requests'].append(r.url[:130]))
 pg.on('pageerror',lambda e:log['errors'].append(str(e)))
 pg.on('console',lambda m:log['console'].append(m.text[:210]) if m.type=='error' else None)
 try:
  pg.goto(src.as_uri()+'#observe');btn=pg.get_by_role('button',name=re.compile('踏上旅途'));btn.wait_for(timeout=25000);btn.tap() if touch else btn.click();wait(pg,"o.state.tick>=9&&o.hud.panel==='playing'");d=snap(pg,log,'start');s=d['state'];h=s['hero'];assert d['render']['webgl2'] and len(s['journey']['keys'])==0 and s['context']['id']=='dock'
  if touch:
   joy=pg.locator('[data-joy]').bounding_box();atk=pg.locator('[data-command="attack"]').bounding_box();sess=ctx.new_cdp_session(pg)
   pt={'id':1,'x':joy['x']+joy['width']*.77,'y':joy['y']+joy['height']*.23};second={'id':2,'x':atk['x']+atk['width']*.5,'y':atk['y']+atk['height']*.5}
   def push(kind,pts):sess.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':pts})
   push('touchStart',[pt]);wait(pg,'Math.hypot(o.state.hero.x-arg[0],o.state.hero.z-arg[1])>.34',[h['x'],h['z']]);push('touchStart',[pt,second]);wait(pg,"o.state.events.some(e=>e.kind==='swing')");push('touchEnd',[]);wait(pg,"o.hud.input==='touch'");snap(pg,log,'two-contacts')
   wait(pg,"o.state.hero.phase==='idle'||o.state.hero.phase==='walk'");pg.locator('[data-command="dodge"]').tap();wait(pg,"o.state.events.some(e=>e.kind==='dodge')");pg.get_by_role('button',name='暂停并打开手记').tap();wait(pg,"o.hud.panel==='pause'");ts=obs(pg)['state']['tick'];pg.wait_for_timeout(400);assert obs(pg)['state']['tick']==ts
  elif not blocked:
   pg.keyboard.press('e');wait(pg,"o.state.journey.travel==='boat'&&!o.state.journey.transition");d=snap(pg,log,'boarded');assert math.hypot(d['state']['hero']['x']-h['x'],d['state']['hero']['z']-h['z'])>1
   pg.keyboard.press('e');wait(pg,"o.state.journey.region==='land'&&!o.state.journey.transition");snap(pg,log,'landed')
   pg.keyboard.press('j');wait(pg,"o.state.events.some(e=>e.kind==='swing')");wait(pg,"['idle','walk'].includes(o.state.hero.phase)");pg.keyboard.press('Space');wait(pg,"o.state.events.some(e=>e.kind==='dodge')");snap(pg,log,'slash-dodge')
   pg.keyboard.press('Escape');wait(pg,"o.hud.panel==='pause'")
  else:
   assert d['hud']['storage']=='仅本次';pg.keyboard.press('Escape');wait(pg,"o.hud.panel==='pause'")
  pg.get_by_role('button',name='管理游记').click();pg.get_by_role('button',name='保存到本机').click()
  with pg.expect_download() as dw:pg.get_by_role('button',name='导出 JSON').click()
  saved=a.out/(mode+'-earned-export.json');dw.value.save_as(str(saved));diary=json.loads(saved.read_text());assert diary['island']=='archipelago' and diary['version']==2
  first=pg.evaluate('window.__offlineTestLog()');assert first['actualInputs'] and not first['attempts'] and not first['storage'];log['firstWire']=first
  pg.reload();target='踏上旅途' if blocked else '继续游记';b=pg.get_by_role('button',name=re.compile(target));b.wait_for(timeout=21000);b.click();wait(pg,"o.state.tick>=4&&o.hud.panel==='playing'");d=snap(pg,log,'reopened');assert d['hud']['resumed']!=blocked
  if not blocked:assert math.hypot(d['state']['hero']['x']-diary['hero']['x'],d['state']['hero']['z']-diary['hero']['z'])<.13
  if blocked:
   pg.keyboard.press('Escape');pg.get_by_role('button',name='管理游记').click();pg.get_by_label('导入游记文件').set_input_files(str(saved));pg.get_by_role('group',name='确认替换进度').wait_for();pg.get_by_role('button',name='确认读入').click();wait(pg,"o.hud.storage==='仅本次'&&o.hud.resumed");snap(pg,log,'backup-restored')
  secondlog=pg.evaluate('window.__offlineTestLog()');assert not secondlog['attempts'] and not secondlog['storage'];assert all(name=='ripple.archipelago.campaign.offline.v2' for name in first['db']+secondlog['db'])
  assert pg.evaluate("localStorage.getItem('unrelated-era')")=='old/value:そのまま';assert not log['errors'] and not log['console'] and all(r.startswith('file:///') for r in log['requests'])
  log['result']='PASS';print(mode,'PASS',flush=True)
 except Exception as e:log['result']='HOLD '+repr(e);print(mode,log['result'],flush=True)
 finally:ctx.close()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=a.browser,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
 for mode in (['desktop','touch','blocked'] if a.mode=='all' else [a.mode]):run(b,mode)
 b.close()
(a.out/'results.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
if any(v['result']!='PASS' for v in report['runs'].values()):raise SystemExit(1)
