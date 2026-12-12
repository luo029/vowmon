/* ==========================================================================
   Vowmon Wiki 后台 —— 种族招式管理（按节点分配招式）
   --------------------------------------------------------------------------
   VOW-102 口径：种族招式统一进 game/skills-data.json，归属挂在
       skills[].racial = [{ rank, kingdom, node, level }, ...]
   一个节点全局只被一条招式占用；一条招式可以挂多个节点。
   本页按 vow-data 的 taxonomy 生成八层节点全集（当前 55 条），每行从已有
   招式里选一条并填基础等级；改挂时自动清掉旧招式的同节点绑定。

   VOW-107：两栏排版；左「阶」导航，右节点分配卡；页面内不渲染
   rank / kingdom / node 的英文键名。

   本机草稿：localStorage vowmon:racial-skills:draft:v2 = { ts, skills }
   同步：只做差异预览 / 拉取预览，不调用 GitHub 写入。
   ========================================================================== */
const { createApp, ref, computed, watch, nextTick, onMounted } = Vue;

const RACIAL_RANKS = (window.RacialSkills && RacialSkills.RANK_META) ? RacialSkills.RANK_META : [
    { key: 'domain', label: '域' }, { key: 'kingdom', label: '界' }, { key: 'phylum', label: '门' },
    { key: 'class', label: '纲' }, { key: 'order', label: '目' }, { key: 'family', label: '科' },
    { key: 'genus', label: '属' }, { key: 'species', label: '种' }
];
const DRAFT_KEY = 'vowmon:racial-skills:draft:v2';

function clone(value) {
    try { return JSON.parse(JSON.stringify(value)); }
    catch (e) { return value; }
}

function clampLevel(v) {
    const n = Number(v);
    if (!isFinite(n)) return 1;
    return Math.max(1, Math.min(100, Math.round(n)));
}

