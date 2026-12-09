"""Compress honest browser renders for syncing proof to GitHub. Never add labels to gameplay pixels."""
from PIL import Image
from pathlib import Path
import shutil
qa=Path(__file__).resolve().parents[2]/'qa';dst=qa/'scene';dst.mkdir(exist_ok=True)
for p in [qa/'m2-world-1x.png',*qa.glob('m2-walk-*.png')]:
  if p.exists():
    Image.open(p).convert('RGB').save(dst/f'{p.stem}.webp',format='WEBP',quality=88,method=4)
if (qa/'m2-scene-smoke.json').exists():shutil.copyfile(qa/'m2-scene-smoke.json',dst/'m2-scene-smoke.json')
