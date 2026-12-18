"""Independent checks for the dedicated source-art build and failed integrity gate."""
import hashlib
import importlib.util
import json
from pathlib import Path
import shutil
import tempfile
import unittest

ROOT=Path(__file__).resolve().parents[1]
SPEC=importlib.util.spec_from_file_location("hq23_textures",ROOT/"scripts/build-hq23-textures.py")
BUILD=importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(BUILD)

class PlateSources(unittest.TestCase):
    def test_source_identity_and_deterministic_build(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            shutil.copytree(ROOT/"hq23/art",root/"hq23/art")
            manifest=BUILD.build(root)
            dedicated={"town","block","stadium","mountain","castle","arena","club"}
            self.assertEqual(set(manifest["assets"]),dedicated|{"cave"})
            for name,entry in manifest["assets"].items():
                expect=f"hq23/art/plates/{name}.webp" if name in dedicated else "hq23/art/cave.webp"
                self.assertEqual(entry["source_path"],expect)
                source=(root/expect).read_bytes()
                self.assertEqual(entry["source_sha256"],hashlib.sha256(source).hexdigest())
                result=(root/f"hq23/art/{name}.hqt").read_bytes()
                self.assertEqual(len(result),17160)
                self.assertEqual(entry["sha256"],hashlib.sha256(result).hexdigest())
            self.assertEqual(BUILD.build(root),manifest)
            path=root/"hq23/art/plates/town.webp"
            path.write_bytes(path.read_bytes()+b"tampered")
            with self.assertRaisesRegex(ValueError,"Unverified approved artwork: town"):
                BUILD.build(root)

if __name__=="__main__":
    unittest.main()
