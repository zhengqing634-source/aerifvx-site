#!/usr/bin/env python3
"""Regression tests for merchant_source_build.safe_extract."""
import tempfile
import zipfile
from pathlib import Path
from merchant_source_build import safe_extract

def make_zip(path: Path, entries):
    with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for name, data in entries:
            if isinstance(data, tuple):
                info, payload = data
                zf.writestr(info, payload)
            else:
                zf.writestr(name, data)

def must_reject(path: Path, dest: Path):
    try:
        safe_extract(path, dest)
    except SystemExit:
        return
    raise AssertionError(f"unsafe archive was accepted: {path}")

with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    good = root / "good.zip"
    make_zip(good, [
        ("package.json", '{"name":"fixture","version":"1.0.0","scripts":{"build":"node build.js"}}'),
        ("package-lock.json", '{"name":"fixture","version":"1.0.0","lockfileVersion":3,"packages":{}}'),
        ("build.js", 'require("fs").mkdirSync("dist"); require("fs").writeFileSync("dist/index.html","ok");')
    ])
    project = safe_extract(good, root / "good-out")
    assert (project / "package.json").is_file()

    traversal = root / "traversal.zip"
    make_zip(traversal, [("../escape.txt", "bad")])
    must_reject(traversal, root / "traversal-out")

    duplicate = root / "duplicate.zip"
    make_zip(duplicate, [("A.txt", "1"), ("a.txt", "2")])
    must_reject(duplicate, root / "duplicate-out")

    symlink = root / "symlink.zip"
    info = zipfile.ZipInfo("link")
    info.create_system = 3
    info.external_attr = (0o120777 << 16)
    make_zip(symlink, [(info, "target")])
    must_reject(symlink, root / "symlink-out")

    encrypted_name = root / "backslash.zip"
    make_zip(encrypted_name, [("folder\\escape.txt", "bad")])
    must_reject(encrypted_name, root / "backslash-out")

print("merchant source ZIP intake tests: PASS")
