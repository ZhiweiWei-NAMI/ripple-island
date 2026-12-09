"""Build a transparent cross-scenario acceptance record for the same offline bytes."""
from pathlib import Path
import hashlib,json
R=Path(__file__).resolve().parents[2]
Q=R/'qa/world'
load=lambda s:json.loads((Q/s).read_text())
build=load('purple-build.json')
bundle=R/'dist/ripple-purple-bell-local.html'
sha=hashlib.sha256(bundle.read_bytes()).hexdigest()
assert sha==build['builtSha256']
geometry=load('purple-geometry.json'); logic=load('purple-mechanics.json')
seam,trace,egress,boss,side=(load(f'purple-input-{n}.json') for n in ('seam','seam-loops','egress','boss','optional'))
B=[seam,trace,egress,boss,side]
assert all(a['sha']==sha and not a['networkRequests'] and not a['errors'] for a in B)
assert geometry['verdict']==logic['verdict']=='PASS'
assert all(a['verdict']=='PASS' for a in [seam,egress,boss,side])
assert trace['verdict']=='FAIL' and trace['final']['surface']=='interior' and len(trace['loops'])==4
assert sorted((a['surface'],a['type']) for a in trace['loops'])==[('interior','alternateLoop'),('interior','loopClockwise'),('outside','alternateLoop'),('outside','loopClockwise')]
assert all(a['zeroAttack'] and a['zeroDamage'] for a in trace['loops'])
q=egress['egress']
assert q['absoluteBlockedOffset']>q['projectedBodyGateHalfWidth'] and q['blocked']['surface']=='interior' and q['pass']['surface']=='outside'
assert q['sceneVisibleGateWidth']==2*(q['projectedBodyGateHalfWidth']+10)
assert abs(trace['final']['at'][0]-q['savedInputSnapshot'][0])<.00001
assert trace['seam']['deltaTicks']<18 and seam['seam']['deltaTicks']<18
assert max(a['delta'] for r in [seam,trace] for a in r['seam']['screenAxis'])<1
arm=boss['activeExit']
assert any(v['live']<=arm['exit']['tick']<v['end'] and v['epoch']==arm['exit']['epoch'] for v in arm['live'])
assert arm['exit']['clearedEffects']>0 and arm['sameOutsideHp'] and boss['victory']['secondAwardAbsent']
assert [a[1] for a in side['notes'][-3:]]==[220,495,330]
source_names=['purple-geometry.json','purple-mechanics.json','purple-input-seam.json','purple-input-seam-loops.json','purple-input-egress.json','purple-input-boss.json','purple-input-optional.json']
result={
 'buildSha256':sha,'bytes':bundle.stat().st_size,
 'functionalVerdict':'PASS: standalone two-surface walk/play slice across named independent and scoped cases',
 'singleLongSequenceVerdict':'FAIL retained; all four tracked loop goals reached, extra off-axis egress hit the expected jamb. Same snapshot replayed and walked out; no code/threshold changes.',
 'releaseVerdict':'HOLD for product smoothness/physical mobile QA; not a whole-archipelago release',
 'sameBuildAndNoNetworkOrJsErrors':True,
 'surfaceLoopCounts':{'geometry':len(geometry['loops']),'fixedStep':len(logic['walks']),'trustedInput':len(trace['loops'])},
 'testCounts':{'geometryTruePortals':len(geometry['portals']),'geometryArenaOffsets':len(geometry['arena'])},
 'trustedSeamTrials':[{k:x['seam'][k] for k in ['deltaTicks','actualTrustedReversal','screenAxis']} for x in (trace,seam)],
 'trustedLoops': trace['loops'],'blockedThenWalkedRealExit':q,
 'bossRetiredWhileEffectLive':arm,'victory':boss['victory'],'optionalNotes':side['notes'],
 'performanceBoundary':{
  'hardware':'Headless Chromium plus mobile emulation and forced software 2D; native iOS/Android and sustained hardware frame pacing not tested',
  'RAFSelection':'mixed full-case intervals, includes CDP coordination, cold load, and screen captures; not a controlled sample of only movement',
  'mixedRAF':{s['cas']:{k:s['observed'][k] for k in ('frameCount','rafP95Ms','rafMaxMs')} for s in [seam,egress,boss,side]},
  'gateFeel':'logical bidirectional opening meets authored dimensions. Door centre tolerance should be independently tested by a real mobile player before a polished release.',
 },
 'sourceQA':{name:hashlib.sha256((Q/name).read_bytes()).hexdigest() for name in source_names},
}
(Q/'purple-final-audit.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print(result['functionalVerdict'],sha)
