/* ==========================================================================
   Vowmon Wiki —— 物资库存计算内核（VOW-170 建立，VOW-171 抽成公共文件）
   --------------------------------------------------------------------------
   为什么单独一份：同一套账要被三个地方读到，必须只有一份实现，否则迟早算岔。
     · site\admin\admin-inventory.html  物资库存页（admin-inventory.js）
     · site\js\admin-reminder.js        后台公共提醒弹窗（任意后台页）
     · site\admin\admin-characters.html 御兽人物【物品】联动（admin-characters.js）
   本文件只做纯计算：不碰 DOM、不读写存储、不认识 Vue。
   window.VowInventoryCore + module.exports 双出口，浏览器和 node 自测都能用。

   数据 schema（book/inventory-data.json，VOW-171 起）
     { version:1, updatedAt:'', items:[{
         id, name, rateQty, rateDays, startDate, note,
         ownerId,               // 归属角色 id（characters-data.json 的 id）；'' = 未归属/公共
         remindEnabled,         // 是否弹窗提醒，缺省 true
         remindDays,            // 提前多少天开始提醒，缺省 1（0 = 耗尽/过期当天才提醒）
         batches:[{ id, qty, acquiredDate, expiryDate, note }] }] }

   口径
     · 精灵历 12 个月 × 30 天，整日序 idx = y*360 + (m-1)*30 + (d-1)；不碰现实时间。
     · startDate 当天算第 1 次消耗；每 rateDays 天扣 rateQty。
     · 到期日当天起视为过期，最后可消耗日 = 到期日 − 1 天；过期剩余计「过期损耗」。
     · 同一天多批次可扣时按购入日先进先出；购入日之前不扣该批。
     · 全程千分位整数运算，避免 0.1+0.2 这类浮点尾差。
   ========================================================================== */
