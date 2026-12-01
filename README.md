# Vowmon Wiki

Vowmon（契约精灵）的非官方设定 Wiki 与数据工具站。  
纯静态站点，Vue 3 CDN 版驱动，GitHub Pages / Cloudflare Pages 托管。

> **AI 速读入口**：给 AI 看的总纲文档是 [AI-GUIDE.md](AI-GUIDE.md)（项目速览 + 逐页手册 +  
> 御兽世界设定观 + 踩坑史 + 参考资料），新会话/新模型请先读它再读本文。

## 0. 本地工作区布局（先读）

> `D:\Code\vowmon` 是本地聚合目录，**本身不是 Git 仓库**。它下面三个子目录各自独立，远端仓库名和本地目录名故意不同；不要在这里 `git init`，也不要让 `site` 仓库追踪 `datas` / `imgs`。

```text
D:\Code\vowmon\
├─ site\                     # 站点仓库 → github.com/luo029/vowmon
│  ├─ index.html
│  ├─ js/ css/ functions/    # 前台 + Cloudflare Functions
│  └─ _tools/                # 生成器、测试、sync-sprites.py
├─ datas\                    # 数据仓库 → github.com/luo029/vowmon_data
│  ├─ game/ book/ intel/ reference/
│  └─ README.md
└─ imgs\                     # 图片仓库根目录 → github.com/luo029/vowmon_imgs
   ├─ src\                   # 1536 成品源图；本地源，.gitignore 忽略，不上传
   ├─ drafts\                # 废稿 / 原始底图 / 备份；不上传
   ├─ sprites\               # 512 上线图；Git 跟踪，站点经 /img 读取
   ├─ README.md
   └─ .gitignore
```

**硬规则**

- `site` 是 GitHub 仓库 `vowmon` 的本地 checkout；GitHub 仓库根就是站点根，远端不会出现 `site/`、`datas/`、`imgs/` 这些目录。
- `datas` 是 GitHub 仓库 `vowmon_data` 的本地 checkout；远端仓库名没变，数据仍是 23 个 JSON，直接放在 `game/`、`book/`、`intel/`、`reference/`。
- `imgs` 本身就是 GitHub 仓库 `vowmon_imgs` 的根目录；**没有 `.repo` 子目录**。成品源图只放 `imgs\src`，废稿只放 `imgs\drafts`，`imgs\sprites` 才是上线内容。
- 三个目录要分别执行 `git status / pull / push`；在 `D:\Code\vowmon` 根目录执行 Git 命令会失败，因为外层不是仓库。
- 站点部署只读取 `site` 仓库；`datas`、`imgs` 不会被 Cloudflare Pages 打包上传。线上运行时分别通过 `/data/*` 和 `/img/*` 反代读取。
- `_tools` 下的脚本按自身位置自动推导：`SITE_ROOT=site`、`DATA_REPO=site/../datas`、`IMGS_REPO=site/../imgs`；也可用 `VOWMON_SITE_ROOT`、`VOWMON_DATA_REPO`、`VOWMON_IMGS_REPO` 覆盖。
- 立绘同步：`python D:\Code\vowmon\site\_tools\sync-sprites.py` 扫描 `imgs\src`，压缩到 `imgs\sprites` 后提交图片仓库，再核对 `datas\game\vow-data.json` 的 `image` / `shiny` 引用；`drafts` 永远不参与上传。

---

## 更新日志（2026-12-01）

- **本地工作区重组**：`D:\Code\vowmon` 聚合 `site`（站点仓库）、`datas`（数据仓库）、`imgs`（图片仓库根）；图片成品源图进 `imgs\src`、废稿进 `imgs\drafts`、上线 512 图进 `imgs\sprites`；外层目录本身不是 Git 仓库，避免误把数据/图片并进站点。
- **数据仓库按用途分目录**：`vowmon_data` 拆为 `game/`（图鉴与玩法基础数据）、`book/`（书内档案与正文）、`intel/`（情报系统，月度文件进 `boards/`、`dm/`）、`reference/`（外部参考与灵感库）。`/data` 反代已支持多级目录，前后台所有取数、同步、生成器和测试路径同步切换。
- **修复添加精灵弹窗下拉**：弹窗内点击其他表单项或空白处时，出现地区、阶数、形态、可骑乘等下拉统一正常收回。

## 更新日志（2026-11-30）

- **神话原型与随机精灵卡片全部远端化**：新增 `vowmon_data/reference/myth-data.json`（2937 条神祇 / 306 神系 / 10 区域），`reference/mythology.html`、`reference/mythology-tree.html`、`tools/daily-pokemon.html` 统一通过 `js/myth-data-loader.js` 或页内 `fetchSource()` 在运行时读取，走 CF → jsDelivr → raw 三路兜底；站点仓库删除 16 个本地 `js/myth-data*.js`，不再保留数据副本。
- **洛克技能补齐效果描述**：原 `rocokingdomworld.org/skills/` 内嵌 JSON 只有 `id / 名字 / 属性 / 图标`，没有效果字段；改为合并 Biligame `模块:PetData/SkillCatalog` 技能表。586 条中 579 条已有官方效果、威力、能耗，类别保留原生「物攻 / 魔攻 / 防御 / 状态」；7 条在 Biligame 当前表未收录，保持空白不编造。
- **顺带修复**：`reference/all-skills.html` 补引 `js/site-config.js`，数据优先走本站 `/data` 反代，不再默认回退到 jsDelivr 旧缓存。

## 更新日志（2026-11-28）

集中一轮改造：**概念修正 + 全站美化 + 移动端适配 + 审计测试**。线上无缓存强刷实测 30/30 页面通过，零残留 bug。

### 改了什么

- **概念修正（最重要）**：权柄 / 血脉 / 契约状态只属于**书内御兽精灵（个体 individuals）**，不再挂到图鉴种族（vow）上。图鉴只负责种族外形与基础资料。详见 [AI-GUIDE.md §11](AI-GUIDE.md)。
- **10 个新页面**：权柄看板、阶元路径、血脉共鸣模拟器、地区形态对照、故事时间线、设定一致性检查、全局搜索（Ctrl/⌘+K）、精灵对比器、数据源诊断、后台操作审计。
- **性能**：异色图空闲预载（点「异色」从等 15 秒下载变成 5ms 秒切）；图片上传自动生成 WebP，反代优先返回；PWA Service Worker 离线缓存。
- **视觉**：导航两级下拉（档案改名、工具 FA 图标统一）、首页三组卡片 + 统计条 + 快速搜索、系别筛选折叠、后台侧栏三组、后台审计日志。
- **移动端**：全站 49 页 × 390/360px 审计，零横向溢出；安全区适配、触控目标 ≥ 20px。
- **每日精灵灵感**（`tools/daily-pokemon.html`）：**五源合一卡 + 每日特性卡 + 每日技能卡**——宝可梦 1025 只 / 洛克王国世界 644 只 / 奥奇传说 1606 只 / 赛尔号 4978 只 / 神话原型 2937 条，卡片顶部有数据源开关（决定三个随机池），卡片下方标注「出自」来源。各源自适配独有内容：宝可梦特性（含隐藏标记）、奥奇普通技/超杀技/成长故事、赛尔号**专属魂印/专属刻印**（图标直链 + 效果文本）+ 六维种族值/外号/简介，神话原型给出神系/地区/原型介绍，共同项含中文名/属性（洛克用源站官方色）/地区/种族值/进化链可视化/最新世代图鉴介绍；**特性库** 2,460 条、**技能库** 10,263 条，每条带「哪些精灵拥有/能学会」名单，点名字可跳精灵卡。配随机灵感提示（特性改编、专属印记等按源自适应）帮助原创誓约精灵；可开「盲盒模式」隐藏参考只看提示；「排除已参照」读取图鉴 vow 的【原型】字段自动剔除已写过的精灵。数据由 `_tools/gen-{pokemon,rock,aoqi,seer}-data.mjs` + `_tools/gen-inspire-extra.mjs` 一次性抓取（不接 AI、不实时调外部站点，图片全部引用源站 URL 不落盘），纯静态可复现。
- **同步安全**：push/pull 差异预览弹窗（每条可勾选）+ 三方合并防回滚；审计快照可恢复。
- **全站体检**（同日晚）：逐页渲染 / 手机审计 / 交互 E2E 跑完后修了 5 个真 bug（未编译模板闪现、Vue 版本漂移、审计页缺侧栏、lore iframe 路径靠 301 兜底、lore 死块），另补 1 处漏版本号、修了 5 个测试脚本自身的误报，见下表 16–21。

### 问题 → 修复前后对照

| #  | 问题（改前）                           | 修复（改后）                             |
| -- | -------------------------------- | ---------------------------------- |
| 1  | 权柄看板 / 血脉模拟器拿**图鉴种族**当选择源，权柄挂错对象 | 改为选**书内个体**；图鉴仅取种族图/名，血脉默认读个体档案    |
| 2  | 人物档案里选精灵，昵称空 → 名称整行空白            | `indLabel()` 回退种族名                 |
| 3  | 血脉技能族尊选择器存成 `#008` 编号            | 加载图鉴，回退种族名并同步落库                    |
| 4  | 全局搜索个体结果显示编号，按种族名搜不到             | 建图鉴映射，标题回退种族名并纳入搜索                 |
| 5  | 权柄看板/时间线里程碑来源显示内部 ID             | 扫个体时用 `indName()`                  |
| 6  | 新建个体掌权标记默认值后台/前台不一致              | 统一 `quan:false, wei:true, li:true` |
| 7  | 精灵管理 diff 命名器残留图鉴对象上的 `nickname` | 移除该回退                              |
| 8  | 两处图片 `alt` 取空昵称                  | 改用回退显示名                            |
| 9  | 异色首次点击等 15.7 秒下载                 | 落地后空闲预载，点击 5ms 秒切                  |
| 10 | 18 个系别按钮铺满首屏                     | 折叠面板，默认收起、可搜索                      |
| 11 | 图鉴下拉三列 20 项过密                    | 两列 11 主项 + 9 小字副链接                 |
| 12 | 后台侧栏 13 项平铺                      | 三组：图鉴数据 / 书内档案 / 内容与系统             |
| 13 | 首页「世界观」卡片是空链接                    | 补全 4 组入口 + 统计条 + Ctrl+K 搜索         |
| 14 | 同步可能把云端修复回滚成旧值                   | 三方合并 + 差异逐条勾选                      |
| 15 | 后台改了内容点别处静默还原                    | 点别处自动保存，Esc 才还原                    |
| 16 | 10 个前台页数据加载前闪 `{{ }}` 未编译模板          | `v-cloak` 隐藏规则补进 `style.css`（原先只在 admin.css 里） |
| 17 | 10 个页面用未锁版本的 `vue@3`，与其余页 3.5.13 不一致 | 全站统一锁 `vue@3.5.13`                    |
| 18 | 操作审计页没有侧栏，从侧栏点进去成死路                 | 改成标准 topbar + layout + `.side-nav` 布局   |
| 19 | 页面内容管理 iframe 请求 `/ranks.html`，靠 301 兜底   | 直接指向 `../world/ranks.html`，少一跳、子路径部署也稳 |
| 20 | lore-data 里 20 个文本块对应元素早已删除，列表模式显示"死块" | 清掉孤立键，382 → 362 块                 |
| 21 | `world/lore.html` 引 `../js/type-config.js` 没带 `?v=`，改版后可能读旧缓存 | 补 `?v=20261126s`，与其余页一致            |
| 22 | 神话详情「去建精灵」指向不存在的 `admin/individuals.html` | 改为 `admin/admin-individuals.html` |
| 23 | 情报台在故事开始前多拉上一月情报，2333-02 三类请求 404 | `loadMonths` 以故事起始月为下限，不再请求开篇前月份 |
| 24 | 神话神谱页未进 `ACTIVE_MAP`，顶部导航无高亮 | 补 `mythology-tree.html → tools` 映射并加进导航高亮测试 |

### 验证工具（改完必跑）

```text
node _tools/test-site-e2e.mjs          21 项真实交互
node _tools/assert-render.mjs <url> local   48 项渲染断言（除 404 外每页都查）
node _tools/test-admin-modal.mjs <url> local 后台弹窗
node _tools/audit-mobile.mjs           49 页 × 2 视口审计
node _tools/test-diff-modal.mjs        差异弹窗 E2E
```

---

## ⚠️ 核心开发规范 (给 AI 的备忘录)

