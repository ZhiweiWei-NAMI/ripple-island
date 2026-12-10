#!/usr/bin/env python3
"""Independent narrow bell/quest-card verification with actual touch inputs.

A passive render observer reads the submitted Three scene. Game/UI state is brought in
only through import, position via native events, task toggle and interaction via touch.
"""
from argparse import ArgumentParser
from pathlib import Path
from hashlib import sha256
from math import dist
import sys, base64, json, traceback
from playwright.sync_api import sync_playwright
from _qa_browser_runtime import add_browser_args, launch, renderer_lock
cli=ArgumentParser()
cli.add_argument('old',type=Path)
cli.add_argument('new',type=Path)
cli.add_argument('out',type=Path)
cli.add_argument('--diary',type=Path,required=True,help='authorized genuine pre-middle-bell game export, two earlier seals and a fresh bell puzzle')
cli.add_argument('--instrument',type=Path,required=True,help='local approved passive Three submitted-frame observer supporting __PAPER_NOTES_FRAME__')
cli.add_argument('--width-only',type=int,choices=[568,667,844],help='single viewport A/B smoke only')
add_browser_args(cli)
opts=cli.parse_args()
D=opts.out;D.mkdir(parents=True,exist_ok=False)
save=opts.diary
h=lambda x:sha256(x.read_bytes()).hexdigest()
init=opts.instrument.read_text()+"""
window.__a6Inputs=[];for(const k of ['pointerdown','pointerup','pointercancel'])
 addEventListener(k,e=>__a6Inputs.push([k,e.pointerType,e.isTrusted,e.pointerId,e.target.closest('button')?.dataset.command,e.target.closest('button')?.className?.toString()]),true);
"""
READ="""()=>{const o=window.__TIDE_OBSERVE__(),s=o.state,j=s.journey,q=document.querySelector('.q-task'),sw=q.querySelector('.q-task-switch'),label=q.querySelector('.q-task-pocket-label'),d=__PAPER_NOTES_FRAME__();
 const r=q.getBoundingClientRect(),box=[r.x,r.y,r.right,r.bottom],hits=add=>{const [l,t,r,b]=add;return document.elementFromPoint((l+r)/2,(t+b)/2)?.tagName};
 return {tick:s.tick,frame:d?.t,mode:document.querySelector('[data-frontend]')?.dataset.frontend,context:s.context?.id??null,coord:[s.hero.x,s.hero.z],
 stage:j.puzzles['purple-bell']??0,crystals:j.crystals,seals:j.keys,flags:j.flags,track:sw.getAttribute('aria-pressed'),compact:!!label&&getComputedStyle(label).display!=='none',box,ports:[...q.querySelectorAll('button')].map(e=>{const r=e.getBoundingClientRect();return [r.width,r.height,e.getAttribute('aria-label')]}),
 projected:d?.bodies.map(v=>v.px),targets:d?.bodies.map(v=>hits(v.px)),notes:d?.notes,events:s.events.filter(x=>x.kind==='chime-strike').map(e=>[e.kind,e.targetId,e.chimeResult])};
}"""
summary={'files':{'before':h(opts.old),'after':h(opts.new)},'save':h(save),'method':'Offline Chromium ANGLE, native touch inputs, no state injection. Read-only projection and tick extraction. No hardware claim.','arms':{},'paired':{}}
def dump(): (D/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
def area(a,b):return max(0,min(a[2],b[2])-max(a[0],b[0]))*max(0,min(a[3],b[3])-max(a[1],b[1]))
def cover(r):return [round(100*area(r['box'],b)/area(b,b),3) for b in r['projected']]
for w,ht in [(568,320),(667,375),(844,390)]:
 if opts.width_only and w!=opts.width_only:continue
 for build,path in [('before',opts.old),('after',opts.new)]:
  key=f'{build}-{w}';R=summary['arms'][key]={'viewport':[w,ht],'errors':[],'network':[]}
  try:
   print('waiting-renderer',key,flush=True)
   with renderer_lock(opts.renderer_lock):
    with sync_playwright() as p0:
     b=launch(p0,opts,['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
     c=b.new_context(viewport={'width':w,'height':ht},has_touch=True,is_mobile=True,device_scale_factor=1,locale='zh-CN',offline=True);c.add_init_script(init)
     p=c.new_page();p.set_default_timeout(6000);cd=c.new_cdp_session(p)
     p.on('pageerror',lambda e:R['errors'].append(str(e)));c.on('request',lambda q:R['network'].append(q.url) if q.url.startswith(('http:','https:','ws:','wss:'))else None)
     ms=p.clock.run_for
     def wait(fn):
      for _ in range(105):
       z=fn()
       if z:return z
       ms(49)
      raise AssertionError('timed out in fixed-clock test')
     def named(n):return p.get_by_role('button',name=n,exact=True)
     def tap(loc):
      loc.scroll_into_view_if_needed(timeout=4500);r=loc.bounding_box();assert r;xy=(r['x']+r['width']/2,r['y']+r['height']/2)
      assert loc.evaluate("(e,p)=>e.contains(document.elementFromPoint(...p))",xy),(loc,r)
      p.touchscreen.tap(*xy);ms(84)
     def state():return p.evaluate(READ)
     def shot(label):
      f=D/f'{key}-{label}.png';f.write_bytes(base64.b64decode(cd.send('Page.captureScreenshot',{'format':'png','fromSurface':True})['data']));return h(f)
     def move(x,z,n):
      joy=p.locator('[data-joy]');r=joy.bounding_box();assert r
      x0=r['x']+r['width']/2;y0=r['y']+r['height']/2
      def touch(t,pts):cd.send('Input.dispatchTouchEvent',{'type':t,'touchPoints':[{'id':6,'x':xy[0],'y':xy[1]} for xy in pts]})
      touch('touchStart',[(x0,y0)]);touch('touchMove',[(x0+x*r['width']*.29,y0+z*r['width']*.29)])
      ms(n);touch('touchEnd',[]);ms(70)
     p.clock.install(time='2026-12-10T00:00:00Z');p.clock.pause_at('2026-12-10T00:00:01Z');p.goto(path.resolve().as_uri()+'#observe')
     wait(lambda:named('踏上旅途 ↗').is_visible()and named('踏上旅途 ↗').is_enabled());tap(named('踏上旅途 ↗'));tap(named('暂停并打开手记'));tap(named('管理游记'))
     with p.expect_file_chooser() as openfile:tap(named('导入 JSON'))
     openfile.value.set_files(str(save));ms(135);tap(named('确认读入'));tap(named('继续前行 ↗'));ms(341)
     r=wait(lambda: z if (z:=state())['projected'] else None)
     assert r['context']=='puzzle-2' and r['stage']==0 and r['mode']=='touch',r
     assert abs(r['tick']-r['frame'])<=3 and r['track']=='true',r
     R['beforeAction']=r;R['beforeActionCover']=cover(r);R['initialImage']=shot('mid')
     assert r['compact']==(build=='after'and w<700),r
     assert min(min(a[:2]) for a in r['ports'])>=44
     if build=='after':
      if w<700:assert max(R['beforeActionCover'])==0 and r['targets'][0]=='CANVAS'
      tap(p.locator('.q-task-switch'));assert state()['track']=='false'
      tap(p.locator('.q-log-open'));wait(lambda:p.locator('.q-live').is_visible());details=p.locator('.q-live').inner_text();assert len(details)>15;R['journalDetails']=details
      tap(named('继续前行'));assert state()['track']=='false'
      tap(p.locator('.q-task-switch'));assert state()['track']=='true' and state()['events']==[]
      tap(p.locator('[data-command="interact"]'));ms(30);q=state();R['wrong']=q;assert q['events']==[['chime-strike','puzzle-2','reset']] and q['stage']==0 and q['crystals']==r['crystals'] and q['seals']==r['seals'] and q['flags']==r['flags'],q
      R['wrongImage']=shot('wrong');assert [n['ink']for n in q['notes']]==['paper.chime.struck.2']
      if w<700:
       # Genuine east lane, not the cliff past the small bell.
       for a in range(24):
        move(1,.16,106);z=state()
        if z['context']not in ('puzzle-1','puzzle-2','puzzle-3'):break
       assert z['context']not in ('puzzle-1','puzzle-2','puzzle-3') and not z['compact'] and z['track']=='true';R['leave']=z;R['leaveImage']=shot('exit')
      R['actualInput']=p.evaluate('__a6Inputs');assert any(t[:3]==['pointerdown','touch',True]and t[4]=='interact'for t in R['actualInput'])
     assert not R['errors'] and not R['network'];R['passedSoFar']=True
     print(key,R['beforeActionCover'],r['targets'],flush=True);b.close()
  except Exception:R['exception']=traceback.format_exc();print(key,R['exception'],flush=True)
  finally:dump()
 a,b=(summary['arms'][f'{z}-{w}'] for z in ('before','after'))
 try:
  assert a.get('passedSoFar')and b.get('passedSoFar')
  u,v=a['beforeAction'],b['beforeAction'];assert dist(u['coord'],v['coord'])<=.004 and all(dist(x,y)<=.1 for x,y in zip(u['projected'],v['projected']))
  if w>=700:assert u['box']==v['box'] and u['ports']==v['ports'] and a['beforeActionCover']==b['beforeActionCover']==[0,0,0]
  else:assert a['beforeActionCover'][0]>20 and b['beforeActionCover']==[0,0,0]
  summary['paired'][str(w)]={'sameCameraAndPose':True,'oldCoverPct':a['beforeActionCover'],'newCoverPct':b['beforeActionCover'],'wideUnchanged':u['box']==v['box'] if w>=700 else None,'passed':True}
 except Exception:summary['paired'][str(w)]={'passed':False,'failure':traceback.format_exc()}
 dump()
summary['coverage_widths']=sorted(int(x)for x in summary['paired']);summary['passedSampledViewports']=bool(summary['paired']) and all(v['passed']for v in summary['paired'].values());summary['passedNarrowHudOnly']=summary['passedSampledViewports'] and len(summary['coverage_widths'])==3
dump();print('RESULT',summary['passedNarrowHudOnly'],summary['paired'],flush=True);sys.exit(0 if summary['passedSampledViewports'] else 1)
