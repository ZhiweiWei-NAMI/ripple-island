"""Build the offline M1 HTML by embedding the reviewed game-format WebP atlas."""
from pathlib import Path
import base64
import hashlib
import json

root = Path(__file__).resolve().parents[1]
atlas = root / "assets/runtime/m1"
meta = json.loads((atlas / "actors.json").read_text(encoding="utf-8"))
image = (atlas / "actors.webp").read_bytes()
if hashlib.sha256(image).hexdigest() != meta["sha256"]:
    raise SystemExit("M1 atlas SHA-256 mismatch")
src = (root / "src/game/ripple-island.html").read_text(encoding="utf-8")
mark = "/* EMBED_M1_ATLAS */null"
if src.count(mark) != 1:
    raise SystemExit("Expected exactly one atlas marker")
data = {"image": "data:image/webp;base64," + base64.b64encode(image).decode("ascii"), "sprites": meta["sprites"]}
out = root / "dist/ripple-island-m1.html"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_bytes(src.replace(mark, json.dumps(data, ensure_ascii=False, separators=(",", ":"))).encode("utf-8"))
print(f"{hashlib.sha256(out.read_bytes()).hexdigest()}  {out.relative_to(root)}")
