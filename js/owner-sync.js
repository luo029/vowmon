/* ==========================================================================
   VOW-190 御兽精灵「主人 ownerId」⇄ 御兽人物「持有精灵 vowIds」双向同步（纯逻辑，无 DOM / 无 Vue 依赖）

   数据：
     book/individuals-data.json —— individuals[].ownerId  （这只精灵归谁：人物 id，空 = 无主）
     book/characters-data.json  —— characters[].vowIds    （这个人物持有哪些精灵：个体 id 数组）

   规则（两边保存时各调一个入口，改完由页面决定写不写镜像 / 标不标脏）：
     applyOwnerChange(characters, indId, prevOwnerId, newOwnerId)
       精灵侧：主人变了 → 从旧主人 vowIds 移除该精灵；给新主人 vowIds 去重加入。返回 { changed, charIds }
     applyVowIdsChange(individuals, characters, charId, prevVowIds, newVowIds)
       人物侧：多选 / 取消 → 新增的个体 ownerId = 当前人物（若原本有别的旧主人，从旧主人 vowIds 移除）；
       移出的个体仅当 ownerId 仍等于当前人物才清空。返回 { changed, indIds, charIds }
       —— changed 指 individuals 有被改动（页面据此写「御兽精灵」镜像）
       —— charIds 指被动移除过的其他人物（characters 由人物页自己 saveLocal）
     clearOwnerOfCharacter(individuals, charId)
       删除人物：ownerId === charId 的个体全部清空。返回 { changed, indIds }
     removeIndividualFromCharacters(characters, indId)
       删除精灵：所有人物 vowIds 中移除该个体。返回 { changed, charIds }
     backfillVowIds(characters, individuals)
       显式回填工具（不自动调用）：按 ownerId → 对应人物 vowIds 去重补上。返回 { changed, charIds, missing }

   约定：所有 id 统一按字符串比较（null / undefined → ''）；人物对象优先读 vowIds，旧字段 petIds 兜底；
   找不到对应人物 / 个体（悬空 id）时跳过该边，不新建、不抛错。
   ========================================================================== */
