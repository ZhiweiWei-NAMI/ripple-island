#!/usr/bin/env python3
"""Wall-clock, genuine offline desktop battle frame audit. No screenshots or game hooks during measurement.

SwiftShader timings are compatibility diagnostics only (Masterplan Appendix III).
They cannot close a functional tick, certify either target device or veto a release.
"""
from argparse import ArgumentParser
from pathlib import Path
from hashlib import sha256
from math import ceil, isfinite
import json, platform, sys, time, traceback
from playwright.sync_api import sync_playwright
from _qa_browser_runtime import add_browser_args, cpu_name, launch, renderer_lock
from _qa_performance import captured_software, valid_timed_arm

cli=ArgumentParser()
cli.add_argument('html',type=Path)
cli.add_argument('out',type=Path)
cli.add_argument('--diary-root',type=Path,required=True,help='authorized game-export folder; files entry-{island}.json before a legitimate battle')
cli.add_argument('--islands',nargs='+',choices=['wind-lantern','morning-moss','moon-shell','purple-bell','red-maple'],default=['wind-lantern','morning-moss'])
cli.add_argument('--width',type=int,default=1280)
cli.add_argument('--height',type=int,default=720)
cli.add_argument('--seconds',type=int,default=9)
add_browser_args(cli)
opts=cli.parse_args()
html=opts.html.resolve()
opts.out.parent.mkdir(parents=True,exist_ok=True)
try:opts.out.touch(exist_ok=False)
except FileExistsError:cli.error('output exists; choose a new file to preserve the original raw capture')
names={'wind-lantern':'巡海灯灵','morning-moss':'苔跳王','moon-shell':'拍浪蟹','purple-bell':'大音钟','red-maple':'枫叶双灵'}
h=lambda p:sha256(p.read_bytes()).hexdigest()

def distro(raw):
 a=[float(x) for x in raw]
 assert all(isfinite(x) and x>=0 for x in a)
 ls=sorted(a)
 return {'n':len(ls),'max_ms':max(ls,default=None),'p50_ms':ls[ceil(len(a)*.50)-1] if a else None,'p95_ms':ls[ceil(len(a)*.95)-1] if a else None,'over50ms':sum(i>50 for i in a),'over280ms':sum(i>280 for i in a)}

def flush():
 opts.out.write_text(json.dumps(report,ensure_ascii=False,indent=1)+'\n')

# Render and callback samples separately. The loop writes to bounded preallocated buffers.
JS="""(() => {
 let port=null;
 document.addEventListener('keydown',e=>{if(port && e.isTrusted && !e.repeat && ['j','k','l'].includes(e.key.toLowerCase()))port.trusted++;},
   {capture:true,passive:true});
 window.__A6FrameSampler=(cmd)=> {
   if(cmd==='start')port={p:new Float64Array(65536),w:new Float64Array(65536),v:null,t:null,i:0,trusted:0,heap:[],lastHeap:-10000,at:performance.now()};
   if(cmd==='stop'){const a=port;port=null;return{present:Array.from(a.p.slice(0,a.i)),callback:Array.from(a.w.slice(0,a.i)),duration:performance.now()-a.at,trustedActionKeydowns:a.trusted,heap:a.heap};}
 };
 const frame=t=>{if(port){const n=performance.now();let a=port;if(a.v!==null&&a.i<a.p.length){a.p[a.i]=t-a.v;a.w[a.i]=n-a.t;a.i++;}a.t=n;a.v=t;
   if(n-a.lastHeap>=1000){a.lastHeap=n; if(performance.memory)a.heap.push([n-a.at,performance.memory.usedJSHeapSize]);}
 }requestAnimationFrame(frame);};requestAnimationFrame(frame);
})();"""
args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding','--disable-background-timer-throttling','--enable-precise-memory-info','--disable-background-networking']
report={'schema':'ripple-swiftshader-diagnostic-v2','scope':'SOFTWARE_COMPATIBILITY_ONLY',
 'method':'desktop Chromium; unmodified local file:// with no diagnostic hash; native input; real time rAF intervals and callback wall-clock intervals; no frame capture/Three hooks in timing window; default diary quality not overridden',
 'release_filename':html.name,'sha256':h(html),'viewport':[opts.width,opts.height],'devicePixelRatio':1,'browserFlags':args,'os':platform.platform(),'requested_s':opts.seconds,'cpu':cpu_name(), 'arms':{},'global_performance_gate_passed':False,
 'memory_limit':'Browser heap samples are diagnostics over short arms, not leak or 2h stability certification.'}
