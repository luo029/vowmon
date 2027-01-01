/* ==========================================================================
   Vowmon Wiki 后台 —— 御兽精灵档案管理（书中精灵个体）
   --------------------------------------------------------------------------
   数据链路（与 admin-lore / admin-skills 一致）：
     编辑 -> VowmonStore.save('individuals', { individuals }) 写本机镜像（前台立即生效）
          -> 点「一键同步」把 book/individuals-data.json 推到 GitHub 数据仓库
     前台 individuals.html 读取生效。
   等级八阶默认：初灵1-15 / 升灵16-35 / 族尊36-50 / 基座51-60 /
             灵相61-70 / 律冠71-89 / 元灵90-99 / 元100起（不封顶）
   —— 阶段表已可在后台「阶段境界管理」自定义，见 js/stage-config.js
   字段说明：
     nickname  昵称（选填！很多精灵直接拿种族名当称呼）
     nature    性格（图鉴性格，影响种族值成长倾向，数据来自 game/natures-data.json）
     personality 习性（自由描述这只精灵的脾气，与「性格」是两回事）
     traits    天禀（可从图鉴天禀搜索选择，也可自由输入）
     skills    普通招式 + 熟练度（皆传模式迅疾/刚猛是出手时选的，档案里不存）
     racialSkills   种族招式（按界/门/纲/目/科/属/种自动带出，含领悟等级与核心标记）
     inheritedSkills 遗传招式（手动补，含熟练度 / 皆传模式 / 核心标记）
     core      不再手点：熟练及以上（熟练 / 专精 / 完美）自动构建核心，入门不构建；核心不设上限，超过 4 个只做软提示
   注意：模板里用到的每个方法/状态都必须在 setup 的 return 里
         （undefined 引用会让生产版渲染静默失效，表现为弹窗打不开/白屏）。
   ========================================================================== */

const { createApp, ref, computed, onMounted, nextTick, watch } = Vue;

/* 阶段境界（等级 → 境界名/颜色）统一走 js/stage-config.js：
   后台「阶段境界管理」可自定义，这里不再硬编码 */
const BLOODLINES = ['无', '异变', '黑暗', '光明', '属性'];
const BLOOD_COLORS = { '异变': '#7F77DD', '黑暗': '#37474F', '光明': '#d4a017', '属性': '#0F6E56' };
const SKILL_LEVELS = ['入门', '熟练', '专精', '完美'];
const LV_META = {
    '入门': { color: '#90a4ae', desc: '80% 威力' },
    '熟练': { color: '#378ADD', desc: '满威力' },
    '专精': { color: '#7F77DD', desc: '不失败 · 可开皆传' },
    '完美': { color: '#BA7517', desc: '0.1s · 可组合技' }
};
/* 招式核心规则：
   - 仅与御兽师契约的精灵可构建招式核心（ownerId 非空）
   - 熟练度在「熟练」及以上都必须构建招式核心，入门不构建
   - 核心让招式一证永证、长期不用也不掉熟练度；核心可随时解构，解构后 core=false，下次需重新构建 */
function skillNeedsCore(level) {
    return SKILL_LEVELS.indexOf(String(level || '')) >= 1;
}
function coreFlagFor(raw, level, contracted, learned) {
    const eligible = !!contracted && (learned !== false) && skillNeedsCore(level);
    if (!eligible) return false;
    if (raw && typeof raw.core === 'boolean') return raw.core;
    return true;
}
const GENDERS = ['雄', '雌', '未知'];
const TAX_FIELDS = [
    { key: 'domain', label: '域' }, { key: 'kingdom', label: '界' },
    { key: 'phylum', label: '门' }, { key: 'class', label: '纲' },
    { key: 'order', label: '目' }, { key: 'family', label: '科' },
    { key: 'genus', label: '属' }, { key: 'species', label: '种' }
];
/* VOW-127：个体进化的三把钥匙（顺序固定 材料 → 环境 → 仪式）
   VOW-155：族尊级以下叫进化，三格按需填，只需一种就只填一格 */
const EVO_KEYS = [
    { key: 'material', label: '材料' },
    { key: 'environment', label: '环境' },
    { key: 'ritual', label: '仪式' }
];
/* VOW-155：晋位 · 掌权（族尊级起）。权引 0–5 枚，集齐五枚才有挑战资格 */
const AUTH_ROOT_MAX = 5;
/* 0 枚不显示垂青档；1–5 枚依次是一引～五引垂青 */
const AUTH_ROOT_FAVOR = ['', '一引垂青', '二引垂青', '三引垂青', '四引垂青', '五引垂青'];
const AUTH_ROOT_FEEL = ['', '生态界移来一缕目光', '被持续注视', '感应越来越强', '关系越来越紧密', '五枚在手，可挑战本级现任掌权者'];
const AUTH_TYPES = ['正位', '亚位', '借位'];
const SUB_RANKS = ['亚门', '亚纲', '亚目', '亚科'];
/* 阶位 → 谱系层（八阶对八级阶元）。VOW-155：果位 / 权柄从族尊级（科）起——
   族尊掌科、基座掌目、灵相掌纲、律冠掌门、元灵掌界、元掌域；
   初灵（种）/ 升灵（属）只是谱系归属，默认不设座、无掌权权限，
   极少数统御很多的特例允许人工勾【权】，显示为「掌权（特例）」。 */
const RANK_SCOPE = {
    '初灵': { key: 'species', label: '种', canHold: false },
    '升灵': { key: 'genus',   label: '属', canHold: false },
    '族尊': { key: 'family',  label: '科', canHold: true },
    '基座': { key: 'order',   label: '目', canHold: true },
    '灵相': { key: 'class',   label: '纲', canHold: true },
    '律冠': { key: 'phylum',  label: '门', canHold: true },
    '元灵': { key: 'kingdom', label: '界', canHold: true },
    '元':   { key: 'domain',  label: '域', canHold: true }
};
/* 权 / 位 / 力 三律标记：权柄（阶元）、生态位（阶位）、战力（等级） */
const RANK_FLAGS = [
    { key: 'quan', label: '权', name: '权柄', color: '#c2410c', tip: '权柄：果位从族尊级（科）起——族尊掌科、基座掌目、灵相掌纲、律冠掌门、元灵掌界；初灵 / 升灵大多不设座、无掌权权限，极少数特例才勾。掌权后同族借力，也背负整层的托举' },
    { key: 'wei',  label: '位', name: '生态位', color: '#7048e8', tip: '生态位：精灵在生态界中占据的位置，对应八阶阶位' },
    { key: 'li',   label: '力', name: '战力', color: '#1971c2', tip: '战力：自身的数值面板与招式，对应等级，修炼就能增长' }
];
/* 新建个体默认勾【位】【力】；【权】要明确是某层阶元的掌权者才勾 */
const DEFAULT_FLAGS = { quan: false, wei: true, li: true };

/* VOW-143：精灵自定义分组的配色盘（与人物分组同一套色板，分组表各存各的） */
const IND_PALETTE = ['#e53e3e', '#dd6b20', '#d69e2e', '#38a169', '#38b2ac', '#3182ce', '#5a67d8', '#9f7aea', '#d53f8c', '#718096', '#2f855a', '#b7791f'];
function indAutoColor(name) {
    const s = String(name || '');
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1000003;
    return IND_PALETTE[h % IND_PALETTE.length];
}
/* 分组表归一：只收有名字的，颜色缺省按名字取稳定色，同名只留第一条 */
function normalizeIndGroups(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const out = [];
    list.forEach(o => {
        const name = String((o && o.name) != null ? o.name : o || '').trim();
        if (!name || seen.has(name)) return;
        seen.add(name);
        out.push({ name: name, color: String((o && o.color) || '').trim() || indAutoColor(name) });
    });
    return out;
}
/* VOW-143：定位标签顺序（显示名读 realm-data.json 的 labels，不写死文案） */
const REALM_KEYS = ['legendary', 'mythical', 'starter', 'late'];

const stageNameOf = (level) => StageConfig.stageName(level);
const numOrNull = (v) => {
    if (v === null || v === undefined || String(v).trim() === '') return null;
    const n = Number(v);
    return isFinite(n) ? n : null;
};

