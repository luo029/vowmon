/* ==========================================================================
   Vowmon Wiki 后台 —— 物资提醒弹窗（VOW-171）
   --------------------------------------------------------------------------
   干什么：打开任意后台页面时，按「情报台的故事日」算一遍 book/inventory-data.json，
     有物资到了提醒线（快耗尽 / 最后一天 / 已耗尽 / 临期 / 已过期）就弹一次自绘提醒。
   怎么接：由 admin\sidebar.js 在每个后台页自动注入（页面不用一个个改）。
   口径：
     · 时间只有一条：intelStory.story.current（VowDateUtil.today()，缺省 2333-03-01）。
       故事日 +1 就等于过了一天，不跟现实时间走。
     · 每条物品自己的 remindEnabled / remindDays 决定提不提醒、提前几天提醒。
     · 点「今天不再提示」只压当前故事日 + 当前提醒指纹；故事日变了、或状态变了，
       会重新弹——不是一次性永久静音。
     · 同一页面加载周期内只弹一次；数据没有 / 文件不存在 / 算不出来就静默，不挡后台。
   ========================================================================== */
(function () {
    'use strict';

    if (window.__vowInvReminderLoaded) return;
    window.__vowInvReminderLoaded = true;

    var ACK_KEY = 'vowmon_inv_remind_ack';
    var HOME = 'admin-inventory.html';

    /* 库存页自己就有完整提醒区，不再叠一个弹窗 */
    var page = (function () {
        var p = location.pathname;
        if (/\/admin$/.test(p)) p += '/';
        p = (p.split('/').pop() || 'index.html').toLowerCase();
        if (p.indexOf('.') === -1) p += '.html';
        return p;
    })();
    if (page === HOME) return;

    var C = null, Data = null;

    /* ------------------------------------------------------------ 工具 */
    function storyDay() {
        try {
            var g = window.VowmonData && VowmonData.get ? VowmonData.get('intelStory') : null;
            var d0 = g && g.story && g.story.current;
            if (C.parseKey(d0)) return d0;
        } catch (e) { /* ignore */ }
        try {
            var m = window.VowmonStore && VowmonStore.getMirror ? VowmonStore.getMirror('intelStory') : null;
            var d1 = m && m.story && m.story.current;
            if (C.parseKey(d1)) return d1;
        } catch (e) { /* ignore */ }
        try {
            var raw = JSON.parse(localStorage.getItem('vowmon_mirror_intelStory') || 'null');
            var d3 = raw && raw.story && raw.story.current;
            if (C.parseKey(d3)) return d3;
        } catch (e) { /* ignore */ }
        try {
            if (window.VowDateUtil && VowDateUtil.today) {
                var d2 = VowDateUtil.today();
                if (C.parseKey(d2)) return d2;
            }
        } catch (e) { /* ignore */ }
        return C.FALLBACK_DAY;
    }

    function itemsOf() {
        var list = null;
        try { list = window.VowmonData && VowmonData.get ? VowmonData.get('inventory') : null; } catch (e) { list = null; }
        if (Array.isArray(list)) return list;
        try {
            var m = window.VowmonStore && VowmonStore.getMirror ? VowmonStore.getMirror('inventory') : null;
            if (m && Array.isArray(m.items)) return m.items;
        } catch (e) { /* ignore */ }
        try {                                        /* 没有 store.js 的页面（操作审计）：直接读镜像键 */
            var raw = JSON.parse(localStorage.getItem('vowmon_mirror_inventory') || 'null');
            if (raw && Array.isArray(raw.items)) return raw.items;
        } catch (e) { /* ignore */ }
        return [];
    }

    function charName(id) {
        if (!id) return '';
        try {
            var chars = window.VowmonData && VowmonData.get ? VowmonData.get('characters') : null;
            var c = (chars || []).filter(function (x) { return String(x.id) === String(id); })[0];
            return c ? String(c.name || '') : '';
        } catch (e) { return ''; }
    }

    function ackRead() {
        try { return JSON.parse(localStorage.getItem(ACK_KEY) || 'null'); } catch (e) { return null; }
    }
    function ackWrite(obj) {
        try {
            if (obj) localStorage.setItem(ACK_KEY, JSON.stringify(obj));
            else localStorage.removeItem(ACK_KEY);
        } catch (e) { /* 隐私模式写不了就每次都弹，不报错 */ }
    }

    /* ------------------------------------------------------------ 样式 */
    var CSS = [
        '.vri-root{position:fixed;inset:0;z-index:2400;display:flex;align-items:center;justify-content:center;padding:18px;}',
        '.vri-mask{position:absolute;inset:0;background:rgba(12,16,24,.46);backdrop-filter:blur(2px);}',
        '.vri-card{position:relative;width:min(560px,100%);max-height:86vh;display:flex;flex-direction:column;background:var(--bg-card,#fff);color:var(--text-main,#1c1f26);border:1px solid var(--border,rgba(0,0,0,.1));border-radius:18px;box-shadow:0 24px 60px rgba(0,0,0,.28);overflow:hidden;}',
        '.vri-head{display:flex;align-items:center;gap:9px;padding:16px 18px 10px;font-size:16px;font-weight:900;}',
        '.vri-head>i{color:var(--rank-orange-deep,#d97706);}',
        '.vri-day{margin-left:auto;font-size:11.5px;font-weight:700;color:var(--text-muted,#6b7280);background:var(--bg-subtle,#f3f4f6);border-radius:999px;padding:3px 10px;}',
        '.vri-x{border:0;background:transparent;color:var(--text-muted,#6b7280);font-size:17px;line-height:1;cursor:pointer;padding:4px 6px;border-radius:8px;}',
        '.vri-x:hover{background:var(--bg-subtle,#f3f4f6);}',
        '.vri-sub{padding:0 18px 12px;font-size:12px;line-height:1.7;color:var(--text-muted,#6b7280);}',
        '.vri-list{padding:0 14px 4px;overflow-y:auto;}',
        '.vri-item{background:var(--bg-subtle,#f7f8fa);border:1px solid var(--border-soft,rgba(0,0,0,.07));border-radius:12px;padding:11px 13px;margin:0 4px 9px;}',
        '.vri-item.is-danger{background:var(--danger-weak,#fdecec);border-color:rgba(220,38,38,.22);}',
        '.vri-item.is-warn{background:var(--warning-weak,#fff7e8);border-color:rgba(217,119,6,.22);}',
        '.vri-nm{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:800;}',
        '.vri-own{font-size:11.5px;font-weight:600;color:var(--text-muted,#6b7280);}',
        '.vri-badge{margin-left:auto;font-size:11px;font-weight:800;border-radius:999px;padding:2px 9px;white-space:nowrap;}',
        '.vri-badge.is-danger{background:#dc2626;color:#fff;}',
        '.vri-badge.is-warn{background:#d97706;color:#fff;}',
        '.vri-tx{margin-top:5px;font-size:13px;line-height:1.7;color:var(--text-main,#1c1f26);}',
        '.vri-rs{margin-top:4px;font-size:12px;line-height:1.7;color:var(--text-muted,#6b7280);}',
        '.vri-foot{display:flex;gap:10px;justify-content:flex-end;padding:12px 18px 16px;border-top:1px solid var(--border-soft,rgba(0,0,0,.07));}',
        '.vri-btn{font:inherit;font-size:13.5px;font-weight:800;border-radius:10px;padding:9px 16px;cursor:pointer;border:1px solid transparent;text-decoration:none;display:inline-flex;align-items:center;gap:7px;}',
        '.vri-btn.ghost{background:transparent;border-color:var(--border,rgba(0,0,0,.14));color:var(--text-sub,#4b5563);}',
        '.vri-btn.primary{background:var(--info,#4f6ef7);color:#fff;}',
        '@media (max-width:520px){.vri-card{max-height:90vh;border-radius:16px;}.vri-head{font-size:15px;padding:14px 14px 8px;}.vri-day{display:none;}.vri-sub{padding:0 14px 10px;}.vri-foot{padding:10px 14px 14px;flex-direction:column-reverse;}.vri-btn{justify-content:center;}}'
    ].join('');

    function injectCss() {
        if (document.getElementById('vow-inv-reminder-css')) return;
        var st = document.createElement('style');
        st.id = 'vow-inv-reminder-css';
        st.textContent = CSS;
        document.head.appendChild(st);
    }

    /* ------------------------------------------------------------ 弹窗 */
    function render(day, hits) {
        injectCss();
        var root = document.createElement('div');
        root.className = 'vri-root';
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-modal', 'true');
        root.setAttribute('aria-label', '物资提醒');

        var mask = document.createElement('div');
        mask.className = 'vri-mask';
        root.appendChild(mask);

        var card = document.createElement('div');
        card.className = 'vri-card';

        var head = document.createElement('div');
        head.className = 'vri-head';
        head.innerHTML = '<i class="fa-solid fa-bell"></i><span>物资提醒</span>' +
            '<span class="vri-day">故事日 ' + C.labelOfIdx(C.idxOf(day)) + '</span>';
        var x = document.createElement('button');
        x.type = 'button';
        x.className = 'vri-x';
        x.setAttribute('aria-label', '关闭');
        x.textContent = '×';
        head.appendChild(x);
        card.appendChild(head);

        var sub = document.createElement('div');
        sub.className = 'vri-sub';
        sub.textContent = '按情报台故事日算的：这里写「今天」，指故事日 ' + day + '，不跟现实日期走。故事日 +1 就多过一天。';
        card.appendChild(sub);

        var list = document.createElement('div');
        list.className = 'vri-list';
        hits.forEach(function (h) {
            var it = document.createElement('div');
            it.className = 'vri-item ' + (h.row.remind.level === 'danger' ? 'is-danger' : 'is-warn');
            var nm = document.createElement('div');
            nm.className = 'vri-nm';
            var nmText = document.createElement('span');
            nmText.textContent = h.row.name || '未命名物资';
            nm.appendChild(nmText);
            var owner = charName(h.row.ownerId);
            if (owner) {
                var ow = document.createElement('span');
                ow.className = 'vri-own';
                ow.textContent = owner + '的';
                nm.appendChild(ow);
            }
            var bd = document.createElement('span');
            bd.className = 'vri-badge ' + (h.row.remind.level === 'danger' ? 'is-danger' : 'is-warn');
            bd.textContent = h.row.remind.state;
            nm.appendChild(bd);
            it.appendChild(nm);

            var tx = document.createElement('div');
            tx.className = 'vri-tx';
            tx.textContent = h.row.remind.text;
            it.appendChild(tx);

            if (h.row.remind.reasons.length > 1) {
                var rs = document.createElement('div');
                rs.className = 'vri-rs';
                rs.textContent = h.row.remind.reasons.join('；');
                it.appendChild(rs);
            }
            list.appendChild(it);
        });
        card.appendChild(list);

        var foot = document.createElement('div');
        foot.className = 'vri-foot';
        var stay = document.createElement('button');
        stay.type = 'button';
        stay.className = 'vri-btn ghost';
        stay.textContent = '今天不再提示';
        var go = document.createElement('a');
        go.className = 'vri-btn primary';
        go.href = HOME;
        go.innerHTML = '<i class="fa-solid fa-boxes-stacked"></i>去物资库存';
        foot.appendChild(stay);
        foot.appendChild(go);
        card.appendChild(foot);

        root.appendChild(card);
        document.body.appendChild(root);

        function close() {
            if (root.parentNode) root.parentNode.removeChild(root);
            document.removeEventListener('keydown', onKey);
        }
        function onKey(e) { if (e.key === 'Escape') close(); }
        document.addEventListener('keydown', onKey);
        x.addEventListener('click', close);
        mask.addEventListener('click', close);
        stay.addEventListener('click', function () {
            ackWrite({ day: day, fp: fingerprint(day, hits), at: Date.now() });
            close();
        });
        /* 去物资库存：顺手记下当前确认，免得回来又弹一遍 */
        go.addEventListener('click', function () {
            ackWrite({ day: day, fp: fingerprint(day, hits), at: Date.now() });
        });
    }

    function fingerprint(day, hits) {
        return day + '|' + hits.map(function (h) {
            return h.row.id + ':' + h.row.remind.state + ':' + h.row.remainText;
        }).sort().join(',');
    }

    /* ------------------------------------------------------------ 主流程 */
    var shown = false;

    /* noData：这一页没引 data-loader（比如「操作审计」），直接拿本机镜像算 */
    function run(noData) {
        if (shown) return;
        if (!window.VowInventoryCore) return;
        C = window.VowInventoryCore;
        if (noData || !window.VowmonData) { evaluate(); return; }
        Data = window.VowmonData;
        var keys = ['inventory', 'intelStory', 'characters'];
        var p;
        try { p = Data.softReady(keys); } catch (e) { return; }
        Promise.resolve(p).then(function () { evaluate(); }, function () { evaluate(); });
    }

    function evaluate() {
        if (shown) return;
        var items = itemsOf();
        if (!items.length) return;
        var day = storyDay();
        var today = C.idxOf(day);
        if (today == null) return;

        var hits = [];
        items.forEach(function (raw) {
            var item = C.normItem(raw);
            if (item.remindEnabled === false) return;
            var row = C.computeItem(item, today);
            row.remind = C.remindOf(row, item);
            if (row.remind.hit) hits.push({ row: row, item: item });
        });
        if (!hits.length) return;

        var rank = { danger: 0, warn: 1, info: 2 };
        hits.sort(function (a, b) { return rank[a.row.remind.level] - rank[b.row.remind.level]; });

        var ack = ackRead();
        var fp = fingerprint(day, hits);
        if (ack && ack.day === day && ack.fp === fp) return;   /* 今天这批已经点过「不再提示」 */

        shown = true;
        render(day, hits);
    }

    /* 等上层脚本就绪：sidebar.js 在页面底部注入，样式与数据脚本此时多半已到。
       计算内核只有库存页和人物页引了，其他后台页缺了就自己补一个（同一份文件，不另写算法）。 */
    function ensureCore(done) {
        if (window.VowInventoryCore) return done();
        var tries = 0;
        (function wait() {
            if (window.VowInventoryCore) return done();
            if (++tries === 1) {
                var s = document.createElement('script');
                s.src = '../js/inventory-core.js?v=20261221c';
                s.async = true;
                s.onerror = function () { /* 拿不到就算了，静默不弹 */ };
                (document.head || document.body).appendChild(s);
            }
            if (tries > 60) return;                    /* 约 12 秒还没就绪就不管了，别拖累后台 */
            setTimeout(wait, 200);
        })();
    }

    function boot() {
        var tries = 0;
        (function waitData() {
            if (window.VowmonData) { ensureCore(run); return; }
            if (++tries > 30) {                     /* 6 秒还没有 data-loader：走镜像兜底 */
                ensureCore(function () { run(true); });
                return;
            }
            setTimeout(waitData, 200);
        })();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 260); });
    } else {
        setTimeout(boot, 260);
    }
})();
