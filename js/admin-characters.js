/* ==========================================================================
   Vowmon Wiki 后台 —— 御兽人物档案管理（书中角色）
   --------------------------------------------------------------------------
   数据链路（与 admin-individuals 一致）：
     编辑 -> VowmonStore.save('characters', { characters }) 写本机镜像（前台立即生效）
          -> 点「一键同步」把 book/characters-data.json 推到 GitHub 数据仓库
     前台 characters.html 读取生效。
   人物持有精灵通过 vowIds 引用御兽精灵档案的 id。
   注意：模板里用到的每个方法/状态都必须在 setup 的 return 里
         （undefined 引用会让生产版渲染静默失效，表现为弹窗打不开/白屏）。
   ========================================================================== */

const { createApp, ref, computed, onMounted } = Vue;

const FACTION_COLORS = {
    '九牧联盟': '#2b6cb0',
    '荒野': '#2f855a'
};
const AVATAR_COLORS = ['#d69e2e', '#2b6cb0', '#38a169', '#7F77DD', '#d4537e', '#0F6E56', '#e24b4a', '#5c6bc0'];

/* 联盟编号历程的阶与段：初生/精英/职业有 1–9 段，枢座及以上无段 */
const LEAGUE_RANKS = ['初生', '精英', '职业', '枢座', '承相', '司律'];
const LEAGUE_TIERED_RANKS = ['初生', '精英', '职业'];
const LEAGUE_RANK_OPTIONS = LEAGUE_RANKS.map(r => ({ value: r, label: r }));
const LEAGUE_SEGMENT_OPTIONS = Array.from({ length: 9 }, (_, i) => ({ value: String(i + 1), label: (i + 1) + ' 段' }));
const leagueRankHasSegment = (rank) => LEAGUE_TIERED_RANKS.indexOf(String(rank == null ? '' : rank).trim()) >= 0;
const leagueSegmentValue = (rank, raw) => {
    if (!leagueRankHasSegment(rank)) return null;
    const s = String(raw == null ? '' : raw).trim();
    if (!s) return null;
    const n = Number(s);
    return Number.isInteger(n) && n >= 1 && n <= 9 ? n : null;
};

/* 势力/分组默认值：人物数据里没存时使用（存进 book/characters-data.json 后以数据为准） */
const DEFT_FACTIONS = [
    { name: '九牧联盟', color: '#2b6cb0' },
    { name: '荒野', color: '#2f855a' }
];
const DEFT_GROUPS = [];

/* 分组/势力颜色候选盘（作家助手同款思路：建组时点色块选色） */
const ORG_PALETTE = ['#e53e3e', '#dd6b20', '#d69e2e', '#38a169', '#38b2ac', '#3182ce', '#5a67d8', '#9f7aea', '#d53f8c', '#718096', '#2f855a', '#b7791f'];

/* 按名字取稳定颜色：新建势力/分组没选色时的兜底，同名永远同色 */
function orgAutoColor(name) {
    let h = 0;
    const s = String(name || '');
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return ORG_PALETTE[h % ORG_PALETTE.length];
}

function normalizeOrgList(list, deft) {
    const arr = Array.isArray(list) ? list : deft;
    return (arr || []).map(o => ({
        name: String((o && o.name) || '').trim(),
        color: String((o && o.color) || '').trim() || orgAutoColor((o && o.name) || '')
    })).filter(o => o.name);
}

/* 关系预设默认表：rev = 在对方档案里自动补的反向关系（没有 rev 的关系不做反向同步）。
   实际可用的预设表存在 book/characters-data.json 的 relationPresets 里，可增删、可关默认；
   数据里没有这个字段（旧数据）时回退到这张 15 条内置表，行为与以前完全一致。 */
const DEFT_REL_PRESETS = [
    { name: '师父', rev: '徒弟' },
    { name: '徒弟', rev: '师父' },
    { name: '父亲', rev: '子女' },
    { name: '母亲', rev: '子女' },
    { name: '子女', rev: '父母' },
    { name: '兄弟', rev: '兄弟' },
    { name: '姐妹', rev: '姐妹' },
    { name: '兄妹', rev: '兄妹' },
    { name: '夫妻', rev: '夫妻' },
    { name: '挚友', rev: '挚友' },
    { name: '同门', rev: '同门' },
    { name: '上下级', rev: '上下级' },
    { name: '宿敌', rev: '宿敌' },
    { name: '仇敌', rev: '仇敌' },
    { name: '契约搭档', rev: '契约搭档' }
].map(p => ({ name: p.name, rev: p.rev, isDefault: true }));

const cloneRelPresets = () => DEFT_REL_PRESETS.map(p => ({ name: p.name, rev: p.rev, isDefault: p.isDefault }));

/* 关系预设归一：只认 name 非空、同名只留第一条；isDefault 只有显式 false 才算「关掉默认」。
   传进来的不是数组（旧数据没这字段）才回退内置 15 条；传空数组是用户把预设全删了，就真的空着。 */
function normalizeRelationPresets(list) {
    if (!Array.isArray(list)) return cloneRelPresets();
    const seen = new Set();
    const out = [];
    list.forEach(item => {
        const name = String((item && item.name) || '').trim();
        if (!name || seen.has(name)) return;
        seen.add(name);
        out.push({
            name: name,
            rev: String((item && item.rev) || '').trim(),
            isDefault: !(item && item.isDefault === false)
        });
    });
    return out;
}

/* 联盟编号历程统一口径：{date, rank, segment, no, reason}。
   旧数据 {no, at, note} 一次性映射：date=at、reason=note、rank=""、segment=null。
   保存只写新字段，不再写 at / note；枢座及以上 segment 强制 null。 */
function normalizeLeagueNoHistory(list) {
    return (Array.isArray(list) ? list : []).map(h => {
        if (!h) return null;
        const rank = String(h.rank == null ? '' : h.rank).trim();
        return {
            date: String(h.date != null ? h.date : (h.at != null ? h.at : '')).trim(),
            rank: rank,
            segment: leagueSegmentValue(rank, h.segment),
            no: String(h.no == null ? '' : h.no).trim(),
            reason: String(h.reason != null ? h.reason : (h.note != null ? h.note : '')).trim()
        };
    }).filter(h => h && h.no);
}

