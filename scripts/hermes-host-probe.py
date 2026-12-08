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
elif mode == "render":
    from tools.terminal_tool import terminal_tool
    from tools.skills_tool import skill_view
    assert json.loads(skill_view("hyperdirector", preprocess=False)).get("success")
    src = out / "render-source"
    src.mkdir()
    (src/"compositions").mkdir()
    (src/"STORYBOARD.md").write_text("---\nformat: 640x360\nmessage: Verify installed skill rendering\naudience: Technical users\n---\n\n## Frame 1 — Evidence\n- scene_id: scene-proof\n- shot_id: shot-proof\n- duration: 4s\n- status: animated\n- src: compositions/shot-proof.html\n- route: motion_graphics\n- asset_ids: none\n- claim_ids: none\n\nLocal test only.\n",encoding="utf-8")
    (src/"brand.json").write_text('{"id":"host-demo","version":"1"}',encoding="utf-8")
    (src/"director-project.json").write_text(json.dumps({"schema_version":1,"project_id":"host-render","goal":"Installed Skill render check","brand":{"id":"host-demo","version":"1","status":"approved","evidence":"Synthetic host test only","snapshot":"brand.json"},"assets":[],"claims":[]}),encoding="utf-8")
    (src/"compositions/shot-proof.html").write_text('<template><style>#shot-proof{position:absolute;inset:0;background:#102a39;color:#fff;font-family:Inter,sans-serif}#shot-proof-title{position:absolute;left:52px;top:58px;margin:0;font-size:36px}#shot-proof-bar{position:absolute;left:52px;top:200px;width:536px;height:20px;background:#89dac0;transform-origin:left}</style><div id="shot-proof" data-composition-id="shot-proof" data-width="640" data-height="360"><h1 id="shot-proof-title">Installed Skill render</h1><div id="shot-proof-bar"></div></div><script>(()=>{const tl=gsap.timeline({paused:true});tl.fromTo("#shot-proof-bar",{scaleX:0.03},{scaleX:1,duration:4,ease:"none"},0);window.__timelines=window.__timelines||{};window.__timelines["shot-proof"]=tl;})();</script></template>',encoding="utf-8")
    build = out / "render-build"
    review = out / "render-review"
    def terminal(name, args, cwd):
        cmd = shlex.join(["env","HYPERDIRECTOR_RUNTIME_DIR="+os.environ["HYPERDIRECTOR_RUNTIME_DIR"],"HYPERFRAMES_NO_UPDATE_CHECK=1","HYPERFRAMES_SKIP_SKILLS=1","node",str(p/"scripts"/args[0]),*args[1:]])
        response = json.loads(terminal_tool(cmd, timeout=180, workdir=str(cwd)))
        save(name+".json",response)
        assert response.get("exit_code")==0, (name,response)
    terminal("host-compile",["compile-director.js",str(src),str(build)],src)
    terminal("host-render",["run-hyperframes.js","render","draft"],build)
    terminal("host-review",["review-delivery.js","collect",str(build),"draft",str(review)],build)
    packet=json.loads((review/"review-packet.json").read_text())
    movie=build/"draft.mp4"
    assert packet["media"]["full_decode"] is True and packet["video"]["sha256"]==hashlib.sha256(movie.read_bytes()).hexdigest()
    result={"actual_terminal":True,"installed_skill_compile":True,"render":True,"decoded_review":True,"duration_seconds":packet["media"]["duration_seconds"],"video_sha256":packet["video"]["sha256"],"model_turn":"not_executed","commercial_acceptance":"not_evaluated"}
    save("hermes-render.json",result)
    print("HERMES_RENDER",json.dumps(result))
else:
    raise SystemExit("unknown probe")
