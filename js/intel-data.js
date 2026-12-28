/* ==========================================================================
   Vowmon Wiki —— 情报系统 · 取数层
   --------------------------------------------------------------------------
   数据都在 vowmon_data 仓库（站点不存数据）：
     intel/story.json              { story: { start, current, contracted } }
     intel/sources.json            { sources: [ { id, name, kind, avatar, speciesId, battle[], muted } ] }
     intel/boards/2333-03.json     { month, days: { '2333-03-01': { gossip:{top,blast,hot}, ... } } }
     intel/dm/2333-03.json         { month, days: { '2333-03-01': [ { from, text } ] } }
                                   （旧记录可能遗留 slot 字段，读取时忽略，不再传给显示层）

   取数顺序：本机草稿（预览）→ 本站 /data 反代 → jsDelivr → raw.githubusercontent。
   story / sources 由 data-loader 统一加载（key: intelStory / intelSources）；
   按月文件体积小，这里按需单独取，不进全局 loader，避免每页都拖。
   ========================================================================== */
(function () {
    'use strict';

    var CACHE = {};
    var PREVIEW_KEY = 'vowmon_intel_draft';

    function bases() {
        var cfg = window.VOWMON_SITE_CONFIG || {};
        var out = [];
        if (cfg.dataCdnBase) out.push(String(cfg.dataCdnBase).replace(/\/+$/, ''));
        out.push('https://cdn.jsdelivr.net/gh/luo029/vowmon_data@main');
        out.push('https://raw.githubusercontent.com/luo029/vowmon_data/main');
        return out.filter(function (v, i, arr) { return arr.indexOf(v) === i; });
    }

    function previewOn() {
        try {
            return /(?:^|[?&])preview=1(?:&|$)/.test(location.search);
        } catch (e) { return false; }
    }

    function draft() {
        try {
            var raw = localStorage.getItem(PREVIEW_KEY);
            return raw ? JSON.parse(raw) : null;
        } catch (e) { return null; }
    }

    function fetchJson(name) {
        if (CACHE[name]) return Promise.resolve(CACHE[name]);
        var list = bases();
        var i = 0;
        function next() {
            if (i >= list.length) return Promise.resolve(null);
            var url = list[i++] + '/' + name;
            return fetch(url, { cache: 'no-cache' }).then(function (res) {
                if (!res.ok) throw new Error('HTTP ' + res.status);
                return res.json();
            }).then(function (json) {
                CACHE[name] = json;
                return json;
            }).catch(function () { return next(); });
        }
        return next();
    }

    /* 月份辅助：'2333-03' -> 目录内的月份文件 */
    function boardsFile(month) { return 'intel/boards/' + month + '.json'; }
    function dmFile(month) { return 'intel/dm/' + month + '.json'; }

    function emptyMonth(month) { return { month: month, days: {} }; }

    function monthData(month) {
        var key = 'M:' + month;
        if (CACHE[key]) return Promise.resolve(CACHE[key]);
        var d = draft();
        if (previewOn() && d && d.months && d.months[month]) {
            var got = {
                boards: d.months[month].boards || emptyMonth(month),
                dm: d.months[month].dm || emptyMonth(month)
            };
            CACHE[key] = got;
            return Promise.resolve(got);
        }
        return Promise.all([fetchJson(boardsFile(month)), fetchJson(dmFile(month))]).then(function (arr) {
            var got = {
                boards: arr[0] || emptyMonth(month),
                dm: arr[1] || emptyMonth(month)
            };
            CACHE[key] = got;
            return got;
        });
    }

    function boardsOf(monthPack, date) {
        if (!monthPack || !monthPack.boards || !monthPack.boards.days) return null;
        return monthPack.boards.days[date] || null;
    }

    function dmsOf(monthPack, date) {
        if (!monthPack || !monthPack.dm || !monthPack.dm.days) return [];
        var list = monthPack.dm.days[date];
        return Array.isArray(list) ? list : [];
    }

    /* 把「最近一段时间的私信」按人聚合：只取指定月份集合；旧数据遗留的 slot 字段忽略 */
    function messagesBySource(monthPacks, sources, uptoDate) {
        var out = {};
        (sources || []).forEach(function (s) { out[s.id] = []; });
        monthPacks.forEach(function (pack) {
            var days = (pack && pack.dm && pack.dm.days) || {};
            Object.keys(days).forEach(function (date) {
                if (uptoDate && IntelCal.diffDays(date, uptoDate) < 0) return;
                var list = days[date] || [];
                list.forEach(function (m) {
                    if (!out[m.from]) out[m.from] = [];
                    out[m.from].push({ date: date, text: m.text || '' });
                });
            });
        });
        Object.keys(out).forEach(function (id) {
            out[id].sort(function (a, b) {
                return IntelCal.index(a.date) - IntelCal.index(b.date);
            });
        });
        return out;
    }

    /* 最近有板块数据的日期（往回找，最多找 limit 天） */
    function nearestDay(monthPacks, from, limit) {
        var n = limit || 40;
        for (var i = 0; i < n; i++) {
            var d = IntelCal.addDays(from, -i);
            for (var j = 0; j < monthPacks.length; j++) {
                if (monthPacks[j] && monthPacks[j].boards && monthPacks[j].boards.days && monthPacks[j].boards.days[d]) return d;
            }
        }
        return '';
    }

    window.IntelData = {
        PREVIEW_KEY: PREVIEW_KEY,
        previewOn: previewOn,
        draft: draft,
        fetchJson: fetchJson,
        monthData: monthData,
        boardsOf: boardsOf,
        dmsOf: dmsOf,
        messagesBySource: messagesBySource,
        nearestDay: nearestDay,
        emptyMonth: emptyMonth
    };
})();
