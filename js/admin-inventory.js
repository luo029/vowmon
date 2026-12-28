/* ==========================================================================
   Vowmon Wiki 后台 —— 物资库存（VOW-170 建立 / VOW-171 增强）
   --------------------------------------------------------------------------
   做什么：书里按「精灵历故事日」自动扣物资（如每天 1 份精灵饮食），
     给出余量、已消耗、过期损耗、还能支撑几天、预计哪天吃完，
     并在打开页面时把「快吃完 / 临期 / 已过期 / 已耗尽 / 缺货」列成提醒。
   数据：book/inventory-data.json
     { version:1, updatedAt:'', items:[{ id, name, rateQty, rateDays,
       startDate, note, ownerId, remindEnabled, remindDays,
       batches:[{ id, qty, acquiredDate, expiryDate, note }] }] }
     ownerId      归属角色 id（characters-data.json 的 id），'' = 未归属/公共
     remindEnabled 是否弹提醒（缺省 true）
     remindDays   提前几天开始提醒（缺省 1；0 = 不提前，耗尽/过期起一直提醒）
     本机镜像走 VowmonStore（键 inventory），推送走 GitHubSync + 「同步配置」的 Token。
   计算引擎在 js/inventory-core.js（提醒弹窗、御兽人物页共用同一份）。
   口径（VOW-170 任务卡）：
     · 精灵历 12 个月 × 30 天；当前故事日取 VowDateUtil.today()（intelStory.story.current）。
     · startDate 当天算第 1 次消耗；每 rateDays 天扣 rateQty。
     · 到期日当天起视为过期，最后可消耗日 = 到期日 − 1 天；过期剩余自动计「过期损耗」。
     · 同一天多批次可扣时按购入日先进先出；购入日之前不扣该批次。
     · 全程整数（千分位）运算，避免 0.1+0.2 这类浮点尾差。
   ========================================================================== */
