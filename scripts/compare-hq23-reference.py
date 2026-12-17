#!/usr/bin/env python3
"""Produce honest screenshot/reference difference evidence; no automatic artistic pass."""
import argparse,json
from pathlib import Path
from PIL import Image,ImageChops,ImageStat,ImageOps
p=argparse.ArgumentParser()
p.add_argument("reference",type=Path)
p.add_argument("screenshot",type=Path)
p.add_argument("--out",type=Path,default=Path(".hq23-evidence/visual"))
a=p.parse_args()
ref=Image.open(a.reference).convert("RGB")
shot=Image.open(a.screenshot).convert("RGB")
if abs(ref.width/ref.height-shot.width/shot.height)>0.015:
    raise SystemExit("Use matching-aspect viewport evidence; do not stretch a tall phone screenshot")
a.out.mkdir(parents=True,exist_ok=True)
size=(ref.width,ref.height)
shot=shot.resize(size,Image.Resampling.LANCZOS)
diff=ImageChops.difference(ref,shot)
mean=ImageStat.Stat(diff).mean
side=Image.new("RGB",(size[0]*2,size[1]))
side.paste(ref,(0,0));side.paste(shot,(size[0],0))
side.save(a.out/"side-by-side.jpg",quality=90)
diff.save(a.out/"difference.png")
(a.out/"metrics.json").write_text(json.dumps({"mean_absolute_rgb_error":mean,"normalized_error":sum(mean)/(3*255),"reference_dimensions":size,"automatic_visual_acceptance":False,"reason":"Pixel distance is diagnostic; geometry, readability, artistic fidelity and actual interaction require review."},indent=2))
