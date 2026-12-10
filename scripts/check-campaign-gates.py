#!/usr/bin/env python3
"""Fail-closed packet preflight for the independent A6 game QA gate; never signs closed ticks.

Stdlib, local inputs only. Remote and A6 judgements stay out of candidate-authored packets.
See ../GATES.md for trust scope, examples, and manual release requirements.
"""
from argparse import ArgumentParser
from collections import Counter
from datetime import datetime
from hashlib import sha256
from pathlib import Path
import json
import math
import re
import sys

ID = r'T-[A-Z0-9]+-[0-9]{3}'
TICK = re.compile(r'^- \[([ xX])\] `(' + ID + r')` +(.*)$', re.M)
SHA256 = re.compile(r'^[0-9a-f]{64}$')
GITSHA = re.compile(r'^[0-9a-f]{40}$')
REF = re.compile(r'^refs/heads/[A-Za-z0-9][A-Za-z0-9._/-]*$')
REPO = 'ZhiweiWei-NAMI/ripple-island'
ISLANDS = ('morning-moss','moon-shell','purple-bell','red-maple','wind-lantern')
MANUAL = {
    'T-SYS-007': ('whole_save_round_trip',),
    'T-SYS-009': ('desktop_zero_save_full_route',),
    'T-SYS-010': ('physical_phone_full_route','touch_simulation_full_route'),
    'T-CHK-096': ('wind_five_volleys_shown',),
    'T-CHK-105': ('two_hour_offline_play',),
    'T-SYS-011': ('whole_save_round_trip','desktop_zero_save_full_route',
                  'physical_phone_full_route','touch_simulation_full_route',
                  'wind_five_volleys_shown','two_hour_offline_play','all_signed_evidence_index'),
}
CORE = ('before/after same registered camera', 'positive triggered event', 'negative did not trigger',
        'max frame time <=50ms software desktop', '844×390 actual touch input', 'exact GitHub ref verified')
def dig(path):
    digest=sha256()
    with path.open('rb') as fd:
        while block:=fd.read(1024*1024):
            digest.update(block)
    return digest.hexdigest()
def read(p):
    return json.loads(p.read_text(encoding='utf-8'))
def plan(path):
    s=path.read_text(encoding='utf-8')
    hits=list(TICK.finditer(s))
    entries={m[2]:{'line':s.count('\n',0,m.start())+1,'spec':m[3],'checked':m[1].lower()=='x',
                    'spec_sha256':sha256(m[0].encode('utf-8')).hexdigest()} for m in hits}
    if not entries or len(entries)!=len(hits):
        raise ValueError('authoritative checkbox IDs absent or repeated')
    return entries
def obj(x):
    return x if isinstance(x,dict) else {}
def string(x):
    return x if isinstance(x,str) else ''
def match(pattern,x):
    return bool(pattern.fullmatch(string(x)))
def digest_pointer(root,pointer,errors,label,formats=()):
    ptr=obj(pointer); text=string(ptr.get('path')); sig=string(ptr.get('sha256'))
    if not text or not match(SHA256,sig):
        errors.append(label+': missing relative path or SHA-256')
        return None
    p=Path(text)
    if p.is_absolute() or any(i in ('..','.git','.hg','.svn') for i in p.parts):
        errors.append(label+': unsafe relative path')
        return None
    f=(root/p).resolve()
    if not f.is_relative_to(root) or not f.is_file():
        errors.append(label+': artifact missing or outside evidence root')
        return None
    if dig(f)!=sig:
        errors.append(label+': artifact SHA-256 mismatch')
        return None
    if formats:
        with f.open('rb')as fd: sample=fd.read(12)
        if not any(sample.startswith(prefix) for prefix in formats):
            errors.append(label+': artifact is not an original PNG/JPEG')
            return None
    return f
def attachment_json(root,p,errors,label):
    f=digest_pointer(root,p,errors,label)
    if not f:return {}
    try:
        x=read(f)
        if not isinstance(x,dict):raise TypeError('not a JSON object')
        return x
    except (ValueError,TypeError,UnicodeError) as e:
        errors.append(label+': invalid JSON ('+str(e)+')')
        return {}
def intervals(raw,label,errors,failures,minimum):
    if not isinstance(raw,list):
        errors.append(label+': raw intervals missing')
        raw=[]
    valid=[x for x in raw if type(x) in (float,int) and math.isfinite(x) and x>0]
    if len(valid)!=len(raw):
        errors.append(label+': nonpositive/nonfinite interval in raw record; not a clean window')
    raw=valid
    n=len(raw);maximum=max(raw)if raw else None
    over=sum(x>50 and not math.isclose(x,50,rel_tol=0,abs_tol=1e-6) for x in raw)
    if over:failures.append(f'{label}: {over}/{n} over 50ms, max {maximum:.3f}ms')
    if n<minimum:errors.append(f'{label}: only {n} intervals (need {minimum}, never inferred from FPS)')
    return {'n':n,'max_ms':maximum,'count_over_50':over}
