"""Actual Hermes APIs at v0.23.6. No LLM, provider keys or monkeypatches."""
import dataclasses
import hashlib
import json
import os
import pathlib
import shlex
import sys
import subprocess

mode, path, evidence = sys.argv[1:4]
p = pathlib.Path(path).resolve()
out = pathlib.Path(evidence).resolve()
out.mkdir(parents=True, exist_ok=True)
def save(name, payload):
    (out / name).write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

if mode == "scan":
    from tools.skills_guard import scan_skill
    result = scan_skill(p, source="gloweaseco-leo/hyperdirector", trust_level="community")
    save("hermes-scan.json", dataclasses.asdict(result))
    print("HERMES_SCAN", json.dumps({"verdict":result.verdict,"findings":len(result.findings)}))
    if result.verdict == "dangerous":
        raise SystemExit("Hermes scanner rejected candidate; do not bypass")
elif mode == "host":
    from hermes_constants import get_hermes_home
    from tools.skills_tool import find_all_skills, skill_view
    from agent.skill_commands import scan_skill_commands, build_skill_invocation_message
    assert get_hermes_home().resolve() == p.parent.parent
    catalog = find_all_skills()
    matches = [s for s in catalog if s["name"] == "hyperdirector"]
    assert len(matches) == 1, matches
    main = json.loads(skill_view("hyperdirector", preprocess=False))
    assert main.get("success"), main.get("error")
    assert pathlib.Path(main["skill_dir"]).resolve() == p
    refs = {}
    for ref in ["docs/runtime-baseline.md","docs/director-plan-b1.md","docs/director-compile-b2.md","docs/audio-production-c.md","docs/review-delivery-d.md"]:
        payload = json.loads(skill_view("hyperdirector", file_path=ref, preprocess=False))
        assert payload.get("success"), (ref, payload.get("error"))
        refs[ref] = True
    cmds = scan_skill_commands()
    assert "/hyperdirector" in cmds
    prompt = build_skill_invocation_message("/hyperdirector", "Inspect the managed project; no provider calls or publication.")
    assert prompt and "HyperDirector" in prompt and "Inspect the managed project" in prompt
    assert "review-delivery-d.md" in prompt
    result = {"skill_discovered":True,"unique":True,"skill_view":True,"supporting_refs":refs,"slash_payload":True,
              "skill_sha256":hashlib.sha256((p/"SKILL.md").read_bytes()).hexdigest(),"model_turn":"not_executed"}
    save("hermes-host.json", result)
    print("HERMES_HOST", json.dumps(result))
elif mode == "terminal":
    from tools.terminal_tool import terminal_tool
    from tools.skills_tool import skill_view
    assert json.loads(skill_view("hyperdirector", preprocess=False)).get("success")
    # Build an actual small managed plan from the installed skill; no model turn.
    project = out / "host-source"
    project.mkdir()
    (project/"STORYBOARD.md").write_text("---\nformat: 640x360\nmessage: Verify a real skill call\naudience: Technical users\n---\n\n## Frame 1 — Evidence\n- scene_id: scene-proof\n- shot_id: shot-proof\n- duration: 4s\n- status: outline\n- route: motion_graphics\n- asset_ids: none\n- claim_ids: none\n\nA local skill execution check.\n",encoding="utf-8")
    (project/"director-project.json").write_text(json.dumps({"schema_version":1,"project_id":"host-probe","goal":"Verify host invocation","brand":{"status":"pending"},"assets":[],"claims":[]}),encoding="utf-8")
    # Hermes's real local terminal, no force=true and no safety overrides.
    cmd=shlex.join(["node",str(p/"scripts/director-plan.js"),"validate",str(project)])
    raw=json.loads(terminal_tool(cmd, timeout=30, workdir=str(project)))
    save("hermes-terminal.json",raw)
    assert raw.get("exit_code") == 0, raw
    payload=json.loads(raw["output"])
    assert payload["valid"] and payload["ready_for_engine_check"] is False
    print("HERMES_TERMINAL",json.dumps({"actual_terminal":True,"plan_valid":True,"pending_approval_blocks":True,"model_turn":"not_executed"}))
else:
    raise SystemExit("unknown probe")
