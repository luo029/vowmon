/* ==========================================================================
   Vowmon Wiki 全站导航 —— 内容与交互唯一来源
   --------------------------------------------------------------------------
   改导航（增删菜单、改链接、改文字）只改这个文件 + navbar.css，
   不需要再去每个 html 里改一遍。

   使用方式：
       <head> 里：
           <link rel="stylesheet" href="navbar.css">
           <script src="navbar.js" defer></script>
       <body> 里：
           <div id="site-navbar"></div>

   navbar.js 会自动：
     1. 渲染整条导航；
     2. 根据当前文件名高亮对应菜单；
     3. 绑定动效开关（localStorage: vowmon_anim_on）；
     4. 绑定搜索框（回车跳到 dex/list.html?q=关键字）；
     5. 绑定移动端汉堡菜单与下拉展开。
   ========================================================================== */
(function () {
    'use strict';

    /* ---------------------------------------------------------------- 配置 */

    var SITE_NAME = 'Vowmon Wiki';
    var THEME_KEY = 'vowmon-theme';
    var THEME_MODES = ['light', 'dark', 'auto'];
    var THEME_META = {
        light: { icon: 'fa-sun', label: '浅色' },
        dark: { icon: 'fa-moon', label: '深色' },
        auto: { icon: 'fa-circle-half-stroke', label: '自动' }
    };
    var themeMedia = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

    // 站点根前缀：页面在 admin/ 或 dex/reference/world/records 子目录里时，链接从站点根出发需加 ../。
    var ROOT = /\/(admin|dex|reference|world|records|battle|tools|toy)\//.test(window.location.pathname) ? '../' : '';
    var HOME = ROOT + 'index.html';

    // 导航结构：改这里就能改全站（href 均为「站点根目录下的真实路径」，渲染时统一加 ROOT 前缀）
    // 注意：href 必须写完整子目录路径（如 dex/vowdex.html），不要写根目录时代的裸文件名，
    // 否则子目录页会拼出 ../xxx.html 指向站点根，依赖跳转规则兜底才能打开。
    var NAV = [
        { key: 'home', label: '首页', href: 'index.html' },
        {
            key: 'records', label: '档案', href: 'records/individuals.html',
            columns: [
                {
                    title: '书中个体',
                    links: [
                        { label: '御兽精灵', href: 'records/individuals.html', icon: 'fa-solid fa-paw' },
                        { label: '御兽人物', href: 'records/characters.html', icon: 'fa-solid fa-user' }
                    ]
                },
                {
                    title: '剧情索引',
                    links: [
                        { label: '故事时间线', href: 'records/timeline.html', icon: 'fa-solid fa-timeline' },
                        { label: '每日备忘录', href: 'records/memo.html', icon: 'fa-solid fa-satellite-dish' },
                        { label: '世界大事年表', href: 'records/memo-archive.html', icon: 'fa-solid fa-clock-rotate-left' },
                        { label: '权柄纪事', href: 'world/authority.html', icon: 'fa-solid fa-crown' }
                    ]
                }
            ]
        },
        {
            key: 'dex', label: '图鉴', href: 'dex/vowdex.html',
            columns: [
                {
                    title: '精灵与资料',
                    links: [
                        { label: '精灵图鉴', href: 'dex/vowdex.html', subs: [
                            { label: '天地图鉴', href: 'dex/realm-dex.html' },
                            { label: '精灵列表', href: 'dex/list.html' },
                            { label: '精灵对比', href: 'dex/compare.html' },
                            { label: '地区形态', href: 'dex/region-forms.html' }
                        ] },
                        { label: '招式图鉴', href: 'reference/skills.html' },
                        { label: '天禀大全', href: 'reference/traits.html' },
                        { label: '性格大全', href: 'reference/natures.html' },
                        { label: '物品图鉴', href: 'reference/items.html', subs: [
                            { label: '精灵果实', soon: true }
                        ] }
                    ]
                },
                {
                    title: '世界观',
                    links: [
                        { label: '等级体系', href: 'world/ranks.html', subs: [
                            { label: '阶元路径', href: 'world/ranks-path.html' },
                            { label: '权柄看板', href: 'world/authority.html' }
                        ] },
                        { label: '血脉图鉴', href: 'reference/bloodlines.html', subs: [
                            { label: '血脉共鸣', href: 'reference/bloodline-sim.html' }
                        ] },
                        { label: '御兽师图鉴', href: 'world/trainers.html' },
                        { label: '势力版图', href: 'world/factions.html' },
                        { label: '故事时间线', href: 'records/timeline.html' },
                        { label: '元域演化史', href: 'world/lore.html', subs: [
                            { label: '十八生态界', soon: true }
                        ] }
                    ]
                }
            ]
        },
        {
            key: 'cert', label: '认证', href: 'world/certification.html',
            columns: [
                {
                    title: '认证与续航',
                    links: [
                        { label: '认证换算', href: 'world/certification.html', icon: 'fa-solid fa-id-card' },
                        { label: '等级体系', href: 'world/ranks.html' },
                        { label: '阶元路径', href: 'world/ranks-path.html' },
                        { label: '权柄看板', href: 'world/authority.html' }
                    ]
                }
            ]
        },
        {
            key: 'tools', label: '工具', href: 'reference/calculator.html',
            columns: [
                {
                    title: '计算与对战',
                    links: [
                        { label: '小工具集', href: 'toy/', icon: 'fa-solid fa-toolbox' },
                        { label: '精灵对战', href: 'battle/', icon: 'fa-solid fa-khanda' },
                        { label: '属性克制', href: 'reference/calculator.html', icon: 'fa-solid fa-scale-balanced' },
                        { label: '打击面计算', href: 'reference/coverage.html', icon: 'fa-solid fa-crosshairs' }
                    ]
                },
                {
                    title: '资料库',
                    links: [
                        { label: '五源技能库', href: 'reference/all-skills.html', icon: 'fa-solid fa-wand-magic-sparkles' },
                        { label: '五源特性库', href: 'reference/all-traits.html', icon: 'fa-solid fa-gem' },
                        { label: '五源精灵库', href: 'reference/all-pals.html', icon: 'fa-solid fa-paw' },
                        { label: '神话原型库', href: 'reference/mythology.html', icon: 'fa-solid fa-dragon' }
                    ]
                },
                {
                    title: '站点维护',
                    links: [
                        { label: '设定检查', href: 'tools/consistency.html', icon: 'fa-solid fa-clipboard-check' },
                        { label: '数据源诊断', href: 'tools/diagnostics.html', icon: 'fa-solid fa-heart-pulse' },
                        { label: '管理者后台', href: 'admin/', icon: 'fa-solid fa-screwdriver-wrench' },
                        { label: '每日精灵灵感', href: 'tools/daily-pokemon.html', icon: 'fa-solid fa-lightbulb' }
                    ]
                }
            ]
        },
        { key: 'map', label: '地图', soon: true }
    ];

    // 文件名 -> 高亮哪个菜单
    var ACTIVE_MAP = {
        'index.html': 'home',
        'toy.html': 'tools',
        'individuals.html': 'records',
        'characters.html': 'records',
        'vowdex.html': 'dex',
        'realm-dex.html': 'dex',
        'vow-detail.html': 'dex',
        'list.html': 'dex',
        'skills.html': 'dex',
        'all-skills.html': 'tools',
        'all-traits.html': 'tools',
        'all-pals.html': 'tools',
        'skill-detail.html': 'dex',
        'traits.html': 'dex',
        'natures.html': 'dex',
        'lore.html': 'dex',
        'ranks.html': 'dex',
        'certification.html': 'cert',
        'bloodlines.html': 'dex',
        'trainers.html': 'dex',
        'factions.html': 'dex',
        'authority.html': 'dex',
        'ranks-path.html': 'dex',
        'bloodline-sim.html': 'dex',
        'timeline.html': 'records',
        'memo.html': 'records',
        'memo-archive.html': 'records',
        'region-forms.html': 'dex',
        'compare.html': 'dex',
        'consistency.html': 'tools',
        'diagnostics.html': 'tools',
        'daily-pokemon.html': 'tools',
        'mythology.html': 'tools',
        'mythology-tree.html': 'tools',
        'items.html': 'dex',
        'calculator.html': 'tools',
        'coverage.html': 'tools',
        'battle.html': 'tools',
        'admin.html': 'tools',
        'admin-items.html': 'tools',
        'admin-images.html': 'tools'
    };

    var LOGO_SVG =
        '<img class="logo-svg" src="' + ROOT + 'favicon.ico" alt="" aria-hidden="true">';

    var SEARCH_SVG =
        '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
        'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>';

    var MENU_SVG =
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
        'stroke-linecap="round" aria-hidden="true">' +
        '<line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="12" x2="21" y2="12"></line>' +
        '<line x1="3" y1="18" x2="21" y2="18"></line></svg>';

    /* ---------------------------------------------------------------- 工具 */

    function esc(text) {
        return String(text == null ? '' : text)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function currentFile() {
        var path = window.location.pathname.toLowerCase();
        var parts = path.split('/');
        // /admin/ 或 /admin/index.html 一律按 admin.html 高亮「工具」菜单
        if (/\/admin\/(index\.html)?$/.test(path)) return 'admin.html';
        // /battle/ 与 /battle/rules.html 一律按 battle.html 高亮「工具」菜单
        if (/\/battle\//.test(path)) return 'battle.html';
        // /toy/ 一律按 toy.html 高亮「工具」菜单
        if (/\/toy\//.test(path)) return 'toy.html';
        var file = parts[parts.length - 1] || parts[parts.length - 2] || 'index.html';
        // Cloudflare Pages 会把 /dex/vowdex.html 308 到无扩展名的 /dex/vowdex，
        // 这里补回 .html 再查高亮表，否则线上所有页面都没有高亮态
        if (file && !/\.[a-z0-9]+$/.test(file)) file += '.html';
        return file;
    }

    function activeKey() {
        return ACTIVE_MAP[currentFile()] || '';
    }

    function readTheme() {
        try {
            var saved = localStorage.getItem(THEME_KEY);
            if (THEME_MODES.indexOf(saved) >= 0) return saved;
        } catch (e) { /* localStorage 不可用时按 auto */ }
        return 'auto';
    }

    function resolveTheme(mode) {
        if (mode === 'auto') {
            return themeMedia && themeMedia.matches ? 'dark' : 'light';
        }
        return mode === 'dark' ? 'dark' : 'light';
    }

    function syncThemeButton(mode) {
        var btn = document.getElementById('siteThemeToggle');
        if (!btn) return;
        var meta = THEME_META[mode] || THEME_META.auto;
        var icon = btn.querySelector('i');
        if (icon) icon.className = 'fa-solid ' + meta.icon;
        btn.setAttribute('data-theme-mode', mode);
        btn.setAttribute('aria-label', '切换主题，当前：' + meta.label);
    }

    function applyTheme(mode, persist) {
        var valid = THEME_MODES.indexOf(mode) >= 0 ? mode : 'auto';
        if (persist) {
            try { localStorage.setItem(THEME_KEY, valid); } catch (e) { /* 忽略隐私模式写入失败 */ }
        }
        var resolved = resolveTheme(valid);
        document.documentElement.setAttribute('data-theme', resolved);
        document.documentElement.setAttribute('data-theme-mode', valid);
        syncThemeButton(valid);
        return resolved;
    }

    function onSystemThemeChange() {
        if (readTheme() === 'auto') applyTheme('auto', false);
    }

    if (themeMedia) {
        if (themeMedia.addEventListener) themeMedia.addEventListener('change', onSystemThemeChange);
        else if (themeMedia.addListener) themeMedia.addListener(onSystemThemeChange);
    }

    function isAnimOn() {
        return localStorage.getItem('vowmon_anim_on') !== 'false';
    }

    function applyAnim() {
        var on = isAnimOn();
        document.body.classList.toggle('no-anim', !on);
        var btn = document.getElementById('siteAnimToggle');
        if (btn) {
            btn.textContent = on ? '✨ 动效：开' : '🚫 动效：关';
            btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        }
    }

    function toggleAnim() {
        localStorage.setItem('vowmon_anim_on', isAnimOn() ? 'false' : 'true');
        applyAnim();
        // 通知页面内自己的动效状态（list / vowdex 的 isAnimOn ref）跟着同步
        try {
            document.dispatchEvent(new CustomEvent('vowmon:anim-changed', { detail: { on: isAnimOn() } }));
        } catch (e) { /* 老浏览器不支持 CustomEvent 时忽略 */ }
    }

    function linkHtml(link, cls) {
        var ico = link.icon ? '<i class="' + esc(link.icon) + '"></i>' : '';
        if (link.soon) {
            return '<a href="javascript:void(0)" class="' + (cls || '') + ' soon" aria-disabled="true">' +
                ico + esc(link.label) + '<span class="soon-tag">敬请期待</span></a>';
        }
        return '<a href="' + esc(ROOT + link.href) + '" class="' + (cls || '') + '">' +
            ico + '<span>' + esc(link.label) + '</span></a>';
    }

    function itemHtml(item, active) {
        var isActive = item.key === active;

        if (!item.columns) {
            if (item.soon) {
                return '<a href="javascript:void(0)" class="soon" aria-disabled="true">' +
                    esc(item.label) + '<span class="soon-tag">敬请期待</span></a>';
            }
            return '<a href="' + esc(ROOT + item.href) + '"' + (isActive ? ' class="active"' : '') + '>' +
                esc(item.label) + '</a>';
        }

        var cols = item.columns.map(function (col) {
            var links = col.links.map(function (l) {
                var main = linkHtml(l, '');
                if (!l.subs || !l.subs.length) return main;
                var subs = l.subs.map(function (s) {
                    if (s.soon) return '<span class="dd-sub soon">· ' + esc(s.label) + '</span>';
                    return '<a class="dd-sub" href="' + esc(ROOT + s.href) + '">· ' + esc(s.label) + '</a>';
                }).join('');
                var inline = l.subs.length <= 2 ? ' dd-subs-inline' : '';
                return '<div class="dd-group">' + main + '<div class="dd-subs' + inline + '">' + subs + '</div></div>';
            }).join('');
            return '<div class="dropdown-column"><h4>' + esc(col.title) + '</h4>' + links + '</div>';
        }).join('');

        var wide = item.columns.length > 1 ? ' dropdown-wide' : ' dropdown-slim';
        var colCount = ' dropdown-cols-' + item.columns.length;
        var panelId = 'nav-panel-' + item.key;
        var mobileHome = '<a class="dd-mobile-home" href="' + esc(ROOT + item.href) + '">进入「' + esc(item.label) + '」首页</a>';
        return '<div class="nav-item has-dropdown">' +
            '<a class="nav-parent' + (isActive ? ' active' : '') + '" href="' + esc(ROOT + item.href) + '">' +
            esc(item.label) + '</a>' +
            '<button type="button" class="nav-caret" aria-label="展开' + esc(item.label) + '菜单" aria-expanded="false" aria-controls="' + panelId + '">▾</button>' +
            '<div class="dropdown-panel' + wide + colCount + '" id="' + panelId + '">' + mobileHome + cols + '</div>' +
            '</div>';
    }

    /* ---------------------------------------------------------------- 渲染 */

    function buildHtml(active) {
        var items = NAV.map(function (item) { return itemHtml(item, active); }).join('');

        return '' +
            '<header class="navbar">' +
            '<div class="nav-container">' +
            '<a class="logo" href="' + HOME + '" aria-label="' + esc(SITE_NAME) + ' 首页">' +
            LOGO_SVG + '<span>' + esc(SITE_NAME) + '</span></a>' +
            '<nav class="nav-links" id="siteNavLinks" aria-label="主导航">' + items + '</nav>' +
            '<div class="nav-actions">' +
            '<button type="button" class="theme-toggle" id="siteThemeToggle" aria-label="切换主题，当前：自动"><i class="fa-solid fa-circle-half-stroke" aria-hidden="true"></i></button>' +
            '<a href="javascript:void(0)" class="anim-toggle" id="siteAnimToggle" role="button" tabindex="0">✨ 动效：开</a>' +
            '<button type="button" class="search-icon" id="siteSearchBtn" aria-label="打开搜索">' + SEARCH_SVG + '</button>' +
            '<button type="button" class="nav-toggle" id="siteNavToggle" aria-label="打开菜单" aria-expanded="false">' + MENU_SVG + '</button>' +
            '</div>' +
            '</div>' +
            '<div class="nav-search" id="siteNavSearch">' +
            '<div class="nav-search-inner">' +
            '<input id="siteSearchInput" type="search" placeholder="搜索精灵名称或编号，回车直达精灵列表…" autocomplete="off">' +
            '<button type="button" id="siteSearchGo">搜索</button>' +
            '</div>' +
            '</div>' +
            '</header>';
    }

    function isMobile() {
        return window.matchMedia('(max-width: 900px)').matches;
    }

    function setCaretAria(item, open) {
        var caret = item ? item.querySelector('.nav-caret') : null;
        if (caret) caret.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    function setDropdownState(item, open) {
        if (!item) return;
        item.classList.toggle('open', open);
        item.classList.remove('suppress-hover');
        setCaretAria(item, open);
    }

    function closeDropdowns(navLinks, except) {
        if (!navLinks) return;
        var items = navLinks.querySelectorAll('.has-dropdown');
        for (var i = 0; i < items.length; i++) {
            if (items[i] === except) continue;
            if (items[i].classList.contains('open')) setDropdownState(items[i], false);
            // 除当前项外都压住 hover，避免鼠标还停在旧触发器上时两个面板同时可见
            items[i].classList.add('suppress-hover');
        }
    }

    function toggleDropdown(item, navLinks) {
        if (!item) return;
        var willOpen = !item.classList.contains('open');
        closeDropdowns(navLinks, item);
        setDropdownState(item, willOpen);
        if (!willOpen) item.classList.add('suppress-hover');
    }

    // 全局搜索按需注入（CSS/JS 各一次），任何页面都能 Ctrl/⌘+K
    function ensureGlobalSearch() {
        if (window.VowmonGlobalSearch) return;
        if (!document.getElementById('gsScript')) {
            var css = document.createElement('link');
            css.rel = 'stylesheet'; css.href = ROOT + 'css/global-search.css?v=20261202d';
            document.head.appendChild(css);
            var js = document.createElement('script');
            js.id = 'gsScript'; js.src = ROOT + 'js/global-search.js?v=20261201a';
            document.head.appendChild(js);
        }
    }

    function goSearch() {
        var input = document.getElementById('siteSearchInput');
        if (!input) return;
        var keyword = input.value.trim();
        ensureGlobalSearch();
        if (window.VowmonGlobalSearch) {
            var box = document.getElementById('siteNavSearch');
            if (box) box.classList.remove('open');
            window.VowmonGlobalSearch.open(keyword);
            return;
        }
        if (!keyword) { input.focus(); return; }
        window.location.href = ROOT + 'dex/list.html?q=' + encodeURIComponent(keyword);
    }

    // PWA：前台统一注册 Service Worker + manifest（后台不注册，避免缓存草稿）
    function registerPWA() {
        if (/\/admin\//.test(window.location.pathname)) return;
        if (!document.querySelector('link[rel="manifest"]')) {
            var m = document.createElement('link');
            m.rel = 'manifest'; m.href = ROOT + 'manifest.webmanifest';
            document.head.appendChild(m);
        }
        if ('serviceWorker' in navigator) {
            window.addEventListener('load', function () {
                navigator.serviceWorker.register(ROOT + 'sw.js', { scope: ROOT }).catch(function () { /* 不支持时静默 */ });
            });
        }
    }

    function bind() {
        registerPWA();
        ensureGlobalSearch();  // Ctrl/⌘+K 全站快捷键
        var navLinks = document.getElementById('siteNavLinks');
        var navToggle = document.getElementById('siteNavToggle');
        var searchBtn = document.getElementById('siteSearchBtn');
        var searchBox = document.getElementById('siteNavSearch');
        var searchInput = document.getElementById('siteSearchInput');
        var searchGo = document.getElementById('siteSearchGo');
        var animBtn = document.getElementById('siteAnimToggle');
        var themeBtn = document.getElementById('siteThemeToggle');

        if (themeBtn) {
            themeBtn.addEventListener('click', function () {
                var index = THEME_MODES.indexOf(readTheme());
                applyTheme(THEME_MODES[(index + 1) % THEME_MODES.length], true);
            });
        }

        if (animBtn) {
            animBtn.addEventListener('click', function (e) {
                e.preventDefault();
                toggleAnim();
            });
            animBtn.addEventListener('keydown', function (e) {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleAnim();
                }
            });
        }

        if (navToggle && navLinks) {
            navToggle.addEventListener('click', function (e) {
                e.stopPropagation();
                var open = navLinks.classList.toggle('open');
                navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
                closeDropdowns(navLinks);
                if (searchBox) searchBox.classList.remove('open');
            });
        }

        if (navLinks) {
            navLinks.addEventListener('click', function (e) {
                var caret = e.target.closest ? e.target.closest('.nav-caret') : null;
                var item = caret ? caret.closest('.has-dropdown') : null;
                if (caret && item) {
                    e.preventDefault();
                    e.stopPropagation();
                    toggleDropdown(item, navLinks);
                    return;
                }

                var link = e.target.closest ? e.target.closest('a.nav-parent') : null;
                if (!link || !isMobile()) return;
                item = link.closest('.has-dropdown');
                if (!item) return;
                e.preventDefault();
                toggleDropdown(item, navLinks);
            });

            if (!isMobile()) {
                var hoverItems = navLinks.querySelectorAll('.has-dropdown');
                for (var j = 0; j < hoverItems.length; j++) {
                    hoverItems[j].addEventListener('mouseenter', function () {
                        this.classList.remove('suppress-hover');
                        closeDropdowns(navLinks, this);
                        setCaretAria(this, true);
                    });
                    hoverItems[j].addEventListener('mouseleave', function () {
                        setDropdownState(this, false);
                    });
                }
            }
        }

        document.addEventListener('keydown', function (e) {
            if (e.key !== 'Escape' || !navLinks) return;
            closeDropdowns(navLinks);
            navLinks.classList.remove('open');
            if (searchBox) searchBox.classList.remove('open');
        });

        if (searchBtn && searchBox) {
            searchBtn.addEventListener('click', function (e) {
                e.stopPropagation();
                var open = searchBox.classList.toggle('open');
                if (navLinks) {
                    navLinks.classList.remove('open');
                    closeDropdowns(navLinks);
                }
                if (open && searchInput) {
                    searchInput.focus();
                    searchInput.select();
                }
            });
        }

        if (searchInput) {
            searchInput.addEventListener('keydown', function (e) {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    goSearch();
                } else if (e.key === 'Escape') {
                    if (searchBox) searchBox.classList.remove('open');
                }
            });
        }

        if (searchGo) {
            searchGo.addEventListener('click', function (e) {
                e.preventDefault();
                goSearch();
            });
        }

        document.addEventListener('click', function (e) {
            var navbar = document.querySelector('.navbar');
            if (!navbar) return;
            if (navbar.contains(e.target)) return;
            if (navLinks) {
                navLinks.classList.remove('open');
                closeDropdowns(navLinks);
            }
            if (searchBox) searchBox.classList.remove('open');
        });
    }

    function render() {
        var host = document.getElementById('site-navbar');
        if (!host) return;
        host.innerHTML = buildHtml(activeKey());
        bind();
        applyAnim();
        applyTheme(readTheme(), false);
    }

    window.VowmonNav = {
        render: render,
        applyAnim: applyAnim,
        toggleAnim: toggleAnim,
        config: NAV
    };

    window.VowmonTheme = {
        get: readTheme,
        resolved: function () { return resolveTheme(readTheme()); },
        set: function (mode) { return applyTheme(mode, true); },
        apply: function (mode) { return applyTheme(mode, false); }
    };

    applyTheme(readTheme(), false);
    applyAnim();

    // 页面内开关（list / vowdex 页面自己的动效按钮）改动后，同步导航按钮文字
    document.addEventListener('vowmon:anim-changed', function () { applyAnim(); });
    // 其他标签页切换开关时，本页立刻跟上（body class + 按钮文字）
    window.addEventListener('storage', function (e) {
        if (!e.key || e.key === 'vowmon_anim_on') applyAnim();
        if (!e.key || e.key === 'vowmon-theme') applyTheme(readTheme(), false);
    });

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', render);
    } else {
        render();
    }
})();
