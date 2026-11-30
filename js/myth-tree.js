(async function () {
    'use strict';

    var DATA;
    try {
        DATA = window.MythData ? await window.MythData.load() : window.MYTH_DATA;
    } catch (e) {
        DATA = window.MYTH_DATA;
    }
    DATA = DATA || { regions: [], pantheons: [], deities: [] };
    var TIERS = window.MYTH_TREE_TIERS || [];
    var RANKS = window.MYTH_TREE_RANKS || {};
    var LORE = window.MYTH_TREE_LORE || {};

    function rankOf(d) {
        if (RANKS[d.id]) return RANKS[d.id];
        var text = (d.domains || []).join('、');
        if (/原初|创世|混沌|太初|造物|宇宙蛋|最初|无始|原水/.test(text)) return 1;
        if (/冥|死亡|亡者|死神|地狱|阴间|阎|墓|轮回|判官/.test(text)) return 5;
        if (/至高|王权|众神|主神|天帝|天父|神王/.test(text)) return 2;
        if (/妖|鬼|狐|精怪|异兽|魔|巨兽|怪物|幽灵/.test(text)) return 7;
        if (/英雄|半神|始祖|祖先|史诗/.test(text)) return 6;
        if (/太阳|月亮|星辰|天空|雷|风暴|雨|海|河|大地|山|火|风|冰|自然|丰产|植物|森林|潮|水|光/.test(text)) return 3;
        return 4;
    }

    if (!window.Vue) {
        document.getElementById('treeApp').innerHTML = '<div class="tree-empty">Vue 加载失败，请刷新页面。</div>';
        return;
    }

    var app = Vue.createApp({
        data: function () {
            var params = new URLSearchParams(location.search);
            var first = params.get('p');
            if (!DATA.pantheons.some(function (p) { return p.id === first; })) first = 'greek';
            return {
                pantheonId: first,
                q: ''
            };
        },
        computed: {
            pantheons: function () { return DATA.pantheons; },
            pantheonOptions: function () {
                return DATA.pantheons.map(function (p) {
                    var n = DATA.deities.filter(function (d) { return d.p === p.id; }).length;
                    return { value: p.id, label: p.name, hint: n + ' 条' };
                });
            },
            totalDeities: function () { return DATA.deities.length; },
            current: function () {
                var self = this;
                return DATA.pantheons.find(function (p) { return p.id === self.pantheonId; }) || DATA.pantheons[0];
            },
            currentIndex: function () { return DATA.pantheons.indexOf(this.current); },
            lore: function () {
                var p = this.current;
                var custom = LORE[p.id];
                if (custom) return custom;
                var all = this.allRanked;
                var top = all.find(function (d) { return d.tier === 2; }) || all[0];
                return {
                    creation: p.blurb,
                    supreme: top ? top.name : '未标出',
                    structure: '按神职与叙事层级自动排列'
                };
            },
            allRanked: function () {
                var self = this;
                return DATA.deities
                    .filter(function (d) { return d.p === self.pantheonId; })
                    .map(function (d) { return Object.assign({}, d, { tier: rankOf(d) }); });
            },
            filtered: function () {
                var q = this.q.trim().toLowerCase();
                if (!q) return this.allRanked;
                return this.allRanked.filter(function (d) {
                    return [d.name, d.en, d.domains.join('、'), d.note, d.symbol].join(' ').toLowerCase().indexOf(q) >= 0;
                });
            },
            groups: function () {
                var self = this;
                return TIERS.map(function (t) {
                    return {
                        n: t.n, key: t.key, name: t.name, hint: t.hint,
                        items: self.filtered.filter(function (d) { return d.tier === t.n; }).sort(function (a, b) { return a.idx - b.idx; })
                    };
                });
            },
            totals: function () {
                var self = this;
                var out = {};
                this.allRanked.forEach(function (d) { out[d.tier] = (out[d.tier] || 0) + 1; });
                return out;
            },
            hasResult: function () { return this.filtered.length > 0; }
        },
        methods: {
            go: function (step) {
                var n = this.pantheons.length;
                var i = (this.currentIndex + step + n) % n;
                this.pantheonId = this.pantheons[i].id;
                this.q = '';
                this.syncUrl();
            },
            syncUrl: function () {
                try {
                    var u = new URL(location.href);
                    u.searchParams.set('p', this.pantheonId);
                    history.replaceState(null, '', u.pathname + '?' + u.searchParams.toString());
                } catch (e) { /* ignore */ }
            },
            onSelect: function () { this.q = ''; this.syncUrl(); },
            scrollTo: function (n) {
                var el = document.getElementById('tier-' + n);
                if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        },
        mounted: function () {
            var self = this;
            this.$watch('pantheonId', function () { self.syncUrl(); });
        }
    });
    if (window.VowSelect) app.component('vow-select', window.VowSelect);
    app.mount('#treeApp');
})();
