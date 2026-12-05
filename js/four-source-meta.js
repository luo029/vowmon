/* 四源公共元数据：来源、原生属性名称/配色/图标。
   技能库、特性库共用；属性不强行套用宝可梦十八系。 */
(function () {
    'use strict';

    var SOURCE_META = {
        pk: { key: 'pk', label: '宝可梦', short: 'PK', color: '#d48a0b', order: 0 },
        rk: { key: 'rk', label: '洛克王国', short: 'RK', color: '#3b82f6', order: 1 },
        aq: { key: 'aq', label: '奥奇传说', short: 'AQ', color: '#8b5cf6', order: 2 },
        se: { key: 'se', label: '赛尔号', short: 'SE', color: '#0ea5e9', order: 3 },
        pw: { key: 'pw', label: '幻兽帕鲁', short: 'PW', color: '#0f9d8a', order: 4 }
    };

    /* 洛克王国原生属性名（技能数据里的「一般/地面/飞行/超能力/钢/格斗/妖精/幽灵」是抓取时的宝可梦译名，这里换回游戏叫法）。 */
    var RK_ALIAS = {
        '一般': '普通', '地面': '地', '飞行': '翼', '超能力': '幻', '钢': '机械',
        '格斗': '武', '妖精': '萌', '幽灵': '幽', 'Light': '光'
    };
    var RK_TYPES = {
        '普通': { color: '#A8A878', icon: 'fa-solid fa-star' },
        '草': { color: '#78C850', icon: 'fa-solid fa-leaf' },
        '火': { color: '#F08030', icon: 'fa-solid fa-fire' },
        '水': { color: '#6890F0', icon: 'fa-solid fa-droplet' },
        '光': { color: '#F8D030', icon: 'fa-solid fa-sun' },
        '幽': { color: '#705898', icon: 'fa-solid fa-ghost' },
        '翼': { color: '#A890F0', icon: 'fa-solid fa-feather' },
        '地': { color: '#E0C068', icon: 'fa-solid fa-mountain-sun' },
        '恶': { color: '#705848', icon: 'fa-solid fa-moon' },
        '虫': { color: '#A8B820', icon: 'fa-solid fa-bug' },
        '毒': { color: '#A040A0', icon: 'fa-solid fa-skull-crossbones' },
        '电': { color: '#F8D030', icon: 'fa-solid fa-bolt' },
        '萌': { color: '#EE99AC', icon: 'fa-solid fa-heart' },
        '幻': { color: '#A890F0', icon: 'fa-solid fa-eye' },
        '冰': { color: '#98D8D8', icon: 'fa-solid fa-snowflake' },
        '机械': { color: '#B8B8D0', icon: 'fa-solid fa-gear' },
        '武': { color: '#C03028', icon: 'fa-solid fa-hand-fist' },
        '龙': { color: '#7038F8', icon: 'fa-solid fa-dragon' }
    };

    /* 幻兽帕鲁九属性：显示帕鲁原生名称，颜色/图标复用现有属性表，不新造色。 */
    var PW_TYPE_ALIAS = { '无': '一般', '地': '地面', '雷': '电', '暗': '恶' };
    function pwType(raw) {
        var text = String(raw || '').trim().replace(/属性$/, '').trim();
        if (!text) return [];
        var out = [];
        text.split(/[\/、,，·\s]+/).filter(Boolean).forEach(function (part) {
            var alias = PW_TYPE_ALIAS[part] || part;
            var list = pkType(alias);
            if (list.length) list[0].text = part;
            out = out.concat(list);
        });
        return out;
    }

    /* 赛尔号原生属性原子。复合属性（光飞行系、战斗地面系）会拆成多个原生属性胶囊。 */
    var SE_TYPES = {
        '普通': { color: '#9AA0A6', icon: 'fa-solid fa-star' },
        '冰': { color: '#67C7D6', icon: 'fa-solid fa-snowflake' },
        '光': { color: '#D9B23A', icon: 'fa-solid fa-sun' },
        '战斗': { color: '#C0453A', icon: 'fa-solid fa-hand-fist' },
        '机械': { color: '#8D96A3', icon: 'fa-solid fa-gear' },
        '地面': { color: '#B58A56', icon: 'fa-solid fa-mountain-sun' },
        '超能': { color: '#D96AA0', icon: 'fa-solid fa-eye' },
        '草': { color: '#58A94A', icon: 'fa-solid fa-leaf' },
        '飞行': { color: '#9B7EDE', icon: 'fa-solid fa-feather' },
        '暗影': { color: '#6C4A7E', icon: 'fa-solid fa-moon' },
        '水': { color: '#3D8FD3', icon: 'fa-solid fa-droplet' },
        '火': { color: '#E5533D', icon: 'fa-solid fa-fire' },
        '远古': { color: '#7A6A4F', icon: 'fa-solid fa-hourglass-half' },
        '神秘': { color: '#7E5AA6', icon: 'fa-solid fa-wand-magic-sparkles' },
        '次元': { color: '#5B6ED6', icon: 'fa-solid fa-cube' },
        '电': { color: '#E8C21A', icon: 'fa-solid fa-bolt' },
        '自然': { color: '#6AAE72', icon: 'fa-solid fa-seedling' },
        '龙': { color: '#6C4CE0', icon: 'fa-solid fa-dragon' },
        '邪灵': { color: '#7B3A5E', icon: 'fa-solid fa-skull' },
        '圣灵': { color: '#D8C26A', icon: 'fa-solid fa-dove' },
        '王': { color: '#B8863B', icon: 'fa-solid fa-crown' },
        '虫': { color: '#A3B23A', icon: 'fa-solid fa-bug' },
        '混沌': { color: '#4B4B5B', icon: 'fa-solid fa-hurricane' },
        '轮回': { color: '#7A5E9E', icon: 'fa-solid fa-rotate' },
        '虚空': { color: '#5E6B8A', icon: 'fa-solid fa-circle-notch' },
        '神灵': { color: '#D8B25E', icon: 'fa-solid fa-gem' }
    };
    var SE_KEYS = Object.keys(SE_TYPES).sort(function (a, b) { return b.length - a.length; });

    function hashColor(text) {
        var h = 0;
        for (var i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 360;
        return 'hsl(' + h + ', 42%, 48%)';
    }

    function pkType(raw) {
        var text = String(raw || '').trim();
        if (!text) return [];
        if (text === 'shadow') return [{ text: 'shadow', color: '#4b5563', icon: 'fa-solid fa-moon' }];
        var typeList = (typeof typeData !== 'undefined' && Array.isArray(typeData)) ? typeData : [];
        var hit = typeList.find(function (t) { return t.name === text; }) || null;
        return [{ text: text, color: hit ? hit.color : hashColor(text), icon: hit ? hit.icon : 'fa-solid fa-wand-magic-sparkles' }];
    }

    function rkType(raw, iconUrl) {
        var text = String(raw || '').trim();
        if (!text) return [];
        var native = RK_ALIAS[text] || text;
        var meta = RK_TYPES[native] || { color: hashColor(native), icon: 'fa-solid fa-circle' };
        return [{ text: native, color: meta.color, icon: meta.icon, image: iconUrl || '' }];
    }

    function seType(raw) {
        var text = String(raw || '').trim().replace(/系$/, '');
        if (!text || text === '--') return [];
        var out = [], rest = text;
        while (rest) {
            var hit = null;
            for (var i = 0; i < SE_KEYS.length; i++) {
                if (rest.indexOf(SE_KEYS[i]) === 0) { hit = SE_KEYS[i]; break; }
            }
            if (!hit) {
                out.push({ text: rest, color: hashColor(rest), icon: 'fa-solid fa-circle' });
                break;
            }
            var meta = SE_TYPES[hit];
            out.push({ text: hit, color: meta.color, icon: meta.icon });
            rest = rest.slice(hit.length);
        }
        return out;
    }

    /* 给一条技能/特性算原生属性胶囊。奥奇技能数据只有「普通技/超杀技」，没有元素属性，返回空数组。 */
    function attrs(src, raw, iconUrl) {
        if (Array.isArray(raw)) {
            return raw.reduce(function (out, item) {
                return out.concat(attrs(src, item, iconUrl));
            }, []);
        }
        if (src === 'rk') return rkType(raw, iconUrl);
        if (src === 'se') return seType(raw);
        if (src === 'pk') return pkType(raw);
        if (src === 'pw') return pwType(raw);
        return [];
    }

    function nativeText(src, raw) {
        var list = attrs(src, raw);
        return list.map(function (a) { return a.text; }).join(' · ');
    }

    window.VowmonFourSource = {
        SOURCE_META: SOURCE_META,
        attrs: attrs,
        nativeText: nativeText,
        splitSeer: seType,
        hashColor: hashColor
    };
})();
