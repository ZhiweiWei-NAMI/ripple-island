# Offline QA gate

This folder contains QA tools only. It has no game build, saved game, private Masterplan, screenshot, user data, credentials, or Git operation. Supply accepted local inputs explicitly. Inspect the code and only run it on a known-good game export and a candidate you trust.

## Preflight the candidate

Requires Python 3.10+; the manifest checker and its unit tests have no external dependencies.

    python -B scripts/check-campaign-gates.py /path/to/local-plan.md --list
    python -B scripts/test-check-campaign-gates.py
    python -B scripts/check-campaign-gates.py /path/to/local-plan.md --packet /path/to/proposal.json --evidence-root /path/to/evidence --verified-remote /path/to/remote-ref.json

The packet includes the exact locally supplied plan digest, iteration number, original Tick IDs and exact row digests; before/after HTML and original registered shots; native positive and negative input, result, world position, before/after state and audio disposition; untrimmed desktop render timings; actual 844×390 native-touch simulator input. Artifacts are relative path + SHA-256. Read the supplied plan for every clause, not just its title. No source plan is shipped with these tools.

Supply the GitHub ref receipt separately, after an independent review of the actual remote (repo, ref, full commit, observed_at with timezone, source github-ref-readback). Never treat a proposer-provided JSON or local SHA alone as remote proof. An independently observed frame >50ms, software errors or a failed touch report reject the candidate; exactly 50ms is allowed. INCOMPLETE means proof is missing. The best automatic outcome is READY_FOR_A6_REVIEW, **never a signed Tick or release**. Keep the original plan unmodified; sign/revoke in a separate evidence ledger.

## Run browser sampling

Browser scripts expect an existing local Python Playwright installation and a local Chromium supporting SwiftShader and WebGL2. If Playwright's browser is not already installed, provision it separately. For a local packaged browser pass --browser /path/to/chromium and, if needed, --driver-libs /path/to/driver. Use the same --renderer-lock on a shared machine to avoid overlapping the probes.

- Desktop raw performance:
  python -B scripts/measure-desktop-gate.py /path/to/candidate.html /path/to/raw.json --diary-root /private/evidence/earned-entries --islands wind-lantern morning-moss moon-shell purple-bell red-maple
  Supply actual in-game exports named entry-ISLAND.json at valid arena entrances. Regular game UI and input start each live encounter; no clock locking or screenshots during timing. It records bona fide SwiftShader identity, untrimmed requestAnimationFrame and callback durations, inputs, and short heap diagnostics. Report status FAIL vetoes even one sampled frame over 50 ms. A clean short receipt is only PARTIAL. Retain transitions and actual long combat rather than padding with title screens or idle menus.

- Narrow screen bell-room A/B:
  python -B scripts/narrow-bells-independent.py /path/to/baseline.html /path/to/candidate.html /path/to/output --diary /private/evidence/earned-bell-entry.json --instrument /path/to/audited-readonly-three-frame.js
  Use a real export at the middle bell before solving, with the earlier two seals. The supplied trusted, read-only frame tap exposes window.__PAPER_NOTES_FRAME__() with t (game tick), bodies (three entries with px = left, top, right, bottom) and notes (visible Sprite entries with ink label), as derived from actual Three scene submission. It must not alter game state or input. Capture against 568×320, 667×375 and 844×390; --width-only performs a partial smoke and cannot say all widths passed.

## Continue to manual release review

Fully sign against the **same** exact release candidate. A narrow overlay fix is not proof of no terrain occlusion on the normal first entrance or collision-safe access. A silent run is not proof of distinct audio. Browser touch emulation is not a physical Android or iPhone test. On top of the desktop software combat thresholds, verify the full campaign from a fresh save on desktop, 844×390 touch simulation and real phone, five live wind projectiles where specified, the restore round trip, and at least two hours of genuine offline play with memory, sound and save checks. Keep repo credentials, real saved games, raw private images and the user's plan out of this portable directory.
