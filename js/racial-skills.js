/* ==========================================================================
   Vowmon Wiki —— 种族招式数据（前台只读）
   --------------------------------------------------------------------------
   VOW-102 口径：种族招式不是另一套数据，就是 skills-data.json 里普通招式
   自己的 racial 归属：
       skills[].racial = [{ rank, kingdom, node, level }, ...]
   一个节点全局只被一条招式占用；一条招式可以挂多个节点。

   节点键：rank:kingdom/node
     - domain:元
     - kingdom:火/火
     - phylum:火/脊索动物
     - family:火/猫
   节点全集由 vow-data.json 的 25 只精灵 taxonomy 生成；当前为 55 条。

   本文件不再读取 racial-skills-data.json，也不再使用它的 localStorage 缓存。
   数据缺失 / 网络失败时返回空骨架，不抛未捕获异常。

   用法：
     RacialSkills.load().then(function (bag) { ... });
     RacialSkills.getNode('family', '火', '猫');   // { move, level } | null
     RacialSkills.listForTaxonomy(taxonomy);        // 界…种逐条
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

    function rankIndex(rank) {
        var i = RANKS.indexOf(String(rank || ''));
        return i < 0 ? 99 : i;
    }

    function numOrNull(v) {
        if (v === null || v === undefined || String(v).trim() === '') return null;
        var n = Number(v);
        return isFinite(n) ? n : null;
    }

    function nodeKey(rank, kingdom, node) {
        rank = String(rank || '').trim();
        kingdom = String(kingdom || '').trim();
        node = String(node || '').trim();
        if (rank === 'domain') return 'domain:元';
        if (rank === 'kingdom') {
            var k = node || kingdom;
            return 'kingdom:' + k + '/' + k;
        }
        return rank + ':' + kingdom + '/' + node;
    }

    function parseKey(key) {
        var raw = String(key || '');
        if (raw === 'domain:元') return { rank: 'domain', kingdom: '元', node: '元' };
        var i = raw.indexOf(':');
        if (i < 0) return null;
        var rank = raw.slice(0, i);
        var rest = raw.slice(i + 1);
        var j = rest.indexOf('/');
        var kingdom = j < 0 ? '' : rest.slice(0, j);
        var node = j < 0 ? rest : rest.slice(j + 1);
        if (rank === 'kingdom') kingdom = node;
        return { rank: rank, kingdom: kingdom, node: node };
    }

    function blankNode(rank, kingdom, node, key) {
        return {
            key: key || nodeKey(rank, kingdom, node),
            rank: String(rank || ''),
            rankLabel: RANK_LABEL[rank] || rank,
            kingdom: String(kingdom || ''),
            node: String(node || ''),
            move: null,
            level: null
        };
    }

    function addNode(nodes, rank, kingdom, node) {
        var key = nodeKey(rank, kingdom, node);
        if (!nodes[key]) nodes[key] = blankNode(rank, kingdom, node, key);
        return nodes[key];
    }

    /* 由 taxonomy 生成节点全集，再把 skills[].racial 挂到对应节点上 */
    function buildNodes(skills, vows) {
        var nodes = {};
        addNode(nodes, 'domain', '元', '元');

        (Array.isArray(vows) ? vows : []).forEach(function (v) {
            var t = (v && v.taxonomy) || {};
            var kingdom = String(t.kingdom == null ? '' : t.kingdom).trim();
            RANK_META.forEach(function (r) {
                if (r.key === 'domain') return;
                var name = String(t[r.key] == null ? '' : t[r.key]).trim();
                if (!name) return;
                if (r.key === 'kingdom') kingdom = name;
                addNode(nodes, r.key, kingdom, name);
            });
        });

        (Array.isArray(skills) ? skills : []).forEach(function (skill) {
            if (!skill || typeof skill !== 'object') return;
            var racial = Array.isArray(skill.racial) ? skill.racial : [];
            racial.forEach(function (entry) {
                if (!entry || typeof entry !== 'object') return;
                var rank = String(entry.rank || '').trim();
                var node = String(entry.node || '').trim();
                if (!rank || !node) return;
                var kingdom = String(entry.kingdom || (rank === 'kingdom' ? node : '') || (rank === 'domain' ? '元' : '')).trim();
                var item = addNode(nodes, rank, kingdom, node);
                /* 节点唯一：已有招式时不覆盖，后台会负责改挂 */
                if (!item.move) {
                    item.move = skill;
                    item.level = numOrNull(entry.level);
                }
            });
        });

        return {
            ranks: RANKS.slice(),
            nodes: nodes,
            skills: Array.isArray(skills) ? skills : [],
            vows: Array.isArray(vows) ? vows : []
        };
    }

    function listNodes(nodes) {
        var src = (nodes && typeof nodes === 'object') ? nodes : {};
        return Object.keys(src).map(function (k) { return src[k]; }).filter(Boolean).sort(function (a, b) {
            var d = rankIndex(a.rank) - rankIndex(b.rank);
            if (d) return d;
            d = String(a.kingdom || '').localeCompare(String(b.kingdom || ''), 'zh-Hans-CN');
            if (d) return d;
            return String(a.node || '').localeCompare(String(b.node || ''), 'zh-Hans-CN');
        });
    }

    function readGlobals() {
        return {
            skills: Array.isArray(window.allSkillsData) ? window.allSkillsData : [],
            vows: Array.isArray(window.allVowsData) ? window.allVowsData : []
        };
    }

    function loadFromGlobals(force) {
        if (window.VowmonData && typeof window.VowmonData.ready === 'function') {
            var p;
            if (force && typeof window.VowmonData.reload === 'function') {
                p = window.VowmonData.reload(['vows', 'skills']);
            } else if (!force && typeof window.VowmonData.softReady === 'function') {
                /* 种族组是可选增强数据：失败时返回空骨架，不要弹整页「数据加载失败」 */
                p = window.VowmonData.softReady(['vows', 'skills']);
            } else {
                p = window.VowmonData.ready(['vows', 'skills']);
            }
            return p.then(readGlobals, readGlobals);
        }
        return Promise.resolve(readGlobals());
    }

    var state = {
        ready: false,
        source: '',
        bag: buildNodes([], [])
    };

    function load(opts) {
        var force = !!(opts && opts.force);
        if (state.ready && !force) return Promise.resolve(state.bag);
        return loadFromGlobals(force).then(function (data) {
            var bag = buildNodes(data.skills, data.vows);
            state.bag = bag;
            state.source = 'skills-data.json + vow-data.json';
            state.ready = true;
            return bag;
        }).catch(function () {
            var bag = buildNodes([], []);
            state.bag = bag;
            state.source = 'empty';
            state.ready = true;
            return bag;
        });
    }

    function getNode(rank, kingdom, name) {
        /* 兼容旧的两参调用：domain / kingdom 能直接还原；其它阶按 rank+node 找唯一项 */
        if (arguments.length === 2) {
            name = kingdom;
            kingdom = rank === 'kingdom' ? name : (rank === 'domain' ? '元' : '');
        }
        var key = nodeKey(rank, kingdom, name);
        var node = state.bag.nodes[key];
        if (!node && arguments.length === 2) {
            var found = listNodes(state.bag.nodes).filter(function (n) {
                return n.rank === rank && n.node === name;
            });
            if (found.length === 1) node = found[0];
        }
        return node ? { move: node.move, level: node.level } : null;
    }

    function listForTaxonomy(taxonomy) {
        var tax = (taxonomy && typeof taxonomy === 'object') ? taxonomy : {};
        var kingdom = String(tax.kingdom == null ? '' : tax.kingdom).trim();
        var out = [];
        RANK_META.forEach(function (r) {
            if (r.key === 'domain') return;   // 域不自动带出
            var name = String(tax[r.key] == null ? '' : tax[r.key]).trim();
            if (!name) return;
            var key = nodeKey(r.key, kingdom, name);
            var node = state.bag.nodes[key] || null;
            out.push({
                rank: r.key,
                rankLabel: r.label,
                kingdom: kingdom,
                nodeName: name,
                key: key,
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
        skeleton: function () { return buildNodes([], []); },
        buildNodes: buildNodes,
        listNodes: listNodes,
        nodeKey: nodeKey,
        parseKey: parseKey,
        load: load,
        getNode: getNode,
        listForTaxonomy: listForTaxonomy,
        state: state
    };
})();
