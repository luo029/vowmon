# -*- coding: utf-8 -*-
"""本地工具路径解析：优先按脚本自身位置推导，允许环境变量覆盖。

默认布局（外层聚合目录，本身不是 Git 仓库）：
    <group>/site/           站点仓库（本文件所在 _tools 的上一级）
    <group>/datas/          vowmon_data 数据仓库
    <group>/imgs/           vowmon_imgs 图片仓库根目录

兼容旧的同级兄弟布局：
    <site>/../vowmon_data
    <site>/../vowmon_imgs

可用环境变量覆盖：
    VOWMON_SITE_ROOT
    VOWMON_DATA_REPO
    VOWMON_IMGS_REPO
    VOWMON_CACHE_ROOT
"""
import os
from pathlib import Path

TOOLS_DIR = Path(__file__).resolve().parent
SITE_ROOT = Path(os.environ["VOWMON_SITE_ROOT"]).expanduser().resolve() \
    if os.environ.get("VOWMON_SITE_ROOT") else TOOLS_DIR.parent.resolve()
GROUP_ROOT = SITE_ROOT.parent
CACHE_ROOT = Path(os.environ["VOWMON_CACHE_ROOT"]).expanduser().resolve() \
    if os.environ.get("VOWMON_CACHE_ROOT") else (GROUP_ROOT / "cache").resolve()


def _default_repo(folder: str, legacy_name: str) -> Path:
    local = GROUP_ROOT / folder
    if local.is_dir():
        return local.resolve()
    return (GROUP_ROOT / legacy_name).resolve()


DATA_REPO = Path(os.environ["VOWMON_DATA_REPO"]).expanduser().resolve() \
    if os.environ.get("VOWMON_DATA_REPO") else _default_repo("datas", "vowmon_data")
IMGS_REPO = Path(os.environ["VOWMON_IMGS_REPO"]).expanduser().resolve() \
    if os.environ.get("VOWMON_IMGS_REPO") else _default_repo("imgs", "vowmon_imgs")


def cache_path(*parts: str) -> Path:
    """缓存目录：默认 <group>/cache，可用 VOWMON_CACHE_ROOT 整体重定向。"""
    return CACHE_ROOT.joinpath(*parts)
