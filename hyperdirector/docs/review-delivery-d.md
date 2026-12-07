# P0-D — evidence-bound review and local delivery (pilot)

This workflow is opt-in for managed B2/C projects; legacy templates are not silently migrated. Keep the current source plan authoritative. The renderer creates draft.render-proof.json / final.render-proof.json only after actual successful pinned browser check and render, binding the declared file inventory and exact MP4 bytes. A successful exit is NOT approval.

## Procedure

1. From an immutable compiled/prepared B2/C directory, run the existing pinned runner: render draft. Use a fresh build if the source or output changes.
2. Collect actual decoded evidence (new independent directory):
       node /absolute/pack/scripts/review-delivery.js collect BUILD draft REVIEW_DIR
   For an actual final candidate substitute final after authorized final rendering. FFprobe verifies the actual H.264 video format, canvas, duration and fps; FFmpeg fully decodes it, extracts actual frames near the beginning/middle/end of each shot and at narration-caption midpoints, and extracts the mixed audio for listening. If audio is expected, check AAC stereo/48kHz and basic peak/mean limits. These are NOT true-peak or mastering tests. Limit 60 shots for the pilot. Browser warnings are listed separately, with shot/time mapping where possible. Static root warnings remain global, not arbitrarily assigned to the first shot.
3. Review the exact MP4 continuously for story, readability, timing, brand, factual/rights claims and commercial action; listen to audio and check pronunciation/translation; check caption file and actual pixels. Agent or human may do the review only for modalities they can actually inspect. Never assert listening if only waveform/levels were available. Copy review-template.json to a new decisions file. Set reviewer_kind to human or agent (fixture is restricted to test packaging). Attest watched_full_video and checked_declared_evidence only if actually performed; use director-context.json in narrative and facts reviews, then complete all dimension and shot observations and evidence paths, every warning disposition (accept with rationale or fix), and list defects with priority, shot_id (null for global), time_ms, problem, change, preserve and evidence. P0 cannot be waived; open P1 blocks; P2 remains disclosed. A repaired problem requires a new render/review, not editing the old record to pretend the old movie changed.
       node /absolute/pack/scripts/review-delivery.js assess BUILD REVIEW_DIR DECISIONS.json
   Output: review_blocked (with repair tasks), draft_review_passed, or ready_for_owner_approval (only final).
4. For a revision, make a new B2/C build using the canonical source and compare:
       node /absolute/pack/scripts/review-delivery.js impact BEFORE_BUILD AFTER_BUILD
   This compares declared shot dependencies, including timing, source, brand, assets, claims, narration, captions and intersecting sound. It does not promise identical pixels or partial MP4 rendering. Agent uses the repair tasks to surgically edit only affected source. No automatic rewriting of unrelated shots.
5. After draft review, authorize final render separately. Collect a new final packet. Complete a new review bound to that exact video, not a copy of draft approvals.
6. Obtain actual Owner approval for the precise final candidate and local delivery scope. Save an approval JSON containing schema_version:1, decision:"approve", scope:"delivery", packet_sha256 (SHA256 of review-packet.json), review_sha256 (SHA256 of decisions JSON bytes), video_sha256, approved_by, approved_at (ISO date), authorization_ref (actual approval record). An Agent cannot invent this record. The script validates declarations and hashes, NOT reviewer/owner identity or signatures.
       node /absolute/pack/scripts/review-delivery.js package BUILD FINAL_REVIEW DECISIONS.json APPROVAL.json NEW_PACKAGE
       node /absolute/pack/scripts/review-delivery.js verify-package NEW_PACKAGE
   Includes final.mp4, editable managed source files, review evidence, actual render proof, decisions and explicit approval, report and delivery-receipt.json. This is local only: no sharing, public upload or publication. Contains business data and normalized audio; inspect confidentiality/rights before transferring. CI alone uses a separate package-fixture command with scope fixture, status fixture_package_only; fixture assessment has distinct fixture_draft_review_passed / fixture_ready_for_test_package states and never authorizes customer delivery.

## Review dimensions and evidence

- narrative_business: viewer goal, comprehension, argument, CTA and pace; actual viewing and client brief.
- visual_motion_brand: hierarchy, shot continuity, contrast, safe area, motion, brand consistency; decoded frames plus full video.
- facts_rights: approved claims, engineering accuracy and actual licenses/consent. The checker only validates declared references, not factual or legal authenticity.
- audio_listening: actual full mix listening (audio-mix.wav), pronunciation, intelligibility, noise, balance; actual listening attestation required. No-audio movie may record not_applicable with explanation.
- captions_language: content, meaning, legibility, actual timing. If generated SRT exists, inspect it; no-caption film may record not_applicable with explanation.

Every shot needs a real observation and at least one own decoded frame. The template leaves all assessments pending. Each technical warning requires a disposition. Decision and approval files are separate; all are bound to exact bytes. A changed source, rendered MP4, review evidence or decisions invalidates old gates. These hashes guard accidental version drift in a trusted workflow, not hostile forgery or arbitrary untrusted HTML. Declared source inventory may not capture all possible external dependencies; use isolated trusted project and pinned runtime. Local font reproducibility, premium voice quality, actual customer review, external agent multimodal evaluator and Hermes runtime integration remain outstanding.

Upstream review method reference: https://github.com/heygen-com/hyperframes/blob/v0.10.18/skills/hyperframes/references/review.md
