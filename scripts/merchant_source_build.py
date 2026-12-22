#!/usr/bin/env python3
"""Strict ZIP intake for the isolated Node.js merchant build pilot."""
from __future__ import annotations
import argparse, os, stat, sys, zipfile
from pathlib import Path, PurePosixPath

MAX_ARCHIVE = 50 * 1024 * 1024
MAX_ENTRIES = 500
MAX_TOTAL = 25 * 1024 * 1024
MAX_FILE = 2 * 1024 * 1024

def fail(message: str) -> None:
    raise SystemExit(f"拒绝构建：{message}")

def safe_extract(archive: Path, destination: Path) -> Path:
    if not archive.is_file():
        fail("指定的 ZIP 文件不存在")
    if archive.stat().st_size > MAX_ARCHIVE:
        fail("ZIP 超过 50 MB")
    destination.mkdir(parents=True, exist_ok=False)
    try:
        with zipfile.ZipFile(archive) as zf:
            infos = zf.infolist()
            if not infos or len(infos) > MAX_ENTRIES:
                fail("ZIP 条目数量为空或超过 500")
            seen: set[str] = set()
            total = 0
            for info in infos:
                name = info.filename
                if not name or any(ord(ch) < 32 for ch in name) or "\x00" in name or "\\" in name:
                    fail("文件名包含非法字符")
                path = PurePosixPath(name)
                if path.is_absolute() or any(part in ("", ".", "..") for part in path.parts):
                    fail(f"发现绝对路径或目录穿越路径：{name[:120]}")
                if path.parts and (":" in path.parts[0] or path.parts[0].startswith("~")):
                    fail("发现盘符或用户目录路径")
                normalized = path.as_posix().casefold()
                if normalized in seen:
                    fail("发现重复文件名（含大小写冲突）")
                seen.add(normalized)
                mode = (info.external_attr >> 16) & 0xFFFF
                if stat.S_ISLNK(mode):
                    fail("不允许符号链接")
                if info.flag_bits & 0x1:
                    fail("不允许加密 ZIP")
                extra_pos = 0
                while extra_pos + 4 <= len(info.extra):
                    field_id = int.from_bytes(info.extra[extra_pos:extra_pos+2], "little")
                    field_len = int.from_bytes(info.extra[extra_pos+2:extra_pos+4], "little")
                    if field_id == 0x0001:
                        fail("不允许 ZIP64 压缩包")
                    extra_pos += 4 + field_len
                if info.is_dir():
                    continue
                if info.file_size > MAX_FILE:
                    fail(f"单文件超过 2 MB：{name[:120]}")
                total += info.file_size
                if total > MAX_TOTAL:
                    fail("解压总量超过 25 MB")
            # Extract manually: never call ZipFile.extract/extractall on untrusted paths.
            for info in infos:
                if info.is_dir():
                    continue
                relative = Path(*PurePosixPath(info.filename).parts)
                target = destination / relative
                target.parent.mkdir(parents=True, exist_ok=True)
                written = 0
                with zf.open(info, "r") as source, target.open("xb") as output:
                    while True:
                        chunk = source.read(64 * 1024)
                        if not chunk:
                            break
                        written += len(chunk)
                        if written > MAX_FILE:
                            fail("解压文件超过单文件限制")
                        output.write(chunk)
                if written != info.file_size:
                    fail("文件实际解压大小与 ZIP 目录不一致")
    except zipfile.BadZipFile:
        fail("ZIP 格式损坏或 CRC 校验失败")
    except RuntimeError as exc:
        fail(f"ZIP 解压失败：{exc}")
    candidates = [p.parent for p in destination.rglob("package.json")
                  if "node_modules" not in p.parts and p.is_file()]
    if len(candidates) != 1:
        fail("必须且只能包含一个 Node.js 项目 package.json")
    project = candidates[0]
    if not (project / "package-lock.json").is_file():
        fail("当前试点仅支持含 package-lock.json 的 npm 项目")
    import json
    try:
        package = json.loads((project / "package.json").read_text("utf-8"))
    except Exception:
        fail("package.json 无法解析")
    if not isinstance(package, dict) or not isinstance(package.get("scripts"), dict):
        fail("package.json 缺少 scripts")
    if not isinstance(package["scripts"].get("build"), str):
        fail("package.json 必须定义 build 脚本")
    if package.get("packageManager") and not str(package["packageManager"]).startswith("npm@"):
        fail("当前试点仅支持 npm")
    return project

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("archive", type=Path)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    project = safe_extract(args.archive.resolve(), args.destination.resolve())
    print(f"ZIP 安全检查通过；Node 项目目录：{project}")
