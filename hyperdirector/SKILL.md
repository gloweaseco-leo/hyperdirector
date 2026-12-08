---
name: hyperdirector
description: >-
  Hermes video director enhancement pack powered by HyperFrames. Turns articles,
  product pages, PRDs, README files, data charts, and brand materials into
  editable HyperFrames video projects and rendered MP4/WebM outputs. Use this
  skill when the user asks to create a video, make a short video, turn content
  into video, generate a video for WeChat / TikTok / YouTube, or mentions
  HyperDirector, video script, storyboard, or video template. User-facing video
  content (scripts, captions, CTA, on-screen copy) follows brief.language;
  default to zh-CN for Chinese users.
---

# HyperDirector

Hermes video director enhancement pack. HyperFrames is the render engine. HyperDirector is the director workflow layer above it.

**Runtime baseline (P0 candidate):** Read `docs/runtime-baseline.md` before any HyperFrames invocation. Use the pinned local runner from the video project directory instead of floating npx. Installation is explicit; never install or update tools during detection. Older examples are historical until migrated.

**Reference files:**
- Capability rules → `CAPABILITY_BOUNDARY.md`
- Upstream principles → `upstream/hyperframes-principles.md`
- Anti-patterns → `upstream/hyperframes-anti-patterns.md`
- Command patterns → `upstream/hyperframes-command-patterns.md`
- Agent-native rules → `upstream/hyperframes-agent-native-rules.md`
- Headless / offline rendering stability → `rules/headless-rendering-stability.md`
- Image asset rules → `rules/image-assets-basics.md`
- Audio Director rules → `rules/audio-director-rules.md`

---

## Hermes profile and managed pilot

Read `docs/hermes-release-e.md` for installation/profile boundaries. For an explicitly selected managed B/C/D project follow the managed workflow below; its `STORYBOARD.md` and director-project sidecar are canonical, not the legacy JSON scene list. Legacy workflow remains the default until release acceptance. Never infer autonomous agent execution from script tests.

## B1 director-plan pilot (opt-in)

For new experimental projects, or a non-destructive legacy outline export, read `docs/director-plan-b1.md`. Keep `STORYBOARD.md` as the planned shot source with stable scene/shot IDs and `director-project.json` as the business/brand/asset/claim sidecar. Validate with `scripts/director-plan.js`. Pending approvals may be planned but must not be called engine-ready. Do not switch the default workflow or claim a rendered result from B1 alone; the compiler, Studio sync and full media acceptance are pending.

## B2 composition assembly pilot (opt-in)

Read `docs/director-compile-b2.md`. Author each shot in the official HyperFrames sub-composition format and use `scripts/compile-director.js` to reconcile B1 with the pinned upstream parser and assemble a fresh root. Keep the old workflow for legacy projects. A compile receipt is not a render or creative acceptance.

## C audio production pilot (opt-in)

Read `docs/audio-production-c.md` for provider-neutral local audio preparation, segment captions, approved sound layers, content-addressed local recovery, and verified immutable B2 build assembly. Use an explicitly selected standard local voice or imported authorized audio; never invoke a paid service or clone without authorization. C remains opt-in; the legacy planning-only audio workflow is unchanged.

## D review and delivery pilot (opt-in)

Read `docs/review-delivery-d.md`. Managed B2/C renders now record a build/video-bound actual pre-render browser check. Collect evidence from the decoded MP4, then complete the structured review with real observations and evidence. Never infer listening or creative acceptance from metrics. Only an explicit owner approval bound to the final video and review permits a local delivery package. Use fresh builds for corrections; do not reuse stale review or approval. No publishing is performed.

## Default Workflow

Execute these steps in order. Do not skip steps. Do not jump to HTML generation without brief and storyboard.

```
Step 1 — Capability Judge
  Read CAPABILITY_BOUNDARY.md.
  Classify request: suitable / degraded / reject.
  If degraded: propose downgrade version and wait for user confirmation.
  If reject: output reason and alternatives. Stop.

Step 2 — Brief Generation  (→ brief.json)
  Populate brief.json per schemas/brief.schema.json.
  Infer brief.language from user input if not specified.
  Chinese users default to zh-CN.

Step 3 — Storyboard Generation  (→ storyboard.json + script.md)
  Generate scene structure per schemas/storyboard.schema.json.
  Duration sum must equal brief.duration_seconds.
  Every scene needs: id, duration, purpose, headline, visual, caption, transition.

Step 4 — Visual Design  (→ DESIGN.md)
  Select template from: tiktok-vertical-kit | saas-demo-kit | ai-knowledge-explainer-kit.
  Load brand-kit.json. Apply colors, fonts, motion_language, cta.
  Write DESIGN.md: canvas size, color palette, font stack, per-scene animation intent.

Step 5 — HTML Composition  (→ index.html)
  Generate plain HTML + CSS + GSAP composition.
  Follow rules/hyperframes-core-rules.md, rules/gsap-deterministic-rules.md, rules/headless-rendering-stability.md.
  Every timed element needs class="clip", data-start, data-duration, data-track-index.
  Timeline must be paused. Key must match data-composition-id.

Step 6 — QA Fix Loop  (→ lint output)
  From the video project directory, run the installed pack's scripts/run-hyperframes.js with Node: lint (iteration), then check (required browser gate).
  Read actual JSON; browserSkipped or non-passing check blocks rendering.
  On failure: apply fix from rules/common-errors-fix.md. Retry max 3 times.
  On 3rd failure: halt, output unresolved error to user.

Step 7 — Render (if HyperFrames CLI available)
  From output/<slug>/, run the installed pack's scripts/run-hyperframes.js with Node: render draft.
  Final (after user confirms draft): render final.
  The runner rechecks before rendering and refuses to overwrite an existing output. File presence is not decoded-media or creative acceptance.
  If CLI not available: skip render, note in render-report.md.

Step 8 — Render Report  (→ render-report.md)
  Always output render-report.md even if render was skipped.
  Include: task type, template, lint result, fixes applied, render status.
  Never write "render completed" unless CLI returned exit code 0 and output file exists.
```