function normalizeCharacter(c) {
    const p = Object.assign({}, c || {});
    p.id = String(p.id == null ? '' : p.id);
    p.name = String(p.name == null ? '' : p.name);
    p.title = String(p.title == null ? '' : p.title);
    p.faction = String(p.faction == null ? '' : p.faction);
    p.birthplace = String(p.birthplace == null ? '' : p.birthplace);
    p.position = String(p.position == null ? '' : p.position);
    /* 认证三维：空值统一存 null，避免把「未填」落成 0 */
    const numOrNull = (v) => {
        if (v === null || v === undefined || String(v).trim() === '') return null;
        const n = Number(v);
        return isFinite(n) ? n : null;
    };
    p.body = numOrNull(p.body);
    p.spirit = numOrNull(p.spirit);
    p.energy = numOrNull(p.energy);
    /* 联盟编号（默认展示，随联盟实力晋升变化）与国际编号（跨联盟通用，选填） */
    p.leagueNo = String(p.leagueNo == null ? '' : p.leagueNo).trim();
    p.intlNo = String(p.intlNo == null ? '' : p.intlNo).trim();
    p.money = Number(p.money) || 0;
    p.inventory = Array.isArray(p.inventory)
        ? p.inventory.map(it => {
            const row = (typeof it === 'string') ? { name: it, note: '' } : (it || {});
            const q = parseInt(row.qty, 10);
            return {
                itemId: String(row.itemId || '').trim(),
                name: String(row.name || '').trim(),
                qty: (isFinite(q) && q > 0) ? q : 1,
                note: String(row.note || '')
            };
        }).filter(it => it.itemId || it.name || it.note)
        : [];
    p.vowIds = Array.isArray(p.vowIds) ? p.vowIds.map(String).filter(Boolean) : (Array.isArray(p.petIds) ? p.petIds.map(String).filter(Boolean) : []);
    p.bio = String(p.bio == null ? '' : p.bio);
    p.background = String(p.background == null ? '' : p.background);
    p.personality = String(p.personality == null ? '' : p.personality);
    p.relations = String(p.relations == null ? '' : p.relations);
    p.links = Array.isArray(p.links)
        ? p.links.map(l => ({
            id: String((l && (l.id || l.targetId)) || '').trim(),
            rel: String((l && l.rel) || '').trim(),
            note: String((l && l.note) || '').trim()
        })).filter(l => l.id)
        : [];
    p.appearance = String(p.appearance == null ? '' : p.appearance);
    p.avatar = String(p.avatar == null ? '' : p.avatar);
    /* 圆头像：上传立绘时由前端裁头生成，384×384 透明 PNG；老数据没有就留空，前台回落到整图 */
    p.avatarFace = String(p.avatarFace == null ? '' : p.avatarFace);
    /* 联盟编号变更记录：[{ date, rank, segment, no, reason }]，旧值在前（新值 push 到末尾） */
    p.leagueNoHistory = normalizeLeagueNoHistory(p.leagueNoHistory);
    p.strength = String(p.strength == null ? '' : p.strength);
    p.notes = String(p.notes == null ? '' : p.notes);
    /* 自定义分组（groupId 对应分组列表里的 name）与自定义属性（[{label, value}]，作家助手式自由字段） */
    p.groupId = String(p.groupId == null ? '' : p.groupId).trim();
    p.customFields = Array.isArray(p.customFields)
        ? p.customFields.map(f => ({
            label: String((f && f.label) || '').trim(),
            value: String((f && f.value) || '')
        })).filter(f => f.label)
        : [];
    p.milestones = Array.isArray(p.milestones)
        ? p.milestones.map(m => ({
            chapter: String((m && m.chapter) || '').trim(),
            title: String((m && m.title) || '').trim(),
            date: String((m && m.date) || '').trim(),
            note: String((m && m.note) || '').trim()
        })).filter(m => m.title || m.chapter || m.date)
        : [];
    return p;
}