def perf(root,ptr,html,errors,failures):
    z=attachment_json(root,ptr,errors,'desktop_software')
    if z.get('sha256')!=html:errors.append('desktop_software: HTML hash did not match target')
    if z.get('viewport')!=[1280,720]:errors.append('desktop_software: desktop 1280×720 scope missing')
    arms=obj(z.get('arms')); detail={}
    for il in ISLANDS:
        arm=obj(arms.get(il)); d=detail[il]={}
        prefix='desktop '+il
        if arm.get('confirmed_actual_battle') is not True or not obj(arm.get('battleIn')).get('foe'):
            errors.append(prefix+': no verified real game encounter started')
            continue
        if 'SwiftShader' not in string(arm.get('renderer')):
            errors.append(prefix+': no browser attestation for software renderer')
        if arm.get('error') or arm.get('external'):
            failures.append(prefix+': app errors or network attempts present')
        if arm.get('battle_present_at_end') is not True:
            errors.append(prefix+': encounter did not remain active until end of this timing window')
        for phase,data in [('enter',obj(arm.get('transition'))),('battle',obj(arm.get('battle')))]:
            min_n=2 if phase=='enter' else 120
            # Both untrimmed presentation and wall-clock samples must qualify. Count exactly 50 as permitted.
            d[phase]={k:intervals(data.get(k),prefix+' '+phase+' '+k,errors,failures,min_n) for k in ('present','callback')}
            if d[phase]['present']['n']!=d[phase]['callback']['n']:
                errors.append(prefix+' '+phase+': presentation/callback counts differ')
    ms=attachment_json(root,z.get('memory_stability'),errors,'desktop_software memory_stability')
    if ms.get('sha256')!=html or ms.get('status') != 'NO_CONTINUING_RISE' or not ms.get('method'):
        errors.append('desktop_software: independent longer memory/stability receipt not present; short samples cannot sign no leak')
    return detail
def evidence_arm(root,arm,title,required,errors):
    z=obj(arm)
    digest_pointer(root,z.get('log'),errors,title+' log')
    if not string(z.get('input')).strip() or not string(z.get('result')).strip():
        errors.append(title+': exact native input and outcome omitted')
    if any(not isinstance(z.get(k),dict) or not z[k] for k in ('before_state','after_state')):
        errors.append(title+': before/after state with actual values needed')
    pos=z.get('world_xyz')
    if not isinstance(pos,list) or len(pos)!=3 or any(type(x) not in (int,float) or not math.isfinite(x) for x in pos):
        errors.append(title+': finite player/interaction world xyz needed')
    audio=obj(z.get('audio')); mode=audio.get('status')
    if mode=='ACTUALLY_PLAYED':
        if not audio.get('names') or not isinstance(audio['names'],list) or not all(string(n).strip() for n in audio['names']):
            errors.append(title+': actual audio event names missing')
    elif mode in ('MUST_NOT_PLAY','STATIC_TEST_NO_AUDIO_EXPECTED'):
        if not string(audio.get('why')).strip():
            errors.append(title+': reason for no audio is required; A6 must separately adjudicate applicability')
    else:
        errors.append(title+': explicit audio outcome missing; mute-only test cannot prove hot-path sound')
    if z.get('triggered') is not required:
        errors.append(title+': real crossed/suppressed trigger not clear')
    if not required and not string(z.get('cause')).strip():
        errors.append(title+': precise negative trigger boundary/guard needed (button absent is not equivalent)')
def remote_ok(receipt,target,errors):
    if not receipt:
        errors.append('verified remote: separate A6/maintainer GitHub ref readback missing (local git SHA is not remote proof)')
        return
    try:
        d=read(receipt)
        if d.get('repo')!=REPO or d.get('source')!='github-ref-readback' \
          or d.get('ref')!=target.get('ref') or d.get('commit')!=target.get('commit'):
            raise ValueError('incorrect repository/ref/commit')
        ts=datetime.fromisoformat(d['observed_at'].replace('Z','+00:00'))
        if ts.tzinfo is None or ts.utcoffset() is None:
            raise ValueError('timezone missing')
    except (ValueError,TypeError,KeyError,AssertionError,AttributeError,UnicodeError):
        errors.append('verified remote: proof did not bind repository, exact ref, commit and timezone-aware timestamp')