---

## Prohibited Behaviors

- Do not promise or attempt photorealistic video generation (Sora / Runway territory).
- Do not promise or attempt digital human lip-sync (HeyGen Studio / Synthesia territory).
- Do not promise cinema-grade 3D effects or character animation.
- Do not replicate copyrighted brand identities, film styles, or specific influencer templates.
- Do not skip the Capability Judge step before generating anything.
- For legacy projects, do not skip brief.json or storyboard.json. For managed B2/C/D, require the canonical STORYBOARD.md and director-project.json before authoring shot compositions.
- Do not skip the pinned runner's browser check before render.
- Do not write "video generated" or "render completed" without CLI evidence.
- Do not rewrite the entire index.html during warm iteration — patch only affected scenes.
- Do not use Math.random() or infinite repeat in GSAP timelines.
- Do not call video.play() / audio.currentTime in composition scripts.
- Do not animate width/height/top/left directly on <video> elements.

---

## Standard Output

Every completed run produces these files in `output/<project-slug>/`:

```
brief.json              required — structured requirements
storyboard.json         required — scene structure
DESIGN.md               required — visual design spec
index.html              required — HyperFrames composition source
render-report.md        required — QA + render status
script.md               recommended — narration script
brand-used.json         recommended — applied brand values snapshot
edit-instructions.md    on iteration — change log
final.mp4               when render executed

# Media Asset Pipeline (optional — activate when project needs visual or audio assets)
asset-manifest.json     optional — image asset declarations (Source Image Pipeline)
audio-manifest.json     optional — audio segment declarations (Audio Director)
caption-timeline.json   optional — subtitle/caption alignment (Audio Director)
```

---

## Language Policy

- Engineering files (this file, prompts/, rules/, schemas/) use English.
- User-facing content in generated videos follows `brief.language`.
- If `brief.language` is absent, infer from user input language.
- Chinese users default to `zh-CN`: scripts, captions, CTA, on-screen copy all in Chinese.
- Technical terms (API, GSAP, HyperFrames, CLI) may stay English in Chinese video copy.
- Chinese user docs are in `docs/*.zh-CN.md` and `README.zh-CN.md`.

---

## Warm Iteration Rules

When user requests changes to an existing project:

1. Locate affected scene(s) in storyboard.json by scene id.
2. Locate corresponding HTML elements by id attribute.
3. Apply surgical edits — do not regenerate the entire file.
4. Re-run the pinned runner's lint on the modified project; run check before rendering.
5. Update storyboard.json in sync with any structural HTML changes.
6. Output edit-instructions.md describing what changed and why.

---

## Environment Requirements

| Dependency | Required for | Check command |
|---|---|---|
| Node.js >= 22.19.0 | HyperFrames candidate CLI | `node --version` |
| HyperFrames CLI 0.10.18 | lint / check / snapshot / render | runner `doctor` |
| FFmpeg | video encoding | `ffmpeg -version` |
| Chromium | frame capture | runner `doctor` (JSON gate) |

If environment check fails: generate source files only, note render as NOT EXECUTED in report.
To run full check: from the video project directory, `node <absolute-pack-path>/scripts/check-env.js`.

---

## Optional Media Asset Pipeline

Media Asset Pipeline is **optional**. Activate when the project needs visual or audio assets beyond pure HTML/CSS composition.

**Source Image Pipeline** — activate when the project needs:
- Source images, screenshots, logos, product photos
- PPT / PDF visuals, README diagrams, UI screenshots
- Local visual assets bound to specific scenes or slots

→ Produces `asset-manifest.json`. See `rules/image-assets-basics.md`, `docs/source-image-workflow.zh-CN.md`.

**Audio Director** — activate when the project needs:
- Voiceover planning and provider-neutral TTS contracts
- Caption timeline aligned to audio segments
- Audio/video sync QA and authorisation tracking
- Audio manifest for render planning

→ Produces `audio-manifest.json` + `caption-timeline.json`. See `rules/audio-director-rules.md`, `docs/audio-workflow.zh-CN.md`.

Both pipelines are insertable **after Step 3 (Storyboard)** and **before Step 5 (HTML Composition)**. They are not required for every project.

Advisory hazard scan (non-blocking, covers images and audio):
```bash
node hyperdirector/scripts/check-composition-hazards.js output/index.html
```
