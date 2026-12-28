const { createApp, ref, reactive, computed, onMounted, watch } = Vue;
VowmonData.ready(['vows', 'traits'], { fresh: true }).then(function () {

createApp({
    setup() {
        // 支持通过 URL 参数直接定位到指定标签页（如从招式/天禀管理页跳转过来）
        // 例如 admin.html?tab=settings 会直接打开「同步配置」
        const urlParams = new URLSearchParams(window.location.search);
        const initialTab = (urlParams.get('tab') === 'settings' || urlParams.get('tab') === 'realm') ? urlParams.get('tab') : 'sprites';
        const currentTab = ref(initialTab);

        // 切换标签页时同步更新地址栏，保证刷新/深链都能停留在当前页
        const switchTab = (tab) => {
            currentTab.value = tab;
            try {
                const url = new URL(window.location.href);
                if (tab === 'settings' || tab === 'realm') url.searchParams.set('tab', tab);
                else url.searchParams.delete('tab');
                history.replaceState(null, '', url.pathname + url.search);
            } catch (e) {
                // file:// 等受限环境下无法改写历史，忽略即可，标签切换本身不受影响
            }
            if (window.AdminSidebar) window.AdminSidebar.setActive(tab);
        };
        /* 侧边栏（admin/sidebar.js）Tab 点击：无刷新切换 */
        window.addEventListener('admin:tab', (e) => { if (e && e.detail) switchTab(e.detail); });
        const vows = ref([]);
        // 天禀库（game/traits-data.json），用于：① 天禀候选池 ② 保存精灵时双向同步天禀 ↔ 精灵关联
        const traits = ref([]);
        const showModal = ref(false);
        const isEdit = ref(false);
        const editIndex = ref(-1);
        const isSyncing = ref(false);
        const isUploading = ref(false);
        const isSaving = ref(false);
        
        // 列表分页
        const listPage = ref(1);
        const listPageSize = 15;
        
        // 列显隐状态
        const showColSettings = ref(false);
        const allColumns = {
            image: '头像', id: '编号', name: '名称', types: '属性', typeIcon: '属性图标', stage: '阶数', form: '形态', region: '出现地区', ability: '天禀',
            hp: 'HP', atk: '攻击', def: '防御', spAtk: '特攻', spDef: '特防', spd: '速度'
        };
        // 显示列状态持久化：localStorage['vowmon_vows_visible_cols']
        // 未存过 -> null（用下面这份默认列）；存过 -> 数组（可能是空数组，代表用户全取消）
        const COLS_KEY = 'vowmon_vows_visible_cols';
        const loadVisibleCols = () => {
            try {
                const raw = localStorage.getItem(COLS_KEY) || localStorage.getItem('vowmon_pets_visible_cols');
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
        const DEFAULT_COLS = ['image', 'id', 'name', 'types', 'typeIcon', 'stage', 'form'];
        const visibleCols = ref(loadVisibleCols() || DEFAULT_COLS.slice());
        // 勾选/取消勾选立即落盘，刷新后保持用户选择
        watch(visibleCols, (val) => {
            localStorage.setItem(COLS_KEY, JSON.stringify(val));
        }, { deep: true });

        const activeDropdown = ref('');
        
        // 选择器弹窗状态
        const showSelectionModal = ref(false);
        const selectionType = ref('ability');
        const selectionSearchQuery = ref('');
        const selectionPage = ref(1);
        const selectionPageSize = 10;

        // 删除确认状态（弹窗本身由 VowmonDialog 负责显示）
        const deleteTargetIndex = ref(-1);
        const deleteTargetName = ref('');

        const fileInput = ref(null);
        const previewImageUrl = ref('');

        // 异色图片（可多张）：挂在精灵对象上的 shiny 数组，不占编号、不算独立条目
        const shinyFileInput = ref(null);
        const shinyInput = ref('');
        const regionInput = ref('');   // 出现地区输入框（回车/点「新增」加入 form.region）
        const isShinyUploading = ref(false);
        const shinyProgress = ref('');

        // 支持多仓库配置
        const config = ref({
            token: '', 
            owner: '', 
            dataRepos: 'vowmon_data',  // 支持逗号分隔
            imgRepos: 'vowmon_imgs',   // 支持逗号分隔
            dataCdnBase: '',           // 数据公开地址，留空用 js/site-config.js 的默认值
            imgCdnBase: '',            // 图片公开地址，留空同上
            imgSize: 512               // 上传时自动压缩的最长边（px）
        });

        const resetDataBase = () => { config.value.dataCdnBase = ''; };
        const resetImgBase = () => { config.value.imgCdnBase = ''; };

        // 图片压缩尺寸下拉项（统一由 js/image-utils.js 提供，避免两处写死）
        const imgSizeOptions = (window.ImageUtils && ImageUtils.SIZE_OPTIONS) || [256, 512, 768, 1024];

        const defaultForm = () => ({
            /* 阶级（rank）已移除手工输入：位阶由阶数推导（一阶=初灵、二阶=升灵、三阶=族尊），是御兽精灵个体的属性 */
            id: '', name: '', types: [], stage: '一阶', evoPos: '初始', form: '主形态',
            ability: '', abilityEffect: '',
            ability2: '', ability2Effect: '',           // 第二天禀（多天禀随机触发其一）
            hiddenAbility: '', hiddenAbilityEffect: '', // 隐藏天禀（不填默认为空）
            evoFrom: [], evoTo: [],                     // 进化链：进化自 / 进化为（存精灵 id，可多选）
            evoMethods: [],                             // 进化方式（三钥匙）：[{ to, material, environment, ritual }]，按 evoTo 目标逐段
            realmTags: [],                              // 天地图鉴类别：legendary/mythical/starter/late（天地图鉴页按此分组展示）
            eggGroup: '', rideable: '', height: '', weight: '',
            // 分类学：域界门纲目科属种（科决定族尊下发的十八系血脉招式；同一条进化链共用同一套，保存时自动同步）
            taxonomy: { domain: '', kingdom: '', phylum: '', class: '', order: '', family: '', genus: '', species: '' },
            region: [],                                 // 出现地区（多选数组，如 ['九牧地区']；空数组 = 不限地区 / 全域）
            origin: '',                                 // 原型 / 取材自（自由填写，默认空）
            image: '', shiny: [], description: '',
            forms: [],                                  // 其他形态（VOW-158）：[{ id:'f1', name, image, shiny:[] }]，空数组 = 没有其他形态
            stats: { hp: 0, atk: 0, def: 0, spAtk: 0, spDef: 0, spd: 0 }
        });

        const form = reactive(defaultForm());
        // VOW-128：天禀 2 / 隐藏天禀按需展开
        const showAbility2 = ref(false);
        const showHiddenAbility = ref(false);
        const abilityMenuOpen = ref(false);
        const addAbilityExtra = (kind) => {
            if (kind === 'ability2') showAbility2.value = true;
            else if (kind === 'hiddenAbility') showHiddenAbility.value = true;
            abilityMenuOpen.value = false;
        };
        const removeAbilityExtra = (kind) => {
            if (kind === 'ability2') {
                form.ability2 = '';
                form.ability2Effect = '';
                showAbility2.value = false;
            } else if (kind === 'hiddenAbility') {
                form.hiddenAbility = '';
                form.hiddenAbilityEffect = '';
                showHiddenAbility.value = false;
            }
            abilityMenuOpen.value = false;
        };

        // 天禀持有者统一存图鉴编号；旧数据里的名字 / {id} 写法由共用解析器归一。
        let traitVowIndex = VowLearner.createIndex([]);

        /* 分类学联动：科 / 属 / 种只要有一个已录入过，就自动补全前面的域界门纲目。
           只填空字段，不覆盖用户已写内容；匹配优先级：种 → 属 → 科。 */
        watch(() => [form.taxonomy.family, form.taxonomy.genus, form.taxonomy.species], () => {
            const t = form.taxonomy;
            const rules = [
                ['species', ['domain', 'kingdom', 'phylum', 'class', 'order', 'family', 'genus']],
                ['genus', ['domain', 'kingdom', 'phylum', 'class', 'order', 'family']],
                ['family', ['domain', 'kingdom', 'phylum', 'class', 'order']]
            ];
            rules.forEach(([key, targets]) => {
                const val = String(t[key] || '').trim();
                if (!val) return;
                const hit = vows.value.find(p => p && p.taxonomy && String(p.taxonomy[key] || '').trim() === val);
                if (!hit) return;
                targets.forEach(k => {
                    if (!String(t[k] || '').trim() && hit.taxonomy[k]) t[k] = hit.taxonomy[k];
                });
            });
        });

        onMounted(() => {
            initBulkRows();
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
                    const storedData = localStorage.getItem('vowmon_vows_data') || localStorage.getItem('vowmon_pets_data');
                    if (storedData) vows.value = JSON.parse(storedData);
                } catch (e) { /* ignore */ }
            }
            localStorage.setItem('vowmon_vows_data', JSON.stringify(vows.value));
            traitVowIndex = VowLearner.createIndex(vows.value);
            const normalizeTraits = (list) => (Array.isArray(list) ? list : []).map((t, i) => {
                const res = VowLearner.resolveTrait(t, traitVowIndex, i + 1);
                return { ...t, pokemons: res.self, hiddenPokemons: res.stone };
            });
            const mirrorTraits = readMirrorList('traits', 'traits');
            if (mirrorTraits) {
                traits.value = normalizeTraits(JSON.parse(JSON.stringify(mirrorTraits)));
            } else if (typeof allTraitsData !== 'undefined') {
                traits.value = normalizeTraits(JSON.parse(JSON.stringify(allTraitsData)));
            } else {
                const storedTraits = localStorage.getItem('vowmon_traits_data');
                if (storedTraits) {
                    try {
                        const raw = JSON.parse(storedTraits);
                        traits.value = normalizeTraits(raw);
                    } catch (e) { traits.value = []; }
                }
            }
            localStorage.setItem('vowmon_traits_data', JSON.stringify(traits.value));
            const storedConfig = localStorage.getItem('vowmon_sync_config');
            if (storedConfig) {
                try {
                    config.value = Object.assign({}, config.value, JSON.parse(storedConfig));
                } catch (e) {
                    console.warn('同步配置解析失败，已使用默认值', e);
                }
            }
            // 兼容旧配置：没有存过压缩尺寸时补默认值
            if (!config.value.imgSize) config.value.imgSize = 512;

            /* 点击「显示列」浮层 / 编辑弹窗里的下拉与菜单以外的地方时收起它们。
               必须用捕获阶段（true）+ pointerdown：编辑弹窗 .modal 上有 @click.stop，
               冒泡阶段的 click 到不了 document，弹窗里带 @click.stop 的控件（「＋添加」、
               地区选择、放大镜按钮…）被按下时也收不了；捕获阶段先于 @click.stop 执行，按下即收。
                 · 显示列：.col-settings-wrap 外
                 · 阶段 / 形态 / 可骑乘（.custom-select）与「出现地区」（.region-box）：两者外
                 · 「＋添加天禀」菜单（.ability-add-wrap）外 */
            document.addEventListener('pointerdown', (e) => {
                const t = e.target && e.target.closest ? e.target : null;
                if (!t) return;
                if (!t.closest('.col-settings-wrap')) showColSettings.value = false;
                if (!t.closest('.custom-select') && !t.closest('.region-box')) activeDropdown.value = '';
                if (!t.closest('.ability-add-wrap')) abilityMenuOpen.value = false;
            }, true);
        });

        // 编号数字（取编号开头的数字，无数字的排最后）
        const vowIdNum = (p) => {
            const m = String((p && p.id) || '').trim().match(/^\d+/);
            return m ? parseInt(m[0], 10) : -1;
        };

        // 分页数据：按编号从大到小排序后再切页（不改动 vows.value 本身的存储顺序）
        const paginatedVows = computed(() => {
            const sorted = vows.value.slice().sort((a, b) => vowIdNum(b) - vowIdNum(a));
            const start = (listPage.value - 1) * listPageSize;
            return sorted.slice(start, start + listPageSize);
        });

        // 辅助获取图标和颜色（Map 缓存，避免每行都扫一遍 typeData）
        const adminTypeMap = new Map(typeData.map(t => [t.name, t]));
        const getTypeIcon = (name) => (adminTypeMap.get(name) || {}).icon || '';
        const getTypeColor = (name) => (adminTypeMap.get(name) || {}).color || '#ccc';

        // 生成缩略图路径
        // 本次会话上传过的「仓库路径 → 压缩后的 base64」。
        // 两个用途：① 预览优先用它，刚上传就能显示，不必等 CDN 就绪；② 改编号保存时按新编号重传，不用重新选图。
        const uploadedImageCache = new Map();
        // 会话级缓存戳：每次打开后台都变，确保浏览器不拿旧缩略图（配合 getThumbUrl 的 raw 源）
        const thumbBust = Date.now().toString(36);

        // 图片仓库列表（同步配置支持逗号分隔多仓；上传只写第一个）
        const imgRepos = computed(() => String(config.value.imgRepos || '').split(',').map(s => s.trim()).filter(Boolean));
        const primaryImgRepo = () => imgRepos.value[0] || '';

        // 生成图片仓库的公开前缀，优先级：
        //   ① 后台同步配置里的「图片CDN基础路径」（支持 {repo} 占位符，也支持把已配置的仓库名替换成目标仓库）
        //   ② 仓库里的 js/site-config.js 的 imgCdnBase
        //   ③ 用 owner + 仓库名拼 jsDelivr 默认地址
        const buildCdnBase = (repo) => {
            const target = repo || primaryImgRepo();
            let raw = String(config.value.imgCdnBase || '').trim().replace(/\/+$/, '');
            if (!raw) raw = String((window.VOWMON_SITE_CONFIG || {}).imgCdnBase || '').trim().replace(/\/+$/, '');
            if (raw) {
                if (raw.indexOf('{repo}') !== -1) return raw.replace(/\{repo\}/g, target);
                // 长的仓库名优先替换，避免 img1 先命中 img10 的前缀
                const sorted = imgRepos.value.slice().sort((a, b) => b.length - a.length);
                for (const r of sorted) {
                    if (r && raw.indexOf(r) !== -1) return raw.split(r).join(target);
                }
                return raw;
            }
            if (config.value.owner && target) return `https://cdn.jsdelivr.net/gh/${config.value.owner}/${target}@main`;
            return '';
        };

        const getThumbUrl = (path) => {
            if (!path) return '';
            const p = String(path);
            if (/^(https?:)?\/\//i.test(p) || p.startsWith('data:')) return p;
            const cached = uploadedImageCache.get(p);
            if (cached) return `data:image/png;base64,${cached}`;
            // jsDelivr 忽略查询参数且分支内容缓存 12 小时：同名替换上传后缩略图会长期是旧图。
            // 后台看图改走 raw.githubusercontent（边缘缓存仅 5 分钟），再加会话级缓存戳。
            let base = buildCdnBase();
            const gh = base.match(/https:\/\/cdn\.jsdelivr\.net\/gh\/([^/]+)\/([^@/]+)@main/);
            if (gh) base = `https://raw.githubusercontent.com/${gh[1]}/${gh[2]}/main`;
            if (!base) return p;
            return base + '/' + p.replace(/^\/+/, '') + '?v=' + thumbBust;
        };

        // 选择器逻辑
        const selectionTarget = ref('ability'); // 当前选择器写给哪个字段：ability / ability2 / hiddenAbility
        const openSelectionModal = (type, target) => {
            selectionType.value = type;
            selectionTarget.value = target || type;
            selectionSearchQuery.value = '';
            selectionPage.value = 1;
            showSelectionModal.value = true;
            activeDropdown.value = '';
        };

        const rawSelectionList = computed(() => {
            if (selectionType.value === 'ability') {
                // 汇总天禀候选：天禀库（traits-data）优先，再补精灵档案里的 天禀1/天禀2/隐藏天禀
                const map = new Map();
                traits.value.forEach(t => {
                    if (t && t.name && !map.has(t.name)) map.set(t.name, t.effect || '无说明');
                });
                vows.value.forEach(p => {
                    if (p.ability && !map.has(p.ability)) map.set(p.ability, p.abilityEffect || '无说明');
                    if (p.ability2 && !map.has(p.ability2)) map.set(p.ability2, p.ability2Effect || '无说明');
                    if (p.hiddenAbility && !map.has(p.hiddenAbility)) map.set(p.hiddenAbility, p.hiddenAbilityEffect || '无说明');
                });
                return Array.from(map.entries()).map(([key, desc]) => ({ key, desc }));
            } else {
                const set = new Set();
                vows.value.forEach(p => { if (p.eggGroup) set.add(p.eggGroup); });
                return Array.from(set).map(key => ({ key, desc: '' }));
            }
        });

        const filteredSelectionList = computed(() => {
            if (!selectionSearchQuery.value) return rawSelectionList.value;
            return rawSelectionList.value.filter(item => item.key.includes(selectionSearchQuery.value));
        });

        const paginatedSelectionList = computed(() => {
            const start = (selectionPage.value - 1) * selectionPageSize;
            return filteredSelectionList.value.slice(start, start + selectionPageSize);
        });

        const selectFromModal = (item) => {
            if (selectionType.value === 'ability') {
                const desc = item.desc === '无说明' ? '' : item.desc;
                if (selectionTarget.value === 'ability2') {
                    form.ability2 = item.key;
                    form.ability2Effect = desc;
                    showAbility2.value = true;
                } else if (selectionTarget.value === 'hiddenAbility') {
                    form.hiddenAbility = item.key;
                    form.hiddenAbilityEffect = desc;
                    showHiddenAbility.value = true;
                } else {
                    form.ability = item.key;
                    form.abilityEffect = desc;
                }
            } else {
                form.eggGroup = item.key;
            }
            showSelectionModal.value = false;
        };

        /* -------------------------------------------------------- 进化链选择 */
        const showEvoModal = ref(false);
        const evoTarget = ref('evoTo');          // 'evoFrom' | 'evoTo'
        const evoSearchQuery = ref('');
        const evoSelection = ref([]);            // 弹窗内的临时多选

        const vowNameById = (id) => {
            const p = vows.value.find(x => String(x.id) === String(id));
            return p ? p.name : id;
        };

        const filteredEvoVows = computed(() => {
            const q = evoSearchQuery.value.trim();
            const list = vows.value.filter(p => String(p.id || '') !== String(form.id || ''));
            const matched = q ? list.filter(p => (p.name || '').includes(q) || String(p.id || '').includes(q)) : list;
            return matched.slice(0, 60);
        });

        const openEvoModal = (target) => {
            evoTarget.value = target;
            evoSearchQuery.value = '';
            evoSelection.value = [...(Array.isArray(form[target]) ? form[target] : [])];
            showEvoModal.value = true;
        };
        const toggleEvoPick = (id) => {
            const i = evoSelection.value.findIndex(x => String(x) === String(id));
            if (i > -1) evoSelection.value.splice(i, 1);
            else evoSelection.value.push(id);
        };
        const confirmEvoModal = () => {
            const target = evoTarget.value;
            const other = target === 'evoFrom' ? 'evoTo' : 'evoFrom';
            const oldIds = [...(Array.isArray(form[target]) ? form[target] : [])];
            const newIds = [...evoSelection.value];
            form[target] = newIds;
            // 双向自动关联：对方精灵的反向字段同步加上/移除自己
            const myId = String(form.id || '');
            if (myId) {
                const removed = oldIds.filter(id => !newIds.some(x => String(x) === String(id)));
                const added = newIds.filter(id => !oldIds.some(x => String(x) === String(id)));
                vows.value.forEach(p => {
                    const pid = String(p.id || '');
                    if (!pid) return;
                    if (p[other] && !Array.isArray(p[other])) p[other] = [p[other]];
                    if (!Array.isArray(p[other])) p[other] = [];
                    if (removed.some(id => String(id) === pid)) {
                        p[other] = p[other].filter(x => String(x) !== myId);
                    }
                    if (added.some(id => String(id) === pid) && !p[other].some(x => String(x) === myId)) {
                        p[other].push(myId);
                    }
                });
            }
            showEvoModal.value = false;
            if (target === 'evoTo') syncEvoMethods();
        };
        const removeEvo = (target, id) => {
            if (!Array.isArray(form[target])) form[target] = [];
            form[target] = form[target].filter(x => String(x) !== String(id));
            if (target === 'evoTo') syncEvoMethods();
        };

        /* VOW-127：进化方式（图鉴标准三钥匙）——段落与 evoTo 目标一一对齐，保留已填内容 */
        const syncEvoMethods = () => {
            const toIds = (Array.isArray(form.evoTo) ? form.evoTo : []).map(id => String(id)).filter(Boolean);
            const old = Array.isArray(form.evoMethods) ? form.evoMethods : [];
            form.evoMethods = toIds.map(id => {
                const hit = old.find(m => m && String(m.to) === id) || {};
                return {
                    to: id,
                    material: String(hit.material == null ? '' : hit.material),
                    environment: String(hit.environment == null ? '' : hit.environment),
                    ritual: String(hit.ritual == null ? '' : hit.ritual)
                };
            });
        };

        /* -------------------------------------------------------- 出现地区（多选 + 可新增） */
        // 把任意精灵的 region 字段规整成字符串数组（旧数据可能是字符串）
        const regionArrOf = (p) => {
            const r = p && p.region;
            if (Array.isArray(r)) return r.map(s => String(s).trim()).filter(Boolean);
            const s = String(r || '').trim();
            return s ? [s] : [];
        };
        // 全站已用过的地区（供下拉点选）
        const allRegions = computed(() => {
            const set = new Set();
            vows.value.forEach(p => regionArrOf(p).forEach(r => set.add(r)));
            return [...set];
        });
        // 下拉建议：已用过的地区里排除已选中的；输入框有字时按字过滤
        const regionSuggestions = computed(() => {
            const picked = Array.isArray(form.region) ? form.region : [];
            const q = regionInput.value.trim().toLowerCase();
            return allRegions.value
                .filter(r => !picked.includes(r))
                .filter(r => !q || r.toLowerCase().includes(q));
        });
        const regionUsedCount = (r) => vows.value.filter(p => regionArrOf(p).includes(r)).length;
        const addRegion = (e) => {
            // 中文输入法回车确认候选词时不要误加（isComposing / keyCode 229）
            if (e && (e.isComposing || e.keyCode === 229)) return;
            const r = String(regionInput.value || '').trim();
            if (!r) return;
            if (!Array.isArray(form.region)) form.region = [];
            if (!form.region.includes(r)) form.region.push(r);
            regionInput.value = '';
            activeDropdown.value = 'region';
        };
        const toggleRegion = (r) => {
            if (!Array.isArray(form.region)) form.region = [];
            const i = form.region.indexOf(r);
            if (i > -1) form.region.splice(i, 1);
            else form.region.push(r);
        };
        const removeRegion = (r) => toggleRegion(r);
        // 展示用：数组 → 顿号串（兼容旧字符串）
        const regionText = (p) => regionArrOf(p).join('、');

        // 表单交互
        const closeAllDropdowns = () => { 
            activeDropdown.value = ''; 
            showColSettings.value = false;
        };
        const toggleDropdown = (name) => {
            activeDropdown.value = activeDropdown.value === name ? '' : name;
        };
        const selectOption = (field, val) => {
            form[field] = val;
            activeDropdown.value = '';
        };

        const generateNextId = () => {
            if (vows.value.length === 0) return '001';
            let maxId = 0;
            vows.value.forEach(p => {
                const match = String(p.id == null ? '' : p.id).trim().match(/^(\d+)/);
                if (match) {
                    const num = parseInt(match[1], 10);
                    if (num > maxId) maxId = num;
                }
            });
            return String(maxId + 1).padStart(3, '0');
        };

        const saveToLocal = () => {
            localStorage.setItem('vowmon_vows_data', JSON.stringify(vows.value));
            localStorage.setItem('vowmon_site_config', JSON.stringify({ imgRepo: config.value.imgCdnBase }));
        };

        // 同步配置面板：令牌显隐 + 已填写项统计
        const showToken = ref(false);

        const configFilledCount = computed(() => {
            const c = config.value;
            return [c.token, c.owner, c.dataRepos, c.imgRepos, c.dataCdnBase, c.imgCdnBase]
                .filter(v => !!(v && String(v).trim())).length;
        });

        const saveConfig = () => {
            localStorage.setItem('vowmon_sync_config', JSON.stringify(config.value));
            saveToLocal();
            VowmonDialog.toast('同步配置已保存', 'success');
        };

        /* ================================================================
           VOW-125 · 同步配置「一键拉取全部数据」
           遍历 VowmonData.files 的全部数据键：强制回源（带时间戳）→ 写本机镜像并清脏
           → 更新全局数据；拉取前检查未同步的脏键，弹自绘三选一确认。
           ================================================================ */
        const isBulkPulling = ref(false);
        const bulkRows = ref([]);
        const bulkSummary = ref(null);
        const bulkConfirmOpen = ref(false);
        const bulkDirtyKeys = ref([]);
        // VOW-129：未同步改动确认弹窗里的只读差异预览（默认开，可关）
        const bulkShowDiff = ref(true);
        const bulkDiffLoading = ref(false);
        const bulkDiffError = ref('');
        const bulkDiffGroups = ref([]);
        let bulkDiffSeq = 0;

        const bulkKeys = () => Object.keys((window.VowmonData && VowmonData.files) || {});
        const bulkLabel = (key) => {
            const meta = window.VowmonData && VowmonData.files && VowmonData.files[key];
            return (meta && meta.label) || key;
        };
        const makeBulkRow = (key, skipped) => ({
            key,
            label: bulkLabel(key),
            status: skipped ? 'skipped' : 'pending',
            count: '',
            error: ''
        });
        const initBulkRows = () => {
            if (bulkRows.value.length) return;
            bulkRows.value = bulkKeys().map(k => makeBulkRow(k, false));
        };
        const bulkStatusText = (status) => ({
            pending: '等待中',
            loading: '拉取中…',
            ok: '成功',
            fail: '失败',
            skipped: '已跳过'
        }[status] || status);

        const bulkCountText = (key, data) => {
            const meta = window.VowmonData && VowmonData.files && VowmonData.files[key];
            if (!meta || !data) return '';
            const fields = Object.keys(meta.keys || {});
            // 优先与数据键同名的数组字段（如 vows / skills / items），否则取第一个数组字段
            const arrField = fields.find(f => f === key && Array.isArray(data[f]))
                || fields.find(f => Array.isArray(data[f]));
            if (arrField) return data[arrField].length + ' 条';
            const objField = fields.find(f => data[f] && typeof data[f] === 'object');
            if (objField) return Object.keys(data[objField]).length + ' 项';
            return '';
        };

        const updateBulkSummary = () => {
            const rows = bulkRows.value;
            bulkSummary.value = {
                ok: rows.filter(r => r.status === 'ok').length,
                fail: rows.filter(r => r.status === 'fail').length,
                skip: rows.filter(r => r.status === 'skipped').length
            };
        };
        const hasFailedBulk = computed(() => bulkRows.value.some(r => r.status === 'fail'));

        // 拉取成功后同步本页正在用的数据（其余数据由 VowmonData.apply 写入全局并通知）
        const applyBulkRowToPage = (key, data) => {
            if (!data) return;
            if (key === 'vows' && Array.isArray(data.vows)) {
                vows.value = JSON.parse(JSON.stringify(data.vows));
                localStorage.setItem('vowmon_vows_data', JSON.stringify(vows.value));
                if (window.VowLearner) traitVowIndex = VowLearner.createIndex(vows.value);
            }
            if (key === 'traits' && Array.isArray(data.traits)) {
                try {
                    traits.value = data.traits.map((t, i) => {
                        const res = VowLearner.resolveTrait(t, traitVowIndex, i + 1);
                        return { ...t, pokemons: res.self, hiddenPokemons: res.stone };
                    });
                } catch (e) {
                    traits.value = JSON.parse(JSON.stringify(data.traits));
                }
                localStorage.setItem('vowmon_traits_data', JSON.stringify(traits.value));
            }
            // VOW-187：全局拉取后把旧 localStorage key 也换成云端数据，别让物品 / 招式管理页再读旧草稿
            if (key === 'items') {
                if (Array.isArray(data.items)) localStorage.setItem('vowmon_items_data', JSON.stringify(data.items));
                if (Array.isArray(data.kinds)) localStorage.setItem('vowmon_item_kinds', JSON.stringify(data.kinds));
                if (Array.isArray(data.groups)) localStorage.setItem('vowmon_item_groups', JSON.stringify(data.groups));
                if (Array.isArray(data.categories)) localStorage.setItem('vowmon_item_categories', JSON.stringify(data.categories));
                if (Array.isArray(data.currencies)) localStorage.setItem('vowmon_item_currencies', JSON.stringify(data.currencies));
            }
            if (key === 'skills' && Array.isArray(data.skills)) {
                localStorage.setItem('vowmon_skills_data', JSON.stringify(data.skills));
            }
        };

        const runBulkPull = async (keysToPull, skippedKeys, isRetry) => {
            if (isBulkPulling.value) return;
            const keys = bulkKeys();
            if (!keys.length) {
                VowmonDialog.toast('没有可拉取的数据项', 'warning');
                return;
            }
            if (!window.VowmonData || typeof VowmonData.fetchFresh !== 'function' || !window.VowmonStore) {
                VowmonDialog.alert('数据加载模块未就绪，请刷新页面后重试。', { type: 'danger', title: '无法拉取' });
                return;
            }
            const skipSet = new Set(skippedKeys || []);
            if (!isRetry) {
                bulkRows.value = keys.map(k => makeBulkRow(k, skipSet.has(k)));
                bulkSummary.value = null;
            } else {
                bulkRows.value.forEach(r => {
                    if (keysToPull.indexOf(r.key) !== -1) {
                        r.status = 'pending';
                        r.count = '';
                        r.error = '';
                    }
                });
                bulkSummary.value = null;
            }
            isBulkPulling.value = true;
            let okCount = 0;
            try {
                const targets = bulkRows.value.filter(r => keysToPull.indexOf(r.key) !== -1 && r.status !== 'skipped');
                for (const row of targets) {
                    row.status = 'loading';
                    row.error = '';
                    row.count = '';
                    try {
                        const data = await VowmonData.fetchFresh(row.key);
                        VowmonStore.replace(row.key, data);
                        if (typeof VowmonData.apply === 'function') VowmonData.apply(row.key, data);
                        applyBulkRowToPage(row.key, data);
                        row.count = bulkCountText(row.key, data);
                        row.status = 'ok';
                        okCount++;
                    } catch (e) {
                        row.status = 'fail';
                        row.error = (e && e.message) ? e.message : String(e);
                    }
                }
            } finally {
                isBulkPulling.value = false;
                updateBulkSummary();
            }
            const sum = bulkSummary.value || { ok: 0, fail: 0, skip: 0 };
            if (okCount > 0 && sum.fail === 0) {
                VowmonDialog.toast('已拉取 ' + sum.ok + ' 类数据' + (sum.skip ? '，跳过 ' + sum.skip + ' 类' : ''), 'success', { duration: 2800 });
            } else if (sum.fail > 0) {
                VowmonDialog.toast('拉取结束：成功 ' + sum.ok + ' 类，失败 ' + sum.fail + ' 类', 'warning', { duration: 3200 });
            }
        };

        // VOW-129：每种数据里多个字段的中文名（差异预览里按字段分块展示）
        const BULK_FIELD_LABELS = {
            vows: { vows: '精灵列表' },
            skills: { skills: '招式列表' },
            traits: { traits: '天禀列表' },
            items: { kinds: '物品类别', groups: '物品分组', categories: '物品分类', currencies: '货币', items: '物品列表' },
            natures: { natures: '性格列表', stats: '属性统计' },
            bloodlineSkills: { skills: '血脉招式', families: '科系血脉' },
            individuals: { individuals: '御兽精灵列表' },
            stages: { stages: '阶段境界' },
            characters: { characters: '御兽人物', factions: '阵营', groups: '人物分组' },
            lore: { pages: '页面清单', blocks: '文本块' },
            quotes: { collections: '语录集列表' },
            realm: { labels: '类别名称', descs: '类别说明' },
            intelStory: { story: '故事日' },
            intelSources: { sources: '信源列表' }
        };
        const bulkFieldLabel = (key, field) => {
            const map = BULK_FIELD_LABELS[key] || {};
            return map[field] || field;
        };

        const makeBulkPreviewSections = (key, localBag, remoteBag) => {
            const meta = window.VowmonData && VowmonData.files && VowmonData.files[key];
            const fields = Object.keys((meta && meta.keys) || {});
            const out = [];
            fields.forEach(field => {
                const lv = localBag && typeof localBag === 'object' ? localBag[field] : undefined;
                const rv = remoteBag && typeof remoteBag === 'object' ? remoteBag[field] : undefined;
                const isArr = Array.isArray(lv) || Array.isArray(rv);
                const isMap = !isArr && ((lv && typeof lv === 'object') || (rv && typeof rv === 'object'));
                let section;
                if (isArr) {
                    section = {
                        label: bulkFieldLabel(key, field), kind: 'array',
                        local: Array.isArray(lv) ? lv : [],
                        remote: Array.isArray(rv) ? rv : [],
                        name: v => (v && typeof v === 'object') ? (v.name || v.title || v.nickname || v.label || v.id) : v
                    };
                } else if (isMap) {
                    section = {
                        label: bulkFieldLabel(key, field), kind: 'map',
                        local: (lv && typeof lv === 'object') ? lv : {},
                        remote: (rv && typeof rv === 'object') ? rv : {}
                    };
                } else {
                    // 标量字段（如故事日的单个字符串）包成一行键值对，复用同一套字段对比
                    section = {
                        label: bulkFieldLabel(key, field), kind: 'map',
                        local: { 值: lv }, remote: { 值: rv }
                    };
                }
                out.push({ field, label: section.label, section });
            });
            return out;
        };

        const loadBulkDiff = async (keys) => {
            const seq = ++bulkDiffSeq;
            const list = Array.isArray(keys) ? keys.slice() : [];
            bulkDiffError.value = '';
            bulkDiffLoading.value = true;
            bulkDiffGroups.value = list.map(k => ({ key: k, label: bulkLabel(k), status: 'loading', count: 0, fields: [], error: '' }));
            if (!list.length) {
                bulkDiffLoading.value = false;
                return;
            }
            if (!window.VowmonData || typeof VowmonData.fetchFresh !== 'function' || !window.VowmonStore || typeof VowmonStore.getMirror !== 'function') {
                bulkDiffLoading.value = false;
                bulkDiffError.value = '云端差异获取失败：数据加载模块未就绪';
                return;
            }
            if (!window.VowmonDiff || typeof VowmonDiff.preview !== 'function') {
                bulkDiffLoading.value = false;
                bulkDiffError.value = '云端差异获取失败：差异模块未就绪';
                return;
            }
            const results = await Promise.all(list.map(async (key) => {
                const label = bulkLabel(key);
                try {
                    const remote = await VowmonData.fetchFresh(key);
                    if (seq !== bulkDiffSeq) return null;
                    const local = VowmonStore.getMirror(key) || {};
                    const built = makeBulkPreviewSections(key, local, remote || {});
                    const fields = [];
                    let count = 0;
                    built.forEach(({ field, label: fieldLabel, section }) => {
                        const items = VowmonDiff.preview({ sections: [section] });
                        if (!items.length) return;
                        fields.push({ field, subLabel: built.length > 1 ? fieldLabel : '', items });
                        count += items.length;
                    });
                    return { key, label, status: 'ok', count, fields, error: '' };
                } catch (e) {
                    return { key, label, status: 'error', count: 0, fields: [], error: (e && e.message) ? e.message : String(e) };
                }
            }));
            if (seq !== bulkDiffSeq) return;
            bulkDiffGroups.value = results.filter(Boolean);
            const failed = bulkDiffGroups.value.filter(g => g.status === 'error');
            if (failed.length && failed.length === list.length) {
                bulkDiffError.value = '云端差异获取失败：' + (failed[0].error || '请稍后重试');
            }
            bulkDiffLoading.value = false;
        };

        const toggleBulkShowDiff = () => {
            bulkShowDiff.value = !bulkShowDiff.value;
            if (!bulkShowDiff.value) return;
            const notReady = bulkDiffError.value || !bulkDiffGroups.value.length
                || bulkDiffGroups.value.some(g => g.status === 'loading');
            if (!bulkDiffLoading.value && notReady && bulkDirtyKeys.value.length) {
                loadBulkDiff(bulkDirtyKeys.value);
            }
        };

        const bulkDiffCounts = computed(() => {
            const counts = { added: 0, modified: 0, removed: 0, total: 0 };
            bulkDiffGroups.value.forEach(g => {
                (g.fields || []).forEach(f => {
                    (f.items || []).forEach(it => {
                        if (counts[it.type] !== undefined) counts[it.type]++;
                        counts.total++;
                    });
                });
            });
            return counts;
        });
        const bulkDiffHasError = computed(() => bulkDiffGroups.value.some(g => g.status === 'error'));

        const resetBulkConfirmState = () => {
            bulkConfirmOpen.value = false;
            bulkDirtyKeys.value = [];
            bulkShowDiff.value = true;
            bulkDiffSeq++;
            bulkDiffLoading.value = false;
            bulkDiffError.value = '';
            bulkDiffGroups.value = [];
        };

        const pullAllData = () => {
            if (isBulkPulling.value) return;
            const keys = bulkKeys();
            if (!keys.length) {
                VowmonDialog.toast('没有可拉取的数据项', 'warning');
                return;
            }
            initBulkRows();
            const dm = (window.VowmonStore && VowmonStore.dirtyKeys) ? (VowmonStore.dirtyKeys() || {}) : {};
            const dirty = keys.filter(k => !!dm[k]);
            if (dirty.length) {
                resetBulkConfirmState();
                bulkDirtyKeys.value = dirty;
                bulkConfirmOpen.value = true;
                loadBulkDiff(dirty);
                return;
            }
            runBulkPull(keys, [], false);
        };

        const cancelBulkConfirm = () => {
            resetBulkConfirmState();
        };

        const confirmBulkPull = (mode) => {
            const dirty = bulkDirtyKeys.value.slice();
            const keys = bulkKeys();
            resetBulkConfirmState();
            if (mode === 'skip') {
                runBulkPull(keys.filter(k => dirty.indexOf(k) === -1), dirty, false);
            } else if (mode === 'overwrite') {
                runBulkPull(keys, [], false);
            }
        };

        const retryFailedBulk = () => {
            if (isBulkPulling.value) return;
            const failed = bulkRows.value.filter(r => r.status === 'fail').map(r => r.key);
            if (!failed.length) return;
            runBulkPull(failed, [], true);
        };

        const openEditor = (vow = null) => {
            // 列表是按编号排序展示的，索引一律按对象引用反查，避免换算错位
            const index = vow ? vows.value.indexOf(vow) : -1;
            isEdit.value = !!vow;
            editIndex.value = index;
            activeDropdown.value = '';
            
            if (vow) {
                Object.assign(form, defaultForm(), JSON.parse(JSON.stringify(vow)));
            } else {
                Object.assign(form, defaultForm(), { id: generateNextId() });
            }
            // 天禀 2 / 隐藏天禀：旧数据非空自动展开，新建默认收起
            showAbility2.value = !!(vow && String(vow.ability2 || '').trim());
            showHiddenAbility.value = !!(vow && String(vow.hiddenAbility || '').trim());
            abilityMenuOpen.value = false;
            // 兼容早期没有 shiny 字段的旧数据
            if (!Array.isArray(form.shiny)) form.shiny = [];
            // 其他形态（VOW-158）：只认 id / name / image / shiny 四个字段；uid 仅供列表 key，保存时剥掉
            const rawForms = Array.isArray(form.forms) ? form.forms.filter(f => f && typeof f === 'object') : [];
            const usedFids = new Set();
            form.forms = rawForms.map(f => {
                let fid = String(f.id || '').trim();
                if (!fid || usedFids.has(fid)) fid = nextFormIdFrom(usedFids);
                usedFids.add(fid);
                return {
                    uid: nextFormUid(),
                    id: fid,
                    name: String(f.name || ''),
                    image: String(f.image || ''),
                    shiny: Array.isArray(f.shiny) ? f.shiny.filter(Boolean).map(String) : []
                };
            });
            formFileTarget.value = null;
            // 天地图鉴类别：缺省为空数组（旧数据没有此字段）
            if (!Array.isArray(form.realmTags)) form.realmTags = [];
            // 兼容进化链字段：旧数据可能是单个 id 字符串或缺失
            if (form.evoFrom && !Array.isArray(form.evoFrom)) form.evoFrom = [form.evoFrom];
            if (!Array.isArray(form.evoFrom)) form.evoFrom = [];
            if (form.evoTo && !Array.isArray(form.evoTo)) form.evoTo = [form.evoTo];
            if (!Array.isArray(form.evoTo)) form.evoTo = [];
            // 进化方式：兼容旧数据没有 evoMethods；段落与 evoTo 目标对齐
            if (!Array.isArray(form.evoMethods)) form.evoMethods = [];
            form.evoMethods = form.evoMethods.filter(m => m && typeof m === 'object').map(m => ({
                to: String(m.to == null ? '' : m.to),
                material: String(m.material == null ? '' : m.material),
                environment: String(m.environment == null ? '' : m.environment),
                ritual: String(m.ritual == null ? '' : m.ritual)
            }));
            syncEvoMethods();
            // 出现地区：多选数组；旧数据可能是单个字符串
            if (typeof form.region === 'string') form.region = form.region.trim() ? [form.region.trim()] : [];
            if (!Array.isArray(form.region)) form.region = [];
            form.region = form.region.map(s => String(s).trim()).filter(Boolean);
            regionInput.value = '';
            shinyInput.value = '';
            
            if (form.image) {
                previewImageUrl.value = getThumbUrl(form.image);
            } else {
                previewImageUrl.value = '';
            }
            showModal.value = true;
        };

        const toggleType = (name) => {
            const index = form.types.indexOf(name);
            if (index > -1) form.types.splice(index, 1);
            else form.types.push(name);
        };

        /* 天地图鉴类别（天地图鉴页按此分组展示）：传说 / 梦幻 / 初始 / 晚成 */
        const REALM_META = [
            { key: 'legendary', label: '权柄精灵', icon: 'fa-solid fa-crown', color: '#d4a017' },
            { key: 'mythical',  label: '遥世精灵', icon: 'fa-solid fa-cloud-moon', color: '#b678e0' },
            { key: 'starter',   label: '伙伴精灵', icon: 'fa-solid fa-seedling', color: '#48bb78' },
            { key: 'late',      label: '晚熟精灵', icon: 'fa-solid fa-hourglass-half', color: '#ed8936' }
        ];
        const toggleRealm = (key) => {
            if (!Array.isArray(form.realmTags)) form.realmTags = [];
            const index = form.realmTags.indexOf(key);
            if (index > -1) form.realmTags.splice(index, 1);
            else form.realmTags.push(key);
        };

        const updatePreview = () => {
            previewImageUrl.value = getThumbUrl(form.image);
            if(!previewImageUrl.value && form.image) {
                previewImageUrl.value = form.image;
            }
        };

        /* -------------------------------------------------------- 图片上传 */
        // 仓库内的精灵图目录与命名规则：
        //   主图  sprites/编号.png
        //   异色  sprites/编号_s.png → 第二张 _s2 → 第三张 _s3 …
        const IMG_DIR = 'sprites/';

        const spriteFileName = (id, n) => {
            const base = String(id || '').trim() || `temp_${Date.now()}`;
            if (!n) return `${base}.png`;
            return n === 1 ? `${base}_s.png` : `${base}_s${n}.png`;
        };

        // 本次会话上传过的「仓库路径 → 压缩后的 base64」——
        // 声明在 getThumbUrl 之前，见上方 uploadedImageCache。

        const isRepoPath = (p) => !!p && !/^(https?:)?\/\//i.test(String(p)) && !String(p).startsWith('data:');

        // 统一上传入口：压缩 → 按编号命名 → 写入 GitHub
        // 按指定文件名上传一张 PNG（+同名 WebP 副产物）；默认图、异色图、形态图共用
        const uploadPngWithName = async (file, fileName) => {
            if (!window.ImageUtils) throw new Error('图片处理模块未加载，请强制刷新页面（Ctrl + F5）后重试');
            const firstImgRepo = String(config.value.imgRepos || '').split(',')[0].trim();
            if (!firstImgRepo) throw new Error('请先在【同步配置】中填写图片仓库名');

            const img = await ImageUtils.compressToPng(file, config.value.imgSize || 512);
            if (!img.base64) throw new Error('图片压缩失败，请换一张图试试');

            const path = IMG_DIR + fileName;

            await GitHubSync.uploadFile(
                config.value.token, config.value.owner, firstImgRepo,
                path, img.base64, `Upload sprite: ${fileName}`, true
            );
            uploadedImageCache.set(path, img.base64);
            // 同步生成 WebP 副产物：CF 反代检测到同名 .webp 就优先返回它（体积约 1/6）
            if (img.webpBase64) {
                try {
                    await GitHubSync.uploadFile(
                        config.value.token, config.value.owner, firstImgRepo,
                        path.replace(/\.(png|jpe?g|bmp)$/i, '.webp'), img.webpBase64,
                        `Upload webp: ${fileName}`, true
                    );
                } catch (e) { /* WebP 上传失败不影响 PNG 主图 */ }
            }
            return { path, img };
        };

        // 默认图 / 异色图：文件名一律 <编号>.png / <编号>_s(n).png
        const uploadCompressedImage = (file, seq) => uploadPngWithName(file, spriteFileName(form.id, seq));

        /* ---------------- 其他形态（VOW-158） ---------------- */
        let formUidSeq = 0;
        const nextFormUid = () => 'fu' + (++formUidSeq);
        const nextFormIdFrom = (usedSet) => {
            let n = 1;
            while (usedSet.has('f' + n)) n++;
            return 'f' + n;
        };
        const nextFormId = () => nextFormIdFrom(new Set((form.forms || []).map(f => String(f.id || ''))));
        const formFileName = (id, fid, shiny) => (String(id || '').trim() || 'temp') + '_' + (String(fid || '').trim() || 'f1') + (shiny ? '_s' : '') + '.png';
        const formImageUploading = ref('');   // 正在上传的那张：'<uid>:image' / '<uid>:shiny'
        const formFileTarget = ref(null);     // { uid, kind }
        const formFileInput = ref(null);
        const formPreview = (path) => (path ? getThumbUrl(path) : '');
        const findFormByUid = (uid) => (Array.isArray(form.forms) ? form.forms : []).find(f => f && f.uid === uid) || null;

        let addVowFormAt = 0;
        const addVowForm = (e) => {
            // 一次点击只加一条：同一事件被重复派发时按事件对象去重，短时间内的重复触发再兜一层
            if (e && e.__vowFormAdded) return;
            if (e) e.__vowFormAdded = true;
            const now = (window.performance && performance.now()) || Date.now();
            if (now - addVowFormAt < 250) return;
            addVowFormAt = now;
            if (!Array.isArray(form.forms)) form.forms = [];
            if (form.forms.length >= 12) {
                VowmonDialog.toast('其他形态最多 12 条，够用就好', 'warning');
                return;
            }
            form.forms.push({ uid: nextFormUid(), id: nextFormId(), name: '', image: '', shiny: [] });
        };
        const removeVowForm = (idx) => {
            if (!Array.isArray(form.forms)) return;
            form.forms.splice(idx, 1);   // 删一条不重编号，剩下形态的图路径保持不动
        };
        const moveVowForm = (idx, dir) => {
            const list = (Array.isArray(form.forms) ? form.forms : []).slice();
            const j = idx + dir;
            if (j < 0 || j >= list.length) return;
            const tmp = list[idx];
            list[idx] = list[j];
            list[j] = tmp;   // 只换顺序，不改 id / 图路径
            form.forms = list;   // 整体换数组，界面立刻跟着换序
        };
        const clearFormImage = (f, kind) => {
            if (!f) return;
            if (kind === 'shiny') f.shiny = [];
            else f.image = '';
        };

        const triggerFormImageUpload = (f, kind) => {
            if (!config.value.token || !config.value.owner || !config.value.imgRepos) {
                VowmonDialog.alert('请先在【同步配置】中完整填写 Token、用户名和图片仓库名，才能上传图片。', {
                    type: 'warning',
                    title: '还没配置好',
                    okText: '去配置'
                }).then(() => switchTab('settings'));
                return;
            }
            if (!String(form.id || '').trim()) {
                VowmonDialog.toast('请先填写编号，形态图会按编号命名', 'warning');
                return;
            }
            if (!f) return;
            const k = kind === 'shiny' ? 'shiny' : 'image';
            formFileTarget.value = { uid: f.uid, kind: k };
            if (formFileInput.value) formFileInput.value.click();
        };

        const handleFormImageUpload = async (event) => {
            const input = event.target;
            const file = input.files && input.files[0];
            const target = formFileTarget.value;
            input.value = '';
            formFileTarget.value = null;
            if (!file || !target) return;
            const f = findFormByUid(target.uid);
            if (!f) return;
            const key = target.uid + ':' + target.kind;
            formImageUploading.value = key;
            try {
                const fileName = formFileName(form.id, f.id, target.kind === 'shiny');
                const { path } = await uploadPngWithName(file, fileName);
                if (target.kind === 'shiny') f.shiny = [path];
                else f.image = path;
                VowmonDialog.toast('已上传：' + fileName, 'success');
            } catch (e) {
                VowmonDialog.alert('上传失败：' + ((e && e.message) || e), { type: 'error', title: '上传没成功' });
            } finally {
                formImageUploading.value = '';
            }
        };

        const triggerFileUpload = () => {
            if (!config.value.token || !config.value.owner || !config.value.imgRepos) {
                VowmonDialog.alert('请先在【同步配置】中完整填写 Token、用户名和图片仓库名，才能上传图片。', {
                    type: 'warning',
                    title: '还没配置好',
                    okText: '去配置'
                }).then(() => switchTab('settings'));
                return;
            }
            if (!String(form.id || '').trim()) {
                VowmonDialog.toast('请先填写编号，图片会按编号自动命名', 'warning');
                return;
            }
            fileInput.value.click();
        };

        const handleFileUpload = (event) => {
            const file = event.target.files && event.target.files[0];
            if (!file) return;
            if (!String(form.id || '').trim()) {
                event.target.value = '';
                VowmonDialog.toast('请先填写编号，图片会按编号自动命名', 'warning');
                return;
            }

            isUploading.value = true;
            uploadCompressedImage(file, 0)
                .then(({ path, img }) => {
                    form.image = path;
                    previewImageUrl.value = `data:image/png;base64,${img.base64}`;
                    VowmonDialog.toast(`上传成功：${path}\n已压缩为 ${img.canvasSize}×${img.canvasSize}（${ImageUtils.formatBytes(img.bytes)}）`, 'success', { duration: 3600 });
                })
                .catch((err) => {
                    VowmonDialog.alert('上传失败，请检查 Token 权限 / 图片仓库名。', {
                        type: 'danger',
                        title: '上传失败',
                        detail: err && err.message ? err.message : String(err)
                    });
                })
                .finally(() => {
                    isUploading.value = false;
                    event.target.value = '';
                });
        };

        /* ------------------------------------------------------------ 异色图片 */
        // 下一张异色图的序号：扫已有路径里的 _s / _s2 与旧版 _shiny{n}，取没被占用的最小值
        const nextShinySeq = () => {
            const used = new Set();
            (Array.isArray(form.shiny) ? form.shiny : []).forEach(p => {
                const name = String(p).split('/').pop();
                let m = name.match(/_shiny(\d+)\./i);
                if (m) { used.add(parseInt(m[1], 10)); return; }
                m = name.match(/_s(\d+)\./i);
                if (m) { used.add(parseInt(m[1], 10)); return; }
                if (/_s\.png$/i.test(name)) used.add(1);
            });
            let n = 1;
            while (used.has(n)) n++;
            return n;
        };

        // 缩略图地址：外链直接用，仓库路径拼图片 CDN 前缀
        const shinyPreview = (path) => getThumbUrl(path) || path || '';

        const addShinyByInput = () => {
            const val = shinyInput.value.trim();
            if (!val) return;
            if (!Array.isArray(form.shiny)) form.shiny = [];
            if (form.shiny.includes(val)) {
                VowmonDialog.toast('这张图已经在列表里了', 'warning');
                return;
            }
            form.shiny.push(val);
            shinyInput.value = '';
        };

        const removeShiny = (index) => {
            if (!Array.isArray(form.shiny)) return;
            form.shiny.splice(index, 1);
        };

        const triggerShinyUpload = () => {
            if (!config.value.token || !config.value.owner || !config.value.imgRepos) {
                VowmonDialog.alert('请先在【同步配置】中完整填写 Token、用户名和图片仓库名，才能上传图片。', {
                    type: 'warning',
                    title: '还没配置好',
                    okText: '去配置'
                }).then(() => switchTab('settings'));
                return;
            }
            if (!String(form.id || '').trim()) {
                VowmonDialog.toast('请先填写编号，异色图会按编号自动命名', 'warning');
                return;
            }
            if (shinyFileInput.value) shinyFileInput.value.click();
        };

        // 一次可多选：逐张串行上传（压缩 + 命名在上传函数里统一处理），避免触发 GitHub 频率限制
        const handleShinyUpload = async (event) => {
            const files = Array.from(event.target.files || []);
            if (!files.length) return;
            if (!String(form.id || '').trim()) {
                event.target.value = '';
                VowmonDialog.toast('请先填写编号，异色图会按编号自动命名', 'warning');
                return;
            }

            if (!Array.isArray(form.shiny)) form.shiny = [];

            isShinyUploading.value = true;
            let ok = 0;
            let fail = 0;
            let bytes = 0;
            const errors = [];

            for (let i = 0; i < files.length; i++) {
                shinyProgress.value = `处理中 ${i + 1}/${files.length}`;
                try {
                    const { path, img } = await uploadCompressedImage(files[i], nextShinySeq());
                    form.shiny.push(path);
                    bytes += img.bytes;
                    ok++;
                } catch (err) {
                    console.error('异色图片上传失败', err);
                    errors.push(err && err.message ? err.message : String(err));
                    fail++;
                }
            }

            isShinyUploading.value = false;
            shinyProgress.value = '';
            event.target.value = '';

            if (ok && !fail) {
                VowmonDialog.toast(`已上传 ${ok} 张异色图片\n已压缩为 ${config.value.imgSize || 512}px 以内的 PNG（${ImageUtils.formatBytes(bytes)}）`, 'success', { duration: 3600 });
            } else if (ok && fail) {
                VowmonDialog.alert(`成功 ${ok} 张，失败 ${fail} 张。\n\n失败原因：\n${errors.slice(0, 3).join('\n')}`, {
                    type: 'warning',
                    title: '部分失败'
                });
            } else {
                VowmonDialog.alert(errors[0] || '上传失败，请检查 Token 权限 / 图片仓库名。', {
                    type: 'danger',
                    title: '上传失败'
                });
            }
        };

        // 编号被改过时，把本次会话上传过的图按新编号重传，并删掉旧文件
        const renameUploadedImages = async () => {
            const tasks = [];
            if (isRepoPath(form.image)) {
                tasks.push({ path: form.image, seq: 0, apply: (p) => { form.image = p; } });
            }
            // 其他形态的普通色 / 异色图：文件名是 <编号>_<形态id>.png(_s)，编号变了要跟着改名
            (Array.isArray(form.forms) ? form.forms : []).forEach((f) => {
                if (!f || !String(f.id || '').trim()) return;
                if (isRepoPath(f.image)) {
                    tasks.push({ path: f.image, seq: 0, want: IMG_DIR + formFileName(form.id, f.id, false), apply: (np) => { f.image = np; } });
                }
                const s = Array.isArray(f.shiny) ? f.shiny[0] : '';
                if (isRepoPath(s)) {
                    tasks.push({ path: s, seq: 0, want: IMG_DIR + formFileName(form.id, f.id, true), apply: (np) => { f.shiny = [np]; } });
                }
            });
            (Array.isArray(form.shiny) ? form.shiny : []).forEach((p, i) => {
                if (isRepoPath(p)) tasks.push({ path: p, seq: i + 1, apply: (np) => { form.shiny[i] = np; } });
            });
            if (!tasks.length) return 0;

            const repo = String(config.value.imgRepos || '').split(',')[0].trim();
            if (!repo) return 0;

            let renamed = 0;
            for (const task of tasks) {
                const want = task.want || (IMG_DIR + spriteFileName(form.id, task.seq));
                if (task.path === want) continue;

                const b64 = uploadedImageCache.get(task.path);
                if (!b64) continue; // 手填路径、或刷新过页面拿不到原图：保持原样

                try {
                    await GitHubSync.uploadFile(
                        config.value.token, config.value.owner, repo,
                        want, b64, `Rename sprite: ${want}`, true
                    );
                    uploadedImageCache.set(want, b64);
                    task.apply(want);
                    renamed++;

                    // 旧文件删除失败不影响保存结果，最多留一张没人引用的图
                    try {
                        const sha = await GitHubSync.getFileSha(config.value.token, config.value.owner, repo, task.path);
                        if (sha) {
                            await GitHubSync.deleteFile(
                                config.value.token, config.value.owner, repo,
                                task.path, sha, `Remove old sprite: ${task.path}`
                            );
                        }
                    } catch (e) { console.warn('旧图删除失败（可忽略）', task.path, e); }
                } catch (e) {
                    console.warn('图片重命名失败，保留原路径', task.path, e);
                }
            }
            return renamed;
        };

        // 弹窗关闭统一收口：遮罩点击 / Esc / 关闭按钮 都走这里（见 js/common-ui.js）
        const closeModal = (target) => {
            if (target === 'edit') showModal.value = false;
            else if (target === 'selection') showSelectionModal.value = false;
            abilityMenuOpen.value = false;
        };

        const saveVow = async () => {
            const id = String(form.id || '').trim();
            const name = String(form.name || '').trim();
            if (!id || !name) {
                VowmonDialog.toast('编号和名称不能为空', 'warning');
                return;
            }

            // 编号唯一性校验（编辑时排除自己）
            const dup = vows.value.find((p, i) => String(p.id || '').trim() === id && !(isEdit.value && i === editIndex.value));
            if (dup) {
                VowmonDialog.alert(`编号 <strong>${VowmonDialog.esc(id)}</strong> 已被「${VowmonDialog.esc(dup.name)}」占用，请换一个编号。`, {
                    type: 'warning',
                    title: '编号重复',
                    html: true
                });
                return;
            }

            /* 其他形态（VOW-158）：空行直接丢弃；填了名称或图的行必须两者齐全，避免存进半条脏数据 */
            const formRows = (Array.isArray(form.forms) ? form.forms : []).map(f => ({
                id: String((f && f.id) || '').trim(),
                name: String((f && f.name) || '').trim(),
                image: String((f && f.image) || '').trim(),
                shiny: (Array.isArray(f && f.shiny) ? f.shiny : []).filter(Boolean).map(String).slice(0, 1)
            })).filter(f => f.name || f.image || f.shiny.length);
            const blankIdx = formRows.findIndex(f => !f.name || !f.image);
            if (blankIdx !== -1) {
                const miss = formRows[blankIdx].name ? '普通色图片' : '形态名称';
                VowmonDialog.toast('第 ' + (blankIdx + 1) + ' 条其他形态还缺「' + miss + '」', 'warning');
                return;
            }

            form.id = id;
            form.name = name;

            // 编号改过 → 把本次上传的图按新编号重传（只处理本地缓存过的图，失败则保留原路径）
            isSaving.value = true;
            try {
                await renameUploadedImages();
            } catch (e) {
                console.warn('图片重命名流程异常，已跳过', e);
            } finally {
                isSaving.value = false;
            }

            syncEvoMethods();
            const vowData = JSON.parse(JSON.stringify(form));
            vowData.evoMethods = (Array.isArray(form.evoMethods) ? form.evoMethods : []).map(m => ({
                to: String((m && m.to) || ''),
                material: String((m && m.material) || '').trim(),
                environment: String((m && m.environment) || '').trim(),
                ritual: String((m && m.ritual) || '').trim()
            })).filter(m => m.to);
            if (!Array.isArray(vowData.shiny)) vowData.shiny = [];
            // 其他形态：只写 id / name / image / shiny 四个字段；没有形态就整字段删掉，数据跟以前一模一样
            if (formRows.length) {
                const usedIds = new Set();
                vowData.forms = formRows.map(f => {
                    let fid = f.id;
                    if (!fid || usedIds.has(fid)) {
                        let n = 1;
                        while (usedIds.has('f' + n)) n++;
                        fid = 'f' + n;
                    }
                    usedIds.add(fid);
                    return { id: fid, name: f.name, image: f.image, shiny: f.shiny };
                });
            } else {
                delete vowData.forms;
            }
            vowData.origin = String(vowData.origin || '').trim();   // 原型 / 取材自，默认留空
            // 出现地区：统一存成去空、去重的字符串数组（兼容旧的字符串形态）
            if (!Array.isArray(vowData.region)) {
                vowData.region = String(vowData.region || '').trim() ? [String(vowData.region).trim()] : [];
            }
            vowData.region = [...new Set(vowData.region.map(s => String(s).trim()).filter(Boolean))];

            /* 分类学进化链同步：同一条进化链上的精灵共用同一套域界门纲目科属种。
               只要本次保存的 taxonomy 有内容，就沿 evoFrom/evoTo 双向遍历整条链，
               把这套分类写入链上所有成员（改一条 → 全链同步更新）。 */
            const tax = vowData.taxonomy || {};
            const hasTax = Object.keys(tax).some(k => String(tax[k] || '').trim());
            if (hasTax) {
                const byId = new Map(vows.value.map(p => [String((p && p.id) || '').trim(), p]));
                byId.set(id, vowData);   // 新增/编辑中的这条也要参与遍历
                const seen = new Set([id]);
                const queue = [id];
                while (queue.length) {
                    const cur = byId.get(queue.shift());
                    if (!cur) continue;
                    [...(Array.isArray(cur.evoFrom) ? cur.evoFrom : []), ...(Array.isArray(cur.evoTo) ? cur.evoTo : [])]
                        .forEach(nid => {
                            const k = String(nid || '').trim();
                            if (k && !seen.has(k)) { seen.add(k); queue.push(k); }
                        });
                }
                let taxSynced = 0;
                seen.forEach(cid => {
                    if (cid === id) return;
                    const member = byId.get(cid);
                    if (!member) return;
                    const next = JSON.parse(JSON.stringify(tax));
                    if (JSON.stringify(member.taxonomy || {}) !== JSON.stringify(next)) {
                        member.taxonomy = next;
                        taxSynced++;
                    }
                });
                if (taxSynced > 0) {
                    // 落盘交给下方统一的 saveToLocal / VowmonStore.save，这里只提示
                    VowmonDialog.toast(`分类学已同步到进化链上另外 ${taxSynced} 只精灵`, 'success');
                }
            }

            if (isEdit.value) vows.value[editIndex.value] = vowData;
            else vows.value.unshift(vowData);

            saveToLocal();
            // 写入本机镜像：前台（同一台电脑）立刻就能看到这次改动
            if (window.VowmonStore) VowmonStore.save('vows', { vows: vows.value });
            // 双向互通：把精灵的天禀写回天禀库（traits-data）——
            //   天禀1/天禀2 → 该天禀的 pokemons；隐藏天禀 → hiddenPokemons；
            //   精灵上已删掉的天禀会从对应天禀条目里移除；天禀库里没有的自动创建
            syncVowTraitsToTraitList(vowData);
            showModal.value = false;
        };

        // 天禀 ↔ 精灵 双向同步（精灵编辑器侧）
        const nextTraitIdLocal = () => {
            let max = 0;
            traits.value.forEach(t => {
                const m = String((t && t.id) || '').trim().match(/^t(\d+)$/);
                if (m) max = Math.max(max, parseInt(m[1], 10));
            });
            return 't' + String(max + 1).padStart(3, '0');
        };

        const syncVowTraitsToTraitList = (vowData) => {
            const vowId = String(vowData.id == null ? '' : vowData.id).trim();
            if (!vowId) return;
            const normal = [vowData.ability, vowData.ability2].filter(n => n && String(n).trim());
            const hidden = (vowData.hiddenAbility && String(vowData.hiddenAbility).trim()) ? [vowData.hiddenAbility] : [];
            const normalSet = new Set(normal);
            const hiddenSet = new Set(hidden);
            let changed = false;

            traits.value.forEach(t => {
                if (!t || !t.name) return;
                if (!Array.isArray(t.pokemons)) t.pokemons = [];
                if (!Array.isArray(t.hiddenPokemons)) t.hiddenPokemons = [];
                const shouldNormal = normalSet.has(t.name);
                const shouldHidden = hiddenSet.has(t.name);
                if (!shouldNormal && !shouldHidden) {
                    const before = t.pokemons.length + t.hiddenPokemons.length;
                    t.pokemons = t.pokemons.filter(n => String(n) !== vowId);
                    t.hiddenPokemons = t.hiddenPokemons.filter(n => String(n) !== vowId);
                    if (before !== t.pokemons.length + t.hiddenPokemons.length) changed = true;
                } else if (shouldHidden) {
                    if (!t.hiddenPokemons.some(n => String(n) === vowId)) { t.hiddenPokemons.push(vowId); changed = true; }
                    if (t.pokemons.some(n => String(n) === vowId)) { t.pokemons = t.pokemons.filter(n => String(n) !== vowId); changed = true; }
                } else {
                    if (!t.pokemons.some(n => String(n) === vowId)) { t.pokemons.push(vowId); changed = true; }
                    if (t.hiddenPokemons.some(n => String(n) === vowId)) { t.hiddenPokemons = t.hiddenPokemons.filter(n => String(n) !== vowId); changed = true; }
                }
            });

            // 精灵上填写但天禀库里不存在的天禀 → 自动创建条目
            const ensureTrait = (name, effect, isHidden) => {
                if (!name || traits.value.some(t => t.name === name)) return;
                traits.value.unshift({
                    id: nextTraitIdLocal(),
                    name,
                    types: Array.isArray(vowData.types) ? JSON.parse(JSON.stringify(vowData.types)) : [],
                    pokemons: isHidden ? [] : [vowId],
                    hiddenPokemons: isHidden ? [vowId] : [],
                    effect: effect || ''
                });
                changed = true;
            };
            ensureTrait(vowData.ability, vowData.abilityEffect, false);
            ensureTrait(vowData.ability2, vowData.ability2Effect, false);
            ensureTrait(vowData.hiddenAbility, vowData.hiddenAbilityEffect, true);

            if (changed) {
                localStorage.setItem('vowmon_traits_data', JSON.stringify(traits.value));
                if (window.VowmonStore) VowmonStore.save('traits', { traits: traits.value });
            }
        };

        // 删除逻辑：确认弹窗走统一的 VowmonDialog（js/dialog.js + css/dialog.css）
        const openDeleteConfirm = (vow) => {
            // 列表按编号排序展示，删除索引按对象引用反查
            const index = vows.value.indexOf(vow);
            deleteTargetIndex.value = index;
            deleteTargetName.value = vow ? vow.name : '';
            VowmonDialog.confirm(
                `您确定要永久删除精灵 <strong>${VowmonDialog.esc(name)}</strong> 吗？此操作不可撤销。`,
                { type: 'danger', title: '确认删除', okText: '确认删除', cancelText: '再想想', html: true }
            ).then((ok) => {
                if (ok) confirmDelete();
            });
        };

        const confirmDelete = () => {
            if (deleteTargetIndex.value > -1) {
                vows.value.splice(deleteTargetIndex.value, 1);
                if (vows.value.length > 0 && (listPage.value - 1) * listPageSize >= vows.value.length) {
                    listPage.value--;
                }
                saveToLocal();
                if (window.VowmonStore) VowmonStore.save('vows', { vows: vows.value });
                VowmonDialog.toast('已删除', 'success');
            }
            deleteTargetIndex.value = -1;
        };

        // 同步到多个仓库
        /* ———— 天地图鉴 Tab：四个类别的中文名与说明可自定义（存数据仓库 game/realm-data.json） ———— */
        const REALM_KEYS = [
            { key: 'legendary', icon: 'fa-solid fa-crown', color: '#d4a017' },
            { key: 'mythical', icon: 'fa-solid fa-cloud-moon', color: '#b678e0' },
            { key: 'starter', icon: 'fa-solid fa-seedling', color: '#48bb78' },
            { key: 'late', icon: 'fa-solid fa-hourglass-half', color: '#ed8936' }
        ];
        const DEFT_REALM_LABELS = { legendary: '权柄精灵', mythical: '遥世精灵', starter: '伙伴精灵', late: '晚熟精灵' };
        const DEFT_REALM_DESCS = {
            legendary: '能够执掌世界规则的精灵。它们是天地秩序的基石，力量稳定而宏大，在世界的记载里拥有明确的名号与定位。',
            mythical: '栖身于远离凡俗的偏远秘境，和人类活动的世界相互隔绝。并非隐匿自身，只是居所遥不可及，绝大多数训练家终生无缘相见。',
            starter: '适合和新人结伴启程的精灵，性格亲和，容易建立羁绊，是踏上旅途时可供选择的搭档。',
            late: '成长节奏更为缓慢的精灵。前期实力平平，需要长久陪伴与磨砺，待到后期才能解锁潜藏的力量。'
        };
        const realmLabels = ref(Object.assign({}, DEFT_REALM_LABELS));
        const realmDescs = ref(Object.assign({}, DEFT_REALM_DESCS));
        const isRealmSyncing = ref(false);
        const applyRealmData = (data) => {
            if (data && data.labels && typeof data.labels === 'object') {
                for (const k in DEFT_REALM_LABELS) {
                    realmLabels.value[k] = (data.labels[k] && String(data.labels[k]).trim()) || DEFT_REALM_LABELS[k];
                }
            }
            if (data && data.descs && typeof data.descs === 'object') {
                for (const k in DEFT_REALM_DESCS) {
                    realmDescs.value[k] = (data.descs[k] && String(data.descs[k]).trim()) || DEFT_REALM_DESCS[k];
                }
            }
        };
        // 天地图鉴配置是可选增强数据：用 softReady 静默加载，失败就保持内置默认
        VowmonData.softReady(['realm']).then(applyRealmData).catch(function () { /* ignore */ });
        VowmonData.onChange('realm', applyRealmData);

        // 保存天地图鉴配置（写本机镜像，前台立刻生效；「一键同步」后进仓库）
        const saveRealm = () => {
            for (const k in realmLabels.value) realmLabels.value[k] = String(realmLabels.value[k] || '').trim() || DEFT_REALM_LABELS[k];
            if (window.VowmonStore) VowmonStore.save('realm', { labels: realmLabels.value, descs: realmDescs.value });
            VowmonDialog.toast('天地图鉴配置已保存，前台即刻生效；记得一键同步进仓库', 'success');
        };

        /* ———— 天地图鉴 Tab 内直接管理类别成员（添加 / 移除精灵的 realmTags） ———— */
        const realmSearch = ref({});
        const realmMembers = (key) => vows.value.filter(v => Array.isArray(v.realmTags) && v.realmTags.includes(key));
        const realmSearchResults = (key) => {
            const q = String(realmSearch.value[key] || '').trim().toLowerCase();
            if (!q) return [];
            const members = realmMembers(key);
            return vows.value
                .filter(v => !members.includes(v))
                .filter(v => String(v.name || '').toLowerCase().includes(q) || String(v.id || '').toLowerCase().includes(q))
                .slice(0, 8);
        };
        const persistVowsQuick = () => {
            saveToLocal();
            // 写入本机镜像：前台（同一台电脑）立刻就能看到这次改动
            if (window.VowmonStore) VowmonStore.save('vows', { vows: vows.value });
        };
        const addRealmVow = (key, vow) => {
            if (!vow) return;
            if (!Array.isArray(vow.realmTags)) vow.realmTags = [];
            if (!vow.realmTags.includes(key)) vow.realmTags.push(key);
            realmSearch.value[key] = '';
            persistVowsQuick();
            VowmonDialog.toast('已加入「' + (realmLabels.value[key] || key) + '」', 'success', { duration: 1600 });
        };
        const removeRealmVow = (key, vow) => {
            if (!vow || !Array.isArray(vow.realmTags)) return;
            vow.realmTags = vow.realmTags.filter(t => t !== key);
            persistVowsQuick();
            VowmonDialog.toast('已移出「' + (realmLabels.value[key] || key) + '」', 'info', { duration: 1600 });
        };
        const hideImgOnError = (e) => { if (e && e.target) e.target.style.display = 'none'; };
        // 天地图鉴配置同步到数据仓库
        const syncRealm = async () => {
            if (!config.value.token || !config.value.owner || !config.value.dataRepos) {
                VowmonDialog.alert('请先在【同步配置】中填写信息。', { type: 'warning', title: '还没配置好', okText: '去配置' }).then(() => switchTab('settings'));
                return;
            }
            isRealmSyncing.value = true;
            try {
                const jsonString = JSON.stringify({ labels: realmLabels.value, descs: realmDescs.value }, null, 4) + '\n';
                const repos = config.value.dataRepos.split(',').map(s => s.trim()).filter(s => s);
                for (const repo of repos) {
                    await GitHubSync.uploadFile(
                        config.value.token, config.value.owner, repo,
                        'game/realm-data.json', jsonString, 'Admin Panel: Update realm data', false
                    );
                }
                if (window.VowmonStore) VowmonStore.markSynced('realm');
                VowmonDialog.toast('天地图鉴配置已同步到所有配置的仓库', 'success', { duration: 3200 });
            } catch (error) {
                VowmonDialog.alert('同步失败，请检查 Token 权限和仓库名。', {
                    type: 'danger',
                    title: '同步失败',
                    detail: error && error.message ? error.message : String(error)
                });
            } finally {
                isRealmSyncing.value = false;
            }
        };

        const syncToGitHub = async () => {
            if (!config.value.token || !config.value.owner || !config.value.dataRepos) {
                VowmonDialog.alert('请先在【同步配置】中填写信息。', {
                    type: 'warning',
                    title: '还没配置好',
                    okText: '去配置'
                }).then(() => switchTab('settings'));
                return;
            }
            isSyncing.value = true;
            try {
                // 解析多个数据仓库（差异对比取第一个仓库的当前版本）
                const repos = config.value.dataRepos.split(',').map(s => s.trim()).filter(s => s);
                const firstRepo = repos[0];

                // 先取云端当前版本做 diff（文件不存在 = 首次同步，视为空）
                let remoteBag = null;
                try {
                    remoteBag = await GitHubSync.downloadJson(config.value.token, config.value.owner, firstRepo, 'game/vow-data.json');
                } catch (e) {
                    throw e;   // Token / 网络错误直接中止，不做盲传
                }

                // 弹出差异预览：每条修改可单独勾选是否上传
                const res = await VowmonDiff.review({
                    mode: 'push',
                    sourceLabel: '本机草稿',
                    targetLabel: '云端仓库（' + firstRepo + '）',
                    sections: [{
                        label: '精灵',
                        local: vows.value,
                        remote: remoteBag && Array.isArray(remoteBag.vows) ? remoteBag.vows : [],
                        key: v => v.id,
                        name: v => v.name || v.id
                    }]
                });
                if (!res.ok) {
                    if (res.empty) VowmonDialog.toast('本机与云端内容一致，无需同步', 'info', { duration: 2600 });
                    return;
                }

                // 只上传勾选的修改（未勾选的保持云端原样）
                const jsonString = JSON.stringify({ vows: res.sections[0].merged }, null, 4) + '\n';
                for (let repo of repos) {
                    await GitHubSync.uploadFile(
                        config.value.token, config.value.owner, repo,
                        'game/vow-data.json', jsonString, 'Admin Panel: Update vow data', false
                    );
                }

                // 全选（完整同步）才清「未同步」标记；部分上传说明本机还有未推送的改动
                if (res.all && window.VowmonStore) VowmonStore.markSynced('vows');
                VowmonDialog.toast('已上传 ' + res.count + ' 处修改到 ' + repos.length + ' 个仓库', 'success', { duration: 3200 });
            } catch (error) {
                VowmonDialog.alert('同步失败，请检查 Token 权限和仓库名。', {
                    type: 'danger',
                    title: '同步失败',
                    detail: error && error.message ? error.message : String(error)
                });
            } finally {
                isSyncing.value = false;
            }
        };

        // 从数据仓库拉取最新数据（弹出差异预览，每条修改可单独勾选是否拉取）
        const pullFromRepo = async () => {
            const repo = String(config.value.dataRepos || '').split(/[\s,，]+/).map(s => s.trim()).filter(Boolean)[0];
            if (!config.value.token || !config.value.owner || !repo) {
                VowmonDialog.alert('请先在【同步配置】中填写 Token、用户名和数据仓库名。', {
                    type: 'warning', title: '还没配置好', okText: '去配置'
                }).then(() => switchTab('settings'));
                return;
            }

            isSyncing.value = true;
            try {
                const bag = await GitHubSync.downloadJson(config.value.token, config.value.owner, repo, 'game/vow-data.json');
                if (!bag || !Array.isArray(bag.vows)) throw new Error('仓库里没有 game/vow-data.json，或字段不是 vows 数组');

                // 弹出差异预览：每条修改可单独勾选是否覆盖本机
                const res = await VowmonDiff.review({
                    mode: 'pull',
                    sourceLabel: '云端仓库（' + repo + '）',
                    targetLabel: '本机草稿',
                    sections: [{
                        label: '精灵',
                        local: vows.value,
                        remote: bag.vows,
                        key: v => v.id,
                        name: v => v.name || v.id
                    }]
                });
                if (!res.ok) {
                    if (res.empty) VowmonDialog.toast('云端与本机内容一致，无需拉取', 'info', { duration: 2600 });
                    return;
                }

                vows.value = JSON.parse(JSON.stringify(res.sections[0].merged));
                localStorage.setItem('vowmon_vows_data', JSON.stringify(vows.value));
                // 全选拉取 = 本机与云端完全一致 → replace（清脏标记）；
                // 部分拉取 = 本机还有未推送的改动 → save（保留脏标记）
                if (res.all && window.VowmonStore) VowmonStore.replace('vows', { vows: vows.value });
                else if (window.VowmonStore) VowmonStore.save('vows', { vows: vows.value });
                // 顺带刷新天禀库（保持精灵 ↔ 天禀关联一致）
                try {
                    const tbag = await GitHubSync.downloadJson(config.value.token, config.value.owner, repo, 'game/traits-data.json');
                    if (tbag && Array.isArray(tbag.traits)) {
                        traits.value = tbag.traits.map(t => ({
                            ...t,
                            pokemons: Array.isArray(t.pokemons) ? t.pokemons : [],
                            hiddenPokemons: Array.isArray(t.hiddenPokemons) ? t.hiddenPokemons : []
                        }));
                        localStorage.setItem('vowmon_traits_data', JSON.stringify(traits.value));
                        if (window.VowmonStore) VowmonStore.replace('traits', { traits: traits.value });
                    }
                } catch (e) { /* traits-data 拉取失败不影响精灵数据 */ }
                listPage.value = 1;
                VowmonDialog.toast('已拉取 ' + res.count + ' 处修改（共 ' + vows.value.length + ' 条精灵）', 'success', { duration: 3200 });
            } catch (error) {
                VowmonDialog.alert('拉取失败，请检查 Token 权限和仓库名。', {
                    type: 'danger',
                    title: '拉取失败',
                    detail: error && error.message ? error.message : String(error)
                });
            } finally {
                isSyncing.value = false;
            }
        };

        return {
            currentTab, switchTab, vows, config, typeData, showModal, isEdit, form, isSyncing, isUploading, isSaving,
            imgSizeOptions, REALM_META, toggleRealm,
            REALM_KEYS, realmLabels, realmDescs, isRealmSyncing, saveRealm, syncRealm,
            realmSearch, realmMembers, realmSearchResults, addRealmVow, removeRealmVow, hideImgOnError,
            showToken, configFilledCount, resetDataBase, resetImgBase,
            isBulkPulling, bulkRows, bulkSummary, bulkConfirmOpen, bulkDirtyKeys,
            bulkShowDiff, bulkDiffLoading, bulkDiffError, bulkDiffGroups, bulkDiffCounts, bulkDiffHasError,
            toggleBulkShowDiff,
            bulkStatusText, hasFailedBulk, bulkLabel, pullAllData, cancelBulkConfirm, confirmBulkPull, retryFailedBulk,
            activeDropdown, fileInput, previewImageUrl,
            // 其他形态（VOW-158）
            addVowForm, removeVowForm, moveVowForm, clearFormImage,
            triggerFormImageUpload, handleFormImageUpload, formPreview,
            formImageUploading, formFileInput,
            shinyFileInput, shinyInput, isShinyUploading, shinyProgress,
            shinyPreview, addShinyByInput, removeShiny, triggerShinyUpload, handleShinyUpload,
            showColSettings, allColumns, visibleCols,
            showAbility2, showHiddenAbility, abilityMenuOpen, addAbilityExtra, removeAbilityExtra,
            showSelectionModal, selectionType, selectionSearchQuery, selectionPage,
            filteredSelectionList, paginatedSelectionList,
            showEvoModal, evoTarget, evoSearchQuery, evoSelection,
            vowNameById, filteredEvoVows, openEvoModal, toggleEvoPick, confirmEvoModal, removeEvo,
            regionInput, allRegions, regionSuggestions, regionUsedCount, addRegion, toggleRegion, removeRegion, regionText,
            listPage, listPageSize, paginatedVows,
            deleteTargetName,
            closeModal,
            closeAllDropdowns, toggleDropdown, selectOption, openSelectionModal, selectFromModal,
            openEditor, saveVow, openDeleteConfirm, confirmDelete, saveConfig, syncToGitHub, pullFromRepo, toggleType, 
            triggerFileUpload, handleFileUpload, updatePreview, getThumbUrl, getTypeIcon, getTypeColor,
            window
        };
    }
}).mount('#app');
});