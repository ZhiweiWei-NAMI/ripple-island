"""Appendix III performance evidence. Local mechanical checks, never a sign-off."""
from datetime import datetime
import json
import math
from pathlib import Path
import re

TARGETS = ('hardware_desktop', 'physical_phone')
SCENES = ('movement', 'continuous_input', 'battle', 'key_transition', 'wind_lantern_heavy')
ISSUES = ('reproducible_stutter', 'freeze', 'lost_input')
ROUTE = ('fresh_save','all_five_seals','lighthouse','postcard','island_return')
MOBILE_ROUTES = {'physical_phone_full_route':'physical_phone','touch_simulation_full_route':'touch_simulator'}
NON_TARGET = re.compile(r'swiftshader|llvmpipe|lavapipe|softpipe|swrast|software[ -](?:renderer|rasterizer)|microsoft basic render|\bwarp\b|emulat(?:or|ed)|simulator|headless', re.I)

def elapsed_battle_window(data, requested_s):
    """A complete real-time capture can have fewer frames on a slow renderer.

    Unversioned frame counts are historical diagnostics only. A current
    capture must span the requested window (at least two seconds),
    on both clocks, with only the unsampled first/last frame edges omitted.
    """
    duration = data.get('duration')
    if type(requested_s) not in (int, float) or not math.isfinite(requested_s) or requested_s < 2:
        return False
    if type(duration) not in (int, float) or not math.isfinite(duration) or duration < requested_s * 1000:
        return False
    for name in ('present', 'callback'):
        series = data.get(name)
        if not isinstance(series, list) or len(series) < 2 or any(
                type(x) not in (int, float) or not math.isfinite(x) or x <= 0 for x in series):
            return False
        covered = sum(series)
        # Only frame edges are unsampled. A single slow interior frame must not
        # justify two unobserved edges or an almost entirely unobserved window.
        edge_budget = min(series[0] + series[-1], duration * 0.20) + 2
        if covered > duration + 2 or duration - covered > edge_budget:
            return False
    return len(data['present']) == len(data['callback'])


def new_software_format(report, arms):
    # Missing schema cannot masquerade as a historical capture if any new-only
    # marker survives. Authenticity of raw evidence always remains with A6.
    return ('schema' in report or 'scope' in report or 'observed_over_50ms_islands' in report
            or report.get('status') in ('SAMPLED','OUTLIERS_RECORDED','INCOMPLETE_CAPTURE','APP_OR_NETWORK_FAILURE')
            or any(isinstance(a, dict) and ('observed_over_50ms' in a or any(
                isinstance(a.get(k), dict) and 'trustedActionKeydowns' in a[k] for k in ('transition','battle')))
                   for a in arms.values()))


def clocked_report(report, arms, new_format):
    # Test for presence, never truthiness: null/zero/malformed timing metadata
    # must not silently select the old frame-count compatibility path. Once any
    # arm identifies this as a timed report, ALL arms must satisfy that format.
    return (new_format or 'requested_s' in report or any(isinstance(a, dict) and (
        'nativeKeyCount' in a or any(isinstance(a.get(k), dict) and 'duration' in a[k]
        for k in ('transition','battle'))) for a in arms.values()))


def valid_timed_arm(arm, requested_s, require_trusted):
    b = arm.get('battle')
    if not isinstance(b, dict) or not elapsed_battle_window(b, requested_s):
        return False
    sent = arm.get('nativeKeyCount')
    if type(sent) is not int or sent < 2:
        return False
    # Historical timed captures counted successful browser-keyboard actions.
    # New captures also count matching in-window trusted DOM keydown deliveries.
    if require_trusted or 'trustedActionKeydowns' in b:
        n = b.get('trustedActionKeydowns')
        if type(n) is not int or not 2 <= n <= sent:
            return False
    return True


def captured_software(arms, requested_s):
    """Classify a *new* software capture; old reports are never normalized on disk."""
    over = [island for island, arm in arms.items()
            if any(x > 50 for phase in ('transition', 'battle') for key in ('present', 'callback')
                   for x in arm.get(phase, {}).get(key, []))]
    if any(a.get('error') or a.get('external') for a in arms.values()):
        return 'APP_OR_NETWORK_FAILURE', over, 2
    if not arms or any(a.get('failure') or not a.get('confirmed_actual_battle')
                       or not a.get('battle_present_at_end') or not valid_timed_arm(a, requested_s, True) for a in arms.values()):
        return 'INCOMPLETE_CAPTURE', over, 1
    return ('OUTLIERS_RECORDED' if over else 'SAMPLED'), over, 0


