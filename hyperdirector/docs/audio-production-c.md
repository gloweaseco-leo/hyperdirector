# P0-C — audio production pilot (B2)

Status: opt-in local execution; existing planning-only Audio Director remains unchanged.
Use the B2 source project, with an additional audio-plan.json. No hosted TTS, voice cloning, uploads or publication. The original audio-manifest/caption-timeline contracts remain the derived execution outputs. The prior recommendation of edge-tts as offline is incorrect: its ordinary service path requires connectivity; it is not the local fallback here.

## Inputs and explicit provider choice

Provision FFmpeg/FFprobe (trusted PATH) and B2 dependencies. If selecting the standard offline adapter, install espeak-ng separately; the script never installs packages. This voice is an inexpensive technical baseline, NOT a premium voice or personal clone. For a commercial quality provider or authorized recording, import the resulting local audio using local_file. No provider call, account/key, or approval bypass is built in.

Example audio-plan.json:

    {
      "schema_version": 1,
      "project_id": "example",
      "voice_profiles": [
        {"id":"narrator","provider":"espeak-ng","voice_name":"en-us","language":"en-US","rate":155,"rights":"approved","rights_evidence":"Standard synthetic voice; internal test","consent_status":"tts_only"}
      ],
      "segments": [
        {"segment_id":"opening","scene_id":"scene-open","shot_id":"shot-open","voice_profile_id":"narrator","offset_ms":200,"text":"Check the operating conditions.","gain_db":-3}
      ],
      "sound": [
        {"id":"bed","role":"music","source_path":"assets/audio/bed.wav","source":"Original licensed bed","rights":"approved","rights_evidence":"Actual license record","offset_ms":0,"duration_ms":12000,"gain_db":-26,"fade_in_ms":250,"fade_out_ms":500}
      ]
    }

For local_file profiles, add source_path and source (provenance) and transcript to each segment. Voice names identify the selected standard voice or authorized recording; a personal replica requires consent_obtained and consent_notes referencing written authorization. Declared approval must be based on real evidence. No cloning support in the adapter. Do not store API keys or real voice samples in Git. Sound role music uses one nonoverlapping bed track; sfx can overlap narration. Sound can bind shot_id or the overall timeline. All files local in assets/audio, max 100 MiB. Audio normalized to stereo PCM 48 kHz. Explicit gain and optional sound fades, no automatic ducking, loudness mastering or mixing by AI. Review levels before delivery.

## Run / retry

    node /absolute/pack/scripts/audio-director.js prepare SOURCE NEW_OUTPUT TRUSTED_CACHE
    node /absolute/pack/scripts/audio-director.js verify NEW_OUTPUT
    cd NEW_OUTPUT
    node /absolute/pack/scripts/run-hyperframes.js check
    node /absolute/pack/scripts/run-hyperframes.js snapshot
    node /absolute/pack/scripts/run-hyperframes.js render draft

Keep cache outside source/output and private to the operator. Each project path+ID has an isolated namespace; reuse requires exact input fingerprint, tool/version, normalized bytes and measured duration. Per-attempt atomic journal records completed jobs, cache hits and failure or preparation status. A retry in a fresh output reuses verified local audio, not a detached process. A corrupt cache entry blocks; inspect/quarantine it before retry. Cache has no automatic eviction and stores voice recordings; protect/remove it per client retention policy. No external task ID reconciliation or distributed locking is claimed. A new voice/word change reuses unchanged segments and visual source files, but the final MP4 must be rendered again.

## Timing and captions

STORYBOARD.md remains canonical planned shot timing. Offset is shot-relative. Actual audio is measured with FFprobe; narration must fit inside its assigned shot and narration cannot overlap. Revise narration or retime the storyboard explicitly rather than clip or time-stretch. One subtitle per short segment, from actual audio start/end and declared transcript (or synthesized script). Captions.srt and caption-timeline.json derived together, plus embedded timed caption clips. Segment timing is not word-level forced alignment, actual pronunciation, or a speech-to-text audit. Leave a caption-safe region in every authored shot. Local CJK font must be present; embedded licensed fonts and cross-machine consistency are later acceptance. Audio is separate editable HyperFrames tracks, not a baked soundtrack. 
The new build includes audio-manifest.json, caption-timeline.json, sound-manifest.json, captions.srt, audio-receipt.json and normalized media. compile-receipt.json records the pre-audio B2 assembly; audio-receipt.json is the current build integrity authority. The runner rejects changed hashed files for audio builds. Technical readiness is NOT creative, rights, fact, sound quality, or final media acceptance. These gates are for managed trusted authored projects, not a security sandbox.

## Remaining scope

Premium multi-language providers and cloned voices, pronunciation dictionaries / SSML, forced alignment, automatic ducking/mastering, real customer voice review, complete process recovery, and shot-level final-video reuse are not yet implemented. No defaults switch until real acceptance. Stage D will add decoded media and creative acceptance beyond the current render-file status.
