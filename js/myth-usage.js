/* Vowmon Wiki · 神话原型使用记录解析
   origin 写法示例：
     神话-宙斯
     神话-希腊神话-宙斯
     神话-印度神话-湿婆、毗湿奴
     神话-九尾狐
   只认带「神话 / myth」标记的 origin；宝可梦-怪力 之类不参与。 */
(function () {
    'use strict';

    var MARK = /神话|神話|myth/i;
    var SEP = /[\s\-—–_·:：/|,，、;；]+/;

    function clean(s) {
        return String(s == null ? '' : s)
            .replace(/（[^）]*）/g, ' ')
            .replace(/\([^)]*\)/g, ' ')
            .replace(/【[^】]*】/g, ' ')
            .replace(/[《》「」『』\[\]]/g, ' ')
            .trim()
            .toLowerCase();
    }

    function tail(s) {
        var text = String(s == null ? '' : s);
        var i = text.search(MARK);
        if (i < 0) return '';
        return clean(text.slice(i).replace(MARK, ' '));
    }

    function tokensOf(s) {
        var t = tail(s);
        return t ? t.split(SEP).filter(Boolean) : [];
    }

    function nameHit(token, term) {
        if (!token || !term) return false;
        if (token === term) return true;
        if (term.length >= 2 && token.length > term.length && token.indexOf(term) === 0 && token.length <= term.length + 3) return true;
        return false;
    }

    function text(v) {
        return String(v == null ? '' : v).trim();
    }

    function originOf(p) {
        var origin = text(p.origin || p.prototype || p['原型']);
        if (origin) return origin;
        var fields = p.customFields || p.fields || [];
        if (!Array.isArray(fields)) return '';
        for (var i = 0; i < fields.length; i++) {
            var f = fields[i] || {};
            var label = text(f.label);
            if (/原型|取材|origin|prototype/i.test(label) && text(f.value)) return text(f.value);
        }
        return '';
    }

    function collect(vows, characters) {
        var out = [];
        function add(p, kind) {
            if (!p) return;
            var origin = originOf(p);
            if (!origin || !MARK.test(origin)) return;
            out.push({
                kind: kind,
                id: String(p.id || ''),
                name: String(p.name || p.nickname || p.title || '未命名'),
                origin: origin
            });
        }
        (vows || []).forEach(function (v) { add(v, '精灵'); });
        (characters || []).forEach(function (c) { add(c, '人物'); });
        return out;
    }

    function scan(deities, vows, characters) {
        var list = collect(vows, characters);
        var byDeity = {};
        var byPantheon = {};

        function push(map, key, u) {
            var arr = map[key] || (map[key] = []);
            if (!arr.some(function (x) { return x.kind === u.kind && x.id === u.id; })) arr.push(u);
        }

        (deities || []).forEach(function (d) {
            var n = clean(d.name);
            var en = clean(d.en);
            var pName = clean(d.pantheon).replace(MARK, '');
            var pEn = clean(d.pantheonEn || '');
            list.forEach(function (u) {
                var toks = tokensOf(u.origin);
                var hitName = false;
                var hitPantheon = false;

                if (toks.some(function (t) { return nameHit(t, n) || (en && nameHit(t, en)); })) {
                    hitName = true;
                }
                if (!hitName) {
                    var text = tail(u.origin);
                    if (text && n && n.length >= 2 && text.indexOf(n) !== -1) hitName = true;
                    else if (text && en && en.length >= 3 && text.indexOf(en) !== -1) hitName = true;
                }

                if (toks.some(function (t) { return nameHit(t, pName) || (pEn && nameHit(t, pEn)); })) hitPantheon = true;
                if (!hitPantheon && pName && pName.length >= 2 && tail(u.origin).indexOf(pName) !== -1) hitPantheon = true;

                if (hitName) {
                    push(byDeity, d.id, u);
                    push(byPantheon, d.p, u);
                } else if (hitPantheon) {
                    push(byPantheon, d.p, u);
                }
            });
        });

        return {
            list: list,
            byDeity: byDeity,
            byPantheon: byPantheon,
            usedDeityCount: Object.keys(byDeity).length,
            usedPantheonCount: Object.keys(byPantheon).length
        };
    }

    window.MythUsage = { scan: scan, collect: collect, tokensOf: tokensOf, clean: clean };
})();
