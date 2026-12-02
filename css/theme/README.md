# Vowmon Wiki 主题系统

> 2026-12-02 建立。目标：颜色只从 `tokens.css` 出，页面不再写裸 hex / rgba。
> 当前范围：首页 + 全站导航 + 图鉴 / 记录 / 世界观三板块（VOW-010） + 后台 / 神话树 / 弹窗 / 通用组件 / 特殊视觉页（VOW-011） + battle / reference 11 页 JS 内联色（VOW-012）；全站页面内联 hex 已收口。

## 1. 文件分工

| 文件 | 管什么 |
|---|---|
| `css/theme/tokens.css` | 107 个语义变量（亮 / 暗两套同名同数量，每个变量在文件里有中文注释） |
| `css/theme/base.css` | 全站兜底：body、滚动条、选中色、主容器、通用卡片 / 面板、表格、输入框 |
| `css/navbar.css` | 导航样式唯一来源；开头 `@import` tokens + base，内页也会拿到主题变量 |
| `css/style.css` | 首页样式；导航重复规则已并回 `navbar.css`，这里不再定义导航 |
| `index.html` | `head` 最前面：内联主题脚本 + tokens.css + base.css，防白闪 |
| `js/navbar.js` | 三档切换、localStorage、auto 跟随 `prefers-color-scheme` |

## 2. 变量表

| 变量 | 亮色 | 暗色 | 管哪里 |
|---|---|---|---|
| `--bg-page` | `#f4f7f9` | `#11161d` | 页面最外层底色 |
| `--bg-card` | `#fdfdfd` | `#171e27` | 卡片 / 面板底色 |
| `--bg-soft` | `#f7fafc` | `#1e2631` | 输入框、浅色按钮、小标签 |
| `--text-main` | `#253342` | `#e6edf3` | 正文与标题 |
| `--text-sub` | `#546e7a` | `#b6c2cf` | 导航、说明、辅助信息 |
| `--text-muted` | `#718096` | `#8494a4` | 占位、时间、灰注释 |
| `--border` | `#e2e8f0` | `#2b3644` | 强边框、输入框、分隔线 |
| `--border-soft` | `#f0f4f8` | `#232c38` | 卡片、面板、浅分隔线 |
| `--accent` | `#ff6b6b` | `#ff7a7a` | 主按钮、选中态、重点标记 |
| `--accent-weak` | `#fff5f5` | `#2a1d22` | 选中背景、提示条、悬停底色 |
| `--shadow-sm` | `0 8px 20px rgba(44,62,80,.08)` | `0 8px 20px rgba(0,0,0,.35)` | 卡片悬停、小浮层 |
| `--shadow-md` | `0 18px 40px rgba(44,62,80,.12)` | `0 18px 40px rgba(0,0,0,.55)` | 下拉面板、弹窗、浮层 |
| `--overlay` | `rgba(15,23,42,.55)` | `rgba(0,0,0,.72)` | 弹窗 / 抽屉遮罩 |
| `--link` | `#2b6cb0` | `#8cc8ff` | 正文链接 |
| `--success` | `#38a169` | `#68d391` | 完成、通过、正常 |
| `--danger` | `#e03131` | `#ff7b72` | 错误、删除、失败 |
| `--text-inverse` | `#ffffff` | `#0b1118` | 强调色 / 深色底上的文字 |

### VOW-010 新增变量组

VOW-010 为图鉴 / 记录 / 世界观三板块补齐了以下语义变量；亮暗两套同名，具体色值与用途见 `tokens.css` 内注释。

| 组 | 变量 |
|---|---|
| 基础扩展 | `--bg-hover`、`--bg-active`、`--bg-subtle`、`--text-faint`、`--border-strong`、`--accent-border`、`--accent-strong`、`--info`、`--info-strong`、`--info-weak`、`--info-border`、`--success-weak`、`--success-border`、`--warning`、`--warning-strong`、`--warning-weak`、`--warning-border`、`--danger-weak`、`--danger-border`、`--purple`、`--purple-weak`、`--purple-border`、`--shadow-color`、`--on-strong` |
| 世界频道孤岛 | `--channel-bg`、`--channel-panel`、`--channel-border`、`--channel-text`、`--channel-muted`、`--channel-strong`、`--channel-input` |
| 固定深色面板 | `--ink-panel`：亮暗都保持深底，配 `--on-strong` / `--channel-text` 用；用于石碑、荒野提示等不能跟主题泛白的块 |
| 阶位色板 | `--rank-slate`、`--rank-slate-deep`、`--rank-blue`、`--rank-blue-deep`、`--rank-green`、`--rank-green-deep`、`--rank-yellow`、`--rank-yellow-deep`、`--rank-orange`、`--rank-orange-deep`、`--rank-pink`、`--rank-pink-deep`、`--rank-purple`、`--rank-purple-deep`、`--rank-gold`、`--rank-gold-deep` |
| VOW-011 特殊内容色 | `--type-normal`、`--type-fire`、`--type-water`、`--type-electric`、`--type-grass`、`--type-ice`、`--type-fighting`、`--type-poison`、`--type-ground`、`--type-flying`、`--type-psychic`、`--type-bug`、`--type-rock`、`--type-ghost`、`--type-dragon`、`--type-dark`、`--type-steel`、`--type-fairy`、`--type-unknown`、`--stat-hi`、`--stat-good`、`--stat-mid`、`--stat-low`、`--stat-bad`、`--stat-poor`、`--src-pk`、`--src-rk`、`--src-aq`、`--src-se`、`--src-my` |
| 说明 | 以上 30 个只用于每日精灵的系别 / 种族值 / 数据源等**内容识别色**，亮暗同色相，不承担页面底色、文字、卡片、边框 |
| VOW-012 状态 / 道具 / 性格色 | `--status-burn`、`--status-para`、`--status-poison`、`--status-badpoison`、`--status-sleep`、`--status-freeze`、`--item-group`、`--item-accent`、`--nature-hi-bg`、`--nature-hi-text`、`--nature-bg`、`--nature-text` |
| 说明 | 以上 12 个只服务对战状态徽章、道具卡分类胶囊与性格矩阵；亮暗同名，状态色与道具色亮暗同色相，性格矩阵暗色单独给深底浅字 |


## 3. 新页面怎么接

1. `<head>` 最前面放主题初始化脚本，读 `localStorage.vowmon-theme`（`light` / `dark` / `auto`），在 CSS 之前给 `<html>` 设好 `data-theme`，防白闪。
2. 紧接着加载 `css/theme/tokens.css` 和 `css/theme/base.css`（带 `?v=20261202d`）。
3. 照常加载 `css/navbar.css` + `js/navbar.js`；`navbar.css` 已 `@import` tokens/base，内页不会漏变量。
4. 页面自己的 CSS 只写布局和组件，颜色一律 `var(--语义名)`，不要写裸 hex / rgba。
5. VOW-010 覆盖图鉴 / 记录 / 世界观；VOW-011 已收尾后台、神话树、弹窗、通用组件与特殊视觉页；VOW-012 已把 battle / reference 11 页 JS 内联色改为读 token；全站 CSS 引用统一 `?v=20261202d`，11 个目标页的全部资源引用同版本。

主题存储键：`vowmon-theme`；三档值：`light` / `dark` / `auto`。`auto` 监听系统 `prefers-color-scheme`，系统切换时自动更新。

## 4. 以后改色

只改 `tokens.css` 的两套变量；同名变量必须两边都有，亮暗各一份。不要在 `navbar.css` / `style.css` / 页面内联样式里补硬编码颜色。
