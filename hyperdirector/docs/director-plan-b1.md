# HD-P0-B1 — stable shot identity and upstream plan adapter

Status: pilot, not the default production workflow. The legacy JSON/HTML workflow remains available unchanged.
Use this when starting an explicitly new B1 plan or exporting an old plan into a NEW sibling directory. No customer assets are copied, approved or sent to a provider.

## Ownership

- STORYBOARD.md: canonical planned shot sequence, durations, route and stable scene/shot references. Frame N is a display position, NOT identity. Reordering updates start/end times, not IDs.
- director-project.json: business goal, brand snapshot reference, asset inventory/rights, and claim evidence declarations. No second timeline.
- Actual HTML / engine timeline: executed timing is independently measured later. B1 does not automatically generate compositions, reconcile Studio edits, or make an approved final video.
- Legacy storyboard.json remains authoritative in existing projects. Import is an outline-only export, not a round-trip conversion. Do not independently edit both formats in a B1 project.

Managed Markdown is a strict subset of the v0.10.18 upstream storyboard format. One Frame section per shot, sequential display number, lowercase metadata before narrative, no additional Markdown headings. Each shot has stable scene_id and shot_id (lowercase letters/numbers/hyphen/underscore, max 80 chars, starting with a letter); scene shots must be contiguous. Duration is seconds with up to 3 decimals. Sum derives from frames; frontmatter duration is advisory. The upstream parser preserves custom keys as extras. No claim of general Markdown parser compatibility beyond this subset.

Example:

    ---
    format: 1920x1080
    message: Explain the approved product
    audience: Industrial buyers
    ---

    ## Frame 1 — Opening
    - scene_id: scene_open
    - shot_id: shot_open
    - duration: 5s
    - status: outline
    - route: motion_graphics
    - asset_ids: none
    - claim_ids: none

    Narrative: introduce the buyer question.

Routes: motion_graphics, source_media, generated_media, engineering_media. They are director decisions, NOT provider integrations. Non-graphics routes need a referenced visual asset for readiness. A built or animated shot needs a compositions/*.html source; for engine-check readiness it must be animated and that local file must exist. Keep unknown rights pending.

director-project.json schema (minimal example):

    {
      "schema_version": 1,
      "project_id": "example",
      "goal": "Explain the product to buyers",
      "brand": {"status": "pending"},
      "assets": [],
      "claims": []
    }

An approved brand requires id, version, evidence, snapshot (project-relative file).
Asset: id, kind (image/video/audio/lottie), origin (client_supplied/licensed/generated/synthetic/engineering/legacy_unknown), rights (pending/approved/restricted), optional project-relative path. Approved requires known origin, source, evidence and path.
Claim: id, text, status (pending/approved); approved requires source and evidence. Approval must be grounded in a real authorization or review, never invented by an Agent. Every meaningful technical claim must be listed and linked to its shot; the checker only enforces declared links, not semantic completeness or authenticity.

## Commands

    node /absolute/pack/scripts/director-plan.js import-legacy /path/old /path/new-outline
    node /absolute/pack/scripts/director-plan.js validate /path/new-outline
    node /absolute/pack/scripts/director-plan.js validate /path/new-outline --ready

validate checks the strict plan, stable IDs, referential integrity, and reports planned offsets plus readiness blockers. --ready exits nonzero if the declared brand, referenced assets/claims or animated source are not ready for an engine check. It does NOT replace runtime check, media decoding, creative review, rights/legal review, actual source inspection or factual verification. File presence is not file validity. Source path containment rejects path traversal and symlinks outside the project.

Legacy export retains scene identity and creates a provisional scene_id-shot-01. Shared legacy file references become one asset record. It does not overwrite originals, copy media, assume captions are narration, translate old transitions to actual cuts, or migrate existing audio/caption/brand manifests and custom edits. Use old project when a lossless migration is required.

## Acceptance / remaining B work

B1: strict plan and non-destructive outline export, stable identities through reorder, rights/claim gates, unit tests on Linux and Windows. Upstream parser/runtime round-trip, real product/knowledge video, legacy template migration, source compiler/Studio sync, actual visual media and brand QA are B2+; do not switch defaults or certify production before those pass.

Upstream contract: https://github.com/heygen-com/hyperframes/blob/v0.10.18/skills/hyperframes/references/storyboard-format.md
