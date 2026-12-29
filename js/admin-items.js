/* ==========================================================================
   Vowmon Wiki 后台 —— 物品管理逻辑
   --------------------------------------------------------------------------
   数据链路（与招式 / 天禀后台保持一致）：
     编辑 -> 写入 localStorage['vowmon_items_data']
          -> 点「一键同步」把 items-data.js 推到 GitHub 数据仓库
          -> 前台 items.html 读取同源 items-data.js 生效

   物品字段见 README「物品（item）」一节；分组 / 类型取自 js/item-config.js（唯一来源）。
   ========================================================================== */

const { createApp, ref, computed, onMounted, watch } = Vue;
VowmonData.ready(['items'], { fresh: true }).then(function () {

createApp({
    setup() {
        /* ------------------------------------------------------------ 同步配置 */
        const config = ref({
            token: '',
            owner: '',
            dataRepos: 'vowmon_data',
            imgRepos: 'vowmon_imgs',
            imgCdnBase: '',
            imgSize: 512
        });

        /* ---------------------------------------------------------------- 数据 */
        const items = ref([]);
        const isSyncing = ref(false);

        /* ---------------------------------------------------------------- 弹窗 */
        const showModal = ref(false);
        const isEdit = ref(false);
        const editIndex = ref(-1);
        const activeDropdown = ref('');

        const deleteTargetIndex = ref(-1);
        const deleteTargetName = ref('');

        const isUploading = ref(false);
        const iconFileInput = ref(null);
        const imagesFileInput = ref(null);
        const isImageUploading = ref(false);

        const defaultForm = () => ({
            id: '',
            name: '',
            kind: itemKinds[0],
            group: itemGroups[0].name,
            category: '',
            icon: '',
            iconClass: '',
            color: '',
            desc: '',
            obtain: [],
            price: '',      // 价格数字，可留空
            currency: ITEM_DEFAULT_CURRENCY,   // 价格货币，默认联盟币，可自定义
            origin: '',      // 原型 / 取材自（自由填写，默认空）
            images: [],      // 附图（不含主图 icon 的仓库路径数组）
            baseItemId: ''   // 定制原型：指向默认物品 id；空 = 默认物品
        });

        const form = ref(defaultForm());
        const obtainText = ref('');

        /* ----------------------------------- 类型 / 分组 / 细分类（可自定义列表） */
        // 存的是「完整列表」，所以删掉就是真删掉；同步时会整份写回 data/items-data.js。
        const KINDS_KEY = 'vowmon_item_kinds';
        const GROUPS_KEY = 'vowmon_item_groups';
        const CATS_KEY = 'vowmon_item_categories';
        const CURR_KEY = 'vowmon_item_currencies';

        const kinds = ref([]);
        const groups = ref([]);
        const categories = ref([]);
        const currencies = ref([]);
        // 物品数据 + 自定义类型/分组/细分类/货币 一起写进本机镜像，前台立刻可见
        const saveMirror = () => {
            if (!window.VowmonStore) return;
            VowmonStore.save('items', {
                kinds: kinds.value,
                groups: groups.value,
                categories: categories.value,
                currencies: currencies.value,
                items: items.value
            });
        };
        const pickQuery = ref({ kind: '', group: '', category: '', currency: '', baseItem: '' });
        // 分组图标：选中的图标（新建分组时用它，已有分组时点一下直接改）
        const iconDraft = ref(ITEM_DEFAULT_GROUP_ICON);
        const groupIconPresets = ITEM_GROUP_ICONS;

        const readStoredList = (key) => {
            try {
                const raw = localStorage.getItem(key);
                if (raw === null) return null;
                const val = JSON.parse(raw);
                return Array.isArray(val) ? val : null;
            } catch (err) {
                console.warn('自定义列表解析失败：' + key, err);
                return null;
            }
        };

        // VOW-187：本机镜像（拉取 / 保存后的最新本机数据）；没有 VowmonStore 或没存过就返回 null
        const readMirrorBag = () => {
            try {
                if (window.VowmonStore && typeof VowmonStore.getMirror === 'function') {
                    const m = VowmonStore.getMirror('items');
                    if (m && typeof m === 'object' && !Array.isArray(m)) return m;
                }
            } catch (e) { /* ignore */ }
            return null;
        };
        // 从一组候选里挑第一个非空数组（来源顺序：刚拉取的合并结果 → 本机镜像 → 刚回源的全局数据 → 旧 localStorage key）
        const pickList = (...cands) => {
            for (const c of cands) {
                if (Array.isArray(c) && c.length) return c;
            }
            return [];
        };

        // 只写旧 localStorage key + 同步给 item-config（图标 / 配色 / 归一都依赖它）；不碰镜像 / 脏标记
        const persistPickersLocal = () => {
            localStorage.setItem(KINDS_KEY, JSON.stringify(kinds.value));
            localStorage.setItem(GROUPS_KEY, JSON.stringify(groups.value));
            localStorage.setItem(CATS_KEY, JSON.stringify(categories.value));
            localStorage.setItem(CURR_KEY, JSON.stringify(currencies.value));
            setItemKinds(kinds.value);
            setItemGroups(groups.value);
            setItemCategories(categories.value);
            setItemCurrencies(currencies.value);
        };

        // 写盘 + 写本机镜像（会标「有未同步修改」）—— 真正编辑类型 / 分组 / 细分类 / 货币时用
        const persistPickers = () => {
            persistPickersLocal();
            saveMirror();
        };

        // 初始化四个可选列表：
        //   来源顺序（VOW-187）：opts.fromSource（刚拉取的合并结果）→ 本机镜像 → 刚回源的全局列表（item-config）→ 旧 localStorage key → 兜底
        //   opts.markDirty === false 时只回写旧 key，不写镜像（页面打开 / 拉取清脏由调用方决定）
        const initPickers = (opts) => {
            const o = opts || {};
            const fromSource = o.fromSource || {};
            const mirror = readMirrorBag();

            kinds.value = pickList(fromSource.kinds, mirror && mirror.kinds, itemKinds, readStoredList(KINDS_KEY))
                .map(k => String(k == null ? '' : k).trim()).filter(Boolean);

            const srcGroups = pickList(fromSource.groups, mirror && mirror.groups, itemGroups, readStoredList(GROUPS_KEY));
            groups.value = srcGroups.map(g => {
                if (typeof g === 'string') return makeItemGroup(g);
                const name = String((g && g.name) || '').trim();
                if (!name) return null;
                return {
                    name,
                    icon: (g && g.icon) || ITEM_DEFAULT_GROUP_ICON,
                    color: (g && g.color) || makeItemGroup(name).color
                };
            }).filter(Boolean);

            // 细分类：优先内置 10 类（itemCategories，data-loader 已用云端列表回写）；都没有时从现有物品里收集
            const storedCats = readStoredList(CATS_KEY);
            const catSrc = pickList(fromSource.categories, mirror && mirror.categories, typeof itemCategories !== 'undefined' ? itemCategories : null, storedCats);
            categories.value = catSrc.length
                ? catSrc.map(c => String(c == null ? '' : c).trim()).filter(Boolean)
                : Array.from(new Set(items.value.map(it => it.category).filter(Boolean)));

            // 货币：镜像 / 全局内置表（默认联盟币）→ 旧 key
            const storedCurr = readStoredList(CURR_KEY);
            const currSrc = pickList(fromSource.currencies, mirror && mirror.currencies, itemCurrencies, storedCurr);
            const currList = Array.from(new Set(currSrc.map(c => String(c == null ? '' : c).trim()).filter(Boolean)));
            // 物品里用过但列表里没有的货币（例如从仓库拉下来的新货币）先补回来，别把数据洗掉
            items.value.forEach(it => {
                const c = String(it.currency || '').trim() || ITEM_DEFAULT_CURRENCY;
                if (!currList.includes(c)) currList.push(c);
            });
            if (!currList.includes(ITEM_DEFAULT_CURRENCY)) currList.unshift(ITEM_DEFAULT_CURRENCY);
            currencies.value = currList.length ? currList : [ITEM_DEFAULT_CURRENCY];

            if (!kinds.value.length) kinds.value = ITEM_BUILTIN_KINDS.slice();
            if (!groups.value.length) groups.value = ITEM_BUILTIN_GROUPS.map(g => Object.assign({}, g));
            if (!currencies.value.length) currencies.value = [ITEM_DEFAULT_CURRENCY];

            persistPickersLocal();
            if (o.markDirty !== false) saveMirror();
        };

        /* ------------------------------- 选择器交互 */
        const closePick = () => {
            activeDropdown.value = '';
            pickQuery.value = { kind: '', group: '', category: '', currency: '' };
        };

        const togglePick = (name) => {
            if (activeDropdown.value === name) { closePick(); return; }
            activeDropdown.value = name;
            pickQuery.value = { kind: '', group: '', category: '', currency: '' };
            if (name === 'group') iconDraft.value = getItemGroupIcon(form.value.group);
        };

        const matchQuery = (text, q) => !q || String(text).toLowerCase().includes(q);

        const filteredKinds = computed(() => {
            const q = pickQuery.value.kind.trim().toLowerCase();
            return kinds.value.filter(k => matchQuery(k, q));
        });
        const filteredGroups = computed(() => {
            const q = pickQuery.value.group.trim().toLowerCase();
            return groups.value.filter(g => matchQuery(g.name, q));
        });
        const filteredCategories = computed(() => {
            const q = pickQuery.value.category.trim().toLowerCase();
            return categories.value.filter(c => matchQuery(c, q));
        });
        const filteredCurrencies = computed(() => {
            const q = pickQuery.value.currency.trim().toLowerCase();
            return currencies.value.filter(c => matchQuery(c, q));
        });

        const canCreateKind = computed(() => {
            const name = pickQuery.value.kind.trim();
            return !!name && !kinds.value.includes(name);
        });
        const canCreateGroup = computed(() => {
            const name = pickQuery.value.group.trim();
            return !!name && !groups.value.some(g => g.name === name);
        });
        const canCreateCategory = computed(() => {
            const name = pickQuery.value.category.trim();
            return !!name && !categories.value.includes(name);
        });
        const canCreateCurrency = computed(() => {
            const name = pickQuery.value.currency.trim();
            return !!name && !currencies.value.includes(name);
        });

        const kindUsage = (name) => items.value.filter(it => it.kind === name).length;
        const groupUsage = (name) => items.value.filter(it => it.group === name).length;
        const currencyUsage = (name) => items.value.filter(it => (it.currency || ITEM_DEFAULT_CURRENCY) === name).length;

        /* ------------------------------------- 类型 */
        const addKind = () => {
            const name = pickQuery.value.kind.trim();
            if (!name) return;
            if (!kinds.value.includes(name)) {
                kinds.value = kinds.value.concat(name);
                persistPickers();
            }
            form.value.kind = name;
            closePick();
        };

        const removeKind = async (name) => {
            if (kinds.value.length <= 1) {
                VowmonDialog.toast('至少要保留一个类型', 'warning');
                return;
            }
            const used = kindUsage(name);
            const rest = kinds.value.filter(k => k !== name);
            const label = VowmonDialog.esc(name);
            if (used) {
                const ok = await VowmonDialog.confirm(
                    `「${label}」下还有 <strong>${used}</strong> 个物品，删除后它们会归到「${VowmonDialog.esc(rest[0])}」。`,
                    { type: 'danger', title: '删除类型', okText: '删除', html: true }
                );
                if (!ok) return;
                items.value.forEach(it => { if (it.kind === name) it.kind = rest[0]; });
                saveLocal();
            } else {
                const ok = await VowmonDialog.confirm(`确定删除类型「${label}」？`, {
                    type: 'danger', title: '删除类型', okText: '删除', html: true
                });
                if (!ok) return;
            }
            kinds.value = rest;
            if (form.value.kind === name) form.value.kind = rest[0];
            persistPickers();
            VowmonDialog.toast('类型已删除', 'success');
        };

        /* ------------------------------------- 分组 */
        // 当前分组用的图标：已有分组读它自己的，新建时读刚选的
        const currentGroupIcon = computed(() => {
            const hit = groups.value.find(g => g.name === form.value.group);
            return hit ? hit.icon : iconDraft.value;
        });

        // 点图标：已有分组直接改并落盘；新建分组先记着，等 addGroup 用
        const chooseGroupIcon = (icon) => {
            iconDraft.value = icon;
            const idx = groups.value.findIndex(g => g.name === form.value.group);
            if (idx > -1) {
                const old = groups.value[idx].icon;
                groups.value = groups.value.map((g, i) => (i === idx ? Object.assign({}, g, { icon }) : g));
                persistPickers();
                if (form.value.iconClass === old) form.value.iconClass = icon;
            } else {
                form.value.iconClass = icon;
            }
        };

        const addGroup = () => {
            const name = pickQuery.value.group.trim();
            if (!name) return;
            if (!groups.value.some(g => g.name === name)) {
                const grp = makeItemGroup(name);
                grp.icon = iconDraft.value || grp.icon;
                groups.value = groups.value.concat(grp);
                persistPickers();
            }
            form.value.group = name;
            resetIconFont();
            closePick();
        };

        const removeGroup = async (name) => {
            if (groups.value.length <= 1) {
                VowmonDialog.toast('至少要保留一个分组', 'warning');
                return;
            }
            const used = groupUsage(name);
            const rest = groups.value.filter(g => g.name !== name);
            const fallback = (rest.find(g => g.name === ITEM_FALLBACK_GROUP.name) || rest[0]).name;
            const label = VowmonDialog.esc(name);
            if (used) {
                const ok = await VowmonDialog.confirm(
                    `「${label}」下还有 <strong>${used}</strong> 个物品，删除后它们会归到「${VowmonDialog.esc(fallback)}」。`,
                    { type: 'danger', title: '删除分组', okText: '删除', html: true }
                );
                if (!ok) return;
                items.value.forEach(it => { if (it.group === name) it.group = fallback; });
                saveLocal();
            } else {
                const ok = await VowmonDialog.confirm(`确定删除分组「${label}」？`, {
                    type: 'danger', title: '删除分组', okText: '删除', html: true
                });
                if (!ok) return;
            }
            groups.value = rest;
            if (form.value.group === name) {
                form.value.group = fallback;
                resetIconFont();
            }
            persistPickers();
            VowmonDialog.toast('分组已删除', 'success');
        };

        /* ------------------------------------- 细分类 */
        const addCategory = () => {
            const name = pickQuery.value.category.trim();
            if (!name) return;
            if (!categories.value.includes(name)) {
                categories.value = categories.value.concat(name);
                persistPickers();
            }
            form.value.category = name;
            closePick();
        };

        // 从建议列表里移除，不动已经有这个细分类的物品
        const removeCategory = (name) => {
            categories.value = categories.value.filter(c => c !== name);
            if (form.value.category === name) form.value.category = '';
            persistPickers();
            VowmonDialog.toast('细分类已移除', 'success');
        };

        /* ------------------------------------- 货币 */
        const addCurrency = () => {
            const name = pickQuery.value.currency.trim();
            if (!name) return;
            if (!currencies.value.includes(name)) {
                currencies.value = currencies.value.concat(name);
                persistPickers();
            }
            form.value.currency = name;
            closePick();
        };

        // 删除货币：用到它的物品回落到联盟币（基准货币不允许删除）
        const removeCurrency = async (name) => {
            if (name === ITEM_DEFAULT_CURRENCY) {
                VowmonDialog.toast('联盟币是基准货币，不能删除', 'warning');
                return;
            }
            if (currencies.value.length <= 1) {
                VowmonDialog.toast('至少要保留一种货币', 'warning');
                return;
            }
            const used = currencyUsage(name);
            const label = VowmonDialog.esc(name);
            const ok = await VowmonDialog.confirm(
                used
                    ? `「${label}」还被 <strong>${used}</strong> 个物品使用，删除后这些物品的价格会改回联盟币。`
                    : `确定删除货币「${label}」？`,
                { type: 'danger', title: '删除货币', okText: '删除', html: true }
            );
            if (!ok) return;
            if (used) {
                items.value.forEach(it => {
                    if ((it.currency || ITEM_DEFAULT_CURRENCY) === name) it.currency = ITEM_DEFAULT_CURRENCY;
                });
                saveLocal();
            }
            currencies.value = currencies.value.filter(c => c !== name);
            if (form.value.currency === name) form.value.currency = ITEM_DEFAULT_CURRENCY;
            persistPickers();
            VowmonDialog.toast('货币已删除', 'success');
        };

        /* -------------------------------------------------------------- 规整 */
        const normalizeItems = (list) => (list || []).map(raw => {
            const item = Object.assign({}, raw);
            item.id = String(item.id || '');
            item.name = String(item.name || '').trim();
            item.kind = normalizeItemKind(item.kind);
            item.group = item.group && String(item.group).trim() ? String(item.group).trim() : ITEM_FALLBACK_GROUP.name;
            item.category = String(item.category || '').trim();
            item.icon = String(item.icon || '').trim();
            item.color = item.color || getItemFallbackColor(item);
            item.iconClass = item.iconClass || getItemFallbackIcon(item);
            item.desc = String(item.desc || '').trim();
            item.origin = String(item.origin || '').trim();
            item.price = item.price == null ? '' : String(item.price).trim();
            item.currency = String(item.currency || '').trim() || ITEM_DEFAULT_CURRENCY;
            item.obtain = Array.isArray(item.obtain)
                ? item.obtain.map(o => String(o).trim()).filter(Boolean)
                : (item.obtain ? [String(item.obtain)] : []);
            const imgs = Array.isArray(item.images) ? item.images.map(p => String(p || '').trim()).filter(Boolean) : [];
            item.images = Array.from(new Set(imgs));
            item.baseItemId = String(item.baseItemId || '').trim();
            return item;
        });

        /* ------------------------------------------------------------ 显示列 */
        const showColSettings = ref(false);
        const allColumns = {
            icon: '图标', name: '物品名称', kind: '类型',
            group: '分组', price: '价格', obtain: '获取方式', desc: '描述'
        };
        const COLS_KEY = 'vowmon_items_visible_cols';
        const loadVisibleCols = () => {
            try {
                const raw = localStorage.getItem(COLS_KEY);
                if (raw === null) return null;
                const saved = JSON.parse(raw);
                if (!Array.isArray(saved)) return null;
                const valid = Object.keys(allColumns);
                const filtered = saved.filter(k => valid.includes(k));
                if (saved.length && !filtered.length) return null;
                /* 只有老配置（v1）才补上新增的「价格」列；之后用户自己关掉就保持关掉 */
                if (localStorage.getItem(COLS_KEY + '_v') !== '2') {
                    if (!filtered.includes('price')) filtered.push('price');
                    localStorage.setItem(COLS_KEY + '_v', '2');
                }
                return filtered;
            } catch (err) {
                console.warn('显示列配置解析失败，改用默认', err);
                return null;
            }
        };
        const visibleCols = ref(loadVisibleCols() ?? Object.keys(allColumns));
        watch(visibleCols, (val) => {
            localStorage.setItem(COLS_KEY, JSON.stringify(val));
        }, { deep: true });

        /* ---------------------------------------------------------------- 工具 */
        const iconSrc = (path) => {
            if (!path) return '';
            if (/^(https?:)?\/\//i.test(path) || path.startsWith('data:')) return path;
            let base = String(config.value.imgCdnBase || '').trim();
            if (!base) base = String((window.VOWMON_SITE_CONFIG || {}).imgCdnBase || '').trim();
            base = base.replace(/\/+$/, '');
            return base ? base + '/' + path.replace(/^\/+/, '') : path;
        };
        const displayIcon = computed(() => iconSrc(form.value.icon));
        const baseItemOptions = computed(() => {
            const q = String(pickQuery.value.baseItem || '').trim().toLowerCase();
            return items.value
                .filter(it => !it.baseItemId && String(it.id) !== String(form.value.id))
                .filter(it => !q || ((it.name || '') + ' ' + (it.id || '')).toLowerCase().includes(q))
                .map(it => ({ id: it.id, name: it.name, hint: it.category || it.group || '' }));
        });
        const baseItemName = computed(() => {
            const hit = items.value.find(it => String(it.id) === String(form.value.baseItemId) && !it.baseItemId);
            return hit ? hit.name : '';
        });
        const selectBaseItem = (id) => { form.value.baseItemId = String(id || ''); closePick(); };

        const nextItemId = () => {
            let max = 0;
            items.value.forEach(it => {
                const num = parseInt(String(it.id || '').replace(/\D/g, ''), 10);
                if (!isNaN(num) && num > max) max = num;
            });
            return 'i' + String(max + 1).padStart(3, '0');
        };

        const saveLocal = () => {
            localStorage.setItem('vowmon_items_data', JSON.stringify(items.value));
            saveMirror();
        };


        /* ---------------------------------------------------------------- 编辑 */
        const openEditor = (item, index) => {
            if (item && typeof index === 'number') {
                isEdit.value = true;
                editIndex.value = index;
                form.value = Object.assign(defaultForm(), JSON.parse(JSON.stringify(item)));
                form.value.images = Array.isArray(form.value.images) ? form.value.images.map(p => String(p || '').trim()).filter(Boolean) : [];
                form.value.baseItemId = String(form.value.baseItemId || '').trim();
                obtainText.value = (item.obtain || []).join('\n');
            } else {
                isEdit.value = false;
                editIndex.value = -1;
                form.value = defaultForm();
                form.value.id = nextItemId();
                form.value.iconClass = getItemFallbackIcon(form.value);
                form.value.color = getItemFallbackColor(form.value);
                obtainText.value = '';
            }
            pickQuery.value.baseItem = '';
            activeDropdown.value = '';
            showModal.value = true;
        };

        // 分组默认图标 / 配色（新建时先给一个能看的图标）
        const resetIconFont = () => {
            form.value.iconClass = getItemGroupIcon(form.value.group);
            form.value.color = getItemGroupColor(form.value.group);
        };

        /* ------------------------------------------------------------ 图标上传 */
        const triggerIconUpload = () => {
            if (!config.value.token || !config.value.owner || !config.value.imgRepos) {
                VowmonDialog.alert('请先在「精灵管理 → 同步配置」里填写 Token、用户名和图片仓库名。', {
                    type: 'warning', title: '还没配置好'
                });
                return;
            }
            if (!String(form.value.id || '').trim()) form.value.id = nextItemId();
            if (iconFileInput.value) iconFileInput.value.click();
        };

        const handleIconUpload = async (event) => {
            const file = event.target.files && event.target.files[0];
            if (!file) return;

            isUploading.value = true;
            try {
                if (!window.ImageUtils) throw new Error('图片处理模块未加载，请强制刷新页面（Ctrl + F5）后重试');
                const img = await ImageUtils.compressToPng(file, config.value.imgSize || 512);
                const repo = String(config.value.imgRepos || '').split(',')[0].trim();
                if (!repo) throw new Error('请先在【同步配置】中填写图片仓库名');

                const path = `items/${form.value.id}.png`;
                await GitHubSync.uploadFile(
                    config.value.token, config.value.owner, repo,
                    path, img.base64, `Upload item icon: ${path}`, true
                );
                form.value.icon = path;
                VowmonDialog.toast(`图标已上传：${path}\n已压缩为 ${img.canvasSize}×${img.canvasSize}（${ImageUtils.formatBytes(img.bytes)}）`, 'success', { duration: 3600 });
            } catch (err) {
                VowmonDialog.alert('图标上传失败，请检查 Token 权限 / 图片仓库名。', {
                    type: 'danger',
                    title: '上传失败',
                    detail: err && err.message ? err.message : String(err)
                });
            } finally {
                isUploading.value = false;
                event.target.value = '';
            }
        };

        /* ------------------------------------------------------------ 附图上传 */
        const triggerImagesUpload = () => {
            if (!config.value.token || !config.value.owner || !config.value.imgRepos) {
                VowmonDialog.alert('请先在「精灵管理 → 同步配置」里填写 Token、用户名和图片仓库名。', {
                    type: 'warning', title: '还没配置好'
                });
                return;
            }
            if (!String(form.value.id || '').trim()) form.value.id = nextItemId();
            if (imagesFileInput.value) imagesFileInput.value.click();
        };
        const nextImagePath = () => {
            const used = new Set((form.value.images || []).concat(form.value.icon ? [form.value.icon] : []));
            let n = 2;
            let path = 'items/' + form.value.id + '-' + n + '.png';
            while (used.has(path)) { n++; path = 'items/' + form.value.id + '-' + n + '.png'; }
            return path;
        };
        const handleImagesUpload = async (event) => {
            const files = Array.from(event.target.files || []);
            if (!files.length) return;
            isImageUploading.value = true;
            try {
                if (!window.ImageUtils) throw new Error('图片处理模块未加载，请强制刷新页面（Ctrl + F5）后重试');
                const repo = String(config.value.imgRepos || '').split(',')[0].trim();
                if (!repo) throw new Error('请先在【同步配置】中填写图片仓库名');
                const uploaded = [];
                for (const file of files) {
                    const img = await ImageUtils.compressToPng(file, config.value.imgSize || 512);
                    const path = nextImagePath();
                    await GitHubSync.uploadFile(config.value.token, config.value.owner, repo, path, img.base64, 'Upload item image: ' + path, true);
                    if (!Array.isArray(form.value.images)) form.value.images = [];
                    form.value.images.push(path);
                    uploaded.push(path);
                }
                VowmonDialog.toast('附图已上传：' + uploaded.join('、'), 'success', { duration: 3600 });
            } catch (err) {
                VowmonDialog.alert('附图上传失败，请检查 Token 权限 / 图片仓库名。', {
                    type: 'danger', title: '上传失败',
                    detail: err && err.message ? err.message : String(err)
                });
            } finally {
                isImageUploading.value = false;
                event.target.value = '';
            }
        };
        const removeImage = (i) => { if (Array.isArray(form.value.images)) form.value.images.splice(i, 1); };
        const moveImage = (i, dir) => {
            const arr = form.value.images;
            if (!Array.isArray(arr)) return;
            const j = i + dir;
            if (j < 0 || j >= arr.length) return;
            const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
        };

        /* ---------------------------------------------------------------- 保存 */
        const saveItem = () => {
            const name = String(form.value.name || '').trim();
            if (!name) {
                VowmonDialog.toast('请填写物品名称', 'warning');
                return;
            }

            const item = JSON.parse(JSON.stringify(form.value));
            item.name = name;
            item.id = String(item.id || '').trim() || nextItemId();
            item.kind = normalizeItemKind(item.kind);
            item.group = String(item.group || '').trim() || ITEM_FALLBACK_GROUP.name;
            item.category = String(item.category || '').trim();
            item.icon = String(item.icon || '').trim();
            item.iconClass = String(item.iconClass || '').trim() || getItemFallbackIcon(item);
            item.color = String(item.color || '').trim() || getItemFallbackColor(item);
            item.desc = String(item.desc || '').trim();
            item.origin = String(item.origin || '').trim();   // 原型 / 取材自，默认留空
            item.price = String(item.price == null ? '' : item.price).trim();   // 价格，可留空
            item.currency = String(item.currency || '').trim() || ITEM_DEFAULT_CURRENCY;   // 价格货币
            item.obtain = String(obtainText.value || '')
                .split('\n')
                .map(line => line.trim())
                .filter(Boolean);
            item.images = Array.from(new Set((Array.isArray(item.images) ? item.images : []).map(p => String(p || '').trim()).filter(Boolean)));
            const baseId = String(item.baseItemId || '').trim();
            const baseHit = baseId ? items.value.find((it, i) => String(it.id) === baseId && !it.baseItemId && !(isEdit.value && i === editIndex.value)) : null;
            item.baseItemId = (baseId && baseId !== item.id && baseHit) ? baseId : '';

            // 名称去重，避免图鉴里出现两个同名物品
            const dup = items.value.find((it, i) =>
                it.name === item.name && !(isEdit.value && i === editIndex.value));
            if (dup) {
                VowmonDialog.alert(`已经有一个叫「${VowmonDialog.esc(item.name)}」的物品了，改个名字或直接编辑那一条。`, {
                    type: 'warning',
                    title: '名称重复',
                    html: true
                });
                return;
            }

            if (isEdit.value && editIndex.value > -1) {
                items.value.splice(editIndex.value, 1, item);
            } else {
                items.value.unshift(item);
            }

            // 手输的新细分类自动进建议列表，下次可以直接选
            if (item.category && !categories.value.includes(item.category)) {
                categories.value = categories.value.concat(item.category);
                persistPickers();
            }

            saveLocal();
            showModal.value = false;
        };

        /* ---------------------------------------------------------------- 删除 */
        const openDeleteConfirm = (index, name) => {
            deleteTargetIndex.value = index;
            deleteTargetName.value = name;
            VowmonDialog.confirm(
                `确定要删除物品 <strong>${VowmonDialog.esc(name)}</strong> 吗？`,
                { type: 'danger', title: '确认删除', okText: '确认删除', cancelText: '再想想', html: true }
            ).then((ok) => {
                if (ok) confirmDelete();
            });
        };

        const confirmDelete = () => {
            if (deleteTargetIndex.value > -1) {
                items.value.splice(deleteTargetIndex.value, 1);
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
        // VOW-187：分组是对象数组 { name, icon, color }，diff 的 key / 显示名都要取 name；直接把对象当 key 会全变成 "[object Object]"，8 组被并成 1 条
        const groupKey = x => (x && typeof x === 'object') ? String(x.name || '') : String(x);
        const groupName = x => (x && typeof x === 'object') ? String(x.name || '') : String(x);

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
                .map(s => s.trim())
                .filter(Boolean);
            if (!repos.length) {
                VowmonDialog.toast('请先在「精灵管理 → 同步配置」里填写数据仓库名', 'warning', { duration: 3400 });
                return;
            }

            isSyncing.value = true;
            try {
                // 先取云端当前版本做差异预览（文件不存在 = 首次同步，视为空）
                const remoteBag = await GitHubSync.downloadJson(cfg.token, cfg.owner, repos[0], 'game/items-data.json');
                const res = await VowmonDiff.review({
                    mode: 'push',
                    sourceLabel: '本机草稿',
                    targetLabel: '云端仓库（' + repos[0] + '）',
                    sections: [
                        { label: '物品', local: items.value, remote: remoteBag && Array.isArray(remoteBag.items) ? remoteBag.items : [], key: x => x.id, name: x => x.name || x.id },
                        { label: '类型', local: kinds.value, remote: remoteBag && Array.isArray(remoteBag.kinds) ? remoteBag.kinds : [], key: x => x, name: x => x },
                        { label: '分组', local: groups.value, remote: remoteBag && Array.isArray(remoteBag.groups) ? remoteBag.groups : [], key: groupKey, name: groupName },
                        { label: '细分类', local: categories.value, remote: remoteBag && Array.isArray(remoteBag.categories) ? remoteBag.categories : [], key: x => x, name: x => x },
                        { label: '货币', local: currencies.value, remote: remoteBag && Array.isArray(remoteBag.currencies) ? remoteBag.currencies : [], key: x => x, name: x => x }
                    ]
                });
                if (!res.ok) {
                    if (res.empty) VowmonDialog.toast('本机与云端内容一致，无需同步', 'info', { duration: 2600 });
                    return;
                }

                // 自定义列表跟着数据一起同步，否则前台读不到新加的类型 / 分组
                const content = JSON.stringify({
                    kinds: res.sections[1].merged,
                    groups: res.sections[2].merged,
                    categories: res.sections[3].merged,
                    currencies: res.sections[4].merged,
                    items: res.sections[0].merged
                }, null, 4) + '\n';

                for (const repo of repos) {
                    await GitHubSync.uploadFile(
                        cfg.token, cfg.owner, repo, 'game/items-data.json',
                        content, 'update items data'
                    );
                }
                // VOW-187：全选同步成功才清「未同步」标记；部分同步保留脏标记（与其它管理页口径一致）
                if (res.all && window.VowmonStore) VowmonStore.markSynced('items');
                VowmonDialog.toast('已上传 ' + res.count + ' 处修改到 ' + repos.length + ' 个仓库', 'success');
            } catch (err) {
                VowmonDialog.alert('物品数据同步失败，请检查 Token 权限和仓库名。', {
                    type: 'danger',
                    title: '同步失败',
                    detail: err && err.message ? err.message : String(err)
                });
            } finally {
                isSyncing.value = false;
            }
        };

        /* -------------------------------------------------------------- 初始化 */
        onMounted(() => {
            const savedConfig = localStorage.getItem('vowmon_sync_config');
            if (savedConfig) {
                try {
                    config.value = Object.assign({}, config.value, JSON.parse(savedConfig));
                } catch (err) {
                    console.warn('同步配置解析失败', err);
                }
            }
            if (!config.value.imgSize) config.value.imgSize = 512;

            // VOW-187：数据来源顺序 —— ① 本机镜像（拉取 / 保存后的最新本机数据）→ ② 刚回源的全局数据 → ③ 旧 localStorage key（仅 ①② 都没有时）。
            // 旧逻辑是旧 key 优先：只要里面躺着旧草稿（哪怕是空数组 []），刚拉回的云端数据就被盖掉，页面一片空白。
            const mirror = readMirrorBag();
            let pickedItems = null;
            if (mirror && Array.isArray(mirror.items)) {
                pickedItems = mirror.items;
            } else if (typeof allItemsData !== 'undefined' && Array.isArray(allItemsData)) {
                pickedItems = allItemsData;
            } else {
                const savedData = localStorage.getItem('vowmon_items_data');
                if (savedData) {
                    try {
                        const arr = JSON.parse(savedData);
                        if (Array.isArray(arr) && arr.length) pickedItems = arr;   // 空数组不算有效草稿
                    } catch (err) {
                        console.warn('本地物品数据解析失败，改用默认数据', err);
                    }
                }
            }
            items.value = normalizeItems(pickedItems || []);
            // 回写旧 key（兼容还在读 vowmon_items_data 的老代码）
            localStorage.setItem('vowmon_items_data', JSON.stringify(items.value));

            // 物品载入之后再初始化自定义列表（细分类没有列表时从现有物品里收集）
            // markDirty:false —— 只是打开页面，回写旧 key 就行，不写镜像、不标「有未同步修改」
            initPickers({ markDirty: false });

            // 点击「显示列」面板以外的地方时收起面板。
            // 必须自己判断是否点在面板内，否则复选框的勾选会被当成外部点击打断（详见 README）。
            document.addEventListener('click', (e) => {
                const el = e.target && e.target.closest ? e.target : null;
                if (!(el && el.closest('.col-settings-wrap'))) showColSettings.value = false;
                // 可搜索选择器同理：点在 .pick 内部不关，点外面才关
                if (!(el && el.closest('.pick'))) activeDropdown.value = '';
            }, true);
        });

        // 从数据仓库拉取最新数据（数据仓库是唯一数据源，会覆盖本机草稿）
        const pullFromRepo = async () => {
            const repo = String(config.value.dataRepos || '').split(/[\s,，]+/).map(s => s.trim()).filter(Boolean)[0];
            if (!config.value.token || !config.value.owner || !repo) {
                VowmonDialog.alert('请先在「精灵管理 → 同步配置」里填写 Token、用户名和数据仓库名', { type: 'warning', title: '还没配置好' });
                return;
            }
            isSyncing.value = true;
            try {
                const bag = await GitHubSync.downloadJson(config.value.token, config.value.owner, repo, 'game/items-data.json');
                if (!bag || !Array.isArray(bag.items)) throw new Error('仓库里没有 game/items-data.json，或字段不是 items 数组');

                // 弹出差异预览：每条修改可单独勾选是否覆盖本机
                const res = await VowmonDiff.review({
                    mode: 'pull',
                    sourceLabel: '云端仓库（' + repo + '）',
                    targetLabel: '本机草稿',
                    sections: [
                        { label: '物品', local: items.value, remote: bag.items, key: x => x.id, name: x => x.name || x.id },
                        { label: '类型', local: kinds.value, remote: bag.kinds || [], key: x => x, name: x => x },
                        { label: '分组', local: groups.value, remote: bag.groups || [], key: groupKey, name: groupName },
                        { label: '细分类', local: categories.value, remote: bag.categories || [], key: x => x, name: x => x },
                        { label: '货币', local: currencies.value, remote: bag.currencies || [], key: x => x, name: x => x }
                    ]
                });
                if (!res.ok) {
                    if (res.empty) VowmonDialog.toast('云端与本机内容一致，无需拉取', 'info', { duration: 2600 });
                    return;
                }

                items.value = normalizeItems(res.sections[0].merged);
                const mergedKinds = (res.sections[1].merged || []).map(x => String(x == null ? '' : x)).filter(Boolean);
                const mergedGroups = (res.sections[2].merged || []).map(g => {
                    if (typeof g === 'string') return makeItemGroup(g);
                    const name = String((g && g.name) || '').trim();
                    if (!name) return null;
                    return {
                        name,
                        icon: (g && g.icon) || ITEM_DEFAULT_GROUP_ICON,
                        color: (g && g.color) || makeItemGroup(name).color
                    };
                }).filter(Boolean);
                const mergedCats = (res.sections[3].merged || []).map(x => String(x == null ? '' : x)).filter(Boolean);
                const mergedCurr = (res.sections[4].merged || []).map(x => String(x == null ? '' : x)).filter(Boolean);

                localStorage.setItem('vowmon_items_data', JSON.stringify(items.value));
                localStorage.setItem(KINDS_KEY, JSON.stringify(mergedKinds));
                localStorage.setItem(GROUPS_KEY, JSON.stringify(mergedGroups));
                localStorage.setItem(CATS_KEY, JSON.stringify(mergedCats));
                localStorage.setItem(CURR_KEY, JSON.stringify(mergedCurr));
                // VOW-187：initPickers 不顺手写镜像（那会把 items 误标脏）；落镜像由下面按是否全选决定：
                //   全选 → replace 覆盖镜像并清脏；部分 → save 写镜像但保留脏标记
                initPickers({
                    fromSource: { kinds: mergedKinds, groups: mergedGroups, categories: mergedCats, currencies: mergedCurr },
                    markDirty: false
                });
                if (window.VowmonStore) {
                    const bagOut = {
                        kinds: kinds.value,
                        groups: groups.value,
                        categories: categories.value,
                        currencies: currencies.value,
                        items: items.value
                    };
                    if (res.all) VowmonStore.replace('items', bagOut);
                    else VowmonStore.save('items', bagOut);
                }
                VowmonDialog.toast('已拉取 ' + res.count + ' 处修改（共 ' + items.value.length + ' 件物品）', 'success', { duration: 3200 });
            } catch (err) {
                VowmonDialog.alert('拉取失败，请检查 Token 权限和仓库名。', {
                    type: 'danger', title: '拉取失败', detail: err && err.message ? err.message : String(err)
                });
            } finally {
                isSyncing.value = false;
            }
        };

        return {
            itemKinds, itemGroups,
            getItemGroupIcon, getItemGroupColor,
            config, items, isSyncing,
            showColSettings, allColumns, visibleCols,
            showModal, isEdit, form, obtainText, activeDropdown, displayIcon, iconSrc,
            isUploading, iconFileInput, imagesFileInput, isImageUploading,
            baseItemOptions, baseItemName, selectBaseItem, triggerImagesUpload, handleImagesUpload, removeImage, moveImage,
            deleteTargetName,
            openEditor, saveItem, openDeleteConfirm, confirmDelete, closeModal,
            triggerIconUpload, handleIconUpload, resetIconFont,
            // 可自定义的类型 / 分组 / 细分类
            kinds, groups, categories, currencies, pickQuery,
            filteredKinds, filteredGroups, filteredCategories, filteredCurrencies,
            canCreateKind, canCreateGroup, canCreateCategory, canCreateCurrency,
            kindUsage, groupUsage, currencyUsage,
            addCurrency, removeCurrency, ITEM_DEFAULT_CURRENCY,
            togglePick, closePick,
            addKind, removeKind, addGroup, removeGroup, addCategory, removeCategory,
            // 分组图标
            groupIconPresets, currentGroupIcon, chooseGroupIcon,
            syncToGitHub,
            pullFromRepo
        };
    }
}).mount('#app');
});