def text_field(value):
    return isinstance(value, str) and value.strip().casefold() not in ('', 'unknown', 'unavailable', 'n/a')


def external_receipt(path, root, proposal):
    # Check the supplied path as well as its final destination. Do not accept a
    # receipt delivered through a proposal-owned symlink or the proposal inode.
    src = Path(path).absolute()
    dst = src.resolve()
    forbidden = (root.resolve(), Path(proposal).resolve().parent, Path(proposal).absolute().parent)
    if any(p.is_relative_to(d) for p in (src, dst) for d in forbidden):
        raise ValueError('independent receipt must be outside both the evidence and proposal directories')
    if dst.samefile(proposal):
        raise ValueError('proposal itself is not an independent receipt')
    return dst


def pointer_id(raw):
    return (raw.get('path'),raw.get('sha256')) if isinstance(raw, dict) else (None,None)


def mobile_route(kind, route, commit, html, errors, label):
    def problem(msg):
        errors.append(label + ': ' + msg)
    phone = kind == 'physical_phone'
    if (route.get('schema') != 'ripple-mobile-full-route-v1' or route.get('kind') != kind
            or route.get('status') != 'EVIDENCE_RECORDED' or route.get('commit') != commit
            or route.get('html_sha256') != html):
        problem('wrong original route type, commit or offline HTML SHA-256')
    if (route.get('physical_device') is not phone or route.get('emulated') is not (not phone)
            or route.get('native_touch') is not True or route.get('offline_html') is not True
            or route.get('viewport') != [844,390]):
        problem('requires the stated independent device class, offline HTML and 844×390 native touch')
    stages = route.get('full_route')
    if not isinstance(stages, dict) or any(stages.get(k) is not True for k in ROUTE):
        problem('incomplete fresh-save route through five seals, lighthouse, postcard and return')
    if phone:
        if (not all(text_field(route.get(k)) for k in ('device','browser','quality'))
                or NON_TARGET.search(json.dumps([route.get(k) for k in ('device','browser','renderer','browserFlags')],ensure_ascii=False))
                or 'arms' in route or route.get('scope') == 'SOFTWARE_COMPATIBILITY_ONLY'):
            problem('physical phone original missing physical device identity or identifies a simulator/software renderer')
        notes = route.get('stage_observations')
        for k in ROUTE:
            obs = notes.get(k) if isinstance(notes, dict) else None
            if not isinstance(obs, dict) or not all(text_field(obs.get(f)) for f in ('input','observation')):
                problem(k + ': original phone route missing observed input/outcome')


