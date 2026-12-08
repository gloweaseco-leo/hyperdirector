# HD-P0-B2 — shot composition assembly pilot

P0-B2 is opt-in. Use the stable shot plan in B1 and author one local HyperFrames sub-composition per shot. The Agent retains creative control over each composition; the compiler assembles the root timeline rather than inventing the visual design or adding a renderer.

Explicit operator provisioning in the trusted runtime prefix:
    npm install --prefix "$HOME/.hyperdirector/runtime" --save-exact hyperframes@0.10.18 @hyperframes/core@0.10.18 linkedom@0.18.12 gsap@3.12.5

Run:
    node /absolute/pack/scripts/compile-director.js SOURCE NEW_OUTPUT
    cd NEW_OUTPUT
    node /absolute/pack/scripts/run-hyperframes.js check
    node /absolute/pack/scripts/run-hyperframes.js snapshot
    node /absolute/pack/scripts/run-hyperframes.js render draft

The compiler uses the actual pinned upstream storyboard parser and rejects divergence from the strict B1 plan. It requires ready declared rights/claims/brand, distinct shot source files, matching ID and canvas, and declared local image/video sources. Root slot durations derive from the storyboard. At this stage only hard cuts, 30 fps and even canvases 320–3840 are supported. Video must be muted; voice, audio timing and music are work package C. A shot source is a single template with one matching root (id and data-composition-id equal stable shot_id, dimensions matching canvas, root without slot duration/start). Child IDs are prefixed by shot_id plus hyphen. Use local relative src such as ../assets/diagram.svg in a compositions/ file. Do not embed remote media, nested compositions or external scripts. GSAP is provided by the compiled root, not a second CDN script.

Only trusted authored HTML is supported. Explicit tag checks are NOT an HTML security sandbox, complete rights review, full CSS/JS dependency validation or factual verification. Do not run received/untrusted HTML in a credentialed environment. Build into a fresh sibling output; existing project is not overwritten. Receipt hashes bind exact input copies and root output, with status compiled_not_rendered. Browser and final media verification remain separate. The compiler does not rewrite shot files, handle crossfades, infer actual output from prose, or create approved voice/media. No Studio reverse synchronization yet; changes must go through canonical storyboard and new build. 

## Legacy starter compatibility candidate

The three original starter sources remain intact. To materialize a fresh candidate from a known family, pass all its text placeholders in a JSON object:

    node /absolute/pack/scripts/materialize-legacy-starter.js tiktok-vertical-kit COPY_JSON NEW_DIRECTORY

The tool preserves the starter's planned scene durations and layout, replaces the obsolete array timeline registration, adds root/slot attributes, localizes GSAP and removes direct-file preview controls. The local CJK fallback requires Noto Sans CJK SC on the host. This is a structural migration, not an arbitrary old-project upgrader, a guarantee of visual quality, or a full legacy output contract. Run actual lint/check and render acceptance independently; never overwrite historic assets. The migration fixture uses generic demonstration copy, not product claims.
