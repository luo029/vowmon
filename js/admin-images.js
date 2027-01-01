/* ==========================================================================
   Vowmon Wiki 后台 —— 图片管理
   --------------------------------------------------------------------------
   职责：
     1. 读取「同步配置」中的所有图片仓库（支持英文逗号分隔的多个仓库）；
     2. 递归扫描每个仓库的全部目录（精灵 / 人物 / 物品 / 其他），展示缩略图 / 路径 / 所属仓库；
     3. 把仓库图片与精灵、人物、物品数据做关联（按路径 / 文件名匹配）；
     4. 支持上传图片到指定仓库、删除图片、把精灵类图片绑定到精灵。
   依赖：Vue3 / type-config.js / data-loader.js / github-api.js / common-ui.js
   ========================================================================== */
const { createApp, ref, reactive, computed, watch, onMounted } = Vue;
VowmonData.ready(['vows', 'characters', 'items'], { fresh: true }).then(function () {

createApp({
    setup() {
        const IMAGE_EXT = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i;

        const config = ref({ token: '', owner: '', dataRepos: '', imgRepos: '', imgCdnBase: '' });
        const vows = ref([]);
        const characters = ref([]);
        const items = ref([]);

        const TYPE_OPTIONS = [
            { label: '全部类型', value: 'all' },
            { label: '精灵', value: 'sprite' },
            { label: '人物', value: 'character' },
            { label: '物品', value: 'item' },
            { label: '其他', value: 'other' }
        ];
        const TYPE_META = {
            sprite: { label: '精灵', icon: 'fa-paw', badgeClass: 'badge-type-sprite' },
            character: { label: '人物', icon: 'fa-user', badgeClass: 'badge-type-character' },
            item: { label: '物品', icon: 'fa-cube', badgeClass: 'badge-type-item' },
            other: { label: '其他', icon: 'fa-file-image', badgeClass: 'badge-type-other' }
        };

        const currentTab = ref('repo');
        const isLoading = ref(false);
        const loadError = ref('');
        const repoStatus = ref([]);   // [{ repo, ok, count, error }]
        const allImages = ref([]);    // [{ repo, path, name, sha, type, url, usedBy:[] }]

        const repoSearch = ref('');
        const repoFilter = ref('all');
        const typeFilter = ref('all');
        const usageFilter = ref('all');

        const vowSearch = ref('');
        const vowStatusFilter = ref('all');

        // 上传
        const showUploadModal = ref(false);
        const uploadVow = ref(null);
        const uploadRepo = ref('');
        const uploadPath = ref('');
        const uploadPreview = ref('');
        const uploadFileInput = ref(null);
        const isUploading = ref(false);

        // 删除（确认弹窗由 VowmonDialog 负责显示）
        const deleteTarget = ref(null);
        const isDeleting = ref(false);

        // 绑定精灵
        const showBindModal = ref(false);
        const bindImage = ref(null);
        const bindSearch = ref('');
        // 绑到哪个位置：image = 主图（替换原图），shiny = 异色图（追加，不动主图）
        const bindMode = ref('image');

        // 上传时同样要选位置，避免把异色图当成主图覆盖掉
        const uploadMode = ref('image');

        // 文件名像异色的：001_s.png / 001_s2.png / 001_shiny.png（与后台命名规则一致）
        const looksShiny = (path) => /_s\d*\.(png|jpe?g|webp)$/i.test(String(path || '')) ||
            /_shiny\d*\./i.test(String(path || ''));

        // 提示：统一走 VowmonDialog 的轻提示（js/dialog.js），不再自己维护一份 toast
        const showToast = (msg, type = 'ok') => {
            VowmonDialog.toast(msg, type === 'err' ? 'danger' : 'success', { duration: 3200 });
        };

        /* ------------------------------ 配置 / 数据 ------------------------------ */
        const imgRepos = computed(() =>
            (config.value.imgRepos || '')
                .split(',')
                .map(s => s.trim())
                .filter(Boolean)
        );
        const hasConfig = computed(() =>
            !!(config.value.token && config.value.owner && imgRepos.value.length)
        );

        const loadConfigAndVows = () => {
            const storedConfig = localStorage.getItem('vowmon_sync_config');
            if (storedConfig) {
                try { Object.assign(config.value, JSON.parse(storedConfig)); } catch (e) { /* ignore */ }
            }
            // VOW-187：数据来源顺序 —— 本机镜像 → 刚回源的全局数据 → 旧 localStorage key；选定后回写旧 key
            vows.value = readDataList('vows', 'allVowsData', 'vows');
            if (!vows.value.length) {
                try {
                    const storedVows = localStorage.getItem('vowmon_vows_data') || localStorage.getItem('vowmon_pets_data');
                    if (storedVows) vows.value = JSON.parse(storedVows);
                } catch (e) { /* ignore */ }
            }
            localStorage.setItem('vowmon_vows_data', JSON.stringify(vows.value));
            characters.value = readDataList('characters', 'allCharactersData', 'characters');
            items.value = readDataList('items', 'allItemsData', 'items');
        };

        // 优先取本机镜像（后台刚改过、尚未同步的数据），没有再退回数据加载器写入的全局变量
        const readDataList = (key, globalName, field) => {
            try {
                if (window.VowmonStore && typeof VowmonStore.getMirror === 'function') {
                    const mirror = VowmonStore.getMirror(key);
                    if (mirror && Array.isArray(mirror[field])) return mirror[field];
                }
            } catch (e) { /* ignore */ }
            const g = window[globalName];
            return Array.isArray(g) ? g : [];
        };

        const saveVows = () => {
            localStorage.setItem('vowmon_vows_data', JSON.stringify(vows.value));
            // 写入本机镜像：前台（同一台电脑）立刻就能看到这次改动
            if (window.VowmonStore) VowmonStore.save('vows', { vows: vows.value });
        };

        // 往精灵的异色列表里追加一张（去重），不动主图
        const addShinyToVow = (vow, path) => {
            if (!Array.isArray(vow.shiny)) vow.shiny = [];
            if (vow.shiny.indexOf(path) !== -1) return false;
            vow.shiny.push(path);
            return true;
        };

        // 按仓库生成 CDN 基础路径：
        //   - 支持 {repo} 占位符；
        //   - 若基础路径里出现了某个已配置仓库名，则把它替换成目标仓库（适配多仓库）；
        //   - 都没写则用 jsdelivr 默认规则。
        const buildCdnBase = (repo) => {
            let raw = (config.value.imgCdnBase || '').trim().replace(/\/+$/, '');
            // 后台没填就看仓库里的默认值，别一上来就掉到 jsDelivr
            if (!raw) raw = String((window.VOWMON_SITE_CONFIG || {}).imgCdnBase || '').trim().replace(/\/+$/, '');
            if (raw) {
                if (raw.indexOf('{repo}') !== -1) return raw.replace(/\{repo\}/g, repo);
                // 长的仓库名优先替换，避免 img1 先匹配到 img10 的前缀
                const sorted = imgRepos.value.slice().sort((a, b) => b.length - a.length);
                for (const r of sorted) {
                    if (r && raw.indexOf(r) !== -1) return raw.split(r).join(repo);
                }
                return raw;
            }
            return `https://cdn.jsdelivr.net/gh/${config.value.owner}/${repo}@main`;
        };

        const fileUrl = (repo, path) => {
            // 后台看图要「新」：jsDelivr 忽略查询参数且分支内容缓存 12 小时，
            // 同名替换上传后会长期显示旧图。这里统一改走 raw.githubusercontent
            // （边缘缓存仅 5 分钟），配合调用处的 ?v=sha 缓存戳，替换后刷新立即可见。
            let base = buildCdnBase(repo);
            const gh = base.match(/https:\/\/cdn\.jsdelivr\.net\/gh\/([^/]+)\/([^@/]+)@main/);
            if (gh) base = `https://raw.githubusercontent.com/${gh[1]}/${gh[2]}/main`;
            return base + '/' + String(path).replace(/^\/+/, '');
        };

        /* ------------------------------ 扫描仓库 ------------------------------ */
        // 按仓库路径前缀归类：sprites/ 精灵、characters/ 人物、items/ 物品，其余归其他。
        const classifyImage = (path) => {
            const p = String(path || '').replace(/^\/+/, '').toLowerCase();
            if (p.indexOf('sprites/') === 0) return 'sprite';
            if (p.indexOf('characters/') === 0) return 'character';
            if (p.indexOf('items/') === 0) return 'item';
            return 'other';
        };

        const githubHeaders = () => ({
            'Authorization': `Bearer ${config.value.token}`,
            'Accept': 'application/vnd.github.v3+json'
        });

        const githubErrorMessage = async (res, fallback) => {
            const err = await res.json().catch(() => ({}));
            if (res.status === 401 || res.status === 403) {
                return err.message || '没有权限读取该仓库，请检查 Token 是否授权了 Contents 读权限。';
            }
            return err.message || fallback;
        };

        // Git Trees 被截断时的兜底：逐目录递归读取 Contents API，保证不遗漏嵌套目录
        const listRepoFilesByContents = async (owner, repo) => {
            const headers = githubHeaders();
            const out = [];
            const queue = [''];
            const visited = new Set();
            while (queue.length) {
                const dir = queue.shift();
                if (visited.has(dir)) continue;
                visited.add(dir);
                const clean = String(dir || '').replace(/^\/+|\/+$/g, '');
                const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${clean}`;
                const res = await fetch(url, { headers });
                if (res.status === 404) continue;
                if (!res.ok) throw new Error(await githubErrorMessage(res, '读取仓库目录失败'));
                const data = await res.json();
                const list = Array.isArray(data) ? data : (data && data.path ? [data] : []);
                list.forEach(item => {
                    if (!item || !item.path) return;
                    if (item.type === 'dir') {
                        queue.push(item.path);
                    } else if (item.type === 'file') {
                        const name = item.name || item.path.split('/').pop();
                        if (!IMAGE_EXT.test(name)) return;
                        out.push({ name, path: item.path, sha: item.sha, size: item.size || 0, type: 'file' });
                    }
                });
            }
            return out;
        };

        // 每个仓库只取一次默认分支 + 一次递归树，覆盖仓库内所有目录（含嵌套），避免逐目录请求触发限流
        const listRepoImages = async (repo) => {
            const owner = config.value.owner;
            const headers = githubHeaders();
            const repoUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
            const repoRes = await fetch(repoUrl, { headers });
            if (repoRes.status === 404) return [];
            if (!repoRes.ok) throw new Error(await githubErrorMessage(repoRes, '读取仓库信息失败'));
            const meta = await repoRes.json();
            const branch = meta.default_branch || 'main';

            const treeRes = await fetch(`${repoUrl}/git/trees/${encodeURIComponent(branch)}?recursive=1`, { headers });
            if (treeRes.status === 404 || treeRes.status === 409) return [];
            if (!treeRes.ok) throw new Error(await githubErrorMessage(treeRes, '读取仓库文件树失败'));
            const payload = await treeRes.json();
            if (payload && payload.truncated) return listRepoFilesByContents(owner, repo);

            return (payload.tree || [])
                .filter(node => node && node.type === 'blob' && node.path && IMAGE_EXT.test(node.path))
                .map(node => ({
                    name: node.path.split('/').pop(),
                    path: node.path,
                    sha: node.sha,
                    size: node.size || 0,
                    type: 'file'
                }));
        };

        const loadAll = async () => {
            if (!hasConfig.value) return;
            isLoading.value = true;
            loadError.value = '';
            allImages.value = [];
            repoStatus.value = [];

            const seen = new Set();
            const collected = [];

            // 多仓库并行读取，每仓库一份完整文件树
            const results = await Promise.all(imgRepos.value.map(repo =>
                listRepoImages(repo)
                    .then(files => ({ repo, files, error: '' }))
                    .catch(e => ({ repo, files: [], error: (e && e.message) || '读取失败' }))
            ));

            const statusMap = new Map();
            imgRepos.value.forEach(repo => statusMap.set(repo, { repo, ok: true, count: 0, error: '' }));

            results.forEach(r => {
                const st = statusMap.get(r.repo);
                if (!st) return;
                if (r.error) {
                    st.ok = false;
                    st.error = r.error;
                    return;
                }
                r.files.forEach(f => {
                    if (f.type !== 'file' || !IMAGE_EXT.test(f.name)) return;
                    const key = r.repo + '|' + f.path;
                    if (seen.has(key)) return;
                    seen.add(key);
                    const type = classifyImage(f.path);
                    const typeMeta = TYPE_META[type];
                    collected.push({
                        repo: r.repo,
                        path: f.path,
                        name: f.name,
                        sha: f.sha,
                        size: f.size,
                        type,
                        typeLabel: typeMeta.label,
                        typeIcon: typeMeta.icon,
                        typeBadgeClass: typeMeta.badgeClass,
                        // 缩略图 URL 带上文件 sha 作缓存戳：同名替换上传后 sha 会变，
                        // 新 URL 必然绕开 CF/浏览器缓存，刷新仓库立刻就能看到新图
                        url: fileUrl(r.repo, f.path) + (f.sha ? '?v=' + String(f.sha).slice(0, 8) : ''),
                        usedBy: [],
                        usedByIcons: []
                    });
                    st.count++;
                });
            });

            repoStatus.value = imgRepos.value.map(repo => statusMap.get(repo));
            allImages.value = collected;

            // 建立图片 -> 精灵 / 人物 / 物品 的关联
            buildUsage();

            isLoading.value = false;
            const failed = repoStatus.value.filter(s => !s.ok);
            if (failed.length) {
                loadError.value = `${failed.length} 个仓库读取失败：${failed.map(s => s.repo).join('、')}。请检查 Token 权限与仓库名。`;
            }
        };

        // 索引：把「拿精灵图去图片堆里找」从 O(图片数) 降到 O(1)
        // 1000 只精灵（含异色约 2000 张图）用原来的双重遍历要跑几百万次字符串比较，
        // 主线程会卡好几秒，所以这里预建 path / 文件名两张表。只读 allImages，随它一起重算。
        const imageIndex = computed(() => {
            const byPath = new Map();
            const byName = new Map();
            allImages.value.forEach(img => {
                byPath.set(img.path, img);
                if (!byName.has(img.name)) byName.set(img.name, []);
                byName.get(img.name).push(img);
            });
            return { byPath, byName };
        });

        // 匹配规则：路径完全一致优先，否则按文件名命中（兼容外链 / 不同 CDN 前缀）
        const findImage = (vowImage) => {
            if (!vowImage) return null;
            const a = String(vowImage).replace(/\\/g, '');
            const exact = imageIndex.value.byPath.get(a);
            if (exact) return exact;
            const aName = a.split('/').pop().split('?')[0];
            const list = aName ? imageIndex.value.byName.get(aName) : null;
            return list && list.length ? list[0] : null;
        };

        // 全部命中（路径命中 + 同名命中，去重），用于统计「哪张图被谁用了」
        const matchImages = (vowImage) => {
            if (!vowImage) return [];
            const a = String(vowImage).replace(/\\/g, '');
            const aName = a.split('/').pop().split('?')[0];
            const out = [];
            const seen = new Set();
            const exact = imageIndex.value.byPath.get(a);
            if (exact) { out.push(exact); seen.add(exact); }
            const list = aName ? (imageIndex.value.byName.get(aName) || []) : [];
            list.forEach(img => { if (!seen.has(img)) { out.push(img); seen.add(img); } });
            return out;
        };

        const toRefList = (v) => {
            if (Array.isArray(v)) return v.filter(Boolean);
            const s = v == null ? '' : String(v).trim();
            return s ? [s] : [];
        };

        const buildUsage = () => {
            allImages.value.forEach(img => { img.usedBy = []; img.usedByIcons = []; });
            const mark = (img, who, icon) => {
                if (!who || !img) return;
                if (!img.usedBy.includes(who)) {
                    img.usedBy.push(who);
                    if (!Array.isArray(img.usedByIcons)) img.usedByIcons = [];
                    img.usedByIcons.push(icon || 'fa-link');
                }
            };
            const markRef = (ref, who, icon) => {
                toRefList(ref).forEach(v => matchImages(v).forEach(img => mark(img, who, icon)));
            };
            // 精灵：主图 + 异色图 + 附加形态图（如守夜驹的焰鬃形态 forms[].image）
            vows.value.forEach(p => {
                const label = p.name || p.id;
                markRef(p.image, label, 'fa-paw');
                toRefList(p.shiny).forEach(sp => markRef(sp, label + '（异色）', 'fa-paw'));
                (Array.isArray(p.forms) ? p.forms : []).forEach(f => {
                    if (!f) return;
                    const fl = (f.name || f.id) ? label + '·' + (f.name || f.id) : label + '（形态）';
                    markRef(f.image, fl, 'fa-paw');
                    toRefList(f.shiny).forEach(sp => markRef(sp, fl + '（异色）', 'fa-paw'));
                });
            });
            // 人物：头像（立绘 / 圆头像）
            characters.value.forEach(c => {
                const label = c && (c.name || c.id);
                if (!label) return;
                markRef(c.avatar, String(label), 'fa-user');
                markRef(c.avatarFace, String(label), 'fa-user');
            });
            // 物品：图标
            items.value.forEach(it => {
                const label = it && (it.name || it.id);
                if (!label) return;
                markRef(it.icon, String(label), 'fa-cube');
            });
        };

        /* ------------------------------ 派生数据 ------------------------------ */
        const filteredRepoImages = computed(() => {
            const kw = repoSearch.value.trim().toLowerCase();
            return allImages.value.filter(img => {
                if (repoFilter.value !== 'all' && img.repo !== repoFilter.value) return false;
                if (typeFilter.value !== 'all' && img.type !== typeFilter.value) return false;
                if (usageFilter.value === 'used' && !img.usedBy.length) return false;
                if (usageFilter.value === 'unused' && img.usedBy.length) return false;
                if (kw) {
                    const hay = (img.name + ' ' + img.path + ' ' + img.repo + ' ' + img.usedBy.join(' ')).toLowerCase();
                    if (hay.indexOf(kw) === -1) return false;
                }
                return true;
            });
        });

        // 精灵图片行：状态 ok / missing / empty / external
        const vowRows = computed(() => vows.value.map(p => {
            const image = p.image || '';
            if (!image) return { vow: p, status: 'empty', url: '', repo: '' };
            if (/^https?:\/\//i.test(image)) return { vow: p, status: 'external', url: image, repo: '' };
            const matched = findImage(image);
            if (matched) return { vow: p, status: 'ok', url: matched.url, repo: matched.repo };
            return { vow: p, status: 'missing', url: fileUrl(imgRepos.value[0] || '', image), repo: '' };
        }));

        const linkedCount = computed(() => vowRows.value.filter(r => r.status === 'ok').length);
        const missingVows = computed(() => vowRows.value.filter(r => r.status === 'missing' || r.status === 'empty'));

        const filteredVowRows = computed(() => {
            const kw = vowSearch.value.trim().toLowerCase();
            return vowRows.value.filter(r => {
                if (vowStatusFilter.value !== 'all' && r.status !== vowStatusFilter.value) return false;
                if (kw) {
                    const hay = ((r.vow.id || '') + ' ' + (r.vow.name || '') + ' ' + (r.vow.image || '')).toLowerCase();
                    if (hay.indexOf(kw) === -1) return false;
                }
                return true;
            });
        });

        /* ------------------------------ 分页 ------------------------------ */
        // 图片仓库可能上千张图，全部铺出来会同时生成上千个 <img> 并向 CDN 发请求，
        // 页面直接卡住甚至被 jsDelivr 限流，所以两个网格都按页渲染（每页 60）。
        const PAGE_SIZE = 60;
        const repoPage = ref(1);
        const vowPage = ref(1);

        const repoTotalPages = computed(() => Math.ceil(filteredRepoImages.value.length / PAGE_SIZE) || 1);
        const vowTotalPages = computed(() => Math.ceil(filteredVowRows.value.length / PAGE_SIZE) || 1);

        const paginatedRepoImages = computed(() => {
            const page = Math.min(Math.max(repoPage.value, 1), repoTotalPages.value);
            const start = (page - 1) * PAGE_SIZE;
            return filteredRepoImages.value.slice(start, start + PAGE_SIZE);
        });
        const paginatedVowRows = computed(() => {
            const page = Math.min(Math.max(vowPage.value, 1), vowTotalPages.value);
            const start = (page - 1) * PAGE_SIZE;
            return filteredVowRows.value.slice(start, start + PAGE_SIZE);
        });

        // 搜索结果或筛选条件一变就回到第 1 页，否则可能停在一个空页上
        watch([repoSearch, repoFilter, typeFilter, usageFilter], () => { repoPage.value = 1; });
        watch([vowSearch, vowStatusFilter], () => { vowPage.value = 1; });
        // 重新扫描后总页数可能变少，越界就纠正回来
        watch(repoTotalPages, (n) => { if (repoPage.value > n) repoPage.value = n; });
        watch(vowTotalPages, (n) => { if (vowPage.value > n) vowPage.value = n; });

        const statusText = (s) => ({ ok: '正常', missing: '缺失', empty: '未填写', external: '外链' }[s] || s);        // 异色图片张数（shiny 数组，可为空）
        const shinyCount = (p) => (p && Array.isArray(p.shiny) ? p.shiny.length : 0);
        const shortRepo = (r) => r.length > 16 ? r.slice(0, 14) + '…' : r;
        // 直接算，不再去 vowRows 里线性查找（模板里每行会调多次，千条时是 O(n²)）
        const getVowUrl = (p) => {
            const image = (p && p.image) || '';
            if (!image) return '';
            if (/^https?:\/\//i.test(image)) return image;
            const matched = findImage(image);
            return matched ? matched.url : fileUrl(imgRepos.value[0] || '', image);
        };

        const onImgError = (e) => {
            const el = e.target;
            el.style.visibility = 'hidden';
        };

        /* ------------------------------ 上传 ------------------------------ */
        // 切换位置时顺手把建议路径换掉（主图 ↔ 异色图），省得用户自己改文件名
        const setUploadMode = (mode) => {
            uploadMode.value = mode;
            const vow = uploadVow.value;
            if (!vow) return;
            const id = vow.id;
            const p = String(uploadPath.value || '');
            if (mode === 'shiny' && new RegExp('sprites/' + id + '\\.png$').test(p)) {
                uploadPath.value = `sprites/${id}_s.png`;
            } else if (mode === 'image' && looksShiny(p)) {
                uploadPath.value = `sprites/${id}.png`;
            }
        };

        const openUpload = (vow) => {
            if (!hasConfig.value) {
                showToast('请先在「同步配置」中填写仓库信息', 'err');
                return;
            }
            uploadVow.value = vow || null;
            uploadRepo.value = imgRepos.value[0] || '';
            uploadMode.value = 'image';
            if (vow && vow.image && !/^https?:\/\//i.test(vow.image)) {
                uploadPath.value = vow.image;
            } else if (vow) {
                uploadPath.value = `sprites/${vow.id}.png`;
            } else {
                uploadPath.value = 'sprites/';
            }
            uploadPreview.value = '';
            showUploadModal.value = true;
        };

        const handleUpload = async (event) => {
            const file = event.target.files && event.target.files[0];
            if (!file || !uploadRepo.value) return;

            isUploading.value = true;
            try {
                if (!window.ImageUtils) throw new Error('图片处理模块未加载，请强制刷新页面（Ctrl + F5）后重试');
                // 先压缩：等比缩放到配置尺寸以内，统一输出 PNG（保留透明背景）
                const img = await ImageUtils.compressToPng(file, config.value.imgSize || 512);

                let path = (uploadPath.value || '').trim().replace(/^\/+/, '');
                // 路径是目录（以 / 结尾或空）时，自动补全文件名
                if (!path || /\/$/.test(path)) {
                    const baseName = uploadVow.value
                        ? `${uploadVow.value.id}.png`
                        : (file.name.replace(/\.[^.]+$/, '') || 'image') + '.png';
                    path = path + baseName;
                }
                // 统一改为 .png 后缀，与压缩后的实际格式一致
                path = path.replace(/\.[^./]+$/, '') + '.png';
                // 没有目录前缀时补上 sprites/
                if (path.indexOf('/') === -1) path = 'sprites/' + path;

                await GitHubSync.uploadFile(
                    config.value.token, config.value.owner, uploadRepo.value,
                    path, img.base64, `Upload image: ${path}`, true
                );
                if (uploadVow.value) {
                    if (uploadMode.value === 'shiny') {
                        const added = addShinyToVow(uploadVow.value, path);
                        if (!added) showToast('这张图已经在该精灵的异色列表里了', 'err');
                    } else {
                        uploadVow.value.image = path;
                    }
                    saveVows();
                }
                uploadPreview.value = `data:image/png;base64,${img.base64}`;
                const target = uploadVow.value
                    ? (uploadMode.value === 'shiny' ? '已作为异色图追加到精灵' : '已上传并替换精灵主图')
                    : '图片上传成功';
                showToast(target + `（${img.canvasSize}×${img.canvasSize}，${ImageUtils.formatBytes(img.bytes)}）`);
                showUploadModal.value = false;
                await loadAll();
            } catch (err) {
                showToast('上传失败：' + err.message, 'err');
            } finally {
                isUploading.value = false;
                event.target.value = '';
            }
        };

        /* ------------------------------ 删除 ------------------------------ */
        const openDelete = (img) => {
            if (!img) return;
            const usedBy = Array.isArray(img.usedBy) ? img.usedBy : [];
            const extra = usedBy.length
                ? `<br><span class="vdlg-mark">该图片正被「${VowmonDialog.esc(usedBy.join('、'))}」使用，删除后相关精灵 / 人物 / 物品的图片将失效。</span>`
                : '';
            VowmonDialog.confirm(
                `确定要从仓库 <strong>${VowmonDialog.esc(img.repo)}</strong> 永久删除图片 <strong>${VowmonDialog.esc(img.name)}</strong> 吗？此操作不可撤销。${extra}`,
                { type: 'danger', title: '确认删除图片', okText: '确认删除', cancelText: '取消', html: true }
            ).then((ok) => {
                if (!ok) return;
                deleteTarget.value = img;
                confirmDelete();
            });
        };

        const confirmDelete = async () => {
            const img = deleteTarget.value;
            if (!img) return;
            isDeleting.value = true;
            try {
                await GitHubSync.deleteFile(
                    config.value.token, config.value.owner, img.repo,
                    img.path, img.sha, `Delete image: ${img.path}`
                );
                showToast('图片已删除');
                deleteTarget.value = null;
                await loadAll();
            } catch (err) {
                showToast('删除失败：' + err.message, 'err');
            } finally {
                isDeleting.value = false;
            }
        };

        /* ------------------------------ 绑定精灵 ------------------------------ */
        const replaceVowWith = (img) => {
            if (!img || img.type !== 'sprite') {
                showToast('只有精灵类图片可以设为精灵图', 'err');
                return;
            }
            bindImage.value = img;
            bindSearch.value = '';
            // 文件名像异色图就默认选「异色」，避免一按就把主图覆盖掉
            bindMode.value = looksShiny(img && img.path) ? 'shiny' : 'image';
            showBindModal.value = true;
        };

        const filteredBindVows = computed(() => {
            const kw = bindSearch.value.trim().toLowerCase();
            if (!kw) return vows.value;
            return vows.value.filter(p =>
                ((p.id || '') + ' ' + (p.name || '')).toLowerCase().indexOf(kw) !== -1
            );
        });

        const confirmBind = (vow) => {
            if (!bindImage.value || bindImage.value.type !== 'sprite') return;
            const path = bindImage.value.path;
            if (bindMode.value === 'shiny') {
                const added = addShinyToVow(vow, path);
                saveVows();
                showToast(added
                    ? `已把这张图作为异色图加到「${vow.name || vow.id}」（主图不变）`
                    : `「${vow.name || vow.id}」的异色列表里已经有这张图了`);
                if (!added) return;
            } else {
                vow.image = path;
                saveVows();
                showToast(`已将图片绑定到「${vow.name || vow.id}」的主图`);
            }
            showBindModal.value = false;
            bindImage.value = null;
            buildUsage();
        };

        /* ------------------------------ 工具 ------------------------------ */
        const copyPath = async (path) => {
            try {
                await navigator.clipboard.writeText(path);
                showToast('路径已复制');
            } catch (e) {
                const ta = document.createElement('textarea');
                ta.value = path;
                document.body.appendChild(ta);
                ta.select();
                try { document.execCommand('copy'); showToast('路径已复制'); }
                catch (err) { showToast('复制失败，请手动复制', 'err'); }
                document.body.removeChild(ta);
            }
        };

        onMounted(() => {
            loadConfigAndVows();
            if (hasConfig.value) loadAll();
        });

        return {
            config, vows, imgRepos, hasConfig, currentTab,
            isLoading, loadError, repoStatus, allImages, loadAll,
            repoSearch, repoFilter, typeFilter, typeOptions: TYPE_OPTIONS, usageFilter, filteredRepoImages,
            vowSearch, vowStatusFilter, filteredVowRows, linkedCount, missingVows,
            repoPage, vowPage, repoTotalPages, vowTotalPages,
            paginatedRepoImages, paginatedVowRows, PAGE_SIZE,
            showUploadModal, uploadVow, uploadRepo, uploadPath, uploadPreview,
            uploadFileInput, isUploading, openUpload, handleUpload, uploadMode, setUploadMode,
            deleteTarget, isDeleting, openDelete, confirmDelete,
            showBindModal, bindImage, bindSearch, filteredBindVows, replaceVowWith, confirmBind,
            bindMode, looksShiny,
            getVowUrl, statusText, shortRepo, onImgError, copyPath, shinyCount,
            window
        };
    }
}).mount('#app');
});