function normalizeIndividual(v) {
    const p = Object.assign({}, v || {});
    p.id = String(p.id == null ? '' : p.id);
    p.nickname = String(p.nickname == null ? '' : p.nickname);
    p.speciesId = String(p.speciesId == null ? '' : p.speciesId);
    p.gender = GENDERS.includes(p.gender) ? p.gender : '';
    p.nature = String(p.nature == null ? '' : p.nature);
    p.personality = String(p.personality == null ? '' : p.personality);
    p.body = numOrNull(p.body);
    p.spirit = numOrNull(p.spirit);
    p.energy = numOrNull(p.energy);
    p.traits = Array.isArray(p.traits) ? p.traits.map(t => String(t)).filter(t => t && t.trim()).slice(0, 1) : [];
    const contracted = !!String(p.ownerId == null ? '' : p.ownerId).trim();
    p.skills = Array.isArray(p.skills)
        ? p.skills.map(s => {
            const lv = SKILL_LEVELS.includes(s && s.level) ? s.level : '入门';
            return {
                name: String((s && s.name) || '').trim(),
                level: lv,
                core: coreFlagFor(s, lv, contracted)
            };
        }).filter(s => s.name)
        : [];
    const normRacial = (s) => {
        const unlock = Number(s && s.unlockLevel);
        const lv = SKILL_LEVELS.includes(s && s.level) ? s.level : '入门';
        const learned = !(s && s.learned === false);
        return {
            name: String((s && s.name) || '').trim(),
            level: lv,
            unlockLevel: (s && s.unlockLevel !== null && s.unlockLevel !== '' && isFinite(unlock)) ? unlock : null,
            learned: learned,
            core: coreFlagFor(s, lv, contracted, learned)
        };
    };
    p.racialSkills = Array.isArray(p.racialSkills) ? p.racialSkills.map(normRacial).filter(s => s.name) : [];
    p.inheritedSkills = Array.isArray(p.inheritedSkills)
        ? p.inheritedSkills.map(s => {
            const lv = SKILL_LEVELS.includes(s && s.level) ? s.level : '入门';
            return {
                name: String((s && s.name) || '').trim(),
                level: lv,
                mode: ['迅疾', '刚猛'].includes(s && s.mode) ? s.mode : '',
                core: coreFlagFor(s, lv, contracted)
            };
        }).filter(s => s.name)
        : [];
    p.bloodline = BLOODLINES.includes(p.bloodline) ? p.bloodline : '无';
    p.bloodlineSkill = String(p.bloodlineSkill == null ? '' : p.bloodlineSkill);
    p.bloodlineAttr = String(p.bloodlineAttr == null ? '' : p.bloodlineAttr);
    p.level = Number(p.level) || 0;
    p.shiny = !!p.shiny;
    const rf = (p.rankFlags && typeof p.rankFlags === 'object') ? p.rankFlags : {};
    p.rankFlags = {
        quan: rf.quan === undefined ? DEFAULT_FLAGS.quan : !!rf.quan,
        wei:  rf.wei  === undefined ? DEFAULT_FLAGS.wei  : !!rf.wei,
        li:   rf.li   === undefined ? DEFAULT_FLAGS.li   : !!rf.li
    };
    /* 权柄自定义：法则 / 规则 / 抽象概念 / 外在表现 等，非阶元也能写 */
    p.scopeNote = String(p.scopeNote == null ? '' : p.scopeNote);
    /* VOW-155：晋位 · 掌权（可选对象）
       { roots: 权引 0–5 枚, rootNames: [权引名…], type: 正位/亚位/借位, node: 节点或位名, subRank: 亚门/亚纲/亚目/亚科 }
       没掌权不存类型 / 节点 / 亚级；亚级只在「亚位」时存；权引名最多跟枚数一致 */
    const authRaw = (p.authority && typeof p.authority === 'object' && !Array.isArray(p.authority)) ? p.authority : {};
    const authRoots = Math.max(0, Math.min(AUTH_ROOT_MAX, Math.round(Number(authRaw.roots) || 0)));
    const authNames = (Array.isArray(authRaw.rootNames) ? authRaw.rootNames : [])
        .map(x => String(x == null ? '' : x).trim()).filter(Boolean).slice(0, authRoots);
    const authType = AUTH_TYPES.indexOf(String(authRaw.type || '')) > -1 ? String(authRaw.type) : '';
    const authSub = SUB_RANKS.indexOf(String(authRaw.subRank || '')) > -1 ? String(authRaw.subRank) : '';
    p.authority = {
        roots: authRoots,
        rootNames: authNames,
        type: p.rankFlags.quan ? authType : '',
        node: p.rankFlags.quan ? String(authRaw.node == null ? '' : authRaw.node).trim() : '',
        subRank: (p.rankFlags.quan && authType === '亚位') ? authSub : ''
    };
    const TAX_KEYS = ['domain', 'kingdom', 'phylum', 'class', 'order', 'family', 'genus', 'species'];
    const tax = (p.taxonomy && typeof p.taxonomy === 'object') ? p.taxonomy : {};
    p.taxonomy = {};
    TAX_KEYS.forEach(k => { p.taxonomy[k] = String(tax[k] == null ? '' : tax[k]); });
    p.ownerId = String(p.ownerId == null ? '' : p.ownerId);
    /* VOW-143：自定义分组（分组表单独存，这里只存名字，默认未分组） */
    p.groupId = String(p.groupId == null ? '' : p.groupId);
    const rawItems = Array.isArray(p.items)
        ? p.items
        : (typeof p.items === 'string' ? p.items.split(/[,，、]/) : []);
    p.items = rawItems.map(it => {
        const row = (typeof it === 'string') ? { name: it, note: '' } : (it || {});
        const q = parseInt(row.qty, 10);
        return {
            itemId: String(row.itemId || '').trim(),
            name: String(row.name || '').trim(),
            qty: (isFinite(q) && q > 0) ? q : 1,
            note: String(row.note || '')
        };
    }).filter(it => it.itemId || it.name || it.note);
    p.contractDate = String(p.contractDate == null ? '' : p.contractDate);
    p.contractChapter = String(p.contractChapter == null ? '' : p.contractChapter);
    p.milestones = Array.isArray(p.milestones)
        ? p.milestones.map(m => ({
            chapter: String((m && m.chapter) || '').trim(),
            title: String((m && m.title) || '').trim(),
            date: String((m && m.date) || '').trim(),
            note: String((m && m.note) || '').trim()
        })).filter(m => m.title || m.chapter || m.date)
        : [];
    p.experience = String(p.experience == null ? '' : p.experience);
    p.notes = String(p.notes == null ? '' : p.notes);
    /* 自定义属性（[{label, value}]，作家助手式自由字段） */
    p.customFields = Array.isArray(p.customFields)
        ? p.customFields.map(f => ({
            label: String((f && f.label) || '').trim(),
            value: String((f && f.value) || '')
        })).filter(f => f.label)
        : [];
    /* 个体进化（可选）：归一 keys 顺序并保底字符串；无 evoPlan 保持缺省，不凭空写入 */
    if (p.evoPlan && typeof p.evoPlan === 'object' && !Array.isArray(p.evoPlan)) {
        const ep = p.evoPlan;
        const rawKeys = Array.isArray(ep.keys) ? ep.keys : [];
        p.evoPlan = {
            to: String(ep.to == null ? '' : ep.to).trim(),
            keys: EVO_KEYS.map(k => k.key).filter(k => rawKeys.indexOf(k) > -1),
            material: String(ep.material == null ? '' : ep.material),
            environment: String(ep.environment == null ? '' : ep.environment),
            ritual: String(ep.ritual == null ? '' : ep.ritual)
        };
    } else {
        delete p.evoPlan;
    }
    return p;
}

