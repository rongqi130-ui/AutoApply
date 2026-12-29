import json
import tempfile
import unittest
from pathlib import Path
from shutil import copytree
from zipfile import ZipFile
from tools.package_extension import build, collect, ROOT, FILES, NAME

class PackageTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.extension = self.root / "extension"
        copytree(ROOT / "extension", self.extension)

    def test_exact_files_and_reproducibility(self):
        a = build(self.extension, self.root / "a")
        b = build(self.extension, self.root / "b")
        self.assertEqual(a.read_bytes(), b.read_bytes())
        with ZipFile(a) as z:
            self.assertEqual(z.namelist(), FILES)
            self.assertIsNone(z.testzip())
            self.assertIn("manifest.json", z.namelist())

    def test_line_endings_normalized(self):
        a = build(self.extension, self.root / "a")
        for p in self.extension.iterdir():
            p.write_bytes(p.read_bytes().replace(b"\r\n", b"\n").replace(b"\n", b"\r\n"))
        b = build(self.extension, self.root / "b")
        self.assertEqual(a.read_bytes(), b.read_bytes())

    def test_unexpected_personal_export_rejected(self):
        (self.extension / "profile.json").write_text("{}", encoding="utf-8")
        with self.assertRaises(ValueError):
            collect(self.extension)

    def test_missing_file_rejected(self):
        (self.extension / "popup.js").unlink()
        with self.assertRaises(ValueError):
            collect(self.extension)

    def test_new_permission_rejected(self):
        manifest = self.extension / "manifest.json"
        value = json.loads(manifest.read_bytes())
        value["permissions"].append("tabs")
        manifest.write_text(json.dumps(value), encoding="utf-8")
        with self.assertRaises(ValueError):
            collect(self.extension)

    def test_remote_content_script_rejected(self):
        manifest = self.extension / "manifest.json"
        value = json.loads(manifest.read_bytes())
        value["content_scripts"] = [{"matches": ["<all_urls>"], "js": ["popup.js"]}]
        manifest.write_text(json.dumps(value), encoding="utf-8")
        with self.assertRaises(ValueError):
            collect(self.extension)

if __name__ == "__main__":
    unittest.main()
