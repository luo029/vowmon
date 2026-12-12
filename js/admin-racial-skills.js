/* ==========================================================================
   Vowmon Wiki 后台 —— 种族招式管理（八层阶元）
   数据源：vowmon_data/game/racial-skills-data.json
     { ranks: [...], nodes: { "family:猫": { move: {...}|null, level: 12, note: "" } } }
   页面按图鉴 taxonomy 自动列出 44 个节点；域·元 先留「待定」。
   本机草稿：localStorage vowmon:racial-skills:draft:v1 = { ts, nodes }
   ========================================================================== */
const { createApp, ref, computed, watch, nextTick, onMounted } = Vue;

const RACIAL_RANKS = (window.RacialSkills && RacialSkills.RANK_META) ? RacialSkills.RANK_META : [
    { key: 'domain', label: '域' }, { key: 'kingdom', label: '界' }, { key: 'phylum', label: '门' },
    { key: 'class', label: '纲' }, { key: 'order', label: '目' }, { key: 'family', label: '科' },
    { key: 'genus', label: '属' }, { key: 'species', label: '种' }
];
const DRAFT_KEY = 'vowmon:racial-skills:draft:v1';

function blankEditable() {
    return {
        move: { name: '', type: '', category: '', power: '', cost: '', desc: '', effect: '' },
        level: '',
        note: ''
    };
}

function toEditableNode(n) {
    const src = (n && typeof n === 'object') ? n : {};
    const m = (src.move && typeof src.move === 'object') ? src.move : {};
    return {
        move: {
            name: String(m.name == null ? '' : m.name),
            type: String(m.type == null ? '' : m.type),
            category: String(m.category == null ? '' : m.category),
            power: m.power == null ? '' : m.power,
            cost: m.cost == null ? '' : m.cost,
            desc: String(m.desc == null ? '' : m.desc),
            effect: String(m.effect == null ? '' : m.effect)
        },
        level: src.level == null ? '' : src.level,
        note: String(src.note == null ? '' : src.note)
    };
}

function toEditableNodes(rawNodes) {
    const out = {};
    const src = (rawNodes && typeof rawNodes === 'object' && !Array.isArray(rawNodes)) ? rawNodes : {};
    Object.keys(src).forEach(k => { out[k] = toEditableNode(src[k]); });
    return out;
}

function numOrNull(v) {
    if (v === null || v === undefined || String(v).trim() === '') return null;
    const n = Number(v);
    return isFinite(n) ? n : null;
}

function serializeNode(n) {
    const name = String((n && n.move && n.move.name) || '').trim();
    const move = name ? {
        name: name,
        type: String(n.move.type || '').trim(),
        category: String(n.move.category || '').trim(),
        power: numOrNull(n.move.power),
        cost: numOrNull(n.move.cost),
        desc: String(n.move.desc || ''),
        effect: String(n.move.effect || '')
    } : null;
    return { move: move, level: numOrNull(n && n.level), note: String((n && n.note) || '') };
}