VowmonData.ready(['characters', 'individuals'], { fresh: true }).then(function () {

const app = createApp({
    setup() {
        const config = ref({ token: '', owner: '', dataRepos: 'vowmon_data', imgRepos: 'vowmon_imgs', imgCdnBase: '' });

        const characters = ref([]);
        const individuals = ref([]);
        const isSyncing = ref(false);

        /* --------------------------------- 势力 / 分组 / 默认字段模板（存在 book/characters-data.json 里，随人物一起同步） */
        const factions = ref(normalizeOrgList(null, DEFT_FACTIONS));
        const groups = ref(normalizeOrgList(null, DEFT_GROUPS));
        /* 默认字段模板：勾选「默认」的字段名，新建人物自动带出 */
        const fieldTemplates = ref([]);
        /* 关系预设表：存进 characters 数据随人物一起同步；可增删、可关「默认」 */
        const relationPresets = ref(cloneRelPresets());

        const showModal = ref(false);
        const isEdit = ref(false);
        const editIndex = ref(-1);
        const deleteTargetIndex = ref(-1);
        const showVowModal = ref(false);
        const vowSearchInput = ref('');

        const defaultForm = () => ({
            id: '', name: '', title: '', faction: '', birthplace: '', position: '', leagueNo: '', intlNo: '', money: 0,
            body: null, spirit: null, energy: null,
            inventory: [], vowIds: [], links: [],
            bio: '', background: '', personality: '', relations: '', appearance: '', strength: '',
            avatar: '', avatarFace: '', leagueNoHistory: [], milestones: [], groupId: '', customFields: []
        });
        const form = ref(defaultForm());

        /* ---------------- VOW-171：联动物资（只读；数量唯一来源 book/inventory-data.json） ---------------- */
        const invItems = ref([]);
        const invDay = ref((window.VowDateUtil && window.VowDateUtil.today) ? window.VowDateUtil.today() : '2333-03-01');
        const invReady = ref(false);

        /* VOW-226：图鉴物品目录（默认款 + 定制款），供人物物品栏选择器使用 */
        const itemCatalog = ref([]);
        const readItemCatalog = () => {
            let list = null;
            try { list = window.VowmonData ? VowmonData.get('items') : null; } catch (e) { list = null; }
            if (!Array.isArray(list)) {
                try {
                    const m = window.VowmonStore && VowmonStore.getMirror ? VowmonStore.getMirror('items') : null;
                    if (m && Array.isArray(m.items)) list = m.items;
                } catch (e) { list = null; }
            }
            if (!Array.isArray(list) && typeof allItemsData !== 'undefined' && Array.isArray(allItemsData)) list = allItemsData;
            if (Array.isArray(list)) {
                itemCatalog.value = list.map(it => ({
                    id: String((it && it.id) || '').trim(),
                    name: String((it && it.name) || '').trim(),
                    baseItemId: String((it && it.baseItemId) || '').trim()
                })).filter(it => it.id);
                return true;
            }
            return false;
        };
        const itemOptions = computed(() => [{
            value: '', label: '不关联图鉴物品（手填名称）', hint: ''
        }].concat(itemCatalog.value.map(it => ({
            value: it.id,
            label: it.name || it.id,
            hint: it.baseItemId ? '定制款' : ''
        }))));
        const onInventoryItemPick = (row, itemId) => {
            if (!row) return;
            row.itemId = String(itemId || '');
            if (row.itemId) {
                const hit = itemCatalog.value.find(it => it.id === row.itemId);
                row.name = hit ? hit.name : '';
                if (!(parseInt(row.qty, 10) > 0)) row.qty = 1;
            } else {
                row.name = '';
            }
        };
        const invCore = () => window.VowInventoryCore || null;

        const loadInventory = () => {
            let list = null;
            try { list = window.VowmonData ? VowmonData.get('inventory') : null; } catch (e) { list = null; }
            if (!Array.isArray(list)) {
                try {
                    const m = window.VowmonStore && VowmonStore.getMirror ? VowmonStore.getMirror('inventory') : null;
                    if (m && Array.isArray(m.items)) list = m.items;
                } catch (e) { list = null; }
            }
            if (Array.isArray(list)) { invItems.value = list; invReady.value = true; }
            try {
                if (window.VowDateUtil && VowDateUtil.today) invDay.value = VowDateUtil.today();
            } catch (e) { /* 用回退故事日 */ }
            return invReady.value;
        };

        const invDayLabel = computed(() => {
            const C = invCore();
            if (!C) return '';
            const p = C.parseKey(invDay.value);
            return p ? (p.y + ' 年 ' + p.m + ' 月 ' + p.d + ' 日') : '';
        });

        /* 当前编辑人物的联动物资：按故事日算出来的余量 / 状态（只读） */
        const linkedInventory = computed(() => {
            const C = invCore();
            const id = String((form.value && form.value.id) || '');
            if (!C || !id || !invItems.value.length) return [];
            const today = C.idxOf(invDay.value);
            if (today == null) return [];
            return invItems.value
                .filter(it => String((it && it.ownerId) || '') === id)
                .map(it => {
                    const item = C.normItem(it);
                    const row = C.computeItem(item, today);
                    let daysText;
                    if (row.remainQ <= 0) {
                        daysText = row.zeroVia === 'exp'
                            ? (row.exhaustText && row.exhaustText !== '—' ? ('已于 ' + row.exhaustText + ' 过期') : '已经过期')
                            : (row.exhaustText && row.exhaustText !== '—' ? ('已于 ' + row.exhaustText + ' 吃完') : '还没登记批次');
                    } else if (row.daysLeft != null) daysText = /天/.test(row.headBadge.text)
                        ? ('耗尽日 ' + row.exhaustText)                       /* 状态标已经写了「N 天后吃完」，这里只补日期 */
                        : (row.daysLeft + ' 天后耗尽（' + row.exhaustText + '）');
                    else daysText = '余量够用';
                    return {
                        id: item.id, name: item.name || '未命名物资',
                        remainText: row.remainText,
                        /* 总量 = 余量 + 已用 + 损耗（各批次原始数量合计），和物资库存页指标条的「总量」同一口径 */
                        totalText: C.qText(row.remainQ + row.consumedQ + row.expiredQ),
                        statusCls: row.headBadge.cls, statusText: row.headBadge.text,
                        daysText: daysText
                    };
                });
        });

        /* 列表上的「联动物资 N 件」小标：按角色 id 提前算好，避免模板里重复计算 */
        const invCounts = computed(() => {
            const out = {};
            invItems.value.forEach(it => {
                const k = String((it && it.ownerId) || '');
                if (!k) return;
                out[k] = (out[k] || 0) + 1;
            });
            return out;
        });
        const invCountOf = (id) => invCounts.value[String(id || '')] || 0;

        /* ------------------------------------------------------- 图片工具 */
        let imgBase = '';
        let imgVer = '';
        try {
            const cfg = JSON.parse(localStorage.getItem('vowmon_sync_config') || '{}') || {};
            const siteCfg = window.VOWMON_SITE_CONFIG || {};
            const raw = String(cfg.imgCdnBase || siteCfg.imgCdnBase || '').trim().replace(/\/+$/, '');
            imgBase = raw ? raw + '/' : '';
            imgVer = String(cfg.imgVer || siteCfg.imgVer || '').trim();
        } catch (e) { imgBase = ''; imgVer = ''; }
        const getImgUrl = (path) => {
            if (!path) return '';
            if (/^(https?:)?\/\//i.test(path) || String(path).indexOf('data:') === 0) return path;
            const rel = imgBase + String(path).replace(/^\/+/, '');
            return imgVer ? rel + '?v=' + encodeURIComponent(imgVer) : rel;
        };

        /* ------------------------------------------------- 人物立绘上传 */
        const avatarUploading = ref(false);
        const avatarInput = ref(null);

        /* 圆头像边长：输出固定 384×384，透明底保留 */
        const FACE_SIZE = 384;
        /* 从压缩后的 PNG 里读 alpha 通道求非透明包围盒，再从 bbox 顶部取 1:1 方形裁成圆头像。
           纯前端处理，不依赖外部服务；整张不透明的图 bbox 即整张画布，同样按顶部 34% 裁头。 */
        const cropAvatarFace = (base64Png) => new Promise((resolve, reject) => {
            const im = new Image();
            im.onload = () => {
                try {
                    const w = im.naturalWidth || im.width;
                    const h = im.naturalHeight || im.height;
                    if (!w || !h) throw new Error('立绘尺寸异常，无法裁头像');
                    const src = document.createElement('canvas');
                    src.width = w; src.height = h;
                    const sc = src.getContext('2d');
                    sc.clearRect(0, 0, w, h);
                    sc.drawImage(im, 0, 0, w, h);
                    const px = sc.getImageData(0, 0, w, h).data;

                    let minX = w, minY = h, maxX = -1, maxY = -1;
                    for (let y = 0; y < h; y++) {
                        const row = y * w * 4;
                        for (let x = 0; x < w; x++) {
                            if (px[row + x * 4 + 3] > 8) {
                                if (x < minX) minX = x;
                                if (x > maxX) maxX = x;
                                if (y < minY) minY = y;
                                if (y > maxY) maxY = y;
                            }
                        }
                    }
                    if (maxX < 0) { minX = 0; minY = 0; maxX = w - 1; maxY = h - 1; }

                    const bboxW = maxX - minX + 1;
                    const bboxH = maxY - minY + 1;
                    /* 高度取 bbox 高的 34%（大约头 + 肩）；不小于 96px 逻辑；宽不足时按 bbox 宽收窄 */
                    let side = Math.max(96, Math.min(bboxW, bboxH * 0.34));
                    side = Math.min(side, bboxW, w, h);
                    side = Math.max(1, Math.round(side));
                    let sx = Math.round((minX + maxX) / 2 - side / 2);
                    sx = Math.max(0, Math.min(w - side, sx));
                    let sy = Math.round(minY);
                    sy = Math.max(0, Math.min(h - side, sy));

                    const out = document.createElement('canvas');
                    out.width = FACE_SIZE; out.height = FACE_SIZE;
                    const oc = out.getContext('2d');
                    oc.imageSmoothingEnabled = true;
                    oc.imageSmoothingQuality = 'high';
                    oc.clearRect(0, 0, FACE_SIZE, FACE_SIZE);
                    oc.drawImage(src, sx, sy, side, side, 0, 0, FACE_SIZE, FACE_SIZE);

                    resolve({
                        base64: out.toDataURL('image/png').split(',')[1] || '',
                        box: { x: sx, y: sy, side: side, bboxW: bboxW, bboxH: bboxH, canvasW: w, canvasH: h }
                    });
                } catch (err) { reject(err); }
            };
            im.onerror = () => reject(new Error('立绘解码失败，请换一张 PNG / JPG 再试'));
            im.src = 'data:image/png;base64,' + base64Png;
        });

        const triggerAvatarUpload = () => {
            if (!config.value.token || !config.value.owner || !config.value.imgRepos) {
                VowmonDialog.alert('请先在「精灵管理 → 同步配置」里填写 Token、用户名和图片仓库名。', {
                    type: 'warning', title: '还没配置好'
                });
                return;
            }
            if (avatarInput.value) avatarInput.value.click();
        };
        const handleAvatarUpload = async (event) => {
            const file = event.target.files && event.target.files[0];
            if (!file) return;
            avatarUploading.value = true;
            try {
                if (!window.ImageUtils) throw new Error('图片处理模块未加载，请强制刷新页面（Ctrl + F5）后重试');
                const img = await ImageUtils.compressToPng(file, 1024);
                const face = await cropAvatarFace(img.base64);
                const repo = String(config.value.imgRepos || '').split(',')[0].trim();
                if (!repo) throw new Error('请先在【同步配置】中填写图片仓库名');
                const id = String(form.value.id || '').trim() || ('char-' + Date.now());
                const path = 'characters/' + id + '.png';
                const facePath = 'characters/' + id + '-face.png';
                await GitHubSync.uploadFile(
                    config.value.token, config.value.owner, repo,
                    path, img.base64, 'Upload character portrait: ' + path, true
                );
                await GitHubSync.uploadFile(
                    config.value.token, config.value.owner, repo,
                    facePath, face.base64, 'Upload character face: ' + facePath, true
                );
                form.value.avatar = path;
                form.value.avatarFace = facePath;
                VowmonDialog.toast('立绘已上传：' + path + '\n圆头像：' + facePath + '（384×384 透明底）\n原图 ' + img.canvasSize + '×' + img.canvasSize + '（' + ImageUtils.formatBytes(img.bytes) + '）', 'success', { duration: 4200 });
            } catch (err) {
                VowmonDialog.alert('立绘上传失败，请检查 Token 权限 / 图片仓库名。', {
                    type: 'danger', title: '上传失败',
                    detail: err && err.message ? err.message : String(err)
                });
            } finally {
                avatarUploading.value = false;
                event.target.value = '';
            }
        };
        const clearAvatar = () => { form.value.avatar = ''; form.value.avatarFace = ''; };

        /* ------------------------------------------------------------- 工具 */
        const indById = computed(() => {
            const m = new Map();
            (individuals.value || []).forEach(p => m.set(String(p.id), p));
            return m;
        });
        const vowMap = computed(() => {
            const m = new Map();
            (typeof allVowsData !== 'undefined' && Array.isArray(allVowsData) ? allVowsData : [])
                .forEach(p => m.set(String(p.id), p));
            return m;
        });
        const speciesLabel = (id) => {
            const s = vowMap.value.get(String(id));
            return s ? (s.name + ' #' + s.id) : (id ? '#' + id : '未关联种族');
        };
        const speciesImageOf = (p) => {
            const s = vowMap.value.get(String(p && p.speciesId));
            return s && s.image ? getImgUrl(s.image) : '';
        };
        /* 昵称选填：没起昵称就直接叫种族名 */
        const indLabel = (p) => {
            const nick = p && p.nickname && String(p.nickname).trim();
            if (nick) return nick + (p.speciesId ? '（' + speciesLabel(p.speciesId) + '）' : '');
            return p.speciesId ? speciesLabel(p.speciesId) : '未命名精灵';
        };
        const pickedVows = computed(() => form.value.vowIds.map(id => indById.value.get(String(id))).filter(Boolean));
        const vowsOf = (c) => (c.vowIds || []).map(id => indById.value.get(String(id))).filter(Boolean);

        /* 势力配色：优先用「势力管理」里配置的颜色，没配置的势力按名字取稳定色 */
        const factionColor = (f) => {
            const hit = factions.value.find(o => o.name === f);
            if (hit) return hit.color;
            return f ? orgAutoColor(f) : '#d69e2e';
        };
        /* 分组配色 / 名称 */
        const groupInfo = (id) => groups.value.find(o => o.name === id) || null;
        const groupColor = (id) => {
            const g = groupInfo(id);
            return g ? g.color : (id ? orgAutoColor(id) : '#a0aec0');
        };

        /* ------------------------------------ 势力管理 / 分组管理 弹窗 */
        const showOrgModal = ref('');   // '' | 'faction' | 'group'
        const orgDraft = ref({ name: '', color: ORG_PALETTE[5] });
        const openOrgModal = (kind) => {
            showOrgModal.value = kind;
            orgDraft.value = { name: '', color: ORG_PALETTE[(factions.value.length + groups.value.length) % ORG_PALETTE.length] };
        };
        const orgListOf = (kind) => (kind === 'faction' ? factions : groups);
        const addOrg = (kind) => {
            const name = String(orgDraft.value.name || '').trim();
            if (!name) { VowmonDialog.toast('请先填写名称', 'warning'); return; }
            const list = orgListOf(kind).value;
            if (list.some(o => o.name === name)) { VowmonDialog.toast('已有同名' + (kind === 'faction' ? '势力' : '分组'), 'warning'); return; }
            list.push({ name: name, color: orgDraft.value.color || orgAutoColor(name) });
            orgDraft.value = { name: '', color: ORG_PALETTE[list.length % ORG_PALETTE.length] };
            saveLocal();
        };
        /* 点「完成」：输入框里还留着没提交的名字，先落库再关（不然用户填了名字点完成会觉得没生效） */
        const finishOrgModal = () => {
            const kind = showOrgModal.value;
            const name = String(orgDraft.value.name || '').trim();
            if (kind && name) addOrg(kind);
            showOrgModal.value = '';
            orgDraft.value = { name: '', color: ORG_PALETTE[5] };
        };
        const delOrg = (kind, name) => {            const list = orgListOf(kind).value;
            const i = list.findIndex(o => o.name === name);
            if (i < 0) return;
            const label = kind === 'faction' ? '势力' : '分组';
            VowmonDialog.confirm('删除「' + VowmonDialog.esc(name) + '」这个' + label + '？<br>人物档案里的' + label + '名字不会被改动，只是不再有专属颜色。', {
                type: 'danger', title: '删除' + label, okText: '删除', html: true
            }).then((ok) => {
                if (ok) { list.splice(i, 1); saveLocal(); }
            });
        };
        const setOrgColor = (kind, name, color) => {
            const hit = orgListOf(kind).value.find(o => o.name === name);
            if (hit) { hit.color = color; saveLocal(); }
        };
        const renameOrg = (kind, oldName, newName) => {
            const name = String(newName || '').trim();
            if (!name || name === oldName) return;
            const list = orgListOf(kind).value;
            if (list.some(o => o.name === name && o.name !== oldName)) { VowmonDialog.toast('已有同名' + (kind === 'faction' ? '势力' : '分组'), 'warning'); return; }
            const hit = list.find(o => o.name === oldName);
            if (!hit) return;
            hit.name = name;
            /* 同步改所有引用这个势力/分组的人物 */
            if (kind === 'faction') {
                characters.value.forEach(c => { if (c.faction === oldName) c.faction = name; });
            } else {
                characters.value.forEach(c => { if (c.groupId === oldName) c.groupId = name; });
            }
            saveLocal();
        };
        /* 表单下拉选项：vow-select creatable 模式，可直接输入新名称（保存时自动建档） */
        const factionOptions = computed(() => factions.value.map(o => ({ value: o.name, label: o.name })));
        const groupOptions = computed(() => groups.value.map(o => ({ value: o.name, label: o.name })));
        /* 保存时把新输入的势力/分组自动登记进列表 */
        const ensureOrg = (kind, name) => {
            const n = String(name || '').trim();
            if (!n) return;
            const list = orgListOf(kind).value;
            if (!list.some(o => o.name === n)) {
                list.push({ name: n, color: orgAutoColor(n) });
            }
        };

        /* ------------------------------------ 列表视图：平铺 / 按势力 / 按分组 */
        const viewMode = ref('flat');
        const orgSections = (kind) => {
            const list = orgListOf(kind).value;
            return list.map(o => ({
                key: kind + '-' + o.name,
                title: o.name,
                color: o.color,
                items: filteredList.value.filter(c => (kind === 'faction' ? c.faction : c.groupId) === o.name)
            })).filter(s => s.items.length)
              .concat([{
                  key: kind + '-none',
                  title: '未设置' + (kind === 'faction' ? '势力' : '分组'),
                  color: '#a0aec0',
                  items: filteredList.value.filter(c => !(kind === 'faction' ? c.faction : c.groupId))
              }]).filter(s => s.items.length);
        };
        const displaySections = computed(() => {
            if (viewMode.value === 'faction') return orgSections('faction');
            if (viewMode.value === 'group') return orgSections('group');
            return [{ key: 'flat', title: '', color: '', items: filteredList.value }];
        });
        const avatarChar = (name) => (String(name || '').trim().charAt(0) || '？');
        const avatarColor = (name) => {
            let h = 0;
            const s = String(name || '');
            for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
            return AVATAR_COLORS[h % AVATAR_COLORS.length];
        };

        const fmtMoney = (n) => Number(n || 0).toLocaleString('zh-CN');

        const nextId = () => {
            let max = 0;
            characters.value.forEach(item => {
                const num = parseInt(String(item.id || '').replace(/\D/g, ''), 10);
                if (!isNaN(num) && num > max) max = num;
            });
            return 'cha' + String(max + 1).padStart(3, '0');
        };

        const saveLocal = () => {
            if (window.VowmonStore) {
                VowmonStore.save('characters', { characters: characters.value, factions: factions.value, groups: groups.value, fieldTemplates: fieldTemplates.value, relationPresets: relationPresets.value });
            }
        };

        /* VOW-190：把页内 individuals 写回「御兽精灵」本机镜像并标脏。
           以现有镜像为底，只替换 individuals，保住 fieldTemplates / groups；没有镜像时才用全局数据拼一份完整 bag。 */
        const saveIndividualsBag = () => {
            if (!window.VowmonStore) return;
            const mirror = VowmonStore.getMirror('individuals');
            const bag = (mirror && typeof mirror === 'object' && !Array.isArray(mirror)) ? Object.assign({}, mirror) : {};
            bag.individuals = JSON.parse(JSON.stringify(individuals.value));
            if (!Array.isArray(bag.fieldTemplates)) bag.fieldTemplates = [];
            if (!Array.isArray(bag.groups)) bag.groups = (typeof allIndividualGroups !== 'undefined' && Array.isArray(allIndividualGroups)) ? allIndividualGroups : [];
            VowmonStore.save('individuals', bag);
        };

        /* ------------------------------------------------------------- 列表 */
        const searchName = ref('');
        const filteredList = computed(() => {
            const kw = searchName.value.trim().toLowerCase();
            if (!kw) return characters.value;
            return characters.value.filter(c =>
                [c.name, c.faction, c.title, c.bio].join(' ').toLowerCase().includes(kw)
            );
        });
        const indexOfItem = (item) => characters.value.indexOf(item);

        /* ------------------------------------------------------------ 统计 */
        const vowTotal = computed(() =>
            characters.value.reduce((a, c) => a + (c.vowIds || []).length, 0)
        );
        const totalMoney = computed(() =>
            characters.value.reduce((a, c) => a + (Number(c.money) || 0), 0)
        );

        /* ------------------------------------------------------------- 编辑 */
        const openEditor = (item, index) => {
            if (item && typeof index === 'number') {
                isEdit.value = true;
                editIndex.value = index;
                form.value = normalizeCharacter(item);
                form.value.inventory.forEach(r => {
                    if (!r.itemId) return;
                    const hit = itemCatalog.value.find(it => it.id === r.itemId);
                    if (hit) r.name = hit.name;
                    if (!(r.qty > 0)) r.qty = 1;
                });
            } else {
                isEdit.value = false;
                editIndex.value = -1;
                form.value = defaultForm();
                form.value.id = nextId();
                /* 新人物自动带出「默认字段」模板 */
                form.value.customFields = fieldTemplates.value.map(l => ({ label: l, value: '' }));
            }
            showVowModal.value = false;
            showModal.value = true;
        };

        const addInventory = () => { form.value.inventory.push({ itemId: '', name: '', qty: 1, note: '' }); };
        const addMilestone = () => { form.value.milestones.push({ chapter: '', title: '', date: '', note: '' }); };

        /* ------------------------------------ 自定义属性（作家助手式自由字段） */
        const addCustomField = (label) => {
            form.value.customFields.push({ label: String(label || '').trim(), value: '' });
        };
        const removeCustomField = (i) => { form.value.customFields.splice(i, 1); };
        /* 全档案出现过的自定义字段名 + 默认模板，作为快捷按钮点一下就加一行 */
        const knownFieldLabels = computed(() => {
            const set = new Set(fieldTemplates.value);
            characters.value.forEach(c => (c.customFields || []).forEach(f => { if (f.label) set.add(f.label); }));
            /* 排除当前人物已加的，避免重复 */
            const mine = new Set((form.value.customFields || []).map(f => f.label));
            return [...set].filter(l => !mine.has(l));
        });
        /* 该字段是否已被设为「新人物默认」 */
        const isTemplateField = (label) => fieldTemplates.value.includes(label);
        /* 切换「新人物默认」：开 = 记入模板，新人物自动带上；关 = 从模板移除 */
        const toggleTemplateField = (label) => {
            const l = String(label || '').trim();
            if (!l) return;
            const i = fieldTemplates.value.indexOf(l);
            if (i > -1) {
                fieldTemplates.value.splice(i, 1);
                saveLocal();
                VowmonDialog.toast('已取消「' + l + '」的默认字段，以后新建人物不再自动带上', 'success');
            } else {
                fieldTemplates.value.push(l);
                saveLocal();
                VowmonDialog.toast('已设为默认字段：以后新建人物会自动带上「' + l + '」\n改完记得点「一键同步」推到仓库', 'success', { duration: 3200 });
            }
        };
        /* 把某个字段（名 + 内容）填充到所有人物：没有该字段的补上，已有同名的不覆盖 */
        const applyFieldToAll = (label) => {
            const l = String(label || '').trim();
            if (!l) return;
            const src = (form.value.customFields || []).find(f => f.label === l);
            VowmonDialog.confirm(
                '把字段「' + VowmonDialog.esc(l) + '」添加到全部 <b class="font-num">' + characters.value.length + '</b> 位人物？<br>已经有这个字段的人物不会被覆盖。',
                { type: 'info', title: '同步到所有人物', okText: '全部添加', html: true }
            ).then((ok) => {
                if (!ok) return;
                let n = 0;
                characters.value.forEach((c, idx) => {
                    const fields = Array.isArray(c.customFields) ? c.customFields : [];
                    if (fields.some(f => f.label === l)) return;
                    fields.push({ label: l, value: src ? src.value : '' });
                    characters.value.splice(idx, 1, normalizeCharacter(Object.assign({}, c, { customFields: fields })));
                    n++;
                });
                if (n) saveLocal();
                VowmonDialog.toast(n ? '已为 ' + n + ' 位人物添加字段「' + l + '」' : '所有人物都已有这个字段', 'success');
            });
        };

        /* ------------------------------------------------- 联盟编号变更记录 */
        const todayStr = () => {
            if (window.VowDateUtil && window.VowDateUtil.today) return window.VowDateUtil.today();
            const d = new Date();
            const p = (n) => String(n).padStart(2, '0');
            return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
        };
        const blankLeagueDraft = () => ({ date: '', rank: '', segment: '', no: '', reason: '' });
        const lhDraft = ref(blankLeagueDraft());
        /* 历史行直接编辑原对象：_i 指回 form.leagueNoHistory 下标，删除时不会错位 */
        const leagueHistoryView = computed(() => {
            const list = Array.isArray(form.value.leagueNoHistory) ? form.value.leagueNoHistory : [];
            return list.map((h, i) => ({ row: h, _i: i }));
        });
        const setLeagueRank = (row, rank) => {
            if (!row) return;
            row.rank = String(rank == null ? '' : rank).trim();
            /* 枢座及以上没有段：切过去立即清空，保存时写 null */
            if (!leagueRankHasSegment(row.rank)) row.segment = null;
        };
        const setLeagueSegment = (row, value) => {
            if (!row) return;
            row.segment = leagueSegmentValue(row.rank, value);
        };
        const setDraftLeagueRank = (rank) => {
            lhDraft.value.rank = String(rank == null ? '' : rank).trim();
            if (!leagueRankHasSegment(lhDraft.value.rank)) lhDraft.value.segment = '';
        };
        const setDraftLeagueSegment = (value) => {
            lhDraft.value.segment = leagueRankHasSegment(lhDraft.value.rank) ? String(value == null ? '' : value) : '';
        };
        const addLeagueHistory = () => {
            const no = String(lhDraft.value.no || '').trim();
            if (!no) { VowmonDialog.toast('请填写编号', 'warning'); return; }
            if (!Array.isArray(form.value.leagueNoHistory)) form.value.leagueNoHistory = [];
            form.value.leagueNoHistory.push({
                date: String(lhDraft.value.date || '').trim(),
                rank: String(lhDraft.value.rank || '').trim(),
                segment: leagueSegmentValue(lhDraft.value.rank, lhDraft.value.segment),
                no: no,
                reason: String(lhDraft.value.reason || '').trim()
            });
            lhDraft.value = blankLeagueDraft();
        };
        const removeLeagueHistory = (i) => {
            if (Array.isArray(form.value.leagueNoHistory)) form.value.leagueNoHistory.splice(i, 1);
        };

        const saveItem = () => {
            if (!form.value.name || !String(form.value.name).trim()) {
                VowmonDialog.toast('请填写姓名', 'warning');
                return;
            }
            /* 新输入的势力 / 分组自动登记（作家助手式：直接打字就建档） */
            ensureOrg('faction', form.value.faction);
            ensureOrg('group', form.value.groupId);
            const item = normalizeCharacter(form.value);
            const prev = (isEdit.value && editIndex.value > -1) ? characters.value[editIndex.value] : null;
            const prevVowIds = (prev && typeof OwnerSync !== 'undefined') ? OwnerSync.readVowIds(prev) : [];
            const prevNo = prev ? String(prev.leagueNo || '').trim() : '';
            /* 联盟编号变了且新值非空才记一条；旧值先补成一条，防止第一次改号就把旧号丢掉 */
            if (item.leagueNo && item.leagueNo !== prevNo) {
                const today = todayStr();
                const list = item.leagueNoHistory;
                if (prevNo && !list.some(h => String(h.no) === prevNo)) {
                    list.unshift({ date: today, rank: '', segment: null, no: prevNo, reason: '旧编号（自动补录）' });
                }
                const last = list[list.length - 1];
                if (!last || String(last.no) !== item.leagueNo) {
                    list.push({
                        date: today,
                        rank: String(item.certRank || '').trim(),
                        segment: leagueSegmentValue(item.certRank, item.certSegment),
                        no: item.leagueNo,
                        reason: ''
                    });
                }
            }
            if (isEdit.value && editIndex.value > -1) {
                characters.value.splice(editIndex.value, 1, item);
            } else {
                characters.value.push(item);
            }
            /* 双向同步要知道「改之前」的关系，才能区分新增 / 改关系 / 删关系 */
            const prevLinks = (prev && Array.isArray(prev.links))
                ? prev.links.map(l => ({ id: String(l.id), rel: String(l.rel || ''), note: String(l.note || '') }))
                : [];
            syncReverseLinks(item, prevLinks);
            /* VOW-190：vowIds 变了 → 新增的精灵 ownerId 设为本人物（若原有旧主人，顺手从旧主人 vowIds 移除）；
               移出的仅当 ownerId 仍等于本人物才清空；精灵镜像真的有变化才写 + 标脏 */
            if (typeof OwnerSync !== 'undefined') {
                const synced = OwnerSync.applyVowIdsChange(individuals.value, characters.value, item.id, prevVowIds, item.vowIds);
                if (synced && synced.changed) saveIndividualsBag();
            }
            saveLocal();
            showModal.value = false;
            VowmonDialog.toast('已保存到本机，前台已生效。改完记得点「一键同步」推到仓库', 'success', { duration: 3600 });
        };

        const openDeleteConfirm = (index, name) => {
            deleteTargetIndex.value = index;
            VowmonDialog.confirm(
                '确定要删除御兽人物 <strong>' + VowmonDialog.esc(name || '') + '</strong> 吗？<br>他/她名下的御兽精灵档案不会被删除，但会变成「无主」状态。',
                { type: 'danger', title: '确认删除', okText: '确认删除', cancelText: '再想想', html: true }
            ).then((ok) => {
                if (ok && deleteTargetIndex.value > -1) {
                    const gone = characters.value[deleteTargetIndex.value];
                    const goneId = gone ? String(gone.id) : '';
                    characters.value.splice(deleteTargetIndex.value, 1);
                    /* 别人档案里指向他/她的关系一并清掉，避免留下悬空记录 */
                    if (goneId) {
                        characters.value = characters.value.map(c => {
                            const links = Array.isArray(c.links) ? c.links : [];
                            if (!links.some(l => String(l.id) === goneId)) return c;
                            return normalizeCharacter(Object.assign({}, c, {
                                links: links.filter(l => String(l.id) !== goneId)
                            }));
                        });
                    }
                    saveLocal();
                    /* VOW-190：被删人物名下的精灵 ownerId 清空（变成无主），别人名下的不动；精灵镜像真的有变化才写 + 标脏 */
                    if (goneId && typeof OwnerSync !== 'undefined') {
                        const synced = OwnerSync.clearOwnerOfCharacter(individuals.value, goneId);
                        if (synced && synced.changed) saveIndividualsBag();
                    }
                    VowmonDialog.toast('已删除', 'success');
                }
                deleteTargetIndex.value = -1;
            });
        };

        /* --------------------------------------------------------- 人物关系 */
        const showLinkModal = ref(false);
        const linkSearch = ref('');
        const activeRelIndex = ref(-1);
        const relInput = ref('');

        const linkChar = (id) => characters.value.find(c => String(c.id) === String(id)) || null;
        const linkName = (id) => {
            const c = linkChar(id);
            return c ? (c.name || '未命名') : '（已删除的人物）';
        };
        const linkTitle = (id) => {
            const c = linkChar(id);
            if (!c) return '';
            return [c.faction, c.title].filter(Boolean).join(' · ');
        };
        /* 可关联的人：排除自己，也排除已经连过的人 */
        const linkCandidates = computed(() => {
            const kw = linkSearch.value.trim().toLowerCase();
            const used = new Set((form.value.links || []).map(l => String(l.id)));
            return characters.value.filter(c => {
                if (String(c.id) === String(form.value.id)) return false;
                if (used.has(String(c.id))) return false;
                if (!kw) return true;
                return [c.name, c.faction, c.title, c.position].join(' ').toLowerCase().includes(kw);
            });
        });
        const openLinkModal = () => {
            linkSearch.value = '';
            showLinkModal.value = true;
        };
        const addLink = (c) => {
            if (!c) return;
            if ((form.value.links || []).some(l => String(l.id) === String(c.id))) {
                showLinkModal.value = false;
                return;
            }
            form.value.links.push({ id: String(c.id), rel: '', note: '' });
            activeRelIndex.value = form.value.links.length - 1;
            showLinkModal.value = false;
        };
        const removeLink = (i) => {
            form.value.links.splice(i, 1);
            if (activeRelIndex.value === i) activeRelIndex.value = -1;
            else if (activeRelIndex.value > i) activeRelIndex.value -= 1;
        };
        const toggleRelPicker = (i) => {
            activeRelIndex.value = activeRelIndex.value === i ? -1 : i;
            relInput.value = '';
            showMorePresets.value = false;
        };
        const setRel = (i, name) => {
            if (!form.value.links[i]) return;
            form.value.links[i].rel = String(name || '').trim();
            activeRelIndex.value = -1;
            relInput.value = '';
            showMorePresets.value = false;
        };
        const applyCustomRel = (i) => {
            const name = relInput.value.trim();
            if (!name) return;
            setRel(i, name);
        };

        /* ------------------------------------------- 关系预设：默认区 + 更多区 + 管理弹窗 */
        const defaultPresets = computed(() => relationPresets.value.filter(p => p.isDefault !== false));
        const morePresets = computed(() => relationPresets.value.filter(p => p.isDefault === false));
        const showMorePresets = ref(false);
        const toggleMorePresets = () => { showMorePresets.value = !showMorePresets.value; };

        const showRelPresetModal = ref(false);
        const blankRelPresetDraft = () => ({ name: '', rev: '' });
        const relPresetDraft = ref(blankRelPresetDraft());

        const openRelPresetModal = () => {
            relPresetDraft.value = blankRelPresetDraft();
            showRelPresetModal.value = true;
        };
        const relPresetNameExists = (name, except) =>
            relationPresets.value.some(p => p !== except && p.name === name);

        const addRelPreset = () => {
            const name = String(relPresetDraft.value.name || '').trim();
            const rev = String(relPresetDraft.value.rev || '').trim();
            if (!name) { VowmonDialog.toast('请先填写关系名称', 'warning'); return; }
            if (relPresetNameExists(name)) { VowmonDialog.toast('已有同名关系预设：' + name, 'warning'); return; }
            relationPresets.value.push({ name: name, rev: rev, isDefault: true });
            relPresetDraft.value = blankRelPresetDraft();
            saveLocal();
            VowmonDialog.toast('已添加关系预设「' + name + '」' + (rev ? '（反向：' + rev + '）' : '（不做反向同步）'), 'success', { duration: 2600 });
        };

        /* 改名：档案与当前表单里所有 rel 等于旧名的关系一起改，避免出现「预设叫新的、档案还是旧的」 */
        const renameRelPreset = (p, newName, ev) => {
            if (!p) return;
            const name = String(newName || '').trim();
            if (!name || name === p.name) {
                if (ev && ev.target) ev.target.value = p.name;
                return;
            }
            if (relPresetNameExists(name, p)) {
                if (ev && ev.target) ev.target.value = p.name;
                VowmonDialog.toast('已有同名关系预设：' + name, 'warning');
                return;
            }
            const old = p.name;
            p.name = name;
            let touched = 0;
            characters.value.forEach((c, idx) => {
                const links = Array.isArray(c.links) ? c.links : [];
                let hit = false;
                links.forEach(l => { if (String(l.rel) === old) { l.rel = name; hit = true; } });
                if (hit) {
                    characters.value.splice(idx, 1, normalizeCharacter(Object.assign({}, c, { links: links })));
                    touched++;
                }
            });
            (form.value.links || []).forEach(l => { if (String(l.rel) === old) l.rel = name; });
            saveLocal();
            VowmonDialog.toast(touched
                ? '已改名为「' + name + '」，并同步更新 ' + touched + ' 位人物的关系记录'
                : '已改名为「' + name + '」', 'success', { duration: 2600 });
        };

        const removeRelPreset = (p) => {
            if (!p) return;
            VowmonDialog.confirm(
                '删除关系预设「' + VowmonDialog.esc(p.name) + '」？<br>已经用了这个名字的人物关系不会被改动，只是这个胶囊不再出现在快捷区。',
                { type: 'danger', title: '删除预设', okText: '删除', cancelText: '算了', html: true }
            ).then(ok => {
                if (!ok) return;
                const i = relationPresets.value.indexOf(p);
                if (i < 0) return;
                relationPresets.value.splice(i, 1);
                saveLocal();
                VowmonDialog.toast('已删除预设「' + p.name + '」', 'success', { duration: 2200 });
            });
        };

        /* 开关「默认」：关掉只是不在快捷区直接铺开，仍能在「更多」里选到 */
        const toggleRelPresetDefault = (p) => {
            if (!p) return;
            p.isDefault = p.isDefault === false;
            showMorePresets.value = false;
            saveLocal();
            VowmonDialog.toast(p.isDefault ? '「' + p.name + '」已设为默认，展开关系时直接显示' : '「' + p.name + '」已取消默认，收进「更多」里', 'success', { duration: 2200 });
        };

        /* 反向关系就地改（输入框失焦 / 回车提交），去掉首尾空格后存本机 */
        const setRelPresetRev = (p, value) => {
            if (!p) return;
            const rev = String(value == null ? '' : value).trim();
            if (rev === p.rev) return;
            p.rev = rev;
            saveLocal();
            VowmonDialog.toast(rev ? '「' + p.name + '」的反向关系设为「' + rev + '」' : '「' + p.name + '」不再做反向同步', 'success', { duration: 2000 });
        };

        const isCustomRel = (rel) => {
            const r = String(rel || '').trim();
            return !!r && !relationPresets.value.some(p => p.name === r);
        };

        const revOf = (rel) => {
            const hit = relationPresets.value.find(p => p.name === rel);
            return hit ? (hit.rev || '') : '';
        };
        /* 保存时双向同步：A 那边新增 / 修改 / 移除关系，都同步写到对方档案里（最近一次保存为准） */
        const linkPairMap = (links) => {
            const m = new Map();
            (Array.isArray(links) ? links : []).forEach(l => {
                if (!l || l.id == null) return;
                const k = String(l.id);
                if (!m.has(k)) m.set(k, l);
            });
            return m;
        };
        /* 把对方的 links 写回 characters（走 normalizeCharacter，随后由 saveLocal / 一键同步落盘） */
        const writeBackLinks = (target, links) => {
            const idx = characters.value.indexOf(target);
            if (idx < 0) return;
            characters.value.splice(idx, 1, normalizeCharacter(Object.assign({}, target, { links: links })));
        };
        const syncReverseLinks = (saved, prevLinks) => {
            const savedId = String(saved.id);
            const prevMap = linkPairMap(prevLinks);
            const curMap = linkPairMap(saved.links);
            const ids = new Set(Array.from(prevMap.keys()).concat(Array.from(curMap.keys())));
            ids.forEach(id => {
                /* 自己和自己不成对，直接跳过 */
                if (id === savedId) return;
                const target = linkChar(id);
                if (!target) return;
                const cur = curMap.get(id);
                const old = prevMap.get(id);
                const curRel = cur ? String(cur.rel || '').trim() : '';
                const rev = curRel ? revOf(curRel) : '';
                const oldRev = old ? revOf(String(old.rel || '')) : '';
                let links = (Array.isArray(target.links) ? target.links : []).map(l => Object.assign({}, l));
                const mine = [];
                links.forEach((l, i) => { if (String(l.id) === savedId) mine.push(i); });
                if (rev) {
                    /* 反向关系：保证只有一条，rel 以本次保存为准，note 保留 */
                    if (mine.length) {
                        links[mine[0]].rel = String(rev).trim();
                        const dup = mine.slice(1);
                        links = links.filter((l, i) => dup.indexOf(i) < 0);
                    } else {
                        links.push({ id: savedId, rel: String(rev).trim(), note: '' });
                    }
                } else {
                    /* 没有反向关系：删掉 A→B 的关系时清掉对方指向 A 的条目；
                       无 rev 的自定义关系只存自己这边，若旧关系本来有反向则清掉旧的 */
                    const shouldDrop = (!cur && !!old) || (!!oldRev && (!cur || !curRel));
                    if (!shouldDrop || !mine.length) return;
                    links = links.filter(l => String(l.id) !== savedId);
                }
                writeBackLinks(target, links);
            });
        };

        /* --------------------------------------------------- 精灵关联（多选） */
        const filteredVows = computed(() => {
            const kw = vowSearchInput.value.trim().toLowerCase();
            const pool = individuals.value;
            if (!kw) return pool;
            return pool.filter(p =>
                [p.nickname, indLabel(p), speciesLabel(p.speciesId), String(p.id)].join(' ').toLowerCase().includes(kw)
            );
        });
        const toggleVow = (p) => {
            const id = String(p.id);
            const i = form.value.vowIds.indexOf(id);
            if (i > -1) form.value.vowIds.splice(i, 1);
            else form.value.vowIds.push(id);
        };
        const removeVow = (id) => {
            form.value.vowIds = form.value.vowIds.filter(x => x !== String(id));
        };
        const openVowModal = () => {
            vowSearchInput.value = '';
            showVowModal.value = true;
        };

        const closeModal = (target) => {
            if (target === 'edit') showModal.value = false;
            if (target === 'vow') showVowModal.value = false;
            if (target === 'link') showLinkModal.value = false;
        };

        /* ------------------------------------------------------------- 同步 */
        const targetRepos = () => String(config.value.dataRepos || '')
            .split(/[\s,，]+/).map(s => s.trim()).filter(Boolean);

        const syncToGitHub = async () => {
            if (!config.value.token || !config.value.owner || targetRepos().length === 0) {
                VowmonDialog.alert('请先在「精灵管理 → 同步配置」里填写 Token、用户名和数据仓库名', { type: 'warning', title: '还没配置好' });
                return;
            }
            isSyncing.value = true;
            try {
                // 先取云端当前版本做差异预览（文件不存在 = 首次同步，视为空）
                const remoteBag = await GitHubSync.downloadJson(config.value.token, config.value.owner, targetRepos()[0], 'book/characters-data.json');
                const res = await VowmonDiff.review({
                    mode: 'push',
                    sourceLabel: '本机草稿',
                    targetLabel: '云端仓库（' + targetRepos()[0] + '）',
                    sections: [{
                        label: '御兽人物',
                        local: characters.value,
                        remote: remoteBag && Array.isArray(remoteBag.characters) ? remoteBag.characters : [],
                        key: c => c.id,
                        name: c => c.name || c.id
                    }]
                });
                if (!res.ok) {
                    if (res.empty) VowmonDialog.toast('本机与云端内容一致，无需同步', 'info', { duration: 2600 });
                    return;
                }

                const content = JSON.stringify({ characters: res.sections[0].merged, factions: factions.value, groups: groups.value, fieldTemplates: fieldTemplates.value, relationPresets: relationPresets.value }, null, 1) + '\n';
                for (const repo of targetRepos()) {
                    await GitHubSync.uploadFile(config.value.token, config.value.owner, repo, 'book/characters-data.json', content, 'update characters data');
                }
                // 全选（完整同步）才清「未同步」标记
                if (res.all && window.VowmonStore) VowmonStore.markSynced('characters');
                VowmonDialog.toast('已上传 ' + res.count + ' 处修改，前台一两分钟后更新', 'success');
            } catch (err) {
                VowmonDialog.alert('同步失败，请检查 Token 权限和仓库名。', {
                    type: 'danger', title: '同步失败',
                    detail: err && err.message ? err.message : String(err)
                });
            } finally {
                isSyncing.value = false;
            }
        };

        const pullFromRepo = async () => {
            const cfg = config.value;
            const repo = targetRepos()[0];
            if (!cfg.token || !cfg.owner || !repo) {
                VowmonDialog.alert('请先在「精灵管理 → 同步配置」里填写 Token、用户名和数据仓库名', { type: 'warning', title: '还没配置好' });
                return;
            }
            isSyncing.value = true;
            try {
                const bag = await GitHubSync.downloadJson(cfg.token, cfg.owner, repo, 'book/characters-data.json');
                if (!bag || !Array.isArray(bag.characters)) throw new Error('仓库里没有 book/characters-data.json，或字段不是 characters 数组');

                // 弹出差异预览：每条修改可单独勾选是否覆盖本机
                const res = await VowmonDiff.review({
                    mode: 'pull',
                    sourceLabel: '云端仓库（' + repo + '）',
                    targetLabel: '本机草稿',
                    sections: [{
                        label: '御兽人物',
                        local: characters.value,
                        remote: bag.characters,
                        key: c => c.id,
                        name: c => c.name || c.id
                    }]
                });
                if (!res.ok) {
                    if (res.empty) VowmonDialog.toast('云端与本机内容一致，无需拉取', 'info', { duration: 2600 });
                    return;
                }

                characters.value = res.sections[0].merged.map(normalizeCharacter);
                factions.value = normalizeOrgList(bag.factions, DEFT_FACTIONS);
                groups.value = normalizeOrgList(bag.groups, DEFT_GROUPS);
                fieldTemplates.value = Array.isArray(bag.fieldTemplates) ? bag.fieldTemplates.map(String).filter(Boolean) : [];
                relationPresets.value = normalizeRelationPresets(bag.relationPresets);
                if (res.all && window.VowmonStore) VowmonStore.replace('characters', { characters: characters.value, factions: factions.value, groups: groups.value, fieldTemplates: fieldTemplates.value, relationPresets: relationPresets.value });
                else if (window.VowmonStore) VowmonStore.save('characters', { characters: characters.value, factions: factions.value, groups: groups.value, fieldTemplates: fieldTemplates.value, relationPresets: relationPresets.value });
                VowmonDialog.toast('已拉取 ' + res.count + ' 处修改（共 ' + characters.value.length + ' 位御兽人物）', 'success', { duration: 3200 });
            } catch (err) {
                VowmonDialog.alert('拉取失败，请检查 Token 权限和仓库名。', {
                    type: 'danger', title: '拉取失败',
                    detail: err && err.message ? err.message : String(err)
                });
            } finally {
                isSyncing.value = false;
            }
        };

        /* ------------------------------------------------------------ 初始化 */
        onMounted(() => {
            try {
                const savedConfig = localStorage.getItem('vowmon_sync_config');
                if (savedConfig) config.value = Object.assign({}, config.value, JSON.parse(savedConfig));
            } catch (err) { console.warn('同步配置解析失败', err); }

            try {
                const mirror = window.VowmonStore ? VowmonStore.getMirror('characters') : null;
                if (mirror && Array.isArray(mirror.characters)) {
                    characters.value = mirror.characters.map(normalizeCharacter);
                    factions.value = normalizeOrgList(mirror.factions, DEFT_FACTIONS);
                    groups.value = normalizeOrgList(mirror.groups, DEFT_GROUPS);
                    fieldTemplates.value = Array.isArray(mirror.fieldTemplates) ? mirror.fieldTemplates.map(String).filter(Boolean) : [];
                    relationPresets.value = normalizeRelationPresets(mirror.relationPresets);
                } else {
                    characters.value = ((typeof allCharactersData !== 'undefined' && allCharactersData) || []).map(normalizeCharacter);
                    factions.value = normalizeOrgList(typeof allCharFactions !== 'undefined' ? allCharFactions : null, DEFT_FACTIONS);
                    groups.value = normalizeOrgList(typeof allCharGroups !== 'undefined' ? allCharGroups : null, DEFT_GROUPS);
                    fieldTemplates.value = [];
                    relationPresets.value = normalizeRelationPresets(
                        typeof allCharRelationPresets !== 'undefined' ? allCharRelationPresets : null
                    );
                }
                /* VOW-190：精灵本机镜像优先（精灵页未同步的草稿也看得到），其次全局 */
                const indMirror = window.VowmonStore ? VowmonStore.getMirror('individuals') : null;
                const indList = (indMirror && Array.isArray(indMirror.individuals))
                    ? indMirror.individuals
                    : ((typeof allIndividualsData !== 'undefined' && allIndividualsData) || []);
                individuals.value = indList.map(p => Object.assign({}, p));
            } catch (err) {
                console.error('御兽人物档案初始化失败', err);
            }

            /* VOW-171：联动物资。本页 ready 里没含 inventory，这里补一次静默加载；
               失败（文件还没有）就保持空列表，不影响人物编辑。 */
            if (!loadInventory() && window.VowmonData && VowmonData.softReady) {
                VowmonData.softReady(['inventory', 'intelStory']).then(loadInventory).catch(() => { /* 没物资就空着 */ });
            }
            if (!readItemCatalog() && window.VowmonData && VowmonData.softReady) {
                VowmonData.softReady(['items']).then(readItemCatalog).catch(() => { /* 没物品目录就只用存量条目 */ });
            }
            document.addEventListener('vowmon:data-changed', (e) => {
                const k = e && e.detail && e.detail.key;
                if (k === 'inventory' || k === 'intelStory') loadInventory();
                if (k === 'items') readItemCatalog();
            });

            /* 关系胶囊下拉（.rel-presets）：点面板和「选择关系」按钮以外的地方收起。
               用捕获阶段 pointerdown —— 编辑弹窗 .modal 上有 @click.stop，冒泡阶段到不了 document。
               点 .rel-pick 自己不插手（按钮的 toggleRelPicker 负责开/关）；点面板内部（预设、自定义
               输入框、更多、管理预设）也不收，避免选到一半被关掉。 */
            document.addEventListener('pointerdown', (e) => {
                const target = e.target && e.target.closest ? e.target : null;
                if (!target) return;
                if (target.closest('.rel-pick') || target.closest('.rel-presets')) return;
                if (activeRelIndex.value !== -1) {
                    activeRelIndex.value = -1;
                    showMorePresets.value = false;
                    relInput.value = '';
                }
            }, true);
        });

        return {
            config, characters, isSyncing,
            showModal, isEdit, form,
            searchName, filteredList, indexOfItem,
            vowTotal, totalMoney,
            fmtMoney, indLabel, pickedVows, vowsOf,
            speciesLabel, speciesImageOf,
            factionColor, avatarChar, avatarColor,
            /* 势力 / 分组 */
            factions, groups, groupInfo, groupColor, orgAutoColor,
            showOrgModal, orgDraft, openOrgModal, addOrg, finishOrgModal, delOrg, setOrgColor, renameOrg,
            factionOptions, groupOptions, ORG_PALETTE,
            viewMode, displaySections,
            /* 自定义属性 */
            addCustomField, removeCustomField, knownFieldLabels,
            isTemplateField, toggleTemplateField, applyFieldToAll,
            openEditor, addInventory, addMilestone, saveItem, openDeleteConfirm, closeModal,
            /* 立绘 */
            avatarUploading, avatarInput, triggerAvatarUpload, handleAvatarUpload, clearAvatar, getImgUrl,
            /* 联动物资（VOW-171） */
            invItems, invDayLabel, linkedInventory, invCountOf,
            /* VOW-226：物品栏图鉴选择 */
            itemCatalog, itemOptions, onInventoryItemPick,
            /* 联盟编号历程 */
            leagueHistoryView, lhDraft, addLeagueHistory, removeLeagueHistory, todayStr,
            LEAGUE_RANKS, LEAGUE_TIERED_RANKS, LEAGUE_RANK_OPTIONS, LEAGUE_SEGMENT_OPTIONS,
            leagueRankHasSegment, setLeagueRank, setLeagueSegment,
            setDraftLeagueRank, setDraftLeagueSegment,
            showVowModal, vowSearchInput, filteredVows, toggleVow, removeVow, openVowModal,
            /* 人物关系 */
            showLinkModal, linkSearch, linkCandidates, linkChar, linkName, linkTitle,
            openLinkModal, addLink, removeLink,
            activeRelIndex, relInput, toggleRelPicker, setRel, applyCustomRel,
            /* 关系预设管理 */
            relationPresets, defaultPresets, morePresets, showMorePresets, toggleMorePresets,
            showRelPresetModal, relPresetDraft, openRelPresetModal,
            addRelPreset, renameRelPreset, removeRelPreset, toggleRelPresetDefault, setRelPresetRev, isCustomRel,
            syncToGitHub, pullFromRepo
        };
    }
});
app.component('vow-textarea', window.VowTextarea);
app.component('vow-select', window.VowSelect);
app.component('vow-date', window.VowDate);
app.component('vow-chapter', window.VowChapter);
app.mount('#app');
});