(function () {
    'use strict';

    var FILE_PATH = 'book/inventory-data.json';
    var CONFIG_KEY = 'vowmon_sync_config';

    /* 计算内核统一放 js/inventory-core.js：提醒弹窗与御兽人物页都读同一份，不能再抄一遍 */
    var Core = window.VowInventoryCore;
    if (!Core) {
        console.error('[物资库存] 没加载 js/inventory-core.js，这一页算不出数');
        return;
    }
    var pad = Core.pad, parseKey = Core.parseKey, idxOf = Core.idxOf, keyOfIdx = Core.keyOfIdx;
    var labelOfIdx = Core.labelOfIdx, shortOfIdx = Core.shortOfIdx;
    var qOf = Core.qOf, qText = Core.qText, computeItem = Core.computeItem;
    var normItem = Core.normItem, remindOf = Core.remindOf, FALLBACK_DAY = Core.FALLBACK_DAY;

    /* ------------------------------------------------------------------ Vue */
    var app = Vue.createApp({
        data: function () {
            return {
                items: [],
                storyDay: (window.VowDateUtil ? VowDateUtil.today() : FALLBACK_DAY),
                config: { token: '', owner: '', dataRepos: 'vowmon_data' },
                isSyncing: false,
                saving: false,
                dirty: false,
                loadNote: '',
                focusId: '',
                chars: [],
                itemCatalog: [],
                itemForm: {
                    open: false, id: '', name: '', rateQty: 1, rateDays: 1, startDate: '', totalQty: '', note: '',
                    ownerId: '', remindEnabled: true, remindDays: 1, err: ''
                },
                batchForm: { open: false, itemId: '', itemName: '', id: '', qty: 1, acquiredDate: '', expiryDate: '', note: '', err: '' }
            };
        },
        computed: {
            todayIdx: function () { return idxOf(this.storyDay); },
            storyLabel: function () {
                var p = parseKey(this.storyDay);
                return p ? (p.y + ' 年 ' + p.m + ' 月 ' + p.d + ' 日') : this.storyDay;
            },
            rows: function () {
                var today = this.todayIdx;
                var self = this;
                return this.items.map(function (it) {
                    var row = computeItem(it, today);
                    row.alerts = self.alertsOf(row, it);
                    row.remind = remindOf(row, it);
                    row.ownerLabel = self.ownerLabelOf(it.ownerId);
                    row.catalogLabel = self.catalogLabelOf(it.itemId);
                    row.rateLabel = (row.rateDays === 1 ? '每天 ' : ('每 ' + row.rateDays + ' 天 ')) + row.rateQtyText;
                    row.remainSub = row.remainQ > 0 ? ((row.batches || []).length + ' 个批次') : '已用完';
                    /* 总量 = 所有批次原始数量合计（= 余量 + 已用 + 损耗） */
                    row.totalQ = row.remainQ + row.consumedQ + row.expiredQ;
                    row.totalText = qText(row.totalQ);
                    row.totalSub = (row.batches || []).length ? ('共 ' + row.batches.length + ' 个批次') : '还没填总量';
                    row.remindLabel = it.remindEnabled === false
                        ? '提醒已关闭'
                        : (Number(it.remindDays) === 0 ? '耗尽那天起提醒' : ('提前 ' + it.remindDays + ' 天提醒'));
                    return row;
                });
            },
            /* 物资名建议：物品管理里的物品图鉴（name 作为选中值，creatable 时手写也能过） */
            itemOptions: function () {
                var seen = {};
                return (this.itemCatalog || []).map(function (it) {
                    return {
                        value: String(it.name || ''),
                        label: String(it.name || ''),
                        hint: [it.category || it.group || '', it.kind || ''].filter(Boolean).join(' · ')
                    };
                }).filter(function (o) { if (!o.value || seen[o.value]) return false; seen[o.value] = 1; return true; });
            },
            /* 表单里这个名字在图鉴里对上了哪一条（对不上就是手写物资） */
            formCatalog: function () {
                var name = String(this.itemForm.name || '').trim();
                if (!name) return null;
                var list = this.itemCatalog || [];
                for (var i = 0; i < list.length; i++) if (String(list[i].name || '').trim() === name) return list[i];
                return null;
            },
            /* 表单里「总量」的即时试算（老板要填当前一共多少就能直接看到扣完还剩多少） */
            formTotalPreview: function () {
                var f = this.itemForm;
                var raw = String(f.totalQty == null ? '' : f.totalQty).trim();
                if (!raw) return '';
                var total = Number(raw);
                if (!(total > 0)) return '';
                var startIdx = idxOf(f.startDate);
                if (startIdx == null) return '';
                var base = f.id ? this.items.filter(function (x) { return x.id === f.id; })[0] : null;
                var tmp = {
                    rateQty: Number(f.rateQty) > 0 ? Number(f.rateQty) : 1,
                    rateDays: Math.max(1, Math.floor(Number(f.rateDays) || 1)),
                    startDate: f.startDate,
                    batches: base && base.batches ? base.batches.map(function (b) { return Object.assign({}, b); }) : []
                };
                this.applyTotal(tmp, qOf(total) / 1000);
                var row = computeItem(tmp, this.todayIdx);
                var rateTxt = (row.rateDays === 1 ? '每天 ' : ('每 ' + row.rateDays + ' 天 ')) + row.rateQtyText;
                var head = '按 ' + shortOfIdx(startIdx) + ' 起' + rateTxt + '、总量 ' + qText(qOf(total)) + ' 算：';
                if (startIdx > this.todayIdx) {
                    return head + '首次使用日还没到，到 ' + shortOfIdx(startIdx) + ' 才开始扣，余量 ' + row.remainText + '。';
                }
                if (row.remainQ <= 0) {
                    return head + '到 ' + shortOfIdx(this.todayIdx) + '（今天）已用 ' + row.consumedText + '，总量不够，已经用完。';
                }
                var tail = '到 ' + shortOfIdx(this.todayIdx) + '（今天）已用 ' + row.consumedText + '，还剩 ' + row.remainText;
                if (row.exhaustText && row.exhaustText !== '—') tail += '，预计 ' + row.exhaustText + ' 用完';
                return head + tail + '。';
            },
            /* 归属下拉选项：未归属/公共 + 御兽人物里的角色 */
            ownerOptions: function () {
                var opts = [{ value: '', label: '未归属 / 公共物资' }];
                (this.chars || []).forEach(function (c) {
                    if (!c || !c.id) return;
                    opts.push({ value: String(c.id), label: (c.name || c.id) + (c.title ? ('（' + c.title + '）') : '') });
                });
                return opts;
            },
            remindHitCount: function () {
                return this.rows.filter(function (r) { return r.remind && r.remind.hit; }).length;
            },
            batchTotal: function () {
                return this.items.reduce(function (n, it) { return n + (it.batches || []).length; }, 0);
            },
            alerts: function () {
                var out = [];
                this.rows.forEach(function (r) { out = out.concat(r.alerts); });
                var rank = { danger: 0, warn: 1, info: 2 };
                return out.sort(function (a, b) { return rank[a.level] - rank[b.level]; });
            },
            alertLevel: function () {
                var lv = 'ok';
                this.alerts.forEach(function (a) {
                    if (a.level === 'danger') lv = 'danger';
                    else if (a.level === 'warn' && lv !== 'danger') lv = 'warn';
                    else if (a.level === 'info' && lv === 'ok') lv = 'warn';
                });
                return lv;
            }
        },
        methods: {
            /* ------------------------------------------------ 提醒文案 */
            alertsOf: function (row, item) {
                var out = [];
                var name = row.name || '未命名物资';
                if (!row.batches.length) {
                    out.push({ level: 'info', text: name + '：还没有登记批次，点「编辑」填总量，或点「入库」登记一次购入后才能算余量。' });
                    return out;
                }
                if (row.remainQ <= 0) {
                    if (row.zeroVia === 'exp') {
                        out.push({ level: 'danger', text: name + '：已经全部过期（' + row.exhaustText + ' 过期，损耗 ' + row.expiredText + '），该补货了。' });
                    } else {
                        out.push({ level: 'danger', text: name + '：已经吃完了（' + row.exhaustText + ' 吃完），该补给了。' });
                    }
                } else {
                    if (row.todayEvent && row.todayEvent.short > 0) {
                        out.push({
                            level: 'danger',
                            text: name + '：今天该用 ' + row.rateQtyText + '，只扣出 ' + qText(row.todayEvent.got) + '，缺 ' + qText(row.todayEvent.short) + '。'
                        });
                    } else if (row.todayEvent) {
                        out.push({ level: 'info', text: name + '：今天用掉 ' + qText(row.todayEvent.got) + '，还剩 ' + row.remainText + '。' });
                    }
                    if (row.shortDays > 0) out.push({ level: 'warn', text: name + '：至今已缺货 ' + row.shortDays + ' 次（该用的时候库存不够）。' });
                    if (row.daysLeft != null && row.daysLeft <= 7) {
                        out.push({ level: 'warn', text: name + '：预计 ' + row.daysLeft + ' 天后用完（' + row.exhaustText + '）。' });
                    }
                    if (row.remainQ < row.rateQtyQ) {
                        out.push({ level: 'warn', text: name + '：只剩 ' + row.remainText + '，不够下一次的 ' + row.rateQtyText + '。' });
                    }
                }
                if (row.expiredQ > 0) {
                    out.push({ level: 'warn', text: name + '：已过期 ' + row.expiredText + '（计为过期损耗，不能再用）。' });
                }
                row.batches.forEach(function (b) {
                    if (b.near) out.push({ level: 'warn', text: name + '：' + b.label + '（' + b.acquiredLabel + ' 购入）剩 ' + b.remainText + '，' + b.nearText + '。' });
                });
                return out;
            },

            /* ------------------------------------------------ 保存 / 同步 */
            buildPayload: function () {
                return {
                    version: 1,
                    updatedAt: new Date().toISOString(),
                    items: this.items.map(function (it) {
                        return {
                            id: it.id, name: it.name, itemId: it.itemId || '',
                            rateQty: it.rateQty, rateDays: it.rateDays,
                            startDate: it.startDate, note: it.note,
                            ownerId: it.ownerId || '',
                            remindEnabled: it.remindEnabled !== false,
                            remindDays: Number(it.remindDays) >= 0 ? Number(it.remindDays) : 1,
                            batches: (it.batches || []).map(function (b) {
                                return { id: b.id, qty: b.qty, acquiredDate: b.acquiredDate, expiryDate: b.expiryDate, note: b.note };
                            })
                        };
                    })
                };
            },
            persist: function (payload) {
                /* 优先进 VowmonStore（写镜像 + 标记未同步）；万一 loader 是旧缓存没有 inventory 键，退回直接写镜像 */
                var ok = false;
                try {
                    if (window.VowmonStore && VowmonStore.save) {
                        VowmonStore.save('inventory', payload);
                        ok = !!VowmonStore.getMirror('inventory');
                    }
                } catch (e) { ok = false; }
                if (!ok) {
                    try {
                        localStorage.setItem('vowmon_mirror_inventory', JSON.stringify(payload));
                        var dm = {};
                        try { dm = JSON.parse(localStorage.getItem('vowmon_dirty_keys') || '{}') || {}; } catch (e2) { dm = {}; }
                        dm.inventory = true;
                        localStorage.setItem('vowmon_dirty_keys', JSON.stringify(dm));
                        ok = !!localStorage.getItem('vowmon_mirror_inventory');
                    } catch (e3) { ok = false; }
                }
                return ok;
            },
            saveLocal: function () {
                this.saving = true;
                var payload = this.buildPayload();
                var ok = this.persist(payload);
                this.saving = false;
                if (!ok) {
                    VowmonDialog.alert('写入本机失败：浏览器的本地存储可能被禁用或已满，请清理后重试。', { type: 'danger', title: '没保存成功' });
                    return false;
                }
                this.dirty = false;
                VowmonDialog.toast('已保存到本机（' + this.items.length + ' 项 / ' + this.batchTotal + ' 个批次），记得「同步到仓库」', 'success', { duration: 3200 });
                return true;
            },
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
                        '<br>共 ' + this.items.length + ' 项物资 / ' + this.batchTotal + ' 个批次。确定推送？',
                        { type: 'warning', title: '同步到仓库', okText: '推送', html: true }
                    );
                    if (!ok) return;
                    /* 先把本机镜像对齐到「即将推送的这份」，避免镜像与仓库内容不一致 */
                    this.persist(payload);
                    await GitHubSync.uploadFile(this.config.token, this.config.owner, repo, FILE_PATH,
                        JSON.stringify(payload, null, 2) + '\n',
                        created ? 'create inventory data' : 'update inventory data');
                    if (window.VowmonStore && VowmonStore.markSynced) VowmonStore.markSynced('inventory');
                    this.dirty = false;
                    VowmonDialog.toast(created ? ('已新建 ' + FILE_PATH) : ('已更新 ' + FILE_PATH) + '（' + repo + '/' + FILE_PATH + '）', 'success', { duration: 3600 });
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
                        VowmonDialog.alert('仓库里还没有 ' + FILE_PATH + '。<br>第一次使用：先在本机登记物资，再点「同步到仓库」把这个文件建出来。', {
                            type: 'warning', title: '仓库里没有这个文件', html: true
                        });
                        return;
                    }
                    if (!Array.isArray(bag.items)) throw new Error(FILE_PATH + ' 里没有 items 数组');
                    var ok = await VowmonDialog.confirm('用仓库里的 ' + (bag.items.length) + ' 项物资覆盖本机当前 ' + this.items.length + ' 项？本机未推送的改动会丢。', {
                        type: 'warning', title: '从仓库拉取', okText: '覆盖'
                    });
                    if (!ok) return;
                    this.items = bag.items.map(normItem);
                    if (window.VowmonStore && VowmonStore.replace) VowmonStore.replace('inventory', bag);
                    this.dirty = false;
                    this.loadNote = '';
                    VowmonDialog.toast('已从 ' + repo + ' 拉取 ' + this.items.length + ' 项物资', 'success');
                } catch (err) {
                    VowmonDialog.alert('拉取失败，本机内容没有变。', {
                        type: 'danger', title: '拉取失败',
                        detail: err && err.message ? err.message : String(err)
                    });
                } finally {
                    this.isSyncing = false;
                }
            },

            /* ------------------------------------------------ 物资增删改 */
            nextId: function (prefix, list) {
                var max = 0;
                (list || []).forEach(function (x) {
                    var m = /(\d+)$/.exec(String(x.id || ''));
                    if (m) max = Math.max(max, Number(m[1]));
                });
                return prefix + pad(max + 1);
            },
            /* 把「总量」落到批次上（编辑物资 / 新增物资共用）：
               · 没有批次 → 新建第 1 批，入库日 = 首次使用日
               · 只有 1 个批次 → 直接改这批的数量（保留入库日 / 到期日）
               · 多个批次 → 从最后一批往前增减差额，减到 0 的批次移除 */
            applyTotal: function (it, total) {
                var qTotal = qOf(total);
                if (!(qTotal > 0)) qTotal = 0;
                var batches = it.batches || (it.batches = []);
                var curQ = 0;
                batches.forEach(function (b) { curQ += qOf(b.qty); });
                var delta = qTotal - curQ;
                if (delta === 0) return;
                if (!batches.length) {
                    batches.push({ id: this.nextId('b', batches), qty: qTotal / 1000, acquiredDate: it.startDate, expiryDate: '', note: '' });
                    return;
                }
                if (batches.length === 1) {
                    if (qTotal > 0) batches[0].qty = qTotal / 1000;
                    else batches.splice(0, 1);
                    return;
                }
                if (delta > 0) {
                    var last = batches[batches.length - 1];
                    last.qty = (qOf(last.qty) + delta) / 1000;
                    return;
                }
                var need = -delta;
                for (var i = batches.length - 1; i >= 0 && need > 0; i--) {
                    var have = qOf(batches[i].qty);
                    var take = Math.min(have, need);
                    batches[i].qty = (have - take) / 1000;
                    need -= take;
                }
                it.batches = batches.filter(function (b) { return qOf(b.qty) > 0; });
            },
            openItem: function (id) {
                var it = id ? this.items.filter(function (x) { return x.id === id; })[0] : null;
                var totalQ = 0;
                if (it && it.batches && it.batches.length) {
                    it.batches.forEach(function (b) { totalQ += qOf(b.qty); });
                }
                this.itemForm = {
                    open: true,
                    id: it ? it.id : '',
                    name: it ? it.name : '',
                    itemId: it ? (it.itemId || '') : '',
                    rateQty: it ? it.rateQty : 1,
                    rateDays: it ? it.rateDays : 1,
                    startDate: it ? it.startDate : (window.VowDateUtil ? VowDateUtil.today() : FALLBACK_DAY),
                    totalQty: (it && it.batches && it.batches.length) ? qText(totalQ) : '',
                    note: it ? it.note : '',
                    ownerId: it ? (it.ownerId || '') : '',
                    remindEnabled: it ? it.remindEnabled !== false : true,
                    remindDays: it ? Number(it.remindDays) || 0 : 1,
                    err: ''
                };
            },
            closeItem: function () { this.itemForm.open = false; },
            submitItem: function () {
                var f = this.itemForm;
                if (!f.open) return; /* 防连点重复提交 */
                var name = String(f.name || '').trim();
                if (!name) { f.err = '物资名称不能为空。'; return; }
                var rateQty = Number(f.rateQty);
                if (!(rateQty > 0)) { f.err = '每次消耗数量必须大于 0。'; return; }
                var rateDays = Math.floor(Number(f.rateDays));
                if (!(rateDays >= 1)) { f.err = '消耗间隔至少 1 天。'; return; }
                if (!parseKey(f.startDate)) { f.err = '请选择首次消耗日（精灵历）。'; return; }
                /* 总量（可选）：留空 / 0 = 还没入库；填了就从首次使用日那天起算一批 */
                var totalRaw = String(f.totalQty == null ? '' : f.totalQty).trim();
                var totalQty = totalRaw === '' ? 0 : Number(totalRaw);
                if (!isFinite(totalQty) || totalQty < 0) { f.err = '总量要填 0 或正数（留空 / 0 = 还没入库）。'; return; }
                var remindDays = Math.floor(Number(f.remindDays));
                if (f.remindDays === '' || f.remindDays == null) remindDays = 1;
                if (!isFinite(remindDays) || remindDays < 0) { f.err = '提前天数要填 0 或正整数（0 = 只在耗尽/过期时提醒）。'; return; }
                if (remindDays > 365) { f.err = '提前天数最多 365 天。'; return; }
                var dup = this.items.filter(function (x) { return x.name === name && x.id !== f.id; });
                if (dup.length) { f.err = '已经有同名物资「' + name + '」，换个名字或直接编辑那一条。'; return; }

                if (f.id) {
                    var it = this.items.filter(function (x) { return x.id === f.id; })[0];
                    if (!it) { f.err = '这条物资不见了，刷新页面再试。'; return; }
                    it.name = name;
                    /* 图鉴取不到（离线/还没加载）时，别把原来对上的图鉴 id 抹掉 */
                    var nextItemId = this.itemIdOf(name);
                    if (!nextItemId && it.itemId && !(this.itemCatalog && this.itemCatalog.length)) nextItemId = it.itemId;
                    it.itemId = nextItemId;
                    it.rateQty = rateQty;
                    it.rateDays = rateDays;
                    it.startDate = f.startDate;
                    it.note = String(f.note || '');
                    it.ownerId = String(f.ownerId || '');
                    it.remindEnabled = f.remindEnabled !== false;
                    it.remindDays = remindDays;
                    this.applyTotal(it, qOf(totalQty) / 1000);
                } else {
                    var nw = {
                        id: this.nextId('inv', this.items),
                        name: name,
                        itemId: this.itemIdOf(name),
                        rateQty: rateQty,
                        rateDays: rateDays,
                        startDate: f.startDate,
                        note: String(f.note || ''),
                        ownerId: String(f.ownerId || ''),
                        remindEnabled: f.remindEnabled !== false,
                        remindDays: remindDays,
                        batches: []
                    };
                    this.applyTotal(nw, qOf(totalQty) / 1000);
                    this.items.push(nw);
                }
                f.open = false;
                this.dirty = true;
            },
            removeItem: function (id) {
                var self = this;
                var row = this.rows.filter(function (r) { return r.id === id; })[0];
                if (!row) return;
                var used = row.consumedQ > 0 || row.expiredQ > 0 || row.batches.length > 0;
                var msg = used
                    ? ('「' + (row.name || '未命名') + '」已经用掉 ' + row.consumedText + '、损耗 ' + row.expiredText +
                        '，共 ' + row.batches.length + ' 个批次。删除后这些期间记录一起消失，确定删？')
                    : ('删除「' + (row.name || '未命名') + '」？');
                VowmonDialog.confirm(msg, { type: 'warning', title: '删除物资', okText: '删除' }).then(function (ok) {
                    if (!ok) return;
                    self.items = self.items.filter(function (x) { return x.id !== id; });
                    self.dirty = true;
                    VowmonDialog.toast('已从清单移除，记得保存到本机', 'info', { duration: 2400 });
                });
            },

            /* ------------------------------------------------ 批次增删改 */
            openBatch: function (itemId, batchId) {
                var it = this.items.filter(function (x) { return x.id === itemId; })[0];
                if (!it) return;
                var b = batchId ? (it.batches || []).filter(function (x) { return x.id === batchId; })[0] : null;
                this.batchForm = {
                    open: true,
                    itemId: itemId,
                    itemName: it.name,
                    id: b ? b.id : '',
                    qty: b ? b.qty : 1,
                    acquiredDate: b ? b.acquiredDate : (window.VowDateUtil ? VowDateUtil.today() : FALLBACK_DAY),
                    expiryDate: b ? b.expiryDate : '',
                    note: b ? b.note : '',
                    err: ''
                };
            },
            closeBatch: function () { this.batchForm.open = false; },
            submitBatch: function () {
                var f = this.batchForm;
                if (!f.open) return; /* 防连点重复提交 */
                var qty = Number(f.qty);
                if (!(qty > 0)) { f.err = '数量必须大于 0。'; return; }
                var acq = idxOf(f.acquiredDate);
                if (acq == null) { f.err = '请选择购入日（精灵历）。'; return; }
                f.expiryDate = String(f.expiryDate || '').trim();
                if (f.expiryDate) {
                    var exp = idxOf(f.expiryDate);
                    if (exp == null) { f.err = '到期日格式不对，重新选一次。'; return; }
                    if (exp <= acq) { f.err = '到期日必须晚于购入日（到期日当天就过期了，等于白买）。'; return; }
                }
                var it = this.items.filter(function (x) { return x.id === f.itemId; })[0];
                if (!it) { f.err = '这条物资不见了，刷新页面再试。'; return; }
                if (f.id) {
                    var b = it.batches.filter(function (x) { return x.id === f.id; })[0];
                    if (!b) { f.err = '这个批次不见了，刷新页面再试。'; return; }
                    b.qty = qty;
                    b.acquiredDate = f.acquiredDate;
                    b.expiryDate = f.expiryDate;
                    b.note = String(f.note || '');
                } else {
                    it.batches.push({
                        id: this.nextId('b', it.batches),
                        qty: qty,
                        acquiredDate: f.acquiredDate,
                        expiryDate: f.expiryDate,
                        note: String(f.note || '')
                    });
                }
                f.open = false;
                this.dirty = true;
            },
            removeBatch: function (itemId, batchId) {
                var self = this;
                var row = this.rows.filter(function (r) { return r.id === itemId; })[0];
                if (!row) return;
                var b = row.batches.filter(function (x) { return x.id === batchId; })[0];
                if (!b) return;
                var used = (b.consumedQ || 0) > 0 || (b.expiredQ || 0) > 0;
                VowmonDialog.confirm(
                    '删除' + b.label + '（' + b.acquiredLabel + ' 购入）？' + (used ? ('这批已经消耗 ' + b.consumedText + '、过期 ' + b.expiredText + '，删掉后这些记录一起消失。') : ''),
                    { type: 'warning', title: '删除批次', okText: '删除' }
                ).then(function (ok) {
                    if (!ok) return;
                    var it = self.items.filter(function (x) { return x.id === itemId; })[0];
                    if (!it) return;
                    it.batches = it.batches.filter(function (x) { return x.id !== batchId; });
                    self.dirty = true;
                });
            },

            /* ------------------------------------------------ 物品图鉴（VOW-171c） */
            /* 名字对上图鉴就用图鉴 id，对不上就是手写物资（itemId 留空） */
            itemIdOf: function (name) {
                var n = String(name || '').trim();
                var list = this.itemCatalog || [];
                for (var i = 0; i < list.length; i++) if (String(list[i].name || '').trim() === n) return String(list[i].id || '');
                return '';
            },
            catalogLabelOf: function (itemId) {
                if (!itemId) return '';
                var list = this.itemCatalog || [];
                for (var i = 0; i < list.length; i++) {
                    if (String(list[i].id) !== String(itemId)) continue;
                    var it = list[i];
                    return String(it.category || it.group || it.kind || it.name || '');
                }
                return '';
            },
            loadItems: function () {
                var self = this;
                /* 图鉴来源：物品管理页写进全局的 allItemsData（数组），
                   取不到就退回本机镜像 vowmon_mirror_items（{ items: [...] }）。 */
                var take = function (bag) {
                    var list = Array.isArray(bag) ? bag : (bag && Array.isArray(bag.items) ? bag.items : null);
                    if (!list) return false;
                    var clean = list.filter(function (x) { return x && typeof x === 'object' && String(x.name || '').trim(); });
                    if (!clean.length) return false;
                    self.itemCatalog = clean;
                    return true;
                };
                if (take(window.allItemsData)) return;
                try {
                    var mirror = window.VowmonStore && VowmonStore.getMirror ? VowmonStore.getMirror('items') : null;
                    if (take(mirror && mirror.items)) return;
                } catch (e) { /* 忽略 */ }
                if (window.VowmonData && VowmonData.softReady) {
                    VowmonData.softReady(['items']).then(function () {
                        take(window.allItemsData);
                    }).catch(function () { /* 没图鉴就只剩手写 */ });
                }
            },

            /* ------------------------------------------------ 归属 / 故事日 */
            ownerLabelOf: function (ownerId) {
                if (!ownerId) return '未归属 / 公共';
                var c = (this.chars || []).filter(function (x) { return String(x.id) === String(ownerId); })[0];
                if (!c) return (this.chars && this.chars.length) ? ('未知角色（' + ownerId + '）') : '角色加载中…';
                return (c.name || ownerId) + (c.title ? ('（' + c.title + '）') : '');
            },
            readStory: function () {
                var d = window.VowDateUtil ? VowDateUtil.today() : FALLBACK_DAY;
                if (parseKey(d)) this.storyDay = d;
            },
            /* 从御兽人物数据里取角色名单，给「归属」下拉用；失败就只留「未归属」 */
            loadChars: function () {
                var self = this;
                var take = function (bag) {
                    if (!bag || !Array.isArray(bag)) return false;
                    self.chars = bag.map(function (c) {
                        return { id: String((c && c.id) || ''), name: String((c && c.name) || ''), title: String((c && c.title) || '') };
                    }).filter(function (c) { return c.id; });
                    return true;
                };
                var got = null;
                try { got = window.VowmonData && VowmonData.get ? VowmonData.get('characters') : null; } catch (e) { got = null; }
                if (take(got)) return;
                try {
                    var mirror = window.VowmonStore && VowmonStore.getMirror ? VowmonStore.getMirror('characters') : null;
                    if (mirror && take(mirror.characters)) return;
                } catch (e) { /* 忽略 */ }
                if (window.VowmonData && VowmonData.softReady) {
                    VowmonData.softReady(['characters']).then(function () {
                        var bag = null;
                        try { bag = VowmonData.get('characters'); } catch (e) { bag = null; }
                        take(bag);
                    }).catch(function () { /* 没取到就只显示「未归属」 */ });
                }
            },
            /* 人物页点过来时带 ?focus=inv001，滚到那张卡片并高亮一下 */
            focusCard: function (id) {
                if (!id) return;
                this.focusId = id;
                setTimeout(function () {
                    var el = document.querySelector('.inv-card[data-id="' + id + '"]');
                    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
                }, 400);
            }
        },
        mounted: function () {
            var self = this;

            /* 同步配置 */
            try {
                var raw = localStorage.getItem(CONFIG_KEY);
                if (raw) this.config = Object.assign({}, this.config, JSON.parse(raw));
            } catch (e) { /* 配置坏了不影响页面 */ }

            /* 本机草稿 */
            var mirror = null;
            try {
                if (window.VowmonStore && VowmonStore.getMirror) mirror = VowmonStore.getMirror('inventory');
            } catch (e) { mirror = null; }
            if (mirror && Array.isArray(mirror.items)) {
                this.items = mirror.items.map(normItem);
            } else {
                this.loadNote = '本机还没有库存草稿，仓库里也未必有这个文件（book/inventory-data.json）。' +
                    '先在下面登记物资并「保存到本机」，再点「同步到仓库」创建。';
                /* 没有草稿时尝试悄悄取一次云端：仓库里已经有这个文件就能直接读出来 */
                if (window.VowmonData && VowmonData.fetchFresh) {
                    VowmonData.fetchFresh('inventory').then(function (bag) {
                        if (!bag || !Array.isArray(bag.items)) return;
                        self.items = bag.items.map(normItem);
                        if (window.VowmonStore && VowmonStore.replace) VowmonStore.replace('inventory', bag);
                        self.loadNote = '';
                    }).catch(function () { /* 云端也没有：保持空表 + 上面的提示 */ });
                }
            }

            /* 故事日：镜像里没有就去云端取一次情报日历（失败保持回退值）
               VOW-171：故事日唯一来源是情报台的 intelStory.story.current，本页不存副本，
               别处改了（同标签页 / 别的标签页）就跟着重算。 */
            var readStory = function () {
                var d = window.VowDateUtil ? VowDateUtil.today() : FALLBACK_DAY;
                if (parseKey(d)) self.storyDay = d;
            };
            readStory();
            if (window.VowmonData && VowmonData.softReady) {
                VowmonData.softReady(['intelStory']).then(readStory).catch(function () { /* 用回退日期 */ });
                if (VowmonData.onChange) VowmonData.onChange('intelStory', function () { readStory(); });
            }
            document.addEventListener('vowmon:data-changed', function (e) {
                var k = e && e.detail && e.detail.key;
                if (k === 'intelStory') readStory();
                else if (k === 'characters') self.loadChars();
                else if (k === 'items') self.loadItems();
            });

            /* 归属下拉的角色名单 + 物资名建议用的物品图鉴 */
            this.loadChars();
            this.loadItems();

            /* 人物页「去物资库存」带过来的定位参数 */
            try {
                var focus = new URLSearchParams(location.search).get('focus');
                if (focus) this.focusCard(focus);
            } catch (e) { /* 参数坏了不影响页面 */ }

            /* Esc：先把下拉/日期面板收起来，再关弹窗（键盘党不用找取消） */
            window.addEventListener('keydown', function (e) {
                if (e.key !== 'Escape' && e.key !== 'Esc') return;
                if (document.querySelector('.vd-pop') || document.querySelector('.vsel-menu')) {
                    document.body.click();
                    return;
                }
                if (self.batchForm.open) { self.batchForm.open = false; return; }
                if (self.itemForm.open) { self.itemForm.open = false; }
            });

            /* 有未保存改动时离开页面提醒一下 */
            window.addEventListener('beforeunload', function (e) {
                if (!self.dirty) return;
                e.preventDefault();
                e.returnValue = '';
            });
        }
    });

    if (window.VowSelect) app.component('vow-select', window.VowSelect);
    if (window.VowDate) app.component('vow-date', window.VowDate);
    app.mount('#app');

    /* 计算内核挂到 window（页面调试 / 自测脚本用；不影响界面） */
    window.VowInventoryCalc = {
        parseKey: parseKey, idxOf: idxOf, keyOfIdx: keyOfIdx,
        labelOfIdx: labelOfIdx, shortOfIdx: shortOfIdx,
        qOf: qOf, qText: qText, computeItem: computeItem, normItem: normItem, remindOf: remindOf, Core: Core
    };
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = window.VowInventoryCalc;
    }
})();
