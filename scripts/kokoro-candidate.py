"""Explicit CPU-only, standard-voice public pilot; not a default Skill dependency."""
from pathlib import Path
from importlib.metadata import version
import hashlib, json, os, sys, time
import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro
model_dir, narration_path, output = map(Path, sys.argv[1:4])
expected = {
    "kokoro-v1.0.onnx": "beb0d1848dee9a49da392cc3df26958d46cfa35d321edf434f52949153f0df3a",
    "voices-v1.0.bin": "bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d",
}
def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()
for name, sha in expected.items():
    if digest(model_dir/name) != sha:
        raise SystemExit("Model/voice digest mismatch: " + name)
assert version("kokoro-onnx") == "0.6.0"
os.environ["ONNX_PROVIDER"] = "CPUExecutionProvider"
tts = Kokoro(str(model_dir/"kokoro-v1.0.onnx"), str(model_dir/"voices-v1.0.bin"))
assert "af_heart" in tts.get_voices()
sentences = json.loads(narration_path.read_text(encoding="utf-8"))
assert len(sentences) == 4 and all(isinstance(s, str) and 0 < len(s) <= 80 for s in sentences)
jobs = []
for i, sentence in enumerate(sentences, 1):
    start = time.monotonic()
    samples, sr = tts.create(sentence, voice="af_heart", speed=1.0, lang="en-us")
    samples = np.asarray(samples)
    assert np.isfinite(samples).all() and samples.size > 0 and sr == 24000
    assert 0.3 < samples.size/sr < 7.65
    assert np.abs(samples).max() > 0.001 and np.abs(samples).max() <= 1.01
    file = output/f"voice-{i}.wav"
    sf.write(file, samples, sr, subtype="PCM_16")
    jobs.append({"segment":i,"sha256":digest(file),"seconds":samples.size/sr,"cpu_seconds_elapsed":round(time.monotonic()-start,3)})
(output/"voice-evidence.json").write_text(json.dumps({
    "model":"Kokoro v1.0, ONNX full precision", "model_release":"https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.1",
    "model_license":"Apache-2.0", "runtime_license":"MIT","voice":"af_heart standard synthetic", "versions":{n:version(n) for n in ["kokoro-onnx","onnxruntime","soundfile"]},
    "model_hashes":expected,"jobs":jobs,"paid_model_api":False,"personal_clone":False,"listening":"not evaluated"
},indent=2),encoding="utf-8")
