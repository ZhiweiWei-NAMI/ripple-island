#!/usr/bin/env bash
set -euo pipefail
BASE="${RIPPLE_BASE:-../ripple-island-repo}"
ANIM="${RIPPLE_ANIMATION:-../ripple-m2-moon-animation-work}"
FRONT="${RIPPLE_FRONT:-../ripple-m2-moon-front-work}"
SCENE="${RIPPLE_SCENE:-../ripple-m2-moon-scene-work}"
python tools/world/build_moon.py --base "$BASE/dist/ripple-island-m2-review.html" --kernel "$BASE/src/world/m2-kernel.js" \
 --shared-front "$BASE/src/ui/m2-front.js" --front "$FRONT/src/ui/moon-shell-front.js" \
 --scene "$SCENE/src/scene/moon-shell-art.js" --actors "$ANIM/dist/moon-shell-visual-bridge.js" \
 --atlas-dir "$BASE/assets/runtime/moon-bell" --output "${1:-dist/ripple-moon-shell-candidate.html}"
