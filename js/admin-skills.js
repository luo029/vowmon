/* ==========================================================================
   Vowmon Wiki 后台 —— 招式管理逻辑
   --------------------------------------------------------------------------
   数据链路（与 admin.js 保持一致）：
     编辑 -> 写入 localStorage['vowmon_skills_data']
          -> 点「一键同步」把 skills-data.js 推到 GitHub 数据仓库
          -> 前台 skills.html 读取同源 skills-data.js 生效
   ========================================================================== */

const { createApp, ref, computed, onMounted, watch } = Vue;

// 招式分类只保留三类：物理 / 特殊 / 变化。
// 分类名取自 category-config.js（唯一来源），本文件不再写死。
// 兼容早期数据里的旧叫法，加载时统一映射成新分类。
const SKILL_CATEGORIES = categoryNames;
const CATEGORY_ALIAS = {
    '物攻': '物理', '物理': '物理',
    '魔攻': '特殊', '特殊': '特殊',
    '防御': '变化', '状态': '变化', '变化': '变化'
};
const normalizeCategory = (c) => CATEGORY_ALIAS[c] || SKILL_CATEGORIES[0];
VowmonData.ready(['skills','vows'], { fresh: true }).then(function () {

createApp({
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
        const skills = ref([]);
        const isSyncing = ref(false);

        // learners / stoneLearners 统一存图鉴编号；旧数据里的名字 / {id} 写法由共用解析器归一。
        const vowIndex = VowLearner.createIndex(window.allVowsData || []);
        // 解析失败被丢弃的引用：打开编辑时提示，避免“静默少一只”
        const learnerIssues = ref([]);

        /* ---------------------------------------------------------------- 弹窗 */
        const showModal = ref(false);
        const isEdit = ref(false);
        const editIndex = ref(-1);
        const activeDropdown = ref('');

        const deleteTargetIndex = ref(-1);
        const deleteTargetName = ref('');

        const defaultForm = () => ({
            id: '',
            name: '',
            type: '一般',
            category: SKILL_CATEGORIES[0],
            cost: 0,
            power: 0,
            tags: [],
            learners: [],        // 种族招式（所属阶元自带，到等级自动领悟）的图鉴编号列表
            stoneLearners: [],   // 学习招式（无法自行领悟，靠招式石学会）的图鉴编号列表
            origin: '',          // 原型 / 取材自（自由填写，默认空）
            effect: ''
        });

        const form = ref(defaultForm());

        // 把一批招式规整：category 归一到三类、tags / learners 保证是合法字符串数组。
        // 注意：自定义标签不一定在内置 tagNames 里，这里不能再按 tagNames 过滤，
        // 否则用户新建的标签会在加载时被清掉。
        const toNameList = (v) => Array.isArray(v)
            ? v.map(t => String(t)).filter(t => t && t.trim())
            : [];
        const normalizeSkills = (list) => (list || []).map((item, i) => {
            const res = VowLearner.resolveSkill(item, vowIndex, i + 1);
            return {
                ...item,
                category: normalizeCategory(item.category),
                tags: toNameList(item.tags),
                learners: res.self,
                stoneLearners: res.stone,
                origin: String(item.origin || '').trim()
            };
        });

        /* ------------------------------------------------------------ 标签库 */
        // 完整标签库（内置 + 用户自定义/删除后的结果），持久化到 localStorage。
        const tagLibrary = ref(getTagLibrary());
        const tagQuery = ref('');
        const showTagDropdown = ref(false);

        // 候选标签：排除已选、按搜索词过滤
        const filteredTagOptions = computed(() => {
            const q = tagQuery.value.trim().toLowerCase();
            const selected = form.value.tags || [];
            return tagLibrary.value.filter(t =>
                !selected.includes(t.name) && (!q || t.name.toLowerCase().includes(q))
            );
        });
        // 搜索词对应的「新建标签」是否存在（库里没有且未选中）
        const canCreateTag = computed(() => {
            const q = tagQuery.value.trim();
            if (!q) return false;
            if (tagLibrary.value.some(t => t.name === q)) return false;
            return !(form.value.tags || []).includes(q);
        });

        const persistTagLibrary = () => {
            saveTagLibrary(tagLibrary.value);
        };

        // 从搜索词新建标签并加入当前招式
        const createTag = () => {
            const name = tagQuery.value.trim();
            if (!name) return;
            if (!tagLibrary.value.some(t => t.name === name)) {
                tagLibrary.value.push(makeCustomTag(name));
                persistTagLibrary();
            }
            toggleTag(name);
            tagQuery.value = '';
            showTagDropdown.value = true;
        };

        // 从标签库删除标签，并同步清理所有招式中已使用该标签的记录
        const deleteTag = (name) => {
            VowmonDialog.confirm(
                `确定删除标签「${VowmonDialog.esc(name)}」吗？<br>该标签会从标签库和所有已使用它的招式中移除。`,
                { type: 'danger', title: '删除标签', okText: '删除', html: true }
            ).then((ok) => {
                if (!ok) return;
                tagLibrary.value = tagLibrary.value.filter(t => t.name !== name);
                persistTagLibrary();
                skills.value.forEach(s => {
                    if (Array.isArray(s.tags)) s.tags = s.tags.filter(t => t !== name);
                });
                if (form.value.tags) form.value.tags = form.value.tags.filter(t => t !== name);
                saveLocal();
                VowmonDialog.toast('标签已删除', 'success');
            });
        };

        // 标签多选：点选切换
        const toggleTag = (name) => {
            const i = form.value.tags.indexOf(name);
            if (i > -1) form.value.tags.splice(i, 1);
            else form.value.tags.push(name);
        };

        /* ------------------------------------------------------------ 显示列 */
        const showColSettings = ref(false);
        const allColumns = {
            name: '招式名称', type: '属性', category: '分类',
            cost: '能耗', power: '威力', tags: '标签', learners: '可学精灵', effect: '效果'
        };
        // 显示列状态持久化：localStorage['vowmon_skills_visible_cols']
        // 未存过 -> 返回 null（用默认全选）；存过 -> 返回数组（可能是空数组，代表用户全取消）
        const COLS_KEY = 'vowmon_skills_visible_cols';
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
        // 属性图标 / 颜色，取自 type-config.js（全局唯一来源）
        const getTypeIcon = (name) => (typeDataList.find(t => t.name === name)?.icon) || 'fa-solid fa-circle';
        const getTypeColor = (name) => (typeDataList.find(t => t.name === name)?.color) || '#cbd5e0';

        const nextSkillId = () => {
            let max = 0;
            skills.value.forEach(item => {
                const num = parseInt(String(item.id || '').replace(/\D/g, ''), 10);
                if (!isNaN(num) && num > max) max = num;
            });
            return 's' + String(max + 1).padStart(3, '0');
        };

        const saveLocal = () => {
            localStorage.setItem('vowmon_skills_data', JSON.stringify(skills.value));
            // 写入本机镜像：前台（同一台电脑）立刻就能看到这次改动
            if (window.VowmonStore) VowmonStore.save('skills', { skills: skills.value });
        };

        /* ---------------------------------------------------- 可学精灵选择 */
        // 精灵池（来自 game/vow-data.json），支持按属性筛选 + 勾选 + 全选/取消全选
        const vows = ref([]);
        const learnerFilter = ref('');   // '' = 全部属性；否则为属性名
        const learnerSearch = ref('');   // 按名称/编号搜索

        const learnerPool = computed(() => (vows.value || []).map(p => ({
            id: p.id,
            name: String(p.name || ''),
            types: Array.isArray(p.types) ? p.types : []
        })).filter(p => p.name));

        const filteredLearnerVows = computed(() => {
            let list = learnerPool.value;
            if (learnerFilter.value) list = list.filter(p => p.types.includes(learnerFilter.value));
            const q = learnerSearch.value.trim();
            if (q) list = list.filter(p => p.name.includes(q) || String(p.id || '').includes(q));
            return list;
        });

        const learnerKey = (v) => String(v == null ? '' : v);

        const hasLearner = (id) =>
            (form.value.learners || []).includes(learnerKey(id)) ||
            (form.value.stoneLearners || []).includes(learnerKey(id));

        // 学习方式：'self' = 种族招式；'stone' = 学习招式（无法自行领悟）
        const learnMode = (id) =>
            (form.value.stoneLearners || []).includes(learnerKey(id)) ? 'stone' : 'self';

        // 勾选/取消勾选：勾上默认归入「种族招式」；取消时两个列表都移除
        const toggleLearner = (id) => {
            const key = learnerKey(id);
            if (!Array.isArray(form.value.learners)) form.value.learners = [];
            if (!Array.isArray(form.value.stoneLearners)) form.value.stoneLearners = [];
            const inSelf = form.value.learners.includes(key);
            const inStone = form.value.stoneLearners.includes(key);
            if (inSelf || inStone) {
                form.value.learners = form.value.learners.filter(n => n !== key);
                form.value.stoneLearners = form.value.stoneLearners.filter(n => n !== key);
            } else {
                form.value.learners.push(key);
            }
        };

        // 种族招式 ↔ 学习招式 互相切换
        const toggleStoneLearner = (id) => {
            const key = learnerKey(id);
            if (!Array.isArray(form.value.learners)) form.value.learners = [];
            if (!Array.isArray(form.value.stoneLearners)) form.value.stoneLearners = [];
            if (form.value.stoneLearners.includes(key)) {
                form.value.stoneLearners = form.value.stoneLearners.filter(n => n !== key);
                if (!form.value.learners.includes(key)) form.value.learners.push(key);
            } else {
                form.value.learners = form.value.learners.filter(n => n !== key);
                form.value.stoneLearners.push(key);
            }
        };

        // 全选：把当前筛选出的精灵全部加入「种族招式」
        const selectAllLearners = () => {
            if (!Array.isArray(form.value.learners)) form.value.learners = [];
            filteredLearnerVows.value.forEach(p => {
                if (!hasLearner(p.id)) form.value.learners.push(learnerKey(p.id));
            });
        };

        // 取消全选：把当前筛选出的精灵全部移除（两个列表都清，只影响可见范围）
        const clearLearners = () => {
            const ids = new Set(filteredLearnerVows.value.map(p => learnerKey(p.id)));
            if (Array.isArray(form.value.learners)) {
                form.value.learners = form.value.learners.filter(n => !ids.has(n));
            }
            if (Array.isArray(form.value.stoneLearners)) {
                form.value.stoneLearners = form.value.stoneLearners.filter(n => !ids.has(n));
            }
        };

        // 当前筛选范围内是否已全部勾选（控制全选/取消按钮提示）
        const allFilteredSelected = computed(() => {
            const list = filteredLearnerVows.value;
            if (!list.length) return false;
            return list.every(p => hasLearner(p.id));
        });

        // learners / stoneLearners 可能存图鉴编号、名字或 { id } 旧写法；跨组合并去重后再计数 / 显示
        const learnerIds = (skill) => {
            const raw = [].concat((skill && skill.learners) || [], (skill && skill.stoneLearners) || []);
            const out = [];
            const seen = new Set();
            raw.forEach(v => {
                const key = String(v == null ? '' : (typeof v === 'object' ? (v.id ?? v.code ?? v.name ?? '') : v)).trim();
                if (key && !seen.has(key)) {
                    seen.add(key);
                    out.push(key);
                }
            });
            return out;
        };
        // 存的是编号，列表仍显示精灵名（编号在精灵库里查不到时原样显示编号）
        const learnerNames = (skill) => learnerIds(skill).map(id => VowLearner.nameOf(id, vowIndex) || id);
        const learnerTitle = (skill) => learnerNames(skill).join('、');
        const learnerPreview = (skill) => {
            const names = learnerNames(skill);
            return names.slice(0, 3).join('、') + (names.length > 3 ? ' 等' : '');
        };

        /* ---------------------------------------------------------------- 编辑 */
        const openEditor = (skill, index) => {
            if (skill && typeof index === 'number') {
                isEdit.value = true;
                editIndex.value = index;
                const raw = JSON.parse(JSON.stringify(skill));
                const res = VowLearner.resolveSkill(raw, vowIndex, index + 1);
                form.value = { ...raw, learners: res.self, stoneLearners: res.stone };
                learnerIssues.value = res.errors;
                if (!Array.isArray(form.value.learners)) form.value.learners = [];
                if (!Array.isArray(form.value.stoneLearners)) form.value.stoneLearners = [];
                if (form.value.origin == null) form.value.origin = '';
            } else {
                isEdit.value = false;
                editIndex.value = -1;
                form.value = defaultForm();
                form.value.id = nextSkillId();
                learnerIssues.value = [];
            }
            learnerFilter.value = '';
            activeDropdown.value = '';
            tagQuery.value = '';
            showTagDropdown.value = false;
            showModal.value = true;
        };

        const saveSkill = () => {
            if (!form.value.name || !String(form.value.name).trim()) {
                VowmonDialog.toast('请填写招式名称', 'warning');
                return;
            }
            const item = JSON.parse(JSON.stringify(form.value));
            item.name = String(item.name).trim();
            item.cost = Number(item.cost) || 0;
            item.power = Number(item.power) || 0;
            item.category = normalizeCategory(item.category);
            item.tags = toNameList(item.tags);
            const selfRes = VowLearner.resolveList(item.learners, vowIndex);
            const stoneRes = VowLearner.resolveList(item.stoneLearners, vowIndex);
            if (selfRes.errors.length || stoneRes.errors.length) {
                console.warn('[VowLearner] 保存招式 ' + item.id + ' 时丢弃了 ' +
                    (selfRes.errors.length + stoneRes.errors.length) + ' 项无法解析的 learners，请先修精灵库');
            }
            item.learners = selfRes.ids;
            item.stoneLearners = stoneRes.ids;
            item.origin = String(item.origin || '').trim();   // 原型 / 取材自，默认留空
            if (!item.id) item.id = nextSkillId();

            if (isEdit.value && editIndex.value > -1) {
                skills.value.splice(editIndex.value, 1, item);
            } else {
                skills.value.unshift(item);
            }

            saveLocal();
            showModal.value = false;
        };

        /* ---------------------------------------------------------------- 删除 */
        const openDeleteConfirm = (index, name) => {
            deleteTargetIndex.value = index;
            deleteTargetName.value = name;
            VowmonDialog.confirm(
                `确定要删除招式 <strong>${VowmonDialog.esc(name)}</strong> 吗？`,
                { type: 'danger', title: '确认删除', okText: '确认删除', cancelText: '再想想', html: true }
            ).then((ok) => {
                if (ok) confirmDelete();
            });
        };

        const confirmDelete = () => {
            if (deleteTargetIndex.value > -1) {
                skills.value.splice(deleteTargetIndex.value, 1);
                saveLocal();
                VowmonDialog.toast('已删除', 'success');
            }
            deleteTargetIndex.value = -1;
        };

        // 弹窗关闭统一收口：遮罩点击 / Esc / 关闭按钮 都走这里（见 js/common-ui.js）
        const closeModal = (target) => {
            if (target === 'edit') showModal.value = false;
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
                const remoteBag = await GitHubSync.downloadJson(cfg.token, cfg.owner, repos[0], 'game/skills-data.json');
                const res = await VowmonDiff.review({
                    mode: 'push',
                    sourceLabel: '本机草稿',
                    targetLabel: '云端仓库（' + repos[0] + '）',
                    sections: [{
                        label: '招式',
                        local: skills.value,
                        remote: remoteBag && Array.isArray(remoteBag.skills) ? remoteBag.skills : [],
                        key: s => s.id,
                        name: s => s.name || s.id
                    }]
                });
                if (!res.ok) {
                    if (res.empty) VowmonDialog.toast('本机与云端内容一致，无需同步', 'info', { duration: 2600 });
                    return;
                }

                const content = JSON.stringify({ skills: res.sections[0].merged }, null, 4) + '\n';
                for (const repo of repos) {
                    await GitHubSync.uploadFile(
                        cfg.token, cfg.owner, repo, 'game/skills-data.json',
                        content, 'update skills data'
                    );
                }
                // 全选（完整同步）才清「未同步」标记
                if (res.all && window.VowmonStore) VowmonStore.markSynced('skills');
                VowmonDialog.toast('已上传 ' + res.count + ' 处修改到 ' + repos.length + ' 个仓库', 'success');
            } catch (err) {
                VowmonDialog.alert('招式数据同步失败，请检查 Token 权限和仓库名。', {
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
            const mirrorSkills = readMirrorList('skills', 'skills');
            if (mirrorSkills) {
                skills.value = normalizeSkills(mirrorSkills);
            } else if (typeof allSkillsData !== 'undefined') {
                skills.value = normalizeSkills(allSkillsData);
            } else {
                try {
                    const savedData = localStorage.getItem('vowmon_skills_data');
                    skills.value = normalizeSkills(savedData ? JSON.parse(savedData) : []);
                } catch (err) {
                    console.warn('本地招式数据解析失败，改用默认数据', err);
                    skills.value = normalizeSkills([]);
                }
            }
            localStorage.setItem('vowmon_skills_data', JSON.stringify(skills.value));

            // 精灵池：给「可学精灵」选择器用（ready(['skills','vows']) 已保证 allVowsData 就绪）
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

            // 点击「显示列」浮层/标签选择器以外的地方时收起对应面板。
            // 注意：这里用捕获阶段（true），是先于目标元素上的 @click.stop 执行的，
            // 所以必须自己判断点击是否落在面板内部——之前无条件 showColSettings=false，
            // 会导致在复选框上的每一次点击都被当成「外部点击」把面板收起，
            // 复选框的默认勾选/取消被中途打断，表现为「要点好几次才生效」。
            document.addEventListener('click', (e) => {
                const el = e.target && e.target.closest ? e.target : null;
                if (!(el && el.closest('.col-settings-wrap'))) showColSettings.value = false;
                // 点击标签选择器以外时收起候选下拉（捕获到 document，绕过 modal 的 @click.stop）
                if (!(el && el.closest('.tag-selector'))) showTagDropdown.value = false;
            }, true);

            // 其它自定义下拉的关闭统一由 js/common-ui.js 处理（VowmonDropdown）
        });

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
                const bag = await GitHubSync.downloadJson(cfg.token, cfg.owner, repo, 'game/skills-data.json');
                if (!bag || !Array.isArray(bag.skills)) throw new Error('仓库里没有 game/skills-data.json，或字段不是 skills 数组');

                // 弹出差异预览：每条修改可单独勾选是否覆盖本机
                const res = await VowmonDiff.review({
                    mode: 'pull',
                    sourceLabel: '云端仓库（' + repo + '）',
                    targetLabel: '本机草稿',
                    sections: [{
                        label: '招式',
                        local: skills.value,
                        remote: bag.skills,
                        key: s => s.id,
                        name: s => s.name || s.id
                    }]
                });
                if (!res.ok) {
                    if (res.empty) VowmonDialog.toast('云端与本机内容一致，无需拉取', 'info', { duration: 2600 });
                    return;
                }

                skills.value = normalizeSkills(res.sections[0].merged);
                localStorage.setItem('vowmon_skills_data', JSON.stringify(skills.value));
                if (res.all && window.VowmonStore) VowmonStore.replace('skills', { skills: skills.value });
                else if (window.VowmonStore) VowmonStore.save('skills', { skills: skills.value });
                VowmonDialog.toast('已拉取 ' + res.count + ' 处修改（共 ' + skills.value.length + ' 条招式）', 'success', { duration: 3200 });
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
            formatPower: window.VowPower.formatPower,
            skillCategories: SKILL_CATEGORIES,
            tagLibrary, tagQuery, showTagDropdown, filteredTagOptions, canCreateTag,
            createTag, deleteTag, toggleTag,
            getTypeIcon, getTypeColor,
            getCategoryIcon, getCategoryColor,
            getTagIcon, getTagColor,
            learnerFilter, learnerSearch, filteredLearnerVows,
            hasLearner, learnMode, toggleLearner, toggleStoneLearner,
            selectAllLearners, clearLearners, allFilteredSelected,
            learnerIssues, learnerIds, learnerTitle, learnerPreview,
            showColSettings, allColumns, visibleCols,
            config,
            skills,
            isSyncing,
            showModal,
            isEdit,
            form,
            activeDropdown,
            deleteTargetName,
            closeModal,
            openEditor,
            saveSkill,
            openDeleteConfirm,
            confirmDelete,
            syncToGitHub,
            pullFromRepo
        };
    }
}).mount('#app');
});