def target_receipt(kind, path, root, expected_commit, expected_html, attachment_json, *, proposal, required_routes=()):
    """Use ONLY the independent CLI receipt and its digest-bound original run.

    Status is at most EVIDENCE_FOR_A6, not verification that a person really ran
    a device. Independent acquisition/identity and the observations need review.
    """
    errors, failures = [], []
    state = {'status': 'PENDING', 'unmet_inputs': errors, 'observed_failures': failures}
    if path is None:
        errors.append('independent target receipt not supplied')
        return state
    state['status'] = 'INVALID_EVIDENCE'
    try:
        path = external_receipt(path, root, proposal)
        receipt = json.loads(path.read_text(encoding='utf-8'))
        if not isinstance(receipt, dict) or receipt.get('schema') != 'ripple-independent-target-v1':
            raise ValueError('not an independent target-device receipt')
        if (receipt.get('commit') != expected_commit or receipt.get('html_sha256') != expected_html
                or 'target' in receipt or 'ticks' in receipt):
            raise ValueError('independent device receipt itself must bind the exact commit and HTML, not a proposal')
        if not text_field(receipt.get('observer')):
            raise ValueError('missing independent observer')
        stamp = datetime.fromisoformat(receipt['observed_at'].replace('Z', '+00:00'))
        if stamp.utcoffset() is None:
            raise ValueError('observation timestamp needs a time zone')
    except (OSError, RuntimeError, ValueError, TypeError, KeyError, AttributeError, UnicodeError) as exc:
        errors.append(str(exc))
        return state

    run = attachment_json(root, receipt.get('run'), errors, kind + ' original run')
    if not run:
        if not errors:
            errors.append('empty original run')
        return state
    if run.get('schema') != 'ripple-target-gameplay-v1' or run.get('kind') != kind:
        errors.append('wrong original run type: software and touch simulation are not target devices')
    if not re.fullmatch(r'[0-9a-f]{40}', str(expected_commit)) or not re.fullmatch(r'[0-9a-f]{64}', str(expected_html)) \
       or run.get('commit') != expected_commit or run.get('html_sha256') != expected_html:
        errors.append('original observation does not match the exact commit and offline HTML')
    if run.get('offline_html') is not True or run.get('emulated') is not False or run.get('physical_device') is not True:
        errors.append('requires genuine offline gameplay on the physical target; emulation is ineligible')
    if not all(text_field(run.get(k)) for k in ('device', 'browser', 'quality')):
        errors.append('device model, browser version and actual quality must be recorded')
    if kind == 'hardware_desktop' and (run.get('hardware_accelerated') is not True or not text_field(run.get('renderer'))):
        errors.append('normally enabled desktop hardware acceleration and its renderer were not recorded')
    if kind == 'physical_phone' and run.get('native_touch') is not True:
        errors.append('physical phone requires actual native touch input')
    identity = [run.get(k) for k in ('device', 'renderer', 'browser', 'browserFlags')]
    if NON_TARGET.search(json.dumps(identity, ensure_ascii=False)) or 'arms' in run or run.get('scope')=='SOFTWARE_COMPATIBILITY_ONLY':
        errors.append('software, emulated or legacy software-arm identity cannot establish target provenance')
    vp = run.get('viewport')
    if not isinstance(vp, list) or len(vp) != 2 or any(type(v) is not int or v <= 0 for v in vp):
        errors.append('actual viewport dimensions missing')
    elif kind == 'physical_phone' and vp[0] <= vp[1]:
        errors.append('physical phone must run in landscape')
    valid_identity = not errors
    if kind == 'physical_phone' and (required_routes or 'full_route' in receipt):
        ptr = receipt.get('full_route'); rid = pointer_id(ptr)
        route = attachment_json(root, ptr, errors, 'external phone full route')
        if any(pointer_id(p) != rid for p in required_routes):
            errors.append('external phone full route: relative path AND SHA-256 must match the manual physical-phone original')
        if rid[0] is not None and (rid[0] == pointer_id(receipt.get('run'))[0] or rid[1] == pointer_id(receipt.get('run'))[1]):
            errors.append('external phone full route: expected a separate original, not just the five-scene performance run')
        if route:
            mobile_route(kind, route, expected_commit, expected_html, errors, 'external phone full route')
            if any(route.get(k) != run.get(k) for k in ('device','browser','quality','viewport')):
                errors.append('external phone full route: device/browser/quality/viewport differ from the attested phone run')
    scenes = run.get('scenes')
    for name in SCENES:
        obs = scenes.get(name) if isinstance(scenes, dict) else None
        if not isinstance(obs, dict) or not all(text_field(obs.get(k)) for k in ('input', 'observation')):
            errors.append(name + ': real input and observation missing')
            continue
        issues = obs.get('issues')
        samples = obs.get('frame_intervals_ms')
        if 'frame_intervals_ms' in obs and (not isinstance(samples, list) or not samples or any(
                type(x) not in (int, float) or not math.isfinite(x) or x <= 0 for x in samples)):
            errors.append(name + ': invalid supplied target frame intervals')
        if not isinstance(issues, list) or any(i not in ISSUES for i in issues):
            errors.append(name + ': must record issues explicitly, even when none')
        else:
            failures.extend(name + ': ' + i for i in issues)
    if valid_identity and (failures or not errors):
        state['status'] = 'OBSERVED_FAILURE' if failures else 'EVIDENCE_FOR_A6'
        state['run_sha256'] = receipt['run']['sha256']
    return state
