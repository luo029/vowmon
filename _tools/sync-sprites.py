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

数据侧核对（只读，不写数据）：
- 逐条比对 `imgs/src` 与 `datas/game/vow-data.json` 的 `image` / `shiny`；
- 缺引用、多余引用、编号冲突只列明细并阻断，不补写、不新建条目。

用法：
  python _tools/sync-sprites.py          # 推图 + 核对数据引用 + 推送（有缺引用则阻断）
  python _tools/sync-sprites.py --check  # 只预览，不提交不推送
  python _tools/sync-sprites.py --verify # 只读自检 manifest 与 src/sprites 哈希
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
DATA_REL = os.path.join("game", "vow-data.json")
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


def is_form_sprite(name: str) -> bool:
    """是否其他形态图（<编号>_<形态id>.png / <编号>_<形态id>_s.png）。"""
    stem = os.path.splitext(name)[0]
    return bool(re.match(r"^0*\d+_[A-Za-z]+\d+(?:_s\d*)?$", stem))


def parse_sprite(name: str):
    """从仓库文件名解析 (编号int, 种类)；种类: main / shiny / other。无法解析返回 None。"""
    stem = os.path.splitext(name)[0]
    # 其他形态：750_f1.png（普通色）/ 750_f1_s.png（异色）；形态 id 必须含数字，避免吞掉 _s 异色后缀
    m = re.match(r"^0*(\d+)_([A-Za-z]+\d+)(?:_(s\d*))?$", stem)
    if m:
        num = int(m.group(1))
        suffix = m.group(3) or ""
        kind = "shiny" if suffix.lower().startswith("s") else "main"
        return num, kind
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


def manifest_src_sha(entry) -> str:
    """兼容旧清单的 sha 字段；新清单统一读 src_sha。"""
    if not isinstance(entry, dict):
        return ""
    return str(entry.get("src_sha") or entry.get("sha") or "")


def dst_matches_entry(dst: str, entry) -> bool:
    """只有 manifest 里有真 dst_sha / dst_bytes，且落盘文件逐项对上才算未变。"""
    if not isinstance(entry, dict) or not entry.get("dst_sha"):
        return False
    if entry.get("dst_bytes") is None:
        return False
    if not os.path.exists(dst):
        return False
    try:
        if os.path.getsize(dst) != int(entry["dst_bytes"]):
            return False
        return sha256_file(dst) == str(entry["dst_sha"])
    except (OSError, TypeError, ValueError):
        return False


def verify_manifest() -> int:
    """只读自检：src 哈希、sprites 实际哈希 / 字节与 manifest 是否一致。"""
    if not os.path.isdir(SOURCE_DIR):
        print(f"源目录不存在：{SOURCE_DIR}")
        print("不一致 1")
        return 1

    manifest = load_manifest()
    locals = {}
    for f in os.listdir(SOURCE_DIR):
        p = os.path.join(SOURCE_DIR, f)
        if os.path.isfile(p) and f.lower().endswith(".png"):
            locals[repo_name(f)] = p

    issues = []
    for name, src in sorted(locals.items()):
        entry = manifest.get(name)
        src_sha = sha256_file(src)
        dst = os.path.join(SPRITES_DIR, name)
        if not isinstance(entry, dict):
            issues.append(f"{name}: manifest 缺失")
            continue
        if manifest_src_sha(entry) != src_sha:
            issues.append(f"{name}: src 哈希不一致")
        if not os.path.exists(dst):
            issues.append(f"{name}: sprites 产物缺失")
            continue
        actual_dst_sha = sha256_file(dst)
        if not entry.get("dst_sha"):
            issues.append(f"{name}: manifest 缺 dst_sha")
        elif actual_dst_sha != str(entry["dst_sha"]):
            issues.append(f"{name}: dst 哈希不一致")
        if entry.get("dst_bytes") is None:
            issues.append(f"{name}: manifest 缺 dst_bytes")
        else:
            try:
                if os.path.getsize(dst) != int(entry["dst_bytes"]):
                    issues.append(f"{name}: dst 字节不一致")
            except (OSError, TypeError, ValueError):
                issues.append(f"{name}: dst 字节无法读取")

    print(f"验证 {len(locals)} 张")
    print(f"不一致 {len(issues)}")
    for item in issues:
        print("  -", item)
    return 1 if issues else 0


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


