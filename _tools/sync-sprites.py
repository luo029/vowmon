#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
把本地精灵立绘目录直推到 vowmon_imgs 仓库（不走后台网页）。

约定：
- 本地源目录：D:\\novels\\vowmon_imgs（根目录 PNG 为成品；`废稿/` 子目录不上传）。
- 仓库工作副本：D:\\novels\\vowmon_imgs\\.repo（SSH 克隆，提交后 push 到 main）。
- 压缩：等比缩放到 512 长边，居中放进 512 透明方图，保留透明背景（与后台上传口径一致）。
- 命名归一：编号 <100 保留三位前导零（001/066），>=100 去前导零（278/401/498），
  后缀（_s、_2 等）原样保留。

用法：
  python _tools/sync-sprites.py          # 压缩 + 提交 + 推送
  python _tools/sync-sprites.py --check  # 只预览，不提交不推送
"""

import os
import re
import subprocess
import sys
import io
import json
import hashlib

from PIL import Image

SRC_DIR = r"D:\novels\vowmon_imgs"
REPO_DIR = os.path.join(SRC_DIR, ".repo")
SPRITES_DIR = os.path.join(REPO_DIR, "sprites")
MANIFEST = os.path.join(SRC_DIR, ".sync-manifest.json")
SIZE = 512
BRANCH = "main"

# 根目录下这些子目录一律不当成成品上传
SKIP_DIRS = {"废稿", ".repo", ".git"}


def repo_name(name: str) -> str:
    """0278_s.png -> 278_s.png；001_s.png -> 001_s.png；009_2.png -> 009_2.png。"""
    stem, ext = os.path.splitext(name)
    m = re.match(r"^0*(\d+)(.*)$", stem)
    if not m:
        return name
    num, suffix = int(m.group(1)), m.group(2)
    prefix = f"{num:03d}" if num < 100 else str(num)
    return prefix + suffix + ext.lower()


def compress_to_png(src_path: str) -> bytes:
    """复刻后台 ImageUtils.compressToPng：512 透明方图、长边缩放、居中、不放大。"""
    im = Image.open(src_path).convert("RGBA")
    sw, sh = im.size
    canvas = min(SIZE, max(sw, sh))
    scale = canvas / max(sw, sh)
    dw, dh = max(1, round(sw * scale)), max(1, round(sh * scale))
    out = Image.new("RGBA", (canvas, canvas), (0, 0, 0, 0))
    im = im.resize((dw, dh), Image.LANCZOS)
    out.alpha_composite(im, ((canvas - dw) // 2, (canvas - dh) // 2))
    buf = io.BytesIO()
    out.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def git(*args: str) -> str:
    r = subprocess.run(["git", "-C", REPO_DIR, *args],
                       capture_output=True, text=True, encoding="utf-8")
    if r.returncode != 0:
        raise RuntimeError(f"git {' '.join(args)} 失败：{r.stderr.strip()}")
    return r.stdout.strip()


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def load_manifest() -> dict:
    if os.path.exists(MANIFEST):
        try:
            with open(MANIFEST, encoding="utf-8") as fh:
                return json.load(fh)
        except Exception:
            return {}
    return {}


def save_manifest(manifest: dict) -> None:
    with open(MANIFEST, "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, ensure_ascii=False, indent=2, sort_keys=True)


def main() -> int:
    dry = "--check" in sys.argv
    os.makedirs(SPRITES_DIR, exist_ok=True)
    manifest = load_manifest()

    # 本地成品：仅源目录根层 PNG
    locals = {}
    for f in os.listdir(SRC_DIR):
        p = os.path.join(SRC_DIR, f)
        if not os.path.isfile(p) or not f.lower().endswith(".png"):
            continue
        locals[repo_name(f)] = p

    new, changed, unchanged = [], [], []

    for name, src in sorted(locals.items()):
        dst = os.path.join(SPRITES_DIR, name)
        h = sha256_file(src)
        entry = manifest.get(name)

        if os.path.exists(dst) and entry and entry.get("sha") == h:
            unchanged.append(name)
            continue

        if os.path.exists(dst):
            # 仓库已有副本、只是本地还没记清单：先以仓库为准登记，不重复压一遍
            unchanged.append(name)
            manifest[name] = {"sha": h}
            continue

        data = compress_to_png(src)
        if not dry:
            with open(dst, "wb") as fh:
                fh.write(data)
        if entry:
            changed.append(name)
        else:
            new.append(name)
        manifest[name] = {"sha": h}

    # 仓库里有、本地根目录没有的图（不自动删，仅列出来人工确认）
    locals_set = set(locals)
    orphans = sorted(f for f in os.listdir(SPRITES_DIR)
                      if f.lower().endswith(".png") and f not in locals_set)

    print(f"本地成品 {len(locals)} 张：新增 {len(new)}，变更 {len(changed)}，未变 {len(unchanged)}")
    if new:
        print("  新增:", ", ".join(new))
    if changed:
        print("  变更:", ", ".join(changed))
    if orphans:
        print("  仓库残留（未自动删除）:", ", ".join(orphans))

    if dry:
        print("\n--check 预览模式，未提交未推送。")
        return 0

    save_manifest(manifest)

    if not (new or changed):
        print("\n没有需要同步的图片。")
        return 0

    git("add", "sprites")
    git("commit", "-m", f"sync sprites: +{len(new)} ~{len(changed)}")
    git("push", "origin", BRANCH)
    print(f"\n已提交并推送到 {BRANCH}：新增 {len(new)}，变更 {len(changed)}。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