createApp({
    setup() {
        const config = ref({ token: '', owner: '', dataRepos: 'vowmon_data' });
        const skills = ref([]);
        const vows = ref([]);
        const nodes = ref({});
        const activeRank = ref('all');
        const search = ref('');
        const isSyncing = ref(false);
        const draftTs = ref(0);
        const dataSource = ref('');
        let hydrating = true;
        let saveTimer = null;

        const skillOptions = computed(() => {
            const out = [{ value: '', label: '选择已有招式（待定）' }];
            (skills.value || []).forEach(s => {
                if (!s || s.id === undefined || s.id === null) return;
                const name = String(s.name || '未命名');
                const type = String(s.type || '');
                out.push({
                    value: String(s.id),
                    label: type ? name + ' · ' + type : name
                });
            });
            return out;
        });

        const rebuildNodes = () => {
            const built = RacialSkills.buildNodes(skills.value, vows.value);
            nodes.value = built.nodes;
        };

        const allRows = computed(() => {
            const relatedNames = {};
            (vows.value || []).forEach(v => {
                const t = (v && v.taxonomy) || {};
                let kingdom = String(t.kingdom == null ? '' : t.kingdom).trim();
                RACIAL_RANKS.forEach(r => {
                    if (r.key === 'domain') return;
                    const node = String(t[r.key] == null ? '' : t[r.key]).trim();
                    if (!node) return;
                    if (r.key === 'kingdom') kingdom = node;
                    const key = RacialSkills.nodeKey(r.key, kingdom, node);
                    if (!relatedNames[key]) relatedNames[key] = [];
                    relatedNames[key].push(String(v.name || ''));
                });
            });
            return RacialSkills.listNodes(nodes.value).map(n => {
                const move = n.move || null;
                return {
                    key: n.key,
                    rank: n.rank,
                    rankLabel: n.rankLabel || n.rank,
                    kingdom: n.kingdom || '',
                    name: n.node,
                    skillId: move && move.id !== undefined && move.id !== null ? String(move.id) : '',
                    skillName: move ? String(move.name || '') : '',
                    attr: n.rank === 'domain' ? '' : String(n.kingdom || ''),
                    level: n.level == null ? '' : n.level,
                    searchText: [
                        n.rank, n.rankLabel, n.kingdom, n.node,
                        move ? move.name : '', move ? move.type : '',
                        (relatedNames[n.key] || []).join(' ')
                    ].join(' ')
                };
            });
        });

        const rowsOf = (rank) => {
            return allRows.value.filter(n => n.rank === rank);
        };

        const rankTabs = computed(() => RACIAL_RANKS.map(r => {
            const rows = rowsOf(r.key);
            return { key: r.key, label: r.label, total: rows.length, filled: rows.filter(x => x.skillId).length };
        }));

        const allStats = computed(() => ({
            total: allRows.value.length,
            filled: allRows.value.filter(x => x.skillId).length
        }));

        const visibleRows = computed(() => {
            const rows = activeRank.value === 'all' ? allRows.value : rowsOf(activeRank.value);
            const kw = search.value.trim().toLowerCase();
            if (!kw) return rows;
            return rows.filter(x => {
                return String(x.searchText || '').toLowerCase().indexOf(kw) >= 0;
            });
        });

        const activeLabel = computed(() => {
            if (activeRank.value === 'all') return '全部节点';
            const hit = RACIAL_RANKS.find(r => r.key === activeRank.value);
            return hit ? hit.label : '';
        });

        const groups = computed(() => {
            const rows = visibleRows.value;
            if (!rows.length) return [];
            if (activeRank.value === 'domain') return [{ key: 'domain', title: '', rows }];

            const byParentDomain = activeRank.value === 'kingdom';
            const map = new Map();
            rows.forEach(row => {
                let key, title;
                if (row.rank === 'domain') {
                    key = 'domain';
                    title = '元域';
                } else if (row.rank === 'kingdom') {
                    if (byParentDomain) {
                        key = 'parent-domain';
                        title = '元域';
                    } else {
                        key = 'kingdom:' + (row.name || '未分');
                        title = (row.name || '未分') + '界';
                    }
                } else {
                    key = 'kingdom:' + (row.kingdom || '未分');
                    title = (row.kingdom || '未分') + '界';
                }
                if (!map.has(key)) map.set(key, { key, title, rows: [] });
                map.get(key).rows.push(row);
            });
            return Array.from(map.values());
        });

        const draftExists = computed(() => !!draftTs.value);
        const draftLabel = computed(() => {
            if (!draftTs.value) return '未保存';
            const d = new Date(draftTs.value);
            const p = n => String(n).padStart(2, '0');
            return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
        });

        const dataSourceLabel = computed(() => {
            if (!dataSource.value) return '读取中…';
            if (dataSource.value === 'empty') return '空骨架';
            if (dataSource.value.indexOf('skills-data.json') >= 0) return '招式数据 + 精灵分类数据';
            return dataSource.value;
        });

        const typeChipStyle = (name) => {
            const list = (typeof typeData !== 'undefined' && Array.isArray(typeData)) ? typeData : [];
            const hit = list.find(t => t.name === name);
            const color = hit ? hit.color : '#64748b';
            return {
                background: 'color-mix(in srgb, ' + color + ' 16%, transparent)',
                color: color
            };
        };

        const hydrate = (nextSkills, nextVows, ts) => {
            hydrating = true;
            skills.value = clone(Array.isArray(nextSkills) ? nextSkills : []);
            vows.value = clone(Array.isArray(nextVows) ? nextVows : []);
            rebuildNodes();
            draftTs.value = ts || 0;
            nextTick(() => { hydrating = false; });
        };

        const findEntry = (skill, key) => {
            if (!skill || !Array.isArray(skill.racial)) return null;
            return skill.racial.find(e => RacialSkills.nodeKey(e.rank, e.kingdom, e.node) === key) || null;
        };

        const removeNodeFromAll = (key) => {
            (skills.value || []).forEach(s => {
                if (!s || !Array.isArray(s.racial)) return;
                const next = s.racial.filter(e => RacialSkills.nodeKey(e.rank, e.kingdom, e.node) !== key);
                if (next.length !== s.racial.length) s.racial = next;
            });
        };

        const onSkillPick = (row, value) => {
            if (hydrating) return;
            const key = row.key;
            const targetId = String(value == null ? '' : value);
            removeNodeFromAll(key);
            if (targetId) {
                const target = (skills.value || []).find(s => String(s.id) === targetId);
                if (target) {
                    if (!Array.isArray(target.racial)) target.racial = [];
                    const level = row.level === '' || row.level === null || row.level === undefined
                        ? 1 : clampLevel(row.level);
                    target.racial.push({
                        rank: row.rank,
                        kingdom: row.kingdom,
                        node: row.name,
                        level: level
                    });
                }
            }
            rebuildNodes();
        };

        const onLevelInput = (row, event) => {
            if (hydrating) return;
            const skill = (skills.value || []).find(s => String(s.id) === row.skillId);
            if (!skill) return;
            const entry = findEntry(skill, row.key);
            if (!entry) return;
            const raw = event && event.target ? event.target.value : '';
            if (raw === '') {
                entry.level = null;
                row.level = '';
                const node = nodes.value[row.key];
                if (node) node.level = null;
                return;
            }
            const level = clampLevel(raw);
            entry.level = level;
            row.level = level;
            const node = nodes.value[row.key];
            if (node) node.level = level;
        };

        const toast = (message, type) => {
            if (window.VowmonDialog && VowmonDialog.toast) VowmonDialog.toast(message, type || 'success');
        };
        const alertDialog = (message, options) => {
            if (window.VowmonDialog && VowmonDialog.alert) VowmonDialog.alert(message, options || { type: 'danger' });
        };

        const saveDraft = (showToast) => {
            try {
                const payload = { ts: Date.now(), skills: clone(skills.value) };
                localStorage.setItem(DRAFT_KEY, JSON.stringify(payload));
                draftTs.value = payload.ts;
                if (showToast) toast('已保存到本机草稿；本单只写文件，不提交、不推送', 'success');
            } catch (e) {
                if (showToast) alertDialog('保存草稿失败：' + (e && e.message ? e.message : e));
            }
        };

        const reloadFromCdn = async () => {
            if (draftTs.value && !isSyncing.value) {
                const ok = window.VowmonDialog && VowmonDialog.confirm
                    ? await VowmonDialog.confirm('重新读取会用 skills-data.json 覆盖当前本机草稿，确定继续吗？', { type: 'warning', title: '覆盖本机草稿', okText: '继续读取' })
                    : true;
                if (!ok) return;
            }
            isSyncing.value = true;
            try {
                const bag = await RacialSkills.load({ force: true });
                dataSource.value = RacialSkills.state.source;
                hydrate(bag.skills, bag.vows, 0);
                saveDraft(false);
                toast('已重新读取：' + dataSourceLabel.value, 'success');
            } catch (e) {
                alertDialog('重新读取失败', { type: 'danger', detail: e && e.message ? e.message : String(e) });
            } finally { isSyncing.value = false; }
        };

        const targetRepos = () => String(config.value.dataRepos || '')
            .split(/[\s,，]+/).map(s => s.trim()).filter(Boolean);

        const ensureSyncConfig = () => {
            if (!config.value.token || !config.value.owner || !targetRepos().length) {
                alertDialog('请先在「精灵管理 → 同步配置」里填写 Token、用户名和数据仓库名', { type: 'warning' });
                return false;
            }
            return true;
        };

        const loadRemoteSkills = async () => {
            const repo = targetRepos()[0];
            const bag = await GitHubSync.downloadJson(config.value.token, config.value.owner, repo, 'game/skills-data.json');
            if (!bag || !Array.isArray(bag.skills)) {
                throw new Error('仓库里还没有 game/skills-data.json，或字段不是 skills 数组');
            }
            return { repo: repo, skills: bag.skills };
        };

        const previewSync = async () => {
            if (!ensureSyncConfig()) return;
            isSyncing.value = true;
            try {
                const remote = await loadRemoteSkills();
                const res = await VowmonDiff.review({
                    mode: 'push',
                    sourceLabel: '本机草稿',
                    targetLabel: '云端仓库（' + remote.repo + '）',
                    sections: [{
                        label: '招式（含种族归属）',
                        local: skills.value,
                        remote: remote.skills,
                        key: s => String(s.id),
                        name: s => String((s && s.name) || (s && s.id) || '未命名')
                    }]
                });
                if (!res.ok) {
                    if (res.empty) toast('本机与云端内容一致，无需同步', 'info');
                    return;
                }
                saveDraft(false);
                toast('差异预览完成：' + res.count + ' 处；本单不写 GitHub，未上传', 'info');
            } catch (err) {
                alertDialog('读取仓库失败，请检查 Token 权限和仓库名。', { type: 'danger', title: '同步预览失败', detail: err && err.message ? err.message : String(err) });
            } finally { isSyncing.value = false; }
        };

        const pullFromRepo = async () => {
            if (!ensureSyncConfig()) return;
            isSyncing.value = true;
            try {
                const remote = await loadRemoteSkills();
                const res = await VowmonDiff.review({
                    mode: 'pull',
                    sourceLabel: '云端仓库（' + remote.repo + '）',
                    targetLabel: '本机草稿',
                    sections: [{
                        label: '招式（含种族归属）',
                        local: skills.value,
                        remote: remote.skills,
                        key: s => String(s.id),
                        name: s => String((s && s.name) || (s && s.id) || '未命名')
                    }]
                });
                if (!res.ok) {
                    if (res.empty) toast('云端与本机内容一致，无需拉取', 'info');
                    return;
                }
                hydrate(res.sections[0].merged, vows.value, 0);
                saveDraft(false);
                toast('已拉取 ' + res.count + ' 处修改到本机草稿；未写仓库', 'success');
            } catch (err) {
                alertDialog('拉取失败，请检查 Token 权限和仓库名。', { type: 'danger', title: '拉取失败', detail: err && err.message ? err.message : String(err) });
            } finally { isSyncing.value = false; }
        };

        const buildPayload = () => ({ skills: clone(skills.value) });

        const exportJson = () => {
            const payload = JSON.stringify(buildPayload(), null, 2) + '\n';
            const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'skills-data.json';
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1200);
            toast('已导出当前草稿 skills-data.json', 'success');
        };

        watch(skills, () => {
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

            try {
                const bag = await RacialSkills.load();
                dataSource.value = RacialSkills.state.source;
                if (draft && Array.isArray(draft.skills) && draft.skills.length) {
                    hydrate(draft.skills, bag.vows, draft.ts || 0);
                } else {
                    hydrate(bag.skills, bag.vows, 0);
                }
            } catch (e) {
                dataSource.value = 'empty';
                hydrate([], [], 0);
                alertDialog('读取招式数据失败，当前为空骨架。', { type: 'danger', detail: e && e.message ? e.message : String(e) });
            }
        });

        return {
            config, skills, vows, nodes, activeRank, search, isSyncing, draftTs,
            skillOptions, rankTabs, allStats, allRows, visibleRows, groups, activeLabel,
            draftExists, draftLabel, dataSourceLabel, typeChipStyle,
            saveDraft, reloadFromCdn, previewSync, pullFromRepo, exportJson, buildPayload,
            onSkillPick, onLevelInput
        };
    }
}).component('vow-select', window.VowSelect).mount('#app');
