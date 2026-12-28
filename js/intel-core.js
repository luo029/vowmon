/* ==========================================================================
   Vowmon Wiki —— 情报系统 · 纯逻辑层（无 DOM、无网络）
   --------------------------------------------------------------------------
   给「每日备忘录」前台页、年表页、后台情报台共用：
     1. IntelCal   精灵历日期换算（12 个月 × 30 天 = 一年 360 天，开局 2333-03-01）
     2. IntelState 由「对战日期」推导 当天是否交手 / 最近交手（只存事实，状态现算）
     3. IntelMeta  板块档次、兑现状态的展示口径（唯一来源）
     4. IntelUtil  头像回退链、首字母、圆点
   规则（2026-12-27 新口径）：
     · 一次正经对战建立一条私信线；只要对战过就算，不论输赢。
     · 当天和对方对战过 → 当天情报刷新后固定 3 条心声。
     · 不分早/午/晚；多打不叠加，跨天重算。
     · 不再按连续对战日累进；只截当下，只有主角能看。
   ========================================================================== */
(function () {
    'use strict';

    var MONTHS = 12;
    var MONTH_DAYS = 30;

    /* ---------------------------------------------------------------- 日期 */
    function pad(n, w) {
        n = String(Math.abs(Math.floor(Number(n) || 0)));
        while (n.length < (w || 2)) n = '0' + n;
        return n;
    }

    function parse(str) {
        var m = /^(-?\d{1,6})-(\d{1,2})-(\d{1,2})$/.exec(String(str || '').trim());
        if (!m) return null;
        var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
        if (mo < 1 || mo > MONTHS || d < 1 || d > MONTH_DAYS) return null;
        return { y: y, m: mo, d: d };
    }

    function key(o) {
        if (!o) return '';
        return o.y + '-' + pad(o.m) + '-' + pad(o.d);
    }

    /* 转成从 0 开始的绝对日序，用来做加减与比较 */
    function index(str) {
        var o = typeof str === 'string' ? parse(str) : str;
        if (!o) return null;
        return ((o.y * MONTHS) + (o.m - 1)) * MONTH_DAYS + (o.d - 1);
    }

    function fromIndex(n) {
        n = Math.floor(Number(n) || 0);
        var y = Math.floor(n / (MONTHS * MONTH_DAYS));
        var rest = n - y * MONTHS * MONTH_DAYS;
        var m = Math.floor(rest / MONTH_DAYS) + 1;
        var d = rest - (m - 1) * MONTH_DAYS + 1;
        return key({ y: y, m: m, d: d });
    }

    function addDays(str, n) {
        var i = index(str);
        if (i === null) return '';
        return fromIndex(i + Number(n || 0));
    }

    /* b - a：差几天（同一天 0） */
    function diffDays(a, b) {
        var ia = index(a), ib = index(b);
        if (ia === null || ib === null) return null;
        return ib - ia;
    }

    function valid(str) {
        return !!parse(str);
    }

    /* 2333-03-01 -> 「精灵历 2333 年 3 月 1 日」 */
    function label(str, withEra) {
        var o = parse(str);
        if (!o) return String(str || '');
        var body = o.y + ' 年 ' + o.m + ' 月 ' + o.d + ' 日';
        return (withEra === false ? '' : '精灵历 ') + body;
    }

    /* 2333-03-01 / 2333-03-30 -> 「2333年3月」标题 */
    function monthLabel(monthKey) {
        var m = /^(-?\d{1,6})-(\d{1,2})$/.exec(String(monthKey || ''));
        if (!m) return String(monthKey || '');
        return m[1] + ' 年 ' + Number(m[2]) + ' 月';
    }

    /* 2333-03-01 -> 「2333-03」，数据按月分文件用 */
    function monthKey(str) {
        var o = parse(str);
        if (!o) return '';
        return o.y + '-' + pad(o.m);
    }

    /* 月末最后一天 */
    function monthLast(monthKeyStr) {
        var m = /^(-?\d{1,6})-(\d{1,2})$/.exec(String(monthKeyStr || ''));
        if (!m) return '';
        return m[1] + '-' + pad(Number(m[2])) + '-' + pad(MONTH_DAYS);
    }

    /* 该月的 30 个日期 */
    function monthDays(monthKeyStr) {
        var list = [];
        var first = monthKeyStr + '-01';
        for (var i = 0; i < MONTH_DAYS; i++) list.push(addDays(first, i));
        return list;
    }

    var IntelCal = {
        MONTHS: MONTHS,
        MONTH_DAYS: MONTH_DAYS,
        parse: parse,
        key: key,
        index: index,
        fromIndex: fromIndex,
        addDays: addDays,
        diffDays: diffDays,
        valid: valid,
        label: label,
        monthLabel: monthLabel,
        monthKey: monthKey,
        monthLast: monthLast,
        monthDays: monthDays
    };

    /* ---------------------------------------------------------------- 状态 */
    /* 每天固定上限：当天对战过 → 当天情报刷新后固定 3 条心声，多打不叠加 */
    var DAILY_LIMIT = 3;

    function sortedBattle(list) {
        if (!Array.isArray(list)) return [];
        var seen = {}, out = [];
        list.forEach(function (d) {
            if (!valid(d)) return;
            var k = String(d);
            if (seen[k]) return;
            seen[k] = 1;
            out.push(k);
        });
        out.sort(function (a, b) { return index(a) - index(b); });
        return out;
    }

    /* 最近一次对战日期（字符串；给了 upto 就只算这一天及以前的） */
    function lastBattle(source, upto) {
        var arr = sortedBattle(source && source.battle);
        if (!arr.length) return '';
        if (upto && valid(upto)) {
            var k = index(String(upto));
            var out = '';
            for (var i = 0; i < arr.length; i++) if (index(arr[i]) <= k) out = arr[i];
            return out;
        }
        return arr[arr.length - 1];
    }

    /* 指定日期是否和该信源对战过（source.battle 是否包含这一天） */
    function hasBattleOn(source, date) {
        if (!valid(date)) return false;
        var arr = source && source.battle;
        if (!Array.isArray(arr)) return false;
        var k = String(date);
        for (var i = 0; i < arr.length; i++) if (String(arr[i]) === k) return true;
        return false;
    }

    /*
     * status(source, 当前日期) -> { last, diff, online, ever }
     * online（兼容字段名）= 当天是否交手；不分早/午/晚、不累进。
     */
    function status(source, current) {
        var last = lastBattle(source, current);
        if (!last) return { last: '', diff: null, online: false, ever: false };
        var diff = diffDays(last, current);
        if (diff === null) diff = 0;
        return {
            last: last,
            diff: diff,
            online: hasBattleOn(source, current),
            ever: true
        };
    }

    var IntelState = {
        DAILY_LIMIT: DAILY_LIMIT,
        sortedBattle: sortedBattle,
        lastBattle: lastBattle,
        hasBattleOn: hasBattleOn,
        status: status
    };

    /* ----------------------------------------------------------------- 口径 */
    var BOARDS = [
        { key: 'gossip', name: '今日吃瓜', icon: 'fa-comments', hint: '关系、私斗、丑闻' },
        { key: 'contest', name: '每日大赛', icon: 'fa-trophy', hint: '赛制、擂主、黑马' },
        { key: 'resource', name: '宝藏资源', icon: 'fa-gem', hint: '秘境、矿脉、悬赏' },
        { key: 'manual', name: '调教手册', icon: 'fa-book-open', hint: '培育、凝练、禁忌' }
    ];

    var TIERS = [
        { key: 'top', name: '榜首', scope: '全图', note: '世界级' },
        { key: 'blast', name: '大爆', scope: '地区', note: '圈层内' },
        { key: 'hot', name: '热门', scope: '身边', note: '刚起势' }
    ];

    var USED = {
        open: '未用',
        done: '已用',
        void: '已作废'
    };

    var IntelMeta = {
        BOARDS: BOARDS,
        TIERS: TIERS,
        USED: USED,
        board: function (k) {
            for (var i = 0; i < BOARDS.length; i++) if (BOARDS[i].key === k) return BOARDS[i];
            return { key: k, name: k, icon: 'fa-circle' };
        },
        tier: function (k) {
            for (var i = 0; i < TIERS.length; i++) if (TIERS[i].key === k) return TIERS[i];
            return { key: k, name: k, scope: '', note: '' };
        },
        usedLabel: function (v) { return USED[v] || USED.open; }
    };

    /* ------------------------------------------------------------------ 头像 */
    function imgBase() {
        var cfg = window.VOWMON_SITE_CONFIG || {};
        var base = String(cfg.imgCdnBase || '').replace(/\/+$/, '');
        var ver = cfg.imgVer ? ('?v=' + encodeURIComponent(cfg.imgVer)) : '';
        return { base: base, ver: ver };
    }

    function imageUrl(path) {
        if (!path) return '';
        if (/^https?:\/\//.test(path) || path.indexOf('data:') === 0) return path;
        var b = imgBase();
        if (!b.base) return '';
        return b.base + '/' + String(path).replace(/^\/+/, '') + b.ver;
    }

    /*
     * 头像回退链：人物立绘（characters/xxx.png）→ 精灵种族图（vow.image）→ ''
     * vows 传图鉴数组（allVowsData），sources 里精灵用 speciesId 关联。
     */
    function avatarOf(source, vows) {
        if (!source) return '';
        if (source.avatar) return imageUrl(source.avatar);
        if (source.kind === 'vow' && source.speciesId) {
            var list = Array.isArray(vows) ? vows : [];
            for (var i = 0; i < list.length; i++) {
                if (String(list[i].id) === String(source.speciesId)) return imageUrl(list[i].image);
            }
        }
        return '';
    }

    function initial(name) {
        var s = String(name || '').trim();
        if (!s) return '?';
        return s.slice(0, 1);
    }

    /* 名称稳定色（首字母色块的底色） */
    function tint(name) {
        var s = String(name || ''), h = 0;
        for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
        return 'hsl(' + h + ', 46%, 62%)';
    }

    function dots(level) {
        var out = [];
        for (var i = 0; i < 3; i++) out.push(i < level);
        return out;
    }

    var IntelUtil = {
        imageUrl: imageUrl,
        avatarOf: avatarOf,
        initial: initial,
        tint: tint,
        dots: dots
    };

    window.IntelCal = IntelCal;
    window.IntelState = IntelState;
    window.IntelMeta = IntelMeta;
    window.IntelUtil = IntelUtil;
})();
