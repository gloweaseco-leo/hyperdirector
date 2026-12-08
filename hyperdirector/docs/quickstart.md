# HyperDirector installation and runtime (candidate)

The Skill does not install Hermes, Node.js, FFmpeg, Chrome, or model services. Provision those separately through trusted distribution channels and reviewed versions. Do not execute downloaded scripts or modify shell startup files or escalate privileges as an implicit installation step.

- Hermes host candidate v0.23.6: profile selection and the reviewed Skill installer are described in [hermes-release-e.md](hermes-release-e.md).
- Node.js >= 22.19.0, HyperFrames candidate 0.10.18: provision the separate trusted runtime as described in [runtime-baseline.md](runtime-baseline.md).
- Managed workflow pilots: [director-compile-b2.md](director-compile-b2.md), [audio-production-c.md](audio-production-c.md), [review-delivery-d.md](review-delivery-d.md).

Run the repository-root installer from a reviewed Git checkout with the intended profile and full candidate SHA. The installer copies Skill files only; previous versions are retained outside Skill discovery. Use /hyperdirector in the intended Hermes profile. Invoke the installed scripts/check-env.js with Node from the video project directory. Stop on an unavailable environment.

The managed route is opt-in and no test fixture is commercial approval. Actual motion, listening, facts, rights and authorization are separate gates.
