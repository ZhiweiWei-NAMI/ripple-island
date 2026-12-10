"""Native offline diary-import regression. Uses a fresh Chromium profile and earned test voyages, not player data.

Example: python diary-import-browser.py --html dist/ripple-archipelago.html --sha256 SHA
  --chromium /path/to/chromium --earned /path/to/earned-journey --output /tmp/diary-smoke --touch
Options `--expect-stale` (pre-fix reproduction only), `--delay-test` (explicit controlled File.text latency).
Requires Python Playwright; run against the player's actual offline bundle, not Vite.
"""
import argparse
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import traceback

from playwright.sync_api import sync_playwright

cli = argparse.ArgumentParser(description=__doc__)
for name in ('html', 'chromium', 'earned', 'output'):
    cli.add_argument('--' + name, required=True, type=Path)
cli.add_argument('--sha256', required=True)
cli.add_argument('--touch', action='store_true')
cli.add_argument('--expect-stale', action='store_true')
cli.add_argument('--delay-test', action='store_true')
args = cli.parse_args()
digest = lambda file: hashlib.sha256(file.read_bytes()).hexdigest()
html, chrome, earned = map(Path.resolve, (args.html, args.chromium, args.earned))
assert digest(html) == args.sha256, 'run against the exact pinned artifact'
out = args.output.resolve()
out.mkdir(parents=True, exist_ok=False)
a, b = [earned / ('field-' + i + '.json') for i in ('moon-shell', 'purple-bell')]
over = out / 'oversize-valid-moon-shell.json'
# An actual earned diary followed by legal JSON whitespace, not a dummy malformed file.
over.write_bytes(a.read_bytes() + b' ' * (1024 * 1024 + 1 - a.stat().st_size))
assert over.stat().st_size == 1024 * 1024 + 1 and json.loads(over.read_bytes()) == json.loads(a.read_bytes())
size = (844, 390) if args.touch else (1280, 720)
report = {'sha256': args.sha256, 'viewport': size, 'hardware': 'Chromium software rendering; not physical phone',
    'fixture': {f.name: {'size': f.stat().st_size, 'sha256': digest(f)} for f in (a, b, over)},
    'network': [], 'pageErrors': [], 'outcomes': {}, 'shots': {}, 'input': []}
