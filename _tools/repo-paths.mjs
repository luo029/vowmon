/**
 * 本地工具路径解析：优先按脚本自身位置推导，允许环境变量覆盖。
 *
 * 默认布局：
 *   <site-root>/           站点仓库（本文件所在 _tools 的上一级）
 *   <site-root>/../vowmon_data
 *   <site-root>/../vowmon_imgs
 *
 * 可用环境变量覆盖（适合仓库不在同级目录时）：
 *   VOWMON_SITE_ROOT
 *   VOWMON_DATA_REPO
 *   VOWMON_IMGS_REPO
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TOOLS_DIR = path.dirname(fileURLToPath(import.meta.url));
const SITE_ROOT = process.env.VOWMON_SITE_ROOT
    ? path.resolve(process.env.VOWMON_SITE_ROOT)
    : path.resolve(TOOLS_DIR, '..');
const DATA_REPO = process.env.VOWMON_DATA_REPO
    ? path.resolve(process.env.VOWMON_DATA_REPO)
    : path.resolve(SITE_ROOT, '..', 'vowmon_data');
const IMGS_REPO = process.env.VOWMON_IMGS_REPO
    ? path.resolve(process.env.VOWMON_IMGS_REPO)
    : path.resolve(SITE_ROOT, '..', 'vowmon_imgs');

const dataPath = (...parts) => path.join(DATA_REPO, ...parts);
const sitePath = (...parts) => path.join(SITE_ROOT, ...parts);

export { TOOLS_DIR, SITE_ROOT, DATA_REPO, IMGS_REPO, dataPath, sitePath };
