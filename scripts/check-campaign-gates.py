"""Player-facing gate regressions on the exact offline file. First run
RIPPLE_ROUTE_EVIDENCE=/tmp/ripple-earned npm test to earn the 0/4/5 checkpoint
inputs through normal controls. Imports are genuine menu actions, not a fresh
human playthrough. Requires Python Playwright, never edits a successful save."""
import argparse,hashlib,json,math,re
from pathlib import Path
from playwright.sync_api import sync_playwright
a=argparse.ArgumentParser();a.add_argument('file',type=Path);a.add_argument('earned',type=Path);a.add_argument('--browser');a.add_argument('--out',type=Path,default=Path('qa/device-check/gates'));a=a.parse_args();a.out.mkdir(parents=True,exist_ok=True)
output={'sha256':hashlib.sha256(a.file.read_bytes()).hexdigest(),'cases':{}}
def view(page):return page.evaluate('window.__TIDE_OBSERVE__()')
def wait(page,expr,arg=None):page.wait_for_function('(arg)=>{const o=window.__TIDE_OBSERVE__?.();return !!o&&('+expr+')}',arg=arg,timeout=20000,polling=23)
def run(br,name):
 ctx=br.new_context(offline=True,viewport={'width':916,'height':526},device_scale_factor=1)
 p=ctx.new_page();r=output['cases'][name]={'requests':[],'errors':[],'samples':[]};p.on('request',lambda req:r['requests'].append(req.url[:130]));p.on('pageerror',lambda e:r['errors'].append(str(e)))
 def snap(tag):
  o=view(p);s=o['state'];j=s['journey'];h=s['hero'];r['samples'].append({'tag':tag,'tick':s['tick'],'island':j['island'],'travel':j['travel'],'seals':len(j['keys']),'context':s['context'],'hp':h['hp'],'stamina':h['stamina'],'x':h['x'],'z':h['z'],'events':[e['kind'] for e in s['events'][-8:]]});p.screenshot(path=str(a.out/(name+'-'+tag+'.png')),timeout=16000);return o
 try:
  path=a.earned/(name+'.json');r['earnedInputSHA256']=hashlib.sha256(path.read_bytes()).hexdigest()
  p.goto(a.file.resolve().as_uri()+'#observe');p.get_by_role('button',name=re.compile('踏上旅途')).click();wait(p,"o.state.tick>2");p.keyboard.press('Escape');p.get_by_role('button',name='管理游记').click();p.get_by_label('导入游记文件').set_input_files(str(path));p.get_by_role('group',name='确认替换进度').wait_for();p.get_by_role('button',name='确认读入').click();p.get_by_role('button',name=re.compile('继续前行')).click();wait(p,"o.hud.panel==='playing'");d=snap('arrived');s=d['state'];j=s['journey'];h=s['hero']
  if name.startswith('center'):
   n=int(name.split('-')[-1]);assert len(j['keys'])==n and j['region']=='sea' and s['context']['id']==('dock-sealed:' if n<5 else 'dock-in:')+'lighthouse-center'
   p.keyboard.press('e')
   if n<5:
    wait(p,"o.hud.hint.includes(arg+' 枚钥印')",str(5-n));d=snap('denied');assert d['state']['journey']['region']=='sea' and 'lighthouse-center' not in d['state']['journey']['visited']
    p.keyboard.down('a');p.keyboard.down('s');wait(p,"Math.hypot(o.state.hero.x-arg[0],o.state.hero.z-arg[1])>2.5",[h['x'],h['z']]);p.keyboard.up('s');p.keyboard.up('a');snap('free-to-sail')
   else:
    wait(p,"o.state.journey.island==='lighthouse-center'&&o.state.journey.region==='land'&&!o.state.journey.transition");d=snap('landed');assert d['state']['boss'] is None
  else:
   assert s['context']['id']=='updraft' and len(j['keys'])==5;st=h['stamina'];p.keyboard.down('k');wait(p,"o.state.journey.gliding&&o.state.events.some(e=>e.kind==='glide-start')");p.keyboard.up('k');p.keyboard.down('w');wait(p,"o.state.hero.stamina<arg-5",st);p.keyboard.up('w');snap('held-K-flight');p.keyboard.press('k');wait(p,"!o.state.journey.gliding&&o.state.events.some(e=>e.kind==='glide-end')");snap('stowed')
  assert all(url.startswith('file:///') for url in r['requests']) and not r['errors'];r['result']='PASS'
 except Exception as e:r['result']='HOLD '+repr(e)
 finally:print(name,r['result'],flush=True);ctx.close()
with sync_playwright() as pw:
 br=pw.chromium.launch(executable_path=a.browser,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
 for k in ('center-harbor-0','center-harbor-4','center-harbor-5','wind-launch'):run(br,k)
 br.close()
(a.out/'results.json').write_text(json.dumps(output,ensure_ascii=False,indent=2));assert all(r['result']=='PASS' for r in output['cases'].values())