1. **命名规范**：官方英文名 **Vowmon**，图鉴英文 **Vowdex**。**「精灵」的英文统一叫 Vowmon**（数据源即数据仓库里的 `game/vow-data.json`，代码里的全局变量仍为 `allVowsData`）。禁止使用 Pokedex / Pokemon / vows 作为对外名称。
2. **代码输出格式**：所有生成的代码必须使用 ` ```text ` 代码块，**禁止使用高亮**。代码文件名写在代码块上方。严禁使用省略号。
3. **目录规范**：**先按功能模块、再按文件类型分文件夹**——前台页面按模块进 `dex/`、`records/`、`reference/`、`world/`、`battle/`、`tools/`（根目录只留 `index.html` 与 `404.html`）；**后台页面全部平铺在 `admin/` 子目录**（不再分子目录）；样式统一 `css/`、脚本统一 `js/`；`functions/` 只放 Cloudflare Pages Functions。**站点仓库不存数据**（数据在本地 `datas` / 远端 `vowmon_data`），禁止再新增 `assets/`、`pages/`、`data/` 之类的目录。
4. **性能与动效**：全站默认开启过渡动画，但必须受 `localStorage.getItem('vowmon_anim_on')` 控制。当值为 `'false'` 时，不应有任何动画。
5. **属性统一**：本家 Vowmon 属性（十八系、血脉等）的图标和颜色只在 `js/type-config.js` 维护，全局引用。**四源技能库 / 特性库是例外**：外来游戏的属性走 `js/four-source-meta.js`，按各自原生命名、配色和官方图标显示，不能强套十八系。
6. **禁止系统弹窗**：任何 `alert()` / `confirm()` / `prompt()` 都不允许出现，统一换成自定义弹窗 `VowmonDialog`（`js/dialog.js` + `css/dialog.css`，用法见 1.2）。
7. **性能红线**：所有页面都是 **Vue CDN 全量包 + HTML 内联模板（运行时编译）**，因此 **禁止使用 `v-memo`**（会在首次渲染直接抛 `Cannot read properties of undefined (reading 'memo')` 把页面炸成白屏）；要隔离重渲染就抽子组件（模板字符串写在 JS 里 + `app.component` 注册），表格类子组件直接输出完整 `<table>`，别用 `is="vue:xxx"` 塞进 `<table>`（HTML 解析会把节点提升出去）。**禁止在全屏遮罩上用 `backdrop-filter`**（列表滚动每帧重算整屏模糊，必掉帧）。详见 §3.7。

---

## 1. 目录结构

> 本节只描述 `site` 仓库内部结构；三个本地仓库的外层布局见第 0 节。远端仓库名仍是 `vowmon`，本地 checkout 目录叫 `site`。

```text
vowmon/
├── index.html                  # 首页
├── 404.html                    # 404 兜底页
├── README.md                   # 本文件（功能手册 + 开发规范）
├── AI-GUIDE.md                 # 给 AI 的总纲（速览 / 逐页手册 / 世界观 / 踩坑史）
├── .nojekyll                   # 让 GitHub Pages 跳过 Jekyll 处理
├── _headers                    # Cloudflare Pages 响应头（静态资源缓存策略）
├── _routes.json                # Cloudflare Pages：只让 /img/* 进 Functions
├── _redirects                  # 旧地址 301 跳转（2026-11-26 目录重组前的老链接）
├── manifest.webmanifest        # PWA 清单（只在前台注册 sw.js）
├── sw.js                       # PWA Service Worker
├── .github/workflows/          # push 到 main 自动部署 Cloudflare Pages
│
├── dex/                        # 精灵与图鉴数据页
│   ├── vowdex.html             # 精灵图鉴（卡片墙，搜索 + 阶数/形态/系别筛选 + 分页 30）
│   ├── vow-detail.html         # 精灵详情（?id=精灵id，浮动展示台 + 种族值 + 进化链 + 系别克制）
│   ├── list.html               # 精灵列表（表格视图，自定义列 + 排序）
│   ├── realm-dex.html          # 天地图鉴（权柄 / 遥世 / 伙伴 / 晚熟 四类定位）
│   ├── compare.html            # 精灵对比器（并排六维雷达图）
│   └── region-forms.html       # 地区形态对照（按进化链聚合、按地区并排）
│
├── records/                    # 书内档案（小说里的个体与人物）
│   ├── individuals.html        # 御兽精灵（书中个体：习性/技能熟练度/血脉/主人/经历，?id=直达）
│   ├── characters.html         # 御兽人物（书中角色：势力/头衔/联盟币/物品栏/持有精灵，?id=直达）
│   ├── timeline.html           # 故事时间线（按章节串联契约/进化/权柄事件）
│   ├── memo.html               # 每日备忘录（李德的世界频道：糊字聊天框 + 四板块 2×2 + 好友列表/私信箱）
│   └── memo-archive.html       # 世界大事年表（按精灵历翻页，四板块 × 三档，含兑现台账）
│
├── reference/                  # 资料与计算工具
│   ├── skills.html             # 技能图鉴（四组筛选，组内 OR 组间 AND）
│   ├── all-skills.html         # 四源技能库（宝可梦/洛克/奥奇/赛尔 10263 条，运行时读远端，不存本地）
│   ├── all-traits.html         # 四源特性库（2,460 条 / 5,200 条对应精灵，同样远端读取）
│   ├── skill-detail.html       # 技能详情（?id=技能id，可学精灵：自学 / 技能石）
│   ├── traits.html             # 特性大全
│   ├── natures.html            # 性格大全（25 性格 5×5 速查矩阵）
│   ├── items.html              # 物品图鉴（列表 + 详情同页，?id=物品id）
│   ├── calculator.html         # 属性克制计算器（防守面 / 进攻面 / 18×18 全表）
│   ├── coverage.html           # 打击面计算器（最多 5 属性覆盖 171 种组合）
│   ├── bloodlines.html         # 血脉图鉴（先天 / 后天四类血脉 + 四大血脉之石）
│   ├── bloodline-sim.html      # 血脉共鸣模拟器（选书内个体，读档案已记录的血脉）
│   ├── mythology.html          # 神话原型库（306 神系 / 2937 个原型；已用标记 + 详情网页资料）
│   └── mythology-tree.html     # 神话神谱（按原初 / 至高 / 自然 / 文明 / 冥界 / 英雄 / 精怪七层排序）
│
├── world/                      # 世界观页（正文全部走 lore CMS，改文案不用改代码）
│   ├── ranks.html              # 等级体系（力位权三律 + 八阶对照表）
│   ├── ranks-path.html         # 阶元路径（等级轴联动精灵八阶 / 御兽师八阶 / 权限）
│   ├── authority.html          # 权柄看板（权柄沙盘选书内个体 + 循环五步 + 三大机制）
│   ├── trainers.html           # 御兽师图鉴（三维立身 / 等级表 / 契约反噬 / 修炼三法）
│   ├── factions.html           # 势力版图（联盟制度 / 九牧地区 / 权职体系 / 三大协会 / 荒野警示）
│   └── lore.html               # 元域演化史（全站唯一深色页，传世石板 + 【X】胶囊）
│
├── battle/
│   ├── index.html              # 对战模拟器（BattleEngine 纯逻辑引擎）
│   └── rules.html              # 对战规则说明（伤害公式 / 能力阶 / 异常 / 天气场地 / 先制）
│
├── tools/
│   ├── daily-pokemon.html      # 每日精灵灵感（精灵 / 特性 / 技能三卡，五源合一，见 §10）
│   ├── consistency.html        # 设定一致性检查（只读扫描引用 / 等级 / 进化链 / 图片）
│   └── diagnostics.html        # 数据源诊断（CF / jsDelivr / raw 三线路测速 + 本机状态）
│
├── admin/                      # 后台（全部平铺在本目录，资源引用带 ../ 前缀）
│   ├── index.html              # 精灵管理 / 天地图鉴 / 同步配置（3 个 Tab，网址 /admin/）
│   ├── admin-skills.html       # 技能管理
│   ├── admin-traits.html       # 特性管理
│   ├── admin-items.html        # 物品管理
│   ├── admin-bloodline-skills.html # 血脉技能（skills 数组 + families 族群技能包）
│   ├── admin-individuals.html  # 御兽精灵档案管理（book/individuals-data.json）
│   ├── admin-characters.html   # 御兽人物档案管理（book/characters-data.json）
│   ├── admin-stages.html       # 阶段境界（自定义八阶名字/区间/颜色）
│   ├── admin-images.html       # 图片管理（仓库图片 + 精灵图片双标签）
│   ├── admin-lore.html         # 页面内容管理（可视化就地编辑 + 列表逐块编辑）
│   ├── admin-intel.html        # 情报台（故事日 / 四板块 / 信源对战日期 / 私信 / 草稿与同步）
│   ├── admin-audit.html        # 操作审计（保存/同步/拉取日志 + 快照恢复）
│   └── sidebar.js              # 后台侧栏内容唯一来源
│
├── css/                        # 所有样式
│   ├── style.css               # 前台统一样式
│   ├── navbar.css              # 全站导航栏样式（唯一来源）
│   ├── common-ui.css           # 通用组件样式（弹窗、表单、选择器）
│   ├── dialog.css              # 自定义弹窗 / 轻提示样式（配套 js/dialog.js）
│   ├── diff-modal.css          # 同步差异预览弹窗样式（配套 js/diff-modal.js）
│   ├── intel.css               # 情报系统样式（世界频道糊字 / 板块卡 / 私信线程 / 年表）
│   ├── type-filter.css         # 折叠式系别筛选（图鉴 / 列表 / 技能 / 特性四页共用）
│   ├── global-search.css       # Ctrl/⌘+K 全站搜索面板样式
│   ├── admin.css               # 后台布局样式
│   └── responsive.css          # 全站移动端适配（必须最后引入，唯一来源）
│
├── js/                         # 所有脚本（全清单见 §6 对照表与 AI-GUIDE §6）
│   ├── data-loader.js          # 数据加载器（唯一取数入口，见 §2）
│   ├── site-config.js          # imgCdnBase / dataCdnBase / imgVer
│   ├── navbar.js               # 全站导航内容与交互（唯一来源）
│   ├── type-config.js          # 本家十八系属性配置（名称 / 图标 / 颜色）
│   ├── four-source-meta.js     # 四源外来属性元数据（宝可梦/洛克/奥奇/赛尔原生命名、配色、图标）
│   ├── type-chart.js           # 18×18 属性克制表 + 组合倍率
│   ├── category-config.js      # 技能分类配置（物理 / 特殊 / 变化）
│   ├── tag-config.js           # 技能标签配置（内置 23 个 + hash 兜底）
│   ├── item-config.js          # 物品配置（大类 / 分组 / 细分类 / 货币）
│   ├── stage-config.js         # 阶段境界（StageConfig.bands / stageName / stageColor）
│   ├── authority-config.js     # 权柄看板 / 阶元路径规则
│   ├── bloodline-config.js     # 血脉共鸣规则
│   ├── battle-engine.js        # 对战引擎纯逻辑（rng 注入可测）
│   ├── consistency-check.js    # 一致性检查纯逻辑（可在 Node 跑）
│   ├── vowmon-utils.js         # 前台数据规整（normalizeAll / total）
│   ├── github-api.js           # GitHub API 封装（含 1000 条上限兜底）
│   ├── image-utils.js          # 图片上传前处理：压缩 / 等比缩放 / PNG + WebP
│   ├── dialog.js               # 自定义弹窗 + 轻提示（替代 alert/confirm）
│   ├── diff-modal.js           # 同步差异预览（VowmonDiff.review）
│   ├── common-ui.js            # 后台通用 UI + 应用 .no-anim
│   ├── lore-apply.js           # 用 book/lore-data.json 覆盖 [data-lore] 元素
│   ├── global-search.js        # Ctrl/⌘+K 全站搜索面板
│   ├── audit-log.js            # 后台操作审计
│   ├── card-export.js          # 精灵 / 个体 / 人物 / 物品渲染成 TCG 卡 PNG
│   ├── vow-select.js           # 自绘下拉组件（选项多/要搜索时用它；简单筛选可用原生 select 但必须有样式）
│   ├── vow-textarea.js         # 长文本编辑器组件
│   ├── vow-tip.js              # 即时 tooltip（替代原生 title）
│   ├── intel-core.js           # 情报系统纯逻辑（精灵历换算 / 在线与档位推导 / 板块口径 / 头像回退）
│   ├── intel-data.js           # 情报系统取数（按月文件、草稿预览、最近有记录的一天）
│   ├── myth-data-loader.js     # 神话原型远端加载器（CF → jsDelivr → raw 三路兜底）
│   ├── myth-usage.js          # 神话原型使用记录：读取精灵 / 人物「神话-名字」origin，标记已用
│   ├── myth-tree-meta.js       # 神话神谱七层定义、主神校订与创世档案
│   ├── myth-tree.js            # 神话神谱页逻辑
│   └── admin*.js               # 各后台页逻辑（admin / admin-skills / … 共 12 个）
│
├── functions/                  # Cloudflare Pages Functions
│   ├── data/[[path]].js        # /data/* 反代 vowmon_data 的 JSON（缓存 60s）
│   └── img/[[path]].js         # /img/*  反代 vowmon_imgs 的图片（优先 WebP，缓存 7 天）
│
└── _tools/                     # 本地测试脚本 + 外部参考数据生成器（见 §9 / §10）
```

**引用路径举例**（根目录页面（`index.html` / `404.html`）用裸前缀，子目录页面（`dex/`、`reference/`、`world/`、`records/`、`battle/`、`tools/`）统一加 `../`，后台页面在 `admin/` 里同样加 `../` 前缀）：

```text

