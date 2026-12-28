/**
 * 数据加载器（站点与数据解耦的唯一入口）
 *
 * 站点仓库（vowmon）只放网站本体，**不再保存任何数据**；
 * 所有数据都在数据仓库（vowmon_data）里，按用途分目录，以 JSON 存放：
 *
 *   game/vow-data.json      精灵
 *   game/skills-data.json   招式
 *   game/traits-data.json   天禀
 *   game/items-data.json    物品
 *   game/natures-data.json  性格
 *   game/stages-data.json   阶段境界（等级 → 境界名/颜色）
 *   book/individuals-data.json  书内御兽精灵个体
 *   book/characters-data.json   书内御兽人物
 *   book/inventory-data.json    物资库存（VOW-170，只有后台读写）
 *   book/quotes-data.json       语录集（VOW-198，公开页 world/quotes.html + 后台 admin-quotes）
 *   intel/story.json            情报故事日
 *   reference/myth-data.json    神话原型（单独 loader 读取）
 *
 * 用法（页面里）：
 *   VowmonData.ready(['vows']).then(function () { ... 数据到位后再挂载 Vue ... });
 *
 * ── 取数顺序（本地优先，再和云端对比）────────────────────────────
 *   1. 本机镜像（localStorage: vowmon_mirror_<key>）
 *      后台刚改过 / 刚同步的数据，同一台电脑的前台**立刻**就能看到，不用等网络；
 *   2. 云端数据仓库（依次尝试三个源，前一个失败自动换下一个）：
 *      - window.VOWMON_SITE_CONFIG.dataCdnBase（默认是本站 /data 反向代理，CF 边缘缓存）
 *      - https://cdn.jsdelivr.net/gh/luo029/vowmon_data@main
 *      - https://raw.githubusercontent.com/luo029/vowmon_data/main
 *   拉到云端数据后会和本地镜像比对：
 *      - 一样 → 什么都不做；
 *      - 不一样且本地没有「未同步的修改」→ 用云端覆盖，页面自动刷新；
 *      - 不一样但本地有未同步的修改 → 保留本地，等你在后台点「一键同步」。
 *
 * ── 跨标签页即时同步 ───────────────────────────────────────────
 *   后台保存时写入本机镜像并广播；前台开着的标签页通过 storage 事件立刻刷新。
 */