(function (root, factory) {
    var api = factory();
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (root) root.OwnerSync = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
    'use strict';

    function sid(v) { return String(v == null ? '' : v).trim(); }

    function idList(list) {
        var out = [];
        if (!Array.isArray(list)) return out;
        for (var i = 0; i < list.length; i++) {
            var s = sid(list[i]);
            if (s) out.push(s);
        }
        return out;
    }

    /* 人物持有的精灵 id 列表：优先 vowIds，旧字段 petIds 兜底 */
    function readVowIds(c) {
        if (!c) return [];
        if (Array.isArray(c.vowIds)) return idList(c.vowIds);
        if (Array.isArray(c.petIds)) return idList(c.petIds);
        return [];
    }

    function findById(list, id) {
        var s = sid(id);
        if (!s || !Array.isArray(list)) return null;
        for (var i = 0; i < list.length; i++) {
            if (list[i] && sid(list[i].id) === s) return list[i];
        }
        return null;
    }

    function pushOnce(arr, v) { if (arr.indexOf(v) === -1) arr.push(v); }

    /* 精灵侧：主人 prevOwnerId → newOwnerId */
    function applyOwnerChange(characters, indId, prevOwnerId, newOwnerId) {
        var res = { changed: false, charIds: [] };
        var id = sid(indId), prev = sid(prevOwnerId), next = sid(newOwnerId);
        if (!id || !Array.isArray(characters) || prev === next) return res;

        if (prev) {
            var oldC = findById(characters, prev);
            if (oldC) {
                var oldIds = readVowIds(oldC);
                if (oldIds.indexOf(id) > -1) {
                    oldC.vowIds = oldIds.filter(function (x) { return x !== id; });
                    res.changed = true;
                    pushOnce(res.charIds, prev);
                }
            }
        }
        if (next) {
            var newC = findById(characters, next);
            if (newC) {
                var curIds = readVowIds(newC);
                if (curIds.indexOf(id) === -1) {
                    curIds.push(id);
                    newC.vowIds = curIds;
                    res.changed = true;
                    pushOnce(res.charIds, next);
                }
            }
        }
        return res;
    }

    /* 人物侧：当前人物的持有集合 prevVowIds → newVowIds */
    function applyVowIdsChange(individuals, characters, charId, prevVowIds, newVowIds) {
        var res = { changed: false, indIds: [], charIds: [] };
        var cid = sid(charId);
        if (!cid || !Array.isArray(individuals)) return res;

        var prev = idList(prevVowIds), next = idList(newVowIds);
        var prevSet = {}, nextSet = {};
        prev.forEach(function (x) { prevSet[x] = true; });
        next.forEach(function (x) { nextSet[x] = true; });

        /* 新增：ownerId 设为当前人物；原本有别的旧主人 → 从旧主人 vowIds 移除（视同换主人） */
        next.forEach(function (iid) {
            if (prevSet[iid]) return;
            var ind = findById(individuals, iid);
            if (!ind) return;                       /* 悬空 id：跳过 */
            var oldOwner = sid(ind.ownerId);
            if (oldOwner && oldOwner !== cid && Array.isArray(characters)) {
                var oldC = findById(characters, oldOwner);
                if (oldC) {
                    var ids = readVowIds(oldC);
                    if (ids.indexOf(iid) > -1) {
                        oldC.vowIds = ids.filter(function (x) { return x !== iid; });
                        pushOnce(res.charIds, oldOwner);
                    }
                }
            }
            if (oldOwner !== cid) {
                ind.ownerId = cid;
                res.changed = true;
                pushOnce(res.indIds, iid);
            }
        });

        /* 移出：仅当 ownerId 仍等于当前人物才清空，已转给别人的不动 */
        prev.forEach(function (iid) {
            if (nextSet[iid]) return;
            var ind = findById(individuals, iid);
            if (!ind) return;
            if (sid(ind.ownerId) === cid) {
                ind.ownerId = '';
                res.changed = true;
                pushOnce(res.indIds, iid);
            }
        });
        return res;
    }

    /* 删除人物：其名下精灵 ownerId 清空（按 ownerId 扫，不依赖被删人物的 vowIds 是否记得全） */
    function clearOwnerOfCharacter(individuals, charId) {
        var res = { changed: false, indIds: [] };
        var cid = sid(charId);
        if (!cid || !Array.isArray(individuals)) return res;
        individuals.forEach(function (ind) {
            if (ind && sid(ind.ownerId) === cid) {
                ind.ownerId = '';
                res.changed = true;
                pushOnce(res.indIds, sid(ind.id));
            }
        });
        return res;
    }

    /* 删除精灵：所有人物 vowIds 中移除该个体 */
    function removeIndividualFromCharacters(characters, indId) {
        var res = { changed: false, charIds: [] };
        var iid = sid(indId);
        if (!iid || !Array.isArray(characters)) return res;
        characters.forEach(function (c) {
            if (!c) return;
            var ids = readVowIds(c);
            if (ids.indexOf(iid) === -1) return;
            c.vowIds = ids.filter(function (x) { return x !== iid; });
            res.changed = true;
            pushOnce(res.charIds, sid(c.id));
        });
        return res;
    }

    /* 显式回填工具（不自动调用）：ownerId → 对应人物 vowIds 去重补上；找不到主人的记进 missing */
    function backfillVowIds(characters, individuals) {
        var res = { changed: false, charIds: [], missing: [] };
        if (!Array.isArray(characters) || !Array.isArray(individuals)) return res;
        individuals.forEach(function (ind) {
            var iid = sid(ind && ind.id), oid = sid(ind && ind.ownerId);
            if (!iid || !oid) return;
            var c = findById(characters, oid);
            if (!c) { pushOnce(res.missing, iid); return; }
            var ids = readVowIds(c);
            if (ids.indexOf(iid) === -1) {
                ids.push(iid);
                c.vowIds = ids;
                res.changed = true;
                pushOnce(res.charIds, oid);
            }
        });
        return res;
    }

    return {
        readVowIds: readVowIds,
        idList: idList,
        findById: findById,
        applyOwnerChange: applyOwnerChange,
        applyVowIdsChange: applyVowIdsChange,
        clearOwnerOfCharacter: clearOwnerOfCharacter,
        removeIndividualFromCharacters: removeIndividualFromCharacters,
        backfillVowIds: backfillVowIds
    };
});