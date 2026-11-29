/* Vowmon Wiki · 神话原型库 · 印度神系补全 2：耆那教二十四祖师收尾 */
(function () {
    'use strict';

    var D = [
        ['jain', 'aranatha', '阿拉那陀', 'Aranatha', '祖', '耆那教、第十八祖师、远', '远印', '耆那教第十八祖师，名意为“远”。', '远印开阵，祖师成光。', '光/超能'],
        ['jain', 'naminatha', '纳弥那陀', 'Naminatha', '祖', '耆那教、第二十一祖师、礼', '礼印', '耆那教第二十一祖师，名意为“礼敬”。', '礼印定众，祖师成阵。', '光/钢']
    ];

    var map = {};
    MYTH_DATA.pantheons.forEach(function (p) { map[p.id] = p; });
    D.forEach(function (r, i) {
        var p = map[r[0]];
        if (!p) return;
        MYTH_DATA.deities.push({
            p: p.id, id: 'in3-' + r[0] + '-' + r[1], name: r[2], en: r[3], glyph: r[4],
            domains: r[5].split('、'), symbol: r[6], note: r[7], seed: r[8],
            types: r[9].split('/'), pantheon: p.name, region: p.region,
            source: p.source, idx: i + 960000
        });
    });
})();
