/**
 * 招式 learners / stoneLearners 统一解析器（前台 + 后台共用）
 *
 * 历史上有三种写法，一律归一成图鉴编号字符串：
 *   "909"              -> "909"（编号）
 *   "泥坯蜥"            -> 查 vow-data 得 "909"（旧的名字写法）
 *   { id: "909", ... } -> "909"（灵感库对象写法）
 *
 * 解析只认精灵库：编号在库里不存在、名字查不到，一律算失败。
 * 失败的项不进入结果，但会带下标返回，由调用方用 logSkill() 打到控制台，
 * 不许静默忽略（格式：第 N 条招式的第 M 项无法解析）。
 */
(function (global) {
    'use strict';

    const NUMERIC = /^\d+$/;
    const ok = (ids) => ({ ids: ids, error: null });
    const fail = (error) => ({ ids: [], error: error });

    function str(v) {
        return String(v == null ? '' : v).trim();
    }

    /** 建索引：编号精确 / 编号数字 / 名字（同名多形态 -> 多个编号） */
    function createIndex(vows) {
        const index = { byId: new Map(), byNum: new Map(), byName: new Map(), list: [] };
        (Array.isArray(vows) ? vows : []).forEach((vow) => {
            const id = str(vow && vow.id);
            if (!id) return;
            index.byId.set(id, vow);
            index.list.push(vow);
            const num = parseInt(id.replace(/^0+(?=\d)/, ''), 10);
            if (!isNaN(num)) index.byNum.set(String(num), id);
            const name = str(vow && vow.name);
            if (!name) return;
            if (!index.byName.has(name)) index.byName.set(name, []);
            const bucket = index.byName.get(name);
            if (bucket.indexOf(id) === -1) bucket.push(id);
        });
        return index;
    }

    function resolveToken(token, index) {
        if (!token) return fail('空值');
        if (index.byId.has(token)) return ok([token]);
        if (NUMERIC.test(token)) {
            const canonical = index.byNum.get(String(parseInt(token, 10)));
            if (canonical) return ok([canonical]);
            return fail('编号 ' + token + ' 在精灵库不存在');
        }
        const ids = index.byName.get(token);
        if (ids && ids.length) return ok(ids.slice());
        return fail('名字「' + token + '」在精灵库找不到');
    }

    /** 单项：编号 / 名字 / {id} -> { ids, error } */
    function resolveOne(value, index) {
        if (value == null) return fail('空值');
        if (typeof value === 'object') {
            const id = str(value.id);
            if (!id) return fail('对象缺少 id');
            return resolveToken(id, index);
        }
        return resolveToken(str(value), index);
    }

    /** 数组：保留顺序、按编号去重；返回失败项的下标 */
    function resolveList(list, index) {
        const ids = [];
        const errors = [];
        if (!Array.isArray(list)) return { ids: ids, errors: errors };
        list.forEach((value, i) => {
            const r = resolveOne(value, index);
            if (r.error) {
                errors.push({ index: i, value: value, error: r.error });
                return;
            }
            r.ids.forEach((id) => { if (ids.indexOf(id) === -1) ids.push(id); });
        });
        return { ids: ids, errors: errors };
    }

    function entityLabel(item, ordinal, label) {
        const id = str(item && item.id);
        const name = str(item && item.name);
        return '第 ' + ordinal + ' 条' + label + (id || name ? '（' + [id, name].filter(Boolean).join(' ') + '）' : '');
    }

    /**
     * 解析一条记录的两组拥有者，并在控制台逐项报失败。
     * 招式用 learners / stoneLearners，天禀用 pokemons / hiddenPokemons，规则完全一致。
     */
    function resolveFields(item, index, ordinal, label, selfField, stoneField) {
        const selfRes = resolveList(item && item[selfField], index);
        const stoneRes = resolveList(item && item[stoneField], index);
        const errors = [];
        selfRes.errors.forEach((e) => errors.push(Object.assign({ field: selfField }, e)));
        stoneRes.errors.forEach((e) => errors.push(Object.assign({ field: stoneField }, e)));
        errors.forEach((e) => {
            console.warn('[VowLearner] ' + entityLabel(item, ordinal, label) + ' 的 ' + e.field + ' 第 ' + (e.index + 1) + ' 项无法解析：' + e.error + '，已丢弃');
        });
        return { self: selfRes.ids, stone: stoneRes.ids, errors: errors };
    }

    /** 招式：learners / stoneLearners */
    function resolveSkill(skill, index, ordinal) {
        return resolveFields(skill, index, ordinal, '招式', 'learners', 'stoneLearners');
    }

    /** 天禀：pokemons / hiddenPokemons */
    function resolveTrait(trait, index, ordinal) {
        return resolveFields(trait, index, ordinal, '天禀', 'pokemons', 'hiddenPokemons');
    }

    function nameOf(id, index) {
        const vow = index.byId.get(str(id));
        return vow ? str(vow.name) : '';
    }

    function vowOf(id, index) {
        return index.byId.get(str(id)) || null;
    }

    global.VowLearner = {
        createIndex: createIndex,
        resolveOne: resolveOne,
        resolveList: resolveList,
        resolveSkill: resolveSkill,
        resolveTrait: resolveTrait,
        nameOf: nameOf,
        vowOf: vowOf
    };
})(window);