<link rel="stylesheet" href="css/style.css">
<link rel="stylesheet" href="css/navbar.css">
<script src="js/navbar.js" defer></script>
<script src="js/type-config.js"></script>
<script src="js/category-config.js"></script>
<script src="js/tag-config.js"></script>
<script src="js/data-loader.js"></script>


<link rel="stylesheet" href="../css/style.css">
<link rel="stylesheet" href="../css/navbar.css">
<script src="../js/navbar.js" defer></script>
<script src="../js/data-loader.js"></script>


<link rel="stylesheet" href="../css/admin.css">
<script src="../js/data-loader.js"></script>

```

> 新增前台页面按模块放进 `dex/` / `records/` / `reference/` / `world/` / `battle/` / `tools/`（根目录只留首页与 404），新增后台页面直接平铺进 `admin/`（不再建子目录）；新增的 css 放 `css/`，js 放 `js/`。**数据不要放进来**——需要数据就在页面里用 `VowmonData.ready([...])` 拉取。

---

## 1.05 功能与分类说明（面向使用者）

本节用大白话说明这个站点每一页是干什么的、数据里那些分类分别代表什么，方便维护数据和写文案时对齐口径。

### 1.05.1 前台页面（给访客看的）

- **首页 index.html**：站点门面。一张 Hero 横幅介绍「Vowmon Wiki」，下面两张入口卡片分别导向「查阅图鉴」和「研究工具」。
- **精灵图鉴 dex/vowdex.html**：以卡片墙的形式展示所有精灵，每张卡片有立绘、编号、名字、属性图标和六维能力。**点击卡片跳 `dex/vow-detail.html?id={精灵id}` 查看详情**。适合快速浏览、按形态翻页。支持：
  - 按名称 / 编号搜索；
  - 按「精灵阶数」「精灵形态」「属性」多选筛选（同组可多选，不同组同时满足）；
  - 分页浏览，顶部实时显示「共 X 种形态」。
  - **异色悬停**：没有异色图的卡片，鼠标悬停是原来的「上浮 + 图片放大」动效；有异色图的卡片，悬停时**不再放大**，而是淡入异色立绘。一只精灵有多张异色图时，持续悬停会按 #1 → #2 → … 顺序轮播（关掉动画开关后只固定显示第一张）。异色图加载失败会自动隐藏，不会盖成破图。
- **精灵列表 dex/list.html**：和图鉴同源数据，但换成**表格**呈现，适合查询和对比。支持自定义「显示哪些列」、按列排序、与图鉴类似的多条件筛选。精灵名称列居中显示；「属性」列用**胶囊**展示，胶囊里是「属性图标 + 属性名称」（颜色取自 `js/type-config.js`）。
- **技能图鉴 reference/skills.html**：表格展示全部技能，列依次为技能名称 / 技能属性 / 技能类型 / 能耗 / 威力 / 技能效果（**表格不显示标签列**，标签只用于筛选）。属性 / 分类用「图标 + 文字」的小胶囊呈现。顶部是筛选面板：
  - 搜索框：可搜技能名称、效果文案、标签名；聚焦有高亮描边，输入后出现一键清空按钮。
  - 四组筛选：**技能类型**（物理 / 特殊 / 变化）、**能耗**、**技能标签**、**技能系别**（属性）。每组选项都带数量角标；组内多选取并集（OR），组间同时满足（AND）。
  - 能耗与系别的可选项从现有数据自动派生——新增技能用了新能耗 / 新属性，筛选按钮会自动出现，无需改代码。**技能标签只显示数据中实际用到的**（按使用次数降序），后台给技能设置了几个标签就出现几个，不会列出 `tag-config.js` 里全部预定义标签。
  - 表头可点击排序：点击「技能名称 / 技能属性 / 技能类型 / 能耗 / 威力」按该列排列（能耗、威力按数值大小，属性按图鉴顺序，名称按拼音），再点切降序，第三次恢复原序，箭头指示当前方向。
  - 顶部实时显示「共 X 条」结果数，可一键「清空筛选」。
  - **技能名可点击**：点技能名跳到 `reference/skill-detail.html?id={技能id}`。
- **技能详情 reference/skill-detail.html**（布局参照洛克王国 wiki，`?id={技能id}`，兼容旧写法 `?name={技能名}`）：
  - **左列**：技能图标块（类型色渐变 + 分类图标）、名称、属性 / 分类 / 标签胶囊、技能效果、威力 / 耗能，以及「学习方式统计」卡（自学 N 只 / 技能石 N 只）；
  - **右列**：可学精灵网格，带「全部 / 自学 / 技能石」筛选 Tab（含数量）、名称 / 编号搜索、每页 35 只分页；
  - **卡片**：`NO.编号` + 学习方式角标（✦自学 / 💎技能石）+ 立绘 + 名字 + 形态 + 属性图标，点击跳 `dex/vow-detail.html?id={精灵id}`；
  - 技能不存在或链接失效有兜底提示，不会白屏。
- **精灵详情 dex/vow-detail.html**（布局参照洛克王国 wiki，`?id={精灵id}`）：
  - **左列**：展示台（背景渐变取主属性色，两层白色圆点纹样缓慢流动；精灵立绘上下浅浮动 + 地面影子同步缩放，只动 transform，GPU 合成保证流畅）+ 普通 / 异色切换（有异色图时显示）+ 图鉴记载卡；
  - **右列**：种族资质卡（六维彩色进度条 + 总和徽章）、资料卡（阶数 / 形态 / 身高 / 体重 / 蛋组 / 可骑乘；origin 显示为「原型参照（仅助记，非世界设定）」）、特性卡（普通 / 第二 / 隐藏特性分组）、进化链卡（点击节点跳转对应详情页）、系别克制卡（本系进攻 18 系倍率分组 + 承受攻击双系合成倍率，含 ×4 / ×0.25）；
  - **顶部**：左「图鉴总览」返回按钮 + 右侧上 / 下一只精灵芯片（按编号排序，带迷你头像）；
  - **入口**：dex/vowdex.html 图鉴卡片点击、reference/skill-detail.html 可学精灵卡片点击；
  - **动效开关**：浮动、流动背景全部跟随 `vowmon_anim_on`，关 = 完全静止（body 加 `.no-anim`）；其他标签页切换开关时本页实时响应（监听 `vowmon:anim-changed`）。
- **书内档案（御兽精灵 records/individuals.html / 御兽人物 records/characters.html）**：存放小说里的精灵**个体**与**人物**，和精灵图鉴（种族百科）相互独立，通过编号/ID 互相引用：
  - **御兽精灵**：昵称、性别、种族（引用图鉴编号，自动带出立绘/属性）、性格、特性（引用特性库）、技能+熟练度（入门/熟练/专精[皆传：迅疾/刚猛]/完美）、血脉（异变/黑暗/光明/属性+血脉技能）、等级与阶段（**阶段由等级自动推导**，取 `game/stages-data.json`：初灵1-15 / 升灵16-35 / 族尊36-50 / 基座51-60 / 灵相61-70 / 律冠71-89 / 元灵90-99 / 元100）、主人（引用人物 id）、携带道具、经历；
  - **御兽人物**：姓名、头衔/称号、所属势力、存款（联盟币）、物品栏、持有精灵（引用御兽精灵 id）、人物简介；
  - 列表页支持按主人 / 阶段 / 血脉 / 势力筛选与关键词搜索；详情页 `?id=` 直达，人物与精灵双向跳转，种族可跳 `dex/vow-detail.html`；
  - 后台对应 `admin/admin-individuals.html` / `admin/admin-characters.html`，数据文件 `book/individuals-data.json` / `book/characters-data.json`。
- **势力版图 world/factions.html**：世界观设定页（联盟制度 / 九牧地区·九牧联盟 / 权职体系：盟主、戎枢、大冠、太宰、首座、大君与古今叫法对照 / 三大协会 / 荒野警示），已纳入页面内容 CMS（book/lore-data.json 中的 `factions.*` 文本块）。
- **特性大全 reference/traits.html**：表格展示全部特性（ abilities ）。支持搜索与按关联属性筛选，并列出每个特性「拥有该特性的精灵」。
- **性格大全 reference/natures.html**（布局参照洛克王国 wiki，数据采用宝可梦 25 性格，仅保留能力修正部分）：
  - 性格影响能力值：一项 **+10%**、另一项 **-10%**；另有 5 种中性性格（勤奋 / 坦率 / 害羞 / 浮躁 / 认真）无任何修正。
  - **性格速查表**：横轴「降低的能力」× 纵轴「提高的能力」的 5×5 矩阵，交叉格显示对应性格，点击可定位到卡片；下方列出 5 种中性性格。
  - **性格卡片**：每张显示中文 / 日文 / 英文名、能力修正（如「攻击 +10% / 特攻 -10%」）。
  - 筛选：按「提高的能力 / 降低的能力」多选，以及按名称（中 / 日 / 英）搜索。
  - 数据唯一来源是 `vowmon_data/game/natures-data.json`（`natures` → `allNaturesData`、`stats` → `natureStats` 能力配色），为只读数据，不由后台同步覆盖。
- **物品图鉴 reference/items.html**：物品的浏览与详情页，列表 / 详情是同一个页面（`reference/items.html?id=i001` 直达某件物品，前进后退可用）：
  - **列表**：顶部大标题 + 「已筛 / 当前大类总数」计数；搜索（名称、描述、获取方式、分组都会命中）；分组胶囊筛选（只显示数据里实际有物品的分组，带数量角标）；`默认 / 名称 / 分组` 三种排序。
  - **大类 Tab**：数据里出现两个及以上的「物品 / 精灵果实 / 精灵蛋」时才显示，只有一个大类时自动隐藏。
  - **卡片**：左侧是图标（有图片用图片，没有则用图标字体 + 主题色），右侧是名称与两行描述，整卡可点。
  - **详情**：面包屑（← 物品图鉴 / 分组）→ 大标题 → 详情卡（左大图标，右侧从上到下为「细分类 → 描述 → 分割线 → 获取方式（可多条，带定位点小图标）」）→ **继续看看**（同分组的其它物品优先，最多 4 条）。
- **属性克制计算器 reference/calculator.html**：查属性相克的工具。分「防守面」（某属性的精灵怕什么、抗什么）和「进攻面」（某属性的技能打谁翻倍、打谁减半），底部可展开 **18×18 完整克制表**。
- **元域演化史 world/lore.html**（导航「图鉴 → 世界观 → 元域演化史」）：世界观史诗阅读页，**纯静态、不拉数据**。深色星空卷轴风格（CSS 渐变星点，无背景图、无循环动画），正文按「传世石板」分章呈现（创世录四章 + 终章）。约定：
  - 正文里的 `【X】` 关键词由页面脚本自动渲染成胶囊：十八属性（含简称 `岩`→岩石、`地`→地面，颜色/图标取自 `js/type-config.js`）用属性色 pill；概念词（元 / 元域 / 力 / 位 / 权 / 蛇）用紫金「神秘」pill。**以后往正文里加新 `【属性】` 无需改代码**，加新概念词要在页面脚本 `metaWords` 里补。
  - 「隐藏石板」章节默认模糊锁定，点「触摸石板」解锁（纯 CSS blur 过渡）。
  - 章节卡片滚动进入视口时淡入（IntersectionObserver），受 `vowmon_anim_on` 控制：关闭时直接全部显示，不留 opacity:0。
  - 该页是全站唯一的深色底页面，是有意为之（史诗氛围），不算风格破坏；新增世界观类页面可沿用这套模板结构。
- **打击面计算器 reference/coverage.html**：组队/配招研究工具。最多选 5 个技能属性，统计这套组合能覆盖 18 单系 + 153 双系共 **171 种属性组合**中的多少种，并分档报告（4 倍克制 / 2 倍克制 / 免疫 / 双重抵抗 / 抵抗）。

**2026-11-25 之后新增的前台页面**（上面的条目是早期页面，下面这批是后续陆续加的，详细说明见 AI-GUIDE §4）：

- **天地图鉴 dex/realm-dex.html**：按 `realmTags` 分四类定位（权柄 / 遥世 / 伙伴 / 晚熟）浏览图鉴，四类的中文名与说明来自 `game/realm-data.json`（后台「天地图鉴」Tab 可改）。
- **神话原型库 reference/mythology.html**：306 神系 / 2937 个原型的索引与再创作页。支持区域 / 神系 / 关键词 / **使用状态（全部 / 未用 / 已用）** 四组筛选；卡片上的「已用」徽标与详情里的「已用于」面板，来自精灵 `origin`、人物 `origin` / `原型` / 自定义属性中名为「原型」的字段，写法为 `神话-宙斯`、`神话-希腊神话-宙斯` 等。打开详情时实时调取中文维基百科：先按词条名精确取，没有再搜索；中文没有则回退英文维基，最多 1200 字摘录，自动分段并保留原文链接。网页结果只缓存在当前页面，不写入数据仓库。神系筛选仍使用自绘 `vow-select`，不换回原生 `<select>`。神话数据运行时从远端 `reference/myth-data.json` 读取（`js/myth-data-loader.js`，CF → jsDelivr → raw），仓库不保存 16 个本地 myth JS。
- **精灵对比 dex/compare.html**：任选两只精灵并排对比六维雷达图、总和、属性、身高体重。
- **地区形态对照 dex/region-forms.html**：按进化链 / 物种聚合，再按 `region` 筛选并排看不同地区形态。
- **故事时间线 records/timeline.html**：把个体与人物档案里的 `milestones` 按章节串成时间线，支持按事件分类筛选。
- **权柄看板 world/authority.html**：力位权三律 + 权柄沙盘（**选择源是书内个体**，图鉴只提供种族图/名）+ 权柄循环五步 + 三大机制 + 书内纪事（从里程碑文案按关键词筛出权柄事件）。
- **阶元路径 world/ranks-path.html**：一条等级轴联动「精灵八阶 / 御兽师八阶 / 掌权权限 / 联盟名号」，数据取 `game/stages-data.json` + `authority-config.js`。
- **血脉共鸣模拟器 reference/bloodline-sim.html**：选书内个体（默认读档案里已记录的血脉），演示「血脉之石 → 共鸣 → 形态/技能变化」，同时强调**血脉不渡克制**。
- **对战模拟器 battle/index.html + battle/rules.html**：双精灵对战，引擎在 `js/battle-engine.js`（宝可梦官方伤害公式 + ±6 能力阶 + 6 种异常 + 天气/场地/先制），机制由技能效果文案关键词解析；`rules.html` 是图文说明。
- **设定一致性检查 tools/consistency.html**：只读扫描等级↔阶元、进化链 taxonomy、引用完整性、图片缺失、region 冲突、血脉技能、重复 ID，结果分 error / warn / info 三档。
- **数据源诊断 tools/diagnostics.html**：CF 反代 / jsDelivr / raw 三线路测速，外加本机镜像、脏标记、动画开关、SW 注册状态。
- **四源技能库 reference/all-skills.html**：宝可梦 / 洛克王国 / 奥奇传说 / 赛尔号四源技能总表，共 **10,263 条**（pk 920 / rk 586 / aq 2757 / se 6000），覆盖 **58,070 条**「技能—精灵」对应关系。按来源、技能类别筛选，支持技能名 / 效果 / 原生属性 / 精灵名搜索与表头排序，每页 50 条；详情弹窗显示完整效果和全部对应精灵，点精灵名可反查它会的技能。**属性按各游戏原生体系显示**：宝可梦沿用十八系；洛克改用「普通 / 地 / 翼 / 幻 / 机械 / 武 / 萌 / 幽 / 光」并显示官方属性图标；赛尔号把「光飞行系」这类复合属性拆成多个原子胶囊；奥奇没有元素属性则显示「—」，类别列保留普通技 / 超杀技。洛克技能的类别、效果、威力、能耗已从 Biligame 技能表补齐（579 / 586 条有官方效果，7 条在 Biligame 当前技能表未收录），类别列保留原生物攻 / 魔攻 / 防御 / 状态。手机端不再横向拖表格，改为大字号卡片列表。数据只在运行时从 `data/reference/inspiration-skills.json` 远端读取（CF → jsDelivr → raw 三路兜底），**页面和仓库都不保存技能 JSON**；导航入口在「工具 → 查询与计算 → 四源技能库」。
- **四源特性库 reference/all-traits.html**：四源特性总表 **2,460 条**（pk 284 / rk 224 / aq 9 / se 1943），覆盖 **5,200 条**「特性—精灵」对应关系；支持特性名 / 效果 / 精灵名搜索、来源筛选、名称 / 来源 / 精灵数排序、50 条分页。详情弹窗显示特性图标（赛尔魂印取官方图）、完整效果、隐藏特性标记数和全部对应精灵，点精灵名反查它还拥有哪些特性；手机端同样改为卡片列表。数据只从 `data/reference/inspiration-abilities.json` 远端读取，仓库不落副本；导航入口在「工具 → 查询与计算 → 四源特性库」。
- **每日精灵灵感 tools/daily-pokemon.html**：全站最重的一页——每日精灵卡 / 每日特性卡 / 每日技能卡三卡，五源（宝可梦 1025 / 洛克 644 / 奥奇 1606 / 赛尔 4978 / 神话原型 2937）合一随机池，另配特性库 2460 条、技能库 10263 条。不走 data-loader，直接 fetch 七个参考 JSON（含 `reference/myth-data.json`），细节见 §10 与 AI-GUIDE §10。
- **情报台专用手册 [INTEL-README.md](INTEL-README.md)**：给任何 AI / 接手者看的设定、数据结构、生成流程、新建人物 / 精灵与内容灵感；只动数据，不动代码。
- **每日备忘录 records/memo.html**：小说《御兽：只有我能看到世界频道？》的情报系统前台。左侧「世界频道」是全图生灵的言语/心声流，**故意糊成一片**（主角李德精神力不够，读不清）；右侧是频道自带的四个固定板块（今日吃瓜 / 每日大赛 / 宝藏资源 / 调教手册，不是李德自己选的），每板块三条【榜首】（全图）/【大爆】（地区）/【热门】（身边），每天 23:50 更新；下半分「好友列表 / 私信箱」两个页签：好友列表只列还在线的人，每人一个**热度火花**（🔥+数字，正经对战一次 +1、永久叠加；七天不交手火苗熄灭，数字保留），点人看线程；私信箱把所有好友发来的消息按日期倒序汇总，点哪条就切到那个人的线程。私信里每条都写明年月日（不写时），跨天有日期分隔。**没有头像的人不拿首字母冒充头像**：灰色人形占位，看起来就是"没设头像"；「头像」开关关掉时全部回到这个占位。输入框永远是灰的。四板块各用一套底色区分，四块默认全部可见（调教手册不再需要先契约精灵才解锁）。日期按故事日走（默认最新，可前后翻 / 跳转），支持 `?date=` 与 `?preview=1`（读本机草稿）。
- **世界大事年表 records/memo-archive.html**：把每天的四板块 × 三档钉成台账。逐日视图可翻页、按板块 / 档位 / 关键词筛选（都是可点的胶囊按钮），可开「只看榜首」「兑现台账」（未用 / 已用 / 作废 + 备注）；总览按月折叠，一天一张小卡，可点回逐日。跨日重复句会标「重」。


### 1.05.2 后台页面（维护数据用的）

> 四个数据编辑弹窗（精灵 / 技能 / 特性 / 物品）末尾都有一个 **「原型」** 输入框，用来写「取材自哪里」，自由文本、**默认留空**，不填不影响任何功能。

- **index.html（网址 `/admin/`）**：**三个 Tab**——精灵管理（`?tab=sprites`，默认）/ 天地图鉴（`?tab=realm`）/ 同步配置（`?tab=settings`）。增删改精灵、维护天地图鉴四类定位、配置「显示列」、一键同步数据到 GitHub。
  - **上传即压缩 + 自动命名**：本地选图后先经 `js/image-utils.js` 处理——等比缩放（最长边不超过「同步配置 → 上传压缩尺寸」，默认 512，可选 256 / 512 / 768 / 1024），统一转成 **PNG**（保留透明底），小图不放大、不裁切（非正方形补透明边）。文件名强制按编号生成：主图 `sprites/{编号}.png`，异色 `sprites/{编号}_s.png`、`_s2`、`_s3`…；原文件名与后缀一概忽略。保存时若改过编号，会把本次上传的图按新编号重传并删掉旧文件（仅限本次会话上传过的图，手填路径/刷新过页面则保持原路径）。
  - **异色图片**：表单里「精灵图片」下方多一个「异色图片」区块，可**多张**维护。支持一次选多个文件上传（串行上传），也支持手填外链 / 路径后点「添加」；缩略图按 #1、#2… 排序，可单张移除。异色图存在精灵对象的 `shiny` 数组里，**不占编号、不生成独立条目**，后台列表也不额外显示。
  - **特性槽位**：一只精灵可填「特性 1 / 特性 2（多特性随机）/ 隐藏特性」，每个都有独立的效果说明框，不填即为空。
  - **进化链**：表单里有「进化自 / 进化为」两个多选（一阶 → 二阶 → 三阶）。保存时会**双向自动补链**——A 填了「进化为 B」，B 的「进化自」自动出现 A，反之亦然；存的是精灵 `id`（旧数据里的单个 id 字符串会自动转成数组）。
  - **编号规则**：新建时默认编号 = 现有编号里的**最大数字 + 1**，但允许任意跳号（比如 001–009 之后直接填 401，下一个默认就是 402，中间空号不会自动补）。只做唯一性校验，不要求连续。
- **admin/admin-skills.html**：技能管理。增删改技能（属性单选胶囊、分类下拉、标签选择器）、配置「显示列」（含「标签」列）、一键同步。
  - **可学精灵选择器**：编辑弹窗里可勾选「能学会这个技能的精灵」。工具栏是「搜索框（名称 / 编号）+ 全选 / 取消全选」，下面一排属性胶囊做筛选，再下面是可滚动的勾选网格（上千只精灵也不会卡）。已选数量实时显示。
  - **学习方式（自学 / 技能石）**：勾选后默认归**自学**（`learners[]`，自我觉醒领悟）；已勾选的行右侧有「自 / 石」小按钮可一键切换成**技能石**（`stoneLearners[]`，必须靠技能石学会）。全选只加入自学，取消全选两组一起清。表格「可学精灵」列显示总数 + 💎 石学数量徽标。
  - **标签选择器**：不再平铺全部标签，而是「已选胶囊 + 搜索框 + 候选下拉」。输入关键字搜索标签并点选；搜不到时可按回车 / 点「新建」直接创建自定义标签；每个候选标签右侧的垃圾桶图标可删除该标签（会同时从所有技能中移除）。标签库变动会即时持久化。
- **admin/admin-traits.html**：特性管理。增删改特性、配置「显示列」、一键同步。
  - **拥有精灵（芯片式）**：选精灵弹窗里勾选后，以芯片形式列在表单中，每片可切「普通 / 隐藏」（★）。普通存 `pokemons[]`、隐藏存 `hiddenPokemons[]`。
  - **与精灵库双向互通**：特性管理里选精灵 → 保存时反向写入该精灵的 `ability2` / `hiddenAbility`；精灵管理里改特性 → 保存时反向写入特性库的 `pokemons` / `hiddenPokemons`。两边读写同一份数据，不会各说各话。
- **admin/admin-items.html**：物品管理。表格展示图标 / 名称 / 类型 / 分组 / 获取方式 / 描述，支持「显示列」（状态存在 `localStorage['vowmon_items_visible_cols']`）、增删改、一键同步 `game/items-data.json`（类别/分组/细分类/货币/物品五段一起推）。
  - 表单字段：名称、类型（大类 Tab）、分组（筛选胶囊）、细分类、图标（图片 / 图标字体 + 主题色二选一）、描述、获取方式（**一行一条**，保存时拆成数组）。
  - 图标上传走和精灵图一致的压缩流程（`js/image-utils.js`），存为 `items/{id}.png`；不传图片就用图标字体，`颜色` 决定图标颜色。
  - 名称会做重复校验；新建时 id 自动生成为 `i001`、`i002`…，仅用于深链和图标命名，不在前台显示。
- **admin/admin-bloodline-skills.html**：血脉技能管理。`skills` 数组（每个属性一技，如「本心一击」）+ `families` 族群技能包（map 段，键为族群名）两段一起 diff / 同步；个体的 `bloodlineSkill` 从这里选。
- **admin/admin-individuals.html**：御兽精灵档案管理。昵称选填（空则回退种族名）、种族 / 主人引用、技能只存 `name + level`（**不存皆传模式**）、熟练度四档、血脉（类型 + 血脉技能 + 血脉属性）、等级（阶段由 `StageConfig` 推导）、携带道具、经历、里程碑；支持自定义属性（`fieldTemplates`）。
- **admin/admin-characters.html**：御兽人物档案管理。姓名 / 头衔 / 势力 / 联盟币 / 物品栏 / 持有精灵（`vowIds` 引用个体）/ 简介等扩展字段，与个体双向跳转。
- **admin/admin-stages.html**：阶段境界管理。自定义八阶的个数、名字、区间、颜色（`max = null` 表示不封顶），带重叠 / 空洞校验、上下移、恢复默认；存 `game/stages-data.json`。
- **admin/admin-images.html**：图片管理。双标签设计——「仓库图片」扫描并管理所有图片仓库里的图（异色图会计入使用方，标注为「某某（异色）」，不会误报成未使用）；「精灵图片」核对每只精灵的图片是否真实存在，卡片标题上会带「异色 ×N」角标，支持上传 / 删除 / 绑定到精灵。两个网格都按 60 条/页分页渲染。
- **admin/admin-lore.html**：页面内容管理，**双模式**（右上角切换，默认可视化），世界观五页（ranks / bloodlines / trainers / factions / lore）的正文文本块都在这里编辑：
  - **可视化模式（所见即所得，默认）**：iframe 直接渲染真实前台页（五个页签切换），悬停任意文本块显示蓝色虚线框，**点击即就地编辑**（contenteditable），顶部浮条「保存 / 取消」，`Esc` 取消、`Ctrl+Enter` 保存；「保存」= `VowmonStore.save('lore', …)` 写镜像 + iframe 自动重载（保留滚动位置），前台立即生效；
  - **列表模式**：左侧按页签列出文本块（带中文标签与键名），右侧 textarea 编辑 + 实时预览；支持按标题 / 内容 / 键名搜索；适合批量调整 / 查找替换；
  - 「一键同步」= 推 `book/lore-data.json` 到数据仓库（其他设备 / 协作者可见）；「从仓库拉取」覆盖本机草稿；两种模式共用同一份数据；
  - 文本里可用 `<b>加粗</b>`、`<br/>` 换行、`<i class="fa-…"></i>` 图标；元域演化史里的【属性】关键词在替换后会自动重新渲染成属性胶囊（监听 `vowmon:lore-applied`）；
  - **可编辑范围**：五页正文里带 `data-lore="页.序"` 键的元素——段落、表格单元格、列表、**各级标题（h1-h4）**、机制卡 / 提示框 / 血脉行、banner 标语、数值等基本全覆盖；图标、装饰序号（壹贰 / 英文饰条）不可编辑；`js/lore-apply.js` 用 JSON 里的 html 覆盖其内容，数据加载失败时保留 HTML 内置文本兜底，页面永远不会白屏；
  - **改页面结构必须重跑 `_tools/lore_gen.py`**（需要 `pip install beautifulsoup4`）：默认 **extend 合并模式**——已有 `data-lore` 的元素保持旧键不动（内容以现有 JSON 为准），只给新出现的元素续号新键，**不会错位**；`--fresh` 才全量重编号（慎用）。脚本会自动清理嵌套标记（内层块会被外层块整体覆盖导致编辑丢失）。
  - 实现要点：可视化模式由 `js/admin-lore.js` 给 iframe 文档注入样式 + 捕获阶段拦截点击（链接 / 按钮不跳转；`.vw-edit-bar` 浮条内部和 lore 页「触摸石板」按钮放行）。
- **admin/admin-intel.html**：情报台（情报系统唯一录入入口，前台只读）。五段：
  - **故事日**：故事起点（默认精灵历 2333-03-01）、当前故事日；可「推进 / 退回一天」。前台所有倒计时、在线状态都按这个日期现算，与浏览器真实时间无关；
  - **四板块**：按日期编辑四板块 × 三档（榜首 / 大爆 / 热门），每条带兑现状态（未用 / 已用 / 作废）与台账备注；支持「复制前一天」「清空当天」，重复句当场提示；
  - **信源**：打过的人 / 精灵，填名字、ID、头衔、立绘、对战日期（可增删多个日期）、免打扰。**顶部搜索框可按名字/ID/头衔过滤，信源多了也不乱**；**可以直接从「御兽人物」「御兽精灵」档案里挑**（顶部「从御兽人物选 / 从御兽精灵选」，或每张卡右上「换人」）：选中后自动填名字、ID、头衔、种族与立绘；找不到想要的再点「空白新增」手填。在线 / 剩余天数 / 档位由 `IntelState` 从日期现算，本页只显示结果；删掉一个信源时，他的全部私信（含历史月份）会一起删除；
  - **私信**：可搜索信源再选人 + 日期 + 时段 + 一句话，一天最多三条；列出该人全部消息（跨月合并），可逐条删除；
  - **数据与备份**：编辑自动存草稿（`localStorage['vowmon_intel_draft']`，不进仓库），可保存 / 丢弃 / 导出 / 导入 JSON；「一键同步」把 `intel/story.json`、`intel/sources.json` 与当月 `intel/boards/年-月.json` / `intel/dm/年-月.json` 逐文件走差异预览后推到 `vowmon_data`；「从仓库拉取」反向。改完点右上「预览」会新开前台并带 `?preview=1` 读本机草稿，**不等同步就能看效果**。
  - **版面**：顶部 4 个统计块（故事日 / 信源与在线 / 已录月份 / 草稿状态），下面按「故事日 → 四板块 → 信源 → 私信 → 数据与备份」卡片式分区，顶部胶囊导航可直接跳段；底栏常驻保存 / 预览 / 同步。
- **admin/admin-audit.html**：操作审计。保存 / 同步 / 拉取自动埋点（`js/audit-log.js`，挂在 `VowmonStore`），可导出 JSON、恢复镜像快照、清空；排查"改了又变回去"时先看这里的快照。

### 1.05.3 数据里的分类口径

维护数据时请沿用以下取值，不要自造新叫法：

- **属性（type）**：共 18 种——一般、格斗、飞行、毒、地面、岩石、虫、幽灵、钢、火、水、草、电、超能力、冰、龙、恶、妖精。图标、颜色只在 `js/type-config.js` 维护；相克关系只在 `js/type-chart.js` 维护。
- **技能分类（category）**：只有三类，取值为 **物理 / 特殊 / 变化**（旧数据里的「物攻 / 魔攻 / 防御 / 状态」在前后端加载时会自动映射成这三类）。每类都有专属图标，取自 `js/category-config.js`：物理是橙红放射星芒、特殊是蓝色同心圆、变化是灰色阴阳图（对应官方 Physical / Special / Status 的观感）。
  - 物理：靠身板打的招式，吃「攻击 / 防御」能力值；
  - 特殊：靠能量打的招式，吃「特攻 / 特防」能力值；
  - 变化：不直接造成伤害，用于回血、增益、削弱、施加异常等，`power` 通常填 0。
- **技能标签（tags）**：字符串数组，可多选，描述技能的效果特征（如 `回血` / `先手` / `灼伤`）。没有标签就填 `[]`。标签库由内置标签（`js/tag-config.js` 的 `BUILTIN_TAG_DATA`，23 个）+ 后台新建的自定义标签组成，完整库持久化在 `localStorage['vowmon_tags_library']`，前后台同源共享；后台「技能管理」可搜索 / 新建 / 删除标签。**前后台加载技能时都会保留所有字符串标签，不再按内置列表过滤**——所以自定义标签不会被清掉。若访客浏览器没有该 localStorage（如公网部署），未知标签会按名称 hash 生成稳定的图标与配色（`getTagInfo` / `autoTagStyle`），展示与筛选均正常。
- **精灵阶数（stage）**：一阶 / 二阶 / 三阶，对应进化阶段。
- **精灵形态（form）**：主形态 / 地区形态 / 首领形态。
- **精灵评级（rank）**：如初灵、升灵、族尊等设定内分级。
- **技能学习方式（learners / stoneLearners）**：两个**精灵名字符串数组**，都为空表示「暂无精灵可学」，`learners` 里的键缺省时按 `[]` 处理。
  - `learners[]`：**自学领悟**——精灵自我觉醒 / 升级就能学会；
  - `stoneLearners[]`：**技能石学习**——必须靠技能石才能学会，不能自学；
  - 同一个精灵名不要同时出现在两个数组里（后台切换「自 / 石」时会自动从另一组移除）。前台 `reference/skill-detail.html` 的「全部 / 自学 / 技能石」就是按这两个数组拆的。
- **原型（origin）**：精灵 / 技能 / 特性 / 物品都支持这个字段，**自由文本、默认空字符串 `''`**，用来记录「取材自哪里」（参考了哪部作品、哪个神话生物、哪个现实物品…）。只在后台录入与保存，不参与任何筛选和校验；旧数据没有这个字段时加载会补成 `''`。修改入口都在各编辑弹窗里，标签文字统一为「原型 · 取材自哪里，可留空」。
- **特性（ability / trait）**：特性库用 `pokemons[]`（普通特性拥有者）+ `hiddenPokemons[]`（隐藏特性拥有者）反查「哪些精灵拥有它」。精灵侧对应 `ability` / `abilityEffect`（特性 1）、`ability2` / `ability2Effect`（特性 2，多特性随机）、`hiddenAbility` / `hiddenAbilityEffect`（隐藏特性）。**两边保存时会自动双向同步**；旧数据缺 `hiddenPokemons` 会在加载时统一补成 `[]`，手改数据也请保持这两个数组存在。
- **六维能力（stats）**：`hp`（HP）、`atk`（攻击）、`def`（防御）、`spAtk`（特攻）、`spDef`（特防）、`spd`（速度）。
- **异色图（shiny）**：精灵对象上的**字符串数组**，存该精灵的异色立绘路径 / 外链，按顺序即展示顺序（`shiny[0]` 是第一张）。没有就填 `[]`（旧数据没有这个字段也兼容，前端按空处理）。约定：
  - **不占编号**：异色不是独立条目，不新增 `id`、不进图鉴计数、列表也不多一行；
  - 后台上传的命名规则是 `sprites/{编号}_s.png`（如 `401_s.png`），第二张起依次 `_s2`、`_s3`；旧数据里的 `_shiny{n}` 依然能识别，取序号时会跳过已被占用的；
  - 上传的图统一压缩为 PNG，尺寸受「同步配置 → 上传压缩尺寸」控制；
  - 只有图鉴卡片用得到它——有异色的卡片悬停显示异色图，没有的保持原来的放大动效。
- **物品（item）**：`vowmon_data/game/items-data.json` 里的 `items` 数组（同文件还有 `kinds` / `groups` / `categories` 三组自定义列表），字段如下：
  - `id`：`i001` 这类内部编号，只用于深链（`reference/items.html?id=i001`）与图标命名，**前台不展示**；
  - `name`：物品名（名称做重复校验，图鉴里不出现同名物品）；
  - `kind`：大类，取值只能是 `itemKinds`（物品 / 精灵果实 / 精灵蛋），空值归到「物品」；
  - `group`：分组，取值来自 `js/item-config.js` 的 `itemGroups`（咕噜球 / 精灵培养 / 种植与礼物 / 魔法与素材 / 货币与资源 / 其他道具），未知值兜底为「其他道具」；
  - `category`：细分类，显示在详情页描述上方（如「传说精灵挑战道具」），可空；
  - `icon` / `iconClass` / `color`：**有 `icon`（图片路径或外链）就优先显示图片**；没有则用 `iconClass`（Font Awesome 类名）+ `color`（十六进制）画图标；
  - `desc`：描述，一句话；
  - `obtain`：**字符串数组**，获取方式，一行一条；前台按 `fa-location-dot` 列表渲染，空数组显示「暂未记录」。
  - 后台图标上传存为 `items/{id}.png`，同样走压缩流程（尺寸取「上传压缩尺寸」）。

---

## 1.1 导航栏（全站唯一入口）

顶部导航栏已经抽成公共文件，**任何页面都不再自带导航 HTML**：

- 样式：`css/navbar.css`　结构 + 交互：`js/navbar.js`
- 每个前台页面 `<head>` 末尾只需两行（**根目录页面用裸路径，子目录页面（`dex/`、`reference/`、`world/`、`records/`、`battle/`、`tools/`）统一加 `../`**）：

```text
<link rel="stylesheet" href="css/navbar.css">
<script src="js/navbar.js" defer></script>