VowmonData.ready(['vows']).then(function () {

    const app = createApp({
        setup() {
            const config = ref({ token: '', owner: '', dataRepos: 'vowmon_data' });
            const vows = ref((typeof allVowsData !== 'undefined' && allVowsData) || []);
            const nodes = ref({});
            const activeRank = ref('domain');
            const search = ref('');
            const isSyncing = ref(false);
            const draftTs = ref(0);
            const dataSource = ref('');
            let hydrating = true;
            let saveTimer = null;

            const typeOptions = (typeof typeData !== 'undefined' && Array.isArray(typeData))
                ? typeData.map(t => t.name) : [];
            const categoryOptions = ['物理', '特殊', '变化'];

            const nodeNamesByRank = computed(() => {
                const map = {};
                RACIAL_RANKS.forEach(r => { map[r.key] = {}; });
                (vows.value || []).forEach(v => {
                    const tax = (v && v.taxonomy) || {};
                    RACIAL_RANKS.forEach(r => {
                        if (r.key === 'domain') return;
                        const name = String(tax[r.key] == null ? '' : tax[r.key]).trim();
                        if (name) map[r.key][name] = true;
                    });
                });
                Object.keys(nodes.value || {}).forEach(k => {
                    const i = k.indexOf(':');
                    if (i < 0) return;
                    const rank = k.slice(0, i);
                    const name = k.slice(i + 1);
                    if (map[rank] && name) map[rank][name] = true;
                });
                map.domain['元'] = true;
                return map;
            });

            const allKeys = computed(() => {
                const out = [];
                RACIAL_RANKS.forEach(r => {
                    Object.keys(nodeNamesByRank.value[r.key] || {})
                        .sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'))
                        .forEach(name => out.push(r.key + ':' + name));
                });
                return out;
            });

            const ensureAllNodes = () => {
                const next = Object.assign({}, nodes.value);
                let changed = false;
                allKeys.value.forEach(k => {
                    if (!next[k]) { next[k] = blankEditable(); changed = true; }
                });
                if (changed) nodes.value = next;
            };

            const rowsOf = (rank) => {
                const names = Object.keys(nodeNamesByRank.value[rank] || {})
                    .sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'));
                return names.map(name => {
                    const key = rank + ':' + name;
                    return {
                        key: key,
                        name: name,
                        rank: rank,
                        rankLabel: (RACIAL_RANKS.find(r => r.key === rank) || {}).label || rank,
                        node: nodes.value[key] || blankEditable()
                    };
                });
            };

            const rankTabs = computed(() => RACIAL_RANKS.map(r => {
                const rows = rowsOf(r.key);
                const filled = rows.filter(x => String(x.node.move && x.node.move.name || '').trim()).length;
                return { key: r.key, label: r.label, total: rows.length, filled: filled };
            }));

            const visibleRows = computed(() => {
                const rows = rowsOf(activeRank.value);
                const kw = search.value.trim().toLowerCase();
                if (!kw) return rows;
                return rows.filter(x => (x.name + ' ' + (x.node.move && x.node.move.name || '') + ' ' + x.key).toLowerCase().includes(kw));
            });

            const draftLabel = computed(() => {
                if (!draftTs.value) return '未保存';
                const d = new Date(draftTs.value);
                const p = n => String(n).padStart(2, '0');
                return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
            });

            const dataSourceLabel = computed(() => {
                const map = {
                    'localStorage': '本机缓存（上次成功）',
                    'local-file': '本地 datas 目录',
                    'empty': '空骨架（等数据落库）'
                };
                return map[dataSource.value] || (dataSource.value ? dataSource.value : '读取中…');
            });

            const serializeAll = () => {
                const out = {};
                allKeys.value.forEach(k => { out[k] = serializeNode(nodes.value[k] || blankEditable()); });
                Object.keys(nodes.value || {}).forEach(k => {
                    if (!out[k]) out[k] = serializeNode(nodes.value[k] || blankEditable());
                });
                return out;
            };

            const hydrate = (rawNodes, ts) => {
                hydrating = true;
                const next = toEditableNodes(rawNodes);
                const merged = Object.assign({}, next);
                allKeys.value.forEach(k => { if (!merged[k]) merged[k] = blankEditable(); });
                nodes.value = merged;
                draftTs.value = ts || Date.now();
                nextTick(() => { hydrating = false; });
            };

            const saveDraft = (showToast) => {
                try {
                    const payload = { ts: Date.now(), ranks: RACIAL_RANKS.map(r => r.key), nodes: serializeAll() };
                    localStorage.setItem(DRAFT_KEY, JSON.stringify(payload));
                    draftTs.value = payload.ts;
                    // 顺带刷新前台用的缓存，保证同机前台不用等同步就能看到
                    try {
                        localStorage.setItem(RacialSkills.CACHE_KEY, JSON.stringify({ ts: payload.ts, data: { ranks: payload.ranks, nodes: payload.nodes } }));
                        RacialSkills.state.bag = { ranks: payload.ranks, nodes: payload.nodes };
                        RacialSkills.state.ready = true;
                    } catch (e2) { /* ignore */ }
                    if (showToast) VowmonDialog.toast('已保存到本机草稿；改完记得一键同步', 'success');
                } catch (e) {
                    if (showToast) VowmonDialog.alert('保存草稿失败：' + (e && e.message ? e.message : e), { type: 'danger' });
                }
            };

            const reloadFromCdn = async () => {
                if (draftTs.value && !isSyncing.value) {
                    const ok = await VowmonDialog.confirm('重新读取会用云端/本地 datas 的数据覆盖当前本机草稿，确定继续吗？', {
                        type: 'warning', title: '覆盖本机草稿', okText: '继续读取'
                    });
                    if (!ok) return;
                }
                isSyncing.value = true;
                try {
                    const bag = await RacialSkills.load({ force: true });
                    dataSource.value = RacialSkills.state.source;
                    hydrate(bag.nodes, 0);
                    saveDraft(false);
                    VowmonDialog.toast('已重新读取：' + dataSourceLabel.value, 'success');
                } catch (e) {
                    VowmonDialog.alert('重新读取失败', { type: 'danger', detail: e && e.message ? e.message : String(e) });
                } finally { isSyncing.value = false; }
            };

            const targetRepos = () => String(config.value.dataRepos || '')
                .split(/[\s,，]+/).map(s => s.trim()).filter(Boolean);

            const syncToGitHub = async () => {
                if (!config.value.token || !config.value.owner || !targetRepos().length) {
                    VowmonDialog.alert('请先在「精灵管理 → 同步配置」里填写 Token、用户名和数据仓库名', { type: 'warning', title: '还没配置好' });
                    return;
                }
                isSyncing.value = true;
                try {
                    const remoteBag = await GitHubSync.downloadJson(config.value.token, config.value.owner, targetRepos()[0], RacialSkills.REMOTE_FILE);
                    const remoteNodes = toEditableNodes(remoteBag && remoteBag.nodes ? remoteBag.nodes : {});
                    // 云端也补齐 taxonomy 节点，避免同一空白节点在 diff 里反复出现
                    allKeys.value.forEach(k => { if (!remoteNodes[k]) remoteNodes[k] = blankEditable(); });
                    const remoteSerialized = {};
                    Object.keys(remoteNodes).forEach(k => { remoteSerialized[k] = serializeNode(remoteNodes[k]); });

                    const res = await VowmonDiff.review({
                        mode: 'push',
                        sourceLabel: '本机草稿',
                        targetLabel: '云端仓库（' + targetRepos()[0] + '）',
                        sections: [
                            { label: '种族招式节点', kind: 'map', local: serializeAll(), remote: remoteSerialized }
                        ]
                    });
                    if (!res.ok) {
                        if (res.empty) VowmonDialog.toast('本机与云端内容一致，无需同步', 'info', { duration: 2600 });
                        return;
                    }
                    const content = JSON.stringify({
                        ranks: RACIAL_RANKS.map(r => r.key),
                        nodes: res.sections[0].merged
                    }, null, 1) + '\n';
                    for (const repo of targetRepos()) {
                        await GitHubSync.uploadFile(config.value.token, config.value.owner, repo, RacialSkills.REMOTE_FILE, content, 'update racial skills data');
                    }
                    saveDraft(false);
                    VowmonDialog.toast('已上传 ' + res.count + ' 处修改，前台一两分钟后更新', 'success');
                } catch (err) {
                    VowmonDialog.alert('同步失败，请检查 Token 权限和仓库名。', { type: 'danger', title: '同步失败', detail: err && err.message ? err.message : String(err) });
                } finally { isSyncing.value = false; }
            };

            const pullFromRepo = async () => {
                const repo = targetRepos()[0];
                if (!config.value.token || !config.value.owner || !repo) {
                    VowmonDialog.alert('请先在「精灵管理 → 同步配置」里填写 Token、用户名和数据仓库名', { type: 'warning', title: '还没配置好' });
                    return;
                }
                isSyncing.value = true;
                try {
                    const bag = await GitHubSync.downloadJson(config.value.token, config.value.owner, repo, RacialSkills.REMOTE_FILE);
                    if (!bag || !bag.nodes || typeof bag.nodes !== 'object') {
                        throw new Error('仓库里还没有 game/racial-skills-data.json，或字段不是 nodes 对象');
                    }
                    const remoteNodes = toEditableNodes(bag.nodes);
                    allKeys.value.forEach(k => { if (!remoteNodes[k]) remoteNodes[k] = blankEditable(); });
                    const remoteSerialized = {};
                    Object.keys(remoteNodes).forEach(k => { remoteSerialized[k] = serializeNode(remoteNodes[k]); });
                    const localSerialized = serializeAll();

                    const res = await VowmonDiff.review({
                        mode: 'pull',
                        sourceLabel: '云端仓库（' + repo + '）',
                        targetLabel: '本机草稿',
                        sections: [
                            { label: '种族招式节点', kind: 'map', local: localSerialized, remote: remoteSerialized }
                        ]
                    });
                    if (!res.ok) {
                        if (res.empty) VowmonDialog.toast('云端与本机内容一致，无需拉取', 'info', { duration: 2600 });
                        return;
                    }
                    hydrate(res.sections[0].merged, 0);
                    saveDraft(false);
                    VowmonDialog.toast('已拉取 ' + res.count + ' 处修改', 'success');
                } catch (err) {
                    VowmonDialog.alert('拉取失败，请检查 Token 权限和仓库名。', { type: 'danger', title: '拉取失败', detail: err && err.message ? err.message : String(err) });
                } finally { isSyncing.value = false; }
            };

            watch(nodes, () => {
                if (hydrating) return;
                clearTimeout(saveTimer);
                saveTimer = setTimeout(() => saveDraft(false), 700);
            }, { deep: true });

            onMounted(async () => {
                try {
                    const savedConfig = localStorage.getItem('vowmon_sync_config');
                    if (savedConfig) config.value = Object.assign({}, config.value, JSON.parse(savedConfig));
                } catch (e) { console.warn('同步配置解析失败', e); }

                let draft = null;
                try {
                    draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
                } catch (e) { draft = null; }

                const bag = await RacialSkills.load();
                dataSource.value = RacialSkills.state.source;
                if (draft && draft.nodes && typeof draft.nodes === 'object') {
                    hydrate(draft.nodes, draft.ts || 0);
                } else {
                    hydrate(bag.nodes, 0);
                    saveDraft(false);
                }
            });

            return {
                config, vows, nodes, activeRank, search, isSyncing, draftTs,
                typeOptions, categoryOptions, rankTabs, visibleRows, draftLabel, dataSourceLabel,
                saveDraft, reloadFromCdn, syncToGitHub, pullFromRepo
            };
        }
    });
    app.component('vow-select', window.VowSelect);
    app.mount('#app');
});