def _id_label(num, raw=None) -> str:
    """编号显示：<100 三位，>=100 原样；无法解析时保留原始 id。"""
    if num is None:
        return f"id={raw}" if raw not in (None, "") else "id=?"
    return f"{num:03d}" if num < 100 else str(num)


def _parse_data_ref(path: str):
    """返回 (归一文件名, (编号, 种类)) 或 (None, 原因)；只读解析数据路径。"""
    p = str(path or "").strip().replace("\\", "/")
    if not p:
        return None, "空路径"
    if re.match(r"^(https?:)?//", p) or p.startswith("data:"):
        return None, "不是本地 sprites/ 路径"
    if p.startswith("./"):
        p = p[2:]
    if p.startswith("/"):
        p = p[1:]
    if not p.startswith("sprites/"):
        return None, "不是 sprites/ 路径"
    base = os.path.basename(p)
    if not base.lower().endswith(".png"):
        return None, "不是 PNG 文件"
    parsed = parse_sprite(base)
    if not parsed:
        return None, "文件名无法解析编号"
    return repo_name(base), parsed


def check_data_references(names: list, src_collisions=None) -> dict:
    """只读核对 imgs/src 与 vow-data.json：缺引用 / 多余引用 / 编号冲突。"""
    report = {"missing_refs": [], "extra_refs": [], "conflicts": []}
    src_names = set(names)

    for norm, original, kept in (src_collisions or []):
        parsed = parse_sprite(norm)
        label = _id_label(parsed[0] if parsed else None)
        report["conflicts"].append(
            f"{label} 编号冲突：src 同时存在 {original} / {kept}，归一后同名 {norm}"
        )

    if not os.path.isdir(DATA_REPO):
        report["conflicts"].append(f"数据仓库目录缺失：{DATA_REPO}，无法核对图片引用")
        return report

    data_path = os.path.join(DATA_REPO, DATA_REL)
    if not os.path.exists(data_path):
        report["conflicts"].append(f"数据文件缺失：{DATA_REL}，无法核对图片引用")
        return report

    try:
        with open(data_path, encoding="utf-8") as fh:
            data = json.load(fh)
    except Exception as exc:
        report["conflicts"].append(f"数据文件无法解析：{DATA_REL}（{exc}）")
        return report

    vows = data.get("vows", [])
    if not isinstance(vows, list):
        report["conflicts"].append("数据文件 vows 不是数组，无法核对图片引用")
        return report

    by_id = {}
    referenced = set()
    ref_owner = {}

    def check_ref(item, entry_num, label, kind_label, expected_norm=None, expected_pattern=None):
        """核对一条图片引用；返回归一文件名（成功记引用）或 None。"""
        norm, parsed = _parse_data_ref(item)
        if norm is None:
            report["conflicts"].append(f"{label} {kind_label}编号冲突：{parsed} -> {item}")
            return None
        ref_num, ref_kind = parsed
        expect_kind = "main" if kind_label in ("主图", "其他形态") else "shiny"
        if ref_num != entry_num:
            report["conflicts"].append(
                f"{label} {kind_label}编号冲突：数据引用 {item}，编号指向 {_id_label(ref_num)}"
            )
            return None
        if ref_kind != expect_kind:
            bad = "不是普通色图" if expect_kind == "main" else "不是异色图"
            report["conflicts"].append(f"{label} {kind_label}编号冲突：{item} {bad}")
            return None
        if expected_norm is not None and norm != expected_norm:
            report["conflicts"].append(
                f"{label} {kind_label}编号冲突：{item} 与形态 id 不对应（应为 {expected_norm}）"
            )
            return None
        if expected_pattern is not None and not expected_pattern.match(norm):
            report["conflicts"].append(
                f"{label} {kind_label}编号冲突：{item} 与形态 id 不对应"
            )
            return None
        if norm not in src_names:
            report["extra_refs"].append(
                f"{label} {kind_label}引用多余：数据引用 {item}，src 无 {norm}"
            )
            return None
        owner = ref_owner.get(norm)
        if owner is not None and owner != entry_num:
            report["conflicts"].append(
                f"{label} {kind_label}编号冲突：{item} 已被 {_id_label(owner)} 引用"
            )
            return None
        referenced.add(norm)
        ref_owner[norm] = entry_num
        return norm

    for vow in vows:
        raw_id = str(vow.get("id", "")).strip()
        try:
            entry_num = int(raw_id)
        except ValueError:
            report["conflicts"].append(f"id={raw_id} 编号冲突：id 不是整数编号")
            entry_num = None
        if entry_num is None:
            continue
        label = _id_label(entry_num, raw_id)
        if entry_num in by_id:
            report["conflicts"].append(f"{label} 编号冲突：数据内 id 重复")
        else:
            by_id[entry_num] = vow

        image = vow.get("image", "")
        if image:
            check_ref(image, entry_num, label, "主图")

        shiny = vow.get("shiny", [])
        if shiny is None:
            shiny = []
        if not isinstance(shiny, list):
            report["conflicts"].append(f"{label} 异色编号冲突：shiny 不是数组")
        else:
            for item in shiny:
                check_ref(item, entry_num, label, "异色")

        forms = vow.get("forms", [])
        if forms is None:
            forms = []
        if not isinstance(forms, list):
            report["conflicts"].append(f"{label} 其他形态编号冲突：forms 不是数组")
        else:
            for form in forms:
                if not isinstance(form, dict):
                    report["conflicts"].append(f"{label} 其他形态编号冲突：forms 项不是对象")
                    continue
                fid = str(form.get("id", "")).strip()
                flabel = f"{label} 其他形态「{fid or '?'}」"
                if not fid:
                    report["conflicts"].append(f"{flabel}编号冲突：form 缺少 id")
                form_image = form.get("image", "")
                if form_image:
                    expected_norm = f"{_id_label(entry_num)}_{fid}.png" if fid else None
                    check_ref(form_image, entry_num, flabel, "其他形态", expected_norm=expected_norm)
                form_shiny = form.get("shiny", [])
                if form_shiny is None:
                    form_shiny = []
                if not isinstance(form_shiny, list):
                    report["conflicts"].append(f"{flabel}异色编号冲突：shiny 不是数组")
                    continue
                if not fid:
                    continue
                base = f"{_id_label(entry_num)}_{fid}"
                expected_pattern = re.compile(rf"^{re.escape(base)}_s\d*\.png$")
                for item in form_shiny:
                    check_ref(item, entry_num, flabel, "其他形态异色", expected_pattern=expected_pattern)

    for norm in sorted(names):
        if norm in referenced:
            continue
        parsed = parse_sprite(norm)
        if not parsed:
            continue
        num, kind = parsed
        label = _id_label(num)
        is_form = is_form_sprite(norm)
        if kind == "shiny":
            kind_label = "其他形态异色" if is_form else "异色"
        else:
            kind_label = "其他形态" if is_form else "主图"
        if num not in by_id:
            reason = "数据条目不存在"
        else:
            reason = "数据条目存在但未引用"
        report["missing_refs"].append(
            f"{label} {kind_label}缺引用：src 有 {norm}，{reason}"
        )

    return report


