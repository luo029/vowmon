/* ==========================================================================
   Vowmon Wiki —— 种族招式数据（前台只读）
   --------------------------------------------------------------------------
   数据源：<数据仓库>/game/racial-skills-data.json
     { ranks: [...], nodes: { "domain:元": { move: null, level: null, note: "…" } } }

   取数顺序（与站点其它数据一致，但本文件允许“数据还没落库”）：
     1. 站点 /data 反代 → jsDelivr → raw.githubusercontent
     2. localStorage 上次成功缓存：vowmon:racial-skills:v1 = { ts, data }
     3. 相对路径 ../../datas/game/racial-skills-data.json（file:// / 本地 dev-server）
     4. 全部失败：返回只含「域:元 待定」的空骨架，不抛未捕获异常

   用法：
     RacialSkills.load().then(function (bag) { ... });
     RacialSkills.getNode('family', '猫');       // { move, level, note } | null
     RacialSkills.listForTaxonomy(taxonomy);      // 七层（界…种）逐条
   ========================================================================== */
(function () {
    'use strict';
    if (window.RacialSkills) return;

    var RANKS = ['domain', 'kingdom', 'phylum', 'class', 'order', 'family', 'genus', 'species'];
    var RANK_META = [
        { key: 'domain', label: '域' },
        { key: 'kingdom', label: '界' },
        { key: 'phylum', label: '门' },
        { key: 'class', label: '纲' },
        { key: 'order', label: '目' },
        { key: 'family', label: '科' },
        { key: 'genus', label: '属' },
        { key: 'species', label: '种' }
    ];
    var RANK_LABEL = {};
    RANK_META.forEach(function (r) { RANK_LABEL[r.key] = r.label; });

    var CACHE_KEY = 'vowmon:racial-skills:v1';
    var LOCAL_FILE = '../../datas/game/racial-skills-data.json';
    var REMOTE_FILE = 'game/racial-skills-data.json';

    function blankNode(note) {
        return { move: null, level: null, note: note || '' };
    }
    function skeleton() {
        return {
            ranks: RANKS.slice(),
            nodes: { 'domain:元': blankNode('待定，等同志拍板') }
        };
    }

    function normalizeBag(bag) {
        var src = (bag && typeof bag === 'object' && !Array.isArray(bag)) ? bag : {};
        var out = {
            ranks: Array.isArray(src.ranks) && src.ranks.length ? src.ranks.map(String) : RANKS.slice(),
            nodes: {}
        };
        var nodes = (src.nodes && typeof src.nodes === 'object' && !Array.isArray(src.nodes)) ? src.nodes : {};
        Object.keys(nodes).forEach(function (k) {
            var n = nodes[k];
            if (!n || typeof n !== 'object') return;
            var move = n.move && typeof n.move === 'object' && !Array.isArray(n.move) ? n.move : null;
            out.nodes[k] = {
                move: move ? {
                    name: String(move.name == null ? '' : move.name),
                    type: String(move.type == null ? '' : move.type),
                    category: String(move.category == null ? '' : move.category),
                    power: move.power == null || move.power === '' ? null : Number(move.power),
                    cost: move.cost == null || move.cost === '' ? null : Number(move.cost),
                    desc: String(move.desc == null ? '' : move.desc),
                    effect: String(move.effect == null ? '' : move.effect)
                } : null,
                level: n.level == null || n.level === '' ? null : Number(n.level),
                note: String(n.note == null ? '' : n.note)
            };
        });
        if (!out.nodes['domain:元']) out.nodes['domain:元'] = blankNode('待定，等同志拍板');
        return out;
    }

    function lsGet(key) {
        try { return localStorage.getItem(key); } catch (e) { return null; }
    }
    function lsSet(key, value) {
        try { localStorage.setItem(key, value); return true; } catch (e) { return false; }
    }
    function readCache() {
        var raw = lsGet(CACHE_KEY);
        if (!raw) return null;
        try {
            var obj = JSON.parse(raw);
            if (!obj || !obj.data) return null;
            return { ts: obj.ts || 0, data: normalizeBag(obj.data) };
        } catch (e) { return null; }
    }
    function writeCache(bag) {
        lsSet(CACHE_KEY, JSON.stringify({ ts: Date.now(), data: bag }));
    }

    function bases() {
        var out = [];
        try {
            if (window.VowmonData && typeof VowmonData.bases === 'function') {
                out = VowmonData.bases();
            }
        } catch (e) { out = []; }
        if (!out.length) {
            var cfg = window.VOWMON_SITE_CONFIG || {};
            try {
                var local = JSON.parse(lsGet('vowmon_sync_config') || '{}') || {};
                if (local.dataCdnBase) out.push(String(local.dataCdnBase));
            } catch (e) { /* ignore */ }
            if (cfg.dataCdnBase) out.push(String(cfg.dataCdnBase));
            out.push('https://cdn.jsdelivr.net/gh/luo029/vowmon_data@main');
            out.push('https://raw.githubusercontent.com/luo029/vowmon_data/main');
        }
        var seen = {};
        return out.map(function (b) {
            return String(b || '').trim().replace(/\/+$/, '');
        }).filter(function (b) {
            if (!b || seen[b]) return false;
            seen[b] = true;
            return true;
        });
    }

    function fetchJson(url) {
        var ctrl = null;
        var timer = null;
        var opts = { cache: 'no-store' };
        if (typeof AbortController !== 'undefined') {
            ctrl = new AbortController();
            opts.signal = ctrl.signal;
            timer = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, 6000);
        }
        return fetch(url, opts).then(function (res) {
            if (!res.ok) throw new Error('HTTP ' + res.status);
            return res.json();
        }).finally(function () {
            if (timer) clearTimeout(timer);
        });
    }

    var state = {
        ready: false,
        source: '',
        bag: skeleton()
    };

    function tryRemote() {
        var list = bases();
        var i = 0;
        function next() {
            if (i >= list.length) return Promise.reject(new Error('所有数据源都失败'));
            var base = list[i++];
            return fetchJson(base + '/' + REMOTE_FILE + '?_=' + Date.now()).then(function (bag) {
                if (!bag || typeof bag !== 'object' || !bag.nodes) throw new Error('数据格式不对');
                return { bag: normalizeBag(bag), source: base };
            }).catch(next);
        }
        return next();
    }

    function load(opts) {
        var force = !!(opts && opts.force);
        if (state.ready && !force) return Promise.resolve(state.bag);

        var cached = readCache();
        var chain = tryRemote().catch(function () {
            if (cached && cached.data) return { bag: cached.data, source: 'localStorage' };
            return fetchJson(LOCAL_FILE + '?_=' + Date.now()).then(function (bag) {
                return { bag: normalizeBag(bag), source: 'local-file' };
            });
        }).catch(function () {
            return { bag: skeleton(), source: 'empty' };
        });

        return chain.then(function (res) {
            state.bag = res.bag;
            state.source = res.source;
            state.ready = true;
            if (res.source !== 'empty') writeCache(res.bag);
            return res.bag;
        });
    }

    function getNode(rank, name) {
        var key = String(rank || '') + ':' + String(name || '');
        return state.bag.nodes[key] || null;
    }

    function listForTaxonomy(taxonomy) {
        var tax = (taxonomy && typeof taxonomy === 'object') ? taxonomy : {};
        var out = [];
        RANK_META.forEach(function (r) {
            if (r.key === 'domain') return;   // 域不自动带出
            var name = String(tax[r.key] == null ? '' : tax[r.key]).trim();
            if (!name) return;
            var node = getNode(r.key, name);
            out.push({
                rank: r.key,
                rankLabel: r.label,
                nodeName: name,
                key: r.key + ':' + name,
                node: node,
                move: node && node.move ? node.move : null,
                baseLevel: node && node.level != null ? Number(node.level) : null
            });
        });
        return out;
    }

    window.RacialSkills = {
        RANKS: RANKS,
        RANK_META: RANK_META,
        RANK_LABEL: RANK_LABEL,
        CACHE_KEY: CACHE_KEY,
        REMOTE_FILE: REMOTE_FILE,
        skeleton: skeleton,
        normalizeBag: normalizeBag,
        load: load,
        getNode: getNode,
        listForTaxonomy: listForTaxonomy,
        state: state
    };
})();
