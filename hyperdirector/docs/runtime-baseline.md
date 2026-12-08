# HD-P0-A — pinned runtime foundation (candidate)

Research baseline: 2026-12-07; HyperDirector base 220fa2a.
This is a candidate, not a tested production release.

| Component | Target |
|---|---|
| HyperFrames CLI | hyperframes 0.10.18 |
| HyperFrames reference skills | v0.10.18 (reference only; no automatic install) |
| Hermes | 0.23.6 candidate; host installation and skill routing still to be tested |
| Node | >= 22.19.0 |
| FFmpeg, FFprobe, Chrome | required checks; exact host binary versions still to be captured |

## Explicit provisioning (operator action)

The upstream source package is named @hyperframes/cli, but its release workflow renames the packed CLI to the public npm package hyperframes. Pin the published package, not the monorepo name. See https://github.com/heygen-com/hyperframes/blob/v0.10.18/.github/workflows/publish.yml.

From a trusted local account, outside the video workspace (bash or PowerShell):

    npm install --prefix "$HOME/.hyperdirector/runtime" --save-exact hyperframes@0.10.18

Use an absolute HYPERDIRECTOR_RUNTIME_DIR for a different trusted prefix. Do not take that value from a received project's configuration. Retain and review the npm lockfile; the exact direct version alone is not a full transitive lock. Browser provisioning, if required, is a separate operator action per upstream docs. The environment check never invokes an installer.

## Execution

From the video project directory, call the installed pack with its absolute script path:

    node /absolute/path/to/hyperdirector/scripts/run-hyperframes.js doctor
    node /absolute/path/to/hyperdirector/scripts/run-hyperframes.js lint
    node /absolute/path/to/hyperdirector/scripts/run-hyperframes.js check
    node /absolute/path/to/hyperdirector/scripts/run-hyperframes.js snapshot
    node /absolute/path/to/hyperdirector/scripts/run-hyperframes.js timeline
    node /absolute/path/to/hyperdirector/scripts/run-hyperframes.js render draft
    node /absolute/path/to/hyperdirector/scripts/run-hyperframes.js render final

Final render requires creative approval. Archive old draft.mp4/final.mp4 before retry. The runner checks pinned package metadata and executes the local CLI directly, without npx or automatic npm install. It rejects skipped/failed browser checks before render. Nonempty output is necessary but not final acceptance. Upstream commands may use network resources (e.g. composition dependencies); this is not a sandbox. Isolate untrusted HTML and received projects. No preview server, cloud render, Auto, upload, publication, paid model calls or telemetry beacon is invoked explicitly by the wrapper; upstream behavior is not proven completely offline.

doctor --json may exit zero despite missing dependencies; require payload ok=true and FFmpeg, FFprobe, Chrome success. check --json requires ok=true and browserSkipped=false. Deprecated validate/inspect are not the current final gate.

## Compatibility / acceptance

- Existing brief/storyboard/template/brand schemas remain unchanged; source checker now requires render-report.md, treats script.md as recommended, checks storyboard-declared files even without assets/, rejects paths outside workspace.
- Legacy docs may use npx or older requirements; this document and SKILL/AGENTS govern the candidate runtime. Full doc migration and storyboard adapter belong to B.
- Unit tests use fake reports and filesystem fixtures only, no model/API, render or browser. The separate Linux package smoke job explicitly installs the pinned published package and checks its startup/version; this is not a browser or render test.
- Before claiming compatibility: explicit provision + doctor + actual check + snapshots + draft render on three template families; inspect decoded files, record exact host environment and visual/audio limitations.
- Hermes installation and coexistence, real render, multi-file manifests, stable shot IDs, audio alignment, paid provider idempotency and decoded-media acceptance are not solved by this change.

Upstream evidence:
- https://github.com/heygen-com/hyperframes/blob/v0.10.18/packages/cli/package.json
- https://github.com/heygen-com/hyperframes/blob/v0.10.18/packages/cli/bin/hyperframes.mjs
- https://github.com/heygen-com/hyperframes/blob/v0.10.18/skills/hyperframes-cli/SKILL.md
- https://github.com/heygen-com/hyperframes/blob/v0.10.18/skills/hyperframes-cli/references/doctor-browser.md
- https://github.com/heygen-com/hyperframes/blob/v0.10.18/skills/hyperframes-cli/references/lint-validate-inspect.md
- https://github.com/NousResearch/hermes-agent/releases/tag/v0.23.6

No AGPL OpenMontage code included.