(function () {
    // keys：JSON 里的字段名 → 要赋值的全局变量名
    const FILES = {
        vows: {
            file: 'game/vow-data.json', label: '精灵',
            keys: { vows: 'allVowsData' }
        },
        skills: {
            file: 'game/skills-data.json', label: '招式',
            keys: { skills: 'allSkillsData' }
        },
        traits: {
            file: 'game/traits-data.json', label: '天禀',
            keys: { traits: 'allTraitsData' }
        },
        items: {
            file: 'game/items-data.json', label: '物品',
            keys: {
                kinds: 'itemKindsData',
                groups: 'itemGroupsData',
                categories: 'itemCategoriesData',
                currencies: 'itemCurrenciesData',
                items: 'allItemsData'
            }
        },
        natures: {
            file: 'game/natures-data.json', label: '性格',
            keys: { natures: 'allNaturesData', stats: 'natureStats' }
        },
        // 血脉招式（每个属性一技，后台可维护）
        bloodlineSkills: {
            file: 'game/bloodline-skills-data.json', label: '血脉招式',
            keys: { skills: 'allBloodlineSkillsData', families: 'allBloodlineFamiliesData' }
        },
        // VOW-102：racial-skills-data.json 已废除。种族归属随 skills-data.json 的
        // skills[].racial 读取，这里不再注册独立的 racialSkills 数据键，也不做旧表缓存。
        // 书内档案：御兽精灵（书中个体，与图鉴的「种族」分开存）
        individuals: {
            file: 'book/individuals-data.json', label: '御兽精灵',
            keys: { individuals: 'allIndividualsData', groups: 'allIndividualGroups' }
        },
        // 阶段境界（等级 → 境界名/颜色），后台 admin-stages 可自定义；读取走 js/stage-config.js
        stages: {
            file: 'game/stages-data.json', label: '阶段境界',
            keys: { stages: 'allStagesData' }
        },
        // 书内档案：御兽人物（书中角色，持有精灵 / 物品栏 / 存款）
        characters: {
            file: 'book/characters-data.json', label: '御兽人物',
            keys: {
                characters: 'allCharactersData',
                factions: 'allCharFactions',
                groups: 'allCharGroups',
                // 关系预设表：后台人物编辑用（旧数据没这字段时为 undefined，调用方回退内置 15 条）
                relationPresets: 'allCharRelationPresets'
            }
        },
        // 页面内容（世界观四页的文本块）：blocks 是「页.序 → {label, html}」的扁平映射，
        // 前台 js/lore-apply.js 拿它替换 [data-lore] 元素的内容
        lore: {
            file: 'book/lore-data.json', label: '页面内容',
            keys: { pages: 'allLorePages', blocks: 'allLoreBlocks' }
        },
        // 语录集（VOW-198）：一本说者语录 + 若干条摘录，后台 admin-quotes 维护，公开页 world/quotes.html 读取
        quotes: {
            file: 'book/quotes-data.json', label: '语录集',
            keys: { collections: 'allQuotesCollections' }
        },
        // 天地图鉴：四个类别（legendary/mythical/starter/late）的中文名与说明，后台可自定义
        // 物资库存（VOW-170）：书里按故事日消耗的物资与批次，只有后台读写，前台不读
        inventory: {
            file: 'book/inventory-data.json', label: '物资库存',
            keys: { items: 'allInventoryItems' }
        },
        realm: {
            file: 'game/realm-data.json', label: '天地图鉴',
            keys: { labels: 'allRealmLabels', descs: 'allRealmDescs' }
        },
        // 情报系统：故事日（起点/当前/是否已契约）+ 信源名单（对战日期决定在线与档位）
        // 板块与私信按月分文件，体积小、按需取，不进这里（见 js/intel-data.js）
        intelStory: {
            file: 'intel/story.json', label: '情报日历',
            keys: { story: 'allIntelStoryData' }
        },
        intelSources: {
            file: 'intel/sources.json', label: '情报信源',
            keys: { sources: 'allIntelSourcesData' }
        }
    };

    const FALLBACK_BASES = [
        'https://cdn.jsdelivr.net/gh/luo029/vowmon_data@main',
        'https://raw.githubusercontent.com/luo029/vowmon_data/main'
    ];

    const MIRROR_PREFIX = 'vowmon_mirror_';
    const DIRTY_KEY = 'vowmon_dirty_keys';

    /* 本机调试：localhost/127.0.0.1 优先读同源 /data（本地静态服务映射到 datas 工作区），
       并绕过 localStorage 镜像、强制取最新文件，避免改了本地数据前台还是旧内容。 */
    function isLocalDev() {
        try { return /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(location.hostname); } catch (e) { return false; }
    }

    /* ------------------------------ 本地存储小工具 ------------------------------ */

    function lsGet(key) {
        try { return localStorage.getItem(key); } catch (e) { return null; }
    }
    function lsSet(key, value) {
        try { localStorage.setItem(key, value); return true; } catch (e) { return false; }
    }

    function readMirror(key) {
        const raw = lsGet(MIRROR_PREFIX + key);
        if (!raw) return null;
        try {
            const obj = JSON.parse(raw);
            return (obj && typeof obj === 'object' && !Array.isArray(obj)) ? obj : null;
        } catch (e) { return null; }
    }
    function writeMirror(key, obj) {
        try { return lsSet(MIRROR_PREFIX + key, JSON.stringify(obj)); } catch (e) { return false; }
    }

    function dirtyMap() {
        try {
            const m = JSON.parse(lsGet(DIRTY_KEY) || '{}');
            return (m && typeof m === 'object') ? m : {};
        } catch (e) { return {}; }
    }
    function isDirty(key) { return !!dirtyMap()[key]; }
    function setDirty(key, value) {
        const m = dirtyMap();
        m[key] = !!value;
        lsSet(DIRTY_KEY, JSON.stringify(m));
    }

    /* ------------------------------ 全局变量写入 ------------------------------ */

    function vueReactive(value) {
        try {
            if (window.Vue && typeof window.Vue.reactive === 'function') return window.Vue.reactive(value);
        } catch (e) { /* ignore */ }
        return value;
    }
    function isReactiveObj(v) {
        try {
            return !!(window.Vue && typeof window.Vue.isReactive === 'function' && window.Vue.isReactive(v));
        } catch (e) { return false; }
    }

    /**
     * 把数据写进全局变量。
     * 如果全局变量已经是 Vue 响应式对象，就**原地替换内容**，
     * 这样所有引用它的页面（列表 / 图鉴 / 招式…）会立刻重新渲染，不用刷新页面。
     */
    function setGlobal(name, value) {
        const cur = window[name];
        if (isReactiveObj(cur) && Array.isArray(value) && Array.isArray(cur)) {
            cur.splice(0, cur.length);
            for (let i = 0; i < value.length; i++) cur.push(value[i]);
            return cur;
        }
        if (isReactiveObj(cur) && value && typeof value === 'object' && !Array.isArray(value)
            && cur && typeof cur === 'object' && !Array.isArray(cur)) {
            for (const k in cur) {
                if (!Object.prototype.hasOwnProperty.call(value, k)) delete cur[k];
            }
            Object.assign(cur, value);
            return cur;
        }
        window[name] = (value && typeof value === 'object') ? vueReactive(value) : value;
        return window[name];
    }

    /* ------------------------------ 变更通知 ------------------------------ */

    const listeners = {};

    function emitChange(key, data) {
        const list = listeners[key] || [];
        for (let i = 0; i < list.length; i++) {
            try { list[i](data); } catch (e) { /* 单个监听出错不影响其它 */ }
        }
        try {
            document.dispatchEvent(new CustomEvent('vowmon:data-changed', { detail: { key: key, data: data } }));
        } catch (e) { /* ignore */ }
    }

    /**
     * 把一份数据（云端或本地镜像）写进全局变量并通知页面。
     */
    function applyData(key, data) {
        const meta = FILES[key];
        if (!meta || !data) return;
        let assigned = 0;
        for (const k in meta.keys) {
            if (Object.prototype.hasOwnProperty.call(data, k)) {
                setGlobal(meta.keys[k], data[k]);
                assigned++;
            }
        }
        if (!assigned) return;
        if (key === 'items') syncItemConfig(data);
        emitChange(key, data);
    }

    /* ------------------------------ 数据源地址 ------------------------------ */

    function bases() {
        const cfg = window.VOWMON_SITE_CONFIG || {};
        // 后台「同步配置」里填的数据基址优先；读 localStorage 而不是读缓存的对象，
        // 这样在后台改完地址、不刷新页面直接跳到前台也能立刻生效。
        let localBase = '';
        try {
            const local = JSON.parse(lsGet('vowmon_sync_config') || '{}') || {};
            localBase = local.dataCdnBase || '';
        } catch (e) {
            localBase = '';
        }
        const devBase = isLocalDev() ? (location.origin + '/data') : '';
        const raw = [devBase, localBase, cfg.dataCdnBase].concat(FALLBACK_BASES);
        const out = [];
        for (let i = 0; i < raw.length; i++) {
            const b = String(raw[i] || '').trim().replace(/\/+$/, '');
            if (b && out.indexOf(b) === -1) out.push(b);
        }
        return out;
    }

    const cache = {};

    /**
     * 物品的自定义类型 / 分组 / 细分类是在 js/item-config.js 里「加载时」算出来的，
     * 而数据要到 fetch 回来才存在，所以这里补一次：把远端列表写回 item-config。
     * 空数组不动手（空 = 用内置默认）。
     */
    function syncItemConfig(data) {
        try {
            const groups = (Array.isArray(data.groups) ? data.groups : [])
                .map(g => (typeof g === 'string' ? { name: g } : g))
                .filter(g => g && String(g.name || '').trim());
            if (Array.isArray(data.kinds) && data.kinds.length && typeof setItemKinds === 'function') {
                setItemKinds(data.kinds.map(k => String(k).trim()).filter(Boolean));
            }
            if (groups.length && typeof setItemGroups === 'function') setItemGroups(groups);
            if (Array.isArray(data.categories) && data.categories.length && typeof setItemCategories === 'function') {
                setItemCategories(data.categories.map(c => String(c).trim()).filter(Boolean));
            }
            if (Array.isArray(data.currencies) && data.currencies.length && typeof setItemCurrencies === 'function') {
                setItemCurrencies(data.currencies.map(c => String(c).trim()).filter(Boolean));
            }
        } catch (e) {
            // 没引入 item-config.js 的页面不需要这一步
        }
    }

    /* ------------------------------ 拉取云端 ------------------------------ */

    async function fetchRemote(key, fresh) {
        const meta = FILES[key];
        if (!meta) throw new Error('未知数据键：' + key);

        const bust = fresh ? '?_=' + Date.now() : '';
        let lastErr = null;

        for (const base of bases()) {
            try {
                const res = await fetch(base + '/' + meta.file + bust, {
                    cache: fresh ? 'no-store' : 'default'
                });
                if (!res.ok) {
                    lastErr = new Error(base + ' 返回 HTTP ' + res.status);
                    continue;
                }
                const data = await res.json();
                if (!data || typeof data !== 'object' || Array.isArray(data)) {
                    lastErr = new Error(base + ' 返回的数据格式不对');
                    continue;
                }
                let has = false;
                for (const k in meta.keys) {
                    if (Object.prototype.hasOwnProperty.call(data, k)) { has = true; break; }
                }
                if (!has) {
                    lastErr = new Error(base + ' 里没有' + meta.label + '数据字段');
                    continue;
                }
                return data;
            } catch (e) {
                lastErr = e;
            }
        }
        throw new Error(meta.label + '数据加载失败：' + (lastErr && lastErr.message ? lastErr.message : '网络错误'));
    }

    function sameData(a, b) {
        if (!a || !b) return false;
        try { return JSON.stringify(a) === JSON.stringify(b); } catch (e) { return false; }
    }

    /**
     * 后台对账：把云端数据和本机镜像比一比。
     *   云端 == 本地 → 什么都不做；
     *   本地有未同步修改 → 保留本地（别把还没上传的改动冲掉）；
     *   否则 → 用云端覆盖并刷新页面。
     */
    async function reconcile(key) {
        const meta = FILES[key];
        if (!meta) return null;
        // 必须回源拉取（带 ?_=时间戳）：数据代理有 60 秒边缘缓存，
        // 若用普通请求，刚同步完的新数据会被缓存里的旧值「对账」覆盖回去
        let remote;
        try {
            remote = await fetchRemote(key, true);
        } catch (e) {
            return null;   // 云端取不到就保持现状，别把页面搞空
        }
        const local = readMirror(key);
        if (sameData(local, remote)) return remote;
        if (isDirty(key)) return local;
        applyData(key, remote);
        writeMirror(key, remote);
        return remote;
    }

    /* ------------------------------ 加载入口 ------------------------------ */

    function loadKey(key, fresh) {
        const meta = FILES[key];
        if (!meta) return Promise.reject(new Error('未知数据键：' + key));

        const mirror = readMirror(key);

        // 本机已有镜像：先用它渲染（后台刚改完，前台立刻可见），再去云端对账
        // 本地 localhost 调试例外：直接回源 /data 取最新，不被旧镜像拖住
        if (mirror && !fresh && !isLocalDev()) {
            applyData(key, mirror);
            reconcile(key).catch(function () { /* 对账失败不影响已渲染的内容 */ });
            return Promise.resolve(mirror);
        }

        // 没有镜像（第一次访问 / 换设备）：必须等云端
        return fetchRemote(key, fresh).then(function (data) {
            applyData(key, data);
            // 本地有未同步修改时，不要用云端覆盖镜像
            if (!isDirty(key)) writeMirror(key, data);
            return data;
        });
    }

    function load(keys, opts) {
        const fresh = !!(opts && opts.fresh);
        const list = (keys && keys.length) ? keys : ['vows'];
        const tasks = list.map(function (k) {
            const ck = k + (fresh ? ':fresh' : '');
            if (!fresh && cache[ck]) return cache[ck];
            const p = loadKey(k, fresh);
            if (!fresh) cache[ck] = p;
            return p;
        });
        return Promise.all(tasks).then(function () {
            document.dispatchEvent(new CustomEvent('vowmon:data-ready', { detail: { keys: list } }));
        });
    }

    /* ---------- 加载遮罩：避免数据回来前露出未编译的 {{ }} ---------- */

    let bootEl = null;
    let bootTimer = null;

    function showBoot() {
        if (bootEl || !document.body) return;
        bootEl = document.createElement('div');
        bootEl.id = 'vowmon-boot';
        bootEl.setAttribute('style', [
            'position:fixed; inset:0; z-index:99999',
            'display:flex; flex-direction:column; align-items:center; justify-content:center',
            'gap:14px; background:#fff; color:#6b7280',
            'font:600 14px/1.6 system-ui,-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif'
        ].join(';'));
        bootEl.innerHTML =
            '<div style="width:34px;height:34px;border-radius:50%;border:3px solid #ffe3ea;border-top-color:#ff6b8a;animation:vowmon-spin .7s linear infinite"></div>' +
            '<div>正在加载数据…</div>';
        if (!document.getElementById('vowmon-boot-style')) {
            const st = document.createElement('style');
            st.id = 'vowmon-boot-style';
            st.textContent = '@keyframes vowmon-spin{to{transform:rotate(360deg)}}';
            document.head.appendChild(st);
        }
        document.body.appendChild(bootEl);

        bootTimer = setTimeout(function () {
            const t = bootEl && bootEl.querySelector('div:last-child');
            if (t) t.textContent = '数据加载有点慢，请检查网络…';
        }, 8000);
    }

    function hideBoot() {
        if (bootTimer) clearTimeout(bootTimer);
        if (!bootEl) return;
        bootEl.style.transition = 'opacity .18s ease';
        bootEl.style.opacity = '0';
        const el = bootEl;
        setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 200);
        bootEl = null;
    }

    function showError(err) {
        if (bootTimer) clearTimeout(bootTimer);
        if (!bootEl) showBoot();
        if (!bootEl) return;
        bootEl.innerHTML =
            '<div style="font-size:15px;font-weight:800;color:#e11d48">数据加载失败</div>' +
            '<div style="max-width:520px;text-align:center;line-height:1.7">' + String(err && err.message || err) + '</div>' +
            '<button id="vowmon-boot-retry" style="margin-top:6px;padding:8px 18px;border:0;border-radius:999px;background:#ff6b8a;color:#fff;font-weight:700;cursor:pointer">重新加载</button>';
        const btn = bootEl.querySelector('#vowmon-boot-retry');
        if (btn) btn.onclick = function () { location.reload(); };
    }

    /* ------------------------------ 跨标签页同步 ------------------------------ */

    window.addEventListener('storage', function (e) {
        if (!e.key || e.key.indexOf(MIRROR_PREFIX) !== 0) return;
        const key = e.key.slice(MIRROR_PREFIX.length);
        if (!FILES[key]) return;
        const data = readMirror(key);
        if (!data) return;
        applyData(key, data);
    });

    /* ------------------------------ 对外接口 ------------------------------ */

    window.VowmonData = {
        files: FILES,
        bases: bases,
        /** 数据到位后再执行；失败会显示可重试的错误页 */
        ready: function (keys, opts) {
            // 本机所有请求的数据都有镜像且不强制回源 → 数据立刻就能到位，
            // 不显示加载遮罩，避免页面每次打开都闪一下「正在加载数据…」
            const fresh = !!(opts && opts.fresh);
            const list = (keys && keys.length) ? keys : ['vows'];
            const allLocal = !fresh && list.every(function (k) { return !!readMirror(k); });
            if (!allLocal) showBoot();
            const p = load(keys, opts);
            p.then(function () {
                // 挂载发生在同一轮微任务里，rAF 之后隐藏遮罩就不会闪到 {{ }}
                requestAnimationFrame(function () { hideBoot(); });
                // 后台标签页里 rAF 会被节流甚至不触发，用定时器兜底，避免遮罩一直挂着
                setTimeout(function () { hideBoot(); }, 150);
            }, function (err) {
                showError(err);
                throw err;
            });
            return p;
        },
        /** 强制回源（后台用） */
        reload: function (keys) { return load(keys, { fresh: true }); },
        /**
         * 静默加载（可选增强数据用）：不显示加载遮罩、失败不弹错误页。
         * 适合「有内置兜底内容、数据只是覆盖」的场景，比如世界观页面的文本块。
         */
        softReady: function (keys, opts) { return load(keys, opts); },
        get: function (key) {
            const meta = FILES[key];
            if (!meta) return undefined;
            const first = Object.keys(meta.keys)[0];
            return window[meta.keys[first]];
        },
        /**
         * 强制回源拉取单类数据并返回（带 ?_=时间戳，绕开数据代理 60 秒边缘缓存）。
         * 只取数，不写镜像、不改全局；后台批量拉取由调用方决定写镜像 / 清脏。
         */
        fetchFresh: function (key) { return fetchRemote(key, true); },
        /**
         * 把一份数据写进全局变量并通知页面（与内部 applyData 同源）。
         * 供后台从云端拉取后刷新已打开的页面，避免另写一套赋值逻辑。
         */
        apply: function (key, data) { applyData(key, data); },
        /**
         * 监听某类数据的变化。
         * 回调会收到新的原始数据对象，页面自己决定怎么更新界面。
         */
        onChange: function (key, cb) {
            if (!FILES[key] || typeof cb !== 'function') return;
            (listeners[key] = listeners[key] || []).push(cb);
        },
        hideBoot: hideBoot
    };

    /**
     * 本地数据仓库（后台写、前台读）
     *   save()       —— 后台保存时调用：写本机镜像 + 标记「有未同步修改」+ 广播
     *   markSynced() —— 一键同步成功后调用：清掉「未同步」标记
     */
    function audit(action, detail, key) {
        try {
            if (window.AuditLog && window.AuditLog.record) {
                var snap = {};
                if (key) snap['vowmon_mirror_' + key] = readMirror(key);
                snap['vowmon_dirty_keys'] = dirtyMap();
                window.AuditLog.record(action, detail, snap);
            }
        } catch (e) { /* 审计失败不影响数据保存 */ }
    }
    window.VowmonStore = {
        save: function (key, data) {
            if (!FILES[key] || !data) return;
            writeMirror(key, data);
            setDirty(key, true);
            audit('保存', '保存 ' + (FILES[key].label || key) + ' 到本机镜像', key);
            // 同一标签页里的其它组件也能马上收到通知
            try {
                document.dispatchEvent(new CustomEvent('vowmon:data-changed', { detail: { key: key, data: data } }));
            } catch (e) { /* ignore */ }
        },
        markSynced: function (key) {
            setDirty(key, false);
            audit('同步成功', '已推送 ' + (FILES[key].label || key) + ' 到仓库', key);
        },
        /**
         * 用一份「确定就是最新的」数据覆盖本机镜像（后台从云端拉取后用），
         * 同时清掉「未同步」标记。
         */
        replace: function (key, data) {
            if (!FILES[key] || !data) return;
            writeMirror(key, data);
            setDirty(key, false);
            audit('从仓库拉取', '拉取 ' + (FILES[key].label || key) + ' 覆盖本机镜像', key);
            try {
                document.dispatchEvent(new CustomEvent('vowmon:data-changed', { detail: { key: key, data: data } }));
            } catch (e) { /* ignore */ }
        },
        isDirty: isDirty,
        getMirror: readMirror,
        dirtyKeys: dirtyMap
    };
})();
