#!/usr/bin/env python3
"""Compile the read-only presentation bridge and optional standalone Canvas QA surface."""
import argparse
import base64
import hashlib
import json
from pathlib import Path

IDS = ["bellbeast", "bat", "greatbell", "tone-deaf-bell"]

def sha(data):
    return hashlib.sha256(data).hexdigest()

def data_string(obj):
    return json.dumps(obj, separators=(",", ":"), ensure_ascii=False).replace("</", "<\\/")

def main():
    root = Path(__file__).resolve().parents[3]
    space = root.parent
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--plans", type=Path, default=space/"ripple-island-planning-work/src/world/plans")
    p.add_argument("--encounter-atlases", type=Path, default=space/"ripple-moonbell-work/assets/runtime/moon-bell")
    p.add_argument("--npc-atlases", type=Path, default=space/"ripple-npc-work/assets/runtime/npc")
    p.add_argument("--art", type=Path, help="Optional read-only Purple scenery module")
    p.add_argument("--rules", type=Path, help="Optional world rules, used solely for fixture chime pitches")
    p.add_argument("--dist-only", action="store_true", help="Build bridge, no educational preview or atlas copy")
    args = p.parse_args()
    bridge = "\n".join((root/"src/animation"/p).read_text(encoding="utf-8") for p in
                       ("purple-actors.js", "purple-scene.js", "purple-runtime-bridge.js"))
    out = root/"dist/purple-bell-visual-bridge.js"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(bridge, encoding="utf-8")
    if args.dist_only:
        print(f"{out.relative_to(root)}: {out.stat().st_size} B")
        return
    report = {"maps": {}, "atlases": {}, "sceneArt": None, "worldRules": None, "qaNotGame": True}
    layouts, bundle = {}, {}
    for surface in ["outside", "interior"]:
        b = (args.plans/f"purple-bell-{surface}.design.json").read_bytes()
        d = json.loads(b)
        assert d["id"] == "purple-bell-"+surface and d["schema"]=="ripple.world-layout.v1"
        report["maps"][surface] = {"sha256": sha(b), "dimensions": [d["world"]["width"],d["world"]["height"]]}
        layouts[surface] = d
    for key in IDS:
        folder = args.npc_atlases if key=="tone-deaf-bell" else args.encounter_atlases
        meta = (folder/(key+".json")).read_bytes()
        raw = json.loads(meta)
        npc = "atlas" in raw
        file = raw["atlas"]["file"] if npc else raw["image"]
        b = (folder/file).read_bytes()
        digest = sha(b)
        assert raw.get("rig", raw.get("id")) == key
        assert digest == (raw["atlas"]["sha256"] if npc else raw["imageSha256"])
        assert len(b) == (raw["atlas"]["bytes"] if npc else raw["bytes"])
        bundle[key] = {"manifest": raw, "image": "data:image/webp;base64,"+base64.b64encode(b).decode()}
        report["atlases"][key] = {"manifestSha256": sha(meta), "imageSha256": digest, "imageBytes":len(b),
                                  "bones":raw["source"]["boneCount"] if npc else raw["bones"],
                                  "gifVerification": "not-applicable"}
    art = b""
    if args.art:
        art = args.art.read_bytes()
        report["sceneArt"] = {"sha256":sha(art), "bytes":len(art)}
    pitches = {}
    if args.rules:
        rules = args.rules.read_bytes()
        pitches = json.loads(rules)["bells"]["pitch"]
        report["worldRules"] = {"sha256":sha(rules), "used":"preview fixture chime frequencies only"}
    report["bridgeSha256"] = sha(out.read_bytes())
    lab = (Path(__file__).parent/"purple-lab.template.html").read_text(encoding="utf-8")
    lab = lab.replace("__BRIDGE_JS__", bridge.replace("</script","<\\/script"))
    lab = lab.replace("__ART_JS__", art.decode("utf-8").replace("</script","<\\/script"))
    lab = lab.replace("__LAB_CONFIG__", data_string({"layouts":layouts,"bundle":bundle,"pitches":pitches,"provenance":report}))
    target = root/"qa/animation/purple"
    target.mkdir(exist_ok=True,parents=True)
    fo = target/"purple-bell-animation-lab.html"
    fo.write_text(lab, encoding="utf-8")
    report["labSha256"] = sha(fo.read_bytes())
    (target/"asset-snapshot.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n")
    print(f"{out.relative_to(root)}: {out.stat().st_size} B; {fo.relative_to(root)}: {fo.stat().st_size} B")

if __name__=="__main__":
    main()