<link rel="stylesheet" href="../css/navbar.css">
<script src="../js/navbar.js" defer></script>
```

- 页面 `<body>` 内放一个占位容器，不要写任何导航内容：

```text
<div id="site-navbar"></div>
```

- **修改菜单**：只改 `js/navbar.js` 里的 `NAV` 数组（分组 + 子项 + `soon` 标记），全站所有页面同步生效。`href` 一律写「站点根下的完整路径」（如 `dex/vowdex.html`），`navbar.js` 会按当前目录自动加 `ROOT` 前缀。
- **`soon` 占位**：目前有 3 个——**精灵果实**（挂在物品图鉴下）、**十八生态界**（挂在元域演化史下）、**地图**（一级菜单）。它们渲染成不可点的「敬请期待」，做完页面就把该项的 `soon` 去掉并补 `href`。
- **修改样式**：只改 `css/navbar.css`。
- **当前页高亮**：`js/navbar.js` 的 `ACTIVE_MAP` 按文件名自动判断，新增页面时补一行映射即可。
- 注意：`navbar.js` 用 `defer` 注入，晚于各页 Vue 的 `mount('#app')`，所以不会被 Vue 覆盖；不要去掉 `defer`。

---

## 1.2 公共依赖约定

- **属性克制表**：只在 `js/type-chart.js` 维护一份（全局 `typeChart` + `getTypeMultiplier` / `getComboMultiplier` / `buildDefenderCombos`），`reference/calculator.html` 与 `reference/coverage.html` 直接引用，禁止再复制一份。
- **属性颜色/图标**：只在 `js/type-config.js` 维护，禁止在页面里写死色值。
- **技能分类图标/颜色**：只在 `js/category-config.js` 维护（`categoryData` 数组 + `getCategoryIcon` / `getCategoryColor`，图标用 Font Awesome，无需图片资源），前台 `reference/skills.html` 与后台 `admin/admin-skills.html` 都引用它，禁止在页面里写死分类图标或色值。
- **技能标签**：内置库在 `js/tag-config.js` 的 `BUILTIN_TAG_DATA`，完整可变库在 `localStorage['vowmon_tags_library']`（由后台技能管理的标签选择器维护）。`getTagLibrary()` / `saveTagLibrary()` / `makeCustomTag()` 负责读写，`getTagInfo` / `getTagIcon` / `getTagColor` 实时查询并支持未知标签的 hash 兜底。图标用 Font Awesome，无需图片资源。
- **弹窗组件**：**全部 11 个后台页面**（`admin/index.html`、`admin-skills`、`admin-traits`、`admin-items`、`admin-bloodline-skills`、`admin-individuals`、`admin-characters`、`admin-stages`、`admin-images`、`admin-lore`、`admin-audit`）都必须同时引入 `css/admin.css` 和 `css/common-ui.css`，否则弹窗、表单、选择器会没有样式；带同步/拉取入口的页面还要引入 `css/diff-modal.css`。
- **自定义弹窗（替代系统 alert / confirm）**：统一由 `js/dialog.js` + `css/dialog.css` 提供（全局 `window.VowmonDialog`，样式类名前缀 `vdlg-`）。删除确认、校验提示、同步结果全部走它，**禁止再用系统 `alert()` / `confirm()` / `prompt()`**。  
  |  |  |  
  | --- | --- |
  - `VowmonDialog.confirm(消息, 选项)` → `Promise<boolean>`，`VowmonDialog.alert(消息, 选项)` → `Promise`，`VowmonDialog.prompt(消息, 选项)` → `Promise<string|null>`。  
    |  |  |  |  
    | --- | --- | --- |
  - `VowmonDialog.toast(消息, 'success' | 'warning' | 'danger')` 是右下角轻提示，用于「已保存 / 已删除 / 已同步」这类不需要用户确认的结果。
  - 选项：`type`（`info` / `success` / `warning` / `danger`）、`title`、`okText`、`cancelText`、`detail`（长错误信息，等宽小字块）、`html`（消息里要用 `<strong>` 时必须开，变量用 `VowmonDialog.esc()` 转义）、`duration`（仅 toast）。
  - 破坏性操作固定用 `type: 'danger'`：图标变红、Tab 焦点默认落在「取消」上防手滑。旧代码里带 ✅ / ❌ / ⚠️ 前缀的消息会被自动识别类型并去掉 emoji。
  - 它不复用 `.modal-overlay`，遮罩与键盘（Esc 取消 / Enter 确认）逻辑自管，因此 Esc 关弹窗时不会把后面的表单弹窗一起关掉；同时遵循 `vowmon_anim_on` 开关。
- **表格列宽**：`admin/admin-items.html` 的物品表是 `table-layout: fixed`，`width` 对 `th` / `td` 按 border-box 计算（含左右各 16px 内边距）。列宽给小了，`text-overflow: ellipsis` 会把内容裁成「…」——典型现象是图标列显示「星…」、操作列按钮只剩「…」。图标列 78px（42px 图标框 + 内边距）、操作列 176px 并加 `.col-actions` 放开裁切，改列宽时按这个算。
- **后台搜索框**：图片管理工具栏统一用 `.search-field`（放大镜图标 + 内嵌清空按钮，清空按钮 `v-if` 只在有内容时出现）与 `.filter-select`（`appearance: none` + SVG 箭头），两者都是 40px 高 / 11px 圆角。不要再退回 `input-with-btn` + 独立 `btn` 的写法，也不要出现**没有任何样式的默认 `<select>`**（固定几个选项的筛选可以继续用 `<select class="filter-select">`，选项多/要搜索的用 `vow-select`）。
- **物品大类 / 分组**：只在 `js/item-config.js` 维护（`itemKinds` + `itemGroups` + `normalizeItemKind` / `getItemGroupIcon` / `getItemGroupColor`）。前台 `reference/items.html` 的 Tab 与筛选胶囊、后台 `admin/admin-items.html` 的下拉都引用它，禁止在页面里写死分组名或配色；数据里没用到的分组不会显示。
- **图片上传**：所有「选本地文件 → 传到图片仓库」的入口都必须先过 `js/image-utils.js` 的 `ImageUtils.compressToPng(file, size)`，不要直接读 `FileReader` 原图上传。它负责等比缩放、输出 PNG、返回 `{ base64, blob, bytes, canvasSize }`；尺寸上限取 `localStorage['vowmon_sync_config'].imgSize`（缺省 512）。引入顺序：`github-api.js` → `image-utils.js` → `common-ui.js` → 页面脚本。
- **图片命名**：仓库里的精灵图只按编号命名——主图 `sprites/{编号}.png`，异色 `sprites/{编号}_s.png` / `_s2` / `_s3`；物品图标存 `items/{id}.png`。禁止再用原文件名或原后缀（jpg/webp 会与压缩后的 PNG 不一致）。
- **主图 / 异色图要分清**：图片管理页的「设为精灵图」和「上传图片」弹窗里都有「存到哪个位置」开关——`主图（替换原图）` 写 `vow.image`，`异色图（追加）` 写 `vow.shiny[]`（数组，不占编号）。文件名带 `_s` / `_s2` 的图会**自动预选「异色图」**，避免一按就把主图覆盖掉。判断函数是 `js/admin-images.js` 的 `looksShiny(path)`。
- **图片仓库列举**：任何「列出仓库里有哪些图」的地方都必须走 `GitHubSync.listDirectory()`，不要自己写 `fetch` 打 Contents API —— 它内部已经处理了 1000 条静默截断（超限自动切 Git Trees API，见 [§3.1](#31-图片仓库的-1000-条上限)）。
- **后台图片列表分页**：`admin-images.html` 的两个网格必须渲染 `paginatedRepoImages` / `paginatedVowRows`，不能直接用 `filteredRepoImages` / `filteredVowRows` 全量铺（上千张图会同时请求上千个缩略图）。每页 `PAGE_SIZE = 60`。
- **后台属性选择**：精灵 / 技能 / 特性三页统一用胶囊款式——表格内 `.type-pill`，表单内 `.type-pill-option`，胶囊内容为「属性图标 + 属性名称」，颜色取自 `type-config.js`。不要再退回纯文本或旧复选框网格。
- **技能分类**：只有「物理 / 特殊 / 变化」三类，取值统一来自 `js/category-config.js` 的 `categoryNames`（前后台都引用，`admin-skills.js` 的 `SKILL_CATEGORIES` 即指向它）。旧值映射表 `CATEGORY_ALIAS` 不要删（用于兼容历史数据）。
- **后台「显示列」状态**：三个管理页（精灵 / 技能 / 特性）的列显隐分别存在 `localStorage['vowmon_vows_visible_cols']` / `['vowmon_skills_visible_cols']` / `['vowmon_traits_visible_cols']`，值为列 key 的字符串数组。勾选即刻写盘、刷新保持；要恢复默认就清掉这个键（精灵默认显示头像/编号/名称/属性/属性图标/阶数/形态，技能与特性默认全显）。
- **显示列面板的收起判断**：document 上的点击监听必须用 `e.target.closest('.col-settings-wrap')` 判断「点在面板内还是外」，不能无条件 `showColSettings = false`。后者会把面板里勾选复选框的点击也当成外部点击，面板瞬间收起，复选框的默认切换被打断，表现为「要点好几次才生效」。技能页的监听是捕获阶段（为了穿透弹窗的 `@click.stop`），更要自己判断，因为捕获阶段先于目标元素的 `@click.stop` 执行。
- **移动端适配**：所有页面都必须最后引入 `css/responsive.css`（放 `</head>` 前），且 viewport 带 `viewport-fit=cover`。适配断点 900 / 640 / 380px，不要在各页内联样式里另写移动端规则。
- **图标/字体**：Font Awesome 6.4 与 Inter 变量字体走 jsDelivr CDN，各页 `<head>` 自行引入。
  - **字体栈**：`'Inter Variable', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'HarmonyOS Sans SC', 'MiSans', 'Source Han Sans SC', 'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei', system-ui, sans-serif`，写在 `css/style.css` / `css/admin.css` / `css/navbar.css` 的 `body` 里（部分页面另有内联 `body` 规则，改字体时三处都要同步）。
  - **数字**用 `.font-num`（`font-variant-numeric: tabular-nums`），表格里的能力值、编号因此能对齐成一列。
  - **不要**再引入 Google Fonts 的 Nunito：国内经常被墙，而且字形偏圆，和现在的风格不搭。
  - 中文**不要**用 Noto Sans SC 网页字体：fontsource 的中文子集每个约 1MB，一页文字要拉好几个，太重；中文交给系统字体（HarmonyOS / MiSans / 思源黑体 / 苹方 / 微软雅黑）。
- **动效开关怎么生效**：唯一开关是 `localStorage['vowmon_anim_on']`（`'false'` = 关）。
  - 前台由 `js/navbar.js` 初始化时给 `body` 加 `.no-anim`，并由 `css/responsive.css` / 各页内联规则把所有 `transition` / `animation` 置为 `none !important`（含 `body` 自身）。
  - **后台页不加载 `navbar.js`**，改由 `js/common-ui.js` 读取并应用 `.no-anim`。
  - 切换开关时统一 `window.dispatchEvent(new CustomEvent('vowmon:anim-changed', { detail: { on } }))` 广播，页内开关（图鉴 / 列表页）与导航栏按钮互相监听；同时监听 `storage` 事件做跨标签页同步。**不要再各写一套私有状态**——曾经因为不广播，关掉动效后图鉴的异色轮播定时器还在跑。
  - 关掉时还必须主动清掉 JS 定时器（`dex/vowdex.html` 的异色轮播 `stopShiny()`），CSS 规则管不了 `setInterval`。
- **后台加载策略（现状：多数页强制回源）**：后台页调 `VowmonData.ready([...])` 时，**7 个页面传了 `{ fresh: true }`**——`admin.js`（精灵 `vows` + `traits`）、`admin-skills.js`（`skills` + `vows`）、`admin-items.js`、`admin-images.js`（`vows`）、`admin-individuals.js`（8 个 key）、`admin-characters.js`、`admin-stages.js`。传了 fresh 就**一定等网络**并显示「正在加载数据…」遮罩，好处是打开即最新，代价是首屏慢一档（后台标签页还会因为定时器节流看起来像卡住）。
  - 只有 `admin-traits.js`、`admin-bloodline-skills.js` **不传 fresh**，走「本机镜像优先」：`data-loader.js` 在「非 fresh 且请求的所有 key 都有本机镜像」时会跳过遮罩，秒开 + 后台静默对账。
  - 改页面时要明确选一种：想要秒开就去掉 `fresh: true`（需要最新数据点顶栏「从仓库拉取」）；想要打开即最新就保留。**两种都可以，但别在文档里写「一律不要传 fresh」而与代码相反**。
  - 无论哪种，`localStorage` 草稿**永远优先于**远端，别改成远端优先（会丢未同步修改）。


---

## 2. 数据与同步机制（站点与数据解耦）

**三个仓库各管一件事**：

| 仓库            | 放什么                              | 谁读它                           |
| ------------- | -------------------------------- | ----------------------------- |
| `vowmon`      | 站点本体（HTML / CSS / JS），**不含任何数据** | GitHub Pages、Cloudflare Pages |
| `vowmon_data` | 唯一数据源，**23 个 JSON**（13 个走 data-loader + 7 个外部参考 + 3 个按月的情报文件） | 前台运行时拉取、后台读写                  |
| `vowmon_imgs` | 按编号命名的 PNG                       | 前台通过 `/img/*` 反代读取            |

**数据仓库按用途分四层**：`game/` 是图鉴与玩法基础数据，`book/` 是书内档案与正文，`intel/` 是情报系统，`reference/` 是外部参考与灵感库。完整目录和命名约定见 `vowmon_data/README.md`：

```text
vowmon_data/
├─ game/       # vow-data / skills / traits / items / natures / stages / bloodline-skills / realm
├─ book/       # individuals / characters / lore
├─ intel/      # story / sources / boards/YYYY-MM.json / dm/YYYY-MM.json
└─ reference/  # pokemon / rock / aoqi / seer / myth / inspiration-abilities / inspiration-skills
```

前台读 `/data/<相对路径>`，例如 `/data/game/vow-data.json`；`functions/data/[[path]].js` 已支持多级目录，路径白名单会拒绝空段、点号开头和目录穿越。

**前台怎么读**：页面里没有 `<script src="data/xxx.js">` 了，统一走 `js/data-loader.js`：

```text
VowmonData.ready(['vows']).then(function () { createApp({...}).mount('#app'); });
```

加载器依次尝试 `dataCdnBase`（默认本站 `/data/*` 反代）→ jsDelivr → raw.githubusercontent，任何一个成功就把 JSON 里的字段赋给对应全局变量，然后才挂载 Vue；全都失败会显示带「重新加载」按钮的错误页，不会白屏。

### 2.1 本地优先 + 云端对账（后台改完，前台立刻变）

取数不是「只读云端」，而是**先信本地，再和云端比**：

```text
① 本机镜像 localStorage: vowmon_mirror_<key>
   ← 后台每次保存都会写这里（精灵 / 技能 / 特性 / 物品 / 个体 / 人物 / 阶段 / 血脉技能 / 页面内容…）
② 云端数据仓库（三个源依次兜底）
③ 两边比对：
   - 一样 → 什么都不做
   - 不一样 + 本地没有未同步修改 → 用云端覆盖，页面自动刷新
   - 不一样 + 本地有未同步修改 → 保留本地，等你点「一键同步」
```

- **同一台电脑**：后台保存 → 写镜像 → `storage` 事件 → 前台标签页**不用刷新**就更新（实测有效）；跨标签页、跨页面（列表 / 图鉴 / 技能 / 物品）都跟着变。
- **换设备 / 访客**：没有本机镜像，走云端；`/data/*` 代理缓存 60 秒，所以后台同步后最多 1 分钟生效。
- 「未同步修改」标记：`vowmon_dirty_keys`。点「一键同步」成功后自动清掉；点「从仓库拉取」也会用远端覆盖本机并清掉。
- 想让页面在数据变化时自己更新，用 `VowmonData.onChange('vows', (data) => { ... })`；`js/vowmon-utils.js` 提供 `VowmonUtils.normalizeAll()`，补齐缺字段的精灵，避免一条脏数据把整页渲染搞崩。

**后台怎么读写**：

- 编辑 → 写 `localStorage` 草稿 → 点「一键同步」把 JSON 推到数据仓库对应子目录（`game/` / `book/` / `intel/`）；
- 打开后台时的取数方式分两种（清单见 §1.2「后台加载策略」）：**传了 `fresh` 的页**（精灵 / 技能 / 物品 / 图片 / 个体 / 人物 / 阶段）直接强制回源、用远端数据渲染；**没传的页**（特性 / 血脉技能）先用本机镜像秒开，再带 `?_=时间戳` 静默回源对账（戳穿 60 秒边缘缓存）。两种方式下，本机未同步的草稿都不会被覆盖——`data-loader.js` 检测到 `vowmon_dirty_keys` 里有该 key 就不回写镜像；
- 想用远端覆盖本机，点顶栏的「从仓库拉取」（会弹确认框）。

**JSON 结构**（每份是一个对象，字段名与全局变量一一对应）：

| 文件                      | 字段 → 全局变量                                                                                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `game/vow-data.json`         | `vows` → `allVowsData`                                                                                                                            |
| `game/skills-data.json`      | `skills` → `allSkillsData`                                                                                                                        |
| `game/traits-data.json`      | `traits` → `allTraitsData`                                                                                                                        |
| `game/items-data.json`       | `kinds` → `itemKindsData`、`groups` → `itemGroupsData`、`categories` → `itemCategoriesData`、`currencies` → `itemCurrenciesData`、`items` → `allItemsData`                                |
| `game/natures-data.json`     | `natures` → `allNaturesData`、`stats` → `natureStats`                                                                                              |
| `game/stages-data.json`      | `stages` → `allStagesData`（阶段境界八阶表，`{name,min,max,color}`，`max:null` 不封顶；读取走 `js/stage-config.js`）                                              |
| `book/individuals-data.json` | `individuals` → `allIndividualsData`（书内档案：御兽精灵个体）                                                                                                 |
| `book/characters-data.json`  | `characters` → `allCharactersData`、`factions` → `allCharFactions`、`groups` → `allCharGroups`（书内档案：御兽人物）                                              |
| `game/bloodline-skills-data.json` | `skills` → `allBloodlineSkillsData`、`families` → `allBloodlineFamiliesData`（血脉技能 + 族群技能包）                                                     |
| `book/lore-data.json`        | `pages` → `allLorePages`、`blocks` → `allLoreBlocks`（页面内容文本块，键为 `页.序`）                                                                        |
| `game/realm-data.json`       | `labels` → `allRealmLabels`、`descs` → `allRealmDescs`（天地图鉴四类定位的中文名与说明）                                                                  |
| `intel/story.json`      | `story` → `allIntelStoryData`（`{start,current}`：故事起点 / 当前故事日）                                                     |
| `intel/sources.json`    | `sources` → `allIntelSourcesData`（信源名单，`battle[]` 存对战日期，在线与档位由 `js/intel-core.js` 现算）                                                 |
| `intel/boards/年-月.json` | 不进 data-loader：`{month, days:{'精灵历日期': 四板块三档}}`。每月一份，`js/intel-data.js` 按需 fetch（前台只取当月，年表按需加载）                              |
| `intel/dm/年-月.json`   | 不进 data-loader：`{month, days:{'精灵历日期': [{from,text,slot}]}}`。私信按月存，同上按需取                                                                 |
| `reference/pokemon-data.json`     | 宝可梦参考数据（1025 只，由 PokéAPI 一次性抓取生成，含进化链 + 284 个特性中文名/隐藏标记）。**不走 data-loader**：仅供 `tools/daily-pokemon.html` 每日灵感页直接 fetch，更新用 `node _tools/gen-pokemon-data.mjs` 重新生成 |
| `reference/rock-data.json`        | 洛克王国世界参考数据（644 只，rocokingdomworld.org 抓取，含属性官方色/六维种族值 生命·物攻·魔攻·物防·魔防·速度/图鉴描述/进化链）。`node _tools/gen-rock-data.mjs` 重新生成                            |
| `reference/aoqi-data.json`        | 奥奇传说参考数据（1606 只本体，aoqi.100bt.com 抓取：立绘 `dsrc` 直链 + 详情页图鉴大表三种版式自适应解析 → 属性/特长/普通技/超杀技/身高体重/爱好/成长故事/进化阶段名，技能 1574 只、成长故事 904 只、属性 253 只——新版页面属性由 JS 动态渲染抓不到）。`node _tools/gen-aoqi-data.mjs` 重新生成                                 |
| `reference/seer-data.json`        | 赛尔号参考数据（wiki.biligame.com/seer 的 SMW 结构化属性批量查询 → 属性/六维种族值+总能力值/身高体重/简介/外号/进化链 + **专属魂印**（`分类:魂印` 批量 ask，`?相关精灵` 关联精灵序号，2171 条）+ **专属刻印**（`分类:刻印` 且 `专属精灵::+` 批量 ask，2539 条），魂印/刻印图标引用 `文件:魂印-{图标}.png`/`文件:刻印-{ID}.png` 的 Special:FilePath 直链）。`node _tools/gen-seer-data.mjs` 重新生成（biligame 有 WAF，脚本自带 4.5s 限速与 3 分钟退避；ask 参数必须写在 `{{#ask:…}}` 花括号内，写在外面 limit 失效只剩 50 条）                                 |
| `reference/inspiration-abilities.json` / `reference/inspiration-skills.json` | **每日灵感**特性库/技能库（四源：宝可梦特性/技能来自 PokeAPI 缓存+`/move`；洛克 224 特性+586 技能来自 `/abilities/` `/skills/` 内嵌 JSON，技能效果另合并 Biligame `模块:PetData/SkillCatalog`；赛尔号魂印/技能来自 SMW；奥奇特长/技能来自 aoqi-data）。每条含名称、详细描述、属性/威力等参数、**可学/拥有精灵名单**（可点名跳精灵卡）。`node _tools/gen-inspire-extra.mjs` 重新生成（赛尔号 WAF 被拦时自动降级跳过，缓存续抓） |
| `reference/myth-data.json`        | 神话原型唯一数据源：`{updated,regions[],pantheons[],deities[]}`，2937 条 / 306 神系 / 10 区域，约 1.18MB。**不走 data-loader**：`mythology.html` / `mythology-tree.html` 由 `js/myth-data-loader.js` 读取，`daily-pokemon.html` 直接 fetch；三页均不保存本地副本 |

**情报系统口径（改数据前先看这段）**：精灵历 **12 个月 × 30 天 = 360 天**，主角穿越日为 **2333-03-01**；板块每天 **23:50** 更新一次，23:50 之后写的才算「今天」，每条是一句总结、不写说话人，三档必须是三件不同的事。**私信不是对话**：内容是那个人自己的心声/言语被世界频道截下来的一段，不是他写给主角的话。私信只截「当下」：和主角正经对战过就通一条线（输赢都算），一天一条、**上限 3 条**，**7 天不交手即断线**，重连后要从 1 条重新刷；旧的私信仍保留在历史日期里。私信按天记年月日（不记时），线程与私信箱都按日期分组显示。**火花数 = 信源的对战日期条数**（加一条 +1、删一条 −1，断线不清零），前台好友列表的在线判定同样只看最新对战日期。在线 / 剩余天数 / 档位都是前端按「对战日期 + 当前故事日」现算，不要在数据里手写状态。

**缓存**：`/data/*` 代理缓存 60 秒，后台同步完一分钟内前台可见；jsDelivr 兜底源约 12 小时。

**Token 安全**：后台填的 Fine-grained Token 只存在浏览器 `localStorage`，不会上传到任何仓库。

## **多数据仓库**：`dataRepos` 支持逗号分隔多个仓库，同步时逐个推送；但**前台只读 `dataCdnBase` 指向的那一个**，多仓只作备份用途，别指望前台自动合并。

## 3. 规模上限与性能（千只精灵）

站点按「一千只以上精灵」的规模做过压测和加固，以下是需要知道的几条硬约束。

### 3.1 图片仓库的 1000 条上限

GitHub **Contents API 对单个目录最多只返回 1000 个条目**，超出部分会被**静默截断**：不报错，只是后面的文件在列表里凭空消失。图片仓库很容易破千 —— 500 只精灵就是 500 张主图 + 500 张异色图 = 1000 张。

`js/github-api.js` 的 `listDirectory()` 已经处理掉这件事：

- 正常情况（< 1000 条）行为不变，仍然只发 1 个请求；
- 一旦发现返回满 1000 条，自动改用 **Git Trees API**（`/git/trees/{默认分支}?recursive=1`）取全量，再按目录前缀过滤出「直接子文件」（不含子目录里的文件、不含目录项）；
- 返回结构与 Contents API 完全一致（`{ name, path, sha, size, type }`），`sha` 就是同一个 blob sha，可以直接拿去 `DELETE /contents/...` 删文件；
- Trees API 单次最多返回 10 万个条目，几千张图毫无压力。

需要额外 2 个请求（取默认分支 + 取文件树），只在破千时发生。

### 3.2 要不要开 imgs1 / imgs2 两个仓库？

**不需要，也不建议用拆仓库来回避这个问题。**

- 1000 条是**每个目录**的限制，不是每个仓库。拆成两个仓库确实能把上限抬到 2000 张，但总数再涨（比如 1500 只精灵 = 3000 张图）时每个仓库又会各破千，问题原样回来，只是变成「两个仓库各丢一半」，更难排查。
- 现在的 Trees API 兜底本身**没有上限**，一个仓库放几千张图完全没问题。
- 拆仓库的真实代价：图片要在两个仓库间手工分配、CDN 路径出现两套、备份和迁移都更麻烦。

多仓支持（`imgRepos` 逗号分隔）保留着，正确用途是**按内容分类**（例如 `vowmon_imgs` 放精灵、`vowmon_items` 放物品），不是用来绕开数量上限。

### 3.3 图片管理页分页

`admin-images.html` 的两个网格都只渲染当前页（`PAGE_SIZE = 60`）：

- 上千张图时不会一次生成上千个 `<img>` 去轰 CDN（那会卡死页面，还可能被 jsDelivr 限流）；
- 搜索框或筛选条件一变就自动回到第 1 页；重新扫描后总页数变少时页码自动纠正，不会停在空页；
- 底部有「首页 / 上一页 / 页码 / 下一页 / 末页」，只有超过一页时才出现。

### 3.4 图片与精灵的匹配索引（O(n²) → O(1)）

后台要判断「每张图被哪些精灵使用」。原来的写法是 `精灵数 × 图片数` 的双重遍历 —— 1000 只精灵（含异色约 2000 张图）要跑几百万次字符串比较，主线程会卡好几秒。

现在 `admin-images.js` 用 computed 预建两张 Map（按完整路径 `byPath`、按文件名 `byName`），单次查找 O(1)；`getVowUrl()` 也改成直接查索引，不再去 `vowRows` 里线性 `find`（那是模板里每行调多次的 O(n²)）。

### 3.5 实测数据（1000 条精灵 / 693KB 数据文件）

| 项目                     | 耗时      |
| ---------------------- | ------- |
| 搜索过滤一次（全表 1000 条）      | 0.04 ms |
| 搜索 + 系别 + 阶数组合筛选       | 0.07 ms |
| 全表排序                   | 0.04 ms |
| 图鉴渲染 30 张卡片（每页）        | 3.7 ms  |
| 精灵列表渲染 10 行（每页）        | 1.4 ms  |
| 渲染 100 张卡片             | 12.1 ms |
| 渲染 1000 张卡片（不分页的极端情况）  | 66 ms   |
| 后台保存：序列化 1000 条（677KB） | 3.86 ms |
| 后台读取：反序列化              | 2.75 ms |

结论：**数据层和渲染层都不是瓶颈**，现有分页（图鉴 30 / 列表 10 / 后台 15）足够撑到几千只。真正的成本只有数据文件体积 —— 1000 条 693KB，gzip 后约 100–150KB，4G 下一两秒。

### 3.6 数据量再往上走时先看这里

- **图片**：单页 30 张卡片，每张最多 2 个 `<img>`（主图 + 异色），都带 `loading="lazy"`。若以后单页图片明显变多，先考虑降 `pageSize` 而不是加虚拟滚动。
- **后台保存**：每次改动都会 `JSON.stringify` 全量写入 `localStorage`（1000 条约 3.9ms）。`localStorage` 单域上限约 5MB，按当前单条 ~677 字节算，可存约 7000 条；接近上限时应改为分片存储或直接把数据文件作为唯一数据源。
- **一键同步**：推送的是 JSON 文本（1000 条约 677KB），GitHub Contents API 单文件上限远高于此，暂时无需改用 Git Data API。

### 3.7 流畅度红线（踩过的坑）

后台是**单页单组件**结构，一个 `ref` 变动整页重渲染，所以这几条是硬约定：

1. **禁用 `v-memo`**。全站 Vue 是 CDN 全量包 + HTML 内联模板（运行时编译），`v-memo` 在这种场景下首次渲染就抛 `TypeError: Cannot read properties of undefined (reading 'memo')`，页面被 `v-cloak` 藏住 → 白屏。要隔离重渲染就**抽子组件**（模板字符串写在 JS 里、`app.component('xxx', {...})` 注册、`app.mount('#app')` 与 `createApp` 拆开）。整个"特性表格"现在就是子组件 `trait-table`：props（`traits` / `visibleCols` / 回调）不变时子组件直接跳过更新，效果等同 `v-memo` 且是官方写法。
   - 表格类子组件**直接输出完整 `<table>`**；不要用 `is="vue:xxx"` 往 `<table>` 里塞组件——HTML 解析器会把不认识的标签提升到 table 外面，渲染出来结构错乱。
2. **禁止在全屏遮罩上用 `backdrop-filter`**。`.modal-overlay` 曾经带 `blur(2px)`，遮罩铺满屏幕，里面列表每滚一帧都要重算整屏模糊，GPU 直接拉满 → 上下滑动明显掉帧。现在两处遮罩（`.modal-overlay`、`dialog.css` 的 `.vdlg-mask`）都改为默认无模糊，模糊只在 `body:not(.no-anim)` 时启用（即牺牲一点观感换流畅）。
3. **滚动容器**：`.selection-list` 这类弹窗内长列表要加 `overscroll-behavior: contain`（滚到底不把滚动传给背后页面）+ `will-change: scroll-position`（提为独立合成层）。列表项不要挂 `background` 过渡——滚动时鼠标扫过每一项都会触发重绘。
4. **表格 hover 只改 `td` 背景，不改 `tr`**：`td` 自带 `background: #fff`，hover 写成 `tbody tr:hover td { background: ... }`。给 `tr` 设背景会让浏览器重绘整行 + 透出 wrapper 白底，在 `border-radius + overflow: hidden` 的容器里表现为**表格闪一下白**。**表头也不要用 `transition: background`**：深色表头做过场会重算整张表的绘制层，鼠标扫过表头就是「泛白 / 表格变白」的直接原因；表头 hover 只改 `color` 或用下划线。容器加 `isolation: isolate` 可以把重绘限制在表格内部。
5. **高频判断用 Set**：勾选状态这类"每行每帧都要问一次"的逻辑，别在模板里对数组做 `includes`，先 `computed` 出一个 `Set`，模板里 `set.has(name)`。
6. **搜索框加防抖**：搜索框绑一个普通 `ref`，`watch` 180ms 后再写入真正参与过滤的 `ref`（`pokemonSearchInput` → `pokemonSearchQuery`），否则每敲一个字全量过滤一遍。
7. **弹窗入场动效只动 `opacity` / `transform`**（`common-ui.css`），这两个属性走 GPU 合成层，不触发重排重绘。全部 gated 在 `body:not(.no-anim)` 下，关掉动效就彻底不动。
8. **验证方式**：改完后台代码必须在浏览器里实开一次（`node --check` 只能证明语法不炸），白屏类问题只看控制台第一条红字最快。**每次改动 css/js 都要同步升 `?v=YYYYMMDD[字母]`**，否则浏览器缓存旧文件 + 新 HTML 会造成难以复现的"本地坏、线上好"。

## 4. 部署（GitHub Pages + Cloudflare Pages）

站点是纯静态的，同一份代码同时发布到两个地方，随便哪个能打开都能用。

### 4.1 线上地址

| 平台                        | 地址                                                                                                                   | 发布方式                                                                                                                                             |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Cloudflare Pages（**主站**）  | <https://vowmon.pages.dev/（主地址，分享/收藏用这个）><br />别名：<https://vowmon.keeptrue.ren/（自定义域名，到期不影响主站）>                      | GitHub Actions（`.github/workflows/deploy-cloudflare.yml`）或本地 `wrangler pages deploy`；`vowmon.keeptrue.ren` 是新网 DNS 上的 CNAME → `vowmon.pages.dev` |
| Cloudflare Pages（裸地址）     | <https://vowmon.pages.dev/>                                                                                          | 同上，和上面是同一个项目                                                                                                                                     |
| GitHub Pages（**备用镜像**，保留） | 裸地址 `luo029.github.io/vowmon/`；当前经自定义域名 301，keeptrue.ren 到期后需在 Settings → Pages 删除域名即可直连。图片/数据基址均指向 pages.dev，镜像完整可用 | 仓库 Settings → Pages → Deploy from a branch：`main` / `(root)`，**push 即发布**                                                                        |

前两个是同一个 Pages 项目、同一份构建产物，只是域名不同。

**资源基址不绑自定义域名**：`js/site-config.js` 里的 `imgCdnBase` / `dataCdnBase` 用的是 `https://vowmon.pages.dev/...` 这种固定裸域名。自定义域名只是一层访问入口——域名到期、换域名、临时解绑，都不会让全站数据和图片失效。想改基址有两个办法：

1. 改仓库里的 `js/site-config.js`（对**所有访客**生效，需要提交 + 部署）；
2. 后台「精灵管理 → 同*步配置 → 数据仓库 / 图片仓库」里的&#x20;****数据公开地址 / 图片公开地址****（只对****你自己这台浏览器****生效，存在 `vowmon_sync_config`，留空即用默认值，输入框右边的 ↺ 就是一键恢复默认）。调试换源时用*这个，不用改代码。

可填的值举例：

| 用途               | 地址                                                             |
| ---------------- | -------------------------------------------------------------- |
| 走本站 CF 代理（默认，推荐） | `https://vowmon.pages.dev/data`、`https://vowmon.pages.dev/img` |
| jsDelivr 直连仓库    | `https://cdn.jsdelivr.net/gh/luo029/vowmon_data@main`          |
| GitHub raw 直连仓库  | `https://raw.githubusercontent.com/luo029/vowmon_data/main`    |

> 数据加载器自带三级回退：默认基址 → jsDelivr → raw.githubusercontent，前一个失败自动换下一个，所以基址写错一般也不至于白屏（只是会慢一点）。

> **绑定自定义域名必须做的一步**：在新网加完 CNAME 还不够，还要在 Cloudflare Pages 项目里把这个域名登记为 Custom domain（面板 Domains → Add，或 `POST /accounts/{id}/pages/projects/vowmon/domains` 带 `{"name":"vowmon.keeptrue.ren"}`）。只加 CNAME 不登记，访问会报 **Error 1001 / DNS resolution error（Please enable cookies）**——因为 CF 边缘没有这个主机名的配置，也没有对应证书，TLS 直接握手失败。登记后状态会走 `initializing → pending → active`，约 2 分钟签好 Google 证书即自动生效。

### 4.2 GitHub Pages

- 已经在仓库 Settings → Pages 里选好 `main` 分支根目录，不需要额外的构建步骤；
- 根目录的 `.nojekyll` 让 GitHub 跳过 Jekyll：不用等它跑一遍构建，也不会因为文件名下划线被过滤；
- 全部链接都是相对路径（`css/style.css` 而不是 `/css/style.css`），所以在 `luo029.github.io/vowmon/` 这种子路径下也能正常跳转；
- **不要**再给这个仓库加"用 Actions 发布 Pages"的工作流：PAT 需要 `pages=write` + `administration=write` 才能开启 Pages，而分支发布本身已经够了，多一条工作流只会多一堆失败记录。

### 4.3 图片加速：`/img/*` 反向代理

图片仓库 `vowmon_imgs` 里的原图不直接给浏览器访问，而是经本站 Cloudflare Pages Function 代理：

```text
浏览器  https://vowmon.pages.dev/img/sprites/001.png
   ↓  functions/img/[[path]].js
源站    https://raw.githubusercontent.com/luo029/vowmon_imgs/main/sprites/001.png
回退    https://cdn.jsdelivr.net/gh/luo029/vowmon_imgs@main/sprites/001.png
```

要点：

- **只在第一次回源**，之后由 CF 边缘节点直接返回（响应头 `CF-Cache-Status: HIT`），国内访问不再依赖 GitHub 的连通性；
- 缓存 **7 天**（`CACHE_TTL = 604800`，`immutable`）。后台覆盖上传同名图片后不会自动变，要立刻看到新图有两条路：① 改 `js/site-config.js` 的 `imgVer`（全站生效，推荐）；② 在图片地址后面加 `?v=任意值` 破缓存（缓存键带 query，但只对带了 query 的这个 URL 有效）；
- **WebP 优先**：函数先试同名 `.webp`（后台上传时由 `js/image-utils.js` 生成，体积约为 PNG 的 1/6），存在就返回 WebP，不存在回落原图。响应头 `x-img-format` / `x-img-source` 会标出来自哪个源；
- 只代理图片后缀（png/jpg/webp/gif/svg/avif/bmp/ico），并且拦掉 `..` 路径，不会变成通用代理；
- `_routes.json` 把 Functions 的触发范围限制成 `/img/*`，其余静态文件不消耗函数调用额度（免费额度 10 万次/天）；
- 前台取值在 `js/site-config.js` 的 `imgCdnBase`。想换回 jsDelivr 直连，改成 `https://cdn.jsdelivr.net/gh/luo029/vowmon_imgs@main` 即可；后台「同步配置」里的 `imgCdnBase` 优先级更高，只影响你自己这台浏览器。

### 4.4 一键发布流程

```text
git add -A && git commit -m "..." && git push
```

- GitHub Pages：push 后 30~60 秒自动更新；
- Cloudflare Pages：仓库 Secret `CLOUDFLARE_API_TOKEN`（权限只要 Account → Cloudflare Pages: Edit）配合工作流自动部署，同样 1 分钟左右。

不想走 CI、想手动传一次：

```text
npx wrangler pages deploy . --project-name=vowmon --branch=main
```

前提是本机有 `CLOUDFLARE_API_TOKEN` 环境变量，或者先 `wrangler login`。

### 4.5 缓存策略（`_headers` + 函数头）

| 路径               | Cache-Control  | 说明                  |
| ---------------- | -------------- | ------------------- |
| `/img/*`         | `max-age=604800`（7 天，`immutable`） | 由函数设置；换图改 `imgVer` 或加 `?v=` 破缓存 |
| `/css/*`、`/js/*` | `max-age=1800` | 改版 30 分钟内全量生效       |
| `/data/*`        | `max-age=60`   | 后台一保存就能很快被访客看到      |
| `*.html`         | 不显式设置          | 每次协商缓存，保证页面结构改动立刻生效 |

> `_headers` 里声明的只有 `/css/*`、`/js/*`、`/data/*` 三条；`/img/*` 的缓存头由函数自己写，所以别在 `_headers` 里重复声明（会冲突）。

改样式/脚本后如果自己看不到变化，`Ctrl+F5` 强刷一次即可（访客最多等 30 分钟）。

### 4.6 出问题时先看这里

- **图 404**：先在浏览器直接打开 `https://raw.githubusercontent.com/luo029/vowmon_imgs/main/<路径>` 确认文件真的在仓库里；再试 `https://vowmon.pages.dev/img/<路径>`。都正常说明是数据里的路径写错了（少了 `sprites/` 之类）。
- **图不更新**：CF 与浏览器都按 **7 天** 强缓存（`immutable`），加 `?v=2` 破缓存，或改 `site-config.js` 的 `imgVer` 让全站换新 URL。
- **Cloudflare 部署失败**：看 Actions 日志；最常见是 Secret 过期/被删（`CLOUDFLARE_API_TOKEN`），去 Cloudflare「我的个人资料 → API 令牌」重新建一个并更新 Secret。
- **GitHub Pages 404**：确认 Settings → Pages 里的分支还是 `main` / `(root)`，以及 `index.html` 在仓库根目录。
- **自建域名报 Error 1001（Please enable cookies）**：DNS 通了但 CF 不认这个主机名。查 `GET /accounts/{id}/pages/projects/vowmon/domains`，没有这条就补登记；有但 `status` 不是 `active` 就再等一两分钟。用 `curl -sS -o /dev/null https://<域名>/` 若报 `SEC_E_ILLEGAL_MESSAGE`/handshake failed，也是同一个原因（没有证书）。