# Only reads game/DOM. The optional latency arm delays browser file reads,
# explicitly not part of the ordinary, uninstrumented device matrix.
snapshot = '''() => {
 const o=window.__TIDE_OBSERVE__?.();
 if(!o)return null;
 const d=o.diary,j=d.journey;
 return {panel:o.hud.panel,loaded:o.render.webgl2&&!o.hud.loading,resumed:o.hud.resumed,
 frontend:document.querySelector('[data-panel][data-input]')?.dataset.input,
 storage:o.hud.storage,feedback:o.hud.feedback,prompt:document.querySelector('.pf-confirm strong')?.innerText??null,
 confirmEnabled:!!document.querySelector('.pf-confirm button:first-of-type:not(:disabled)'),
 state:{island:j.island,room:j.room,keys:j.keys,skills:j.skills,materials:j.materials,equipment:j.equipment,
 hp:d.hero.hp,tea:d.tea,crystals:j.crystals,hero:[d.hero.x,d.hero.z]},tick:o.state.tick};
}'''
log = '''() => {
 const events=[];
 for(const name of ['pointerup','click','change','cancel'])addEventListener(name,e=>{
  if(!e.isTrusted && name!=='cancel')return;
  const t=e.target.closest?.('.pf-save button,.pf-save input,.pf-back,.pf-pause,.ripple-launch-play,.pf-primary');
  if(!t)return;
  events.push([name,e.pointerType??null,!!e.isTrusted,t.type==='file'?Array.from(t.files,f=>f.name):t.innerText.trim()]);
 },true);
 window.__DIARY_QA_INPUT=()=>events.slice();
}'''
def run(browser):
    c = browser.new_context(offline=True,is_mobile=args.touch,has_touch=args.touch,device_scale_factor=1,
        viewport={'width':size[0],'height':size[1]},locale='zh-CN', reduced_motion='reduce')
    c.add_init_script('(' + log + ')()')
    if args.delay_test:
        c.add_init_script('''(() => {
          const original=File.prototype.text;
          File.prototype.text=function(){
            const result=original.call(this);
            return this.name==='field-moon-shell.json'?result.then(value=>new Promise(resolve=>setTimeout(()=>resolve(value),900))):result;
          };
        })()''')
    def open_file():
        p = c.new_page()
        p.clock.install(time='2026-12-10T05:30:00Z')
        p.clock.pause_at('2026-12-10T05:30:01Z')
        p.on('pageerror', lambda e: report['pageErrors'].append(str(e)))
        p.on('request', lambda req: report['network'].append(req.url) if req.url.startswith(('http:', 'https:', 'ws:', 'wss:')) else None)
        p.goto(html.as_uri()+'#observe',wait_until='load')
        return p
    p = open_file()
    def read():
        return p.evaluate(snapshot)
    def when(predicate, label, rounds=99):
        for _ in range(rounds):
            value=read()
            if value and predicate(value):
                return value
            p.clock.run_for(20)
        raise AssertionError((label,read()))
    def click(locator):
        locator.scroll_into_view_if_needed(timeout=3000)
        hit=locator.evaluate('n=>{const r=n.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return[x,y,n.contains(document.elementFromPoint(x,y))]}')
        assert hit[2], (locator,hit)
        if args.touch:
            p.touchscreen.tap(*hit[:2])
        else:
            p.mouse.click(*hit[:2])
        p.clock.run_for(48)
    def named(name):
        return p.get_by_role('button',name=re.compile('^'+name+'$')).first
    def chooser(*files):
        with p.expect_file_chooser() as request:
            click(named('导入 JSON'))
        request.value.set_files([str(x) for x in files])
        p.clock.run_for(36)
    def open_journal():
        if read()['panel']=='playing':
            click(p.locator('.pf-pause').first)
        click(named('管理游记'))
        return when(lambda z:z['panel']=='diary','actual diary panel')
    def awaiting(f):
        return when(lambda z:z['prompt'] and f.name in z['prompt'] and z['confirmEnabled'], 'selected '+f.name)
    def pic(name, scroll_prompt=False):
        if scroll_prompt:
            p.locator('.pf-confirm').scroll_into_view_if_needed()
        f=out/(name+'.png')
        p.screenshot(path=f,timeout=10000)
        report['shots'][name]={'sha256':digest(f),'state':read()}
    def active(expected, value=None):
        assert (value or read())['state']==expected, (value or read(),expected)
    def current_local():
        diary=p.evaluate("""async () => {
          const name='ripple.archipelago.campaign.offline.v2';
          if (!(await indexedDB.databases()).some(db=>db.name===name)) return null;
          return await new Promise((resolve,reject)=>{
            const request=indexedDB.open(name);
            request.onerror=()=>reject(request.error);
            request.onsuccess=()=>{
              const db=request.result;
              const read=db.transaction('v1','readonly').objectStore('v1').get('diary');
              read.onsuccess=()=>{db.close();resolve(read.result??null);};
              read.onerror=()=>{db.close();reject(read.error);};
            };
          });
        }""")
        assert diary and diary['version']==2,diary
        return {'island':diary['journey']['island'],'keys':diary['journey']['keys'],
                'sha256':hashlib.sha256(json.dumps(diary,sort_keys=True,ensure_ascii=False).encode('utf-8')).hexdigest()}
    def confirm(expected):
        click(named('确认读入'))
        z=when(lambda z:z['panel']=='pause' and z['state']['island']==expected,'genuine restored '+expected)
        assert z['resumed'] and not z['prompt']
        return z
    when(lambda z:z['panel']=='title' and z['loaded'],'offline boot')
    click(p.locator('.ripple-launch-play').first)
    z0=open_journal()
    original=z0['state']
    assert original['island']=='morning-moss' and not z0['prompt'],z0
    chooser(a)
    before=awaiting(a)
    active(original,before)
    if args.delay_test:
        click(named('保留当前进度'))
        local_before=current_local()
        chooser(a)
        assert not read()['prompt'] and not read()['confirmEnabled'],read()
        chooser(over)
        oversized=when(lambda z:'文件过大' in z['feedback'],'size guard while older valid A is loading')
        p.clock.run_for(1060)
        active(original)
        assert '文件过大' in read()['feedback'] and not read()['prompt'] and current_local()==local_before,read()
        report['outcomes']['intentional-test-latency-oversize-remains-rejected']={'sizeError':oversized,'afterLateA':read(),'sameLocal':local_before}
        chooser(a)
        assert not read()['prompt'] and not read()['confirmEnabled'],read()
        chooser(b)
        next_ready=awaiting(b)
        p.clock.run_for(1060)
        active(original)
        not_overwritten=awaiting(b)
        assert next_ready['prompt']==not_overwritten['prompt'],not_overwritten
        receipt=confirm('purple-bell')
        report['outcomes']['intentional-test-latency-A-completion-cannot-replace-B']={'BFirst':next_ready,'afterLateA':not_overwritten,'BConfirmed':receipt}
        current=receipt['state']
        open_journal()
        chooser(a)
        click(named('返回手记'))
        open_journal()
        p.clock.run_for(1060)
        active(current)
        assert not read()['prompt'] and not read()['feedback'],read()
        report['outcomes']['intentional-test-latency-A-after-unmount-is-silent']=read()
        report['input']=p.evaluate('__DIARY_QA_INPUT()')
        report['result']='PASS'
        return
    pic('01-valid-A-awaiting',scroll_prompt=True)
    click(named('保留当前进度'))
    cancelled=when(lambda z:not z['prompt'] and '保留了当前' in z['feedback'], 'genuine cancel')
    active(original,cancelled)
    chooser(a)
    awaiting(a)
    click(named('返回手记'))
    assert not open_journal()['prompt']
    active(original)
    report['outcomes']['cancel-and-leave-reopen']={'cancelled':cancelled,'afterLeavingWithStaged':read()}
    chooser(a)
    before=awaiting(a)
    previous_local=current_local()
    assert previous_local['island']==original['island'],previous_local
    chooser(over)
    rejected=when(lambda z:'文件过大' in z['feedback'],'real size rejection')
    active(original,rejected)
    next_local=current_local()
    assert next_local==previous_local,(previous_local,next_local)
    report['outcomes']['A-then-oversized']={'before':before,'after':rejected,'localBefore':previous_local,'localAfter':next_local}
    if args.expect_stale:
        assert rejected['confirmEnabled'] and a.name in rejected['prompt'],rejected
        pic('02-oversize-error-A-still-confirmable',scroll_prompt=True)
        report['outcomes']['A-then-oversized']['stale-confirm-really-loads-A']=confirm('moon-shell')
        p.clock.run_for(240)
        corrupted=current_local()
        assert corrupted['island']=='moon-shell' and corrupted!=previous_local,corrupted
        report['outcomes']['A-then-oversized']['localAfterStaleConfirm']=corrupted
        pic('03-clicking-stale-confirm-changed-island')
        report['result']='REPRODUCED_OLD_FAILURE'
        report['input']=p.evaluate('__DIARY_QA_INPUT()')
        return
    assert not rejected['prompt'] and not rejected['confirmEnabled'] and not p.get_by_role('button',name='确认读入').count(),rejected
    pic('02-oversize-error-no-confirm')
    chooser(a)
    awaiting(a)
    chooser(b)
    preview_b=awaiting(b)
    active(original,preview_b)
    pic('03-replacement-valid-B-awaiting',scroll_prompt=True)
    restore_b=confirm('purple-bell')
    report['outcomes']['A-then-B-then-confirm']={'B-preview':preview_b,'B-confirmed':restore_b}
    open_journal()
    chooser(a)
    active(restore_b['state'],awaiting(a))
    restore_a=confirm('moon-shell')
    p.clock.run_for(240)
    assert read()['storage']=='IndexedDB', read()
    report['outcomes']['valid-A-alone-normal-confirm']=restore_a
    report['input']=p.evaluate('__DIARY_QA_INPUT()')
    p.close()
    p=open_file()
    reopened=when(lambda z:z['panel']=='title' and z['loaded'] and z['resumed'],'closed and reopened same local file with browser storage')
    assert reopened['state']['island']=='moon-shell' and reopened['state']['keys']==restore_a['state']['keys'],reopened
    click(p.locator('.ripple-launch-play').first)
    resumed=when(lambda z:z['panel']=='playing' and z['state']['island']=='moon-shell','genuine resumed play')
    report['outcomes']['same-file-reopened-tab-indexeddb']={'cover':reopened,'playing':resumed}
    pic('04-reopened-file-and-resumed-correct-voyage')
    report['result']='PASS'

try:
    with open('/tmp/ripple-render.lock','a') as lock:
        print('queued',out,flush=True)
        fcntl.flock(lock,fcntl.LOCK_EX)
        print('acquired',out,flush=True)
        with sync_playwright() as pw:
            render=args.chromium.resolve().parent
            browser=pw.chromium.launch(headless=True,executable_path=str(chrome),
                args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking'],
                env={**os.environ,'LD_LIBRARY_PATH':str(render),'VK_ICD_FILENAMES':str(render/'vk_swiftshader_icd.json')})
            try:
                run(browser)
                assert not report['network'] and not report['pageErrors'],(report['network'],report['pageErrors'])
            finally:
                browser.close()
except BaseException:
    report['result']='FAIL'
    report['error']=traceback.format_exc()
    raise
finally:
    (out/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    print(report.get('result','MISSING'),out,flush=True)
