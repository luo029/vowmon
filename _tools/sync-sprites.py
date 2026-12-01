#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
把本地精灵立绘目录直推到 vowmon_imgs 仓库，并核对 vowmon_data 里的图片引用。

约定：
- 本地源目录：默认外层聚合目录下的 `imgs/src/`（1536 成品；`drafts/` 旧稿不上传，图片仓库 .gitignore 默认忽略）；可用 VOWMON_IMGS_REPO 覆盖仓库根。
- 图片仓库工作副本：就是 imgs 根目录（不再使用 .repo）；脚本只把 512 图写进 sprites/ 再提交。
- 数据仓库本地克隆：默认外层聚合目录下的 datas（game/vow-data.json）；可用 VOWMON_DATA_REPO 覆盖。
- 压缩：等比缩放到 512 长边，居中放进 512 透明方图，保留透明背景（与后台上传口径一致）。
- 命名归一：编号 <100 保留三位前导零（001/066），>=100 去前导零（278/401/498），
  后缀（_s、_2 等）原样保留。

数据侧核对（只补空缺，不改写已有引用、不新建精灵条目）：
- 主图缺 image → 补 sprites/<编号>.png；已有别的路径 → 报冲突，不覆盖。
- 异色缺 shiny 路径 → 追加 sprites/<编号>_s.png；条目不存在 → 列出待图鉴对话新建。

用法：
  python _tools/sync-sprites.py          # 推图 + 核对并补齐数据引用 + 推送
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

import repo_paths

SRC_DIR = str(repo_paths.IMGS_REPO)
REPO_DIR = SRC_DIR
SOURCE_DIR = os.path.join(SRC_DIR, "src")
SPRITES_DIR = os.path.join(SRC_DIR, "sprites")
MANIFEST = os.path.join(SRC_DIR, ".sync-manifest.json")
DATA_REPO = str(repo_paths.DATA_REPO)
DATA_FILE = os.path.join("game", "vow-data.json")
SIZE = 512
BRANCH = "main"

# 根目录下这些子目录一律不当成成品上传（drafts 由图片仓库 .gitignore 再兜底）
SKIP_DIRS = {"drafts", ".repo", ".git", "sprites", "src"}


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


def git(repo_dir: str, *args: str) -> str:
    r = subprocess.run(["git", "-C", repo_dir, *args],
                       capture_output=True, text=True, encoding="utf-8")
    if r.returncode != 0:
        raise RuntimeError(f"git {' '.join(args)} 失败：{r.stderr.strip()}")
    return r.stdout.strip()


def parse_sprite(name: str):
    """从仓库文件名解析 (编号int, 种类)；种类: main / shiny / other。无法解析返回 None。"""
    stem = os.path.splitext(name)[0]
    m = re.match(r"^0*(\d+)(?:_(s\d*))?(?:_(.+))?$", stem)
    if not m:
        return None
    num = int(m.group(1))
    suffix = m.group(2) or ""
    kind = "shiny" if suffix.lower().startswith("s") else "main"
    return num, kind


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


def reconcile_data(names: list, dry: bool) -> dict:
    """核对数据仓库里的图片引用：只补空缺，不覆盖已有引用、不新建条目。"""
    report = {"main_added": [], "shiny_added": [], "conflicts": [], "missing": []}
    if not os.path.isdir(DATA_REPO):
        report["conflicts"].append(f"未找到数据仓库目录 {DATA_REPO}，跳过数据核对")
        return report

    data_path = os.path.join(DATA_REPO, DATA_FILE)
    if not os.path.exists(data_path):
        report["conflicts"].append(f"未找到 {DATA_FILE}，跳过数据核对")
        return report

    dirty = git(DATA_REPO, "status", "--porcelain").strip()
    if dirty:
        report["conflicts"].append("数据仓库有未提交改动，为避免覆盖，跳过数据核对（请先处理本地改动）")
        return report

    if not dry:
        git(DATA_REPO, "pull", "--rebase", "origin", BRANCH)

    with open(data_path, encoding="utf-8") as fh:
        data = json.load(fh)
    vows = data.get("vows", [])
    by_id = {}
    for v in vows:
        try:
            by_id[int(str(v.get("id", "")))] = v
        except ValueError:
            continue

    for name in sorted(names):
        parsed = parse_sprite(name)
        if not parsed:
            continue
        num, kind = parsed
        path = "sprites/" + name
        vow = by_id.get(num)
        if not vow:
            report["missing"].append(f"{num}（{path}）：数据条目不存在，需图鉴侧新建")
            continue

        if kind == "main":
            cur = vow.get("image") or ""
            if not cur:
                vow["image"] = path
                report["main_added"].append(path)
            elif cur != path:
                report["conflicts"].append(f"{num}: 主图已是 {cur}，未覆盖 -> {path}")
        elif kind == "shiny":
            arr = vow.setdefault("shiny", [])
            if path not in arr:
                arr.append(path)
                report["shiny_added"].append(path)

    changed = report["main_added"] or report["shiny_added"]
    if changed and not dry:
        with open(data_path, "w", encoding="utf-8") as fh:
            json.dump(data, fh, ensure_ascii=False, indent=4)
            fh.write("\n")
        git(DATA_REPO, "add", DATA_FILE)
        git(DATA_REPO, "commit", "-m",
            f"data: 补齐图片引用 主图{len(report['main_added'])} 异色{len(report['shiny_added'])}")
        git(DATA_REPO, "push", "origin", BRANCH)

    return report


def main() -> int:
    dry = "--check" in sys.argv
    os.makedirs(SOURCE_DIR, exist_ok=True)
    os.makedirs(SPRITES_DIR, exist_ok=True)
    manifest = load_manifest()

    # 本地成品：仅 src/ 一层 PNG
    locals = {}
    for f in os.listdir(SOURCE_DIR):
        p = os.path.join(SOURCE_DIR, f)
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

    # 仓库里有、本地 src/ 没有的图（不自动删，仅列出来人工确认）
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
    else:
        save_manifest(manifest)
        if new or changed:
            git(REPO_DIR, "add", "sprites")
            git(REPO_DIR, "commit", "-m", f"sync sprites: +{len(new)} ~{len(changed)}")
            git(REPO_DIR, "push", "origin", BRANCH)
            print(f"\n图片已提交并推送到 {BRANCH}：新增 {len(new)}，变更 {len(changed)}。")
        else:
            print("\n图片没有需要同步的变更。")

    # 数据侧核对：补缺失的 image / shiny 引用
    rep = reconcile_data(list(locals.keys()), dry)
    print("\n数据引用核对：")
    if rep["main_added"]:
        print("  补主图:", ", ".join(rep["main_added"]))
    if rep["shiny_added"]:
        print("  补异色:", ", ".join(rep["shiny_added"]))
    if rep["missing"]:
        print("  条目缺失（需图鉴侧新建）:", "; ".join(rep["missing"]))
    if rep["conflicts"]:
        print("  需人工确认:", "; ".join(rep["conflicts"]))
    if not (rep["main_added"] or rep["shiny_added"] or rep["missing"] or rep["conflicts"]):
        print("  全部已对齐，无缺失引用。")

    if dry:
        print("\n--check 预览模式，未提交未推送。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
