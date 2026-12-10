"""Synthetic schema tests for the QA validator; these are not game evidence."""
from pathlib import Path
import importlib.util,json,tempfile,unittest
G=Path(__file__).with_name('check-campaign-gates.py')
spec=importlib.util.spec_from_file_location('campaign_gates',G);g=importlib.util.module_from_spec(spec);spec.loader.exec_module(g)

class Gates(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.d=Path(self.tmp.name);self.s=self.d/'plan.md';self.s.write_text('- [ ] `T-ISL3-004` [A6] Synthetic requirement for checking source-plan shape.\n',encoding='utf-8')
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
  ar={'confirmed_actual_battle':True,'battle_present_at_end':True,'battleIn':{'foe':'mock verified'},'renderer':'ANGLE SwiftShader','transition':{'present':[16.7,19.0],'callback':[17,18]},'battle':{'present':raw,'callback':list(raw)}}
  desktop=j('perf.json',{'viewport':[1280,720],'sha256':now['sha256'],'arms':{x:ar for x in g.ISLANDS},'memory_stability':j('mem.json',{'sha256':now['sha256'],'status':'NO_CONTINUING_RISE','method':'mock evidence, schema test'})})
  mobile=j('mobile.json',{'html_sha256':now['sha256'],'native_touch':True,'viewport':[844,390],'status':'PASS','physical_device':False})
  pos={'log':j('pos.json',{'mock':True}),'input':'native pointer','result':'entered','before_state':{'hp':100},'after_state':{'hp':91},'world_xyz':[2,0,8],'audio':{'status':'ACTUALLY_PLAYED','names':['mock-hit']},'triggered':True}
  neg={**pos,'log':j('neg.json',{'mock':True}),'result':'not triggered','after_state':{'hp':100},'triggered':False,'cause':'terminal range reached','audio':{'status':'MUST_NOT_PLAY','why':'outside range'}}
  target={'commit':'a'*40,'baseline_commit':'b'*40,'ref':'refs/heads/work/verified','changed_functions':['src/Game.ts#load'],'html':now,'baseline_html':old}
  row={'id':'T-ISL3-004','spec_sha256':g.plan(self.s)['T-ISL3-004']['spec_sha256'],'registered_frames':{'before':a,'after':b,'registration':d},'covered_clauses':['mock row full wording'],'positive':pos,'negative':neg}
  d={'target':target,'repo':g.REPO,'schema':'ripple-a6-evidence-v1','plan_sha256':g.dig(self.s),'iteration':46,'ticks':[row],'desktop_software':desktop,'mobile_844':{'status':'PASS','artifact':mobile}}
  j('packet.json',d);j('remote.json',{'repo':g.REPO,'ref':target['ref'],'commit':target['commit'],'source':'github-ref-readback','observed_at':'2026-12-10T03:00:00Z'})
  return self.d/'packet.json',self.d/'remote.json',d
 def test_clean_still_not_closed(self):
  p,r,d=self.packet(50)
  data=g.validate(self.s,p,self.d,r)
  self.assertEqual(data['result'],'READY_FOR_A6_REVIEW',data)
  self.assertEqual(data['formally_closed_ticks'],[])
 def test_50_veto_even_otherwise_clean(self):
  p,r,d=self.packet(50.1)
  z=g.validate(self.s,p,self.d,r)
  self.assertEqual(z['result'],'REJECTED')
  self.assertEqual(z['formally_closed_ticks'],[])
 def test_missing_remote_and_duplicate_criteria(self):
  p,r,d=self.packet(41)
  d['ticks']+=d['ticks'];self.put('packet.json',d);z=g.validate(self.s,p,self.d,None)
  self.assertEqual(z['result'],'INCOMPLETE')
  self.assertTrue(any('duplicate' in x for x in z['unmet_inputs']))
  self.assertTrue(any('remote' in x for x in z['unmet_inputs']))
 def test_ref_wrong_commit_not_accepted(self):
  p,r,_=self.packet(45)
  z=json.loads(r.read_text());z['commit']='f'*40;self.put('remote.json',z)
  self.assertEqual(g.validate(self.s,p,self.d,r)['result'],'INCOMPLETE')
 def test_manual_truth_cannot_be_assumed_from_simulator(self):
  p,r,d=self.packet(46);self.s.write_text(self.s.read_text().replace('T-ISL3-004','T-SYS-010'));d['plan_sha256']=g.dig(self.s)
  row=d['ticks'][0];row['id']='T-SYS-010';row['spec_sha256']=g.plan(self.s)[row['id']]['spec_sha256'];self.put('packet.json',d)
  z=g.validate(self.s,p,self.d,r)
  self.assertEqual(z['result'],'INCOMPLETE')
  self.assertTrue(any('physical_phone_full_route' in x for x in z['unmet_inputs']))
if __name__=='__main__':unittest.main(verbosity=2)
