"""Synthetic schema tests for the QA validator; these are not game evidence."""
from pathlib import Path
import importlib.util,json,tempfile,unittest,subprocess,sys
from _qa_performance import SCENES, TARGETS, captured_software
G=Path(__file__).with_name('check-campaign-gates.py')
spec=importlib.util.spec_from_file_location('campaign_gates',G);g=importlib.util.module_from_spec(spec);spec.loader.exec_module(g)

class Gates(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.reviewer=Path(self.tmp.name);self.d=self.reviewer/'evidence';self.d.mkdir()
  self.s=self.d/'plan.md';self.s.write_text('- [ ] `T-ISL3-004` [A6] Synthetic requirement for checking source-plan shape.\n',encoding='utf-8')
 def tearDown(self):self.tmp.cleanup()
 def put(self,p,obj):
  f=self.d/p
  f.write_bytes(obj if isinstance(obj,bytes) else json.dumps(obj,ensure_ascii=False).encode())
  return {'path':p,'sha256':g.dig(f)}
 def test_canonical(self):
  self.assertEqual(list(g.plan(self.s)),['T-ISL3-004'])
  self.s.write_text(self.s.read_text()+self.s.read_text())
  with self.assertRaises(ValueError):g.plan(self.s)
 def test_outlier_not_unmarked_by_bad_data(self):
  err=[];bad=[];v=g.intervals([50,50+1e-8,50.001,715.0,'bogus',float('inf')],'raw',err,bad,4)
  self.assertEqual(v,{'n':4,'max_ms':715.0,'count_over_50':2})
  self.assertTrue(err and bad)
 def test_relative_pointers(self):
  actual=self.put('image.png',b'\x89PNG\r\n\x1a\n as fixture')
  e=[]
  self.assertEqual(g.digest_pointer(self.d,actual,e,'img',(b'\x89PNG',)),self.d/'image.png')
  for dest in ['../image.png','/tmp/image.png','.git/x']:
   self.assertIsNone(g.digest_pointer(self.d,{**actual,'path':dest},e,'img'))
  self.assertEqual(len(e),3)
 def packet(self,maximum):
  def j(name,x):return self.put(name,x)
  now=j('after.html',b'<html>after</html>');old=j('before.html',b'<html>before</html>')
  a=j('before.png',b'\x89PNG\r\n\x1a\n mock A');b=j('after.png',b'\x89PNG\r\n\x1a\n mock B')
  d=j('registration.json',{'same_camera_and_pose':True,'baseline_sha256':old['sha256'],'candidate_sha256':now['sha256']})
  raw=[16.7]*179+[maximum]
  ar={'confirmed_actual_battle':True,'battle_present_at_end':True,'battleIn':{'foe':'mock verified'},'renderer':'ANGLE SwiftShader','transition':{'present':[16.7,19.0],'callback':[17,18]},'battle':{'present':raw,'callback':list(raw),'duration':sum(raw),'trustedActionKeydowns':3},'nativeKeyCount':3}
  arms={x:ar for x in g.ISLANDS}; status,over,rc=captured_software(arms,3);self.assertEqual(rc,0)
  desktop=j('perf.json',{'schema':'ripple-swiftshader-diagnostic-v2','scope':'SOFTWARE_COMPATIBILITY_ONLY','requested_s':3,'status':status,'observed_over_50ms_islands':over,'viewport':[1280,720],'sha256':now['sha256'],'arms':arms,'memory_stability':j('mem.json',{'sha256':now['sha256'],'status':'NO_CONTINUING_RISE','method':'mock evidence, schema test'})})
  mobile=j('mobile.json',{'html_sha256':now['sha256'],'native_touch':True,'viewport':[844,390],'status':'PASS','physical_device':False})
  pos={'log':j('pos.json',{'mock':True}),'input':'native pointer','result':'entered','before_state':{'hp':100},'after_state':{'hp':91},'world_xyz':[2,0,8],'audio':{'status':'ACTUALLY_PLAYED','names':['mock-hit']},'triggered':True}
  neg={**pos,'log':j('neg.json',{'mock':True}),'result':'not triggered','after_state':{'hp':100},'triggered':False,'cause':'terminal range reached','audio':{'status':'MUST_NOT_PLAY','why':'outside range'}}
  target={'commit':'a'*40,'baseline_commit':'b'*40,'ref':'refs/heads/work/verified','changed_functions':['src/Game.ts#load'],'html':now,'baseline_html':old}
  row={'id':'T-ISL3-004','spec_sha256':g.plan(self.s)['T-ISL3-004']['spec_sha256'],'registered_frames':{'before':a,'after':b,'registration':d},'covered_clauses':['mock row full wording'],'positive':pos,'negative':neg}
  d={'target':target,'repo':g.REPO,'schema':'ripple-a6-evidence-v1','plan_sha256':g.dig(self.s),'iteration':46,'ticks':[row],'desktop_software':desktop,'mobile_844':{'status':'PASS','artifact':mobile}}
  j('packet.json',d)
  proof={'repo':g.REPO,'ref':target['ref'],'commit':target['commit'],'html_sha256':now['sha256'],'source':'github-ref-readback','observed_at':'2026-12-10T03:00:00Z'}
  j('remote.json',proof) # Deliberately ineligible proposer copy for negative controls.
  remote=self.reviewer/'independent-github.json';remote.write_text(json.dumps(proof))
  return self.d/'packet.json',remote,d
 def test_clean_still_not_closed(self):
  p,r,d=self.packet(50)
  data=g.validate(self.s,p,self.d,r)
  self.assertEqual(data['result'],'READY_FOR_A6_REVIEW',data)
  self.assertEqual(data['desktop_software_diagnostic']['evidence_use'],'CURRENT_V2_DIAGNOSTIC_COMPLETE')
  self.assertEqual(data['formally_closed_ticks'],[])
 def unversion(self,raw,*,keep_clocks=False):
  # For compatibility tests only: an old shape has no inherent provenance.
  for k in ('schema','scope','observed_over_50ms_islands','status'):raw.pop(k,None)
  if not keep_clocks:raw.pop('requested_s',None)
  for arm in raw['arms'].values():
   arm.pop('observed_over_50ms',None)
   if not keep_clocks:arm.pop('nativeKeyCount',None)
   for k in ('transition','battle'):
    arm[k].pop('trustedActionKeydowns',None)
    if not keep_clocks:arm[k].pop('duration',None)
  return raw
 def test_legacy_slow_status_and_raw_bytes_never_rewritten(self):
  p,r,d=self.packet(50.1)
  complete=(self.d/'perf.json').read_bytes()
  for timed,form in [(False,'LEGACY_CLOCKLESS'),(True,'LEGACY_TIMED')]:
   with self.subTest(form=form):
    raw=self.unversion(json.loads(complete),keep_clocks=timed);raw.update(status='FAIL',observed_failing_islands=list(g.ISLANDS))
    d['desktop_software']=self.put('perf.json',raw);self.put('packet.json',d)
    original=(self.d/'perf.json').read_bytes()
    z=self.check_cli(p,r);diagnostic=z['desktop_software_diagnostic']
    self.assertEqual(z['result'],'INCOMPLETE');self.assertEqual(z['functional_inputs_result'],'INCOMPLETE')
    self.assertEqual(len(z['unmet_inputs']),1,z['unmet_inputs']);self.assertIn('manual provenance',z['unmet_inputs'][0])
    self.assertEqual(diagnostic['evidence_use'],'LEGACY_DIAGNOSTIC_ONLY_MANUAL_PROVENANCE_REQUIRED')
    self.assertEqual((diagnostic['source_format'],diagnostic['source_status'],diagnostic['artifact_sha256']),(form,'FAIL',d['desktop_software']['sha256']))
    self.assertEqual(z['desktop_software_raw_derived']['wind-lantern']['battle']['present']['count_over_50'],1)
    self.assertEqual((self.d/'perf.json').read_bytes(),original)
    self.assertTrue(all(x['status']=='PENDING' for x in z['target_device_performance'].values()))
 def test_scoped_but_not_missing_or_trimmed_software(self):
  p,r,d=self.packet(725)
  raw=json.loads((self.d/'perf.json').read_text());arm=raw['arms']['moon-shell']
  raw['arms']={'moon-shell':arm};raw['observed_over_50ms_islands']=['moon-shell'];raw.pop('memory_stability')
  def check():
   d['desktop_software']=self.put('perf.json',raw);self.put('packet.json',d)
   return g.validate(self.s,p,self.d,r)
  z=check();self.assertEqual(z['result'],'READY_FOR_A6_REVIEW',z)
  self.assertEqual(len(z['desktop_software_diagnostic']['unmeasured_islands']),4)
  raw['requested_s']=9;arm['nativeKeyCount']=4
  arm['battle']={'present':[600]*15,'callback':[600]*15,'duration':9020,'trustedActionKeydowns':4}
  self.assertEqual(check()['result'],'READY_FOR_A6_REVIEW') # genuinely slow, full wall-clock window
  arm['battle']['duration']=400
  self.assertEqual(check()['result'],'INCOMPLETE') # cannot claim an untrimmed nine seconds
  arm['external']=['https://example.invalid/dependency'];self.assertEqual(check()['result'],'REJECTED')
  raw['arms']={};self.assertEqual(check()['result'],'INCOMPLETE')
 def test_other_core_gates_still_reject(self):
  p,r,d=self.packet(712)
  d['mobile_844']['status']='FAIL';self.put('packet.json',d)
  self.assertEqual(g.validate(self.s,p,self.d,r)['result'],'REJECTED')
  d['mobile_844']['status']='PASS';t=d['ticks'][0];t['positive']['log']['sha256']='0'*64
  t['registered_frames']['after']=t['registered_frames']['before'];self.put('packet.json',d)
  z=g.validate(self.s,p,self.d,r)
  self.assertEqual(z['result'],'INCOMPLETE')
  self.assertTrue(any('mismatch' in x for x in z['unmet_inputs']))
  self.assertTrue(any('identical before/after' in x for x in z['unmet_inputs']))
 def receipt(self,kind,d,change=None):
  run={'schema':'ripple-target-gameplay-v1','kind':kind,'commit':d['target']['commit'],'html_sha256':d['target']['html']['sha256'],
       'offline_html':True,'physical_device':True,'emulated':False,'device':'unit-test fixture only','browser':'Test Browser 1.0','quality':'normal',
       'renderer':'fixture GPU','hardware_accelerated':True,'native_touch':kind=='physical_phone','viewport':[844,390] if kind=='physical_phone' else [1280,720],
       'scenes':{x:{'input':'fixture input for '+x,'observation':'fixture observation for '+x,'issues':[]} for x in SCENES}}
  if change:change(run)
  ptr=self.put(kind+'-run.json',run)
  receipt=self.reviewer/(kind+'-receipt.json');receipt.write_text(json.dumps({'schema':'ripple-independent-target-v1',
      'commit':d['target']['commit'],'html_sha256':d['target']['html']['sha256'],
      'observer':'unit-test fixture only','observed_at':'2026-12-10T03:00:00Z','run':ptr}));return receipt
 def test_real_cli_no_target_then_dual_receipts_then_adverse_observation(self):
  p,r,d=self.packet(715)
  args=[sys.executable,'-B',str(G.resolve()),str(self.s),'--packet',str(p),'--evidence-root',str(self.d),'--verified-remote',str(r)]
  def call(*more):
   x=subprocess.run(args+list(more),capture_output=True,text=True,check=False)
   return x.returncode,json.loads(x.stdout)
  self.assertEqual(call()[0],0)
  code,z=call('--require-target-performance');self.assertEqual(code,1)
  self.assertTrue(all(x['status']=='PENDING' for x in z['target_device_performance'].values()))
  desk=self.receipt('hardware_desktop',d)
  code,z=call('--require-target-performance','--target-desktop',str(desk))
  self.assertEqual(code,1);self.assertEqual(z['target_device_performance']['physical_phone']['status'],'PENDING')
  phone=self.receipt('physical_phone',d,lambda v:v['scenes']['battle'].update(frame_intervals_ms=[55,29]))
  code,z=call('--require-target-performance','--target-desktop',str(desk),'--target-phone',str(phone))
  self.assertEqual(code,0,z);self.assertTrue(all(x['status']=='EVIDENCE_FOR_A6' for x in z['target_device_performance'].values()))
  self.assertEqual(z['formally_closed_ticks'],[]);self.assertFalse(z['release_signed'])
  phone=self.receipt('physical_phone',d,lambda v:v['scenes']['wind_lantern_heavy'].update(issues=['lost_input']))
  code,z=call('--require-target-performance','--target-desktop',str(desk),'--target-phone',str(phone))
  self.assertEqual(code,2);self.assertEqual(z['target_device_performance']['physical_phone']['status'],'OBSERVED_FAILURE')
  self.assertEqual(z['functional_inputs_result'],'READY_FOR_A6_REVIEW')
 def test_software_touch_wrong_build_and_claims_cannot_impersonate_devices(self):
  p,r,d=self.packet(50)
  for kind,path in zip(TARGETS,['perf.json','mobile.json']):
   wrapper=self.reviewer/'wrapper.json';wrapper.write_text(json.dumps({'schema':'ripple-independent-target-v1','observer':'test','observed_at':'2026-12-10T06:00:00Z',
                            'commit':d['target']['commit'],'html_sha256':d['target']['html']['sha256'],
                            'run':{'path':path,'sha256':g.dig(self.d/path)}}))
   for receipt in [self.d/path,wrapper]:
    z=g.validate(self.s,p,self.d,r,**{('target_desktop' if kind=='hardware_desktop' else 'target_phone'):receipt})
    self.assertEqual(z['target_device_performance'][kind]['status'],'INVALID_EVIDENCE');self.assertNotEqual(z['result'],'READY_FOR_A6_REVIEW')
    if receipt==wrapper:self.assertTrue(any('wrong original run type' in e for e in z['unmet_inputs']))
  for kind,edit in [('hardware_desktop',lambda v:v.update(renderer='ANGLE SwiftShader')),
                    ('hardware_desktop',lambda v:v.update(hardware_accelerated=False)),
                    ('hardware_desktop',lambda v:v.update(html_sha256='e'*64)),
                    ('physical_phone',lambda v:v.update(emulated=True,physical_device=False)),
                    ('physical_phone',lambda v:v.update(viewport=[390,844])),
                    ('physical_phone',lambda v:v['scenes'].pop('wind_lantern_heavy'))]:
   z=g.validate(self.s,p,self.d,r,**{('target_desktop' if kind=='hardware_desktop' else 'target_phone'):self.receipt(kind,d,edit)})
   self.assertEqual(z['target_device_performance'][kind]['status'],'INVALID_EVIDENCE')
  d['target_phone']={'status':'PASS'};self.put('packet.json',d)
  self.assertEqual(g.validate(self.s,p,self.d,r)['result'],'INCOMPLETE')
 def test_new_software_sampler_status_no_chromium(self):
  a={'confirmed_actual_battle':True,'battle_present_at_end':True,'nativeKeyCount':5,
     'battle':{'duration':2000,'trustedActionKeydowns':5,'present':[20]*100,'callback':[20]*100}}
  self.assertEqual(captured_software({'wind':a},2),('SAMPLED',[],0))
  a['battle']['callback']=[19]*99+[119];self.assertEqual(captured_software({'wind':a},2),('OUTLIERS_RECORDED',['wind'],0))
  a['battle']['trustedActionKeydowns']=0;self.assertEqual(captured_software({'wind':a},2)[-1],1)
  a['battle']['trustedActionKeydowns']=5
  a['failure']='incomplete';self.assertEqual(captured_software({'wind':a},2)[-1],1)
  a['error']=['page exception'];self.assertEqual(captured_software({'wind':a},2)[-1],2)
 def test_missing_remote_and_duplicate_criteria(self):
  p,r,d=self.packet(41)
  d['ticks']+=d['ticks'];self.put('packet.json',d);z=g.validate(self.s,p,self.d,None)
  self.assertEqual(z['result'],'INCOMPLETE')
  self.assertTrue(any('duplicate' in x for x in z['unmet_inputs']))
  self.assertTrue(any('remote' in x for x in z['unmet_inputs']))
 def test_ref_wrong_commit_not_accepted(self):
  p,r,_=self.packet(45)
  z=json.loads(r.read_text());z['commit']='f'*40;r.write_text(json.dumps(z))
  self.assertEqual(g.validate(self.s,p,self.d,r)['result'],'INCOMPLETE')
 def test_manual_truth_cannot_be_assumed_from_simulator(self):
  p,r,d=self.packet(46);self.s.write_text(self.s.read_text().replace('T-ISL3-004','T-SYS-010'));d['plan_sha256']=g.dig(self.s)
  row=d['ticks'][0];row['id']='T-SYS-010';row['spec_sha256']=g.plan(self.s)[row['id']]['spec_sha256'];self.put('packet.json',d)
  z=g.validate(self.s,p,self.d,r)
  self.assertEqual(z['result'],'INCOMPLETE')
  self.assertTrue(any('physical_phone_full_route' in x for x in z['unmet_inputs']))
  # The legacy handwritten EVIDENCE_RECORDED flag still cannot stand in for the target phone.
  row['manual']={c:self.put(c+'.json',{'sha256':d['target']['html']['sha256'],'status':'EVIDENCE_RECORDED'}) for c in g.MANUAL[row['id']]}
  self.put('packet.json',d);z=g.validate(self.s,p,self.d,r)
  self.assertEqual(z['result'],'INCOMPLETE');self.assertEqual(z['required_target_receipts'],['physical_phone'])
 def check_cli(self,p,r,*opts):
  args=[sys.executable,'-B',str(G.resolve()),str(self.s),'--packet',str(p),'--evidence-root',str(self.d)]
  if r is not None:args+=['--verified-remote',str(r)]
  cp=subprocess.run(args+list(map(str,opts)),text=True,capture_output=True)
  z=json.loads(cp.stdout);self.assertEqual(cp.returncode,{'READY_FOR_A6_REVIEW':0,'INCOMPLETE':1,'REJECTED':2}[z['result']],cp.stderr)
  self.assertEqual(z['formally_closed_ticks'],[]);self.assertFalse(z['release_signed'])
  return z
 def test_clocks_cannot_fall_back_to_120(self):
  p,r,d=self.packet(715);backup=json.loads((self.d/'perf.json').read_text())
  def probe(raw):
   d['desktop_software']=self.put('perf.json',raw);self.put('packet.json',d);return self.check_cli(p,r)
  from copy import deepcopy
  def source():
   raw=deepcopy(backup);a=raw['arms']['purple-bell'];raw['arms']={'purple-bell':a}
   a['battle']={'present':[75]*120,'callback':[75]*120,'duration':9020,'trustedActionKeydowns':3};a['nativeKeyCount']=4
   raw.update(schema='ripple-swiftshader-diagnostic-v2',scope='SOFTWARE_COMPATIBILITY_ONLY',requested_s=9,status='OUTLIERS_RECORDED',observed_over_50ms_islands=['purple-bell'])
   return raw,a
  raw,a=source();self.assertEqual(probe(raw)['result'],'READY_FOR_A6_REVIEW') # 75 ms software only
  for name,edit in [
   ('short window',lambda z,a:a['battle'].update(duration=2000)),
   ('one short clock',lambda z,a:a['battle'].update(callback=[16]*120)),
   ('one large interior gap cannot excuse six missing seconds',lambda z,a:a['battle'].update(callback=[1]*60+[3100]+[1]*59)),
   ('zero dispatched',lambda z,a:a.update(nativeKeyCount=0)),
   ('no trusted event',lambda z,a:a['battle'].update(trustedActionKeydowns=0)),
   ('attempts do not prove delivery',lambda z,a:a['battle'].pop('trustedActionKeydowns')),
   ('invented delivery count',lambda z,a:a['battle'].update(trustedActionKeydowns=5)),
   ('missing elapsed',lambda z,a:a['battle'].pop('duration')),
   ('null requested',lambda z,a:z.update(requested_s=None))]:
   with self.subTest(name=name):
    raw,a=source();edit(raw,a);self.assertEqual(probe(raw)['result'],'INCOMPLETE')
  raw=self.unversion(deepcopy(backup));a=raw['arms']['purple-bell'];raw['arms']={'purple-bell':a}
  a['battle']={'present':[16]*120,'callback':[16]*120}
  z=probe(raw);self.assertEqual(z['result'],'INCOMPLETE');self.assertEqual(z['desktop_software_diagnostic']['source_format'],'LEGACY_CLOCKLESS')
  raw['observed_over_50ms_islands']=[];self.assertTrue(any('missing/inconsistent schema' in e for e in probe(raw)['unmet_inputs']));del raw['observed_over_50ms_islands']
  a['battle']['callback'].pop();self.assertTrue(any('only 119 intervals' in e for e in probe(raw)['unmet_inputs']));a['battle']['callback'].append(16)
  a['transition']['duration']=None;self.assertTrue(any('no frame-count fallback' in e for e in probe(raw)['unmet_inputs'])) # field presence, not an option to downgrade
  other,_=source();raw['arms']['morning-moss']=other['arms']['purple-bell'];a['transition'].pop('duration');raw['requested_s']=9
  self.assertTrue(any('desktop purple-bell: incomplete measured battle' in e for e in probe(raw)['unmet_inputs'])) # no per-arm format mixing
 def test_current_v2_must_have_a_recorder_final_status(self):
  p,r,d=self.packet(715);orig=(self.d/'perf.json').read_bytes()
  for status in (None,'FAIL','PARTIAL','PASS'):
   raw=json.loads(orig);raw.pop('status')
   if status is not None:raw['status']=status
   d['desktop_software']=self.put('perf.json',raw);self.put('packet.json',d)
   z=self.check_cli(p,r);self.assertEqual(z['result'],'INCOMPLETE')
   self.assertIn('v2 recorder final capture status',z['unmet_inputs'][0]);self.assertEqual(z['desktop_software_diagnostic']['source_status'],status)
 def test_another_failure_cannot_mask_a_failed_v2_diagnostic(self):
  p,r,d=self.packet(715);raw=json.loads((self.d/'perf.json').read_bytes())
  raw['status']='APP_OR_NETWORK_FAILURE';d['desktop_software']=self.put('perf.json',raw)
  d['mobile_844']['status']='FAIL';self.put('packet.json',d)
  z=self.check_cli(p,r);self.assertEqual(z['result'],'REJECTED')
  self.assertEqual(z['desktop_software_diagnostic']['evidence_use'],'INCOMPLETE_V2_DIAGNOSTIC')
  self.assertTrue(any('original report records an app/network failure' in s for s in z['failures']))
  self.assertTrue(any('touch 844' in s for s in z['failures']))
 def test_phone_full_route_must_match_independent_report(self):
  p,r,d=self.packet(715);row=d['ticks'][0]
  original_plan=self.s.read_text()
  def criterion(code):
   self.s.write_text(original_plan.replace('T-ISL3-004',code));d['plan_sha256']=g.dig(self.s)
   row.update(id=code,spec_sha256=g.plan(self.s)[code]['spec_sha256'])
  criterion('T-SYS-010')
  phone=self.receipt('physical_phone',d);wrapper=json.loads(phone.read_text())
  identity=json.loads((self.d/wrapper['run']['path']).read_text())
  common={'schema':'ripple-mobile-full-route-v1','status':'EVIDENCE_RECORDED','commit':d['target']['commit'],
          'html_sha256':d['target']['html']['sha256'],'offline_html':True,'native_touch':True,
          'viewport':[844,390],'full_route':{k:True for k in g.ROUTE}}
  sim=self.put('sim-route.json',{**common,'kind':'touch_simulator','physical_device':False,'emulated':True})
  raw={**common,'kind':'physical_phone','physical_device':True,'emulated':False,
       **{k:identity[k] for k in ('device','browser','quality')},
       'stage_observations':{k:{'input':'fixture touch '+k,'observation':'fixture observed '+k} for k in g.ROUTE}}
  row['manual']={'touch_simulation_full_route':sim}; m=row['manual']
  def bind(source=raw):
   ptr=self.put('actual-phone-route.json',source);m['physical_phone_full_route']=ptr;wrapper['full_route']=ptr
   self.put('packet.json',d);phone.write_text(json.dumps(wrapper));return ptr
  def check():
   return self.check_cli(p,r,'--target-phone',phone)
  ptr=bind();z=check()
  self.assertEqual(z['result'],'READY_FOR_A6_REVIEW',z);self.assertEqual(z['target_device_performance']['physical_phone']['status'],'EVIDENCE_FOR_A6')
  self.assertEqual(self.check_cli(p,r)['result'],'INCOMPLETE')
  wrapper.pop('full_route');phone.write_text(json.dumps(wrapper));self.assertEqual(check()['result'],'INCOMPLETE') # five scenes, not a full route
  for key,value in [('commit','0'*40),('html_sha256','0'*64),('device','different device'),('emulated',True),
                    ('kind','touch_simulator'),('viewport',[850,390]),('full_route',{k:k!='island_return' for k in g.ROUTE}),
                    ('stage_observations',{})]:
   with self.subTest(key=key):
    bind({**raw,key:value});self.assertEqual(check()['result'],'INCOMPLETE')
  for key,value in [('html_sha256','0'*64),('commit','0'*40)]:
   bind();bad={**wrapper,key:value};phone.write_text(json.dumps(bad));self.assertEqual(check()['result'],'INCOMPLETE')
  ptr=bind();(self.d/'other').mkdir();alias=self.put('other/actual-phone-route.json',(self.d/ptr['path']).read_bytes())
  for alt in [alias,{**ptr,'sha256':'0'*64},sim]:
   wrapper.update(full_route=alt);phone.write_text(json.dumps(wrapper));self.assertEqual(check()['result'],'INCOMPLETE')
  ptr=bind();m['touch_simulation_full_route']=alias;self.put('packet.json',d) # same bytes, different path
  self.assertTrue(any('distinct paths AND distinct SHA-256' in e for e in check()['unmet_inputs']))
  m['touch_simulation_full_route']=sim
  # Final SYS-011 keeps its own independent target, 2 h and manual release checks.
  criterion('T-SYS-011')
  for k in g.MANUAL['T-SYS-011']:
   if k in m:continue
   m[k]=self.put(k+'.json',{'sha256':common['html_sha256'],'status':'EVIDENCE_RECORDED','full_route':common['full_route'],
     'continuous_elapsed_seconds':7200,'offline':True,'stable_memory':True,'clean_audio':True,'verified_save':True})
  bind();desk=self.receipt('hardware_desktop',d)
  self.assertEqual(check()['result'],'INCOMPLETE') # only phone, no desktop
  opts=('--target-phone',phone,'--target-desktop',desk)
  self.assertEqual(self.check_cli(p,r,*opts)['result'],'READY_FOR_A6_REVIEW') # synthetic only; helper verifies 0 closed
  m.pop('two_hour_offline_play');self.put('packet.json',d);self.assertEqual(self.check_cli(p,r,*opts)['result'],'INCOMPLETE')
 def test_remote_must_be_external_same_candidate_missing_is_json(self):
  p,r,d=self.packet(715);good=json.loads(r.read_text());self.assertEqual(self.check_cli(p,r)['result'],'READY_FOR_A6_REVIEW')
  separate=self.reviewer/'proposal';separate.mkdir();q=separate/'proposal.json';q.write_bytes(p.read_bytes())
  sibling=separate/'remote.json';sibling.write_bytes(r.read_bytes())
  # A distinct proposal directory even when packet is NOT inside --evidence-root.
  self.assertEqual(self.check_cli(q,r)['result'],'READY_FOR_A6_REVIEW')
  for wrong in [self.d/'remote.json',sibling,self.reviewer/'not-there',self.reviewer]:
   with self.subTest(wrong=wrong.name):
    self.assertEqual(self.check_cli(q,wrong)['result'],'INCOMPLETE')
  joint={**d,**good};q.write_text(json.dumps(joint));self.assertEqual(self.check_cli(q,q)['result'],'INCOMPLETE')
  link=self.reviewer/'external-alias.json';link.hardlink_to(q)
  self.assertEqual(self.check_cli(q,link)['result'],'INCOMPLETE') # same original inode
  clone=self.reviewer/'outside-copy.json';clone.write_text(json.dumps(joint));self.assertEqual(self.check_cli(q,clone)['result'],'INCOMPLETE')
  symlink=separate/'through-proposal.json';symlink.symlink_to(r);self.assertEqual(self.check_cli(q,symlink)['result'],'INCOMPLETE')
  r.write_text(json.dumps({**good,'html_sha256':'0'*64}));self.assertEqual(self.check_cli(p,r)['result'],'INCOMPLETE')
  r.write_text(json.dumps({k:v for k,v in good.items() if k!='html_sha256'}));self.assertEqual(self.check_cli(p,r)['result'],'INCOMPLETE')
  r.write_text(json.dumps(good));self.assertEqual(self.check_cli(self.reviewer/'missing-packet.json',r)['result'],'INCOMPLETE')
  d['target']['baseline_html']=d['target']['html'];d['target']['baseline_commit']=d['target']['commit'];self.put('packet.json',d)
  z=self.check_cli(p,r);self.assertEqual(z['result'],'INCOMPLETE')
  self.assertTrue(any('same HTML bytes' in x for x in z['unmet_inputs']))
  self.assertTrue(any('distinct baseline Git commit' in x for x in z['unmet_inputs']))
if __name__=='__main__':unittest.main(verbosity=2)