for il in opts.islands:
 record=report['arms'][il]={'error':[],'external':[]}
 f=opts.diary_root/f'entry-{il}.json'
 try:
  record['diary']={'sha256':h(f),'name':f.name,'quality':json.loads(f.read_text())['quality']}
  print('waiting-renderer',il,flush=True)
  with renderer_lock(opts.renderer_lock):
   print('testing',il,flush=True)
   with sync_playwright() as pw:
    b=launch(pw,opts,args)
    report['browser']=b.version
    c=b.new_context(viewport={'width':opts.width,'height':opts.height},device_scale_factor=1,locale='zh-CN',offline=True);c.add_init_script(JS)
    c.on('request',lambda q:record['external'].append(q.url) if q.url.startswith(('http:','https:','ws:','wss:'))else None)
    p=c.new_page();p.set_default_timeout(15000);p.on('pageerror',lambda e:record['error'].append(str(e)));p.on('console',lambda e:record['error'].append(e.text) if e.type=='error' else None)
    def hit(n):p.get_by_role('button',name=n,exact=True).click()
    def snap():return p.evaluate("""()=>({panel:document.querySelector('.pf-stage')?.dataset.panel, room:document.querySelector('.pf-place')?.innerText, foe:document.querySelector('.pf-foe')?.innerText, vitals:document.querySelector('.pf-vitals')?.innerText, note:document.querySelector('.pf-note')?.innerText})""")
    p.goto(html.as_uri());record['entry']=p.evaluate("()=>[location.protocol,location.hash,typeof window.__TIDE_OBSERVE__]");assert record['entry']==['file:','','undefined'],record['entry']
    hit('踏上旅途 ↗');p.locator('#room').wait_for();record['renderer']=p.evaluate("""()=>{const g=document.querySelector('canvas').getContext('webgl2'),e=g.getExtension('WEBGL_debug_renderer_info');return e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):g.getParameter(g.RENDERER);}""");assert 'SwiftShader' in record['renderer'],record['renderer']
    p.keyboard.press('Escape');hit('管理游记')
    with p.expect_file_chooser()as fich:hit('导入 JSON')
    fich.value.set_files(str(f));hit('确认读入');hit('继续前行 ↗');record['preFight']=snap()
    # Measure real battle transition separately; it is not discarded to help pass.
    p.evaluate("window.__A6FrameSampler('start')");p.keyboard.press('e');p.get_by_role('complementary',name='守卫状态').wait_for(timeout=12000);assert names[il] in p.locator('.pf-foe').inner_text();p.wait_for_timeout(570)
    record['transition']=p.evaluate("window.__A6FrameSampler('stop')");record['transitionStats']=distro(record['transition']['present']);record['battleIn']=snap()
    p.evaluate("window.__A6FrameSampler('start')")
    deadline=time.monotonic()+opts.seconds;actions=['j','j','k','j','l','j','k','j'];step=0
    while time.monotonic()<deadline:
     key=actions[step%len(actions)];p.keyboard.press(key);step+=1
     p.wait_for_timeout(min(430,max(1,round(1000*(deadline-time.monotonic())))))
    record['battle']=p.evaluate("window.__A6FrameSampler('stop')");record['battlePresentStats']=distro(record['battle']['present']);record['battleCallbackStats']=distro(record['battle']['callback']);record['battleOut']=snap();record['nativeKeyCount']=step
    record['observed_over_50ms']=any(x>50 for w in (record['transition'],record['battle']) for k in ('present','callback') for x in w[k])
    assert valid_timed_arm(record,opts.seconds,True),'incomplete real-time coverage or trusted action keydowns';record['confirmed_actual_battle']=bool(record['battleIn']['foe']);record['battle_present_at_end']=bool(record['battleOut']['foe'])
    if not record['battle_present_at_end']:record['scope_note']='A true battle started; by end combat may have ended. The arm is not a clean full-window pass.'
    print(il,record['renderer'],record['battleIn'],record['battleOut'],record['transitionStats'],record['battlePresentStats'],record['battleCallbackStats'],flush=True)
    b.close()
 except Exception:
  record['failure']=traceback.format_exc();print(record['failure'],flush=True)
 finally:flush()
report['status'],observed,exit_code=captured_software(report['arms'],opts.seconds)
report['observed_over_50ms_islands']=observed
flush()
print('SOFTWARE DIAGNOSTIC',report['status'],observed,'; target devices NOT VERIFIED',flush=True)
sys.exit(exit_code)
