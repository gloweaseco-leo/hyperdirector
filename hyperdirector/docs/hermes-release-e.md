# E1 — Hermes host and release candidate

Candidate Hermes version v0.23.6, source commit a6d60eda2aa6d0bf59189a79647ca8e35600a141. This is a source-pinned integration target, not a promise of all-platform or autonomous model execution.

## Install only the reviewed Skill

Use an explicitly selected profile. On Unix the default is ~/.hermes; on native Windows Hermes v0.23.6 defaults to %LOCALAPPDATA%/hermes. A custom or named profile must set HERMES_HOME to the actual absolute profile root, or HERMES_SKILLS_DIR to the exact absolute hyperdirector target. HERMES_DATA_DIR_SUFFIX is supported when choosing a native default. Never guess a running gateway's profile. Set HYPERDIRECTOR_INSTALL_BRANCH and HYPERDIRECTOR_INSTALL_SHA to a reviewed branch and full commit when installing a candidate; main remains the legacy default until release. HYPERDIRECTOR_INSTALL_SOURCE accepts a clean reviewed local Git checkout.

The installers require Git and Node (the render baseline remains Node >=22.19.0). They copy the tracked Skill files, license and notice, excluding developer tests. A staged replacement is checked before switching. Old versions are kept outside skills/ under hyperdirector-backups. Previously created hyperdirector.backup.* directories inside skills/ are reported, never automatically removed; review and move those out of discovery if duplicates occur. No runtime, package, config, credentials, gateway or model setup is changed.

Open the intended Hermes profile and confirm /hyperdirector resolves exactly once, then use skill_view to inspect linked runtime and workflow documents. Explicitly provision the pinned HyperFrames runtime according to runtime-baseline.md. Never run a floating install during detection. The new managed route remains opt-in. Do not force a skill past a Hermes security rejection.

## Acceptance boundaries

CI independently runs actual upstream scanner, catalog, skill_view and slash-message construction against an isolated profile, plus actual local terminal dispatch to installed pack validation, composition assembly, draft render and decoded review commands. These are host interface tests, not an autonomous LLM turn. No API key or model inference is part of this job. Actual model routing, end-to-end autonomous authoring, platform-specific host setups and coexistence with a user's installed HyperFrames skill must still be validated on the intended host. If install/scanner fails, stop and record the exact blocker rather than weakening the guard.

Upstream pinned references:
- https://github.com/NousResearch/hermes-agent/blob/v0.23.6/hermes_constants.py
- https://github.com/NousResearch/hermes-agent/blob/v0.23.6/tools/skills_tool.py
- https://github.com/NousResearch/hermes-agent/blob/v0.23.6/agent/skill_commands.py
- https://github.com/NousResearch/hermes-agent/blob/v0.23.6/tools/skills_guard.py

## Historical installer security finding

The first actual Hermes scanner run rejected the old install guides because they contained download-and-execute examples, and flagged floating npm installs. The operational guides now direct the operator to reviewed, pinned provisioning; no scanner option was changed. Structural file-count and informational references are recorded in the scan report. A safe verdict is not a supply-chain guarantee.
