#!/usr/bin/env python3
"""Import approved image artwork as scene-only crops; retain independent live UI.
Requires Pillow. Run from repository root; input is the original approved PNG.
"""
import argparse, hashlib, json
from pathlib import Path
from PIL import Image, ImageOps
BOXES = {
    "town": (660, 560, 1016, 678),
    "block": (43, 807, 346, 926),
    "stadium": (390, 807, 685, 922),
    "mountain": (818, 155, 1055, 536),
    "castle": (442, 218, 623, 358),
    "cave": (733, 1023, 1012, 1137),
    "arena": (661, 246, 775, 368),
    "club": (432, 436, 609, 522),
}
def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("reference", type=Path)
    parser.add_argument("--root", type=Path, default=Path("."))
    args = parser.parse_args()
    ref = Image.open(args.reference).convert("RGB")
    if abs(ref.width/ref.height - 0.75) > 0.01:
        raise SystemExit("Expected approved portrait 3:4 HQ23 reference")
    dest = args.root / "hq23" / "art"
    dest.mkdir(parents=True, exist_ok=True)
    assets = {}
    for name, box in BOXES.items():
        scaled = tuple(round(v * (ref.width/1056 if i%2==0 else ref.height/1408)) for i,v in enumerate(box))
        cropped = ref.crop(scaled)
        # Keep real source pixels; no fake resolution or UI text on cards.
        cropped.thumbnail((640,640), Image.Resampling.LANCZOS)
        cropped.save(dest / (name+".webp"), "WEBP", quality=92, method=6)
        assets[name] = "hq23/art/"+name+".webp"
    manifest = "(function(root){const assets="+json.dumps(assets,separators=(",",":"))+";root.HQ23Art=Object.freeze({source:'approved-reference-crops',assets:Object.freeze(assets),url:n=>assets[n]||assets.mountain});})(window);\n"
    (dest/"manifest.js").write_text(manifest)
    (dest/"PROVENANCE.json").write_text(json.dumps({"reference_sha256":hashlib.sha256(args.reference.read_bytes()).hexdigest(),"reference_dimensions":ref.size,"crop_boxes_in_1056x1408_coordinates":BOXES,"limitation":"Scene crops are concept artwork, not rendered game screenshots or real miniature meshes."},indent=2)+"\n")
if __name__ == "__main__":
    main()
