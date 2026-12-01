/**
 * 本地工具路径解析：优先按脚本自身位置推导，允许环境变量覆盖。
 *
 * 默认布局（外层聚合目录，本身不是 Git 仓库）：
 *   <group>/site/           站点仓库（本文件所在 _tools 的上一级）
 *   <group>/datas/          vowmon_data 数据仓库
 *   <group>/imgs/           vowmon_imgs 图片仓库根目录
 *
 * 兼容旧的同级兄弟布局：
 *   <site>/../vowmon_data
 *   <site>/../vowmon_imgs
 *
 * 可用环境变量覆盖：
 *   VOWMON_SITE_ROOT
 *   VOWMON_DATA_REPO
 *   VOWMON_IMGS_REPO
 *   VOWMON_CACHE_ROOT      # 默认 <group>/cache，可指向任意可写目录
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TOOLS_DIR = path.dirname(fileURLToPath(import.meta.url));
const SITE_ROOT = process.env.VOWMON_SITE_ROOT
    ? path.resolve(process.env.VOWMON_SITE_ROOT)
    : path.resolve(TOOLS_DIR, '..');
const GROUP_ROOT = path.resolve(SITE_ROOT, '..');

function defaultRepo(folder, legacyName) {
    const local = path.join(GROUP_ROOT, folder);
    if (fs.existsSync(local)) return local;
    return path.resolve(GROUP_ROOT, legacyName);
}

const DATA_REPO = process.env.VOWMON_DATA_REPO
    ? path.resolve(process.env.VOWMON_DATA_REPO)
    : defaultRepo('datas', 'vowmon_data');
const IMGS_REPO = process.env.VOWMON_IMGS_REPO
    ? path.resolve(process.env.VOWMON_IMGS_REPO)
    : defaultRepo('imgs', 'vowmon_imgs');
const CACHE_ROOT = process.env.VOWMON_CACHE_ROOT
    ? path.resolve(process.env.VOWMON_CACHE_ROOT)
    : path.join(GROUP_ROOT, 'cache');

const dataPath = (...parts) => path.join(DATA_REPO, ...parts);
const sitePath = (...parts) => path.join(SITE_ROOT, ...parts);
const cachePath = (...parts) => path.join(CACHE_ROOT, ...parts);

/** 取缓存子目录：优先新 cache 根，兼容迁移前的 _tools/.xxx-cache。 */
function cacheDir(name) {
    const target = cachePath(name);
    if (fs.existsSync(target)) return target;
    const legacy = path.join(TOOLS_DIR, `.${name}-cache`);
    return fs.existsSync(legacy) ? legacy : target;
}

export { TOOLS_DIR, SITE_ROOT, GROUP_ROOT, DATA_REPO, IMGS_REPO, CACHE_ROOT, dataPath, sitePath, cachePath, cacheDir };
