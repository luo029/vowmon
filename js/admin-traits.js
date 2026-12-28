/* ==========================================================================
   Vowmon Wiki 后台 —— 天禀管理逻辑
   --------------------------------------------------------------------------
   数据链路（与 admin.js 保持一致）：
     编辑 -> 写入 localStorage['vowmon_traits_data']
          -> 点「一键同步」把 traits-data.js 推到 GitHub 数据仓库
          -> 前台 traits.html 读取同源 traits-data.js 生效
   ========================================================================== */

const { createApp, ref, computed, onMounted, watch } = Vue;
// 不再强制 fresh 回源：本机有镜像就先用镜像秒开（草稿优先），
// data-loader 会在背后静默对账，最新数据要显式更新时点「从仓库拉取」。
VowmonData.ready(['vows','traits']).then(function () {

const app = createApp({
    setup() {
        const typeDataList = typeData;

        /* ------------------------------------------------------------ 同步配置 */
        const config = ref({
            token: '',
            owner: '',
            dataRepos: 'vowmon_data',
            imgRepos: 'vowmon_imgs',
            imgCdnBase: ''
        });

        /* ---------------------------------------------------------------- 数据 */
        const traits = ref([]);
        const vows = ref([]);
        const isSyncing = ref(false);
        // learners / pokemons 统一存图鉴编号；旧数据里的名字 / {id} 写法由共用解析器归一。
        let vowIndex = VowLearner.createIndex([]);
        const vowName = (id) => VowLearner.nameOf(id, vowIndex) || String(id == null ? '' : id);

        /* ---------------------------------------------------------------- 弹窗 */
        const showModal = ref(false);
        const isEdit = ref(false);
        const editIndex = ref(-1);

        const deleteTargetIndex = ref(-1);
        const deleteTargetName = ref('');

        /* ------------------------------------------------------------ 精灵选择 */
        const showPokemonSearchModal = ref(false);
        // 输入框绑定 pokemonSearchInput，防抖 180ms 后才更新 pokemonSearchQuery，
        // 避免每敲一个字就过滤一次全部精灵造成卡顿
        const pokemonSearchInput = ref('');
        const pokemonSearchQuery = ref('');
        const pokemonPage = ref(1);
        let searchTimer = null;
        watch(pokemonSearchInput, (val) => {
            clearTimeout(searchTimer);
            searchTimer = setTimeout(() => {
                pokemonSearchQuery.value = val;
                pokemonPage.value = 1;
            }, 180);
        });

        const defaultForm = () => ({
            id: '',
            name: '',
            types: [],
            pokemons: [],        // 常规天禀持有者（图鉴编号）
            hiddenPokemons: [],  // 隐藏天禀持有者（图鉴编号）
            desc: '',            // 天禀描述（VOW-221：风味句，和天禀效果 effect 各自独立）
            origin: '',          // 原型 / 取材自（自由填写，默认空）
            effect: ''
        });

        // 规整一批天禀数据：老数据可能缺 pokemons / hiddenPokemons 字段，统一补齐，
        // 否则表格渲染 .slice 会抛错导致整页白屏；旧名字 / {id} 写法在这里归一成编号。
        const normalizeTraitList = (list) => (Array.isArray(list) ? list : []).map((t, i) => {
            const res = VowLearner.resolveTrait(t, vowIndex, i + 1);
            return {
                ...t,
                types: Array.isArray(t.types) ? t.types : [],
                pokemons: res.self,
                hiddenPokemons: res.stone,
                /* VOW-221：天禀描述；旧记录没有 desc / 不是字符串统一按 ''，不丢原字段 */
                desc: (t && typeof t.desc === 'string') ? t.desc : '',
                origin: String(t.origin || '').trim()
            };
        });
        const form = ref(defaultForm());

        /* ------------------------------------------------------------ 显示列 */
        const showColSettings = ref(false);
        const allColumns = {
            name: '天禀名称', types: '属性', pokemons: '拥有精灵', desc: '天禀描述', effect: '效果'
        };
        // 显示列状态持久化：localStorage['vowmon_traits_visible_cols']
        // 未存过 -> null（默认全选）；存过 -> 数组（可能是空数组，代表用户全取消）
        const COLS_KEY = 'vowmon_traits_visible_cols';
        // VOW-221：新增「天禀描述」列的一次性迁移标记（防用户手动取消后又被自动补回）
        const COLS_DESC_MIGRATED_KEY = 'vowmon_traits_cols_desc_migrated';
        const loadVisibleCols = () => {
            try {
                const raw = localStorage.getItem(COLS_KEY);
                if (raw === null) return null;
                const saved = JSON.parse(raw);
                if (!Array.isArray(saved)) return null;
                const valid = Object.keys(allColumns);
                const filtered = saved.filter(k => valid.includes(k));
                // 存过但是全是已不存在的列（改过字段名）→ 视为无效，回默认；空数组则尊重用户"全取消"
                if (saved.length && !filtered.length) return null;
                /* VOW-221：老配置里没有「天禀描述」这一列 → 一次性补进去（之后用户可自行取消） */
                if (saved.length && filtered.length) {
                    if (!saved.includes('desc') && filtered.includes('effect') && !localStorage.getItem(COLS_DESC_MIGRATED_KEY)) {
                        filtered.push('desc');
                    }
                    localStorage.setItem(COLS_DESC_MIGRATED_KEY, '1');
                }
                return filtered;
            } catch (err) {
                console.warn('显示列配置解析失败，改用默认', err);
                return null;
            }
        };
        const visibleCols = ref(loadVisibleCols() ?? Object.keys(allColumns));
        // 勾选/取消勾选立即落盘，刷新后保持用户选择
        watch(visibleCols, (val) => {
            localStorage.setItem(COLS_KEY, JSON.stringify(val));
        }, { deep: true });

        /* ---------------------------------------------------------------- 工具 */
        // 属性图标 / 颜色，取自 type-config.js（全局唯一来源）。
        // 加一层缓存：表格几百个胶囊每次渲染都 find 一遍很浪费，同名只查一次。
        const typeIconCache = {};
        const typeColorCache = {};
        const getTypeIcon = (name) => {
            if (!(name in typeIconCache)) {
                typeIconCache[name] = (typeDataList.find(t => t.name === name)?.icon) || 'fa-solid fa-circle';
            }
            return typeIconCache[name];
        };
        const getTypeColor = (name) => {
            if (!(name in typeColorCache)) {
                typeColorCache[name] = (typeDataList.find(t => t.name === name)?.color) || '#cbd5e0';
            }
            return typeColorCache[name];
        };

        // 属性胶囊多选切换
        const toggleType = (name) => {
            const idx = form.value.types.indexOf(name);
            if (idx > -1) form.value.types.splice(idx, 1);
            else form.value.types.push(name);
        };

        const pokemonsStr = computed({
            get() {
                return form.value.pokemons.map(id => vowName(id)).join(', ');
            },
            set(value) {
                const tokens = String(value || '')
                    .split(/[,，、]/)
                    .map(item => item.trim())
                    .filter(Boolean);
                const res = VowLearner.resolveList(tokens, vowIndex);
                form.value.pokemons = res.ids;
                if (res.errors.length) {
                    console.warn('[VowLearner] 天禀「' + (form.value.name || form.value.id) + '」的 pokemons 输入有 ' +
                        res.errors.length + ' 项无法解析，已丢弃');
                }
            }
        });

        const filteredPokemons = computed(() => {
            const keyword = pokemonSearchQuery.value.trim().toLowerCase();
            if (!keyword) return vows.value;
            return vows.value.filter(vow => {
                const name = String(vow.name || '').toLowerCase();
                const id = String(vow.id || '').toLowerCase();
                return name.includes(keyword) || id.includes(keyword);
            });
        });

        const paginatedPokemons = computed(() => {
            const start = (pokemonPage.value - 1) * 10;
            return filteredPokemons.value.slice(start, start + 10);
        });

        /* ---------------------------------------------------------------- 工具 */
        const nextTraitId = () => {
            let max = 0;
            traits.value.forEach(item => {
                const num = parseInt(String(item.id || '').replace(/\D/g, ''), 10);
                if (!isNaN(num) && num > max) max = num;
            });
            return 't' + String(max + 1).padStart(3, '0');
        };

        const saveLocal = () => {
            localStorage.setItem('vowmon_traits_data', JSON.stringify(traits.value));
            // 写入本机镜像：前台（同一台电脑）立刻就能看到这次改动
            if (window.VowmonStore) VowmonStore.save('traits', { traits: traits.value });
        };

        /* ---------------------------------------------------------------- 编辑 */
        const openEditor = (trait, index) => {
            if (trait && typeof index === 'number') {
                isEdit.value = true;
                editIndex.value = index;
                const copy = JSON.parse(JSON.stringify(trait));
                if (!Array.isArray(copy.types)) copy.types = [];
                if (!Array.isArray(copy.pokemons)) copy.pokemons = [];
                if (!Array.isArray(copy.hiddenPokemons)) copy.hiddenPokemons = [];
                if (copy.origin == null) copy.origin = '';
                /* VOW-221：旧记录没有 desc 回填空串，保证表单不出现 undefined */
                if (typeof copy.desc !== 'string') copy.desc = (copy.desc == null ? '' : String(copy.desc));
                form.value = copy;
            } else {
                isEdit.value = false;
                editIndex.value = -1;
                form.value = defaultForm();
                form.value.id = nextTraitId();
            }
            showModal.value = true;
        };

        const saveTrait = () => {
            if (!form.value.name || !String(form.value.name).trim()) {
                VowmonDialog.toast('请填写天禀名称', 'warning');
                return;
            }
            const item = JSON.parse(JSON.stringify(form.value));
            item.name = String(item.name).trim();
            if (!item.id) item.id = nextTraitId();
            const res = VowLearner.resolveTrait(item, vowIndex, traits.value.length + 1);
            item.pokemons = res.self;
            item.hiddenPokemons = res.stone;
            if (res.errors.length) {
                console.warn('[VowLearner] 保存天禀 ' + item.id + ' 时丢弃了 ' + res.errors.length +
                    ' 项无法解析的持有者，请先修精灵库');
            }
            item.origin = String(item.origin || '').trim();   // 原型 / 取材自，默认留空
            /* VOW-221：天禀描述独立保存（去首尾空白；没填存 ''），与天禀效果 effect 互不影响 */
            item.desc = (typeof item.desc === 'string') ? item.desc.trim() : '';

            if (isEdit.value && editIndex.value > -1) {
                traits.value.splice(editIndex.value, 1, item);
            } else {
                traits.value.unshift(item);
            }

            saveLocal();
            syncTraitToVows(item);
            showModal.value = false;
            VowmonDialog.toast('已保存，并同步到相关精灵档案', 'success');
        };

        /* ---------------------------------------------------------------- 删除 */
        const openDeleteConfirm = (index, name) => {
            deleteTargetIndex.value = index;
            deleteTargetName.value = name;
            VowmonDialog.confirm(
                `确定要删除天禀 <strong>${VowmonDialog.esc(name)}</strong> 吗？`,
                { type: 'danger', title: '确认删除', okText: '确认删除', cancelText: '再想想', html: true }
            ).then((ok) => {
                if (ok) confirmDelete();
            });
        };

        const confirmDelete = () => {
            if (deleteTargetIndex.value > -1) {
                traits.value.splice(deleteTargetIndex.value, 1);
                saveLocal();
                VowmonDialog.toast('已删除', 'success');
            }
            deleteTargetIndex.value = -1;
        };

        /* ------------------------------------------------------------ 选精灵（多选 + 普通/隐藏切换） */
        const openPokemonModal = () => {
            pokemonSearchInput.value = '';
            pokemonSearchQuery.value = '';
            pokemonPage.value = 1;
            showPokemonSearchModal.value = true;
        };

        // 已勾选集合（Set）：勾选状态判断 O(1)，比每次渲染都遍历两个数组快得多
        const pickedIds = computed(() => {
            const s = new Set();
            form.value.pokemons.forEach(n => s.add(String(n)));
            form.value.hiddenPokemons.forEach(n => s.add(String(n)));
            return s;
        });

        // 是否已勾选（常规或隐藏都算）
        const isPokemonPicked = (vow) => {
            const id = vow && vow.id;
            return id != null && pickedIds.value.has(String(id));
        };

        // 点击候选：勾选 → 加入常规；再次点击 → 移除（常规/隐藏都移除）
        const togglePokemonSelect = (vow) => {
            const id = vow && vow.id;
            if (id == null) return;
            const key = String(id);
            if (isPokemonPicked(vow)) {
                form.value.pokemons = form.value.pokemons.filter(n => String(n) !== key);
                form.value.hiddenPokemons = form.value.hiddenPokemons.filter(n => String(n) !== key);
            } else {
                form.value.pokemons.push(key);
            }
        };

        // 常规 ↔ 隐藏 互相切换
        const flipPokemonSlot = (id) => {
            const key = String(id);
            if (form.value.pokemons.some(n => String(n) === key)) {
                form.value.pokemons = form.value.pokemons.filter(n => String(n) !== key);
                if (!form.value.hiddenPokemons.some(n => String(n) === key)) form.value.hiddenPokemons.push(key);
            } else {
                form.value.hiddenPokemons = form.value.hiddenPokemons.filter(n => String(n) !== key);
                if (!form.value.pokemons.some(n => String(n) === key)) form.value.pokemons.push(key);
            }
        };

        const removePokemon = (id) => {
            const key = String(id);
            form.value.pokemons = form.value.pokemons.filter(n => String(n) !== key);
            form.value.hiddenPokemons = form.value.hiddenPokemons.filter(n => String(n) !== key);
        };

        // 保存天禀时，把勾选结果双向同步进精灵档案：
        //   常规 → 依次落位 vow.ability / vow.ability2（已占则填另一个）
        //   隐藏 → vow.hiddenAbility
        //   从勾选中移除的精灵，对应槽位上的该天禀会被清掉
        const syncTraitToVows = (item) => {
            const name = item.name;
            const effect = item.effect || '';
            const normal = new Set((item.pokemons || []).map(String));
            const hidden = new Set((item.hiddenPokemons || []).map(String));
            vows.value.forEach(vow => {
                const vid = String(vow.id == null ? '' : vow.id);
                if (!vid) return;
                if (vow.ability === name && !normal.has(vid)) { vow.ability = ''; vow.abilityEffect = ''; }
                if (vow.ability2 === name && !normal.has(vid)) { vow.ability2 = ''; vow.ability2Effect = ''; }
                if (vow.hiddenAbility === name && !hidden.has(vid)) { vow.hiddenAbility = ''; vow.hiddenAbilityEffect = ''; }
                if (normal.has(vid) && vow.ability !== name && vow.ability2 !== name) {
                    if (!vow.ability) { vow.ability = name; if (!vow.abilityEffect) vow.abilityEffect = effect; }
                    else { vow.ability2 = name; if (!vow.ability2Effect) vow.ability2Effect = effect; }
                }
                if (hidden.has(vid) && vow.hiddenAbility !== name) {
                    vow.hiddenAbility = name;
                    if (!vow.hiddenAbilityEffect) vow.hiddenAbilityEffect = effect;
                }
            });
            localStorage.setItem('vowmon_vows_data', JSON.stringify(vows.value));
            if (window.VowmonStore) VowmonStore.save('vows', { vows: vows.value });
        };

        /* ---------------------------------------------------------------- 同步 */
        const syncToGitHub = async () => {
            const cfg = config.value;
            if (!cfg.token || !cfg.owner) {
                VowmonDialog.alert('请先在「精灵管理 → 同步配置」里填写 Token 和用户名。', {
                    type: 'warning', title: '还没配置好'
                });
                return;
            }

            const repos = String(cfg.dataRepos || '')
                .split(/[\s,，]+/)
                .map(item => item.trim())
                .filter(Boolean);

            if (repos.length === 0) {
                VowmonDialog.toast('请先在「精灵管理 → 同步配置」里填写数据仓库名', 'warning', { duration: 3400 });
                return;
            }

            isSyncing.value = true;

            try {
                // 先取云端当前版本做差异预览（文件不存在 = 首次同步，视为空）
                const remoteBag = await GitHubSync.downloadJson(cfg.token, cfg.owner, repos[0], 'game/traits-data.json');
                const res = await VowmonDiff.review({
                    mode: 'push',
                    sourceLabel: '本机草稿',
                    targetLabel: '云端仓库（' + repos[0] + '）',
                    sections: [{
                        label: '天禀',
                        local: traits.value,
                        remote: remoteBag && Array.isArray(remoteBag.traits) ? remoteBag.traits : [],
                        key: t => t.id,
                        name: t => t.name || t.id
                    }]
                });
                if (!res.ok) {
                    if (res.empty) VowmonDialog.toast('本机与云端内容一致，无需同步', 'info', { duration: 2600 });
                    return;
                }

                const content = JSON.stringify({ traits: res.sections[0].merged }, null, 4) + '\n';
                for (const repo of repos) {
                    await GitHubSync.uploadFile(
                        cfg.token, cfg.owner, repo, 'game/traits-data.json',
                        content, 'update traits data'
                    );
                }
                // 全选（完整同步）才清「未同步」标记
                if (res.all && window.VowmonStore) VowmonStore.markSynced('traits');
                VowmonDialog.toast('已上传 ' + res.count + ' 处修改到 ' + repos.length + ' 个仓库', 'success');
            } catch (err) {
                VowmonDialog.alert('天禀数据同步失败，请检查 Token 权限和仓库名。', {
                    type: 'danger',
                    title: '同步失败',
                    detail: err && err.message ? err.message : String(err)
                });
            } finally {
                isSyncing.value = false;
            }
        };

        /* ---------------------------------------------------------------- 初始化 */
        onMounted(() => {
            const savedConfig = localStorage.getItem('vowmon_sync_config');
            if (savedConfig) {
                try {
                    const parsed = JSON.parse(savedConfig);
                    config.value = Object.assign({}, config.value, parsed);
                } catch (err) {
                    console.warn('同步配置解析失败', err);
                }
            }

            // VOW-187：数据来源顺序 —— 本机镜像 → 刚回源的全局数据 → 旧 localStorage key；选定后回写旧 key
            const readMirrorList = (key, field) => {
                try {
                    if (window.VowmonStore && typeof VowmonStore.getMirror === 'function') {
                        const m = VowmonStore.getMirror(key);
                        if (m && Array.isArray(m[field])) return m[field];
                    }
                } catch (e) { /* ignore */ }
                return null;
            };
            const mirrorVows = readMirrorList('vows', 'vows');
            if (mirrorVows) {
                vows.value = JSON.parse(JSON.stringify(mirrorVows));
            } else if (typeof allVowsData !== 'undefined') {
                vows.value = JSON.parse(JSON.stringify(allVowsData));
            } else {
                try {
                    vows.value = JSON.parse(localStorage.getItem('vowmon_vows_data') || localStorage.getItem('vowmon_pets_data') || 'null') || [];
                } catch (err) { vows.value = []; }
            }
            localStorage.setItem('vowmon_vows_data', JSON.stringify(vows.value));
            // 天禀持有者按编号查名 / 归一，索引要在 vows 就位后建
            vowIndex = VowLearner.createIndex(vows.value);

            const mirrorTraits = readMirrorList('traits', 'traits');
            if (mirrorTraits) {
                traits.value = normalizeTraitList(JSON.parse(JSON.stringify(mirrorTraits)));
            } else if (typeof allTraitsData !== 'undefined') {
                traits.value = normalizeTraitList(JSON.parse(JSON.stringify(allTraitsData)));
            } else {
                const savedTraits = localStorage.getItem('vowmon_traits_data');
                if (savedTraits) {
                    try {
                        traits.value = normalizeTraitList(JSON.parse(savedTraits));
                    } catch (err) {
                        console.warn('本地天禀数据解析失败，改用默认数据', err);
                        traits.value = [];
                    }
                }
            }
            localStorage.setItem('vowmon_traits_data', JSON.stringify(traits.value));

            // 点击「显示列」浮层以外的地方时收起面板。
            // 用捕获阶段 pointerdown：先于其它元素上的 @click.stop 执行（行内编辑/删除按钮、
            // 弹窗根节点等），按下即收；面板内的复选框在 .col-settings-wrap 里，不会被误收。
            document.addEventListener('pointerdown', (e) => {
                const el = e.target && e.target.closest ? e.target : null;
                if (!(el && el.closest('.col-settings-wrap'))) showColSettings.value = false;
            }, true);
        });

        // 弹窗关闭统一收口：遮罩点击 / Esc / 关闭按钮 都走这里（见 js/common-ui.js）
        const closeModal = (target) => {
            if (target === 'edit') showModal.value = false;
            else if (target === 'pokemon') showPokemonSearchModal.value = false;
        };

        // 从数据仓库拉取最新数据（数据仓库是唯一数据源，会覆盖本机草稿）
        const pullFromRepo = async () => {
            const cfg = config.value;
            const repo = String(cfg.dataRepos || '').split(/[\s,，]+/).map(s => s.trim()).filter(Boolean)[0];
            if (!cfg.token || !cfg.owner || !repo) {
                VowmonDialog.alert('请先在「精灵管理 → 同步配置」里填写 Token、用户名和数据仓库名', { type: 'warning', title: '还没配置好' });
                return;
            }
            isSyncing.value = true;
            try {
                const bag = await GitHubSync.downloadJson(cfg.token, cfg.owner, repo, 'game/traits-data.json');
                if (!bag || !Array.isArray(bag.traits)) throw new Error('仓库里没有 game/traits-data.json，或字段不是 traits 数组');

                // 弹出差异预览：每条修改可单独勾选是否覆盖本机
                const res = await VowmonDiff.review({
                    mode: 'pull',
                    sourceLabel: '云端仓库（' + repo + '）',
                    targetLabel: '本机草稿',
                    sections: [{
                        label: '天禀',
                        local: traits.value,
                        remote: bag.traits,
                        key: t => t.id,
                        name: t => t.name || t.id
                    }]
                });
                if (!res.ok) {
                    if (res.empty) VowmonDialog.toast('云端与本机内容一致，无需拉取', 'info', { duration: 2600 });
                    return;
                }

                traits.value = normalizeTraitList(JSON.parse(JSON.stringify(res.sections[0].merged)));
                localStorage.setItem('vowmon_traits_data', JSON.stringify(traits.value));
                if (res.all && window.VowmonStore) VowmonStore.replace('traits', { traits: traits.value });
                else if (window.VowmonStore) VowmonStore.save('traits', { traits: traits.value });
                VowmonDialog.toast('已拉取 ' + res.count + ' 处修改（共 ' + traits.value.length + ' 条天禀）', 'success', { duration: 3200 });
            } catch (err) {
                VowmonDialog.alert('拉取失败，请检查 Token 权限和仓库名。', {
                    type: 'danger', title: '拉取失败', detail: err && err.message ? err.message : String(err)
                });
            } finally {
                isSyncing.value = false;
            }
        };

        return {
            typeData: typeDataList,
            getTypeIcon, getTypeColor, toggleType,
            showColSettings, allColumns, visibleCols,
            traits,
            isSyncing,
            vowName,
            showModal,
            isEdit,
            form,
            pokemonsStr,
            deleteTargetName,
            showPokemonSearchModal,
            pokemonSearchInput,
            pokemonPage,
            filteredPokemons,
            paginatedPokemons,
            closeModal,
            openEditor,
            saveTrait,
            openDeleteConfirm,
            confirmDelete,
            openPokemonModal,
            isPokemonPicked, togglePokemonSelect, flipPokemonSlot, removePokemon,
            syncToGitHub,
            pullFromRepo
        };
    }
});

/* ------------------------------ 天禀表格子组件 ------------------------------
   整张表格抽成独立组件：父页面里打字 / 搜索 / 开弹窗等无关数据变化时，
   传进来的 props 不变，子组件直接跳过重渲染，表格越大收益越明显。
   （注意：不用 v-memo —— 它在 CDN 运行时编译 + HTML 内联模板下会崩，
   报 "Cannot read properties of undefined (reading 'memo')"。） */
app.component('trait-table', {
    props: {
        traits:      { type: Array, default: () => [] },
        visibleCols: { type: Array, default: () => [] },
        getColor:    { type: Function, required: true },
        getIcon:     { type: Function, required: true },
        vowName:     { type: Function, required: true },
        openEdit:    { type: Function, required: true },
        openDelete:  { type: Function, required: true }
    },
    template: `
        <table class="data-table">
            <thead>
                <tr>
                    <th v-if="visibleCols.includes('name')">天禀名称</th>
                    <th v-if="visibleCols.includes('types')">属性</th>
                    <th v-if="visibleCols.includes('pokemons')">拥有精灵</th>
                    <th v-if="visibleCols.includes('desc')">描述</th>
                    <th v-if="visibleCols.includes('effect')">效果</th>
                    <th style="text-align: right;">操作</th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="(trait, index) in traits" :key="trait.id || index">
                    <td v-if="visibleCols.includes('name')" style="font-weight: bold;">{{ trait.name }}</td>
                    <td v-if="visibleCols.includes('types')">
                        <div class="type-pill-cell">
                            <span class="type-pill" v-for="t in trait.types" :key="t" :style="{ backgroundColor: getColor(t) }">
                                <i :class="getIcon(t)"></i> {{ t }}
                            </span>
                        </div>
                    </td>
                    <td v-if="visibleCols.includes('pokemons')">
                        <span class="trait-owner-list">
                            <span class="trait-owner-pill" v-for="n in (trait.pokemons || []).slice(0, 2)" :key="n">{{ vowName(n) }}</span>
                            <span class="trait-owner-pill hidden" v-for="n in (trait.hiddenPokemons || []).slice(0, 2)" :key="'h' + n">★{{ vowName(n) }}</span>
                            <span v-if="((trait.pokemons || []).length + (trait.hiddenPokemons || []).length) > 4" style="color:#a0aec0; font-size:12px;">等 {{ (trait.pokemons || []).length + (trait.hiddenPokemons || []).length }} 只</span>
                            <span v-if="!((trait.pokemons || []).length + (trait.hiddenPokemons || []).length)" style="color:#cbd5e0; font-size:12px;">—</span>
                        </span>
                    </td>
                    <td v-if="visibleCols.includes('desc')" :title="trait.desc || '暂无描述'" :style="{ maxWidth: '220px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: trait.desc ? 'var(--text-main)' : 'var(--text-muted)' }">{{ trait.desc || '暂无描述' }}</td>
                    <td v-if="visibleCols.includes('effect')" style="max-width: 200px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">{{ trait.effect }}</td>
                    <td style="text-align: right; white-space: nowrap;">
                        <button class="action-btn edit-btn" @click.stop="openEdit(trait, index)"><i class="fa-solid fa-pen"></i> 编辑</button>
                        <button class="action-btn delete-btn" @click.stop="openDelete(index, trait.name)"><i class="fa-solid fa-trash-can"></i> 删除</button>
                    </td>
                </tr>
            </tbody>
        </table>
    `
});

app.mount('#app');
});