def reference_issue_count(report: dict) -> int:
    return len(report["missing_refs"]) + len(report["extra_refs"]) + len(report["conflicts"])


def print_reference_report(report: dict) -> int:
    total = reference_issue_count(report)
    print(f"缺引用 {len(report['missing_refs'])}：")
    if report["missing_refs"]:
        print("  缺引用（图鉴姬补）:")
        for item in report["missing_refs"]:
            print("    -", item)
    if report["extra_refs"]:
        print(f"  多余 / 失效引用 {len(report['extra_refs'])}:")
        for item in report["extra_refs"]:
            print("    -", item)
    if report["conflicts"]:
        print(f"  编号冲突 {len(report['conflicts'])}:")
        for item in report["conflicts"]:
            print("    -", item)
    if not total:
        print("  无")
    return total


def main() -> int:
    if "--verify" in sys.argv:
        return verify_manifest()
    dry = "--check" in sys.argv
    os.makedirs(SOURCE_DIR, exist_ok=True)
    manifest = load_manifest()

    # 本地成品：仅 src/ 一层 PNG；归一后同名视为编号冲突
    locals = {}
    src_collisions = []
    for f in os.listdir(SOURCE_DIR):
        p = os.path.join(SOURCE_DIR, f)
        if not os.path.isfile(p) or not f.lower().endswith(".png"):
            continue
        name = repo_name(f)
        if name in locals:
            src_collisions.append((name, f, os.path.basename(locals[name])))
            continue
        locals[name] = p

    new, changed, unchanged = [], [], []
    pending = []  # (name, src, src_sha)；校验通过后才实际压缩 / 写入

    for name, src in sorted(locals.items()):
        dst = os.path.join(SPRITES_DIR, name)
        h = sha256_file(src)
        entry = manifest.get(name)

        # 只有「源哈希一致 + sprites 实际产物哈希 / 字节一致」才算未变；
        # 未验证的副本一律重压，不按文件是否存在跳过。
        if manifest_src_sha(entry) == h and dst_matches_entry(dst, entry):
            unchanged.append(name)
            continue

        pending.append((name, src, h))
        if entry:
            changed.append(name)
        else:
            new.append(name)

    # 仓库里有、本地 src/ 没有的图（不自动删，仅列出来人工确认）
    locals_set = set(locals)
    orphans = []
    if os.path.isdir(SPRITES_DIR):
        orphans = sorted(f for f in os.listdir(SPRITES_DIR)
                         if f.lower().endswith(".png") and f not in locals_set)

    print(f"本地成品 {len(locals)} 张")
    print(f"新增 {len(new)}：{', '.join(new) if new else '无'}")
    print(f"变更 {len(changed)}：{', '.join(changed) if changed else '无'}")
    print(f"未变 {len(unchanged)}：{', '.join(unchanged) if unchanged else '无'}")
    if orphans:
        print("仓库残留（未自动删除）:", ", ".join(orphans))

    # 数据引用只读核对；有缺引用 / 多余 / 编号冲突时阻断，绝不写 datas
    report = check_data_references(list(locals.keys()), src_collisions)
    total = print_reference_report(report)
    if total:
        missing = len(report["missing_refs"])
        if missing:
            print(f"\n缺引用 {missing} 条，等图鉴姬补")
        if total - missing:
            print(f"\n数据引用异常 {total - missing} 条，等图鉴姬处理")
        return 1

    if dry:
        print("\n--check 预览模式，未提交未推送。")
        return 0

    # 校验通过后才落 imgs：压缩、写 sprites、commit / push，行为与旧版一致
    os.makedirs(SPRITES_DIR, exist_ok=True)
    for name, src, src_sha in pending:
        dst = os.path.join(SPRITES_DIR, name)
        data = compress_to_png(src)
        with open(dst, "wb") as fh:
            fh.write(data)
        # dst_sha / dst_bytes 必须来自刚落盘的实际产物，不能用 src 哈希顶替
        manifest[name] = {
            "src_sha": src_sha,
            "dst_sha": sha256_file(dst),
            "dst_bytes": os.path.getsize(dst),
        }

    if pending:
        save_manifest(manifest)
    if new or changed:
        git(REPO_DIR, "add", "sprites")
        git(REPO_DIR, "commit", "-m", f"sync sprites: +{len(new)} ~{len(changed)}")
        git(REPO_DIR, "push", "origin", BRANCH)
        print(f"\n图片已提交并推送到 {BRANCH}：新增 {len(new)}，变更 {len(changed)}。")
    else:
        print("\n图片没有需要同步的变更。")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