(function () {
    'use strict';

    var MONTHS = 12, MONTH_DAYS = 30;
    var FALLBACK_DAY = '2333-03-01';

    /* ---------------------------------------------------------------- 日期 */
    function pad(n) {
        var s = String(Math.abs(Math.floor(Number(n) || 0)));
        while (s.length < 2) s = '0' + s;
        return s;
    }
    function parseKey(str) {
        var m = /^(-?\d{1,6})[-./](\d{1,2})[-./](\d{1,2})$/.exec(String(str || '').trim());
        if (!m) return null;
        var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
        if (mo < 1 || mo > MONTHS || d < 1 || d > MONTH_DAYS) return null;
        return { y: y, m: mo, d: d };
    }
    function idxOf(str) {
        var p = parseKey(str);
        if (!p) return null;
        return (p.y * MONTHS + (p.m - 1)) * MONTH_DAYS + (p.d - 1);
    }
    function keyOfIdx(idx) {
        var day = idx % MONTH_DAYS;
        var mi = Math.floor(idx / MONTH_DAYS);
        var m = (mi % MONTHS) + 1;
        var y = Math.floor(mi / MONTHS);
        return y + '-' + pad(m) + '-' + pad(day + 1);
    }
    function labelOfIdx(idx) {
        if (idx == null) return '—';
        var p = parseKey(keyOfIdx(idx));
        return p ? (p.y + ' 年 ' + p.m + ' 月 ' + p.d + ' 日') : '—';
    }
    function shortOfIdx(idx) {
        if (idx == null) return '—';
        var p = parseKey(keyOfIdx(idx));
        return p ? (p.y + '.' + p.m + '.' + p.d) : '—';
    }

    /* ---------------------------------------------------------------- 数量 */
    /* 内部统一用「千分位整数」，避免浮点尾差 */
    function qOf(v) { return Math.round((Number(v) || 0) * 1000); }
    function qText(q) {
        var v = Math.round(Number(q) || 0) / 1000;
        if (Math.abs(v - Math.round(v)) < 1e-9) return String(Math.round(v));
        return String(Math.round(v * 1000) / 1000);
    }

    /* ------------------------------------------------------------ 计算引擎 */
    function computeItem(item, todayIdx) {
        var rateQtyQ = qOf(item.rateQty);
        var rateDays = Math.max(1, Math.floor(Number(item.rateDays) || 1));
        var batches = (item.batches || []).map(function (b, i) {
            var qty = qOf(b.qty);
            return {
                id: b.id || ('b' + pad(i + 1)),
                order: i,
                raw: b,
                qty: qty,
                remain: qty,
                consumed: 0,
                expired: 0,
                acq: (idxOf(b.acquiredDate) == null ? todayIdx : idxOf(b.acquiredDate)),
                exp: b.expiryDate ? idxOf(b.expiryDate) : null
            };
        }).filter(function (b) { return b.qty > 0; });

        var startIdx = idxOf(item.startDate);
        if (startIdx == null) {
            startIdx = batches.length ? Math.min.apply(null, batches.map(function (b) { return b.acq; })) : todayIdx;
        }

        /* 模拟起点：startDate、最早购入日、最早到期日里最早的那天 */
        var from = startIdx;
        batches.forEach(function (b) {
            if (b.acq < from) from = b.acq;
            if (b.exp != null && b.exp < from) from = b.exp;
        });

        function remainSum() {
            var s = 0;
            for (var i = 0; i < batches.length; i++) s += batches[i].remain;
            return s;
        }

        /* 推进一天：先结算到期，再结算当天该有的消耗。
           clearedBy 记下这一天余量「是怎么清零的」：exp = 到期整批烂掉，eat = 当天消耗吃完 */
        function stepDay(day) {
            var before = remainSum();
            var clearedBy = '';
            for (var i = 0; i < batches.length; i++) {
                var b = batches[i];
                if (b.exp != null && b.exp === day && b.remain > 0) {
                    b.expired += b.remain;
                    b.remain = 0;
                }
            }
            if (before > 0 && remainSum() === 0) clearedBy = 'exp';
            var isEvent = (rateQtyQ > 0 && day >= startIdx && ((day - startIdx) % rateDays) === 0);
            if (!isEvent) return { event: false, got: 0, short: 0, clearedBy: clearedBy };
            var need = rateQtyQ, got = 0;
            var cand = batches.filter(function (b) {
                return b.remain > 0 && b.acq <= day && !(b.exp != null && day >= b.exp);
            }).sort(function (a, b) {
                return (a.acq - b.acq) || (a.order - b.order);
            });
            for (var k = 0; k < cand.length && need > 0; k++) {
                var take = Math.min(need, cand[k].remain);
                cand[k].remain -= take;
                cand[k].consumed += take;
                need -= take;
                got += take;
            }
            if (!clearedBy && before > 0 && remainSum() === 0) clearedBy = 'eat';
            return { event: true, got: got, short: need > 0 ? need : 0, clearedBy: clearedBy };
        }

        /* ---- 到今天为止逐日回放 ---- */
        var shortDays = 0, zeroIdx = null, zeroVia = '', todayEvent = null;
        for (var d = from; d <= todayIdx; d++) {
            var r = stepDay(d);
            if (r.short > 0) shortDays++;
            /* 记下余量归零的那一天和原因（到期烂掉 / 当天吃完），只记第一次；
               到期日当天就归零的，日期记到期日，不能再等下一个「该吃却没得吃」的日子 */
            if (batches.length && remainSum() === 0 && zeroIdx === null) { zeroIdx = d; zeroVia = r.clearedBy || 'eat'; }
            if (d === todayIdx) todayEvent = r.event ? r : null;
        }

        var consumedQ = 0, expiredQ = 0;
        batches.forEach(function (b) { consumedQ += b.consumed; expiredQ += b.expired; });
        var remainQ = remainSum();

        /* 批次快照：必须在未来推演之前拍，否则会被推演扣空，界面显示「已耗尽」但余量还有 */
        var histBatches = batches.map(function (b) {
            return { id: b.id, order: b.order, qty: b.qty, remain: b.remain, consumed: b.consumed, expired: b.expired, acq: b.acq, exp: b.exp };
        });

        /* ---- 往未来推，算还能撑几次、哪天耗尽 ---- */
        var eventsLeft = 0, exhaustIdx = remainQ === 0 ? zeroIdx : null, exhaustVia = remainQ === 0 ? zeroVia : '', shortAt = null;
        if (rateQtyQ > 0 && remainQ > 0) {
            var horizon = todayIdx + 3660;
            for (var f = todayIdx + 1; f <= horizon; f++) {
                var fr = stepDay(f);
                /* 还没到下一次消耗，批次就整批到期烂光：这天就是「用完」日，原因是过期 */
                if (fr.clearedBy === 'exp') { exhaustIdx = f; exhaustVia = 'exp'; break; }
                if (fr.short > 0) { shortAt = f; break; }
                if (fr.event) eventsLeft++;
                if (fr.event && remainSum() === 0) { exhaustIdx = f; exhaustVia = 'eat'; break; }
            }
        }
        var daysLeft = exhaustIdx != null ? (exhaustIdx - todayIdx) : null;

        /* ---- 批次展示（histBatches 是上面拍的「到今天为止」快照） ---- */
        var batchRows = histBatches.map(function (b, i) {
            var status = { cls: 'normal', text: '正常' };
            var nearText = '';
            if (b.expired > 0 || (b.exp != null && todayIdx >= b.exp)) {
                status = { cls: 'expired', text: '已过期' };
            } else if (b.acq > todayIdx) {
                status = { cls: 'wait', text: '未启用' };
            } else if (b.remain <= 0) {
                status = b.consumed > 0 ? { cls: 'empty', text: '已耗尽' } : { cls: 'empty', text: '空批次' };
            } else if (b.exp != null) {
                var gap = b.exp - todayIdx;
                nearText = gap + ' 天后到期（' + shortOfIdx(b.exp) + '）';
                if (gap <= 3) status = { cls: 'near', text: gap <= 1 ? '明天到期' : ('临期 ' + gap + ' 天') };
            }
            return {
                id: b.id,
                label: '第 ' + (i + 1) + ' 批',
                acquiredLabel: shortOfIdx(b.acq),
                expiryLabel: b.exp != null ? shortOfIdx(b.exp) : '无期限',
                expiryShort: b.exp != null ? shortOfIdx(b.exp) : '',
                gapDays: b.exp != null ? (b.exp - todayIdx) : null,
                qtyText: qText(b.qty),
                consumedText: qText(b.consumed),
                expiredText: qText(b.expired),
                remainText: qText(b.remain),
                statusCls: status.cls,
                statusText: status.text,
                nearText: nearText,
                near: status.cls === 'near',
                remainQ: b.remain,
                consumedQ: b.consumed,
                expiredQ: b.expired
            };
        });

        /* ---- 卡片角标 ---- */
        var head = { cls: 'normal', text: '正常' };
        if (!batches.length) head = { cls: 'empty', text: '还没批次' };
        else if (remainQ === 0) head = { cls: 'expired', text: exhaustVia === 'exp' ? '已过期' : '已耗尽' };
        else {
            var nearOne = batchRows.filter(function (b) { return b.statusCls === 'near'; });
            if (nearOne.length) head = { cls: 'near', text: '有批次临期' };
            else if (daysLeft != null && daysLeft <= 7) head = { cls: 'near', text: daysLeft + ' 天后吃完' };
            else if (shortDays > 0) head = { cls: 'near', text: '中途缺过货' };
        }

        var supportText, supportSub;
        if (remainQ <= 0) {
            supportText = '0 次';
            supportSub = '已经没有可消耗的余量';
        } else {
            supportText = eventsLeft + ' 次';
            supportSub = daysLeft != null ? (daysLeft + ' 天后' + (exhaustVia === 'exp' ? '过期' : '耗尽')) : (shortAt != null ? '中途会因不足一次而中断' : '—');
        }

        var exhaustText, exhaustSub;
        if (exhaustIdx == null) {
            exhaustText = '—';
            exhaustSub = remainQ > 0 ? '余量不足一次消耗' : '';
        } else if (exhaustIdx <= todayIdx) {
            exhaustText = shortOfIdx(exhaustIdx);
            exhaustSub = exhaustVia === 'exp' ? '已经过期' : '已经吃完';
        } else {
            exhaustText = shortOfIdx(exhaustIdx);
            exhaustSub = '还有 ' + (exhaustIdx - todayIdx) + ' 天';
        }

        return {
            id: item.id,
            name: item.name,
            note: item.note || '',
            ownerId: String(item.ownerId || ''),
            rateDays: rateDays,
            rateQtyText: qText(rateQtyQ),
            rateQtyQ: rateQtyQ,
            startLabel: shortOfIdx(startIdx),
            remainQ: remainQ,
            consumedQ: consumedQ,
            expiredQ: expiredQ,
            remainText: qText(remainQ),
            consumedText: qText(consumedQ),
            expiredText: qText(expiredQ),
            shortDays: shortDays,
            daysLeft: daysLeft,
            supportText: supportText,
            supportSub: supportSub,
            exhaustText: exhaustText,
            exhaustSub: exhaustSub,
            zeroVia: exhaustVia,          /* 余量怎么归零的：'eat' 吃完 / 'exp' 到期烂掉 / '' 还没归零 */
            todayEvent: todayEvent,
            headBadge: head,
            batches: batchRows
        };
    }

    /* -------------------------------------------------------------- 归一化 */
    function normItem(raw, i) {
        raw = raw || {};
        var rd = Math.floor(Number(raw.remindDays));
        if (!isFinite(rd) || rd < 0) rd = 1;          /* 旧数据没这字段：默认提前 1 天（最后一天） */
        if (rd > 365) rd = 365;
        return {
            id: String(raw.id || ('inv' + pad(i + 1))),
            name: String(raw.name || '').trim(),
            itemId: String(raw.itemId || '').trim(),   /* 对上物品图鉴时记图鉴 id，手写物资留空 */
            rateQty: Number(raw.rateQty) > 0 ? Number(raw.rateQty) : 1,
            rateDays: Math.max(1, Math.floor(Number(raw.rateDays) || 1)),
            startDate: String(raw.startDate || '').trim(),
            note: String(raw.note || ''),
            ownerId: String(raw.ownerId || '').trim(),
            /* 旧数据没有 remindEnabled：缺省 true；只有明确写 false 才关 */
            remindEnabled: raw.remindEnabled !== false,
            remindDays: rd,
            batches: (Array.isArray(raw.batches) ? raw.batches : []).map(function (b, j) {
                return {
                    id: String((b && b.id) || ('b' + pad(j + 1))),
                    qty: Number(b && b.qty) > 0 ? Number(b && b.qty) : 0,
                    acquiredDate: String((b && b.acquiredDate) || '').trim(),
                    expiryDate: String((b && b.expiryDate) || '').trim(),
                    note: String((b && b.note) || '')
                };
            })
        };
    }

    /* ------------------------------------------------------ 提醒（VOW-171） */
    /* 口径：按当前故事日算，满足任一条就算命中，同一物品合并成一条
       · 可支撑天数 ≤ remindDays（0 = 不设提前量，到耗尽那天才开始提醒）
       · 有批次在 ≤ remindDays 天内到期（且还剩东西）
       · 已经耗尽（余量 0 但有批次）——只要没补货就一直提醒
       · 有批次已经过期（过期损耗 > 0）——同上，一直提醒
       状态优先级：已耗尽 > 最后一天 > 已过期 > 临期 > 快耗尽 */
    function remindOf(row, item) {
        var enabled = !item || item.remindEnabled !== false;
        var days = Math.max(0, Math.floor(Number(item && item.remindDays == null ? 1 : item.remindDays) || 0));
        var out = {
            enabled: enabled, days: days, hit: false, state: '', level: 'info',
            reasons: [], text: '', exhaustText: row.exhaustText, remainText: row.remainText
        };
        if (!enabled) return out;
        if (!row.batches || !row.batches.length) return out;   /* 还没登记批次：不提醒，免得天天弹新建 */

        var exhausted = row.remainQ <= 0;
        var expiredOut = exhausted && row.zeroVia === 'exp';   /* 余量是被过期整批清零的，不算「吃完」 */
        var lastDay = !exhausted && row.daysLeft === 0;
        var expiredQ = row.expiredQ || 0;
        /* 耗尽 / 过期不吃「提前几天」这套：没补货就一直提醒，确认过（今天不再提示）才静音到状态再变 */
        var showExhausted = exhausted;
        var showExpired = expiredQ > 0;
        var nearExp = (row.batches || []).filter(function (b) {
            return b.gapDays != null && b.gapDays >= 0 && b.gapDays <= days && b.remainQ > 0;
        });
        var tightish = !exhausted && row.daysLeft != null && row.daysLeft <= days;

        if (showExhausted) out.reasons.push(expiredOut ? ('已经全部过期（' + row.exhaustText + ' 过期）') : ('已经吃完了（' + row.exhaustText + '）'));
        if (lastDay) out.reasons.push('今天是最后一天，明天开始就没得吃');
        if (!exhausted && tightish && row.daysLeft > 0) out.reasons.push('预计 ' + row.daysLeft + ' 天后耗尽（' + row.exhaustText + '）');
        nearExp.forEach(function (b) {
            out.reasons.push(b.label + ' 剩 ' + b.remainText + '，' + (b.gapDays === 0 ? '今天到期' : (b.gapDays + ' 天后到期（' + b.expiryLabel + '）')));
        });
        if (showExpired) out.reasons.push('已过期 ' + row.expiredText + '（不能再消耗）');

        if (showExhausted) { out.state = expiredOut ? '已过期' : '已耗尽'; out.level = expiredOut ? 'warn' : 'danger'; }
        else if (lastDay) { out.state = '最后一天'; out.level = 'danger'; }
        else if (showExpired) { out.state = '已过期'; out.level = 'warn'; }
        else if (nearExp.length) { out.state = '临期'; out.level = 'warn'; }
        else if (tightish) { out.state = '快耗尽'; out.level = 'warn'; }

        out.hit = !!out.state;
        if (out.state === '已耗尽') {
            out.text = '已于 ' + row.exhaustText + ' 吃完';
        } else if (out.state === '最后一天') {
            out.text = '还剩 ' + row.remainText + '，明天就没了';
        } else if (out.state === '已过期') {
            out.text = expiredOut
                ? ('已于 ' + row.exhaustText + ' 全部过期（损耗 ' + row.expiredText + '），该补货了')
                : ('还剩 ' + row.remainText + '，已过期 ' + row.expiredText);
        } else if (out.state === '临期' && nearExp.length) {
            out.text = '还剩 ' + row.remainText + '，' + nearExp[0].label + ' 剩 ' + nearExp[0].remainText +
                (nearExp[0].gapDays === 0 ? '（今天到期）' : ('（' + nearExp[0].gapDays + ' 天后到期 ' + nearExp[0].expiryLabel + '）'));
        } else if (out.state === '快耗尽') {
            out.text = '还剩 ' + row.remainText + '，' + (row.daysLeft === 0 ? '今天就没了' : (row.daysLeft + ' 天后耗尽（' + row.exhaustText + '）'));
        } else {
            out.text = '';
        }
        return out;
    }

    var API = {
        MONTHS: MONTHS, MONTH_DAYS: MONTH_DAYS, FALLBACK_DAY: FALLBACK_DAY,
        pad: pad, parseKey: parseKey, idxOf: idxOf, keyOfIdx: keyOfIdx,
        labelOfIdx: labelOfIdx, shortOfIdx: shortOfIdx,
        qOf: qOf, qText: qText,
        computeItem: computeItem, normItem: normItem, remindOf: remindOf
    };
    if (typeof window !== 'undefined') window.VowInventoryCore = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
