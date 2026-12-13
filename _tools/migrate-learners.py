#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
VOW-025 存量迁移：技能 / 特性的精灵引用从名字改成图鉴编号。

覆盖两个文件：
- game/skills-data.json   learners / stoneLearners
- game/traits-data.json   pokemons / hiddenPokemons

规则：
- 三种历史写法一律归一成编号字符串："909" / "泥坯蜥" / {"id": "909", ...}
- 解析失败的一项都不硬改，原样保留，并在比对表里列出
- 默认 dry-run，只打印比对表，不写任何文件；加 --apply 才真改（先备份）
- --revert 从最近一次备份恢复；也可以直接用 git 恢复（见回执）

用法：
  python site/_tools/migrate-learners.py                 # dry-run + 两张比对表
  python site/_tools/migrate-learners.py --apply         # 真改（自动备份）
  python site/_tools/migrate-learners.py --revert        # 恢复最近一次备份
  python site/_tools/migrate-learners.py --file <json>   # 指定 skills-data.json（测试 / 迁移演练）
  python site/_tools/migrate-learners.py --traits-file <json>  # 指定 traits-data.json
"""

import argparse
import json
import os
import shutil
import sys
import tempfile
from datetime import datetime

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import repo_paths  # noqa: E402

SKILL_FIELDS = ("learners", "stoneLearners")
TRAIT_FIELDS = ("pokemons", "hiddenPokemons")
DEFAULT_BACKUP_DIR = os.path.join(tempfile.gettempdir(), "vowmon-vow025-backup")


def _s(value) -> str:
    return "" if value is None else str(value).strip()


def load_json(path: str):
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def build_index(vows):
    by_id, by_num, by_name = {}, {}, {}
    for vow in vows or []:
        vid = _s(vow.get("id"))
        if not vid:
            continue
        by_id[vid] = vow
        try:
            by_num[str(int(vid.lstrip("0") or "0"))] = vid
        except ValueError:
            pass
        name = _s(vow.get("name"))
        if name:
            by_name.setdefault(name, [])
            if vid not in by_name[name]:
                by_name[name].append(vid)
    return {"by_id": by_id, "by_num": by_num, "by_name": by_name}


def resolve(value, index):
    """返回 (ids, kind, error)。kind: id / name / object / unresolved。"""
    if value is None:
        return [], "unresolved", "空值"
    if isinstance(value, dict):
        raw = _s(value.get("id"))
        if not raw:
            return [], "unresolved", "对象缺少 id"
        ids, _, err = resolve(raw, index)
        return (ids, "object", None) if not err else ([], "unresolved", err)
    token = _s(value)
    if not token:
        return [], "unresolved", "空值"
    if token in index["by_id"]:
        return [token], "id", None
    if token.isdigit():
        canonical = index["by_num"].get(str(int(token)))
        if canonical:
            return [canonical], "id", None
        return [], "unresolved", "编号 %s 在精灵库不存在" % token
    ids = index["by_name"].get(token)
    if ids:
        return list(ids), "name", None
    return [], "unresolved", "名字「%s」在精灵库找不到" % token


def migrate_fields(item, fields, index, kind):
    """返回 (新记录, 明细行)；不改原对象。"""
    out = dict(item)
    rows = []
    for field in fields:
        raw = item.get(field)
        if not isinstance(raw, list):
            out[field] = []
            continue
        ids, seen = [], set()
        for i, value in enumerate(raw):
            found, how, err = resolve(value, index)
            if err:
                rows.append({"kind": kind, "item": item, "field": field, "pos": i + 1,
                             "raw": value, "resolved": "", "action": "保留原值",
                             "note": err})
                # 解析失败：原样保留，不硬改
                if isinstance(value, (dict, list)):
                    ids.append(value)
                else:
                    ids.append(_s(value))
                continue
            for vid in found:
                if vid not in seen:
                    seen.add(vid)
                    ids.append(vid)
            rows.append({"kind": kind, "item": item, "field": field, "pos": i + 1,
                         "raw": value, "resolved": found,
                         "action": "改编号" if how != "id" else "已是编号",
                         "note": ""})
        out[field] = ids
    return out, rows


def fmt_value(value) -> str:
    if isinstance(value, (dict, list)):
        return json.dumps(value, ensure_ascii=False)
    return _s(value)


def print_table(rows, title):
    print("\n%s比对表：" % title)
    if not rows:
        print("（没有需要处理的条目）")
        return
    headers = ("记录", "字段", "序", "原值", "解析结果", "处理", "说明")
    widths = [len(h) for h in headers]
    table = []
    for row in rows:
        item = row["item"]
        label = "%s %s" % (_s(item.get("id")), _s(item.get("name")))
        resolved = "、".join(row["resolved"]) if isinstance(row["resolved"], list) else _s(row["resolved"])
        line = (label, row["field"], str(row["pos"]), fmt_value(row["raw"]), resolved or "-",
                row["action"], row["note"] or "")
        table.append(line)
        for i, cell in enumerate(line):
            widths[i] = max(widths[i], len(cell))
    fmt = "  ".join("{:<%d}" % w for w in widths)
    print(fmt.format(*headers))
    print(fmt.format(*["-" * w for w in widths]))
    for line in table:
        print(fmt.format(*line))


def summarize(rows, title):
    total = len(rows)
    by_id = sum(1 for r in rows if r["action"] == "已是编号")
    changed = sum(1 for r in rows if r["action"] == "改编号")
    kept = sum(1 for r in rows if r["action"] == "保留原值")
    print("\n%s合计 %d 项：已是编号 %d，名字/对象→编号 %d，解析失败原样保留 %d"
          % (title, total, by_id, changed, kept))


def _bound_ids(records, fields, match):
    out = set()
    for rec in records:
        for field in fields:
            for value in rec.get(field) or []:
                if match(value):
                    out.add(_s(rec.get("id")))
                    break
    return out


def verify_skill_sets(original, migrated, vows, index):
    """按旧值解析 vs 按迁移后编号反查：每只精灵的可学技能集合必须一致。"""
    def match_before(value, vid):
        return vid in resolve(value, index)[0]

    print("\n技能存量核对（按旧值解析 vs 按编号反查，%d 只精灵，种族招式+学习招式合并）:" % len(vows))
    bad, checked = [], 0
    for vow in vows:
        vid, name = _s(vow.get("id")), _s(vow.get("name"))
        if not vid or not name:
            continue
        before = _bound_ids(original, SKILL_FIELDS, lambda v, i=vid: match_before(v, i))
        after = _bound_ids(migrated, SKILL_FIELDS, lambda v, i=vid: isinstance(v, str) and v == i)
        checked += 1
        if before != after:
            bad.append((vid, name, sorted(before), sorted(after)))
    return _print_set_result(bad, checked)


def verify_trait_sets(original, migrated, vows, index):
    """按旧值解析 vs 按迁移后编号反查：每只精灵拥有的特性集合必须一致。"""
    print("\n特性存量核对（按旧值解析 vs 按编号反查，%d 只精灵，普通+隐藏合并）:" % len(vows))
    bad, checked = [], 0
    for vow in vows:
        vid, name = _s(vow.get("id")), _s(vow.get("name"))
        if not vid or not name:
            continue
        before = _bound_ids(original, TRAIT_FIELDS, lambda v, i=vid: i in resolve(v, index)[0])
        after = _bound_ids(migrated, TRAIT_FIELDS, lambda v, i=vid: isinstance(v, str) and v == i)
        checked += 1
        if before != after:
            bad.append((vid, name, sorted(before), sorted(after)))
    return _print_set_result(bad, checked)


def _print_set_result(bad, checked):
    if bad:
        for vid, name, before, after in bad:
            print("  %s %-6s 差异：迁前 %s / 迁后 %s" % (vid, name, before or "-", after or "-"))
        print("存在差异 %d 只，请人工确认。" % len(bad))
        return False
    print("  %d 只全部一致：迁移前后集合无变化。" % checked)
    return True


def find_latest_backup(backup_dir, prefix):
    if not os.path.isdir(backup_dir):
        return None
    files = [os.path.join(backup_dir, f) for f in os.listdir(backup_dir)
             if f.startswith(prefix + ".") and f.endswith(".json")]
    return max(files, key=os.path.getmtime) if files else None


def backup_file(path, backup_dir, prefix):
    os.makedirs(backup_dir, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    backup = os.path.join(backup_dir, "%s.%s.json" % (prefix, stamp))
    shutil.copyfile(path, backup)
    return backup


def write_json(path, data):
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=4)
        fh.write("\n")


def main():
    ap = argparse.ArgumentParser(description="VOW-025 技能 / 特性精灵引用迁移（默认 dry-run）")
    ap.add_argument("--apply", action="store_true", help="真正写入数据文件（先备份）")
    ap.add_argument("--revert", action="store_true", help="从最近一次备份恢复")
    ap.add_argument("--backup", help="指定要恢复的单个备份文件（配合 --revert 与 --file）")
    ap.add_argument("--file", help="skills-data.json 路径（默认数据仓库 game/skills-data.json）")
    ap.add_argument("--traits-file", help="traits-data.json 路径（默认同仓库 game/traits-data.json）")
    ap.add_argument("--vows", help="vow-data.json 路径（默认同仓库 game/vow-data.json）")
    ap.add_argument("--backup-dir", default=DEFAULT_BACKUP_DIR, help="备份目录")
    args = ap.parse_args()

    data_file = args.file or os.path.join(str(repo_paths.DATA_REPO), "game", "skills-data.json")
    data_file = os.path.abspath(data_file)
    if args.traits_file:
        traits_file = os.path.abspath(args.traits_file)
    else:
        guess = os.path.join(os.path.dirname(data_file), "traits-data.json")
        traits_file = guess if os.path.exists(guess) else os.path.join(
            str(repo_paths.DATA_REPO), "game", "traits-data.json")
    if args.vows:
        vows_file = os.path.abspath(args.vows)
    else:
        guesses = [os.path.join(os.path.dirname(data_file), "vow-data.json"),
                   os.path.join(str(repo_paths.DATA_REPO), "game", "vow-data.json")]
        vows_file = next((p for p in guesses if os.path.exists(p)), guesses[-1])

    if args.revert:
        if args.backup:
            shutil.copyfile(args.backup, data_file)
            print("已恢复：%s -> %s" % (args.backup, data_file))
            return 0
        restored = 0
        for path, prefix, label in ((data_file, "skills-data", "技能"),
                                    (traits_file, "traits-data", "特性")):
            backup = find_latest_backup(args.backup_dir, prefix)
            if backup and os.path.exists(backup):
                shutil.copyfile(backup, path)
                print("已恢复%s：%s -> %s" % (label, backup, path))
                restored += 1
            else:
                print("%s没有找到可恢复的备份，已跳过：%s" % (label, path))
        if not restored:
            print("没有找到任何可恢复的备份：%s" % args.backup_dir)
            return 2
        return 0

    for path, label in ((data_file, "技能数据"), (vows_file, "精灵数据")):
        if not os.path.exists(path):
            print("找不到%s：%s" % (label, path))
            return 2
    traits_available = os.path.exists(traits_file)
    if not traits_available:
        print("找不到特性数据：%s（本次只跑技能）" % traits_file)

    data = load_json(data_file)
    vows = load_json(vows_file).get("vows", [])
    skills = data.get("skills", [])
    if not isinstance(skills, list):
        print("skills-data.json 的 skills 不是数组，停止")
        return 2

    trait_data, traits = None, []
    if traits_available:
        trait_data = load_json(traits_file)
        traits = trait_data.get("traits", [])
        if not isinstance(traits, list):
            print("traits-data.json 的 traits 不是数组，停止")
            return 2

    index = build_index(vows)
    print("技能数据：%s" % data_file)
    if traits_available:
        print("特性数据：%s" % traits_file)
    print("精灵库：%s（%d 只）" % (vows_file, len(vows)))
    print("技能：%d 条" % len(skills) + ("；特性：%d 条" % len(traits) if traits_available else ""))

    migrated_skills, skill_rows = [], []
    for skill in skills:
        new_skill, rows = migrate_fields(skill, SKILL_FIELDS, index, "skill")
        migrated_skills.append(new_skill)
        skill_rows.extend(rows)

    print_table(skill_rows, "技能")
    summarize(skill_rows, "技能")

    migrated_traits, trait_rows = [], []
    if traits_available:
        for trait in traits:
            new_trait, rows = migrate_fields(trait, TRAIT_FIELDS, index, "trait")
            migrated_traits.append(new_trait)
            trait_rows.extend(rows)
        print_table(trait_rows, "特性")
        summarize(trait_rows, "特性")

    verify_skill_sets(skills, migrated_skills, vows, index)
    if traits_available:
        verify_trait_sets(traits, migrated_traits, vows, index)

    unresolved = [r for r in skill_rows + trait_rows if r["action"] == "保留原值"]
    if args.apply:
        changed = migrated_skills != skills or (traits_available and migrated_traits != traits)
        if not changed:
            print("\n没有需要迁移的内容，未写文件。")
            return 0
        backups = []
        if migrated_skills != skills:
            backups.append((data_file, "skills-data"))
        if traits_available and migrated_traits != traits:
            backups.append((traits_file, "traits-data"))
        saved = []
        for path, prefix in backups:
            saved.append((path, backup_file(path, args.backup_dir, prefix)))
        if migrated_skills != skills:
            data["skills"] = migrated_skills
            write_json(data_file, data)
        if traits_available and migrated_traits != traits:
            trait_data["traits"] = migrated_traits
            write_json(traits_file, trait_data)
        print("\n已写入：")
        for path, backup in saved:
            print("  %s（备份：%s）" % (path, backup))
        print("回滚：python site/_tools/migrate-learners.py --revert")
        print("或：git -C <数据仓库> checkout -- game/skills-data.json game/traits-data.json")
        if unresolved:
            print("注意：%d 项解析失败已原样保留，未硬改。" % len(unresolved))
        return 0

    print("\n[dry-run] 未写任何文件；确认后加 --apply。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
