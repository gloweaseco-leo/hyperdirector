"""Generate a local OFL font subset for these editorial fixtures; do not publish font bytes."""
from pathlib import Path
import sys
from fontTools.ttLib import TTCollection
from fontTools import subset
text, out, license_out = map(Path, sys.argv[1:4])
source = Path("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc")
license_path = Path("/usr/share/doc/fonts-noto-cjk/copyright")
license_text = license_path.read_text(encoding="utf-8")
assert "Open Font License" in license_text or "OFL-1.1" in license_text
collection = TTCollection(source)
font = next(f for f in collection.fonts if "Noto Sans CJK SC" in (f["name"].getDebugName(1) or ""))
opts = subset.Options()
opts.name_IDs = ["*"]
opts.name_legacy = True
opts.name_languages = ["*"]
sub = subset.Subsetter(options=opts)
sub.populate(text=text.read_text(encoding="utf-8"))
sub.subset(font)
# Use neutral internal names for modified subset; preserve license and copyright fields.
for entry in font["name"].names:
    if entry.nameID in {1, 4, 6, 16}:
        value = "EditorialDemoSubset" if entry.nameID == 6 else "Editorial Demo Subset"
        entry.string = value.encode(entry.getEncoding(), errors="replace")
font.flavor = "woff2"
font.save(out)
license_out.write_text(license_text, encoding="utf-8")
