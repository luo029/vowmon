# -*- coding: utf-8 -*-
"""本地工具路径解析：优先按脚本自身位置推导，允许环境变量覆盖。

默认布局：
    <site-root>/           站点仓库（本文件所在 _tools 的上一级）
    <site-root>/../vowmon_data
    <site-root>/../vowmon_imgs

可用环境变量覆盖（适合仓库不在同级目录时）：
    VOWMON_SITE_ROOT
    VOWMON_DATA_REPO
    VOWMON_IMGS_REPO
"""
import os
from pathlib import Path

TOOLS_DIR = Path(__file__).resolve().parent
SITE_ROOT = Path(os.environ["VOWMON_SITE_ROOT"]).expanduser().resolve() \
    if os.environ.get("VOWMON_SITE_ROOT") else TOOLS_DIR.parent.resolve()
DATA_REPO = Path(os.environ["VOWMON_DATA_REPO"]).expanduser().resolve() \
    if os.environ.get("VOWMON_DATA_REPO") else (SITE_ROOT.parent / "vowmon_data").resolve()
IMGS_REPO = Path(os.environ["VOWMON_IMGS_REPO"]).expanduser().resolve() \
    if os.environ.get("VOWMON_IMGS_REPO") else (SITE_ROOT.parent / "vowmon_imgs").resolve()
