#!/usr/bin/env python3
"""Build deterministic, same-origin GPU palette textures from committed approved art.

Pillow is build-time only. Output is 8 x 17,160 bytes; no client image decoding or
canvas pixel extraction. Source hashes are checked against the existing provenance.
"""
import argparse, hashlib, json
from pathlib import Path
from PIL import Image, ImageOps

NAMES = ("town","block","stadium","mountain","castle","cave","arena","club")
SIZE = 128

def sha(data):
    return hashlib.sha256(data).hexdigest()

def build(root):
    root=root.resolve()
    art=root/"hq23"/"art"
    provenance=json.loads((art/"PROVENANCE.json").read_text())
    expected={entry["path"]:entry["sha256"] for entry in provenance["assets"]}
    plates=json.loads((art/"plates"/"SOURCES.json").read_text())
    if plates.get("version")!=1 or set(plates["assets"])!=set(NAMES)-{"cave"}:
        raise ValueError("Invalid dedicated plate source inventory")
    manifest={"version":1,"width":SIZE,"height":SIZE,"assets":{}}
    for name in NAMES:
        entry=plates["assets"].get(name)
        source=art/"plates"/(name+".webp") if entry else art/(name+".webp")
        digest=sha(source.read_bytes())
        if entry and entry["path"]!=source.relative_to(root).as_posix():
            raise ValueError("Unexpected plate source path: "+name)
        if (entry["sha256"] if entry else expected.get("hq23/art/"+source.name))!=digest:
            raise ValueError("Unverified approved artwork: "+name)
        with Image.open(source) as im:
            fitted=ImageOps.fit(im.convert("RGB"),(SIZE,SIZE),Image.Resampling.LANCZOS).transpose(Image.Transpose.FLIP_TOP_BOTTOM)
            indexed=fitted.quantize(colors=256,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.NONE)
            palette=bytes(indexed.getpalette()[:768])
            pixels=indexed.tobytes()
        packed=b"HQ23"+bytes([SIZE,SIZE,0,1])+palette+pixels
        assert len(packed)==17160
        (art/(name+".hqt")).write_bytes(packed)
        manifest["assets"][name]={"bytes":len(packed),"sha256":sha(packed),"source_sha256":digest,"source_path":source.relative_to(root).as_posix()}
    (art/"textures.json").write_text(json.dumps(manifest,sort_keys=True,indent=2)+"\n")
    print("Built and verified",len(NAMES),"palette textures,",sum(x["bytes"] for x in manifest["assets"].values()),"bytes")
    return manifest

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--root",type=Path,default=Path(__file__).resolve().parents[1])
    build(p.parse_args().root)