VowmonData.ready(['individuals', 'vows', 'characters', 'traits', 'natures', 'skills', 'bloodlineSkills', 'stages', 'realm'], { fresh: true }).then(function () {

const app = createApp({
    setup() {
        /* ------------------------------------------------------------ 同步配置 */
        const config = ref({ token: '', owner: '', dataRepos: 'vowmon_data', imgRepos: 'vowmon_imgs', imgCdnBase: '' });

        /* ---------------------------------------------------------------- 数据 */
        const individuals = ref([]);
        const characters = ref([]);
        const vows = ref([]);
        const isSyncing = ref(false);

        /* VOW-226：图鉴物品目录（默认款 + 定制款），供个体携带道具选择 */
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
        const onItemPick = (row, itemId) => {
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
        const addItem = () => { form.value.items.push({ itemId: '', name: '', qty: 1, note: '' }); };
        const removeItem = (i) => { form.value.items.splice(i, 1); };

        /* ------------------------------------- VOW-143：精灵自定义分组（存 book/individuals-data.json 的 groups） */
        const individualGroups = ref([]);
        const groupInfo = (id) => individualGroups.value.find(o => o.name === id) || null;
        const groupColor = (id) => {
            const g = groupInfo(id);
            return g ? g.color : (id ? indAutoColor(id) : '#a0aec0');
        };
        const groupOptions = computed(() => [{ value: '', label: '（未分组）' }]
            .concat(individualGroups.value.map(o => ({ value: o.name, label: o.name }))));

        /* ---------------------------------------------------------------- 弹窗 */
        const showModal = ref(false);
        const isEdit = ref(false);
        const editIndex = ref(-1);
        const deleteTargetIndex = ref(-1);
        const showSpeciesModal = ref(false);
        const speciesSearchInput = ref('');

        const defaultForm = () => ({
            id: '', nickname: '', speciesId: '', gender: '',
            nature: '', personality: '', traits: [], skills: [],
            racialSkills: [], inheritedSkills: [],
            bloodline: '无', bloodlineSkill: '', bloodlineAttr: '',
            level: 1, ownerId: '', items: [], shiny: false, groupId: '',
            body: null, spirit: null, energy: null,
            body: null, spirit: null, energy: null,
            rankFlags: { quan: false, wei: true, li: true },
            scopeNote: '',
            authority: { roots: 0, rootNames: [], type: '', node: '', subRank: '' },
            taxonomy: { domain: '', kingdom: '', phylum: '', class: '', order: '', family: '', genus: '', species: '' },
            contractDate: '', contractChapter: '', milestones: [],
            experience: '', customFields: [],
            evoPlan: { to: '', keys: [], material: '', environment: '', ritual: '' }
        });
        const form = ref(defaultForm());
        const isContracted = computed(() => !!(form.value && String(form.value.ownerId || '').trim()));
        watch(isContracted, (val) => {
            if (val || !form.value) return;
            ['skills', 'racialSkills', 'inheritedSkills'].forEach(key => {
                (form.value[key] || []).forEach(s => { if (s) s.core = false; });
            });
        });
        const traitInput = ref('');
        const itemsInput = ref('');

        /* ------------------------------------ 自定义属性（含默认字段模板，模板存 book/individuals-data.json） */
        const fieldTemplates = ref([]);
        const addCustomField = (label) => { form.value.customFields.push({ label: String(label || '').trim(), value: '' }); };
        const removeCustomField = (i) => { form.value.customFields.splice(i, 1); };
        const knownFieldLabels = computed(() => {
            const set = new Set(fieldTemplates.value);
            individuals.value.forEach(c => (c.customFields || []).forEach(f => { if (f.label) set.add(f.label); }));
            const mine = new Set((form.value.customFields || []).map(f => f.label));
            return [...set].filter(l => !mine.has(l));
        });
        const isTemplateField = (label) => fieldTemplates.value.includes(label);
        const toggleTemplateField = (label) => {
            const l = String(label || '').trim();
            if (!l) return;
            const i = fieldTemplates.value.indexOf(l);
            if (i > -1) {
                fieldTemplates.value.splice(i, 1);
                saveLocal();
                VowmonDialog.toast('已取消「' + l + '」的默认字段，以后新建个体不再自动带上', 'success');
            } else {
                fieldTemplates.value.push(l);
                saveLocal();
                VowmonDialog.toast('已设为默认字段：以后新建个体会自动带上「' + l + '」\n改完记得点「一键同步」推到仓库', 'success', { duration: 3200 });
            }
        };
        const applyFieldToAll = (label) => {
            const l = String(label || '').trim();
            if (!l) return;
            const src = (form.value.customFields || []).find(f => f.label === l);
            VowmonDialog.confirm(
                '把字段「' + VowmonDialog.esc(l) + '」添加到全部 <b class="font-num">' + individuals.value.length + '</b> 只御兽精灵？<br>已经有这个字段的个体不会被覆盖。',
                { type: 'info', title: '同步到所有个体', okText: '全部添加', html: true }
            ).then((ok) => {
                if (!ok) return;
                let n = 0;
                individuals.value.forEach((c, idx) => {
                    const fields = Array.isArray(c.customFields) ? c.customFields : [];
                    if (fields.some(f => f.label === l)) return;
                    fields.push({ label: l, value: src ? src.value : '' });
                    individuals.value.splice(idx, 1, normalizeIndividual(Object.assign({}, c, { customFields: fields })));
                    n++;
                });
                if (n) saveLocal();
                VowmonDialog.toast(n ? '已为 ' + n + ' 只个体添加字段「' + l + '」' : '所有个体都已有这个字段', 'success');
            });
        };

        /* ------------------------------------------------------- 图片与属性 */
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
        const typeMap = (typeof typeData !== 'undefined' && Array.isArray(typeData))
            ? new Map(typeData.map(t => [t.name, t])) : new Map();
        const typeColor = (t) => (typeMap.get(t) || {}).color || '#cbd5e0';

        /* 分类学联动：科/属/种已存在时自动补全域界门纲目（只填空，不覆盖） */
        watch(() => [form.value.taxonomy.family, form.value.taxonomy.genus, form.value.taxonomy.species], () => {
            const t = form.value.taxonomy;
            const rules = [
                ['species', ['domain', 'kingdom', 'phylum', 'class', 'order', 'family', 'genus']],
                ['genus', ['domain', 'kingdom', 'phylum', 'class', 'order', 'family']],
                ['family', ['domain', 'kingdom', 'phylum', 'class', 'order']]
            ];
            rules.forEach(([key, targets]) => {
                const val = String(t[key] || '').trim();
                if (!val) return;
                const hit = vows.value.find(p => p && p.taxonomy && String(p.taxonomy[key] || '').trim() === val);
                if (!hit) return;
                targets.forEach(k => { if (!String(t[k] || '').trim() && hit.taxonomy[k]) t[k] = hit.taxonomy[k]; });
            });
        });

        /* 换种族 / 改分类学后，种族招式七条跟着换（保留已填的领悟等级与核心） */
        watch(() => [form.value.speciesId, form.value.taxonomy.kingdom, form.value.taxonomy.phylum,
            form.value.taxonomy.class, form.value.taxonomy.order, form.value.taxonomy.family,
            form.value.taxonomy.genus, form.value.taxonomy.species], () => {
            nextTick(syncRacialSkills);
        });

        /* ------------------------------------------------------------- 工具 */
        const vowById = computed(() => {
            const m = new Map();
            (vows.value || []).forEach(p => m.set(String(p.id), p));
            return m;
        });
        const chaById = computed(() => {
            const m = new Map();
            (characters.value || []).forEach(c => m.set(c.id, c));
            return m;
        });
        const speciesOf = (id) => vowById.value.get(String(id)) || null;
        const speciesLabel = (id) => {
            const s = speciesOf(id);
            return s ? (s.name + ' #' + s.id) : (id ? '#' + id : '未关联种族');
        };
        const speciesImageOf = (item) => {
            const s = speciesOf(item && item.speciesId);
            if (!s) return '';
            /* 标记为异色（闪光）时，直接显示该种族的异色图 */
            if (item && item.shiny && Array.isArray(s.shiny) && s.shiny.length) return getImgUrl(s.shiny[0]);
            return s.image ? getImgUrl(s.image) : '';
        };
        /* 昵称选填：没起昵称就直呼种族名 */
        const displayName = (item) => {
            const nick = item && item.nickname && String(item.nickname).trim();
            if (nick) return nick;
            const s = speciesOf(item && item.speciesId);
            return s ? s.name : '未命名精灵';
        };
        const ownerLabel = (id) => {
            const c = chaById.value.get(String(id));
            return c ? c.name : (id ? '未知主人' : '无主 / 未定');
        };
        const cardColor = (item) => {
            const s = speciesOf(item && item.speciesId);
            const t = s && s.types && s.types[0] ? typeColor(s.types[0]) : '#cbd5e0';
            return t + '4d';
        };
        const stageColorOf = (item) => StageConfig.stageColor(stageNameOf(item && item.level));
        const stageColorOfName = (name) => StageConfig.stageColor(name);
        const bloodColorOf = (b) => BLOOD_COLORS[b] || '#90a4ae';
        const lvColorOf = (lv) => (LV_META[lv] || {}).color || '#90a4ae';
        const lvDescOf = (lv) => (LV_META[lv] || {}).desc || '';

        /* 图鉴天禀（game/traits-data.json）；图鉴性格（game/natures-data.json，影响种族值） */
        const allTraits = (typeof allTraitsData !== 'undefined' && Array.isArray(allTraitsData)) ? allTraitsData : [];
        const traitNames = allTraits.map(t => String(t.name || '')).filter(Boolean);
        /* 某物种可学天禀：ability / ability2 / hiddenAbility + traits-data 里绑定该物种（id 或 name）的
           VOW-142：提前到天禀候选之前定义，避免 setup 初始化顺序问题 */
        const traitsForSpecies = (vow) => {
            if (!vow) return [];
            const found = [vow.ability, vow.ability2, vow.hiddenAbility].filter(Boolean).map(String);
            allTraits.forEach(t => {
                const binds = (Array.isArray(t.pokemons) ? t.pokemons : []).concat(Array.isArray(t.hiddenPokemons) ? t.hiddenPokemons : []);
                if (binds.some(id => String(id) === String(vow.id) || String(id) === String(vow.name)) && t.name) found.push(String(t.name));
            });
            return Array.from(new Set(found.map(n => n.trim()).filter(Boolean)));
        };
        const allNatures = (typeof allNaturesData !== 'undefined' && Array.isArray(allNaturesData)) ? allNaturesData : [];

        const nextId = () => {
            let max = 0;
            individuals.value.forEach(item => {
                const num = parseInt(String(item.id || '').replace(/\D/g, ''), 10);
                if (!isNaN(num) && num > max) max = num;
            });
            return 'ind' + String(max + 1).padStart(3, '0');
        };

        const saveLocal = () => {
            if (window.VowmonStore) {
                VowmonStore.save('individuals', {
                    individuals: individuals.value,
                    fieldTemplates: fieldTemplates.value,
                    groups: individualGroups.value
                });
            }
        };

        /* VOW-190：把页内 characters 写回「御兽人物」本机镜像并标脏。
           以现有镜像为底，只替换 characters，保住 factions / groups / fieldTemplates / relationPresets；
           没有镜像时才用全局数据拼一份完整 bag。 */
        const saveCharactersBag = () => {
            if (!window.VowmonStore) return;
            const mirror = VowmonStore.getMirror('characters');
            const bag = (mirror && typeof mirror === 'object' && !Array.isArray(mirror)) ? Object.assign({}, mirror) : {};
            bag.characters = JSON.parse(JSON.stringify(characters.value));
            if (!Array.isArray(bag.factions)) bag.factions = (typeof allCharFactions !== 'undefined' && Array.isArray(allCharFactions)) ? allCharFactions : [];
            if (!Array.isArray(bag.groups)) bag.groups = (typeof allCharGroups !== 'undefined' && Array.isArray(allCharGroups)) ? allCharGroups : [];
            if (!Array.isArray(bag.fieldTemplates)) bag.fieldTemplates = [];
            if (!Array.isArray(bag.relationPresets)) bag.relationPresets = (typeof allCharRelationPresets !== 'undefined' && Array.isArray(allCharRelationPresets)) ? allCharRelationPresets : [];
            VowmonStore.save('characters', bag);
        };

        /* ---------------------------------------- VOW-143：分组管理（增删改 + 配色 + 引用同步） */
        const showGroupModal = ref(false);
        const groupDraft = ref({ name: '', color: IND_PALETTE[5] });
        const openGroupModal = () => {
            showGroupModal.value = true;
            groupDraft.value = { name: '', color: IND_PALETTE[individualGroups.value.length % IND_PALETTE.length] };
        };
        const addGroup = () => {
            const name = String(groupDraft.value.name || '').trim();
            if (!name) { VowmonDialog.toast('请先填写分组名', 'warning'); return; }
            if (individualGroups.value.some(o => o.name === name)) { VowmonDialog.toast('已有同名分组', 'warning'); return; }
            individualGroups.value.push({ name: name, color: groupDraft.value.color || indAutoColor(name) });
            groupDraft.value = { name: '', color: IND_PALETTE[individualGroups.value.length % IND_PALETTE.length] };
            saveLocal();
        };
        const renameGroup = (oldName, newName) => {
            const name = String(newName || '').trim();
            if (!name || name === oldName) return false;
            if (individualGroups.value.some(o => o.name === name && o.name !== oldName)) {
                VowmonDialog.toast('已有同名分组', 'warning');
                return false;
            }
            const hit = individualGroups.value.find(o => o.name === oldName);
            if (!hit) return false;
            hit.name = name;
            /* 改了分组名，精灵档案里的归属跟着改，不留悬空值 */
            individuals.value.forEach((p, i) => {
                if (p.groupId === oldName) individuals.value.splice(i, 1, normalizeIndividual(Object.assign({}, p, { groupId: name })));
            });
            if (form.value.groupId === oldName) form.value.groupId = name;
            saveLocal();
            return true;
        };
        /* 输入框失焦/回车触发：被拒或被清空时把输入框回填旧名，不留一个"看起来生效了"的假名字 */
        /* 点「完成」：输入框里还留着没提交的名字，先落库再关（不然用户填了名字点完成会觉得没生效） */
        const closeGroupModal = () => {
            const name = String(groupDraft.value.name || '').trim();
            if (name) addGroup();
            showGroupModal.value = false;
            groupDraft.value = { name: '', color: IND_PALETTE[5] };
        };
        const onGroupRename = (oldName, e) => {
            const ok = renameGroup(oldName, e && e.target ? e.target.value : '');
            if (!ok && e && e.target) e.target.value = oldName;
            return ok;
        };
        const setGroupColor = (name, color) => {
            const hit = individualGroups.value.find(o => o.name === name);
            if (hit) { hit.color = color; saveLocal(); }
        };
        const removeGroup = (name) => {
            const i = individualGroups.value.findIndex(o => o.name === name);
            if (i < 0) return;
            const used = individuals.value.filter(p => p.groupId === name).length;
            VowmonDialog.confirm(
                '删除分组「' + VowmonDialog.esc(name) + '」？' +
                (used ? '<br>这 ' + used + ' 只精灵会被改成「未分组」，档案本身不删。' : ''),
                { type: 'danger', title: '删除分组', okText: '删除', html: true }
            ).then((ok) => {
                if (!ok) return;
                individualGroups.value.splice(i, 1);
                individuals.value.forEach((p, idx) => {
                    if (p.groupId === name) individuals.value.splice(idx, 1, normalizeIndividual(Object.assign({}, p, { groupId: '' })));
                });
                if (form.value.groupId === name) form.value.groupId = '';
                saveLocal();
            });
        };

        /* ------------------------------------------------------------- 列表 */
        const searchName = ref('');
        const filteredList = computed(() => {
            const kw = searchName.value.trim().toLowerCase();
            if (!kw) return individuals.value;
            return individuals.value.filter(p =>
                [p.nickname, displayName(p), speciesLabel(p.speciesId), ownerLabel(p.ownerId), p.personality, p.experience]
                    .join(' ').toLowerCase().includes(kw)
            );
        });
        const indexOfItem = (item) => individuals.value.indexOf(item);

        /* ------------------------------------- VOW-143：多视图（平铺 / 自定义分组 / 主人 / 定位 / 属性） */
        const VIEW_MODES = [
            { key: 'flat', label: '平铺', icon: 'fa-table-cells-large' },
            { key: 'group', label: '自定义分组', icon: 'fa-folder-tree' },
            { key: 'owner', label: '按主人分组', icon: 'fa-user-shield' },
            { key: 'realm', label: '按定位', icon: 'fa-compass' },
            { key: 'type', label: '按属性', icon: 'fa-fire' }
        ];
        const viewMode = ref('flat');
        const setView = (key) => { viewMode.value = key; };
        /* 分组视图的「隐藏空组」开关：默认关（空组也成节），开了只留有精灵的节；偏好记在本机 */
        const HIDE_EMPTY_KEY = 'vowmon_hide_empty_groups';
        const hideEmptyGroups = ref((() => {
            try { return localStorage.getItem(HIDE_EMPTY_KEY) === '1'; } catch (e) { return false; }
        })());
        const toggleHideEmpty = () => {
            hideEmptyGroups.value = !hideEmptyGroups.value;
            try { localStorage.setItem(HIDE_EMPTY_KEY, hideEmptyGroups.value ? '1' : '0'); } catch (e) { /* ignore */ }
        };

        /* 主人分组：人物镜像（含 groups）优先，其次全局人物数据；都是只读，不写回精灵数据 */
        const charOwnerGroups = ref([]);
        const charOwnerList = ref([]);
        const ownerGroupOf = (ownerId) => {
            if (!ownerId) return { name: '', label: '无主 / 未定', color: '#a0aec0' };
            const c = charOwnerList.value.find(x => String(x.id) === String(ownerId));
            const gname = c ? String(c.groupId || '') : '';
            if (!gname) return { name: '', label: '主人未分组', color: '#b7791f' };
            const g = charOwnerGroups.value.find(x => x.name === gname);
            return { name: gname, label: gname, color: g ? g.color : indAutoColor(gname) };
        };

        const realmLabels = (typeof allRealmLabels !== 'undefined' && allRealmLabels && typeof allRealmLabels === 'object') ? allRealmLabels : {};
        const REALM_COLORS = { legendary: '#d69e2e', mythical: '#9f7aea', starter: '#38a169', late: '#3182ce' };
        const typeOrder = (typeof typeData !== 'undefined' && Array.isArray(typeData)) ? typeData.map(t => t.name) : [];
        const tagsOf = (item) => {
            const sp = speciesOf(item && item.speciesId);
            return (sp && Array.isArray(sp.realmTags)) ? sp.realmTags.map(String) : [];
        };
        const typesOfItem = (item) => {
            const sp = speciesOf(item && item.speciesId);
            return (sp && Array.isArray(sp.types)) ? sp.types.map(String) : [];
        };

        /* 统一成分节结构：平铺也走同一套渲染，卡片编辑/删除仍用对象引用取原数组下标 */
        const viewSections = computed(() => {
            const list = filteredList.value;
            const mode = viewMode.value;
            const mk = (key, label, color, items) => ({ key, label, color, items, count: items.length });
            if (mode === 'flat') return [mk('all', '', '', list)];

            if (mode === 'group') {
                /* VOW-144：自定义分组每个都成节，空组也留标题和 0 计数；开了「隐藏空组」就只留有精灵的节 */
                const out = [];
                individualGroups.value.forEach(g => {
                    const items = list.filter(p => p.groupId === g.name);
                    if (!items.length && hideEmptyGroups.value) return;
                    out.push(mk('g:' + g.name, g.name, g.color, items));
                });
                const names = new Set(individualGroups.value.map(o => o.name));
                const rest = list.filter(p => !p.groupId || !names.has(p.groupId));
                if (rest.length) out.push(mk('g:__none', '未分组', '#a0aec0', rest));
                return out;
            }

            if (mode === 'owner') {
                const out = [];
                charOwnerGroups.value.forEach(g => {
                    const items = list.filter(p => {
                        const og = ownerGroupOf(p.ownerId);
                        return og.name === g.name && og.label === g.name;
                    });
                    if (items.length) out.push(mk('o:' + g.name, g.name, g.color, items));
                });
                const orphan = list.filter(p => p.ownerId && ownerGroupOf(p.ownerId).label === '主人未分组');
                if (orphan.length) out.push(mk('o:__nogroup', '主人未分组', '#b7791f', orphan));
                const none = list.filter(p => !p.ownerId);
                if (none.length) out.push(mk('o:__none', '无主 / 未定', '#a0aec0', none));
                return out;
            }

            if (mode === 'realm') {
                const out = [];
                REALM_KEYS.forEach(k => {
                    const items = list.filter(p => tagsOf(p).indexOf(k) > -1);
                    if (items.length) out.push(mk('r:' + k, realmLabels[k] || k, REALM_COLORS[k] || '#718096', items));
                });
                const rest = list.filter(p => !tagsOf(p).length);
                if (rest.length) out.push(mk('r:__none', '未分类', '#a0aec0', rest));
                return out;
            }

            /* 属性：固定顺序（type-config.js 的属性顺序），双属性各进一节 */
            const present = new Set();
            list.forEach(p => typesOfItem(p).forEach(t => present.add(t)));
            const ordered = typeOrder.filter(t => present.has(t))
                .concat([...present].filter(t => typeOrder.indexOf(t) === -1));
            const out = [];
            ordered.forEach(t => {
                const items = list.filter(p => typesOfItem(p).indexOf(t) > -1);
                if (items.length) out.push(mk('t:' + t, t, typeColor(t), items));
            });
            const rest = list.filter(p => !typesOfItem(p).length);
            if (rest.length) out.push(mk('t:__none', '未知属性', '#a0aec0', rest));
            return out;
        });
        const viewCount = computed(() => viewSections.value.reduce((a, s) => a + s.count, 0));
        /* VOW-144：全空的自定义分组也要画出分节，所以外层显示条件不能只看 viewCount */
        const showSections = computed(() => viewCount.value > 0 || (viewMode.value === 'group' && viewSections.value.length > 0));
        const secEmptyText = () => searchName.value.trim()
            ? '这个分组里没有匹配「' + searchName.value.trim() + '」的精灵'
            : '这个分组还没有精灵';

        /* ------------------------------------------------------------ 统计 */
        const avgLevel = computed(() => {
            const arr = individuals.value.filter(p => p.level > 0);
            if (!arr.length) return '—';
            return Math.round(arr.reduce((a, p) => a + p.level, 0) / arr.length);
        });
        const bloodCount = computed(() =>
            individuals.value.filter(p => p.bloodline && p.bloodline !== '无').length
        );
        const ownerCount = computed(() =>
            individuals.value.filter(p => p.ownerId).length
        );

        /* ------------------------------------------------------------- 编辑 */
        const openEditor = (item, index) => {
            if (item && typeof index === 'number') {
                isEdit.value = true;
                editIndex.value = index;
                form.value = normalizeIndividual(item);
                if (!form.value.evoPlan) form.value.evoPlan = { to: '', keys: [], material: '', environment: '', ritual: '' };
                (form.value.items || []).forEach(r => {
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
                /* 新个体自动带出「默认字段」模板 */
                form.value.customFields = fieldTemplates.value.map(l => ({ label: l, value: '' }));
            }
            traitInput.value = '';
            itemsInput.value = '';
            showSpeciesModal.value = false;
            showTraitMenu.value = false;
            activeSkillIndex.value = -1;
            editingSkillIndex.value = -1;
            editingRacialName.value = '';
            racialOpen.value = false;
            showModal.value = true;
            nextTick(syncRacialSkills);
        };
        /* 模板里的「选择种族」按钮（必须是已定义的方法，见文件头注释） */
        const openSpeciesModal = () => {
            speciesSearchInput.value = '';
            showSpeciesModal.value = true;
        };

        /* --------------------------------------------------- 天禀（只列当前种族可学的） */
        const showTraitMenu = ref(false);
        const onTraitInput = () => { showTraitMenu.value = true; };
        /* 当前种族的可学天禀（去重）；没选种族就是空，不铺全图鉴 */
        const speciesTraits = computed(() => {
            const sp = speciesOf(form.value.speciesId);
            return sp ? traitsForSpecies(sp) : [];
        });
        const traitLocked = computed(() => !String(form.value.speciesId || ''));
        /* VOW-142：候选只从当前种族可学天禀里取，再按输入关键词过滤 */
        const traitSuggestions = computed(() => {
            const kw = traitInput.value.trim().toLowerCase();
            if (traitLocked.value) return [];
            return speciesTraits.value
                .filter(n => !kw || n.toLowerCase().includes(kw))
                .slice(0, 50);
        });
        /* 手输的名字是否在本族可学范围内（只提示，不拦保存） */
        const traitInSpecies = (name) => !traitLocked.value && speciesTraits.value.indexOf(name) > -1;
        const addTrait = (e) => {
            /* 中文输入法回车确认拼音时也会触发 keydown（isComposing / 229），不能当成「添加」 */
            if (e && (e.isComposing || e.keyCode === 229)) return;
            const name = traitInput.value.trim();
            if (!name) return;
            /* 一只精灵只有一个天禀：再次添加直接替换 */
            form.value.traits = [name];
            traitInput.value = '';
            showTraitMenu.value = false;
            traitAdding.value = false;
            /* VOW-142：手输不在本族可学里 → 轻提示，仍按自定义天禀保存 */
            if (traitLocked.value) {
                VowmonDialog.toast('还没选种族：天禀先按自定义名「' + name + '」填入', 'info', { duration: 2400 });
            } else if (!traitInSpecies(name)) {
                VowmonDialog.toast('「' + name + '」不在该种族可学天禀内，仍按自定义天禀保存', 'warning', { duration: 2800 });
            }
        };
        const pickTrait = (name) => {
            form.value.traits = [name];
            traitInput.value = '';
            showTraitMenu.value = false;
            traitAdding.value = false;
        };
        const removeTrait = (name) => {
            form.value.traits = form.value.traits.filter(t => t !== name);
        };
        /* 独立弹窗添加天禀：列表只负责显示，不再是一条假输入框 */
        const traitAdding = ref(false);
        const traitInputEl = ref(null);
        /* 「暂未添加天禀」本身就是输入框：点整块空白就把光标放进输入框 */
        const focusTraitInput = () => {
            traitAdding.value = true;
            nextTick(() => { if (traitInputEl.value && traitInputEl.value.focus) traitInputEl.value.focus(); });
        };
        const openTraitInput = () => focusTraitInput();
        const cancelTraitInput = () => { traitAdding.value = false; traitInput.value = ''; showTraitMenu.value = false; };
        const addTraitViaDialog = async () => {
            const name = await VowmonDialog.prompt('输入天禀名', {
                title: '添加天禀',
                placeholder: '',
                okText: '添加'
            });
            const v = String(name == null ? '' : name).trim();
            if (!v) return;
            if (form.value.traits.includes(v)) {
                VowmonDialog.toast('这个天禀已经添加过了', 'warning');
                return;
            }
            /* 一只精灵只有一个天禀：直接替换，不追加 */
            form.value.traits = [v];
            /* VOW-142：弹窗添加同样只做轻提示，不拦保存 */
            if (traitLocked.value) {
                VowmonDialog.toast('还没选种族：天禀先按自定义名「' + v + '」填入', 'info', { duration: 2400 });
            } else if (!traitInSpecies(v)) {
                VowmonDialog.toast('「' + v + '」不在该种族可学天禀内，仍按自定义天禀保存', 'warning', { duration: 2800 });
            }
        };
        const traitFromBook = (name) => traitNames.includes(name);

        /* --------------------------------------------------- 招式与熟练度（默认展示为胶囊，点击才编辑） */
        const editingSkillIndex = ref(-1);
        const editingRacialName = ref('');
        const racialOpen = ref(false);
        /* 种族可学下拉：添加招式时直接展开，不用先打字 */
        const speciesPickerIndex = ref(-1);
        const speciesPickerKw = ref('');
        const speciesSkillList = computed(() => {
            const id = String(form.value.speciesId || '');
            if (!id || typeof allSkillsData === 'undefined' || !Array.isArray(allSkillsData)) return [];
            return allSkillsData.filter(s => (s.learners || []).some(l => String(l) === id));
        });
        /* 全表搜索：关键词过滤，排除本族已列出的，最多 12 条 */
        const speciesSkillHits = computed(() => {
            if (!speciesPickerKw.value.trim() || typeof allSkillsData === 'undefined' || !Array.isArray(allSkillsData)) return [];
            const kw = speciesPickerKw.value.trim().toLowerCase();
            const mine = new Set(speciesSkillList.value.map(s => s.id));
            return allSkillsData.filter(s => !mine.has(s.id) && String(s.name || '').toLowerCase().includes(kw)).slice(0, 12);
        });

        /* ------------------------------------ 招式四组之种族 / 遗传（VOW-096） */
        const racialVersion = ref(0);
        /* 当前物种的界/门/纲/目/科/属/种 → 对应节点的种族招式 */
        const racialRows = computed(() => {
            void racialVersion.value;
            if (!window.RacialSkills || !form.value.speciesId) return [];
            const sp = speciesOf(form.value.speciesId);
            const pick = (key) => String(
                (form.value.taxonomy && form.value.taxonomy[key]) ||
                (sp && sp.taxonomy && sp.taxonomy[key]) || ''
            ).trim();
            const out = [];
            const kingdom = pick('kingdom');
            RacialSkills.RANK_META.forEach(r => {
                if (r.key === 'domain') return;   // 域不自动带
                const nodeName = pick(r.key);
                if (!nodeName) return;
                const node = RacialSkills.getNode(r.key, kingdom, nodeName);
                const move = node && node.move ? node.move : null;
                const entry = move ? form.value.racialSkills.find(x => x.name === move.name) : null;
                out.push({
                    rank: r.key, rankLabel: r.label, nodeName: nodeName,
                    move: move, baseLevel: node && node.level != null ? Number(node.level) : null,
                    entry: entry || null
                });
            });
            return out;
        });
        /* 已领悟的种族招式也属于「招式」：在顶部招式胶囊里展示并可直接改熟练度。
           若同名招式已在普通招式里，就不重复铺一个胶囊，改名/改熟练度时同步到种族条目。 */
        const learnedRacialRows = computed(() => racialRows.value.filter(r => r.move && r.move.name && r.entry && r.entry.learned));
        const racialLearnedCount = computed(() => learnedRacialRows.value.length);
        const racialMoveCount = computed(() => racialRows.value.filter(r => r.move && r.move.name).length);
        const racialChipRows = computed(() => {
            const seen = new Set();
            form.value.skills.forEach(s => {
                const nm = String((s && s.name) || '').trim();
                if (nm) seen.add(nm);
            });
            const out = [];
            learnedRacialRows.value.forEach(r => {
                const nm = String(r.move.name || '').trim();
                if (!nm || seen.has(nm)) return;
                seen.add(nm);
                out.push({ name: nm, entry: r.entry, rankLabel: r.rankLabel });
            });
            return out;
        });
        /* 同名普通招式 / 种族招式共用同一个熟练度与核心口径 */
        const syncSameNameRacial = (name, lv, core) => {
            const nm = String(name || '').trim();
            if (!nm) return;
            form.value.racialSkills.forEach(e => {
                if (!e || !e.learned || String(e.name || '').trim() !== nm) return;
                e.level = lv;
                if (!isContracted.value || !skillNeedsCore(lv)) e.core = false;
                else if (typeof core === 'boolean') e.core = core;
                else if (typeof e.core !== 'boolean') e.core = true;
            });
        };
        const syncSameNameNormal = (name, lv, core) => {
            const nm = String(name || '').trim();
            if (!nm) return;
            form.value.skills.forEach(s => {
                if (!s || String(s.name || '').trim() !== nm) return;
                s.level = lv;
                if (!isContracted.value || !skillNeedsCore(lv)) s.core = false;
                else if (typeof core === 'boolean') s.core = core;
                else if (typeof s.core !== 'boolean') s.core = true;
            });
        };
        /* 熟练度变化时的核心规则：入门强制无核；从入门升到熟练及以上时自动建核；
           已在熟练及以上档位之间调整时保留原核心状态（已解构的保持待重建，不自动重建） */
        const applySkillLevelRule = (obj, lv) => {
            if (!obj) return;
            const prevNeeds = skillNeedsCore(obj.level);
            const nextNeeds = skillNeedsCore(lv);
            obj.level = lv;
            if (!isContracted.value || !nextNeeds || obj.learned === false) { obj.core = false; return; }
            if (!prevNeeds) obj.core = true;
            else if (typeof obj.core !== 'boolean') obj.core = true;
        };
        const coreAllowed = (obj) => isContracted.value && !!obj && obj.learned !== false && skillNeedsCore(obj.level);
        const coreOn = (obj) => !!(coreAllowed(obj) && obj.core === true);
        const canToggleCore = (obj) => coreAllowed(obj);
        const coreTip = (obj) => {
            if (!obj) return '';
            if (obj.learned === false) return '未领悟：先领悟种族招式，才能构建招式核心';
            if (!isContracted.value) return '未与御兽师契约：仅契约精灵可构建招式核心';
            if (!skillNeedsCore(obj.level)) return '入门：不需构建招式核心';
            if (obj.core) return '已构建招式核心：一证永证，长期不用也不掉熟练度；点击解构（解构后下次需重新构建）';
            return '核心已解构：点击重新构建（熟练及以上都需要构建招式核心）';
        };
        const toggleSkillCore = (s) => {
            if (!s) return;
            if (!isContracted.value) { VowmonDialog.toast('仅与御兽师契约的精灵可构建招式核心', 'warning', { duration: 2600 }); return; }
            if (!skillNeedsCore(s.level)) { VowmonDialog.toast('入门招式不构建招式核心', 'info', { duration: 2200 }); return; }
            s.core = !s.core;
            syncSameNameRacial(s.name, s.level, s.core);
        };
        const toggleRacialCore = (entry) => {
            if (!entry || entry.learned === false) return;
            if (!isContracted.value) { VowmonDialog.toast('仅与御兽师契约的精灵可构建招式核心', 'warning', { duration: 2600 }); return; }
            if (!skillNeedsCore(entry.level)) { VowmonDialog.toast('入门招式不构建招式核心', 'info', { duration: 2200 }); return; }
            entry.core = !entry.core;
            syncSameNameNormal(entry.name, entry.level, entry.core);
        };
        const toggleInheritedCore = (s) => {
            if (!s) return;
            if (!isContracted.value) { VowmonDialog.toast('仅与御兽师契约的精灵可构建招式核心', 'warning', { duration: 2600 }); return; }
            if (!skillNeedsCore(s.level)) { VowmonDialog.toast('入门招式不构建招式核心', 'info', { duration: 2200 }); return; }
            s.core = !s.core;
        };
        const setInheritedLevel = (s, lv) => { applySkillLevelRule(s, lv); };
        /* 数据落库 / 换种族后对齐：保留已填的领悟等级、熟练度与核心状态，补新节点，删旧节点 */
        const syncRacialSkills = () => {
            const rows = racialRows.value.filter(r => r.move && r.move.name);
            if (!rows.length) return;   // 数据还没落库：保留档案里已有的种族招式，别清空
            const names = rows.map(r => r.move.name);
            form.value.racialSkills = form.value.racialSkills.filter(e => names.includes(e.name));
            rows.forEach(r => {
                let e = form.value.racialSkills.find(x => x.name === r.move.name);
                if (!e) {
                    e = { name: r.move.name, level: '入门', unlockLevel: r.baseLevel, learned: false, core: false };
                    form.value.racialSkills.push(e);
                }
                if (e.unlockLevel == null) e.unlockLevel = r.baseLevel;
                if (!e.learned || !isContracted.value || !skillNeedsCore(e.level)) e.core = false;
                else if (typeof e.core !== 'boolean') e.core = true;
            });
        };
        const clampUnlock = (row) => {
            if (!row || !row.entry || row.baseLevel == null) return;
            const base = Number(row.baseLevel);
            const v = Number(row.entry.unlockLevel);
            if (!isFinite(v)) { row.entry.unlockLevel = base; return; }
            row.entry.unlockLevel = Math.min(base + 10, Math.max(base - 10, Math.round(v)));
        };
        const toggleRacialLearned = (row) => {
            if (!row || !row.entry) return;
            const entry = row.entry;
            entry.learned = !entry.learned;
            if (entry.learned) {
                const same = form.value.skills.find(s => String((s && s.name) || '').trim() === String(entry.name || '').trim());
                if (same) {
                    entry.level = same.level || '入门';
                    entry.core = isContracted.value && skillNeedsCore(entry.level) ? !!same.core : false;
                } else {
                    entry.core = isContracted.value && skillNeedsCore(entry.level);
                }
            } else {
                entry.core = false;
            }
        };
        const racialCoreOn = (entry) => coreOn(entry);
        const setRacialLevel = (entry, lv) => {
            if (!entry) return;
            applySkillLevelRule(entry, lv);
            syncSameNameNormal(entry.name, lv, entry.core);
        };
        const setSkillLevel = (s, lv) => {
            if (!s) return;
            applySkillLevelRule(s, lv);
            syncSameNameRacial(s.name, lv, s.core);
        };
        const editRacialSkill = (name) => {
            editingSkillIndex.value = -1;
            activeSkillIndex.value = -1;
            speciesPickerIndex.value = -1;
            editingRacialName.value = editingRacialName.value === name ? '' : name;
        };
        const finishRacialSkill = () => { editingRacialName.value = ''; };

        const MODE_OPTIONS = [
            { value: '', label: '无' },
            { value: '迅疾', label: '迅疾', hint: '先手' },
            { value: '刚猛', label: '刚猛', hint: '高威力' }
        ];
        const addInheritedSkill = () => {
            form.value.inheritedSkills.push({ name: '', level: '入门', mode: '', core: false });
        };
        const removeInheritedSkill = (i) => { form.value.inheritedSkills.splice(i, 1); };

        /* 核心统计：
           - 仅契约精灵的核心才有效；coreCount 只数当前已构建的核心（解构的不算）
           - coreEligibleCount 数熟练及以上的招数；coreMissing 为其中尚未构建/已解构的待重建数
           - 核心不设上限：超过 4 个只提示，不拦保存 */
        const coreEligibleCount = computed(() => {
            let n = 0;
            const hit = (s) => { if (s && String(s.name || '').trim() && skillNeedsCore(s.level)) n++; };
            form.value.skills.forEach(hit);
            form.value.racialSkills.forEach(s => { if (s && s.learned) hit(s); });
            form.value.inheritedSkills.forEach(hit);
            return n;
        });
        const coreCount = computed(() => {
            if (!isContracted.value) return 0;
            let n = 0;
            const hit = (s) => { if (s && s.core === true && String(s.name || '').trim() && skillNeedsCore(s.level)) n++; };
            form.value.skills.forEach(hit);
            form.value.racialSkills.forEach(s => { if (s && s.learned) hit(s); });
            form.value.inheritedSkills.forEach(hit);
            return n;
        });
        const coreMissing = computed(() => isContracted.value ? Math.max(0, coreEligibleCount.value - coreCount.value) : 0);
        const coreOver = computed(() => coreCount.value > 4);


        const toggleSpeciesPicker = (i) => {
            speciesPickerKw.value = '';
            speciesPickerIndex.value = speciesPickerIndex.value === i ? -1 : i;
        };
        const onSkillFocus = (i) => {
            activeSkillIndex.value = i;
            speciesPickerIndex.value = -1;
        };
        const pickSpeciesSkill = (i, name) => {
            if (form.value.skills[i]) form.value.skills[i].name = name;
            speciesPickerIndex.value = -1;
            speciesPickerKw.value = '';
            activeSkillIndex.value = -1;
        };
        const manualSkill = (i) => {
            speciesPickerIndex.value = -1;
            speciesPickerKw.value = '';
            activeSkillIndex.value = -1;
            nextTick(() => {
                const el = document.querySelector('.skill-edit-wrap .sk-name');
                if (el) el.focus();
            });
        };
        const newSkill = () => {
            if (!form.value.speciesId) {
                VowmonDialog.toast('请先选择种族，再添加招式', 'warning');
                return;
            }
            editingRacialName.value = '';
            form.value.skills.push({ name: '', level: '入门', core: false });
            editingSkillIndex.value = form.value.skills.length - 1;
            activeSkillIndex.value = -1;
            speciesPickerKw.value = '';
            speciesPickerIndex.value = editingSkillIndex.value;
        };
        const editSkill = (i) => {
            editingRacialName.value = '';
            editingSkillIndex.value = i;
        };
        const finishSkill = (i) => {
            const s = form.value.skills[i];
            if (s && !String(s.name || '').trim()) form.value.skills.splice(i, 1);
            else if (s) {
                if (!isContracted.value || !skillNeedsCore(s.level)) s.core = false;
                else if (typeof s.core !== 'boolean') s.core = true;
                syncSameNameRacial(s.name, s.level, s.core);
            }
            editingSkillIndex.value = -1;
        };
        const removeSkill = (i) => {
            form.value.skills.splice(i, 1);
            editingSkillIndex.value = -1;
        };
        /* 招式属性图标：来自招式表 type → type-config.js 的图标 */
        const skillTypeIcon = (name) => {
            const s = (typeof allSkillsData !== 'undefined' && Array.isArray(allSkillsData) ? allSkillsData : [])
                .find(x => x.name === name);
            const t = (typeof typeData !== 'undefined' && Array.isArray(typeData) ? typeData : [])
                .find(x => x.name === (s && s.type));
            return (t && t.icon) || 'fa-solid fa-bolt';
        };
        const skillNames = (typeof allSkillsData !== 'undefined' && Array.isArray(allSkillsData))
            ? allSkillsData.map(s => String(s.name || '')).filter(Boolean) : [];
        const activeSkillIndex = ref(-1);
        /* 只按当前行输入的关键词过滤，最多 8 条 */
        const skillSuggestions = computed(() => {
            const i = activeSkillIndex.value;
            const s = form.value.skills[i];
            const kw = s ? String(s.name || '').trim().toLowerCase() : '';
            if (!s || !kw) return [];
            return skillNames.filter(n => n.toLowerCase().includes(kw)).slice(0, 8);
        });
        const setSkillName = (i, name) => {
            if (form.value.skills[i]) form.value.skills[i].name = name;
            activeSkillIndex.value = -1;
            speciesPickerIndex.value = -1;
        };

        /* --------------------------------------------------- 成就经历 */
        const addMilestone = () => { form.value.milestones.push({ chapter: '', title: '', date: '', note: '' }); };

        /* ------------------------------------------------------------- 保存 */
        const saveItem = () => {
            if (!form.value.speciesId) {
                VowmonDialog.toast('请先选择种族（昵称可以不填，默认用种族名当称呼）', 'warning');
                return;
            }
            const item = normalizeIndividual(form.value);
            item.items = (form.value.items || []).map(r => {
                const q = parseInt(r && r.qty, 10);
                return {
                    itemId: String((r && r.itemId) || '').trim(),
                    name: String((r && r.name) || '').trim(),
                    qty: (isFinite(q) && q > 0) ? q : 1,
                    note: String((r && r.note) || '')
                };
            }).filter(it => it.itemId || it.name || it.note);
            /* VOW-127：个体进化（可选）——选了目标才保存 evoPlan；只保留 keys 勾选的项，没选则不带该字段 */
            const ep = form.value.evoPlan || {};
            const epTo = String(ep.to || '').trim();
            if (epTo) {
                const epKeys = Array.isArray(ep.keys) ? ep.keys : [];
                const want = EVO_KEYS.map(k => k.key).filter(k => epKeys.indexOf(k) > -1);
                item.evoPlan = {
                    to: epTo,
                    keys: want,
                    material: want.indexOf('material') > -1 ? String(ep.material || '').trim() : '',
                    environment: want.indexOf('environment') > -1 ? String(ep.environment || '').trim() : '',
                    ritual: want.indexOf('ritual') > -1 ? String(ep.ritual || '').trim() : ''
                };
            } else {
                delete item.evoPlan;
            }
            const prevRec = (isEdit.value && editIndex.value > -1) ? individuals.value[editIndex.value] : null;
            const prevOwnerId = prevRec ? String(prevRec.ownerId == null ? '' : prevRec.ownerId) : '';
            if (isEdit.value && editIndex.value > -1) {
                individuals.value.splice(editIndex.value, 1, item);
            } else {
                individuals.value.push(item);
            }
            saveLocal();
            /* VOW-190：主人变了 → 旧主人 vowIds 移除、新主人 vowIds 加入；人物镜像真的有变化才写 + 标脏 */
            if (typeof OwnerSync !== 'undefined') {
                const synced = OwnerSync.applyOwnerChange(characters.value, item.id, prevOwnerId, item.ownerId);
                if (synced && synced.changed) saveCharactersBag();
            }
            showModal.value = false;
            VowmonDialog.toast('已保存到本机，前台已生效。改完记得点「一键同步」推到仓库', 'success', { duration: 3600 });
        };

        const openDeleteConfirm = (index, name) => {
            deleteTargetIndex.value = index;
            VowmonDialog.confirm(
                '确定要删除御兽精灵 <strong>' + VowmonDialog.esc(name || '') + '</strong> 吗？<br>引用它的人物档案会失去这只精灵。',
                { type: 'danger', title: '确认删除', okText: '确认删除', cancelText: '再想想', html: true }
            ).then((ok) => {
                if (ok && deleteTargetIndex.value > -1) {
                    const gone = individuals.value[deleteTargetIndex.value];
                    const goneId = gone ? String(gone.id == null ? '' : gone.id) : '';
                    individuals.value.splice(deleteTargetIndex.value, 1);
                    saveLocal();
                    /* VOW-190：从所有人物 vowIds 里移除这只精灵（人物镜像真的有变化才写 + 标脏） */
                    if (goneId && typeof OwnerSync !== 'undefined') {
                        const synced = OwnerSync.removeIndividualFromCharacters(characters.value, goneId);
                        if (synced && synced.changed) saveCharactersBag();
                    }
                    VowmonDialog.toast('已删除', 'success');
                }
                deleteTargetIndex.value = -1;
            });
        };

        /* --------------------------------------------------- 性格（影响种族值） */
        const natureOptions = computed(() => allNatures.map(n => ({
            value: String(n.name || ''),
            label: String(n.name || ''),
            hint: (n.up ? '+' + n.up : '') + (n.up && n.down ? ' / ' : '') + (n.down ? '-' + n.down : '')
        })).filter(n => n.value));
        const natureHintOf = (name) => {
            const n = allNatures.find(x => x.name === name);
            return n ? ((n.up ? '+' + n.up : '') + (n.up && n.down ? ' / ' : '') + (n.down ? '-' + n.down : '')) : '';
        };

        /* --------------------------------------------------- 主人下拉选项 */
        /* 首项「无主 / 未定」：没有它，选了主人之后就没法在界面上清空归属（VOW-190） */
        const ownerOptions = computed(() => [{ value: '', label: '无主 / 未定' }].concat(characters.value.map(c => ({ value: c.id, label: c.name }))));

        /* --------------------------------------------------- 个体进化（VOW-127） */
        const evoToOptions = computed(() => {
            const sp = speciesOf(form.value.speciesId);
            const ids = (sp && Array.isArray(sp.evoTo) ? sp.evoTo : []).map(x => String(x)).filter(Boolean);
            const cur = form.value.evoPlan ? String(form.value.evoPlan.to || '') : '';
            if (cur && ids.indexOf(cur) === -1) ids.push(cur);
            return [{ value: '', label: '不设置' }].concat(ids.map(id => {
                const v = (vows.value || []).find(x => String(x.id) === id);
                return { value: id, label: v ? (v.name + ' №' + id) : ('№' + id + '（图鉴未收录）') };
            }));
        });
        const evoPlanFallback = computed(() => {
            const sp = speciesOf(form.value.speciesId);
            const to = form.value.evoPlan ? String(form.value.evoPlan.to || '') : '';
            const list = (sp && Array.isArray(sp.evoMethods)) ? sp.evoMethods : [];
            const hit = to ? list.find(m => m && String(m.to) === to) : null;
            return {
                material: hit && hit.material ? String(hit.material) : '',
                environment: hit && hit.environment ? String(hit.environment) : '',
                ritual: hit && hit.ritual ? String(hit.ritual) : ''
            };
        });
        const evoPlanPlaceholder = (label, key) => {
            const fb = evoPlanFallback.value[key];
            if (fb) return '留空沿用图鉴：' + fb;
            return '留空沿用图鉴：图鉴未填写' + label;
        };
        const toggleEvoKey = (key) => {
            if (!form.value.evoPlan) form.value.evoPlan = { to: '', keys: [], material: '', environment: '', ritual: '' };
            const cur = Array.isArray(form.value.evoPlan.keys) ? form.value.evoPlan.keys : [];
            if (cur.indexOf(key) > -1) {
                form.value.evoPlan.keys = cur.filter(k => k !== key);
            } else {
                form.value.evoPlan.keys = EVO_KEYS.map(k => k.key).filter(k => cur.indexOf(k) > -1 || k === key);
            }
        };

        /* --------------------------------------------------- 血脉招式：属性 → 招式两级选择 */
        const attrOptions = (typeof typeData !== 'undefined' && Array.isArray(typeData)) ? typeData.map(t => t.name) : [];
        /* 科优先取个体自带，否则继承种族图鉴的科；决定族尊下发的十八系招式 */
        const speciesFamily = computed(() => {
            const s = speciesOf(form.value.speciesId);
            return String((s && s.taxonomy && s.taxonomy.family) || '');
        });
        const effectiveFamily = computed(() => String(form.value.taxonomy && form.value.taxonomy.family || '') || speciesFamily.value);
        const bloodlineSkillOptions = computed(() => {
            const fam = effectiveFamily.value;
            const families = (typeof allBloodlineFamiliesData !== 'undefined' && allBloodlineFamiliesData && typeof allBloodlineFamiliesData === 'object')
                ? allBloodlineFamiliesData : {};
            const cur = String(form.value.bloodlineSkill || '');
            let list = [];
            if (fam && families[fam] && Array.isArray(families[fam].skills)) {
                /* 同一科共用族尊下发的十八系招式；选了血脉属性就优先显示对应系 */
                const rows = families[fam].skills;
                let picked = rows.filter(s => s && s.type === form.value.bloodlineAttr).map(s => String(s.name || ''));
                if (!picked.length) picked = rows.map(s => String((s && s.name) || '')).filter(Boolean);
                list = picked;
            } else {
                const all = (typeof allBloodlineSkillsData !== 'undefined' && Array.isArray(allBloodlineSkillsData)) ? allBloodlineSkillsData : [];
                list = all.filter(s => s && s.type === form.value.bloodlineAttr).map(s => String(s.name || '')).filter(Boolean);
            }
            if (cur && !list.includes(cur)) list = list.concat([cur]);   // 兼容旧数据 / 自定义名
            return list.filter(Boolean);
        });
        /* 换属性时清空已选招式，避免选到别的属性的招式 */
        const bloodlineAttrModel = computed({
            get: () => form.value.bloodlineAttr,
            set: (v) => { form.value.bloodlineAttr = v; form.value.bloodlineSkill = ''; }
        });

        /* --------------------------------------------------- 种族选择（单选） */
        const filteredSpecies = computed(() => {
            const kw = speciesSearchInput.value.trim().toLowerCase();
            let pool = (vows.value || []).filter(p => p.name)
                .map(p => ({ id: String(p.id), name: String(p.name), img: p.image ? getImgUrl(p.image) : '' }));
            if (kw) {
                pool = pool.filter(p => p.name.toLowerCase().includes(kw) || p.id.includes(kw));
            }
            return pool.slice(0, 120);
        });
        /* 种族自带唯一天禀时（ability 字段 / 图鉴天禀绑定），选完种族直接自动填上 */
        const pickSpecies = (vow) => {
            /* 列表项只有 id/name/img，ability 得回图鉴取全量（VOW-142：默认天禀要优先主天禀） */
            const full = speciesOf(vow.id) || vow;
            form.value.speciesId = full.id;
            const auto = traitsForSpecies(full);
            /* 单个天禀槽：选种族时只填默认的一个（优先种族主天禀），不累积成多个 */
            if (auto.length) {
                const primary = String(full.ability || '').trim() || auto[0];
                form.value.traits = [primary];
                VowmonDialog.toast('已自动填入该种族的天禀：' + primary, 'success', { duration: 2200 });
            } else {
                /* VOW-142：新种族没有可学天禀时，清掉上个种族的残留，不留跨种族天禀 */
                if (form.value.traits.length) form.value.traits = [];
            }
            showSpeciesModal.value = false;
            nextTick(syncRacialSkills);
        };
        const formSpeciesLabel = computed(() => {
            const s = speciesOf(form.value.speciesId);
            return s ? { name: s.name, id: '#' + s.id } : {};
        });
        const formSpeciesImage = computed(() => speciesImageOf(form.value));
        const formStageColor = computed(() => stageColorOfName(stageNameOf(form.value.level)));

        /* ------------------------------------------------ 权 · 位 · 力（阶元 / 阶位 / 等级） */
        const speciesTaxOf = (key) => {
            const s = speciesOf(form.value.speciesId);
            return String((s && s.taxonomy && s.taxonomy[key]) || '');
        };
        /* 当前等级对应的阶位能掌哪一层阶元（族尊→科、基座→目…） */
        const formScope = computed(() => RANK_SCOPE[stageNameOf(form.value.level)] || RANK_SCOPE['元']);
        /* 该层阶元的具体名字：先看个体自己的分类学，再继承种族图鉴 */
        const formScopeValue = computed(() => {
            const t = form.value.taxonomy || {};
            return String(t[formScope.value.key] || '') || speciesTaxOf(formScope.value.key);
        });
        const scopeOfItem = (item) => RANK_SCOPE[stageNameOf(item && item.level)] || null;
        /* VOW-155：果位从族尊级（科）起；初灵 / 升灵默认无座，人工勾了权按「特例」显示 */
        const scopeTextOf = (item) => {
            const custom = String((item && item.scopeNote) || '').trim();
            if (custom) return custom;
            const sc = scopeOfItem(item);
            if (!sc) return '掌权';
            if (sc.canHold === false) return '掌权（特例）';
            const t = (item && item.taxonomy) || {};
            const s = speciesOf(item && item.speciesId);
            const v = String(t[sc.key] || '') || String((s && s.taxonomy && s.taxonomy[sc.key]) || '');
            return '掌' + sc.label + (v ? '·' + v : '');
        };
        const toggleFlag = (key) => {
            form.value.rankFlags[key] = !form.value.rankFlags[key];
            /* 取消【权】就不是掌权者了：掌权类型 / 节点 / 亚级一起清掉 */
            if (key === 'quan' && !form.value.rankFlags.quan) clearAuthType();
        };

        /* ------------------------------------------------ 晋位 · 掌权（VOW-155） */
        const AUTH_ROOT_OPTIONS = [0, 1, 2, 3, 4, 5];
        const ensureAuth = () => {
            if (!form.value.authority || typeof form.value.authority !== 'object') {
                form.value.authority = { roots: 0, rootNames: [], type: '', node: '', subRank: '' };
            }
            if (!Array.isArray(form.value.authority.rootNames)) form.value.authority.rootNames = [];
            return form.value.authority;
        };
        const clearAuthType = () => {
            const a = ensureAuth();
            a.type = '';
            a.node = '';
            a.subRank = '';
        };
        /* 当前境界能不能掌权：初灵 / 升灵默认不能，只提示不拦保存 */
        const formCanHold = computed(() => {
            const sc = RANK_SCOPE[stageNameOf(form.value.level)];
            return !sc || sc.canHold !== false;
        });
        const rootFavorOf = (n) => AUTH_ROOT_FAVOR[Math.max(0, Math.min(AUTH_ROOT_MAX, Number(n) || 0))] || '';
        const rootFeelOf = (n) => AUTH_ROOT_FEEL[Math.max(0, Math.min(AUTH_ROOT_MAX, Number(n) || 0))] || '';
        const formRootFavor = computed(() => rootFavorOf((form.value.authority && form.value.authority.roots) || 0));
        const formRootFeel = computed(() => rootFeelOf((form.value.authority && form.value.authority.roots) || 0));
        const setRoots = (n) => {
            const a = ensureAuth();
            const v = Math.max(0, Math.min(AUTH_ROOT_MAX, Number(n) || 0));
            a.roots = v;
            if (!v) a.rootNames = [];
            else if (a.rootNames.length > v) a.rootNames = a.rootNames.slice(0, v);
        };
        const setRootName = (i, v) => {
            const a = ensureAuth();
            const arr = a.rootNames.slice();
            while (arr.length < a.roots) arr.push('');
            arr[i] = String(v == null ? '' : v);
            a.rootNames = arr.slice(0, a.roots);
        };
        /* 只有选「亚位」才留亚级；切走类型或取消掌权就清掉不适用字段 */
        watch(() => form.value.authority && form.value.authority.type, (t) => {
            const a = ensureAuth();
            if (!t) {
                a.node = '';
                a.subRank = '';
            } else if (t !== '亚位') {
                a.subRank = '';
            }
        });

        const closeModal = (target) => {
            if (target === 'edit') showModal.value = false;
            if (target === 'species') showSpeciesModal.value = false;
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
                const remoteBag = await GitHubSync.downloadJson(config.value.token, config.value.owner, targetRepos()[0], 'book/individuals-data.json');
                const res = await VowmonDiff.review({
                    mode: 'push',
                    sourceLabel: '本机草稿',
                    targetLabel: '云端仓库（' + targetRepos()[0] + '）',
                    sections: [{
                        label: '御兽精灵',
                        local: individuals.value,
                        remote: remoteBag && Array.isArray(remoteBag.individuals) ? remoteBag.individuals : [],
                        key: p => p.id,
                        name: p => displayName(p) || p.id
                    }]
                });
                if (!res.ok) {
                    if (res.empty) VowmonDialog.toast('本机与云端内容一致，无需同步', 'info', { duration: 2600 });
                    return;
                }

                const content = JSON.stringify({
                    individuals: res.sections[0].merged,
                    fieldTemplates: fieldTemplates.value,
                    groups: individualGroups.value
                }, null, 1) + '\n';
                for (const repo of targetRepos()) {
                    await GitHubSync.uploadFile(config.value.token, config.value.owner, repo, 'book/individuals-data.json', content, 'update individuals data');
                }
                // 全选（完整同步）才清「未同步」标记
                if (res.all && window.VowmonStore) VowmonStore.markSynced('individuals');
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
                const bag = await GitHubSync.downloadJson(cfg.token, cfg.owner, repo, 'book/individuals-data.json');
                if (!bag || !Array.isArray(bag.individuals)) throw new Error('仓库里没有 book/individuals-data.json，或字段不是 individuals 数组');

                // 弹出差异预览：每条修改可单独勾选是否覆盖本机
                const res = await VowmonDiff.review({
                    mode: 'pull',
                    sourceLabel: '云端仓库（' + repo + '）',
                    targetLabel: '本机草稿',
                    sections: [{
                        label: '御兽精灵',
                        local: individuals.value,
                        remote: bag.individuals,
                        key: p => p.id,
                        name: p => displayName(p) || p.id
                    }]
                });
                if (!res.ok) {
                    if (res.empty) VowmonDialog.toast('云端与本机内容一致，无需拉取', 'info', { duration: 2600 });
                    return;
                }

                individuals.value = res.sections[0].merged.map(normalizeIndividual);
                fieldTemplates.value = Array.isArray(bag.fieldTemplates) ? bag.fieldTemplates.map(String).filter(Boolean) : [];
                /* VOW-143：分组表跟着一起回来；远端旧文件没这个键就保留本机 */
                if (Array.isArray(bag.groups)) individualGroups.value = normalizeIndGroups(bag.groups);
                const bagOut = { individuals: individuals.value, fieldTemplates: fieldTemplates.value, groups: individualGroups.value };
                if (res.all && window.VowmonStore) VowmonStore.replace('individuals', bagOut);
                else if (window.VowmonStore) VowmonStore.save('individuals', bagOut);
                VowmonDialog.toast('已拉取 ' + res.count + ' 处修改（共 ' + individuals.value.length + ' 位御兽精灵）', 'success', { duration: 3200 });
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

            /* 点击天禀/招式搜索框以外的区域时，收起对应下拉。
               必须用捕获阶段的 pointerdown（true）：编辑弹窗 .modal 上有 @click.stop，
               冒泡阶段的 click 到不了 document（之前因此点弹窗内其它地方收不回天禀下拉）；
               捕获阶段先于目标元素的 @click.stop 执行，按下即收，之后回弹的 click 也不会把菜单重新顶开。 */
            document.addEventListener('pointerdown', (e) => {
                const target = e.target && e.target.closest ? e.target : null;
                if (!target) return;
                if (!target.closest('.trait-wrap')) showTraitMenu.value = false;
                if (!target.closest('.skill-edit-wrap')) { activeSkillIndex.value = -1; speciesPickerIndex.value = -1; }
            }, true);

            try {
                const mirror = window.VowmonStore ? VowmonStore.getMirror('individuals') : null;
                if (mirror && Array.isArray(mirror.individuals)) {
                    individuals.value = mirror.individuals.map(normalizeIndividual);
                } else {
                    individuals.value = ((typeof allIndividualsData !== 'undefined' && allIndividualsData) || []).map(normalizeIndividual);
                }
                fieldTemplates.value = (mirror && Array.isArray(mirror.fieldTemplates)) ? mirror.fieldTemplates.map(String).filter(Boolean) : [];
                /* VOW-143：自定义分组表；无镜像回退全局（可空） */
                if (mirror && Array.isArray(mirror.groups)) {
                    individualGroups.value = normalizeIndGroups(mirror.groups);
                } else {
                    individualGroups.value = normalizeIndGroups(typeof allIndividualGroups !== 'undefined' ? allIndividualGroups : null);
                }
                /* VOW-190：人物取值同 VOW-187 口径 —— 本机镜像优先（人物页未同步的草稿也看得到），其次全局；
                   characters 与 charOwnerList 共用同一批对象，ownerId 同步改 vowIds 后两处立即可见 */
                const charMirror = window.VowmonStore ? VowmonStore.getMirror('characters') : null;
                const ownerList = (charMirror && Array.isArray(charMirror.characters))
                    ? charMirror.characters
                    : ((typeof allCharactersData !== 'undefined' && allCharactersData) || []);
                characters.value = ownerList.map(c => Object.assign({}, c, {
                    vowIds: (typeof OwnerSync !== 'undefined') ? OwnerSync.readVowIds(c) : (Array.isArray(c && c.vowIds) ? c.vowIds.map(String) : [])
                }));
                charOwnerList.value = characters.value;
                charOwnerGroups.value = normalizeIndGroups(
                    (charMirror && Array.isArray(charMirror.groups)) ? charMirror.groups
                        : (typeof allCharGroups !== 'undefined' ? allCharGroups : null)
                );
                vows.value = (typeof allVowsData !== 'undefined' && allVowsData) || [];
            } catch (err) {
                console.error('御兽精灵档案初始化失败', err);
            }

            /* VOW-226：图鉴物品目录（默认款 + 定制款） */
            if (!readItemCatalog() && window.VowmonData && VowmonData.softReady) {
                VowmonData.softReady(['items']).then(readItemCatalog).catch(() => { /* 没物品目录就只用存量条目 */ });
            }
            if (window.VowmonData && VowmonData.onChange) VowmonData.onChange('items', readItemCatalog);

            /* 种族招式数据：VOW-095 落库前读不到就保持「待定」，不拦表单 */
            if (window.RacialSkills) {
                RacialSkills.load().then(() => {
                    racialVersion.value++;
                    syncRacialSkills();
                }).catch(() => { /* 读取失败不拦页面 */ });
            }
        });

        return {
            config, individuals, characters, isSyncing,
            showModal, isEdit, form, traitInput, itemsInput,
            itemCatalog, itemOptions, onItemPick, addItem, removeItem,
            searchName, filteredList, indexOfItem,
            VIEW_MODES, viewMode, setView, viewSections, viewCount, showSections, secEmptyText, hideEmptyGroups, toggleHideEmpty,
            individualGroups, groupInfo, groupColor, groupOptions,
            showGroupModal, groupDraft, openGroupModal, addGroup, renameGroup, onGroupRename, closeGroupModal, setGroupColor, removeGroup, IND_PALETTE,
            ownerGroupOf, tagsOf, typesOfItem, REALM_KEYS,
            avgLevel, bloodCount, ownerCount,
            speciesLabel, speciesImageOf, ownerLabel, displayName,
            cardColor, stageColorOf, stageColorOfName, bloodColorOf,
            lvColorOf, lvDescOf,
            stageName: stageNameOf, RANK_BANDS: StageConfig.bands(),
            GENDERS, BLOODLINES, SKILL_LEVELS, TAX_FIELDS, traitInputEl, traitNames,
            natureOptions, natureHintOf, ownerOptions,
            EVO_KEYS, evoToOptions, evoPlanPlaceholder, toggleEvoKey,
            attrOptions, bloodlineSkillOptions, bloodlineAttrModel, speciesFamily, effectiveFamily,
            showTraitMenu, onTraitInput, traitSuggestions, addTrait, pickTrait, removeTrait, addTraitViaDialog, traitFromBook,
            speciesTraits, traitLocked, traitInSpecies,
            traitAdding, openTraitInput, focusTraitInput, cancelTraitInput,
            activeSkillIndex, skillSuggestions, setSkillName,
            editingSkillIndex, skillTypeIcon, newSkill, editSkill, finishSkill, removeSkill,
            editingRacialName, racialOpen, racialChipRows, racialLearnedCount, racialMoveCount,
            editRacialSkill, finishRacialSkill, setRacialLevel, setSkillLevel, racialCoreOn, mustHaveCore: skillNeedsCore,
            isContracted, coreOn, canToggleCore, coreTip, toggleSkillCore, toggleRacialCore, toggleInheritedCore, setInheritedLevel,
            speciesPickerIndex, speciesPickerKw, speciesSkillList, speciesSkillHits,
            toggleSpeciesPicker, onSkillFocus, pickSpeciesSkill, manualSkill,
            racialRows, racialVersion, clampUnlock, toggleRacialLearned, syncRacialSkills,
            MODE_OPTIONS, addInheritedSkill, removeInheritedSkill, coreCount, coreMissing, coreEligibleCount, coreOver,
            addMilestone,
            fieldTemplates, addCustomField, removeCustomField,
            knownFieldLabels, isTemplateField, toggleTemplateField, applyFieldToAll,
            openEditor, saveItem,
            openDeleteConfirm, closeModal,
            showSpeciesModal, speciesSearchInput, filteredSpecies, pickSpecies,
            openSpeciesModal, formSpeciesLabel, formSpeciesImage, formStageColor,
            RANK_FLAGS, RANK_SCOPE, formScope, formScopeValue, scopeTextOf, scopeOfItem, toggleFlag,
            AUTH_TYPES, SUB_RANKS, AUTH_ROOT_OPTIONS, AUTH_ROOT_MAX,
            rootFavorOf, rootFeelOf, formRootFavor, formRootFeel, formCanHold, setRoots, setRootName, clearAuthType,
            syncToGitHub, pullFromRepo
        };
    }
});
app.component('vow-select', window.VowSelect);
app.component('vow-textarea', window.VowTextarea);
app.component('vow-date', window.VowDate);
app.component('vow-chapter', window.VowChapter);
app.mount('#app');
});
