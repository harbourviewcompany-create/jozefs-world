#!/usr/bin/env python3
"""Check real browser screenshot pixels, independently of WebGL readPixels."""
import argparse
import json
from pathlib import Path
from PIL import Image, ImageStat

EXPECTED = {(320,568),(390,844),(430,932),(390,520),(844,390)}
def certify(root):
    report = []
    errors = []
    for engine in ("chromium", "webkit"):
        for width, height in sorted(EXPECTED):
            name = f"{engine}-{width}x{height}"
            try:
                meta = json.loads((root / (name+".json")).read_text())
                with Image.open(root / (name+".png")) as source:
                    im = source.convert("RGB")
                    assert im.size == (width, height), "Unexpected screenshot dimensions"
                    box = meta["canvasBounds"]
                    cx = box["x"] + box["width"]/2
                    cy = box["y"] + box["height"]/2
                    half = min(box["width"],box["height"])*0.06
                    rect = (round(cx-half),round(cy-half),round(cx+half),round(cy+half))
                    assert rect[0]>=0 and rect[1]>=0 and rect[2]<=width and rect[3]<=height, "Center sample outside viewport"
                    crop=im.crop(rect)
                    rgb=ImageStat.Stat(crop)
                    lum=ImageStat.Stat(crop.convert("L"))
                    mean=lum.mean[0]
                    deviation=lum.stddev[0]
                    result={"name":name,"sample":rect,"rgb_mean":rgb.mean,"luminance_mean":mean,"luminance_stddev":deviation,"pass":mean>55 and deviation>12}
                    report.append(result)
                    crop.save(root/(name+"-center.png"))
                    if not result["pass"]: errors.append(name+": actual composed screenshot has blank/dark/uniform center")
            except (OSError, KeyError, AssertionError, ValueError) as exc:
                errors.append(name+": "+str(exc))
    (root/"screenshot-integrity.json").write_text(json.dumps({"checks":report,"errors":errors,"all_pass":not errors and len(report)==10,"scope":"Visible texture integrity only; not artistic equivalence."},indent=2))
    if errors:
        raise SystemExit("\n".join(errors))
    if len(report)!=10:
        raise SystemExit("Incomplete screenshot evidence")
    print("All 10 real composed screenshots contain nonuniform visible artwork in the selected globe plate.")

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("directory",type=Path)
    certify(parser.parse_args().directory)