def validate(spec, path, root, remote):
    ids=plan(spec);pdata=read(path); root=root.resolve(); errors=[];failures=[];target=obj(pdata.get('target'))
    psha=dig(spec)
    if pdata.get('schema')!='ripple-a6-evidence-v1' or pdata.get('repo')!=REPO or pdata.get('plan_sha256')!=psha:
        errors.append('packet schema/repository/exact source plan hash do not match')
    if not match(GITSHA,target.get('commit')) or not match(GITSHA,target.get('baseline_commit')) or target.get('commit')==target.get('baseline_commit'):
        errors.append('target: candidate and distinct baseline Git commit SHAs required')
    ref=string(target.get('ref'))
    if not match(REF,ref) or any(i in ('..','//','@{') for i in ref) or ref.endswith(('/','.')):
        errors.append('target: exact remote development ref required')
    if not target.get('changed_functions') or not isinstance(target['changed_functions'],list) or not all(string(s).strip() for s in target['changed_functions']):
        errors.append('target: changed paths/functions must be listed')
    fa=digest_pointer(root,target.get('html'),errors,'target built HTML')
    fb=digest_pointer(root,target.get('baseline_html'),errors,'baseline HTML')
    h=obj(target.get('html')).get('sha256')
    hbase=obj(target.get('baseline_html')).get('sha256')
    if fa and fb and h==hbase:errors.append('before and after cannot be the same HTML bytes')
    remote_ok(remote,target,errors)
    checks=pdata.get('ticks')
    round_id=pdata.get('iteration')
    if type(round_id)is not int or not (38<=round_id<=1000):
        errors.append('missing genuine iteration number in the plan range 038–1,000')
    if not isinstance(checks,list)or not checks:errors.append('no candidate Tick to review');checks=[]
    seen=set()
    for raw in checks:
        t=obj(raw);k=string(t.get('id'))
        if not match(re.compile('^'+ID+'$'),k) or k not in ids or k in seen:
            errors.append('unknown or duplicate Tick '+repr(k));continue
        seen.add(k)
        if t.get('spec_sha256')!=ids[k]['spec_sha256']:
            errors.append(k+': evidence must bind full canonical checkbox requirement, not narrower paraphrase')
        reg=obj(t.get('registered_frames'));a=digest_pointer(root,reg.get('before'),errors,k+' before frame',(b'\x89PNG\r\n\x1a\n',b'\xff\xd8\xff'))
        b=digest_pointer(root,reg.get('after'),errors,k+' after frame',(b'\x89PNG\r\n\x1a\n',b'\xff\xd8\xff'))
        r=attachment_json(root,reg.get('registration'),errors,k+' camera/pose receipt')
        if r.get('candidate_sha256')!=h or r.get('baseline_sha256')!=hbase or r.get('same_camera_and_pose') is not True:
            errors.append(k+': independent registered camera/pose receipt not tied to both build hashes')
        if a and b and dig(a)==dig(b):
            errors.append(k+': identical before/after image bytes cannot prove a visible improvement')
        evidence_arm(root,t.get('positive'),k+' positive',True,errors)
        evidence_arm(root,t.get('negative'),k+' negative',False,errors)
        # All clauses are reviewed against canonical row by a person; a supplied claim is not signoff.
        clauses=t.get('covered_clauses')
        if not clauses or not isinstance(clauses,list) or any(not string(v).strip() for v in clauses):
            errors.append(k+': no proposed clause-by-clause coverage')
        for c in MANUAL.get(k,()):
            paper=attachment_json(root,obj(t.get('manual')).get(c),errors,k+' '+c)
            if paper.get('sha256')!=h or paper.get('status')!='EVIDENCE_RECORDED':
                errors.append(k+' '+c+': no same-release manual evidence')
    mob=obj(pdata.get('mobile_844'))
    mi=attachment_json(root,mob.get('artifact'),errors,'touch 844×390 actual controls')
    if mob.get('status')=='FAIL' or mi.get('status')=='FAIL':
        failures.append('touch 844×390 observed failure')
    if mi.get('html_sha256')!=h or mi.get('viewport')!=[844,390] or mi.get('native_touch')is not True or mi.get('status')!='PASS':
        errors.append('touch 844×390: exact candidate and genuine native touch evidence not verified')
    detail=perf(root,pdata.get('desktop_software'),h,errors,failures)
    return {
        'result':'REJECTED' if failures else 'INCOMPLETE' if errors else 'READY_FOR_A6_REVIEW',
        'canonical_plan_sha256':psha,'candidate_ticks':sorted(seen),'failures':failures,'unmet_inputs':errors,
        'desktop_software_raw_derived':detail,'formally_closed_ticks':[],
        'message':'This validator never closes a Tick or signs a release. Final decision belongs to independent A6 with actual remote readback.'
    }

def main(argv=None):
    p=ArgumentParser(description=__doc__);p.add_argument('masterplan',type=Path);p.add_argument('--packet',type=Path);p.add_argument('--evidence-root',type=Path);p.add_argument('--verified-remote',type=Path);p.add_argument('--list',action='store_true');a=p.parse_args(argv)
    canon=plan(a.masterplan)
    if a.packet:
        if not a.evidence_root:p.error('--packet requires --evidence-root')
        data=validate(a.masterplan,a.packet,a.evidence_root,a.verified_remote)
        print(json.dumps(data,ensure_ascii=False,indent=2))
        return {'READY_FOR_A6_REVIEW':0,'INCOMPLETE':1,'REJECTED':2}[data['result']]
    print(json.dumps({'plan_sha256':dig(a.masterplan),'unique_checkbox_count':len(canon),'author_text_checks':sum(v['checked']for v in canon.values()),'per_group':dict(Counter(k.split('-')[1]for k in canon)),**({'ticks':canon}if a.list else {})},ensure_ascii=False,indent=2))
    return 0
if __name__=='__main__':sys.exit(main())
