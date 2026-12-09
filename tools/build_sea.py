"""Package the tiny two-berth QA sea continuation as a single offline HTML."""
import hashlib,json
from pathlib import Path
r=Path(__file__).resolve().parents[1]
s=r/'src'/'sea'
read=lambda n:(s/n).read_text(encoding='utf8')
template=read('prototype.template.html')
plan=read('morning-moon.qa.json')
compiled=json.dumps(json.loads(plan),ensure_ascii=False,separators=(',',':'))
code=read('prototype.js').replace('__SEA_PLAN__',compiled)
assert template.count('__SEA_GAME__')==template.count('__SEA_KERNEL__')==1
html=template.replace('__SEA_KERNEL__',read('sea-kernel.js')).replace('__SEA_GAME__',code)
assert html.count('/* SEA_QA_HOOK */')==html.count('/* SEA_QA_STEP */')==1
t=r/'dist'/'ripple-morning-moon-navigation-lab.html'
t.parent.mkdir(parents=True,exist_ok=True)
t.write_text(html,encoding='utf8')
print(t.name,len(html.encode()),hashlib.sha256(html.encode()).hexdigest())
