#!/usr/bin/env python3
"""Build a private 6dd control/camera fixture. Not the purple game or a release artifact."""
import argparse
import hashlib
import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WS = ROOT.parent
PLAN = WS / 'ripple-island-planning-work/src/world/plans'
WORLD = WS / 'ripple-m2-purple-world-work/src/world'
BASE = WS / 'ripple-m2-world-work/dist/ripple-island-m2-integrated-candidate.html'
FRONT = ROOT / 'src/ui/purple-bell-front.js'
HASH = {
    'base': '6dd22d9a4b3f2376e96717f63ad69cde2d93427465c9fe34ce9fc0e990f9b325',
    'outside': '49517e62236412ab0206ec3044d6ac680bd43e01e08f0508ede3e10f2216b53f',
    'interior': '97cc9992d04107cb724c59687a8110151230247fbf9dd5d93394128b9f3dece2',
}


def digest(data):
    if isinstance(data, str):
        data = data.encode()
    return hashlib.sha256(data).hexdigest()


def checked(file, expect):
    data = file.read_bytes()
    actual = digest(data)
    if actual != expect:
        raise SystemExit(f'Wrong lock for {file.name}: {actual}')
    return data


def substitute(source, old, new):
    if source.count(old) != 1:
        raise SystemExit(f'Wrong fixture anchor: {old[:90]}')
    return source.replace(old, new, 1)


def inline(v):
    return json.dumps(v, ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c')


p = argparse.ArgumentParser(description=__doc__)
p.add_argument('--base', type=Path, default=BASE)
p.add_argument('--out', type=Path, default=ROOT/'build/purple-front-harness.html')
p.add_argument('--geometry', type=Path, default=WORLD/'purple-geometry.js')
p.add_argument('--rules', type=Path, default=WORLD/'purple-rules.json')
p.add_argument('--scene', type=Path)
args = p.parse_args()

old = checked(args.base, HASH['base']).decode()
layouts = {layer: json.loads(checked(PLAN/f'purple-bell-{layer}.design.json', HASH[layer])) for layer in ('outside','interior')}
module = args.geometry.read_text() + '\n' + FRONT.read_text()
if args.scene:
    module += '\n' + args.scene.read_text()
if '</script' in module.lower():
    raise SystemExit('Unexpected script closer')
code = (ROOT/'tools/purple-front/harness.inc.js').read_text()
code = substitute(code,'/* PURPLE_FIXTURE_LAYOUTS */null',inline(layouts))
code = substitute(code,'/* PURPLE_FIXTURE_GATE */null',inline(json.loads(args.rules.read_bytes())['portal']))
new = substitute(old,"'use strict';\n(()=>{",module+"\n'use strict';\n(()=>{")
start = 'resize();restoreRoom(save.room,save.x,save.y);titleMenu();rAF=requestAnimationFrame(loop);'
new = substitute(new,start,code+'\n'+start)
new = substitute(new,'const key=WORLD.migration.newKey,oldKey=WORLD.migration.oldKey,',
                 "const key='ripple.purple-bell.front.only.v1',oldKey=key+'.none',")
new = substitute(new,'aria-label="晨苔岛实时动作游戏"','aria-label="紫钟前端内部测试"')
old_css = re.search(r'<style>(.*?)</style>',old,re.S).group()
old_actions = re.search(r'<div id="actions">.*?</div>',old,re.S).group()
assert old_css == re.search(r'<style>(.*?)</style>',new,re.S).group()
assert old_actions == re.search(r'<div id="actions">.*?</div>',new,re.S).group()
assert new.count('<script>') == new.count('</script>') == 1
args.out.parent.mkdir(parents=True, exist_ok=True)
args.out.write_text(new)
script = re.search(r'<script>(.*?)</script>',new,re.S).group(1)
subprocess.run(['node','--check','-'],input=script.encode(),check=True)
result = {
    'scope': 'private browser fixture compiled only, not a gameplay candidate or browser result',
    'sha256': digest(new), 'base': HASH['base'], 'front': digest(FRONT.read_bytes()),
    'frozenGeometry': digest(args.geometry.read_bytes()), 'mapHashes': {k:HASH[k] for k in layouts},
    'scene': (digest(args.scene.read_bytes()) if args.scene else None),
    'bytes': len(new.encode()),'baseFullCssAndFourActionMarkupByteIdentical': True,
}
(ROOT/'qa/purple-front/harness-build.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(result,ensure_ascii=False))
