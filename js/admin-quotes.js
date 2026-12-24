/* ==========================================================================
   Vowmon Wiki 后台 —— 语录集管理（VOW-198）
   --------------------------------------------------------------------------
   数据链路（与其它后台页一致）：
     编辑 -> VowmonStore.save('quotes', { collections }) 写本机镜像（前台立刻生效）
          -> 点「同步到仓库」把 book/quotes-data.json 推到 GitHub 数据仓库（vowmon_data）
   前台读取方：world/quotes.html（VowmonData.ready(['quotes']) -> allQuotesCollections）
   数据口径：{ collections: [ { id, title, speakerTitle, speaker, subject,
               relatedSpirits: [], intro, entries: [ { id, chapter, quote, source: [] } ] } ] }
   —— 每次确认操作都立刻写本机镜像（不设「保存」按钮，避免忘了点丢改动）；
      顶部状态条显示「本机有改动 · 待同步到仓库」，同步成功才变「已与仓库同步」。
   注意：模板里用到的每个方法/状态都必须在 return（setup）或 data/computed 里出现，
        生产版 Vue 对 undefined 引用会静默失效（弹窗打不开 / 白屏）。
   ========================================================================== */
(function () {
    'use strict';

    /* ---------------------------------------------------------------- 纯工具
       不依赖 DOM / Vue，浏览器里挂到 window.VowQuotesAdmin，Node 里可 require 直接单测。 */

    function str(v) { return v == null ? '' : String(v); }

    /* 关联精灵编号：数组或逗号/空白分隔的字符串 → 去重后的字符串数组 */
    function normIdList(v) {
        var arr = Array.isArray(v) ? v : (typeof v === 'string' ? v.split(/[,，\s]+/) : []);
        var out = [], seen = {};
        arr.forEach(function (x) {
            var s = str(x).trim();
            if (!s || seen[s]) return;
            seen[s] = 1;
            out.push(s);
        });
        return out;
    }

    /* 原文提及：数组 → 去掉空行的字符串数组 */
    function normSource(v) {
        var arr = Array.isArray(v) ? v : (typeof v === 'string' && v ? [v] : []);
        return arr.map(function (x) { return str(x).trim(); }).filter(Boolean);
    }

    /* 多行文本框 → 原文提及数组（一行一段，空行忽略） */
    function parseSourceText(text) {
        return str(text).replace(/\r\n?/g, '\n').split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    }

    /* 章节显示：纯数字补成「第29章」，其它文字原样显示，空串返回空串（前台不画章节标签） */
    function chapterText(ch) {
        var s = str(ch).trim();
        if (!s) return '';
        return /^\d+$/.test(s) ? ('第' + s + '章') : s;
    }

    /* 说者一行：「身份 · 姓名」，两边都可能为空 */
    function speakerLine(c) {
        if (!c) return '';
        return [str(c.speakerTitle).trim(), str(c.speaker).trim()].filter(Boolean).join(' · ');
    }

    function pad3(n) {
        var s = String(n);
        while (s.length < 3) s = '0' + s;
        return s;
    }

    /* 在已有 id 里找一个不冲突的新 id：prefix + 三位序号（如 mq-003 / col-001） */
    function nextId(prefix, used) {
        var max = 0;
        Object.keys(used || {}).forEach(function (id) {
            var s = String(id);
            if (s.indexOf(prefix) !== 0) return;
            var rest = s.slice(prefix.length);
            if (/^\d+$/.test(rest)) max = Math.max(max, Number(rest));
        });
        var n = max + 1;
        var id = prefix + pad3(n);
        while (used && used[id]) { n++; id = prefix + pad3(n); }
        return id;
    }

    /* 从现有 id 里猜前缀（出现最多的「非数字前缀」），猜不到用 fallback */
    function guessPrefix(ids, fallback) {
        var count = {}, best = '', bestN = 0;
        (ids || []).forEach(function (id) {
            var m = /^(.*?\D)(\d+)$/.exec(String(id));
            if (!m) return;
            var p = m[1];
            count[p] = (count[p] || 0) + 1;
            if (count[p] > bestN) { bestN = count[p]; best = p; }
        });
        return best || fallback;
    }

    /* 归一化一条语录：缺字段补空，未知字段保留（不丢图鉴姬以后加的新字段） */
    function normEntry(e) {
        var b = (e && typeof e === 'object') ? e : {};
        var out = Object.assign({}, b);
        out.id = str(b.id).trim();
        out.chapter = str(b.chapter).trim();
        out.quote = str(b.quote).trim();
        out.source = normSource(b.source);
        return out;
    }

    /* 归一化一本语录集 */
    function normCollection(c) {
        var b = (c && typeof c === 'object') ? c : {};
        var out = Object.assign({}, b);
        out.id = str(b.id).trim();
        out.title = str(b.title).trim();
        out.speakerTitle = str(b.speakerTitle).trim();
        out.speaker = str(b.speaker).trim();
        out.subject = str(b.subject).trim();
        out.relatedSpirits = normIdList(b.relatedSpirits);
        out.intro = str(b.intro).trim();
        out.entries = (Array.isArray(b.entries) ? b.entries : []).map(normEntry);
        return out;
    }

    /* 被截断的长文本（确认弹窗里预览用） */
    function clip(text, n) {
        var s = str(text).replace(/\s+/g, ' ').trim();
        return s.length > n ? (s.slice(0, n) + '…') : s;
    }

    var API = {
        str: str,
        normIdList: normIdList,
        normSource: normSource,
        parseSourceText: parseSourceText,
        chapterText: chapterText,
        speakerLine: speakerLine,
        pad3: pad3,
        nextId: nextId,
        guessPrefix: guessPrefix,
        normEntry: normEntry,
        normCollection: normCollection,
        clip: clip
    };
    if (typeof window !== 'undefined') window.VowQuotesAdmin = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;

    if (typeof window === 'undefined' || !window.Vue || !window.VowmonData) return;

    /* ------------------------------------------------------------- 页面（Vue） */

    var FILE_PATH = 'book/quotes-data.json';
    var CONFIG_KEY = 'vowmon_sync_config';
    var bootFailed = false;   /* 云端没拉到（挂载后由 loadFailed 状态条提示，本机有镜像就不提示） */

    var app = Vue.createApp({
        data: function () {
            return {
                collections: [],
                activeId: '',
                loadFailed: bootFailed,
                bagExtra: {},
                synced: true,
                isSyncing: false,
                config: { token: '', owner: '', dataRepos: 'vowmon_data', imgRepos: 'vowmon_imgs' },
                vows: [],
                colForm: { open: false, isEdit: false, editId: '', title: '', speakerTitle: '', speaker: '', subject: '', relatedSpiritsText: '', intro: '', err: '' },
                entryForm: { open: false, isEdit: false, editId: '', id: '', chapter: '', quote: '', sourceText: '', err: '' }
            };
        },
        computed: {
            current: function () {
                var list = this.collections;
                if (!list.length) return null;
                for (var i = 0; i < list.length; i++) if (list[i].id === this.activeId) return list[i];
                return list[0];
            },
            entries: function () {
                return this.current ? this.current.entries : [];
            },
            totalEntries: function () {
                return this.collections.reduce(function (n, c) { return n + ((c.entries && c.entries.length) || 0); }, 0);
            },
            collectionOptions: function () {
                return this.collections.map(function (c) {
                    return { value: c.id, label: (c.title || '（未命名语录集）') + '（' + c.entries.length + ' 条）' };
                });
            },
            colFormSpirits: function () {
                var self = this;
                return normIdList(this.colForm.relatedSpiritsText).map(function (id) {
                    return { id: id, label: self.vowLabel(id) };
                });
            },
            syncChip: function () {
                if (this.loadFailed) return { cls: 'is-warn', icon: 'fa-triangle-exclamation', text: '还没连上仓库 · 显示本机草稿' };
                if (!this.synced) return { cls: 'is-dirty', icon: 'fa-circle-exclamation', text: '本机有改动 · 待同步到仓库' };
                return { cls: 'is-clean', icon: 'fa-circle-check', text: '已与仓库同步' };
            }
        },
        methods: {
            /* 模板里用的两个纯函数（生产版 Vue 只认 data/computed/methods 上的名字） */
            speakerLine: function (c) { return API.speakerLine(c); },
            chapterText: function (ch) { return API.chapterText(ch); },

            /* ------------------------------------------------ 取数 / 落盘 */
            buildPayload: function () {
                var out = Object.assign({}, this.bagExtra || {});
                out.collections = JSON.parse(JSON.stringify(this.collections));
                return out;
            },
            persist: function () {
                if (!window.VowmonStore || !VowmonStore.save) return;
                VowmonStore.save('quotes', this.buildPayload());
                this.synced = false;
            },
            applyBag: function (bag) {
                var list = (bag && Array.isArray(bag.collections)) ? bag.collections : [];
                this.collections = list.map(normCollection);
                var extra = Object.assign({}, bag || {});
                delete extra.collections;
                this.bagExtra = extra;
                this.ensureIds();
                this.ensureActive();
            },
            /* 缺 id 的语录集 / 条目在内存里补一个不冲突的 id（前台下锚点、后台增删改都靠它） */
            ensureIds: function () {
                var usedCol = {};
                this.collections.forEach(function (c) { if (c.id) usedCol[c.id] = 1; });
                this.collections.forEach(function (c) {
                    if (c.id) return;
                    c.id = nextId('col-', usedCol);
                    usedCol[c.id] = 1;
                });
                this.collections.forEach(function (c) {
                    var used = {};
                    (c.entries || []).forEach(function (e) { if (e.id) used[e.id] = 1; });
                    var prefix = guessPrefix(Object.keys(used), 'q-');
                    (c.entries || []).forEach(function (e) {
                        if (e.id) return;
                        e.id = nextId(prefix, used);
                        used[e.id] = 1;
                    });
                });
            },
            ensureActive: function () {
                var list = this.collections;
                if (!list.length) { this.activeId = ''; return; }
                for (var i = 0; i < list.length; i++) if (list[i].id === this.activeId) return;
                this.activeId = list[0].id;
            },
            selectCollection: function (id) {
                if (id) this.activeId = id;
            },

            /* ------------------------------------------------ 精灵编号 → 名字 */
            loadVows: function () {
                var self = this;
                var take = function (list) {
                    if (!Array.isArray(list) || !list.length) return false;
                    self.vows = list.filter(function (v) { return v && v.id != null; }).map(function (v) {
                        return { id: String(v.id), name: String(v.name || '') };
                    });
                    return true;
                };
                if (take(window.allVowsData)) return;
                if (window.VowmonData && VowmonData.softReady) {
                    VowmonData.softReady(['vows']).then(function () {
                        try { take(window.allVowsData); } catch (e) { /* ignore */ }
                    }).catch(function () { /* 没图鉴也能填编号 */ });
                }
            },
            vowLabel: function (id) {
                var key = String(id);
                for (var i = 0; i < this.vows.length; i++) {
                    if (this.vows[i].id === key) return '№' + key + (this.vows[i].name ? (' ' + this.vows[i].name) : '');
                }
                return '№' + key;
            },

            /* ------------------------------------------------ 语录集：增删改 */
            openCollection: function (id) {
                var c = id ? this.collections.filter(function (x) { return x.id === id; })[0] : null;
                this.colForm = {
                    open: true,
                    isEdit: !!c,
                    editId: c ? c.id : '',
                    title: c ? c.title : '',
                    speakerTitle: c ? c.speakerTitle : '',
                    speaker: c ? c.speaker : '',
                    subject: c ? c.subject : '',
                    relatedSpiritsText: c ? (c.relatedSpirits || []).join(', ') : '',
                    intro: c ? c.intro : '',
                    err: ''
                };
            },
            closeCollection: function () { this.colForm.open = false; },
            submitCollection: function () {
                var f = this.colForm;
                if (!f.open) return; /* 防连点重复提交 */
                var title = str(f.title).trim();
                if (!title) { f.err = '集名不能为空。'; return; }
                var dup = this.collections.filter(function (c) { return c.title === title && c.id !== f.editId; })[0];
                if (dup) { f.err = '已经有一本叫「' + title + '」的语录集了，换个集名或直接编辑那本。'; return; }
                var payload = {
                    title: title,
                    speakerTitle: str(f.speakerTitle).trim(),
                    speaker: str(f.speaker).trim(),
                    subject: str(f.subject).trim(),
                    relatedSpirits: normIdList(f.relatedSpiritsText),
                    intro: str(f.intro).trim()
                };
                if (f.isEdit) {
                    var c = this.collections.filter(function (x) { return x.id === f.editId; })[0];
                    if (!c) { f.err = '这本语录集不见了，刷新页面再试。'; return; }
                    Object.assign(c, payload); /* entries 原样保留 */
                    f.open = false;
                    this.persist();
                    VowmonDialog.toast('已保存语录集「' + title + '」', 'success', { duration: 2400 });
                } else {
                    var used = {};
                    this.collections.forEach(function (x) { if (x.id) used[x.id] = 1; });
                    var nc = Object.assign({ id: nextId('col-', used) }, payload, { entries: [] });
                    this.collections.push(nc);
                    this.activeId = nc.id;
                    f.open = false;
                    this.persist();
                    VowmonDialog.toast('已新增「' + title + '」，接着给它加语录吧', 'success', { duration: 2600 });
                }
            },
            removeCollection: function (id) {
                var self = this;
                var c = this.collections.filter(function (x) { return x.id === id; })[0];
                if (!c) return;
                var n = (c.entries || []).length;
                VowmonDialog.confirm(
                    '删除语录集「' + VowmonDialog.esc(c.title || '未命名语录集') + '」？' +
                    (n ? ('里面的 ' + n + ' 条语录会一起消失。') : '') + '删除后不能恢复。',
                    { type: 'danger', title: '删除语录集', okText: '删除' }
                ).then(function (ok) {
                    if (!ok) return;
                    self.collections = self.collections.filter(function (x) { return x.id !== id; });
                    if (self.activeId === id) self.activeId = self.collections.length ? self.collections[0].id : '';
                    self.persist();
                    VowmonDialog.toast('已删除语录集「' + (c.title || '未命名') + '」，前台同步移除', 'info', { duration: 2600 });
                });
            },

            /* ------------------------------------------------ 语录条目：增删改 / 排序 */
            openEntry: function (id) {
                var cur = this.current;
                if (!cur) return;
                var e = id ? cur.entries.filter(function (x) { return x.id === id; })[0] : null;
                this.entryForm = {
                    open: true,
                    isEdit: !!e,
                    editId: e ? e.id : '',
                    id: e ? e.id : '',
                    chapter: e ? e.chapter : '',
                    quote: e ? e.quote : '',
                    sourceText: e ? (e.source || []).join('\n') : '',
                    err: ''
                };
            },
            closeEntry: function () { this.entryForm.open = false; },
            submitEntry: function () {
                var f = this.entryForm;
                var cur = this.current;
                if (!f.open || !cur) return; /* 防连点重复提交 */
                var quote = str(f.quote).trim();
                if (!quote) { f.err = '语录正文不能为空。'; return; }
                var wantId = str(f.id).trim();
                if (/\s/.test(wantId)) { f.err = '条目 id 里不能有空格。'; return; }
                var others = cur.entries.filter(function (x) { return x.id !== f.editId; });
                if (wantId && others.some(function (x) { return x.id === wantId; })) {
                    f.err = '条目 id「' + wantId + '」已被本集其它语录占用，换一个，或留空自动生成。';
                    return;
                }
                var chapter = str(f.chapter).trim();
                var source = parseSourceText(f.sourceText);
                var used = {};
                cur.entries.forEach(function (x) { if (x.id) used[x.id] = 1; });
                var prefix = guessPrefix(Object.keys(used), 'q-');
                if (f.isEdit) {
                    var e = cur.entries.filter(function (x) { return x.id === f.editId; })[0];
                    if (!e) { f.err = '这条语录不见了，刷新页面再试。'; return; }
                    e.id = wantId || nextId(prefix, used); /* 留空 → 自动换一个新 id */
                    e.chapter = chapter;
                    e.quote = quote;
                    e.source = source;
                    f.open = false;
                    this.persist();
                    VowmonDialog.toast('已保存语录「' + e.id + '」', 'success', { duration: 2400 });
                } else {
                    var nid = wantId || nextId(prefix, used);
                    cur.entries.push({ id: nid, chapter: chapter, quote: quote, source: source });
                    f.open = false;
                    this.persist();
                    VowmonDialog.toast('已新增语录「' + nid + '」', 'success', { duration: 2400 });
                }
            },
            removeEntry: function (id) {
                var self = this;
                var cur = this.current;
                if (!cur) return;
                var e = cur.entries.filter(function (x) { return x.id === id; })[0];
                if (!e) return;
                VowmonDialog.confirm(
                    '删除这条语录？<br><span style="color:var(--text-muted)">「' + VowmonDialog.esc(clip(e.quote, 40)) + '」</span>',
                    { type: 'danger', title: '删除语录', okText: '删除', html: true }
                ).then(function (ok) {
                    if (!ok) return;
                    cur.entries = cur.entries.filter(function (x) { return x.id !== id; });
                    self.persist();
                    VowmonDialog.toast('已删除语录「' + id + '」', 'info', { duration: 2200 });
                });
            },
            moveEntry: function (i, dir) {
                var cur = this.current;
                if (!cur) return;
                var arr = cur.entries;
                var j = i + dir;
                if (j < 0 || j >= arr.length) return;
                var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
                this.persist();
            },

            /* ------------------------------------------------ 同步到 GitHub / 从仓库拉取 */
            repoOf: function () {
                var list = String(this.config.dataRepos || '').split(/[\s,，]+/).filter(Boolean);
                return list[0] || '';
            },
            configReady: function () {
                var c = this.config;
                return !!(c.token && c.owner && this.repoOf());
            },
            syncToGitHub: async function () {
                if (!this.configReady()) {
                    VowmonDialog.alert('请先在「精灵管理 → 同步配置」里填写 Token、用户名和数据仓库名', { type: 'warning', title: '还没配置好' });
                    return;
                }
                var repo = this.repoOf();
                this.isSyncing = true;
                try {
                    var remote = await GitHubSync.downloadJson(this.config.token, this.config.owner, repo, FILE_PATH);
                    var created = !remote;
                    var payload = this.buildPayload();
                    var ok = await VowmonDialog.confirm(
                        (created ? ('仓库里还没有 ' + FILE_PATH + '，这次会新建。') : ('会用本机内容覆盖仓库里的 ' + FILE_PATH + '。')) +
                        '<br>共 ' + this.collections.length + ' 本语录集 / ' + this.totalEntries + ' 条语录。确定推送？',
                        { type: 'warning', title: '同步到仓库', okText: '推送', html: true }
                    );
                    if (!ok) return;
                    await GitHubSync.uploadFile(this.config.token, this.config.owner, repo, FILE_PATH,
                        JSON.stringify(payload, null, 2) + '\n',
                        created ? 'create quotes data' : 'update quotes data');
                    if (window.VowmonStore && VowmonStore.markSynced) VowmonStore.markSynced('quotes');
                    this.synced = true;
                    VowmonDialog.toast((created ? '已新建 ' : '已更新 ') + repo + '/' + FILE_PATH + '（' + this.collections.length + ' 本 / ' + this.totalEntries + ' 条）', 'success', { duration: 3600 });
                } catch (err) {
                    VowmonDialog.alert('推送失败，本机内容没有丢。', {
                        type: 'danger', title: '同步失败',
                        detail: err && err.message ? err.message : String(err)
                    });
                } finally {
                    this.isSyncing = false;
                }
            },
            pullFromRepo: async function () {
                if (!this.configReady()) {
                    VowmonDialog.alert('请先在「精灵管理 → 同步配置」里填写 Token、用户名和数据仓库名', { type: 'warning', title: '还没配置好' });
                    return;
                }
                var repo = this.repoOf();
                this.isSyncing = true;
                try {
                    var bag = await GitHubSync.downloadJson(this.config.token, this.config.owner, repo, FILE_PATH);
                    if (!bag) {
                        VowmonDialog.alert('仓库里还没有 ' + FILE_PATH + '。<br>第一次使用：先在本机建语录集，再点「同步到仓库」把这个文件建出来。', {
                            type: 'warning', title: '仓库里没有这个文件', html: true
                        });
                        return;
                    }
                    if (!Array.isArray(bag.collections)) throw new Error(FILE_PATH + ' 里没有 collections 数组');
                    var remoteEntries = bag.collections.reduce(function (n, c) { return n + ((c && Array.isArray(c.entries)) ? c.entries.length : 0); }, 0);
                    var ok = await VowmonDialog.confirm(
                        '用仓库里的 ' + bag.collections.length + ' 本语录集（' + remoteEntries + ' 条语录）覆盖本机当前 ' + this.collections.length + ' 本（' + this.totalEntries + ' 条）？本机未推送的改动会丢。',
                        { type: 'warning', title: '从仓库拉取', okText: '覆盖' }
                    );
                    if (!ok) return;
                    var payload = Object.assign({}, bag, { collections: bag.collections.map(normCollection) });
                    this.applyBag(payload);
                    if (window.VowmonStore && VowmonStore.replace) VowmonStore.replace('quotes', this.buildPayload());
                    if (window.VowmonData && VowmonData.apply) VowmonData.apply('quotes', this.buildPayload());
                    this.synced = true;
                    this.loadFailed = false;
                    VowmonDialog.toast('已从 ' + repo + ' 拉取 ' + this.collections.length + ' 本语录集 / ' + this.totalEntries + ' 条语录', 'success', { duration: 3200 });
                } catch (err) {
                    VowmonDialog.alert('拉取失败，本机内容没有变。', {
                        type: 'danger', title: '拉取失败',
                        detail: err && err.message ? err.message : String(err)
                    });
                } finally {
                    this.isSyncing = false;
                }
            }
        },
        mounted: function () {
            var self = this;

            /* 同步配置（与其它后台页共用同一个 localStorage key，不另造 key） */
            try {
                var rawCfg = localStorage.getItem(CONFIG_KEY);
                if (rawCfg) this.config = Object.assign({}, this.config, JSON.parse(rawCfg));
            } catch (e) { /* 配置坏了不影响页面 */ }

            /* 取数：本机草稿（镜像）优先 → 全局数据（data-loader 刚写进来的） */
            var rawBag = null;
            try {
                if (window.VowmonStore && VowmonStore.getMirror) {
                    var mirror = VowmonStore.getMirror('quotes');
                    if (mirror && Array.isArray(mirror.collections)) rawBag = mirror;
                }
            } catch (e) { rawBag = null; }
            if (!rawBag) {
                try {
                    var cuts = (window.VowmonData && VowmonData.get) ? VowmonData.get('quotes') : null;
                    if (Array.isArray(cuts)) rawBag = Object.assign({}, this.bagExtra || {}, { collections: cuts });
                } catch (e) { rawBag = null; }
            }
            if (rawBag) {
                this.applyBag(rawBag);
                this.loadFailed = false; /* 本机有草稿：不算没连上 */
            }
            try {
                this.synced = !(window.VowmonStore && VowmonStore.isDirty && VowmonStore.isDirty('quotes'));
            } catch (e) { this.synced = true; }

            this.loadVows();

            /* 其它标签页 / 后台批量拉取改了语录集：本页跟着换 */
            document.addEventListener('vowmon:data-changed', function (e) {
                var k = e && e.detail && e.detail.key;
                if (k === 'quotes') {
                    try {
                        self.synced = !(window.VowmonStore && VowmonStore.isDirty && VowmonStore.isDirty('quotes'));
                    } catch (err) { /* ignore */ }
                }
            });

            /* Esc：先收起自绘下拉，再关弹窗 */
            window.addEventListener('keydown', function (e) {
                if (e.key !== 'Escape' && e.key !== 'Esc') return;
                if (document.querySelector('.vsel-menu')) { document.body.click(); return; }
                if (self.entryForm.open) { self.entryForm.open = false; return; }
                if (self.colForm.open) { self.colForm.open = false; }
            });
        }
    });

    if (window.VowSelect) app.component('vow-select', window.VowSelect);

    var started = false;
    function start(failed) {
        if (started) return;
        started = true;
        bootFailed = !!failed;
        app.mount('#app');
    }

    VowmonData.ready(['quotes'], { fresh: true }).then(function () { start(false); }).catch(function () {
        try { VowmonData.hideBoot(); } catch (e) { /* ignore */ }
        start(true);
    });
})();