/**
 * 卡片导出：把精灵 / 御兽精灵 / 御兽人物 / 物品渲染成一张 TCG 收藏卡（PNG）
 *
 * 版式：彩色卡框 + 卡名/HP + 半幅大图（属性底纹） + 整块说明区（天禀 + 图鉴） + 页脚
 * 说明区是一整块纸面（不再切成两个盒子），更像真卡牌。
 */
(function () {
    const W = 780;
    const ART_TOP = 152;
    const FOOT_ZONE = 88;

    /* 正文用霞鹜文楷（有笔锋）；卡名用思源宋体特粗（端正醒目、和雅黑一眼能区分）；
       编号 / HP 数字用 Rajdhani（窄体数字，收得住）。全部按需加载，失败自动回退。 */
    const FALLBACK = "'MiSans','HarmonyOS Sans SC','Source Han Sans SC','Noto Sans SC','PingFang SC','Hiragino Sans GB','Microsoft YaHei',system-ui,sans-serif";
    const BODY_FONT = "'LXGW WenKai','LXGW WenKai Screen','LXGW WenKai GB'," + FALLBACK;
    /* 招式效果 / 说明正文用清爽的无衬线正文字体，比文楷更粗更清楚 */
    const CLEAN_FONT = FALLBACK;
    const DISPLAY_FONT = "'Noto Serif SC','Source Han Serif SC','Songti SC','STSong'," + BODY_FONT;
    const NUM_FONT = "'Rajdhani','Bahnschrift','DIN Alternate','Arial Narrow'," + DISPLAY_FONT;
    const FA_FONT = "'Font Awesome 6 Free','Font Awesome 5 Free'";
    const CARD_FONT_FAMILIES = { wenkai: BODY_FONT, sans: CLEAN_FONT, serif: DISPLAY_FONT };
    let renderScaleFactor = 2;
    const DIY_STORE_KEY = 'vowmon-card-diy-v1';

    const FONT_CSS = [
        '/css/fonts-card.css'
    ];

    /* 属性图标直接用图鉴（type-config.js）里的同一套图标，卡面和网页保持一致 */
    const TYPE_ICON_FALLBACK = {
        '一般': 'fa-solid fa-star', '格斗': 'fa-solid fa-hand-fist', '飞行': 'fa-solid fa-feather',
        '毒': 'fa-solid fa-skull-crossbones', '地面': 'fa-solid fa-mountain-sun', '岩石': 'fa-solid fa-cubes',
        '虫': 'fa-solid fa-bug', '幽灵': 'fa-solid fa-ghost', '钢': 'fa-solid fa-gear',
        '火': 'fa-solid fa-fire', '水': 'fa-solid fa-droplet', '草': 'fa-solid fa-leaf',
        '电': 'fa-solid fa-bolt', '超能力': 'fa-solid fa-eye', '冰': 'fa-solid fa-snowflake',
        '龙': 'fa-solid fa-dragon', '恶': 'fa-solid fa-moon', '妖精': 'fa-solid fa-heart'
    };
    const TYPE_EMOJI = {
        '一般': '🐾', '格斗': '👊', '飞行': '🪶', '毒': '☠️', '地面': '⛰️', '岩石': '🪨',
        '虫': '🐛', '幽灵': '👻', '钢': '⚙️', '火': '🔥', '水': '💧', '草': '🍃',
        '电': '⚡', '超能力': '🔮', '冰': '❄️', '龙': '🐉', '恶': '🌙', '妖精': '✨'
    };
    const TYPE_COLOR_FALLBACK = {
        '一般': '#A8A77A', '格斗': '#C22E28', '飞行': '#A98FF3', '毒': '#A33EA1', '地面': '#E2BF65',
        '岩石': '#B6A136', '虫': '#A6B91A', '幽灵': '#735797', '钢': '#B7B7CE', '火': '#EE8130',
        '水': '#6390F0', '草': '#7AC74C', '电': '#F7D02C', '超能力': '#F95587', '冰': '#96D9D6',
        '龙': '#6F35FC', '恶': '#705746', '妖精': '#EE99AC'
    };
    const CATEGORY_ICON_FALLBACK = { '物理': 'fa-solid fa-burst', '特殊': 'fa-solid fa-bullseye', '变化': 'fa-solid fa-yin-yang' };
    function moveTypeColor(name) {
        const key = String(name || '').trim();
        try {
            if (typeof typeData !== 'undefined' && Array.isArray(typeData)) {
                const hit = typeData.find(t => t && t.name === key);
                if (hit && hit.color) return hit.color;
            }
        } catch (e) {}
        return TYPE_COLOR_FALLBACK[key] || '#5a6b7c';
    }
    function moveCategoryIcon(name) {
        const key = String(name || '').trim();
        try {
            if (typeof categoryData !== 'undefined' && Array.isArray(categoryData)) {
                const hit = categoryData.find(c => c && c.name === key);
                if (hit && hit.icon) return hit.icon;
            }
        } catch (e) {}
        return CATEGORY_ICON_FALLBACK[key] || '';
    }
    const iconClassCache = {};
    function typeIconClass(name) {
        const key = String(name || '').trim();
        if (iconClassCache[key]) return iconClassCache[key];
        let cls = '';
        try {
            if (typeof typeData !== 'undefined' && Array.isArray(typeData)) {
                const hit = typeData.find(t => t && t.name === key);
                if (hit && hit.icon) cls = hit.icon;
            }
        } catch (e) {}
        if (!cls) cls = TYPE_ICON_FALLBACK[key] || '';
        iconClassCache[key] = cls;
        return cls;
    }
    function typeEmoji(name) {
        return TYPE_EMOJI[String(name || '').trim()] || '✦';
    }

    /* 从 FontAwesome 的 ::before 里取真实字形，保证和网页上的图标一模一样 */
    const glyphCache = {};
    function faGlyph(cls) {
        if (!cls) return '';
        if (glyphCache[cls] !== undefined) return glyphCache[cls];
        let ch = '';
        try {
            const el = document.createElement('i');
            el.className = cls;
            el.setAttribute('aria-hidden', 'true');
            el.style.cssText = 'position:absolute;left:-9999px;top:0;opacity:0;pointer-events:none;';
            document.body.appendChild(el);
            const content = window.getComputedStyle(el, '::before').content || '';
            document.body.removeChild(el);
            const m = /^["']([\s\S]+)["']$/.exec(content);
            if (m) ch = m[1];
        } catch (e) {}
        glyphCache[cls] = ch;
        return ch;
    }
    function typeGlyph(name) {
        return faGlyph(typeIconClass(name));
    }

    let cssInjected = false;
    let fontCssFailed = false;
    let fontCssPromise = null;
    function injectFontCss() {
        if (cssInjected) return fontCssPromise || Promise.resolve();
        cssInjected = true;
        let remaining = FONT_CSS.length;
        fontCssPromise = new Promise(resolve => {
            const done = () => { if (--remaining === 0) resolve(); };
            FONT_CSS.forEach(href => {
                const l = document.createElement('link');
                l.rel = 'stylesheet';
                l.href = href;
                l.crossOrigin = 'anonymous';
                l.addEventListener('load', done);
                l.addEventListener('error', () => { fontCssFailed = true; warnFontFallback(); done(); });
                document.head.appendChild(l);
            });
        });
        return fontCssPromise;
    }
    function waitFont(font, text, ms) {
        return new Promise(resolve => {
            if (!document.fonts || !document.fonts.load) return resolve(false);
            let done = false;
            const fin = (ok) => { if (!done) { done = true; resolve(!!ok); } };
            const timer = setTimeout(() => fin(false), ms || 1200);
            document.fonts.load(font, text).then(() => { clearTimeout(timer); fin(true); }).catch(() => { clearTimeout(timer); fin(false); });
        });
    }
    let fontReadyPromise = null;
    let fontsComplete = false;
    let fontWarned = false;
    let fontSettledPromise = null;
    let fontSettledFired = false;
    let fontSettledOk = false;
    let lastFontSample = '';
    let lastFontBadge = '';
    const fontSettledCallbacks = [];
    const FONT_SETTLE_SAMPLE = '浮水鸥 静时浮于碧波，遇风便扇翅而起；囊中可收纳幼鸟与食物。 天禀 湿润之躯 战斗中不会被灼伤。 图鉴说明 当前实力 权柄 身高 体重 水 飞行 1.3 m No.279 VOWMON WIKI';
    function warnFontFallback() {
        if (fontWarned) return;
        fontWarned = true;
        try {
            console.warn('[VowmonCard] 卡片字体未在等待时间内就绪，先用回退字体出图；字体加载完成后会自动重绘。');
        } catch (e) {}
    }
    function ensureFonts(sample, badgeValue) {
        if (fontReadyPromise) return fontReadyPromise;
        lastFontSample = sample || '';
        lastFontBadge = badgeValue || '';
        const cssReady = injectFontCss();
        /* CSS 本身也可能离线失败；最多等 600ms，失败事件会先置 fontCssFailed 并提示 */
        const cssGate = new Promise(resolve => setTimeout(resolve, 600));
        fontReadyPromise = Promise.race([cssReady, cssGate]).then(() => Promise.all([
            waitFont('900 54px "Noto Serif SC"', sample, 1200),
            waitFont('700 36px "Rajdhani"', 'No.0123456789Lv.HP—' + (badgeValue || ''), 600),
            waitFont('700 22px "LXGW WenKai"', sample, 1200),
            waitFont('900 22px "Font Awesome 6 Free"', '★异色No.0123456789', 600)
        ])).then(results => {
            /* 首轮字体没就绪（超时 / 断网）也缓存，后续切换不再重等 */
            fontsComplete = results.every(Boolean) && !fontCssFailed;
            if (!fontsComplete) warnFontFallback();
            return fontsComplete;
        }).catch(() => {
            fontsComplete = false;
            warnFontFallback();
            return false;
        });
        return fontReadyPromise;
    }
    /* 首轮超时后，等卡片自己的四套字体真正就绪再让弹窗重绘一次；不阻塞首图，
       也不被页面里无关的 Inter / 其他字体拖住。自托管后 Slow 3G 下分片可能
       超过 30s，这里留 60s，避免字体到位却不补绘。 */
    function onFontsSettled(fn) {
        if (fontSettledFired) {
            if (fontSettledOk) { try { fn(); } catch (e) {} }
            return;
        }
        fontSettledCallbacks.push(fn);
        if (fontSettledPromise) return;
        fontSettledPromise = Promise.all([
            waitFont('900 54px "Noto Serif SC"', lastFontSample || FONT_SETTLE_SAMPLE, 60000),
            waitFont('700 36px "Rajdhani"', 'No.0123456789Lv.HP—' + lastFontBadge, 60000),
            waitFont('700 22px "LXGW WenKai"', lastFontSample || FONT_SETTLE_SAMPLE, 60000),
            waitFont('900 22px "Font Awesome 6 Free"', '★异色No.0123456789', 60000)
        ]).then(results => {
            fontSettledFired = true;
            fontSettledOk = results.every(Boolean);
            const cbs = fontSettledCallbacks.splice(0);
            if (fontSettledOk) cbs.forEach(cb => { try { cb(); } catch (e) {} });
            return fontSettledOk;
        }).catch(() => {
            fontSettledFired = true;
            fontSettledOk = false;
            fontSettledCallbacks.splice(0);
            return false;
        });
    }

    function setFont(ctx, size, weight) {
        ctx.font = (weight || 700) + ' ' + size + 'px ' + BODY_FONT;
    }
    function setCleanFont(ctx, size, weight) {
        ctx.font = (weight || 500) + ' ' + size + 'px ' + CLEAN_FONT;
    }
    function setDisplayFont(ctx, size, weight) {
        ctx.font = (weight || 700) + ' ' + size + 'px ' + DISPLAY_FONT;
    }
    function setDisplayFont(ctx, size, weight) {
        ctx.font = (weight || 700) + ' ' + size + 'px ' + DISPLAY_FONT;
    }
    function setNumFont(ctx, size, weight) {
        ctx.font = (weight || 700) + ' ' + size + 'px ' + NUM_FONT;
    }
    function setIconFont(ctx, size) {
        ctx.font = '900 ' + size + 'px ' + FA_FONT + ',' + BODY_FONT;
    }

    function hexA(hex, a) {
        const h = String(hex || '#718096').replace('#', '');
        const s = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
        const n = parseInt(s.slice(0, 6), 16) || 0;
        return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
    }

    function shade(hex, k) {
        const h = String(hex || '#718096').replace('#', '');
        const s = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
        const n = parseInt(s.slice(0, 6), 16) || 0;
        return 'rgb(' + Math.min(255, Math.round(((n >> 16) & 255) * k)) + ',' +
            Math.min(255, Math.round(((n >> 8) & 255) * k)) + ',' +
            Math.min(255, Math.round((n & 255) * k)) + ')';
    }

    /* 往白色方向调亮，用于属性胶囊的浅色底 */
    function tint(hex, k) {
        const h = String(hex || '#718096').replace('#', '');
        const s = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
        const n = parseInt(s.slice(0, 6), 16) || 0;
        const mix = c => Math.round(c + (255 - c) * k);
        return 'rgb(' + mix((n >> 16) & 255) + ',' + mix((n >> 8) & 255) + ',' + mix(n & 255) + ')';
    }

    function roundRect(ctx, x, y, w, h, r) {
        const rr = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + rr, y);
        ctx.arcTo(x + w, y, x + w, y + h, rr);
        ctx.arcTo(x + w, y + h, x, y + h, rr);
        ctx.arcTo(x, y + h, x, y, rr);
        ctx.arcTo(x, y, x + w, y, rr);
        ctx.closePath();
    }

    function rnd(seed) {
        let s = seed || 1;
        return function () {
            s = (s * 1103515245 + 12345) & 0x7fffffff;
            return s / 0x7fffffff;
        };
    }

    /* 末行孤标点保护用的集合 */
    const PUNCT_SET = new Set(Array.from('，。、；：！？…）》”’'));
    /* 中文避头尾：收尾标点不落行首，开引号/开括号不落行尾 */
    const LINE_START_BAN = new Set(Array.from('，。、；：！？…）》」』】〉”’.,!?;:'));
    const LINE_END_BAN = new Set(Array.from('（《「『【〈“‘([{'));
    const BODY_SIZE = 25;
    const BODY_LINE = 43;

    function wrap(ctx, text, maxW) {
        const str = String(text == null ? '' : text).replace(/\r/g, '');
        const lines = [];
        str.split('\n').forEach(para => {
            const chars = Array.from(para);
            const paraStart = lines.length;
            let pos = 0;
            while (pos < chars.length) {
                /* 当前行最多能放多少个字；整段都放得下就直接收行 */
                let fit = 0;
                for (let i = 0; i < chars.length - pos; i++) {
                    const test = chars.slice(pos, pos + i + 1).join('');
                    if (ctx.measureText(test).width > maxW) break;
                    fit = i + 1;
                }
                if (fit === chars.length - pos) {
                    lines.push(chars.slice(pos).join(''));
                    pos = chars.length;
                    break;
                }
                if (fit === 0) fit = 1; /* 单字超宽也至少推进一个字，避免死循环 */
                /* 避头尾：收尾标点不能落到下一行行首，开引号/开括号不能留在行尾 */
                while (fit > 1 && pos + fit < chars.length) {
                    const nextCh = chars[pos + fit];
                    const lastCh = chars[pos + fit - 1];
                    if (LINE_START_BAN.has(nextCh) || LINE_END_BAN.has(lastCh)) fit -= 1;
                    else break;
                }
                lines.push(chars.slice(pos, pos + fit).join(''));
                pos += fit;
            }
            if (!chars.length) lines.push('');
            /* 只处理整段最后一行只有一个标点的情况；并回后允许略超 maxW */
            if (lines.length - paraStart >= 2) {
                const last = lines[lines.length - 1];
                if (Array.from(last).length === 1 && PUNCT_SET.has(last)) {
                    lines[lines.length - 2] += last;
                    lines.pop();
                }
            }
        });
        return lines.length ? lines : [''];
    }

    function fitLines(ctx, text, maxW, maxLines) {
        const all = wrap(ctx, text, maxW);
        if (all.length <= maxLines) return all;
        const out = all.slice(0, maxLines);
        let last = out[maxLines - 1];
        while (last.length > 1 && ctx.measureText(last + '…').width > maxW) last = last.slice(0, -1);
        out[maxLines - 1] = last + '…';
        return out;
    }

    /* 均衡换行：最后一行只剩一两个字时，把整段重新均分到各行，避免出现孤行 */
    function fitLinesBalanced(ctx, text, maxW, maxLines) {
        const lines = fitLines(ctx, text, maxW, maxLines);
        const n = lines.length;
        if (n < 2) return lines;
        /* 先试按标点分句换行：优先在逗号/句号后断行，不把词句从中间劈开 */
        const clauses = String(text).match(/[^，。！？；：、…,.!?;:]+[，。！？；：、…,.!?;:]*|[，。！？；：、…,.!?;:]+/g);
        if (clauses && clauses.length >= 2) {
          const cLines = [];
          let cur = '';
          let fitAll = true;
          clauses.forEach(cl => {
            if (ctx.measureText(cl).width > maxW) { fitAll = false; return; }
            if (!cur) { cur = cl; return; }
            if (ctx.measureText(cur + cl).width <= maxW) cur += cl;
            else { cLines.push(cur); cur = cl; }
          });
          if (cur) cLines.push(cur);
          if (fitAll && cLines.length >= 2 && cLines.length <= maxLines && cLines.length <= n + 1) return cLines;
        }
        const lastLen = Array.from(lines[n - 1]).length;
        if (lastLen > 2) return lines;

        const total = Array.from(text).length;
        const base = Math.floor(total / n);
        const extra = total % n;
        const out = [];
        let idx = 0;
        let ok = true;
        for (let i = 0; i < n; i++) {
            const cnt = base + (i < extra ? 1 : 0);
            let seg = Array.from(text).slice(idx, idx + cnt).join('');
            idx += cnt;
            /* 标点悬行：下一行开头是标点时，把它并回上一行末尾 */
            while (i + 1 < n && /^[，。、！？；：…）》”’]/.test(Array.from(text).slice(idx, idx + 1).join(''))) {
                seg += Array.from(text).slice(idx, idx + 1).join('');
                idx += 1;
            }
            if (ctx.measureText(seg).width > maxW) { ok = false; break; }
            out.push(seg);
        }
        if (!ok || idx < total) return lines;
        return out;
    }


    /* 普通行绘制。只有「孤标点并回后超宽」的行，才把末位标点用 0.7 倍字号单独画，
       并尽量把标点右边缘对齐到 maxW；普通行仍是一次 fillText。 */
    function drawTextLine(ctx, line, x, y, maxW, fontSize) {
        const chars = Array.from(line);
        const last = chars[chars.length - 1];
        if (chars.length > 1 && PUNCT_SET.has(last) &&
            ctx.measureText(line).width > maxW) {
            const body = chars.slice(0, -1).join('');
            const bodyW = ctx.measureText(body).width;
            ctx.fillText(body, x, y);
            setFont(ctx, fontSize * 0.7, 700);
            const punctW = ctx.measureText(last).width;
            const punctX = bodyW + punctW <= maxW ? x + maxW - punctW : x + bodyW;
            ctx.fillText(last, punctX, y);
            setFont(ctx, fontSize, 700);
            return;
        }
        ctx.fillText(line, x, y);
    }

    const imageCache = new Map();
    const spriteBoundsCache = new Map();
    /* 取精灵图里真正有像素的包围盒：不同立绘透明留白不同，按实际内容裁头部才稳定 */
    function spriteAlphaBounds(img) {
        const key = img.src || img.currentSrc || '';
        if (spriteBoundsCache.has(key)) return spriteBoundsCache.get(key);
        let box = null;
        try {
            const N = 128;
            const cv = document.createElement('canvas');
            cv.width = N; cv.height = N;
            const cx = cv.getContext('2d', { willReadFrequently: true });
            cx.drawImage(img, 0, 0, N, N);
            const data = cx.getImageData(0, 0, N, N).data;
            let minX = N, minY = N, maxX = -1, maxY = -1;
            for (let y = 0; y < N; y++) {
                for (let x = 0; x < N; x++) {
                    if (data[(y * N + x) * 4 + 3] > 24) {
                        if (x < minX) minX = x;
                        if (x > maxX) maxX = x;
                        if (y < minY) minY = y;
                        if (y > maxY) maxY = y;
                    }
                }
            }
            if (maxX >= minX && maxY >= minY) {
                const iw = img.naturalWidth || img.width || 512;
                const ih = img.naturalHeight || img.height || 512;
                const kx = iw / N, ky = ih / N;
                box = {
                    x: minX * kx, y: minY * ky,
                    w: (maxX - minX + 1) * kx,
                    h: (maxY - minY + 1) * ky
                };
            }
        } catch (e) { box = null; }
        if (!box) {
            const iw = img.naturalWidth || img.width || 512;
            const ih = img.naturalHeight || img.height || 512;
            box = { x: 0, y: 0, w: iw, h: ih };
        }
        spriteBoundsCache.set(key, box);
        return box;
    }
    function loadImage(url) {
        if (!url) return Promise.resolve(null);
        if (imageCache.has(url)) return imageCache.get(url);
        const p = new Promise(resolve => {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => resolve(img);
            img.onerror = () => resolve(null);
            img.src = url;
        });
        imageCache.set(url, p);
        /* 失败不缓存，允许下一次重试 */
        p.then(img => { if (!img) imageCache.delete(url); });
        return p;
    }

    function normalize(o) {
        const opt = Object.assign({}, o || {});
        opt.label = String(opt.label == null ? '' : opt.label);
        /* 其他形态名（精灵卡用）：非默认形态时在卡名上方显示小胶囊 */
        opt.formName = String(opt.formName == null ? '' : opt.formName).trim();
        /* 名字允许为空（弹窗关闭名字开关时直接不显示，而不是“未命名”） */
        opt.name = opt.name === '' ? '' : String(opt.name || '未命名');
        opt.badgeLabel = String(opt.badgeLabel || '');
        opt.badgeValue = String(opt.badgeValue == null ? '' : opt.badgeValue);
        /* 编号：dexNo 主编号（训练家卡默认联盟编号），dexNo2 副编号（国际编号） */
        opt.dexNo = String(opt.dexNo == null ? '' : opt.dexNo);
        opt.dexNo2 = String(opt.dexNo2 == null ? '' : opt.dexNo2);
        opt.variant = opt.variant || 'vow';
        opt.fit = opt.fit === 'cover' ? 'cover' : 'contain';
        opt.types = Array.isArray(opt.types) ? opt.types.filter(Boolean).map(t => {
            if (typeof t === 'string') return { name: t, color: moveTypeColor(t), icon: typeIconClass(t) };
            return {
                name: String(t.name || ''),
                color: String(t.color || opt.accent || '#4299e1'),
                icon: String(t.icon || '')
            };
        }).filter(t => t.name) : [];
        let ab = opt.ability;
        if (!ab && Array.isArray(opt.rows) && opt.rows.length) ab = opt.rows[0];
        const normAb = (x) => x ? {
            tag: String(x.tag || '天禀'),
            name: String(x.name || ''),
            text: String(x.text || '')
        } : null;
        opt.ability = normAb(ab);
        if (opt.ability && !opt.ability.name && !opt.ability.text) opt.ability = null;
        /* 第二块（血脉招式等）：与 ability 同构、独立开关 */
        opt.ability2 = normAb(opt.ability2);
        if (opt.ability2 && !opt.ability2.name && !opt.ability2.text) opt.ability2 = null;
        opt.desc = String(opt.desc || '');
        opt.descLabel = String(opt.descLabel || '图鉴说明');
        /* 资料行：主人 / 性格等，逐行显示在天禀之下 */
        opt.info = Array.isArray(opt.info) ? opt.info.filter(Boolean).map(x => ({
            icon: String(x.icon || ''),
            label: String(x.label || ''),
            value: String(x.value == null ? '' : x.value).trim()
        })).filter(x => x.label && x.value) : [];
        opt.footLeft = String(opt.footLeft || '');
        /* 页脚右侧默认为空：没有内容时连虚线一起隐藏，不会兜底显示 VOWMON */
        opt.footRight = String(opt.footRight == null ? '' : opt.footRight);
        /* 资料条（主人 / 性格 / 身高 / 体重等）：大图下方的一行长胶囊，内含彩色小胶囊。
           bare=true 表示胶囊里只画值不放标签文字和图标（如身高体重只显示 0.98m / 22.3kg）；
           filled=true 表示实底彩色胶囊（白字，用于当前实力位阶） */
        opt.stats = Array.isArray(opt.stats) ? opt.stats.filter(Boolean).map(x => ({
            key: String(x.key || x.label || ''),
            icon: String(x.icon || ''),
            label: String(x.label || ''),
            value: String(x.value == null ? '' : x.value).trim(),
            color: String(x.color || opt.accent || '#4299e1'),
            bare: !!x.bare,
            filled: !!x.filled
        })).filter(x => x.value) : [];
        /* 当前实力（位阶）与权柄：独立彩色胶囊，随资料条一起显示 */
        opt.rank = (opt.rank && opt.rank.value != null && String(opt.rank.value).trim())
            ? { value: String(opt.rank.value).trim(), color: String(opt.rank.color || '#d4a017') } : null;
        opt.quan = (opt.quan && opt.quan.value != null && String(opt.quan.value).trim())
            ? { value: String(opt.quan.value).trim(), color: String(opt.quan.color || '#c2410c') } : null;
        opt.dexNo = String(opt.dexNo || '');
        /* 编号只出现在卡名旁边，不再重复进页脚 */
        if (opt.dexNo && opt.footLeft.indexOf(opt.dexNo) >= 0) {
            opt.footLeft = opt.footLeft.replace(opt.dexNo, '').replace(/^[　\s]+|[　\s]+$/g, '');
        }
        opt.shiny = !!opt.shiny;
        /* 异色细节可独立开关：卡面星章 / 图上星光（默认跟随 shiny） */
        opt.shinyBadge = opt.shinyBadge === undefined ? opt.shiny : !!opt.shinyBadge;
        opt.shinySparks = opt.shinySparks === undefined ? opt.shiny : !!opt.shinySparks;
        /* 图像关闭时不画首字占位 */
        opt.noPlaceholder = !!opt.noPlaceholder;
        /* 底纹风格：ray 属性光效 / gradient 纯渐变 / plain 浅色纸面 */
        opt.bg = ['ray', 'gradient', 'plain'].indexOf(opt.bg) >= 0 ? opt.bg : 'ray';
        /* 道具卡（variant === 'item'）：完整字段规整，默认边框色跟随道具主色 */
        if (opt.variant === 'item') {
            opt.id = String(opt.id == null ? '' : opt.id).trim();
            opt.kind = String(opt.kind || '').trim();
            opt.group = String(opt.group || '').trim();
            opt.category = String(opt.category || '').trim();
            opt.icon = String(opt.icon || '').trim();
            opt.iconClass = String(opt.iconClass || '').trim();
            opt.color = String(opt.color || opt.accent || '#b7791f').trim();
            opt.price = String(opt.price == null ? '' : opt.price).trim();
            opt.currency = String(opt.currency || '').trim();
            opt.origin = String(opt.origin || '').trim();
            opt.obtain = Array.isArray(opt.obtain)
                ? opt.obtain.map(x => String(x == null ? '' : x).trim()).filter(Boolean)
                : (opt.obtain ? [String(opt.obtain).trim()].filter(Boolean) : []);
            opt.hideIcon = !!opt.hideIcon;
            opt.layout = opt.layout === 'landscape' ? 'landscape' : 'portrait';
        }
        /* 招式卡（variant === 'move'）：技战术横卡 */
        if (opt.variant === 'move') {
            opt.id = String(opt.id == null ? '' : opt.id).trim();
            opt.type = String(opt.type || '').trim();
            opt.category = String(opt.category || '').trim();
            opt.power = String(opt.power == null ? '' : opt.power).trim();
            opt.cost = String(opt.cost == null ? '' : opt.cost).trim();
            opt.tags = Array.isArray(opt.tags) ? opt.tags.map(x => String(x == null ? '' : x).trim()).filter(Boolean) : [];
            opt.effect = String(opt.effect || '');
            opt.desc = String(opt.desc || '');
            opt.origin = String(opt.origin || '').trim();
            opt.learnersCount = Math.max(0, Number(opt.learnersCount) || 0);
            opt.stoneCount = Math.max(0, Number(opt.stoneCount) || 0);
            opt.layout = 'landscape';
            opt.accent = String(opt.accent || opt.color || moveTypeColor(opt.type) || '#5a6b7c').trim();
        }
        /* 天禀卡（variant === 'trait'）：携带系别 + 天禀效果/描述/来源 */
        if (opt.variant === 'trait') {
            opt.id = String(opt.id == null ? '' : opt.id).trim();
            opt.effect = String(opt.effect || '');
            opt.desc = String(opt.desc || '');
            opt.origin = String(opt.origin || '').trim();
            opt.holdersCount = Math.max(0, Number(opt.holdersCount) || 0);
            opt.layout = 'landscape';
            if (['paper', 'gradient', 'deep'].indexOf(opt.bg) < 0) opt.bg = 'paper';
            opt.showTraitTypes = opt.showTraitTypes === true;
            opt.traitSprites = Array.isArray(opt.traitSprites) ? opt.traitSprites.map(sp => ({
                id: String(sp && sp.id != null ? sp.id : '').trim(),
                name: String(sp && sp.name != null ? sp.name : '').trim(),
                image: String(sp && sp.image ? sp.image : '').trim(),
                shiny: String(sp && sp.shiny ? sp.shiny : '').trim()
            })).filter(sp => sp.id && sp.image) : [];
            opt.showTraitSprite = opt.showTraitSprite === true && opt.traitSprites.length > 0;
            opt.traitSpriteShiny = opt.traitSpriteShiny === true;
            opt.traitSpriteId = String(opt.traitSpriteId || '').trim();
            if (!opt.traitSprites.some(sp => sp.id === opt.traitSpriteId)) {
                opt.traitSpriteId = opt.traitSprites.length ? opt.traitSprites[0].id : '';
            }
            opt.accent = String(opt.accent || (opt.types[0] && opt.types[0].color) || '#3f8f6f').trim();
        }
        if (opt.textStyle && typeof opt.textStyle === 'object') {
            const clean = {};
            Object.keys(opt.textStyle).forEach(k => {
                const c = opt.textStyle[k] || {};
                const n = Number(c.size);
                const size = (isFinite(n) && n >= 8 && n <= 40) ? Math.round(n) : 0;
                const wrap = (c.wrap === 'sentence' || c.wrap === 'fill') ? c.wrap : '';
                const nl = Number(c.line);
                const line = (isFinite(nl) && nl >= 0.8 && nl <= 1.8) ? Math.round(nl * 100) / 100 : 1;
                const ng = Number(c.gap);
                const gap = (isFinite(ng) && ng >= 0 && ng <= 30) ? Math.round(ng) : -1;
                const family = CARD_FONT_FAMILIES[c.family] ? c.family : '';
                const weight = (c.weight === 'regular' || c.weight === 'bold') ? c.weight : '';
                const color = /^#[0-9a-fA-F]{6}$/.test(String(c.color || '')) ? String(c.color) : '';
                if (size || wrap || line !== 1 || gap >= 0 || family || weight || color) {
                    clean[k] = { size: size, wrap: wrap, line: line, gap: gap, family: family, weight: weight, color: color };
                }
            });
            opt.textStyle = clean;
        } else {
            opt.textStyle = {};
        }
        opt.accent = String(opt.accent || (o.variant === 'item' ? opt.color : '') || (opt.types[0] && opt.types[0].color) || '#4299e1');
        return opt;
    }

    /* ------------------------------------------------------- 底纹 */
    function drawSparkle(ctx, cx, cy, r, color, alpha) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.fillStyle = hexA(color, alpha);
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.quadraticCurveTo(r * 0.16, -r * 0.16, r, 0);
        ctx.quadraticCurveTo(r * 0.16, r * 0.16, 0, r);
        ctx.quadraticCurveTo(-r * 0.16, r * 0.16, -r, 0);
        ctx.quadraticCurveTo(-r * 0.16, -r * 0.16, 0, -r);
        ctx.fill();
        ctx.restore();
    }

    function artBackdrop(ctx, x, y, w, h, o) {
        const acc = o.accent;
        const cx = x + w / 2;
        const cy = y + h * 0.52;

        /* 背景风格：plain 浅色纸面 / gradient 纯渐变 / ray 属性光效（默认） */
        if (o.bg === 'plain') {
            ctx.fillStyle = hexA(acc, 0.14);
            ctx.fillRect(x, y, w, h);
            const cg = ctx.createRadialGradient(x + w * 0.12, y + h * 0.1, 4, x + w * 0.12, y + h * 0.1, w * 0.5);
            cg.addColorStop(0, 'rgba(255,255,255,0.5)');
            cg.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = cg;
            ctx.fillRect(x, y, w, h);
            return;
        }

        const g = ctx.createRadialGradient(cx, cy, 20, cx, cy, Math.max(w, h) * 0.8);
        g.addColorStop(0, hexA(acc, 0.32));
        g.addColorStop(0.55, hexA(acc, 0.18));
        g.addColorStop(1, hexA(shade(acc, 0.58), 0.4));
        ctx.fillStyle = g;
        ctx.fillRect(x, y, w, h);

        if (o.bg === 'gradient') {
            const cg = ctx.createRadialGradient(x + w * 0.12, y + h * 0.1, 4, x + w * 0.12, y + h * 0.1, w * 0.5);
            cg.addColorStop(0, 'rgba(255,255,255,0.36)');
            cg.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = cg;
            ctx.fillRect(x, y, w, h);
            return;
        }

        const rand = rnd(String(o.name).length * 977 + Math.round(w));

        if (o.variant === 'trainer') {
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(-0.34);
            ctx.fillStyle = 'rgba(255,255,255,0.16)';
            for (let i = -h; i < w * 1.6; i += 54) ctx.fillRect(i, -h, 22, h * 2.6);
            ctx.restore();
            for (let i = 0; i < 9; i++) {
                const bx = x + rand() * w;
                const by = y + rand() * h;
                const br = 26 + rand() * 90;
                const bg = ctx.createRadialGradient(bx, by, 1, bx, by, br);
                bg.addColorStop(0, 'rgba(255,255,255,0.42)');
                bg.addColorStop(1, 'rgba(255,255,255,0)');
                ctx.fillStyle = bg;
                ctx.beginPath();
                ctx.arc(bx, by, br, 0, Math.PI * 2);
                ctx.fill();
            }
        } else {
            ctx.save();
            ctx.translate(cx, cy);
            const rays = 26;
            for (let i = 0; i < rays; i++) {
                const a0 = (i / rays) * Math.PI * 2;
                const a1 = a0 + (Math.PI * 2 / rays) * 0.45;
                const R = Math.max(w, h) * 1.15;
                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.lineTo(Math.cos(a0) * R, Math.sin(a0) * R);
                ctx.lineTo(Math.cos(a1) * R, Math.sin(a1) * R);
                ctx.closePath();
                ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.17)' : 'rgba(255,255,255,0.05)';
                ctx.fill();
            }
            for (let i = 1; i <= 3; i++) {
                ctx.beginPath();
                ctx.arc(0, 0, 58 + i * 48, 0, Math.PI * 2);
                ctx.strokeStyle = 'rgba(255,255,255,' + (0.26 - i * 0.06) + ')';
                ctx.lineWidth = 3;
                ctx.stroke();
            }
            ctx.restore();

            for (let i = 0; i < 16; i++) {
                drawSparkle(ctx, x + rand() * w, y + rand() * h, 6 + rand() * 14, '#ffffff', 0.35 + rand() * 0.4);
            }
        }

        const cg = ctx.createRadialGradient(x + w * 0.12, y + h * 0.1, 4, x + w * 0.12, y + h * 0.1, w * 0.5);
        cg.addColorStop(0, 'rgba(255,255,255,0.36)');
        cg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = cg;
        ctx.fillRect(x, y, w, h);
    }

    /* ------------------------------------------------------- 通用文字 DIY 排版 */
    /* textStyle[key] = { size: 0 自动 | 8-40, wrap: 'sentence' | 'fill',
       line: 行距倍率 0.8-1.8, gap: -1 自动或 0-30px 段距,
       family: ''|'wenkai'|'sans'|'serif', weight: ''|'regular'|'bold', color: ''|hex } */
    function cardTextAdj(o, key) {
        const c = o && o.textStyle && o.textStyle[key];
        const n = c ? Number(c.size) : 0;
        const wrapMode = c && (c.wrap === 'sentence' || c.wrap === 'fill') ? c.wrap : '';
        const nl = c ? Number(c.line) : 1;
        const ng = c ? Number(c.gap) : -1;
        const family = c && CARD_FONT_FAMILIES[c.family] ? c.family : '';
        const weight = c && (c.weight === 'regular' || c.weight === 'bold') ? c.weight : '';
        const color = c && /^#[0-9a-fA-F]{6}$/.test(String(c.color || '')) ? String(c.color) : '';
        return {
            size: (isFinite(n) && n >= 8 && n <= 40) ? Math.round(n) : 0,
            wrap: wrapMode,
            line: (isFinite(nl) && nl >= 0.8 && nl <= 1.8) ? Math.round(nl * 100) / 100 : 1,
            gap: (isFinite(ng) && ng >= 0 && ng <= 30) ? Math.round(ng) : -1,
            family: family, weight: weight, color: color
        };
    }

    function layoutCardText(ctx, text, maxW, opt) {
        const weight = opt.weight || opt.defaultWeight || 700;
        const familyCss = opt.familyCss || opt.defaultFamily || BODY_FONT;
        const color = opt.color || '';
        const applyFont = fs => { ctx.font = weight + ' ' + fs + 'px ' + familyCss; };
        const raw = moveCleanText(text || '');
        const sentences = raw ? traitEffectSentences(raw) : [];
        const out = {
            font: opt.baseFont, line: opt.baseLine, blocks: [], lines: [], offsets: [], height: 0,
            weight: weight, fontCss: familyCss, color: color, paraGap: 0
        };
        if (!sentences.length) return out;
        const fixed = opt.size > 0 ? opt.size : 0;
        let font = fixed || opt.baseFont;
        /* 句号换行 + 自动字号：逐级缩字号，尽量让每句独占一行；到下限仍放不下才句内换行 */
        if (!fixed && opt.wrap === 'sentence') {
            let found = 0;
            for (let fs = opt.baseFont; fs >= opt.minFont; fs--) {
                applyFont(fs);
                if (sentences.every(s => ctx.measureText(s).width <= maxW + 0.5)) { found = fs; break; }
            }
            font = found || opt.minFont;
        }
        applyFont(font);
        const blocks = [];
        if (opt.wrap === 'sentence') {
            /* 句号换行：每句独立成块，句与句之间才留段距 */
            sentences.forEach(s => {
                if (ctx.measureText(s).width <= maxW + 0.5) blocks.push([s]);
                else blocks.push(wrap(ctx, s, maxW).filter(l => l && l.length));
            });
        } else {
            /* 满行换行：整段按宽度自然流动，不按句号另起一行 */
            const flow = wrap(ctx, raw, maxW).filter(l => l && l.length);
            if (flow.length) blocks.push(flow);
        }
        const maxLines = opt.maxLines || 0;
        let total = 0, trimmed = false;
        const outBlocks = [], lines = [];
        blocks.forEach(block => {
            if (trimmed) return;
            const take = [];
            for (const ln of block) {
                if (maxLines && total >= maxLines) { trimmed = true; break; }
                take.push(ln); lines.push(ln); total++;
            }
            if (take.length) outBlocks.push(take);
        });
        if (trimmed && lines.length) {
            let last = lines[lines.length - 1];
            let cut = Array.from(last);
            while (cut.length > 1 && ctx.measureText(cut.join('') + '…').width > maxW + 0.5) cut.pop();
            cut = cut.join('') + '…';
            lines[lines.length - 1] = cut;
            const lb = outBlocks[outBlocks.length - 1];
            lb[lb.length - 1] = cut;
        }
        out.font = font;
        out.line = Math.max(opt.minLine || 14, Math.round(font * (opt.baseLine / opt.baseFont) * (opt.lineScale || 1)));
        out.paraGap = (opt.wrap === 'sentence' && opt.gap != null && opt.gap >= 0)
            ? opt.gap
            : (opt.wrap === 'sentence' && opt.paraGapRatio ? Math.max(3, Math.round(out.line * opt.paraGapRatio)) : 0);
        /* 每行相对首行基线的偏移（段距只加在句与句之间） */
        const offsets = [];
        let acc = 0, first = true;
        outBlocks.forEach(block => {
            block.forEach((ln, bi) => {
                if (first) { first = false; acc = 0; }
                else acc += out.line + (bi === 0 ? out.paraGap : 0);
                offsets.push(acc);
            });
        });
        out.blocks = outBlocks;
        out.lines = lines;
        out.offsets = offsets;
        out.height = lines.length ? offsets[offsets.length - 1] + out.line : 0;
        return out;
    }

    /* 统一入口：把文字块配置转成 layoutCardText 参数 */
    function cardBlockLayout(ctx, text, maxW, adj, spec) {
        const weight = adj.weight === 'regular' ? 500 : adj.weight === 'bold' ? 800 : spec.weight;
        return layoutCardText(ctx, text, maxW, {
            baseFont: spec.font, baseLine: spec.line, minFont: spec.minFont || 12,
            size: adj.size, wrap: adj.wrap || spec.wrap, maxLines: adj.size ? 0 : spec.maxLines,
            weight: weight, familyCss: CARD_FONT_FAMILIES[adj.family] || spec.family,
            defaultFamily: spec.family, color: adj.color || '',
            lineScale: adj.line || 1,
            gap: adj.gap,
            paraGapRatio: spec.paraGapRatio || 0
        });
    }

    function applyTypoFont(ctx, typo, fallbackColor) {
        const size = typo.font;
        ctx.font = (typo.weight || 700) + ' ' + size + 'px ' + (typo.fontCss || BODY_FONT);
        if (typo.color || fallbackColor) ctx.fillStyle = typo.color || fallbackColor;
    }

    function measure(o) {
        const ctx = document.createElement('canvas').getContext('2d');
        const innerW = W - 52;
        const textW = innerW - 56;

        /* 天禀与图鉴说明统一版式：胶囊标题一行 + 缩进正文（默认 25px/行距43，DIY 可覆写） */
        const bodyW = innerW - 100;
        const layoutAb = (key, text, defWrap, maxLines) => {
            const adj = cardTextAdj(o, key);
            return cardBlockLayout(ctx, text || '', bodyW, adj, {
                font: BODY_SIZE, line: BODY_LINE, minFont: 12, wrap: defWrap, maxLines: maxLines,
                weight: 700, family: BODY_FONT
            });
        };
        const emptyTypo = { font: BODY_SIZE, line: BODY_LINE, lines: [], offsets: [], height: 0, weight: 700, fontCss: BODY_FONT, color: '' };
        const abTypo = (o.ability && o.ability.text) ? layoutAb('ability', o.ability.text, 'fill', 4) : emptyTypo;
        const ab2Typo = (o.ability2 && o.ability2.text) ? layoutAb('ability2', o.ability2.text, 'fill', 4) : emptyTypo;
        const abLines = abTypo.lines;
        const ab2Lines = ab2Typo.lines;
        const descAdj = cardTextAdj(o, 'desc');
        const descTypo = o.desc ? cardBlockLayout(ctx, o.desc, bodyW, descAdj, {
            font: BODY_SIZE, line: BODY_LINE, minFont: 12, wrap: 'fill', maxLines: 5,
            weight: 700, family: BODY_FONT
        }) : emptyTypo;
        const descLines = descTypo.lines;

        const abBlock = o.ability ? (abLines.length ? 96 + abTypo.height : 60) : 0;
        const ab2Block = o.ability2 ? (ab2Lines.length ? 96 + ab2Typo.height : 60) : 0;
        /* 资料行（主人/性格等）：每行一条，单行截断。
           只截“值”，且截断宽度按真实起点（图标 + 标签 + 分隔线）计算，保证不超出右边框 */
        const infoLines = o.info.map(r => {
            setFont(ctx, 19, 900);
            const labW = ctx.measureText(r.label).width;
            const iconW = r.icon ? 30 : 0;
            const startX = 26 + 26 + iconW + labW + 14 + 12;   /* 与 paint 的绘制起点一致 */
            const avail = W - 26 - startX - 10;
            setFont(ctx, 21, 700);
            let s = String(r.value == null ? '' : r.value).trim();
            while (s.length > 1 && ctx.measureText(s).width > avail) s = s.slice(0, -1);
            if (s !== String(r.value || '').trim()) s += '…';
            return s;
        });
        const infoBlock = o.info.length ? o.info.length * 46 + 6 : 0;

        /* 资料条：一行长胶囊里排彩色小胶囊（主人 / 性格 / 0.98m / 22.3kg / 位阶 / 权柄），
           只排一行不换行；超宽时从值最长的胶囊开始逐字截断，保证塞进一行 */
        const chips = [];
        (o.stats || []).forEach(r => {
            const v = String(r.value == null ? '' : r.value).trim();
            if (!v) return;
            chips.push({ label: String(r.label || ''), value: v, color: r.color || o.accent,
                icon: String(r.icon || ''), bare: !!r.bare, filled: !!r.filled, _orig: v });
        });
        if (o.rank) chips.push({ label: '', value: String(o.rank.value).trim(), color: o.rank.color || o.accent,
            icon: '', bare: true, filled: true, _orig: String(o.rank.value).trim() });
        if (o.quan) chips.push({ label: '权柄', value: String(o.quan.value).trim(), color: o.quan.color || o.accent,
            icon: '', bare: false, filled: false, _orig: String(o.quan.value).trim() });

        const chipH = 42, chipGap = 10, bandPad = 16;
        const availRow = innerW - bandPad * 2;
        const chipW = (c, trunc) => {
            setFont(ctx, 20, 700);
            return 20 + c.iconW + c.labW + 8 + ctx.measureText(c.value + (trunc ? '…' : '')).width + 20;
        };
        chips.forEach(c => {
            const g = (!c.bare && c.icon) ? faGlyph(c.icon.indexOf(' ') < 0 ? 'fa-solid ' + c.icon : c.icon) : '';
            c.iconW = g ? 30 : 0;
            setFont(ctx, 18, 900);
            c.labW = c.bare ? 0 : ctx.measureText(c.label).width;
            c.w = chipW(c, false);
        });
        const rowW = () => chips.reduce((a, c) => a + c.w, 0) + Math.max(0, chips.length - 1) * chipGap;
        let guard = 0;
        while (rowW() > availRow && guard++ < 400) {
            let t = null;
            chips.forEach(c => {
                if (c.value.length > 1 && (!t || c.value.length > t.value.length || (c.value.length === t.value.length && c.bare))) t = c;
            });
            if (!t) break;
            t.value = t.value.slice(0, -1);
            t.w = chipW(t, t.value !== t._orig);
        }
        chips.forEach(c => {
            if (c.value !== c._orig) { c.value += '…'; }
        });
        const statsBandH = chips.length ? chipH + 24 : 0;
        const statsBlock = chips.length ? statsBandH + 14 : 0;
        const descBlock = descLines.length ? 96 + descTypo.height : 0;
        const gap = ((abBlock || ab2Block || infoBlock) && descBlock) ? 30 : 0;
        /* 说明区上下留白加大一点，纸面更舒展 */
        const bodyPad = 32;
        const bodyH = bodyPad + abBlock + ab2Block + infoBlock + gap + descBlock + bodyPad;
        /* 页脚没有任何文字时，不画虚线也不留页脚高度 */
        const hasFoot = !!(o.footLeft || o.footRight);
        const footZone = hasFoot ? FOOT_ZONE : 26;

        /* 没有小标签时，卡名一行直接顶上去，大图随之上移；形态名与编号同行，不改变卡片和图片尺寸 */
        const artTop = o.label ? 154 : 146;

        /* 文字多时让大图略收，文字少时让大图撑满；整张卡始终保持竖长方形（约 1:1.42） */
        const base = artTop + 16 + statsBlock + bodyH + footZone;
        const minH = Math.round(W * 1.42);
        let artH = 470;
        if (base + artH < minH) artH = Math.min(minH - base, 840);
        const H = base + artH;

        return { abLines, ab2Lines, descLines, abTypo, ab2Typo, descTypo, infoLines, abBlock, ab2Block, descBlock, infoBlock, gap, bodyH, artTop, artH, H, footZone, hasFoot,
            chips, chipH, chipGap, bandPad, statsBandH, statsBlock };
    }

    /* 属性胶囊：浅色渐变底 + 属性色描边 + 渐变圆章，图标与图鉴一致 */
    function drawCap(ctx, cx, cy, ph, t) {
        const glyph = (t.icon ? faGlyph(t.icon) : '') || typeGlyph(t.name);
        setFont(ctx, 21, 900);
        const tw = ctx.measureText(t.name).width;
        const pw = tw + 72;

        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.22)';
        ctx.shadowBlur = 12;
        ctx.shadowOffsetY = 4;
        roundRect(ctx, cx, cy, pw, ph, ph / 2);
        const pg = ctx.createLinearGradient(cx, cy, cx, cy + ph);
        pg.addColorStop(0, tint(t.color, 0.86));
        pg.addColorStop(1, tint(t.color, 0.58));
        ctx.fillStyle = pg;
        ctx.fill();
        ctx.restore();
        ctx.strokeStyle = t.color;
        ctx.lineWidth = 3;
        ctx.stroke();

        const ccx = cx + 9 + 15;
        const ccy = cy + ph / 2;
        ctx.beginPath();
        ctx.arc(ccx, ccy, 15, 0, Math.PI * 2);
        const cg = ctx.createLinearGradient(ccx - 15, ccy - 15, ccx + 15, ccy + 15);
        cg.addColorStop(0, shade(t.color, 1.12));
        cg.addColorStop(1, shade(t.color, 0.72));
        ctx.fillStyle = cg;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.95)';
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (glyph) {
            setIconFont(ctx, 16);
            ctx.fillStyle = '#fff';
            ctx.fillText(glyph, ccx, ccy + 1);
        } else {
            setFont(ctx, 15, 900);
            ctx.fillStyle = '#fff';
            ctx.fillText(typeEmoji(t.name), ccx, ccy + 1);
        }
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';

        setFont(ctx, 21, 900);
        ctx.fillStyle = shade(t.color, 0.52);
        ctx.fillText(t.name, cx + 9 + 34, cy + ph / 2 + 8);
        return pw;
    }

    /* 资料条小胶囊：浅色渐变底 + 主题色描边；bare=只画值（无图标无标签），filled=实底彩色白字 */
    function drawChip(ctx, x, y, h, c) {
        const col = c.color || '#4299e1';
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.14)';
        ctx.shadowBlur = 8;
        ctx.shadowOffsetY = 3;
        roundRect(ctx, x, y, c.w, h, h / 2);
        const g = ctx.createLinearGradient(x, y, x, y + h);
        if (c.filled) {
            g.addColorStop(0, shade(col, 1.05));
            g.addColorStop(1, shade(col, 0.72));
        } else {
            g.addColorStop(0, tint(col, 0.88));
            g.addColorStop(1, tint(col, 0.6));
        }
        ctx.fillStyle = g;
        ctx.fill();
        ctx.restore();
        ctx.strokeStyle = c.filled ? 'rgba(255,255,255,0.55)' : hexA(col, 0.8);
        ctx.lineWidth = 2;
        ctx.stroke();

        const mid = y + h / 2;
        let ix = x + 20;
        const glyph = (!c.bare && c.icon) ? faGlyph(c.icon.indexOf(' ') < 0 ? 'fa-solid ' + c.icon : c.icon) : '';
        if (glyph) {
            ctx.beginPath();
            ctx.arc(ix + 11, mid, 12, 0, Math.PI * 2);
            const cg = ctx.createLinearGradient(ix - 1, mid - 12, ix + 23, mid + 12);
            cg.addColorStop(0, shade(col, 1.1));
            cg.addColorStop(1, shade(col, 0.72));
            ctx.fillStyle = cg;
            ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.9)';
            ctx.lineWidth = 2;
            ctx.stroke();
            setIconFont(ctx, 12);
            ctx.fillStyle = '#fff';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(glyph, ix + 11, mid + 1);
            ctx.textAlign = 'left';
            ctx.textBaseline = 'alphabetic';
            ix += 30;
        }
        if (!c.bare) {
            setFont(ctx, 18, 900);
            ctx.fillStyle = shade(col, 0.48);
            ctx.fillText(c.label, ix, mid + 7);
            ix += c.labW + 8;
        }
        setFont(ctx, 20, c.filled ? 900 : 700);
        ctx.fillStyle = c.filled ? '#fff' : '#2f3945';
        ctx.fillText(c.value, ix, mid + 7);
    }

    /* ------------------------------------------------------- 绘制 */
    function paint(o, img, L) {
        const H = L.H;
        const S = renderScaleFactor;        /* 导出倍率可在卡片生成弹窗里选择 */
        const cv = document.createElement('canvas');
        cv.width = W * S;
        cv.height = H * S;
        const ctx = cv.getContext('2d');
        ctx.scale(S, S);

        const accent = o.accent;
        const M = 26;
        const innerW = W - M * 2;
        const left = M;
        const bodyW = innerW - 100;

        /* 卡框 */
        const frame = ctx.createLinearGradient(0, 0, W, H);
        frame.addColorStop(0, shade(accent, 1.26));
        frame.addColorStop(0.4, accent);
        frame.addColorStop(0.75, shade(accent, 0.86));
        frame.addColorStop(1, shade(accent, 0.6));
        roundRect(ctx, 0, 0, W, H, 44);
        ctx.fillStyle = frame;
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.18)';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.save();
        roundRect(ctx, 0, 0, W, H, 44);
        ctx.clip();
        ctx.strokeStyle = 'rgba(255,255,255,0.26)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 6; i++) {
            ctx.beginPath();
            ctx.moveTo(-40 + i * 14, H + 40);
            ctx.lineTo(W + 40 - i * 6, -40 + i * 10);
            ctx.stroke();
        }
        ctx.restore();

        /* 内芯 */
        const P = 16;
        roundRect(ctx, P, P, W - P * 2, H - P * 2, 30);
        const paper = ctx.createLinearGradient(0, P, 0, H - P);
        paper.addColorStop(0, '#fffdf6');
        paper.addColorStop(0.5, '#fffefb');
        paper.addColorStop(1, '#f9f2e2');
        ctx.fillStyle = paper;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.8)';
        ctx.lineWidth = 2;
        ctx.stroke();

        /* 卡名 / HP */
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';

        /* 左上角：标签（训练家等）与编号可同排显示；编号默认联盟编号，dexNo2 为国际编号（灰色小一号） */
        let nx = left + 16;
        const nameBase = o.label ? 122 : 110;
        if (o.label) {
            setFont(ctx, 16, 900);
            ctx.fillStyle = hexA(accent, 0.95);
            ctx.fillText(o.label.toUpperCase(), left + 18, 70);
            nx = left + 18 + ctx.measureText(o.label.toUpperCase()).width + 14;
        }
        if (o.dexNo) {
            setNumFont(ctx, 30, 700);
            ctx.fillStyle = hexA(accent, 0.92);
            ctx.fillText(o.dexNo, nx, nameBase);
            nx += ctx.measureText(o.dexNo).width + 14;
        }
        if (o.dexNo2) {
            setNumFont(ctx, 20, 700);
            ctx.fillStyle = 'rgba(23,29,36,0.45)';
            ctx.fillText(o.dexNo2, nx, nameBase);
            nx += ctx.measureText(o.dexNo2).width + 14;
        }

        /* 右上角信息组：异色星章 + 属性胶囊，对称并列、右对齐；
           竖直方向与精灵名字对齐（以名字行中心为轴），不是顶着卡边 */
        const CAP_H = 46;
        const capCy = nameBase - 26;
        const capY = capCy - CAP_H / 2;
        const rightEdge = W - M - 16;
        const capWs = o.types.slice(0, 3).map(t => {
            setFont(ctx, 21, 900);
            return ctx.measureText(t.name).width + 72;
        });
        const starD = 34;
        /* 售价 / 徽章胶囊（PRICE 等）：排在属性胶囊最右侧；badgeValue 为空则不画 */
        let badgeW = 0;
        if (o.badgeValue) {
            setFont(ctx, 13, 900);
            const blw = o.badgeLabel ? ctx.measureText(o.badgeLabel.toUpperCase()).width : 0;
            setNumFont(ctx, 24, 700);
            const bvw = ctx.measureText(o.badgeValue).width;
            badgeW = 22 + (blw ? blw + 7 : 0) + bvw + 22;
        }
        let grpW = capWs.reduce((a, b) => a + b, 0) + Math.max(0, capWs.length - 1) * 10;
        if (o.shinyBadge) grpW += starD + 12;
        if (badgeW) grpW += badgeW + 10;

        /* 形态名直接作为名字后的轻量副标题，不用胶囊，不增加视觉层级 */
        const formText = o.formName ? '· ' + o.formName : '';
        let formSuffixW = 0;
        if (formText) {
            setFont(ctx, 23, 800);
            formSuffixW = ctx.measureText(formText).width + 12;
        }
        setDisplayFont(ctx, 52, 900);
        ctx.fillStyle = '#171d24';
        let nameEnd = nx;
        if (o.name) {
            let name = o.name;
            const nameMax = Math.max(80, rightEdge - grpW - 26 - nx - formSuffixW);
            while (name.length > 1 && ctx.measureText(name).width > nameMax) name = name.slice(0, -1);
            if (name !== o.name) name += '…';
            ctx.fillText(name, nx, nameBase);
            nameEnd = nx + ctx.measureText(name).width;
        }
        if (formText) {
            setFont(ctx, 23, 800);
            ctx.fillStyle = hexA(accent, 0.86);
            ctx.fillText(formText, nameEnd + 12, nameBase - 2);
        }

        /* 先画星章（在胶囊左侧），再从左到右画胶囊 */
        let gx = rightEdge - grpW;
        if (o.shinyBadge) {
            const ccx = gx + starD / 2;
            const star = faGlyph('fa-solid fa-star') || '★';
            ctx.save();
            ctx.beginPath();
            ctx.arc(ccx, capCy + 2, starD / 2, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(0,0,0,0.16)';
            ctx.fill();
            ctx.beginPath();
            ctx.arc(ccx, capCy, starD / 2, 0, Math.PI * 2);
            const gg = ctx.createLinearGradient(ccx - starD / 2, capCy - starD / 2, ccx + starD / 2, capCy + starD / 2);
            gg.addColorStop(0, '#fff6cf');
            gg.addColorStop(0.45, '#f8cd4c');
            gg.addColorStop(1, '#dfa000');
            ctx.fillStyle = gg;
            ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.95)';
            ctx.lineWidth = 2.5;
            ctx.stroke();
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            if (star) {
                setIconFont(ctx, 15);
                ctx.fillStyle = '#7a4a00';
                ctx.fillText(star, ccx, capCy + 1);
            } else {
                setFont(ctx, 15, 900);
                ctx.fillStyle = '#7a4a00';
                ctx.fillText('★', ccx, capCy + 1);
            }
            ctx.textAlign = 'left';
            ctx.textBaseline = 'alphabetic';
            ctx.restore();
            gx += starD + 12;
        }
        o.types.slice(0, 3).forEach((t, i) => {
            drawCap(ctx, gx, capY, CAP_H, t);
            gx += capWs[i] + 10;
        });
        if (badgeW) {
            const bh = 38;
            const by = capCy - bh / 2;
            roundRect(ctx, gx, by, badgeW, bh, bh / 2);
            const pg = ctx.createLinearGradient(gx, by, gx, by + bh);
            pg.addColorStop(0, hexA(accent, 0.95));
            pg.addColorStop(1, shade(accent, 0.72));
            ctx.fillStyle = pg;
            ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.9)';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            let bx = gx + 22;
            if (o.badgeLabel) {
                setFont(ctx, 13, 900);
                ctx.fillStyle = 'rgba(255,255,255,0.82)';
                ctx.fillText(o.badgeLabel.toUpperCase(), bx, capCy + 1);
                bx += ctx.measureText(o.badgeLabel.toUpperCase()).width + 7;
            }
            setNumFont(ctx, 24, 700);
            ctx.fillStyle = '#fff';
            ctx.fillText(o.badgeValue, bx, capCy + 1);
            ctx.textBaseline = 'alphabetic';
        }

        /* 大图 */
        const ax = left + 4;
        const ay = L.artTop;
        const aw = innerW - 8;
        const ah = L.artH;

        ctx.save();
        roundRect(ctx, ax, ay, aw, ah, 18);
        ctx.clip();
        artBackdrop(ctx, ax, ay, aw, ah, o);

        if (img && img.width && img.height) {
            const contain = o.fit !== 'cover';
            const s = contain
                ? Math.min((aw - 20) / img.width, (ah - 20) / img.height)
                : Math.max(aw / img.width, ah / img.height);
            const dw = img.width * s;
            const dh = img.height * s;
            /* focusY：cover 时的竖向裁切重心（0=顶部，1=底部，默认 0.5 居中）；
               人物立绘没有圆头像时传 0.18，避免竖图把脸裁掉 */
            const fyRaw = Number(o.focusY);
            const fy = Number.isFinite(fyRaw) ? Math.max(0, Math.min(1, fyRaw)) : 0.5;
            const dy = contain ? ay + (ah - dh) / 2 : ay + (ah - dh) * fy;
            ctx.drawImage(img, ax + (aw - dw) / 2, dy, dw, dh);
        } else if (!o.noPlaceholder) {
            ctx.fillStyle = 'rgba(255,255,255,0.3)';
            ctx.beginPath();
            ctx.arc(ax + aw / 2, ay + ah / 2, Math.min(aw, ah) * 0.3, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.94)';
            setFont(ctx, Math.round(ah * 0.24), 900);
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(Array.from(o.name)[0] || '？', ax + aw / 2, ay + ah / 2 + 6);
            ctx.textAlign = 'left';
            ctx.textBaseline = 'alphabetic';
        }

        const fade = ctx.createLinearGradient(0, ay + ah - 150, 0, ay + ah);
        fade.addColorStop(0, 'rgba(0,0,0,0)');
        fade.addColorStop(1, 'rgba(0,0,0,0.36)');
        ctx.fillStyle = fade;
        ctx.fillRect(ax, ay + ah - 150, aw, 150);
        ctx.restore();

        roundRect(ctx, ax, ay, aw, ah, 18);
        ctx.strokeStyle = 'rgba(255,255,255,0.92)';
        ctx.lineWidth = 6;
        ctx.stroke();
        roundRect(ctx, ax - 3, ay - 3, aw + 6, ah + 6, 20);
        ctx.strokeStyle = hexA(accent, 0.6);
        ctx.lineWidth = 2;
        ctx.stroke();

        /* 异色 / 闪光：只在图上两粒小金星光，不盖住精灵 */
        if (o.shinySparks) {
            drawSparkle(ctx, ax + aw - 76, ay + 82, 16, '#ffd75e', 0.95);
            drawSparkle(ctx, ax + aw - 48, ay + 120, 10, '#ffe9a3', 0.9);
        }

        /* 资料条（主人 / 性格 / 身高 / 体重 / 当前实力 / 权柄）：
           一行长胶囊横在精灵大图与天禀之间，小胶囊整行居中、不换行 */
        let py = ay + ah + 16;
        if (L.chips.length) {
            const bandH = L.statsBandH;
            roundRect(ctx, left, py, innerW, bandH, Math.min(26, bandH / 2));
            const bg = ctx.createLinearGradient(left, py, left, py + bandH);
            bg.addColorStop(0, tint(accent, 0.93));
            bg.addColorStop(1, tint(accent, 0.78));
            ctx.fillStyle = bg;
            ctx.fill();
            ctx.strokeStyle = hexA(accent, 0.4);
            ctx.lineWidth = 2;
            ctx.stroke();

            const rowW = L.chips.reduce((a, c) => a + c.w, 0) + Math.max(0, L.chips.length - 1) * L.chipGap;
            let cx = Math.max(left + 6, left + (innerW - rowW) / 2);
            L.chips.forEach(c => { drawChip(ctx, cx, py + 12, L.chipH, c); cx += c.w + L.chipGap; });
            py += bandH + 14;
        }

        /* 整块说明区（不再切成两个方盒） */
        roundRect(ctx, left, py, innerW, L.bodyH, 18);
        const bodyG = ctx.createLinearGradient(left, py, left + innerW, py + L.bodyH);
        bodyG.addColorStop(0, 'rgba(255,255,255,0.97)');
        bodyG.addColorStop(1, 'rgba(255,252,244,0.97)');
        ctx.fillStyle = bodyG;
        ctx.fill();
        ctx.strokeStyle = hexA(accent, 0.3);
        ctx.lineWidth = 2;
        ctx.stroke();

        /* 顶部色带 */
        ctx.save();
        roundRect(ctx, left, py, innerW, L.bodyH, 18);
        ctx.clip();
        const topBand = ctx.createLinearGradient(left, py, left + innerW, py);
        topBand.addColorStop(0, hexA(accent, 0.9));
        topBand.addColorStop(1, hexA(accent, 0.38));
        ctx.fillStyle = topBand;
        ctx.fillRect(left, py, innerW, 7);
        ctx.restore();

        let ty = py + 26;

        /* 天禀 / 血脉招式块：与图鉴说明同版式（渐变胶囊标题 + 缩进正文），
           标题胶囊后跟加粗的名字，正文与图鉴说明同字号同缩进 */
        const drawAbBlock = (ab, lines, block, typo) => {
            if (!ab) return;
            typo = typo || { font: BODY_SIZE, line: BODY_LINE };
            setDisplayFont(ctx, 23, 900);
            const tagW = ctx.measureText(ab.tag).width + 62;
            const tagX = left + 24;
            const tagY = ty + 4;
            roundRect(ctx, tagX, tagY, tagW, 42, 21);
            const tg = ctx.createLinearGradient(tagX, tagY, tagX + tagW, tagY + 42);
            tg.addColorStop(0, hexA(accent, 0.98));
            tg.addColorStop(1, shade(accent, 0.7));
            ctx.fillStyle = tg;
            ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.9)';
            ctx.lineWidth = 2;
            ctx.stroke();

            const ico = ab.tag === '天禀' ? (faGlyph('fa-solid fa-leaf') || '') : (faGlyph('fa-solid fa-fire-flame-curved') || '');
            ctx.textAlign = 'left';
            if (ico) {
                setIconFont(ctx, 16);
                ctx.fillStyle = 'rgba(255,255,255,0.95)';
                ctx.fillText(ico, tagX + 14, tagY + 29);
            }
            setDisplayFont(ctx, 23, 900);
            ctx.fillStyle = '#fff';
            ctx.fillText(ab.tag, tagX + (ico ? 38 : 16), tagY + 29);

            if (ab.name) {
                setDisplayFont(ctx, 30, 900);
                ctx.fillStyle = '#171d24';
                ctx.fillText(ab.name, tagX + tagW + 16, tagY + 30);
            }

            if (lines.length) {
                applyTypoFont(ctx, typo, '#2f3945');
                const offs = typo.offsets || [];
                lines.forEach((ln, i) => {
                    drawTextLine(ctx, ln, left + 50, ty + 88 + (offs[i] != null ? offs[i] : i * typo.line), bodyW, typo.font);
                });
            }
            ty += block;
        };
        drawAbBlock(o.ability, L.abLines, L.abBlock, L.abTypo);
        drawAbBlock(o.ability2, L.ab2Lines, L.ab2Block, L.ab2Typo);

        /* 资料行（主人 / 性格等）：图标 + 标签 + 值，一行一条 */
        if (o.info.length) {
            o.info.forEach((r, i) => {
                const ry = ty + 34 + i * 46;
                let ix = left + 26;
                const ico = r.icon ? faGlyph(r.icon.indexOf('fa-') === 0 && r.icon.indexOf(' ') < 0 ? 'fa-solid ' + r.icon : r.icon) : '';
                if (ico) {
                    setIconFont(ctx, 19);
                    ctx.fillStyle = hexA(accent, 0.92);
                    ctx.fillText(ico, ix, ry + 3);
                    ix += 30;
                }
                setFont(ctx, 19, 900);
                ctx.fillStyle = shade(accent, 0.68);
                ctx.fillText(r.label, ix, ry + 3);
                ix += ctx.measureText(r.label).width + 14;
                ctx.strokeStyle = hexA(accent, 0.55);
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(ix, ry - 4);
                ctx.lineTo(ix, ry + 9);
                ctx.stroke();
                ix += 12;
                setFont(ctx, 21, 700);
                ctx.fillStyle = '#2f3945';
                drawTextLine(ctx, L.infoLines[i] || '', ix, ry + 3, W - M - 10 - ix, 21);
            });
            ty += L.infoBlock;
        }

        if (L.gap) {
            ctx.strokeStyle = hexA(accent, 0.3);
            ctx.lineWidth = 1.5;
            ctx.setLineDash([8, 6]);
            ctx.beginPath();
            ctx.moveTo(left + 24, ty + 8);
            ctx.lineTo(left + innerW - 24, ty + 8);
            ctx.stroke();
            ctx.setLineDash([]);
            ty += L.gap;
        }

        if (L.descLines.length) {
            /* 小标题做成属性色胶囊，字体换成思源宋体，和正文的霞鹜文楷区分开 */
            setDisplayFont(ctx, 23, 900);
            const tagW = ctx.measureText(o.descLabel).width + 62;
            const tagX = left + 24;
            const tagY = ty + 4;
            roundRect(ctx, tagX, tagY, tagW, 42, 21);
            const tg = ctx.createLinearGradient(tagX, tagY, tagX + tagW, tagY + 42);
            tg.addColorStop(0, hexA(accent, 0.98));
            tg.addColorStop(1, shade(accent, 0.7));
            ctx.fillStyle = tg;
            ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.9)';
            ctx.lineWidth = 2;
            ctx.stroke();

            const book = faGlyph('fa-solid fa-book-open');
            ctx.textAlign = 'left';
            if (book) {
                setIconFont(ctx, 16);
                ctx.fillStyle = 'rgba(255,255,255,0.95)';
                ctx.fillText(book, tagX + 14, tagY + 29);
            }
            setDisplayFont(ctx, 23, 900);
            ctx.fillStyle = '#fff';
            ctx.fillText(o.descLabel, tagX + (book ? 38 : 16), tagY + 29);

            applyTypoFont(ctx, L.descTypo, '#2f3945');
            /* 标题胶囊与正文留一段呼吸感，正文小幅缩进、与标题文字对齐 */
            const descOffs = L.descTypo.offsets || [];
            L.descLines.forEach((ln, i) => {
                drawTextLine(ctx, ln, left + 50, ty + 88 + (descOffs[i] != null ? descOffs[i] : i * L.descTypo.line), bodyW, L.descTypo.font);
            });
        }

        /* 属性水印（先画，避免盖住页脚文字） */
        if (o.types.length) {
            const mark = (o.types[0].icon ? faGlyph(o.types[0].icon) : '') || typeGlyph(o.types[0].name);
            ctx.save();
            ctx.globalAlpha = 0.16;
            ctx.textAlign = 'right';
            if (mark) {
                setIconFont(ctx, 74);
                ctx.fillStyle = shade(accent, 0.7);
                ctx.fillText(mark, W - left - 4, H - 26);
            } else {
                setFont(ctx, 74, 900);
                ctx.fillStyle = shade(accent, 0.7);
                ctx.fillText(typeEmoji(o.types[0].name), W - left - 4, H - 26);
            }
            ctx.restore();
        }

        /* 页脚：两侧都没有文字时，虚线和文字整体不画 */
        if (L.hasFoot) {
            const fy = H - 66;
            ctx.strokeStyle = 'rgba(0,0,0,0.14)';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([7, 5]);
            ctx.beginPath();
            ctx.moveTo(left + 8, fy);
            ctx.lineTo(W - left - 8, fy);
            ctx.stroke();
            ctx.setLineDash([]);

            if (o.footLeft) {
                setFont(ctx, 17, 700);
                ctx.fillStyle = 'rgba(45,55,72,0.62)';
                ctx.fillText(o.footLeft, left + 8, fy + 33);
            }
            if (o.footRight) {
                ctx.textAlign = 'right';
                ctx.fillStyle = hexA(accent, 0.95);
                ctx.fillText(o.footRight, W - left - 8, fy + 33);
                ctx.textAlign = 'left';
            }
        }

        return cv;
    }

    /* ------------------------------------------------------- 道具卡（variant === 'item'，VOW-222 v3：宝可梦道具卡风） */
    const ITEM_X = 40;
    const ITEM_R = W - 40;                            /* 740 */
    const ITEM_CW = ITEM_R - ITEM_X;                  /* 700 */

    function itemAccent(o) {
        return o.accent || o.color || '#b7791f';
    }

    function itemLum(hex) {
        const c = String(hex || '#000000').replace('#', '');
        if (c.length < 6) return 0.5;
        const r = parseInt(c.slice(0, 2), 16) / 255, g = parseInt(c.slice(2, 4), 16) / 255, b = parseInt(c.slice(4, 6), 16) / 255;
        return 0.299 * r + 0.587 * g + 0.114 * b;
    }
    function itemOnAccent(accent) {
        return itemLum(accent) > 0.62 ? '#2a2110' : '#ffffff';
    }

    function fitItemTitle(ctx, text, maxW, maxSize, minSize, fontFn, weight) {
        let size = maxSize;
        while (size > minSize) {
            fontFn(ctx, size, weight);
            if (ctx.measureText(text).width <= maxW) break;
            size -= 2;
        }
        if (size < minSize) size = minSize;
        fontFn(ctx, size, weight);
        let str = text;
        if (ctx.measureText(str).width > maxW) {
            const chars = Array.from(str);
            while (chars.length > 1) {
                chars.pop();
                while (chars.length && /[（(【「『《〈·\s]/.test(chars[chars.length - 1])) chars.pop();
                const test = chars.join('') + '…';
                if (ctx.measureText(test).width <= maxW) { str = test; break; }
            }
        }
        return { text: str, size };
    }

    function fitItemTitleLines(ctx, text, maxW, maxSize, minSize, maxLines, fontFn, weight) {
        let size = maxSize;
        let lines = [];
        while (size >= minSize) {
            fontFn(ctx, size, weight);
            lines = wrap(ctx, text, maxW);
            if (lines.length <= maxLines) break;
            size -= 2;
        }
        if (size < minSize) size = minSize;
        fontFn(ctx, size, weight);
        if (lines.length > maxLines) lines = fitLines(ctx, text, maxW, maxLines);
        return { lines, size };
    }

    /* 道具编号（纯中文口径）：i001 → 编号 001 */
    function itemIdText(o) {
        if (!o.id) return '';
        const raw = String(o.id).trim();
        const tail = raw.replace(/^[A-Za-z_-]+/, '');
        return '编号 ' + (tail || raw);
    }

    function itemCatList(o) {
        return [o.kind, o.group, o.category].filter(Boolean);
    }

    /* 大类「物品」是默认项，卡面不再重复显示；仅「精灵果实 / 精灵蛋」等非默认大类出角标 */
    function itemKindTagText(o) {
        const k = String(o.kind || '').trim();
        return k && k !== '物品' ? k : '';
    }

    function itemCardChips(o) {
        return [itemKindTagText(o), o.group, o.category].filter(Boolean);
    }

    /* 价格胶囊：中文币种 + 宋体数字，不用英文、不用币种图标；全卡只出现一次 */
    function itemCurrencyLabel(cur) {
        const s = String(cur || '').trim();
        /* 禁止英文：空值或带英文字母的币种一律显示「联盟币」 */
        if (!s || /[A-Za-z]/.test(s)) return '联盟币';
        return s;
    }

    function itemPriceBadge3(o, ctx, compact) {
        if (!o.price) return null;
        const text = o.price + ' ' + itemCurrencyLabel(o.currency);
        const maxW = compact ? 220 : 300;
        let size = compact ? 24 : 28;
        setFont(ctx, size, 800);
        while (ctx.measureText(text).width + (compact ? 26 : 34) > maxW && size > 16) {
            size -= 1;
            setFont(ctx, size, 800);
        }
        let str = text;
        if (ctx.measureText(str).width + (compact ? 26 : 34) > maxW) {
            const chars = Array.from(str);
            while (chars.length > 1) {
                chars.pop();
                const test = chars.join('') + '…';
                if (ctx.measureText(test).width + (compact ? 26 : 34) <= maxW) { str = test; break; }
            }
        }
        const padX = compact ? 13 : 17;
        const tw = ctx.measureText(str).width;
        return { text: str, size, w: tw + padX * 2, h: compact ? 40 : 46, padX };
    }

    function drawItemPriceBadge3(ctx, b, x, y, accent) {
        ctx.save();
        ctx.shadowColor = 'rgba(15,23,32,0.18)';
        ctx.shadowBlur = 8;
        ctx.shadowOffsetY = 2;
        roundRect(ctx, x, y, b.w, b.h, b.h / 2);
        const g = ctx.createLinearGradient(x, y, x, y + b.h);
        g.addColorStop(0, shade(accent, 1.04));
        g.addColorStop(1, shade(accent, 0.80));
        ctx.fillStyle = g;
        ctx.fill();
        ctx.restore();
        roundRect(ctx, x + 1, y + 1, b.w - 2, b.h - 2, (b.h - 2) / 2);
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        setFont(ctx, b.size, 800);
        ctx.fillStyle = itemOnAccent(accent);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(b.text, x + b.w / 2, y + b.h / 2 + 1.5);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
    }

    /* 类型角标（宝可梦道具卡的 Item 标）：取第一项分类填实主色胶囊 */
    function itemTypeTag3(o, ctx, compact) {
        const text = itemKindTagText(o);
        if (!text) return null;
        const size = compact ? 16 : 19;
        setFont(ctx, size, 900);
        const h = compact ? 32 : 38;
        return { text, size, h, w: ctx.measureText(text).width + (compact ? 24 : 30) };
    }
    function drawItemTypeTag3(ctx, p, x, y, accent) {
        roundRect(ctx, x, y, p.w, p.h, p.h / 2);
        ctx.fillStyle = accent;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        setFont(ctx, p.size, 900);
        ctx.fillStyle = itemOnAccent(accent);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.text, x + p.w / 2, y + p.h / 2 + 1.5);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
    }

    /* 编号胶囊（白底主色描边） */
    function itemIdPill3(o, ctx, compact) {
        if (!o.id) return null;
        const text = itemIdText(o);
        const size = compact ? 16 : 20;
        setFont(ctx, size, 800);
        const h = compact ? 34 : 40;
        return { text, size, h, w: ctx.measureText(text).width + (compact ? 22 : 30) };
    }
    function drawItemIdPill3(ctx, p, x, y, accent) {
        roundRect(ctx, x, y, p.w, p.h, p.h / 2);
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.fill();
        ctx.strokeStyle = hexA(accent, 0.5);
        ctx.lineWidth = 1.4;
        ctx.stroke();
        setFont(ctx, p.size, 800);
        ctx.fillStyle = shade(accent, 0.72);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.text, x + p.w / 2, y + p.h / 2 + 1.5);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
    }

    /* 图标：有图用图，无图用彩色 iconClass，两者都无才用轻量占位（不用大字首字） */
    const ITEM_ALPHA_BOX = new WeakMap();
    function itemImageAlphaBox(img) {
        if (!img || !img.width || !img.height) return null;
        if (ITEM_ALPHA_BOX.has(img)) return ITEM_ALPHA_BOX.get(img);
        let box = null;
        try {
            const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
            const c = document.createElement('canvas');
            c.width = w; c.height = h;
            const x = c.getContext('2d', { willReadFrequently: true });
            x.drawImage(img, 0, 0);
            const d = x.getImageData(0, 0, w, h).data;
            let minX = w, minY = h, maxX = -1, maxY = -1;
            for (let yy = 0; yy < h; yy += 2) {
                const row = yy * w * 4;
                for (let xx = 0; xx < w; xx += 2) {
                    if (d[row + xx * 4 + 3] > 8) {
                        if (xx < minX) minX = xx;
                        if (xx > maxX) maxX = xx;
                        if (yy < minY) minY = yy;
                        if (yy > maxY) maxY = yy;
                    }
                }
            }
            if (maxX > minX && maxY > minY) box = { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
        } catch (e) { box = null; }
        ITEM_ALPHA_BOX.set(img, box);
        return box;
    }
    function drawItemIcon(ctx, o, img, cx, cy, boxSize, glyphSize, color, accent) {
        if (img && img.width && img.height) {
            const ab = itemImageAlphaBox(img);
            const sx = ab ? ab.x : 0, sy = ab ? ab.y : 0;
            const sw = ab ? ab.w : img.width, sh = ab ? ab.h : img.height;
            const r = Math.min(boxSize / sw, boxSize / sh);
            const dw = sw * r, dh = sh * r;
            ctx.drawImage(img, sx, sy, sw, sh, cx - dw / 2, cy - dh / 2, dw, dh);
            return;
        }
        if (o.iconClass) {
            const glyph = faGlyph(o.iconClass);
            if (glyph) {
                setIconFont(ctx, glyphSize);
                ctx.fillStyle = color;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(glyph, cx, cy + glyphSize * 0.02);
                ctx.textAlign = 'left';
                ctx.textBaseline = 'alphabetic';
                return;
            }
        }
        const ph = faGlyph('fa-solid fa-box-open') || '□';
        setIconFont(ctx, Math.round(glyphSize * 0.56));
        ctx.fillStyle = hexA(accent, 0.5);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ph, cx, cy + 2);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
    }

    /* 分类胶囊排布 */
    function itemChipRows(ctx, chips, maxW, font, H, padX, gapX, gapY) {
        if (!chips.length) return null;
        setFont(ctx, font, 800);
        const rows = [];
        let cur = [], curW = 0;
        chips.forEach(text => {
            const w = ctx.measureText(text).width + padX * 2;
            if (cur.length && curW + gapX + w > maxW) {
                rows.push({ items: cur, w: curW });
                cur = []; curW = 0;
            }
            cur.push({ text, w });
            curW += (cur.length > 1 ? gapX : 0) + w;
        });
        if (cur.length) rows.push({ items: cur, w: curW });
        return { rows, h: H, gapX, gapY, font, padX, totalH: rows.length * H + (rows.length - 1) * gapY };
    }
    function drawItemChips(ctx, c, cx, top, accent, align) {
        let y = top;
        c.rows.forEach(row => {
            let x = align === 'left' ? cx : cx - row.w / 2;
            row.items.forEach(ch => {
                roundRect(ctx, x, y, ch.w, c.h, c.h / 2);
                ctx.fillStyle = tint(accent, 0.89);
                ctx.fill();
                ctx.strokeStyle = hexA(accent, 0.42);
                ctx.lineWidth = 1.5;
                ctx.stroke();
                setFont(ctx, c.font, 800);
                ctx.fillStyle = shade(accent, 0.70);
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(ch.text, x + ch.w / 2, y + c.h / 2 + 1);
                x += ch.w + c.gapX;
            });
            y += c.h + c.gapY;
        });
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
    }

    /* 整卡纸面：外圈主色卡框（扁平渐变，无斜纹角饰）+ 内芯纸面；三款背景风格 */
    function paintItemPaper(ctx, W, H, accent, bg) {
        roundRect(ctx, 0, 0, W, H, 30);
        const frame = ctx.createLinearGradient(0, 0, W, H);
        frame.addColorStop(0, shade(accent, 1.12));
        frame.addColorStop(0.45, accent);
        frame.addColorStop(1, shade(accent, 0.76));
        ctx.fillStyle = frame;
        ctx.fill();

        ctx.save();
        roundRect(ctx, 12, 12, W - 24, H - 24, 21);
        ctx.clip();
        const base = ctx.createLinearGradient(0, 12, 0, H - 12);
        if (bg === 'plain') {
            base.addColorStop(0, '#fffefb');
            base.addColorStop(1, '#fbf5e7');
            ctx.fillStyle = base;
            ctx.fillRect(12, 12, W - 24, H - 24);
            const sheen = ctx.createRadialGradient(W * 0.15, 20, 4, W * 0.15, 20, W * 0.7);
            sheen.addColorStop(0, 'rgba(255,255,255,0.6)');
            sheen.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = sheen;
            ctx.fillRect(12, 12, W - 24, H - 24);
        } else {
            base.addColorStop(0, tint(accent, bg === 'gradient' ? 0.91 : 0.88));
            base.addColorStop(1, tint(accent, bg === 'gradient' ? 0.975 : 0.965));
            ctx.fillStyle = base;
            ctx.fillRect(12, 12, W - 24, H - 24);
            if (bg !== 'gradient') {
                /* 道具卡纸面：细腻点阵底纹，和精灵卡的放射光束/斜纹完全区分 */
                ctx.save();
                ctx.fillStyle = 'rgba(255,255,255,0.30)';
                for (let yy = 34; yy < H - 14; yy += 46) {
                    for (let xx = 34; xx < W - 14; xx += 46) {
                        ctx.beginPath();
                        ctx.arc(xx, yy, 1.4, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }
                ctx.restore();
            }
            const sheen = ctx.createLinearGradient(0, 12, 0, H * 0.36);
            sheen.addColorStop(0, 'rgba(255,255,255,0.34)');
            sheen.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = sheen;
            ctx.fillRect(12, 12, W - 24, H * 0.36);
        }
        ctx.restore();
        roundRect(ctx, 12, 12, W - 24, H - 24, 21);
        ctx.strokeStyle = 'rgba(255,255,255,0.78)';
        ctx.lineWidth = 2;
        ctx.stroke();
    }

    /* 插画窗底纹（竖版顶部 / 横版左栏）：柔光 + 光束按背景风格，另有装饰圈 */
    function paintItemStage(ctx, x, y, w, h, r, accent, bg, cx, cy) {
        ctx.save();
        roundRect(ctx, x, y, w, h, r);
        ctx.clip();
        if (bg === 'plain') {
            ctx.fillStyle = tint(accent, 0.94);
            ctx.fillRect(x, y, w, h);
        } else if (bg === 'gradient') {
            const g = ctx.createLinearGradient(0, y, 0, y + h);
            g.addColorStop(0, tint(accent, 0.91));
            g.addColorStop(1, tint(accent, 0.975));
            ctx.fillStyle = g;
            ctx.fillRect(x, y, w, h);
        } else {
            /* 柔和纸面：暖象牙底 + 主色水彩晕染 + 中央柔光，干净通透 */
            const base = ctx.createLinearGradient(0, y, w * 0.28, y + h);
            base.addColorStop(0, '#fffdf7');
            base.addColorStop(0.55, '#fffefb');
            base.addColorStop(1, '#fbf5e9');
            ctx.fillStyle = base;
            ctx.fillRect(x, y, w, h);

            const wash = (wx, wy, wr, alpha) => {
                const wg = ctx.createRadialGradient(wx, wy, 2, wx, wy, wr);
                wg.addColorStop(0, hexA(accent, alpha));
                wg.addColorStop(0.55, hexA(accent, alpha * 0.42));
                wg.addColorStop(1, hexA(accent, 0));
                ctx.fillStyle = wg;
                ctx.beginPath();
                ctx.arc(wx, wy, wr, 0, Math.PI * 2);
                ctx.fill();
            };
            wash(x + w * 0.10, y + h * 0.08, w * 0.78, 0.30);
            wash(x + w * 0.98, y + h * 0.86, w * 0.74, 0.24);
            wash(x + w * 0.90, y + h * 0.06, w * 0.46, 0.10);

            /* 中央柔光，把物品托出来 */
            const spotY = y + h * 0.46;
            const spot = ctx.createRadialGradient(cx, spotY, 8, cx, spotY, Math.max(w, h) * 0.56);
            spot.addColorStop(0, 'rgba(255,255,255,0.82)');
            spot.addColorStop(0.5, 'rgba(255,255,255,0.34)');
            spot.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = spot;
            ctx.fillRect(x, y, w, h);

            /* 底部极浅的地面过渡，给物品一点落地感 */
            const fy = y + h * 0.76;
            const floor = ctx.createLinearGradient(0, fy, 0, y + h);
            floor.addColorStop(0, hexA(accent, 0));
            floor.addColorStop(1, hexA(accent, 0.09));
            ctx.fillStyle = floor;
            ctx.fillRect(x, fy, w, y + h - fy);
        }
        if (bg !== 'plain') {
            const sheen = ctx.createLinearGradient(0, y, 0, y + h * 0.32);
            sheen.addColorStop(0, 'rgba(255,255,255,0.18)');
            sheen.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = sheen;
            ctx.fillRect(x, y, w, h * 0.32);
        }
        ctx.restore();
    }

    /* 图片道具底部柔光落影（展示窗整幅背景不用圆盘，落影帮助物件“落地”） */
    function drawItemGroundShadow(ctx, cx, cy, rx, ry, accent) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, ry / rx);
        const sh = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
        sh.addColorStop(0, hexA(accent, 0.22));
        sh.addColorStop(0.55, hexA(accent, 0.10));
        sh.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = sh;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    /* 区块盒子：白底圆角 + 主色描边，左上角填实主色「标题签」，正文独立排版 */
    const ITEM_HEAD_ICON = { '说明': 'fa-solid fa-book-open', '获取方式': 'fa-solid fa-compass', '来源': 'fa-solid fa-link' };

    /* 区块盒子的胶囊标题签：实心主色 + 中文小图标，和深灰正文强区分 */
    function itemBlockHeader(ctx, text, x, top, accent, compact) {
        const h = compact ? 34 : 42;
        const size = compact ? 18 : 22;
        const padX = compact ? 13 : 18;
        setFont(ctx, size, 900);
        const tw = ctx.measureText(text).width;
        const glyph = ITEM_HEAD_ICON[text] ? faGlyph(ITEM_HEAD_ICON[text]) : '';
        const gs = compact ? 15 : 19;
        const gw = glyph ? gs + (compact ? 7 : 8) : 0;
        const w = tw + gw + padX * 2;
        roundRect(ctx, x, top, w, h, h / 2);
        ctx.fillStyle = accent;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        const fg = itemOnAccent(accent);
        if (glyph) {
            setIconFont(ctx, gs);
            ctx.fillStyle = fg;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(glyph, x + padX, top + h / 2 + 1);
        }
        setFont(ctx, size, 900);
        ctx.fillStyle = fg;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, x + padX + gw, top + h / 2 + 1.5);
        ctx.textBaseline = 'alphabetic';
        return w;
    }

    /* 页脚：主色虚线 + 右对齐「VOWMON WIKI」，和精灵卡保持一致 */
    function drawItemFooter(ctx, o, H, accent) {
        if (!o.footRight) return;
        const fy = H - 58;
        ctx.save();
        ctx.strokeStyle = hexA(accent, 0.36);
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 6]);
        ctx.beginPath();
        ctx.moveTo(ITEM_X + 4, fy);
        ctx.lineTo(ITEM_R - 4, fy);
        ctx.stroke();
        ctx.restore();
        setFont(ctx, 19, 800);
        ctx.fillStyle = hexA(accent, 0.95);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(String(o.footRight), ITEM_R - 4, fy + 31);
        ctx.textAlign = 'left';
    }

    /* ---------------- 竖版图鉴卡 v5：类宝可梦道具卡（超大幅主视觉 + 单行大字标题） ----------------
       顶部：左对齐大字名称（固定 60px 单行，长了截断加省略号，不再缩小换行） + 右上「编号 / 价格」胶囊 →
       左对齐分类胶囊 → 大幅主视觉窗（700×520，超大图标 340）→ 白底圆角盒 + 实心主色胶囊标题签 + 大号正文。 */
    function measureItemPortrait(o, ctx, base) {
        const L = Object.assign(base, { layout: 'portrait' });
        const compactTop = !!o.hideIcon;
        const idPill = itemIdPill3(o, ctx, false);
        const price = itemPriceBadge3(o, ctx, false);
        const chips = itemCardChips(o);
        let cursor = 40;

        /* 右上角组：编号 + 价格右对齐 */
        const rightItems = [];
        let rxRight = ITEM_R;
        if (price) { rightItems.push({ kind: 'price', b: price, x: rxRight - price.w }); rxRight -= price.w + 8; }
        if (idPill) { rightItems.push({ kind: 'id', b: idPill, x: rxRight - idPill.w }); rxRight -= idPill.w + 8; }
        const rightW = rightItems.length ? ITEM_R - rightItems[rightItems.length - 1].x : 0;
        L.topRight = rightItems;

        /* 名称：固定 60px 单行，字数多了只做优雅截断（…），绝不缩字或折行 */
        const nameMaxW = Math.max(260, ITEM_CW - (rightW > 0 ? rightW + 18 : 0));
        if (o.name) {
            const fit = fitItemTitle(ctx, o.name, nameMaxW, 60, 32, setDisplayFont, 900);
            L.name = { text: fit.text, size: fit.size, lineH: 68, top: cursor, x: ITEM_X };
            cursor += 68 + 12;
        } else {
            cursor = 98;
        }

        /* 分类胶囊左对齐（默认大类「物品」不上卡） */
        const chipRows = itemChipRows(ctx, chips, ITEM_CW, 20, 38, 16, 10, 8);
        if (chipRows) {
            L.chips = { data: chipRows, top: cursor, left: ITEM_X };
            cursor += chipRows.totalH + 14;
        } else {
            cursor += 6;
        }

        /* 超大幅主视觉窗：700×520 */
        if (!compactTop) {
            L.stage = { x: ITEM_X, y: cursor, w: ITEM_CW, h: 520 };
            cursor = L.stage.y + L.stage.h + 20;
        } else {
            cursor += 4;
        }

        const BX = ITEM_X, BW = ITEM_CW;
        const inner = BW - 36;
        const rawBlocks = [];
        if (o.desc) {
            const adj = cardTextAdj(o, 'desc');
            const descLay = cardBlockLayout(ctx, o.desc, inner, adj, {
                font: 26, line: 44, minFont: 12, wrap: 'fill', maxLines: 6,
                weight: 700, family: BODY_FONT
            });
            rawBlocks.push({ type: 'desc', lines: descLay.lines, typo: descLay });
        }
        if (o.obtain.length) {
            setFont(ctx, 24, 700);
            rawBlocks.push({ type: 'obtain', items: o.obtain.slice(0, 3).map(t => fitLines(ctx, t, inner - 48, 2)), more: o.obtain.length > 3 ? o.obtain.length : 0 });
        }
        if (o.origin) {
            setFont(ctx, 24, 700);
            rawBlocks.push({ type: 'origin', lines: fitLines(ctx, o.origin, inner, 3) });
        }
        const blocks = [];
        rawBlocks.forEach((b, i) => {
            if (i > 0) cursor += 18;
            const top = cursor;
            const blk = { type: b.type, top };
            const bodyTop = top + 68;
            if (b.type === 'desc') {
                blk.lines = b.lines;
                blk.typo = b.typo;
                blk.bodyTop = bodyTop;
                blk.h = 68 + b.typo.height + 18;
            } else if (b.type === 'obtain') {
                let iy = 0;
                blk.items = b.items.map(ls => {
                    const it = { lines: ls, top: iy };
                    iy += ls.length * 38 + 12;
                    return it;
                });
                iy -= 12;
                blk.more = b.more;
                if (b.more) { blk.moreTop = iy + 10; iy = blk.moreTop + 30; }
                blk.bodyTop = bodyTop;
                blk.h = 68 + iy + 20;
            } else {
                blk.lines = b.lines;
                blk.bodyTop = bodyTop;
                blk.h = 68 + b.lines.length * 38 + 18;
            }
            blocks.push(blk);
            cursor = top + blk.h;
        });
        L.blocks = blocks;
        L.boxX = BX;
        L.boxW = BW;
        L.H = Math.max(cursor + 34 + (L.hasFoot ? 68 : 0), 800);
        return L;
    }

    function paintItemPortrait(ctx, o, img, L) {
        const acc = itemAccent(o);
        const ink = shade(acc, 0.72);
        const color = o.color || acc;

        (L.topRight || []).forEach(it => {
            if (it.kind === 'price') drawItemPriceBadge3(ctx, it.b, it.x, 42, acc);
            else drawItemIdPill3(ctx, it.b, it.x, 45, acc);
        });

        /* 单行大字名称 */
        if (L.name) {
            setDisplayFont(ctx, L.name.size, 900);
            ctx.fillStyle = '#18202a';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'alphabetic';
            ctx.fillText(L.name.text, L.name.x, L.name.top + Math.round(34 + L.name.size * 0.34));
        }
        if (L.chips) drawItemChips(ctx, L.chips.data, L.chips.left, L.chips.top, acc, 'left');

        /* 超大幅主视觉窗：整幅柔光展示窗 + 放射光束 + 星点（物品卡独立风格） */
        if (L.stage) {
            const st = L.stage;
            const gx = st.x + st.w / 2, gy = st.y + st.h / 2;
            paintItemStage(ctx, st.x, st.y, st.w, st.h, 24, acc, o.bg, gx, gy);
            roundRect(ctx, st.x, st.y, st.w, st.h, 24);
            ctx.strokeStyle = hexA(acc, 0.28);
            ctx.lineWidth = 2;
            ctx.stroke();
            roundRect(ctx, st.x + 10, st.y + 10, st.w - 20, st.h - 20, 18);
            ctx.strokeStyle = 'rgba(255,255,255,0.72)';
            ctx.lineWidth = 1.2;
            ctx.stroke();

            if (o.icon) drawItemGroundShadow(ctx, gx, gy + 224, 190, 27, acc);
            else drawItemGroundShadow(ctx, gx, gy + 178, 128, 19, acc);
            drawItemIcon(ctx, o, img, gx, gy, 470, 340, color, acc);
        }

        (L.blocks || []).forEach(b => {
            const x = L.boxX, w = L.boxW, top = b.top;
            roundRect(ctx, x, top, w, b.h, 18);
            ctx.fillStyle = 'rgba(255,255,255,0.72)';
            ctx.fill();
            ctx.strokeStyle = hexA(acc, 0.30);
            ctx.lineWidth = 1.6;
            ctx.stroke();

            const bx = x + 18, inner = w - 36;
            const bodyTop = b.bodyTop;
            if (b.type === 'desc') {
                itemBlockHeader(ctx, '说明', bx, top + 14, acc, false);
                const dtypo = b.typo || { font: 26, line: 44, offsets: [], weight: 700, fontCss: BODY_FONT, color: '' };
                applyTypoFont(ctx, dtypo, '#2d3742');
                ctx.textAlign = 'left';
                ctx.textBaseline = 'alphabetic';
                const firstBase = Math.round(dtypo.font * 1.04);
                const offs = dtypo.offsets || [];
                b.lines.forEach((line, i) => drawTextLine(ctx, line, bx, bodyTop + firstBase + (offs[i] != null ? offs[i] : i * dtypo.line), inner, dtypo.font));
            } else if (b.type === 'obtain') {
                itemBlockHeader(ctx, '获取方式', bx, top + 14, acc, false);
                const nums = ['一', '二', '三'];
                b.items.forEach((it, idx) => {
                    const base = bodyTop + it.top + 25;
                    ctx.beginPath();
                    ctx.arc(bx + 17, base - 9, 17, 0, Math.PI * 2);
                    ctx.fillStyle = acc;
                    ctx.fill();
                    setFont(ctx, 19, 900);
                    ctx.fillStyle = itemOnAccent(acc);
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(nums[idx] || '', bx + 17, base - 8);
                    ctx.textAlign = 'left';
                    ctx.textBaseline = 'alphabetic';
                    setFont(ctx, 24, 700);
                    ctx.fillStyle = '#2d3742';
                    it.lines.forEach((line, k) => drawTextLine(ctx, line, bx + 46, base + k * 38, inner - 48, 24));
                });
                if (b.more) {
                    setFont(ctx, 19, 800);
                    ctx.fillStyle = ink;
                    ctx.textAlign = 'left';
                    ctx.fillText('等共 ' + b.more + ' 条，仅列前 3 条', bx + 46, bodyTop + b.moreTop + 20);
                }
            } else if (b.type === 'origin') {
                itemBlockHeader(ctx, '来源', bx, top + 14, acc, false);
                setFont(ctx, 24, 700);
                ctx.fillStyle = '#3a4654';
                ctx.textAlign = 'left';
                ctx.textBaseline = 'alphabetic';
                b.lines.forEach((line, k) => drawTextLine(ctx, line, bx, bodyTop + 27 + k * 38, inner, 24));
            }
        });
    }

    /* ---------------- 横版速查卡 v5：左插画窗（大图标）+ 右内容盒 ---------------- */
    function measureItemLandscape(o, ctx, base) {
        const L = Object.assign(base, { layout: 'landscape' });
        const cats = itemCardChips(o);
        const leftX = 28, leftW = 256;
        const rightX = 302;
        const rightW = ITEM_R - rightX + 2;   /* 440 → 到 742 */

        const hasLeft = !o.hideIcon || !!o.name || !!o.id;
        L.hasLeft = hasLeft;
        const rx = hasLeft ? rightX : ITEM_X;
        const rw = hasLeft ? rightW : ITEM_CW;
        L.rightX = rx;
        L.rightW = rw;

        const chips = itemChipRows(ctx, cats, rw - 208, 18, 34, 12, 8, 6);
        const price = itemPriceBadge3(o, ctx, true);
        const chipH = chips ? chips.totalH : 0;

        let cursor = 28;
        L.head = { chips, price, top: cursor, h: Math.max(chipH, price ? price.h : 0, 34) };
        cursor += L.head.h + 12;
        L.headLineY = cursor;
        cursor += 16;

        const rawBlocks = [];
        const boxPad = 24;
        const inner = rw - boxPad * 2;
        if (o.desc) {
            const adj = cardTextAdj(o, 'desc');
            const descLay = cardBlockLayout(ctx, o.desc, inner, adj, {
                font: 21, line: 33, minFont: 12, wrap: 'fill', maxLines: 4,
                weight: 700, family: BODY_FONT
            });
            rawBlocks.push({ type: 'desc', lines: descLay.lines, typo: descLay });
        }
        if (o.obtain.length) {
            setFont(ctx, 19, 700);
            rawBlocks.push({ type: 'obtain', items: o.obtain.slice(0, 3).map(t => fitLines(ctx, t, inner - 44, 2)), more: o.obtain.length > 3 ? o.obtain.length : 0 });
        }
        if (o.origin) {
            setFont(ctx, 19, 700);
            rawBlocks.push({ type: 'origin', lines: fitLines(ctx, o.origin, inner, 2) });
        }
        const blocks = [];
        rawBlocks.forEach((b, i) => {
            if (i > 0) cursor += 10;
            const top = cursor;
            const blk = { type: b.type, top };
            const bodyTop = top + 54;
            if (b.type === 'desc') {
                blk.lines = b.lines;
                blk.typo = b.typo;
                blk.bodyTop = bodyTop;
                blk.h = 54 + b.typo.height + 12;
            } else if (b.type === 'obtain') {
                let iy = 0;
                blk.items = b.items.map(ls => {
                    const it = { lines: ls, top: iy };
                    iy += ls.length * 31 + 6;
                    return it;
                });
                iy -= 6;
                blk.more = b.more;
                if (b.more) { blk.moreTop = iy + 6; iy = blk.moreTop + 24; }
                blk.bodyTop = bodyTop;
                blk.h = 54 + iy + 14;
            } else {
                blk.lines = b.lines;
                blk.bodyTop = bodyTop;
                blk.h = 54 + b.lines.length * 31 + 12;
            }
            blocks.push(blk);
            cursor = top + blk.h;
        });
        L.blocks = blocks;
        L.boxX = rx;
        L.boxW = rw;

        /* 左栏内容排布：大图标（r112 / 字形 196）+ 单行标题（36px，长了截断） */
        const stack = [];
        let sh = 0;
        const idPill = itemIdPill3(o, ctx, true);
        if (idPill) { stack.push({ k: 'id', top: sh, pill: idPill }); sh += idPill.h + 8; }
        if (!o.hideIcon) {
            const ras = !!o.icon;
            stack.push({ k: 'icon', top: sh, r: 112, slotH: ras ? 300 : 224, box: ras ? 300 : 214 });
            sh += (ras ? 300 : 224) + 12;
        }
        if (o.name) {
            const fit = fitItemTitle(ctx, o.name, leftW - 36, 36, 20, setDisplayFont, 900);
            const lineH = 43;
            stack.push({ k: 'name', top: sh, text: fit.text, size: fit.size, lineH });
            sh += lineH + 4;
        }
        const stackH = Math.max(sh - 4, 0);
        const HnoFoot = Math.max(cursor + 30, stackH + 84, 360);
        L.H = HnoFoot + (L.hasFoot ? 68 : 0);
        L.leftPanel = { x: leftX, y: 28, w: leftW, h: HnoFoot - 56 };
        const stackTop = L.leftPanel.y + Math.max(18, (L.leftPanel.h - stackH) / 2);
        stack.forEach(s => { s.absTop = stackTop + s.top; });
        L.leftStack = { items: stack, cx: leftX + leftW / 2, innerW: leftW - 34 };
        return L;
    }

    function paintItemLandscape(ctx, o, img, L) {
        const acc = itemAccent(o);
        const ink = shade(acc, 0.72);
        const color = o.color || acc;

        if (L.hasLeft) {
            const lp = L.leftPanel;
            const cx = L.leftStack.cx;
            const iconItem = L.leftStack.items.find(x => x.k === 'icon');
            const iconCy = iconItem ? iconItem.absTop + (iconItem.slotH || 224) / 2 : lp.y + lp.h * 0.38;
            paintItemStage(ctx, lp.x, lp.y, lp.w, lp.h, 20, acc, o.bg, cx, iconCy);
            roundRect(ctx, lp.x, lp.y, lp.w, lp.h, 20);
            ctx.strokeStyle = hexA(acc, 0.28);
            ctx.lineWidth = 2;
            ctx.stroke();
            roundRect(ctx, lp.x + 7, lp.y + 7, lp.w - 14, lp.h - 14, 14);
            ctx.strokeStyle = 'rgba(255,255,255,0.70)';
            ctx.lineWidth = 1.1;
            ctx.stroke();

            if (iconItem) {
                const cy = iconItem.absTop + (iconItem.slotH || 224) / 2;
                if (o.icon) drawItemGroundShadow(ctx, cx, cy + (iconItem.slotH ? 140 : 104), iconItem.slotH ? 122 : 96, iconItem.slotH ? 16 : 13, acc);
                else drawItemGroundShadow(ctx, cx, cy + 102, 72, 11, acc);
                drawItemIcon(ctx, o, img, cx, cy, iconItem.box || 214, 196, color, acc);
            }
            L.leftStack.items.forEach(it => {
                const top = it.absTop;
                if (it.k === 'id') drawItemIdPill3(ctx, it.pill, cx - it.pill.w / 2, top, acc);
                else if (it.k === 'name') {
                    setDisplayFont(ctx, it.size, 900);
                    ctx.fillStyle = '#18202a';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'alphabetic';
                    ctx.fillText(it.text, cx, top + Math.round(21 + it.size * 0.34));
                }
            });
            ctx.textAlign = 'left';
            ctx.textBaseline = 'alphabetic';
        }

        const rx = L.rightX, rw = L.rightW;
        const h = L.head;
        if (h) {
            if (h.chips) drawItemChips(ctx, h.chips, rx + h.chips.rows[0].w / 2, h.top, acc);
            if (h.price) drawItemPriceBadge3(ctx, h.price, rx + rw - h.price.w, h.top + Math.max(0, Math.round((h.h - h.price.h) / 2)), acc);
        }
        ctx.fillStyle = hexA(acc, 0.30);
        ctx.fillRect(rx, L.headLineY, rw, 1.5);

        (L.blocks || []).forEach(b => {
            const x = L.boxX, w = L.boxW, top = b.top;
            roundRect(ctx, x, top, w, b.h, 14);
            ctx.fillStyle = 'rgba(255,255,255,0.68)';
            ctx.fill();
            ctx.strokeStyle = hexA(acc, 0.28);
            ctx.lineWidth = 1.4;
            ctx.stroke();

            const bx = x + 12, inner = w - 24;
            const bodyTop = b.bodyTop;
            if (b.type === 'desc') {
                itemBlockHeader(ctx, '说明', bx, top + 10, acc, true);
                const dtypo = b.typo || { font: 21, line: 33, offsets: [], weight: 700, fontCss: BODY_FONT, color: '' };
                applyTypoFont(ctx, dtypo, '#2d3742');
                ctx.textAlign = 'left';
                ctx.textBaseline = 'alphabetic';
                const firstBase = Math.round(dtypo.font * 1.05);
                const offs = dtypo.offsets || [];
                b.lines.forEach((line, i) => drawTextLine(ctx, line, bx, bodyTop + firstBase + (offs[i] != null ? offs[i] : i * dtypo.line), inner, dtypo.font));
            } else if (b.type === 'obtain') {
                itemBlockHeader(ctx, '获取方式', bx, top + 10, acc, true);
                const nums = ['一', '二', '三'];
                b.items.forEach((it, idx) => {
                    const base = bodyTop + it.top + 21;
                    ctx.beginPath();
                    ctx.arc(bx + 14, base - 7, 14, 0, Math.PI * 2);
                    ctx.fillStyle = acc;
                    ctx.fill();
                    setFont(ctx, 16, 900);
                    ctx.fillStyle = itemOnAccent(acc);
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(nums[idx] || '', bx + 14, base - 6);
                    ctx.textAlign = 'left';
                    ctx.textBaseline = 'alphabetic';
                    setFont(ctx, 19, 700);
                    ctx.fillStyle = '#2d3742';
                    it.lines.forEach((line, k) => drawTextLine(ctx, line, bx + 38, base + k * 31, inner - 44, 19));
                });
                if (b.more) {
                    setFont(ctx, 16, 800);
                    ctx.fillStyle = ink;
                    ctx.textAlign = 'left';
                    ctx.fillText('等共 ' + b.more + ' 条，仅列前 3 条', bx + 38, bodyTop + b.moreTop + 16);
                }
            } else if (b.type === 'origin') {
                itemBlockHeader(ctx, '来源', bx, top + 10, acc, true);
                setFont(ctx, 19, 700);
                ctx.fillStyle = '#3a4654';
                ctx.textAlign = 'left';
                ctx.textBaseline = 'alphabetic';
                b.lines.forEach((line, k) => drawTextLine(ctx, line, bx, bodyTop + 22 + k * 31, inner, 19));
            }
        });
    }

    function measureItem(o) {
        const ctx = document.createElement('canvas').getContext('2d');
        const base = { hasFoot: !!o.footRight };
        return o.layout === 'landscape' ? measureItemLandscape(o, ctx, base) : measureItemPortrait(o, ctx, base);
    }

    function paintItem(o, img, L) {
        const H = L.H;
        const S = renderScaleFactor;
        const cv = document.createElement('canvas');
        cv.width = W * S;
        cv.height = H * S;
        const ctx = cv.getContext('2d');
        ctx.scale(S, S);
        const accent = itemAccent(o);

        paintItemPaper(ctx, W, H, accent, o.bg);

        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        if (L.layout === 'landscape') paintItemLandscape(ctx, o, img, L);
        else paintItemPortrait(ctx, o, img, L);
        drawItemFooter(ctx, o, H, accent);
        return cv;
    }

    /* ------------------------------------------------------- 招式卡（variant === 'move'）：横版战术指令卡 */
    function moveCleanText(text) {
        return String(text == null ? '' : text).replace(/\r/g, '').split('\n')
            .map(ln => ln.trim()).filter(Boolean).join('\n');
    }
    function moveFitPower(ctx, text, maxW, maxSize, minSize) {
        let size = maxSize;
        setNumFont(ctx, size, 900);
        while (ctx.measureText(text).width > maxW && size > minSize) {
            size -= 2;
            setNumFont(ctx, size, 900);
        }
        return size;
    }
    function moveChipLayout(ctx, items, maxW, font, h, padX, gapX, gapY) {
        if (!items.length) return null;
        setFont(ctx, font, 800);
        const rows = [];
        let cur = [], curW = 0;
        items.forEach(it => {
            const icon = it.icon || '';
            const iw = icon ? 22 : 0;
            const w = ctx.measureText(it.text).width + iw + padX * 2;
            if (cur.length && curW + gapX + w > maxW) { rows.push({ items: cur, w: curW }); cur = []; curW = 0; }
            cur.push({ text: it.text, kind: it.kind, icon, w });
            curW += (cur.length > 1 ? gapX : 0) + w;
        });
        if (cur.length) rows.push({ items: cur, w: curW });
        return { rows, gapX, gapY, h, font, padX, totalH: rows.length * h + (rows.length - 1) * gapY };
    }
    function drawMoveChips(ctx, c, x, top, accent) {
        const on = itemOnAccent(accent);
        let y = top;
        c.rows.forEach(row => {
            let cx = x;
            row.items.forEach(ch => {
                const solid = ch.kind === 'cat';
                roundRect(ctx, cx, y, ch.w, c.h, c.h / 2);
                ctx.fillStyle = solid ? accent : tint(accent, 0.90);
                ctx.fill();
                ctx.strokeStyle = solid ? shade(accent, 0.78) : hexA(accent, 0.34);
                ctx.lineWidth = 1.3;
                ctx.stroke();
                let tx = cx + c.padX;
                if (ch.icon) {
                    setIconFont(ctx, 15);
                    ctx.fillStyle = solid ? on : shade(accent, 0.68);
                    ctx.textAlign = 'left';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(faGlyph(ch.icon), tx, y + c.h / 2 + 1);
                    tx += 22;
                }
                setFont(ctx, c.font, 800);
                ctx.fillStyle = solid ? on : shade(accent, 0.68);
                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';
                ctx.fillText(ch.text, tx, y + c.h / 2 + 1);
                cx += ch.w + c.gapX;
            });
            y += c.h + c.gapY;
        });
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
    }
    /* 左侧属性色面板上的分类/标签胶囊：用文字反色做半透明底，避免同色糊在一起 */
    function drawMoveLeftChips(ctx, c, x, top, on) {
        let y = top;
        c.rows.forEach(row => {
            let cx = x;
            row.items.forEach(ch => {
                roundRect(ctx, cx, y, ch.w, c.h, c.h / 2);
                ctx.fillStyle = hexA(on, ch.kind === 'cat' ? 0.18 : 0.10);
                ctx.fill();
                ctx.strokeStyle = hexA(on, ch.kind === 'cat' ? 0.30 : 0.20);
                ctx.lineWidth = 1.2;
                ctx.stroke();
                let tx = cx + c.padX;
                if (ch.icon) {
                    setIconFont(ctx, 14);
                    ctx.fillStyle = on;
                    ctx.textAlign = 'left';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(faGlyph(ch.icon), tx, y + c.h / 2 + 1);
                    tx += 22;
                }
                setFont(ctx, c.font, 800);
                ctx.fillStyle = on;
                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';
                ctx.fillText(ch.text, tx, y + c.h / 2 + 1);
                cx += ch.w + c.gapX;
            });
            y += c.h + c.gapY;
        });
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
    }

    /* 招式效果里的能力变化（如「特攻提高 1 级」「速度-1」）拆成高亮胶囊：
       能力名 + 带正负号的数字，和普通正文区别开 */
    const MOVE_STAT_WORDS = '攻击|防御|特攻|特防|速度|命中|闪避|暴击|会心';
    const MOVE_STAT_RE = new RegExp(
        '((?:' + MOVE_STAT_WORDS + ')(?:[、,，](?:' + MOVE_STAT_WORDS + '))*)\\s*(?:各)?\\s*' +
        '(?:(提高|提升|增加|上升|降低|下降|减少)\\s*(\\d+)\\s*级|([+\\-＋－])\\s*(\\d+)\\s*级?)',
        'g'
    );
    const MOVE_H = 480;
    const MOVE_EFFECT_FONT = 24, MOVE_EFFECT_LINE = 40, MOVE_EFFECT_MAX = 8;
    const MOVE_DESC_FONT = 23, MOVE_DESC_LINE = 36, MOVE_DESC_MAX = 4;
    const MOVE_CHIP_PAD = 10, MOVE_CHIP_GAP = 5, MOVE_CHIP_H = 34;
    const MOVE_CLAUSE_END = new Set(['。', '；', '！', '？', '：', '.', ';', '!', '?', '：']);
    /* 固定卡面高度；内容偏长时按比例整体缩小字体与行距，保证不溢出；DIY 可固定某块字号 */
    function moveTypo(k, fixed) {
        const sc = Math.max(0.55, Math.min(1, k));
        const r = n => Math.round(n * sc);
        const typo = {
            scale: sc,
            descFont: r(MOVE_DESC_FONT), descLine: r(MOVE_DESC_LINE),
            effectFont: r(MOVE_EFFECT_FONT), effectLine: r(MOVE_EFFECT_LINE),
            chipPad: Math.max(6, r(MOVE_CHIP_PAD)), chipGap: Math.max(3, r(MOVE_CHIP_GAP)),
            chipH: Math.max(24, r(MOVE_CHIP_H)), chipNameFont: Math.max(14, r(20)), chipNumFont: Math.max(16, r(23))
        };
        if (fixed && fixed.effectFont) {
            const fs = fixed.effectFont;
            const es = fs / MOVE_EFFECT_FONT;
            typo.effectFont = fs;
            typo.effectLine = Math.max(18, Math.round(MOVE_EFFECT_LINE * es));
            typo.chipPad = Math.max(5, Math.round(MOVE_CHIP_PAD * Math.max(0.68, es)));
            typo.chipGap = Math.max(3, Math.round(MOVE_CHIP_GAP * Math.max(0.68, es)));
            typo.chipH = Math.max(22, Math.round(MOVE_CHIP_H * Math.max(0.68, es)));
            typo.chipNameFont = Math.max(12, Math.round(20 * es));
            typo.chipNumFont = Math.max(13, Math.round(23 * es));
        }
        if (fixed && fixed.descFont) {
            typo.descFont = fixed.descFont;
            typo.descLine = Math.max(16, Math.round(MOVE_DESC_LINE * fixed.descFont / MOVE_DESC_FONT));
        }
        return typo;
    }

    function moveSentenceCount(text) {
        let n = 0;
        moveEffectTokens(text).forEach(toks => {
            let open = false;
            toks.forEach(t => {
                if (t.type !== 'text') { open = true; return; }
                Array.from(t.text).forEach(ch => {
                    if (ch.trim()) open = true;
                    if (MOVE_CLAUSE_END.has(ch)) { n++; open = false; }
                });
            });
            if (open) n++;
        });
        return Math.max(1, n);
    }

    function moveEffectTokens(text) {
        const paras = [];
        String(text).split('\n').forEach(raw => {
            const line = raw.trim();
            if (!line) return;
            const toks = [];
            let last = 0, m;
            MOVE_STAT_RE.lastIndex = 0;
            while ((m = MOVE_STAT_RE.exec(line))) {
                if (m.index > last) toks.push({ type: 'text', text: line.slice(last, m.index) });
                const names = m[1].split(/[、,，]/).map(s => s.trim()).filter(Boolean);
                let delta;
                if (m[2]) delta = /降低|下降|减少/.test(m[2]) ? -Number(m[3]) : Number(m[3]);
                else delta = (m[4] === '-' || m[4] === '－') ? -Number(m[5]) : Number(m[5]);
                names.forEach((name, i) => {
                    if (i) toks.push({ type: 'text', text: '、' });
                    toks.push({ type: 'stat', name: name, delta: delta });
                });
                last = m.index + m[0].length;
            }
            if (last < line.length) toks.push({ type: 'text', text: line.slice(last) });
            if (toks.length) paras.push(toks);
        });
        return paras;
    }

    function buildMoveEffectLines(ctx, text, maxW, maxLines, typo) {
        typo = typo || moveTypo(1);
        const efCss = typo.effectFontCss || CLEAN_FONT;
        const efWeight = typo.effectWeight || 700;
        const efGap = typo.effectParaGap || 0;
        const efWrap = typo.effectWrap || 'fill';
        const setEf = fs => { ctx.font = efWeight + ' ' + fs + 'px ' + efCss; };
        const paras = moveEffectTokens(text);
        const lines = [];
        let breakNext = false;
        paras.forEach(toks => {
            const atoms = [];
            toks.forEach(t => {
                if (t.type === 'stat') {
                    const num = (t.delta > 0 ? '+' : '') + t.delta;
                    setCleanFont(ctx, typo.chipNameFont, 800);
                    const nameW = ctx.measureText(t.name).width;
                    setNumFont(ctx, typo.chipNumFont, 900);
                    const numW = ctx.measureText(num).width;
                    atoms.push({
                        kind: 'stat', name: t.name, delta: t.delta, num: num, nameW: nameW, numW: numW,
                        w: typo.chipPad * 2 + nameW + typo.chipGap + numW
                    });
                } else {
                    setEf(typo.effectFont);
                    Array.from(t.text).forEach(ch => {
                        atoms.push({ kind: 'char', ch: ch, w: ctx.measureText(ch).width });
                    });
                }
            });
            /* 先按标点切分句，整句能放下就不劈开；超长句再按字符回退换行 */
            /* 招式效果不按逗号断行：逗号留在句内自然排满，句号/分号等句末标点才分句 */
            const CLAUSE_END = MOVE_CLAUSE_END;
            const clauses = [];
            let clause = [];
            atoms.forEach(a => {
                clause.push(a);
                if (a.kind === 'char' && CLAUSE_END.has(a.ch)) { clauses.push(clause); clause = []; }
            });
            if (clause.length) clauses.push(clause);
            const widthOf = arr => arr.reduce((sum, a) => sum + a.w, 0);
            let cur = [], curW = 0;
            const flush = () => {
                if (cur.length) {
                    if (breakNext && lines.length && efGap) cur.gapBefore = efGap;
                    lines.push(cur);
                    cur = []; curW = 0;
                }
                breakNext = false;
            };
            const pushAtom = a => {
                if (!cur.length && a.kind === 'char' && a.ch === ' ') return;
                if (cur.length && curW + a.w > maxW + 0.5) {
                    if (a.kind === 'char' && LINE_START_BAN.has(a.ch)) { cur.push(a); curW += a.w; return; }
                    const last = cur[cur.length - 1];
                    if (last && last.kind === 'char' && LINE_END_BAN.has(last.ch) && cur.length > 1) {
                        cur.pop();
                        flush();
                        cur = [last];
                        curW = last.w;
                    } else {
                        flush();
                    }
                }
                cur.push(a);
                curW += a.w;
            };
            clauses.forEach(cl => {
                const cw = widthOf(cl);
                if (cw <= maxW + 0.5) {
                    if (cur.length && curW + cw > maxW + 0.5) flush();
                    /* 分句开头的空格在换行后去掉 */
                    cl.forEach((a, i) => {
                        if (i === 0 && !cur.length && a.kind === 'char' && a.ch === ' ') return;
                        cur.push(a); curW += a.w;
                    });
                } else {
                    flush();
                    cl.forEach(pushAtom);
                    flush();
                }
                /* 句末标点强制换行：仅「句号换行」模式需要；满行换行则继续自然排满 */
                const tail = cl[cl.length - 1];
                if (efWrap === 'sentence' && tail && tail.kind === 'char' && MOVE_CLAUSE_END.has(tail.ch)) { flush(); breakNext = true; }
            });
            flush();
            breakNext = true;
        });
        if (!lines.length) return [];
        if (lines.length > maxLines) {
            const out = lines.slice(0, maxLines);
            const orig = out[maxLines - 1];
            const last = orig.slice();
            if (orig.gapBefore) last.gapBefore = orig.gapBefore;
            setEf(typo.effectFont);
            const ellW = ctx.measureText('…').width;
            const widthOf = arr => arr.reduce((s, a) => s + a.w, 0);
            while (last.length > 1 && widthOf(last) + ellW > maxW) last.pop();
            last.push({ kind: 'char', ch: '…', w: ellW });
            out[maxLines - 1] = last;
            return out;
        }
        return lines;
    }

    function drawMoveEffectLines(ctx, lines, x, firstBaseline, accent, typo) {
        typo = typo || moveTypo(1);
        const efCss = typo.effectFontCss || CLEAN_FONT;
        const efWeight = typo.effectWeight || 700;
        const efColor = typo.effectColor || '#273541';
        ctx.textAlign = 'left';
        let yOff = 0;
        lines.forEach((line, li) => {
            if (li > 0) yOff += typo.effectLine + (line.gapBefore || 0);
            const y = firstBaseline + yOff;
            let cx = x;
            line.forEach(a => {
                if (a.kind === 'stat') {
                    /* 能力增减固定配色：提升=绿，降低=红，不随属性色变化 */
                    const pos = a.delta >= 0;
                    const bg = pos ? '#e6f4e9' : '#fae7e2';
                    const border = pos ? 'rgba(52,130,82,0.38)' : 'rgba(170,64,48,0.34)';
                    const ink = pos ? '#2f6b45' : '#8a3a2f';
                    const numInk = pos ? '#1e7a4a' : '#a33022';
                    const top = y - Math.round(typo.effectFont * 0.38) - typo.chipH / 2;
                    roundRect(ctx, cx, top, a.w, typo.chipH, 8);
                    ctx.fillStyle = bg;
                    ctx.fill();
                    ctx.strokeStyle = border;
                    ctx.lineWidth = 1.3;
                    ctx.stroke();
                    ctx.textBaseline = 'middle';
                    setCleanFont(ctx, typo.chipNameFont, 800);
                    ctx.fillStyle = ink;
                    ctx.fillText(a.name, cx + typo.chipPad, top + typo.chipH / 2 + 1);
                    setNumFont(ctx, typo.chipNumFont, 900);
                    ctx.fillStyle = numInk;
                    ctx.fillText(a.num, cx + typo.chipPad + a.nameW + typo.chipGap, top + typo.chipH / 2 + 1);
                    cx += a.w;
                } else {
                    ctx.font = efWeight + ' ' + typo.effectFont + 'px ' + efCss;
                    ctx.fillStyle = efColor;
                    ctx.textBaseline = 'alphabetic';
                    ctx.fillText(a.ch, cx, y);
                    cx += a.w;
                }
            });
        });
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
    }
    /* 属性 + 分类合一的半透明胶囊：放在招式名铭牌上方，轻巧不抢主视觉 */
    const MOVE_META_H = 34, MOVE_META_GAP = 12;
    function drawMoveMetaPill(ctx, items, cx, top, on) {
        if (!items.length) return;
        setCleanFont(ctx, 15, 800);
        const pad = 15, iconSlot = 15, iconGap = 4, sepW = 12;
        const widths = items.map(it => {
            let w = ctx.measureText(it.text).width;
            if (it.icon && faGlyph(it.icon)) w += iconSlot + iconGap;
            return w;
        });
        const inner = widths.reduce((a, b) => a + b, 0) + sepW * (items.length - 1);
        const w = inner + pad * 2;
        const x0 = cx - w / 2;
        roundRect(ctx, x0, top, w, MOVE_META_H, MOVE_META_H / 2);
        ctx.fillStyle = hexA(on, 0.13);
        ctx.fill();
        ctx.strokeStyle = hexA(on, 0.28);
        ctx.lineWidth = 1.2;
        ctx.stroke();
        let x = x0 + pad;
        const cy = top + MOVE_META_H / 2 + 1;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        items.forEach((it, i) => {
            if (it.icon) {
                const glyph = faGlyph(it.icon);
                if (glyph) {
                    setIconFont(ctx, 13);
                    ctx.fillStyle = on;
                    ctx.fillText(glyph, x, cy);
                    x += iconSlot + iconGap;
                }
            }
            setCleanFont(ctx, 15, 800);
            ctx.fillStyle = on;
            ctx.fillText(it.text, x, cy);
            x += ctx.measureText(it.text).width;
            if (i < items.length - 1) {
                ctx.save();
                ctx.globalAlpha = 0.55;
                ctx.fillStyle = on;
                ctx.beginPath();
                ctx.arc(x + sepW / 2, cy, 1.8, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
                x += sepW;
            }
        });
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
    }

    function measureMove(o) {
        const ctx = document.createElement('canvas').getContext('2d');
        const RX = 332, RW = W - 44 - RX;
        const L = { RX, RW, right: W - 44, hasFoot: !!o.footRight, panelTop: 44 };
        /* 左侧：属性+分类胶囊 / 仅名字的招式名铭牌 / 威力；右侧：一整张信息纸（上说明、下效果） */
        L.leftName = null;
        if (o.name) {
            const fit = fitItemTitle(ctx, o.name, 194, 60, 30, setDisplayFont, 900);
            L.leftName = { text: fit.text, size: fit.size };
        }
        const chipItems = [];
        o.tags.forEach(t => chipItems.push({ text: t, kind: 'tag', icon: '' }));
        setFont(ctx, 15, 800);
        L.chips = moveChipLayout(ctx, chipItems, 206, 15, 26, 10, 8, 8);
        L.chipsTop = 28;

        const rawDesc = o.desc ? moveCleanText(o.desc) : '';
        const rawEffect = o.effect ? moveCleanText(o.effect) : '';
        const effAdj = cardTextAdj(o, 'effect');
        const descAdj = cardTextAdj(o, 'desc');
        const effWrap = effAdj.wrap || 'fill';
        const descWrap = descAdj.wrap || 'fill';
        const effFontCss = CARD_FONT_FAMILIES[effAdj.family] || CLEAN_FONT;
        const effWeight = effAdj.weight === 'regular' ? 500 : effAdj.weight === 'bold' ? 800 : 700;
        const effTypoExtra = {
            effectWeight: effWeight,
            effectFontCss: effFontCss,
            effectColor: effAdj.color || '#273541',
            effectParaGap: effAdj.gap >= 0 ? effAdj.gap : 0,
            effectWrap: effWrap
        };
        /* 先预留学习数量 / 来源 / 页脚，剩余高度给信息纸；内容超长时自动降字号 */
        let extraBelow = 0;
        if (o.learnersCount > 0 || o.stoneCount > 0) extraBelow += 50;
        if (o.origin) extraBelow += 32;
        const panelBottomLimit = (L.hasFoot ? MOVE_H - 72 : MOVE_H - 28) - extraBelow;
        const maxPanelH = Math.max(120, panelBottomLimit - L.panelTop);
        /* 句号换行 + 自动字号：从 24 往下找能让每句独占一行的最大字号 */
        let singleFont = 0;
        if (rawEffect && effWrap === 'sentence' && !effAdj.size) {
            const sCount = moveSentenceCount(rawEffect);
            for (let fs = MOVE_EFFECT_FONT; fs >= 12; fs--) {
                const testTypo = Object.assign(moveTypo(1, { effectFont: fs }), effTypoExtra);
                const testLines = buildMoveEffectLines(ctx, rawEffect, RW - 48, 99, testTypo);
                if (testLines.length <= sCount) { singleFont = fs; break; }
            }
            if (!singleFont) singleFont = 12;
        }
        const scales = [1, 0.98, 0.95, 0.92, 0.9, 0.86, 0.82, 0.78, 0.74, 0.7, 0.66, 0.62, 0.58, 0.55];
        let chosen = null;
        for (const k of scales) {
            const typoBase = moveTypo(k, {
                effectFont: singleFont || effAdj.size || 0,
                descFont: descAdj.size || 0
            });
            if (effAdj.line && effAdj.line !== 1) {
                typoBase.effectLine = Math.max(14, Math.round(typoBase.effectLine * effAdj.line));
            }
            Object.assign(typoBase, effTypoExtra);
            const descLay = rawDesc ? cardBlockLayout(ctx, rawDesc, RW - 44, descAdj, {
                font: typoBase.descFont, line: typoBase.descLine, minFont: 12, wrap: descWrap, maxLines: MOVE_DESC_MAX,
                weight: 500, family: CLEAN_FONT
            }) : { font: typoBase.descFont, line: typoBase.descLine, lines: [], offsets: [], height: 0, weight: 500, fontCss: CLEAN_FONT, color: '' };
            const typo = Object.assign({}, typoBase, {
                descFont: descLay.font, descLine: descLay.line,
                descWeight: descLay.weight, descFontCss: descLay.fontCss, descColor: descLay.color
            });
            const descLines = descLay.lines;
            const effectLines = rawEffect ? buildMoveEffectLines(ctx, rawEffect, RW - 48, effAdj.size ? 99 : MOVE_EFFECT_MAX, typo) : [];
            const effectGaps = effectLines.reduce((s, l) => s + (l.gapBefore || 0), 0);
            const hasPanel = !!(descLines.length || effectLines.length);
            let cursor = L.panelTop + 22;
            let descLabelTop = 0, descTextTop = 0, dividerY = 0, effectPillTop = 0, effectFirstBaseline = 0;
            if (descLines.length) {
                descLabelTop = cursor;
                cursor += 24 + 12;
                descTextTop = cursor;
                cursor += descLay.height;
                if (effectLines.length) { dividerY = cursor + 15; cursor = dividerY + 1 + 15; }
                else cursor += 2;
            }
            if (effectLines.length) {
                if (!descLines.length) cursor = L.panelTop + 22;
                effectPillTop = cursor;
                cursor += 28 + 12;
                effectFirstBaseline = cursor + 28;
                cursor += 28 + typo.effectLine * (effectLines.length - 1) + effectGaps + 18;
            }
            const panelH = hasPanel ? Math.max(0, cursor + 22 - L.panelTop) : 0;
            const cand = { typo, descLay, descLines, effectLines, hasPanel, panelH, descLabelTop, descTextTop, dividerY, effectPillTop, effectFirstBaseline };
            if (!chosen) chosen = cand;
            if (panelH <= maxPanelH) { chosen = cand; break; }
            if (chosen && panelH < chosen.panelH) chosen = cand;
        }
        const t = chosen;
        L.typo = t.typo;
        const descLines = t.descLines, effectLines = t.effectLines, panelH = t.panelH;
        const hasPanel = t.hasPanel;
        /* 字号调大导致内容超高时，卡片同步加高而不裁切文字 */
        let H = MOVE_H;
        const needH = hasPanel ? L.panelTop + panelH + extraBelow + (L.hasFoot ? 72 : 28) : 0;
        if (needH > H) H = needH;
        L.H = H;
        /* 短内容时信息纸在右侧可用高度内垂直居中，避免卡片下方出现一大块突兀留白 */
        let panelDelta = 0;
        if (hasPanel && extraBelow === 0) panelDelta = Math.max(0, Math.round((panelBottomLimit - L.panelTop - panelH) / 2));
        L.panel = hasPanel ? {
            x: RX, top: L.panelTop + panelDelta, w: RW, h: panelH,
            descOn: descLines.length > 0,
            descLabelTop: t.descLabelTop + panelDelta, descTextTop: t.descTextTop + panelDelta,
            descLines, descTypo: t.descLay, dividerY: t.dividerY + panelDelta,
            effectPillTop: t.effectPillTop + panelDelta, effectFirstBaseline: t.effectFirstBaseline + panelDelta, effectLines
        } : null;

        cursor = (L.panel ? L.panel.top : L.panelTop) + panelH;
        L.learners = null;
        if (o.learnersCount > 0 || o.stoneCount > 0) {
            cursor += 12;
            let parts = [];
            if (o.learnersCount > 0) parts.push('可学精灵 ' + o.learnersCount + ' 只');
            if (o.stoneCount > 0) parts.push('招式石学习 ' + o.stoneCount + ' 只');
            setFont(ctx, 17, 800);
            L.learners = { text: parts.join('　·　'), top: cursor, h: 30 };
            cursor += 30 + 8;
        }
        L.origin = null;
        if (o.origin) {
            setFont(ctx, 16, 700);
            const lines = fitLines(ctx, '来源：' + o.origin.replace(/\s+/g, ' '), RW, 1);
            L.origin = { text: lines[0] || '', top: cursor, h: 26 };
            cursor += 26 + 6;
        }
        L.contentEnd = cursor;
        return L;
    }
    function paintMoveFrame(ctx, W, H, o) {
        const acc = o.accent;
        const bg = o.bg || 'ray';
        roundRect(ctx, 0, 0, W, H, 28);
        if (bg === 'ray') {
            /* 招式卡用属性色浅底代替原来的深黑底，让右侧纸面四周的一圈随属性换色 */
            const g = ctx.createLinearGradient(0, 0, W, H);
            g.addColorStop(0, tint(acc, 0.22));
            g.addColorStop(0.55, tint(acc, 0.40));
            g.addColorStop(1, tint(acc, 0.58));
            ctx.fillStyle = g;
        } else if (bg === 'gradient') {
            const g = ctx.createLinearGradient(0, 0, W, H);
            g.addColorStop(0, tint(acc, 0.80));
            g.addColorStop(1, tint(acc, 0.92));
            ctx.fillStyle = g;
        } else {
            ctx.fillStyle = '#fbf7ee';
        }
        ctx.fill();

        /* 右侧象牙纸面：信息区 */
        ctx.save();
        ctx.shadowColor = bg === 'ray' ? 'rgba(24,32,42,0.18)' : 'rgba(24,32,42,0.10)';
        ctx.shadowBlur = bg === 'ray' ? 14 : 8;
        ctx.shadowOffsetY = bg === 'ray' ? 4 : 2;
        roundRect(ctx, 264, 22, W - 264 - 22, H - 44, 22);
        ctx.fillStyle = bg === 'plain' ? '#fffdf8' : (bg === 'gradient' ? 'rgba(255,255,255,0.88)' : '#fffdf7');
        ctx.fill();
        ctx.restore();
        roundRect(ctx, 264, 22, W - 264 - 22, H - 44, 22);
        ctx.strokeStyle = hexA(acc, 0.24);
        ctx.lineWidth = 1.5;
        ctx.stroke();

        /* 左侧属性色斜切面板 */
        ctx.save();
        roundRect(ctx, 0, 0, W, H, 28);
        ctx.clip();
        const lg = ctx.createLinearGradient(0, 0, 260, H);
        lg.addColorStop(0, acc);
        lg.addColorStop(1, shade(acc, 0.70));
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(304, 0);
        ctx.lineTo(256, H);
        ctx.lineTo(0, H);
        ctx.closePath();
        ctx.fillStyle = lg;
        ctx.fill();

        /* 一道很淡的斜向高光 */
        ctx.beginPath();
        ctx.moveTo(0, H * 0.68);
        ctx.lineTo(304, 0);
        ctx.lineTo(304, H * 0.17);
        ctx.lineTo(0, H * 0.86);
        ctx.closePath();
        ctx.fillStyle = 'rgba(255,255,255,0.10)';
        ctx.fill();

        /* 属性图标大水印 */
        if (o.type) {
            const glyph = faGlyph(typeIconClass(o.type));
            if (glyph) {
                setIconFont(ctx, 230);
                const on = itemOnAccent(acc);
                ctx.fillStyle = hexA(on, 0.09);
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(glyph, 132, H * 0.57);
            }
        }
        ctx.restore();

        /* 外框线 */
        roundRect(ctx, 1.5, 1.5, W - 3, H - 3, 27);
        ctx.strokeStyle = hexA(acc, bg === 'ray' ? 0.60 : 0.48);
        ctx.lineWidth = 3;
        ctx.stroke();
    }
    function paintMove(o, L) {
        const H = L.H;
        const acc = o.accent;
        const on = itemOnAccent(acc);
        const S = renderScaleFactor;
        const cv = document.createElement('canvas');
        cv.width = W * S;
        cv.height = H * S;
        const c = cv.getContext('2d');
        c.scale(S, S);
        paintMoveFrame(c, W, H, o);
        c.textAlign = 'left';
        c.textBaseline = 'alphabetic';

        /* 左侧：标签 / 属性·分类胶囊 + 招式名铭牌（仅名字） / 威力 */
        if (L.chips) drawMoveLeftChips(c, L.chips, 22, L.chipsTop, on);
        const powerLabelY = H - 176;
        const powerCenterY = H - 118;
        const metaItems = [];
        if (o.type) metaItems.push({ icon: typeIconClass(o.type), text: o.type + '系' });
        if (o.category) metaItems.push({ icon: moveCategoryIcon(o.category), text: o.category });
        const hasMeta = metaItems.length > 0;
        let metaTop = 0;
        if (L.leftName) {
            const chipsBottom = L.chips ? (L.chipsTop + L.chips.totalH) : 14;
            const plateW = 224, plateX = 18;
            const nameH = Math.round(L.leftName.size * 0.96);
            const plateH = 24 + nameH + 24;
            const minY = chipsBottom + (hasMeta ? MOVE_META_H + MOVE_META_GAP : 0) + plateH / 2 + 14;
            const nameY = Math.max(minY, Math.min(H * 0.40, powerLabelY - plateH / 2 - 30));
            const plateTop = nameY - plateH / 2;
            metaTop = plateTop - MOVE_META_GAP - MOVE_META_H;
            c.save();
            c.shadowColor = 'rgba(0,0,0,0.18)';
            c.shadowBlur = 10;
            c.shadowOffsetY = 4;
            roundRect(c, plateX, plateTop, plateW, plateH, 18);
            c.fillStyle = '#fffaf0';
            c.fill();
            c.restore();
            roundRect(c, plateX, plateTop, plateW, plateH, 18);
            c.strokeStyle = hexA(on, 0.26);
            c.lineWidth = 1.4;
            c.stroke();
            setDisplayFont(c, L.leftName.size, 900);
            c.fillStyle = '#18202a';
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            const nameCenterY = plateTop + 24 + nameH / 2;
            c.fillText(L.leftName.text, plateX + plateW / 2, nameCenterY + 1);
        } else if (hasMeta) {
            metaTop = 28;
        }
        if (hasMeta) drawMoveMetaPill(c, metaItems, 130, metaTop, on);
        if (o.power !== '') {
            const isStatus = o.category === '变化';
            /* 威力标签加一枚底胶囊，提高在属性底色上的辨识度 */
            roundRect(c, 130 - 39, powerLabelY - 15, 78, 30, 15);
            c.fillStyle = hexA(on, 0.14);
            c.fill();
            c.strokeStyle = hexA(on, 0.26);
            c.lineWidth = 1.2;
            c.stroke();
            setFont(c, 17, 900);
            c.fillStyle = on;
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            c.fillText('威力', 130, powerLabelY + 1);
            c.fillStyle = on;
            if (isStatus) {
                setDisplayFont(c, 58, 900);
                c.fillText('—', 130, powerCenterY + 4);
            } else {
                const size = moveFitPower(c, o.power, 190, 84, 40);
                setNumFont(c, size, 900);
                c.fillText(o.power, 130, powerCenterY + 6);
            }
        }
        if (o.cost !== '') {
            const cw = 128, ch = 34, cx0 = 130 - cw / 2, cy0 = H - 56;
            roundRect(c, cx0, cy0, cw, ch, 17);
            c.fillStyle = hexA(on, 0.14);
            c.fill();
            c.strokeStyle = hexA(on, 0.24);
            c.lineWidth = 1.2;
            c.stroke();
            setFont(c, 15, 800);
            c.fillStyle = hexA(on, 0.84);
            c.textAlign = 'left';
            c.textBaseline = 'middle';
            c.fillText('耗能', cx0 + 16, cy0 + ch / 2 + 1);
            setNumFont(c, 23, 900);
            c.fillStyle = on;
            c.textAlign = 'right';
            c.fillText(o.cost, cx0 + cw - 16, cy0 + ch / 2);
        }
        c.textAlign = 'left';

        /* 右侧：招式说明（上） / 招式效果（下） / 学习数量 / 来源 */
        const rx = L.RX;
        const ink = shade(acc, 0.62);
        if (L.panel) {
            const p = L.panel, px = p.x, py = p.top, pw = p.w, ph = p.h;
            const pg = c.createLinearGradient(px, py, px + pw, py + ph);
            pg.addColorStop(0, '#fffefa');
            pg.addColorStop(1, tint(acc, 0.955));
            roundRect(c, px, py, pw, ph, 20);
            c.fillStyle = pg;
            c.fill();
            c.strokeStyle = hexA(acc, 0.20);
            c.lineWidth = 1.4;
            c.stroke();
            if (p.descOn) {
                /* 上方：招式说明（编辑式小标题 + 轻正文） */
                roundRect(c, px + 22, p.descLabelTop + 11, 16, 2.5, 1.25);
                c.fillStyle = hexA(acc, 0.85);
                c.fill();
                setCleanFont(c, 16, 800);
                c.fillStyle = shade(acc, 0.60);
                c.textAlign = 'left';
                c.textBaseline = 'middle';
                c.fillText('招式说明', px + 46, p.descLabelTop + 13);
                const dtypo = p.descTypo || L.typo;
                applyTypoFont(c, dtypo, '#3f4a57');
                c.textBaseline = 'alphabetic';
                const descLeading = Math.max(16, Math.round(dtypo.font * 1.17));
                const descOffs = dtypo.offsets || [];
                p.descLines.forEach((ln, i) => drawTextLine(c, ln, px + 22, p.descTextTop + descLeading + (descOffs[i] != null ? descOffs[i] : i * dtypo.line), pw - 44, dtypo.font));
            }
            if (p.dividerY) {
                const dg = c.createLinearGradient(px + 22, 0, px + pw - 22, 0);
                dg.addColorStop(0, hexA(acc, 0.06));
                dg.addColorStop(0.18, hexA(acc, 0.34));
                dg.addColorStop(0.82, hexA(acc, 0.34));
                dg.addColorStop(1, hexA(acc, 0.06));
                c.strokeStyle = dg;
                c.lineWidth = 1;
                c.beginPath();
                c.moveTo(px + 22, p.dividerY);
                c.lineTo(px + pw - 22, p.dividerY);
                c.stroke();
            }
            if (p.effectLines.length) {
                /* 下方：招式效果（实色标签 + 加粗规则正文） */
                const et = '招式效果';
                setCleanFont(c, 16, 800);
                const ew = c.measureText(et).width + 24;
                roundRect(c, px + 22, p.effectPillTop, ew, 28, 14);
                c.fillStyle = acc;
                c.fill();
                c.fillStyle = on;
                c.textAlign = 'left';
                c.textBaseline = 'middle';
                c.fillText(et, px + 34, p.effectPillTop + 15);
                drawMoveEffectLines(c, p.effectLines, px + 22, p.effectFirstBaseline, acc, L.typo);
            }
        }
        if (L.learners) {
            const t = L.learners.text;
            setFont(c, 17, 800);
            const tw = c.measureText(t).width + 28;
            roundRect(c, rx, L.learners.top, tw, 30, 15);
            c.fillStyle = tint(acc, 0.90);
            c.fill();
            c.strokeStyle = hexA(acc, 0.28);
            c.lineWidth = 1.2;
            c.stroke();
            c.fillStyle = ink;
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            c.fillText(t, rx + tw / 2, L.learners.top + 16);
            c.textAlign = 'left';
        }
        if (L.origin) {
            setFont(c, 16, 700);
            c.fillStyle = '#718096';
            c.textAlign = 'left';
            c.textBaseline = 'middle';
            c.fillText(L.origin.text, rx + 2, L.origin.top + 13);
        }

        /* 页脚：右侧纸面内的 VOWMON WIKI */
        if (L.hasFoot) {
            const fy = H - 58;
            c.strokeStyle = hexA(acc, 0.36);
            c.lineWidth = 1.4;
            c.setLineDash([5, 6]);
            c.beginPath();
            c.moveTo(rx, fy);
            c.lineTo(L.right, fy);
            c.stroke();
            c.setLineDash([]);
            setFont(c, 18, 800);
            c.fillStyle = shade(acc, 0.78);
            c.textAlign = 'right';
            c.textBaseline = 'alphabetic';
            c.fillText(String(o.footRight), L.right, H - 30);
            c.textAlign = 'left';
        }
        return cv;
    }

    /* ======================================================= 天禀卡（variant: 'trait'）
       固定 780×380 横版典藏卡：左侧属性色面板（属性徽记 + 名称），
       右侧象牙信息纸（上：天禀效果；下：天禀描述/来源），底部 VOWMON WIKI 页脚。 */
    const TRAIT_H = 380;
    /* 天禀效果分句排版：按句号/问号/叹号拆成独立段落，每句自己换行；
       句内优先在逗号等停顿处折行，避免「上一句尾巴 + 下一句开头」挤在同一行。 */
    function traitEffectSentences(text) {
        const out = [];
        String(text == null ? '' : text).replace(/\r/g, '').split('\n').forEach(rawLine => {
            const line = rawLine.trim();
            if (!line) return;
            const parts = line.match(/[^。！？!?]+[。！？!?]+[”’」』】）)]*|[^。！？!?]+$/g) || [line];
            parts.forEach(p => { const s = p.trim(); if (s) out.push(s); });
        });
        return out;
    }
    function traitEffectBlocks(ctx, text, maxW, maxPerBlock, maxTotalLines) {
        const blocks = [];
        traitEffectSentences(text).forEach(sentence => {
            const lines = fitLinesBalanced(ctx, sentence, maxW, maxPerBlock).filter(l => l && l.length);
            if (lines.length) blocks.push(lines);
        });
        if (!blocks.length) return [];
        let count = 0, trimmed = false;
        const out = [];
        for (const block of blocks) {
            if (count >= maxTotalLines) { trimmed = true; break; }
            let lines = block;
            if (count + lines.length > maxTotalLines) {
                lines = lines.slice(0, maxTotalLines - count);
                trimmed = true;
            }
            if (lines.length) { out.push(lines.slice()); count += lines.length; }
            if (trimmed) break;
        }
        if (trimmed && out.length) {
            const lastBlock = out[out.length - 1];
            const lastLine = lastBlock[lastBlock.length - 1] || '';
            const chars = Array.from(lastLine);
            while (chars.length > 1 && ctx.measureText(chars.join('') + '…').width > maxW) chars.pop();
            lastBlock[lastBlock.length - 1] = chars.join('') + '…';
        }
        return out;
    }

    function measureTrait(o) {
        const ctx = document.createElement('canvas').getContext('2d');
        const RX = 270, RW = 480, right = W - 30, footY = TRAIT_H - 56;
        const L = { RX, RW, right, footY, panelTop: 24, H: TRAIT_H };
        L.nameFit = null;
        if (o.name) {
            const MAXW = 188;
            const fit = fitItemTitle(ctx, o.name, MAXW, 48, 24, setDisplayFont, 900);
            const fullName = String(o.name).trim();
            /* 单行放不下（约 8 字以上）：改为上下两行，字号从 34 逐级缩到 24，尽量保持两行均衡且不拆标点开头 */
            if (fit.text && fit.text.slice(-1) === '…' && fullName.length > 1) {
                const chars = Array.from(fullName);
                const badStart = /^[，。、；：！？）》」』】〉”’…·\s]/;
                let twoLines = null, twoSize = 34;
                const pickSplit = (size) => {
                    setDisplayFont(ctx, size, 900);
                    let best = null;
                    for (let i = 1; i < chars.length; i++) {
                        const a = chars.slice(0, i).join('');
                        const b = chars.slice(i).join('');
                        if (badStart.test(b)) continue;
                        if (ctx.measureText(a).width > MAXW || ctx.measureText(b).width > MAXW) continue;
                        const diff = Math.abs(a.length - b.length);
                        if (!best || diff < best.diff) best = { lines: [a, b], diff: diff };
                    }
                    return best ? best.lines : null;
                };
                for (let sz = 34; sz >= 24; sz -= 2) {
                    const lines = pickSplit(sz);
                    if (lines) { twoLines = lines; twoSize = sz; break; }
                }
                if (!twoLines) {
                    /* 超长名字：第一行尽量放满，第二行截断加省略号，仍保持两行显示 */
                    const sz = 24;
                    setDisplayFont(ctx, sz, 900);
                    let i = 0;
                    while (i < chars.length && ctx.measureText(chars.slice(0, i + 1).join('')).width <= MAXW) i++;
                    i = Math.max(1, Math.min(i, chars.length - 1));
                    const first = chars.slice(0, i).join('');
                    let rest = chars.slice(i);
                    let second = rest.join('');
                    if (ctx.measureText(second).width > MAXW) {
                        while (rest.length > 1) {
                            rest.pop();
                            const test = rest.join('') + '…';
                            if (ctx.measureText(test).width <= MAXW) { second = test; break; }
                        }
                    }
                    twoLines = [first, second];
                    twoSize = sz;
                }
                L.nameFit = { text: fullName, lines: twoLines, size: twoSize, twoLine: true };
            } else {
                L.nameFit = { text: fit.text, lines: [fit.text], size: fit.size, twoLine: false };
            }
        }
        const rawEffect = o.effect ? moveCleanText(o.effect) : '';
        const rawDesc = o.desc ? moveCleanText(o.desc) : '';
        const rawOrigin = o.origin ? ('来源：' + o.origin.replace(/\s+/g, ' ')) : '';
        const innerW = RW - 52;
        const zoneTop = 24;
        const effAdj = cardTextAdj(o, 'effect');
        const descAdj = cardTextAdj(o, 'desc');
        const effWrap = effAdj.wrap || 'sentence';
        const descWrap = descAdj.wrap || 'fill';
        const effLay = rawEffect ? cardBlockLayout(ctx, rawEffect, innerW, effAdj, {
            font: 24, line: 32, minFont: 12, wrap: effWrap, maxLines: 5,
            weight: 700, family: CLEAN_FONT, paraGapRatio: 0.12
        }) : { font: 24, line: 32, blocks: [], lines: [], offsets: [], height: 0, paraGap: 0, weight: 700, fontCss: CLEAN_FONT, color: '' };
        const descBase = (rawEffect && !effAdj.size && effLay.font < 24 && !descAdj.size)
            ? Math.max(13, Math.round(21 * effLay.font / 24)) : 21;
        const descBaseLine = Math.max(18, Math.round(30 * descBase / 21));
        const descLay = rawDesc ? cardBlockLayout(ctx, rawDesc, innerW, descAdj, {
            font: descBase, line: descBaseLine, minFont: 12, wrap: descWrap, maxLines: 3,
            weight: 500, family: CLEAN_FONT
        }) : { font: descBase, line: descBaseLine, blocks: [], lines: [], offsets: [], height: 0, weight: 500, fontCss: CLEAN_FONT, color: '' };
        const typo = {
            scale: effLay.font / 24,
            effectFont: effLay.font, effectLine: effLay.line,
            effectWeight: effLay.weight, effectFontCss: effLay.fontCss, effectColor: effLay.color,
            descFont: descLay.font, descLine: descLay.line, descOffsets: descLay.offsets,
            descWeight: descLay.weight, descFontCss: descLay.fontCss, descColor: descLay.color
        };
        const effectBlocks = effLay.blocks;
        const effectLines = effLay.lines;
        const effectLineCount = effectLines.length;
        const effectParaGap = effLay.paraGap;
        const descLines = descLay.lines;
        setFont(ctx, 14, 600);
        const originLines = rawOrigin ? fitLines(ctx, rawOrigin, innerW, 1) : [];
        let cursor = 18;
        let effectLabelTop = 0, effectTextTop = 0, dividerY = 0, descLabelTop = 0, descTextTop = 0, originTop = 0;
        if (effectLines.length) {
            effectLabelTop = cursor;
            cursor += 28 + 12;
            effectTextTop = cursor;
            cursor += effLay.height;
        }
        if (descLines.length) {
            if (effectLines.length) { dividerY = cursor + 10; cursor = dividerY + 12; }
            descLabelTop = cursor;
            cursor += 20 + 8;
            descTextTop = cursor;
            cursor += descLay.height;
        }
        if (originLines.length) {
            if (effectLines.length || descLines.length) cursor += 10;
            originTop = cursor;
            cursor += 20;
        }
        const panelH = cursor + 18;
        /* 字号调大导致纸面超高时同步加高卡片，避免压到页脚 */
        const FOOT_H = 56;
        const H = Math.max(TRAIT_H, panelH + zoneTop + 14 + FOOT_H);
        const footerY = H - FOOT_H;
        const zoneBottom = footerY - 14;
        const panelTop = zoneTop + Math.max(0, Math.round((zoneBottom - zoneTop - panelH) / 2));
        L.H = H;
        L.footY = footerY;
        const chosen = {
            typo, effectLines, effectBlocks, effectParaGap, descLines, originLines, panelH, panelTop,
            effectLabelTop: panelTop + effectLabelTop, effectTextTop: panelTop + effectTextTop,
            dividerY: dividerY ? panelTop + dividerY : 0,
            descLabelTop: panelTop + descLabelTop, descTextTop: panelTop + descTextTop,
            originTop: originTop ? panelTop + originTop : 0
        };
        const hasPanel = !!(chosen.effectLines.length || chosen.descLines.length || chosen.originLines.length);
        L.typo = chosen.typo;
        L.panel = hasPanel ? Object.assign({ x: RX, w: RW, h: chosen.panelH }, chosen) : null;
        return L;
    }

    function paintTraitFrame(ctx, W, H, o) {
        const acc = o.accent, bg = o.bg || 'paper';
        roundRect(ctx, 0, 0, W, H, 28);
        let bgGrad;
        if (bg === 'deep') {
            bgGrad = ctx.createLinearGradient(0, 0, W, H);
            bgGrad.addColorStop(0, '#222c38'); bgGrad.addColorStop(1, '#121922');
        } else if (bg === 'gradient') {
            bgGrad = ctx.createLinearGradient(0, 0, W, H);
            bgGrad.addColorStop(0, tint(acc, 0.84)); bgGrad.addColorStop(1, tint(acc, 0.94));
        } else {
            bgGrad = ctx.createLinearGradient(0, 0, W, H);
            bgGrad.addColorStop(0, '#fbf6ea'); bgGrad.addColorStop(1, '#efe3cd');
        }
        ctx.fillStyle = bgGrad;
        ctx.fill();

        ctx.save();
        roundRect(ctx, 0, 0, W, H, 28);
        ctx.clip();
        if (bg === 'paper') {
            /* 右侧淡属性晕染与细圈纹，增加典藏纸面的层次 */
            let rg = ctx.createRadialGradient(W - 40, 36, 0, W - 40, 36, 210);
            rg.addColorStop(0, hexA(acc, 0.16)); rg.addColorStop(1, hexA(acc, 0));
            ctx.fillStyle = rg; ctx.fillRect(252, 0, W - 252, H);
            ctx.strokeStyle = hexA(acc, 0.10); ctx.lineWidth = 1.5;
            [118, 164, 210].forEach(r => { ctx.beginPath(); ctx.arc(W - 6, H + 8, r, 0, Math.PI * 2); ctx.stroke(); });
        }
        /* 左侧深属性色面板：保留醒目的属性色块，与右侧暖纸形成对比 */
        const lg = ctx.createLinearGradient(0, 0, 252, H);
        lg.addColorStop(0, shade(acc, 0.64)); lg.addColorStop(0.54, shade(acc, 0.54)); lg.addColorStop(1, shade(acc, 0.42));
        ctx.fillStyle = lg;
        ctx.fillRect(0, 0, 252, H);
        /* 左上柔光提亮，避免整块死板 */
        const hl = ctx.createRadialGradient(48, 18, 0, 48, 18, 240);
        hl.addColorStop(0, 'rgba(255,255,255,0.16)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = hl; ctx.fillRect(0, 0, 252, H);
        /* 面板内的细同心圆装饰 */
        const on = '#fffdf8';
        ctx.strokeStyle = hexA(on, 0.08); ctx.lineWidth = 1.5;
        [118, 154, 190].forEach(r => { ctx.beginPath(); ctx.arc(126, 190, r, 0, Math.PI * 2); ctx.stroke(); });
        ctx.beginPath(); ctx.arc(240, H - 12, 86, 0, Math.PI * 2); ctx.fillStyle = hexA(on, 0.05); ctx.fill();
        ctx.restore();

        roundRect(ctx, 1.5, 1.5, W - 3, H - 3, 27);
        ctx.strokeStyle = hexA(acc, bg === 'deep' ? 0.55 : 0.46);
        ctx.lineWidth = 3;
        ctx.stroke();
    }

    /* 精灵头像锚点：独立数据文件 /data/game/sprite-heads.json 的 heads 表，
       形如 { "100": { "cx": 0.31, "cy": 0.52, "s": 0.37 } }（原图宽高归一化），
       只用于头部不在默认裁剪区的中轴/顶部的少数精灵；未登记精灵继续走原自动裁剪。
       加载失败时静默回退自动裁剪，不影响出卡。 */
    let traitHeadFocusCache = null;
    let traitHeadFocusPromise = null;
    function loadTraitHeadFocus() {
        if (traitHeadFocusCache) return Promise.resolve(traitHeadFocusCache);
        if (traitHeadFocusPromise) return traitHeadFocusPromise;
        traitHeadFocusPromise = (async () => {
            let bases = [];
            try {
                if (window.VowmonData && typeof window.VowmonData.bases === 'function') bases = window.VowmonData.bases() || [];
            } catch (e) { bases = []; }
            if (!bases.length) bases = [(location.origin || '') + '/data'];
            for (const rawBase of bases) {
                try {
                    const base = String(rawBase || '').replace(/\/+$/, '');
                    if (!base) continue;
                    const res = await fetch(base + '/game/sprite-heads.json', { cache: 'no-cache' });
                    if (!res.ok) continue;
                    const data = await res.json();
                    if (data && data.heads && typeof data.heads === 'object' && !Array.isArray(data.heads)) {
                        traitHeadFocusCache = data.heads;
                        return traitHeadFocusCache;
                    }
                } catch (e) { /* 试下一个数据源 */ }
            }
            traitHeadFocusCache = {};
            return traitHeadFocusCache;
        })();
        return traitHeadFocusPromise;
    }

    function getTraitHeadFocus(id) {
        if (!traitHeadFocusCache || !Object.prototype.hasOwnProperty.call(traitHeadFocusCache, id)) return null;
        const f = traitHeadFocusCache[id];
        if (!f || typeof f !== 'object') return null;
        const tune = {};
        if (f.cx !== undefined || f.cy !== undefined || f.s !== undefined) {
            const cx = Number(f.cx), cy = Number(f.cy), s = Number(f.s);
            if (!isFinite(cx) || !isFinite(cy) || !isFinite(s) || s <= 0 || s > 1 || cx < 0 || cx > 1 || cy < 0 || cy > 1) return null;
            tune.cx = cx; tune.cy = cy; tune.s = s;
        }
        if (f.rot !== undefined) {
            const rot = Number(f.rot);
            if (!isFinite(rot)) return null;
            tune.rot = Math.max(-180, Math.min(180, rot));
        }
        return Object.keys(tune).length ? tune : null;
    }

    function paintTrait(o, L, spriteImg) {
        const H = L.H, W0 = W;
        const acc = o.accent;
        const on = itemOnAccent(acc);
        const ink = '#fffdf8';
        const primary = o.types[0] || null;
        const primaryColor = (primary && primary.color) || acc;
        const primaryGlyph = primary ? faGlyph(primary.icon || typeIconClass(primary.name)) : '';
        const S = renderScaleFactor;
        const cv = document.createElement('canvas');
        cv.width = W0 * S; cv.height = H * S;
        const c = cv.getContext('2d');
        c.scale(S, S);
        paintTraitFrame(c, W0, H, o);
        c.textAlign = 'left'; c.textBaseline = 'alphabetic';

        /* —— 左侧徽章区：默认只留「天禀」+ 名称；属性图标开启时才追加小徽章行 —— */
        const lx = 126;
        const showTypes = !!o.showTraitTypes && o.types.length > 0;
        const eyebrowY = showTypes ? 116 : 142;
        const titleY = showTypes ? 186 : 208;
        c.textAlign = 'center'; c.textBaseline = 'middle';
        /* 天禀 eyebrow：两侧细线 + 居中文字 */
        setCleanFont(c, 14, 800);
        const eyebrowW = c.measureText('天禀').width;
        c.strokeStyle = hexA(ink, 0.38); c.lineWidth = 1.2;
        c.beginPath(); c.moveTo(lx - 48, eyebrowY); c.lineTo(lx - eyebrowW / 2 - 10, eyebrowY); c.stroke();
        c.beginPath(); c.moveTo(lx + eyebrowW / 2 + 10, eyebrowY); c.lineTo(lx + 48, eyebrowY); c.stroke();
        c.fillStyle = hexA(ink, 0.94);
        c.fillText('天禀', lx, eyebrowY);

        /* 名称：和招式卡同款的象牙铭牌底，深色字居中 */
        if (L.nameFit) {
            /* 铭牌高度固定为最大字号时的尺寸；长名字只缩字号，不改变铭牌大小 */
            const plateW = Math.min(220, 252 - 36);
            const plateX = lx - plateW / 2;
            const plateH = 90;
            const plateTop = titleY - plateH / 2;
            c.save();
            c.shadowColor = 'rgba(8,16,12,0.22)';
            c.shadowBlur = 10;
            c.shadowOffsetY = 4;
            roundRect(c, plateX, plateTop, plateW, plateH, 18);
            c.fillStyle = '#fffaf0';
            c.fill();
            c.restore();
            roundRect(c, plateX, plateTop, plateW, plateH, 18);
            c.strokeStyle = hexA(ink, 0.32);
            c.lineWidth = 1.4;
            c.stroke();
            setDisplayFont(c, L.nameFit.size, 900);
            c.fillStyle = '#18202a';
            c.textAlign = 'center'; c.textBaseline = 'middle';
            if (L.nameFit.twoLine && L.nameFit.lines && L.nameFit.lines.length === 2) {
                const lh = Math.round(L.nameFit.size * 1.08);
                const cy = plateTop + plateH / 2 + 1;
                c.fillText(L.nameFit.lines[0], lx, cy - lh / 2);
                c.fillText(L.nameFit.lines[1], lx, cy + lh / 2);
            } else {
                c.fillText(L.nameFit.text, lx, plateTop + plateH / 2 + 1);
            }
        }

        /* 属性图标：可选辅助信息，默认关闭 */
        if (showTypes) {
            const n = o.types.length, d = 38, gap = 10;
            const total = n * d + (n - 1) * gap;
            let bx = lx - total / 2 + d / 2;
            const by = 248;
            o.types.forEach(t => {
                c.save();
                c.shadowColor = 'rgba(8,18,14,0.22)'; c.shadowBlur = 7; c.shadowOffsetY = 2;
                c.beginPath(); c.arc(bx, by, d / 2, 0, Math.PI * 2);
                c.fillStyle = t.color || '#7b8794'; c.fill();
                c.restore();
                c.beginPath(); c.arc(bx, by, d / 2, 0, Math.PI * 2);
                c.strokeStyle = 'rgba(255,253,248,0.82)'; c.lineWidth = 2; c.stroke();
                const g = faGlyph(t.icon || typeIconClass(t.name));
                const fg = itemLum(t.color || '#7b8794') > 0.72 ? '#2a2110' : '#ffffff';
                c.textAlign = 'center'; c.textBaseline = 'middle';
                if (g) {
                    setIconFont(c, 18); c.fillStyle = fg;
                    c.fillText(g, bx, by + 1);
                } else {
                    setCleanFont(c, 15, 900); c.fillStyle = fg;
                    c.fillText(String(t.name || '').slice(0, 1), bx, by + 1);
                }
                bx += d + gap;
            });
        }

        /* 精灵背景板：先按实际像素包围盒裁出头部，再镜像斜转 45° 只在左下角探出小半个脑袋 */
        if (spriteImg && o.showTraitSprite) {
            c.save();
            roundRect(c, 0, 0, W0, H, 28);
            c.clip();
            const b = spriteAlphaBounds(spriteImg);
            const iw = spriteImg.naturalWidth || spriteImg.width || 512;
            const ih = spriteImg.naturalHeight || spriteImg.height || 512;
            let spriteKey = String(o.traitSpriteId || '').trim();
            if (!getTraitHeadFocus(spriteKey)) {
                const matched = String(spriteImg.src || '').match(/\/(\d+)(?:_s)?\.(?:png|webp|jpe?g)(?:[?#]|$)/i);
                if (matched) spriteKey = matched[1];
            }
            const tune = getTraitHeadFocus(spriteKey);
            const headFocus = (tune && tune.s !== undefined) ? tune : null;
            const rotDeg = (tune && tune.rot !== undefined) ? tune.rot : 0;
            /* 从上往下裁：裁框上沿不得低于精灵实际内容顶缘（头顶/耳朵/角/触角等），
               若原头框上沿切到了内容，就固定下沿把上沿往上扩到内容顶，保证头顶细节完整；
               已经完整包住顶部的保持原框，避免展翼型精灵把翅膀顶当头顶、把脸挤到角上。 */
            let side, sx, sy;
            if (headFocus) {
                const baseSide = Math.max(1, Math.min(iw, ih) * headFocus.s);
                const baseSx = iw * headFocus.cx - baseSide / 2;
                const baseSy = ih * headFocus.cy - baseSide / 2;
                const top = Math.min(baseSy, b.y);
                const bottom = baseSy + baseSide;
                side = Math.max(1, Math.min(ih, bottom - top));
                sx = baseSx + baseSide / 2 - side / 2;
                sy = top;
                sx = Math.max(0, Math.min(iw - side, sx));
                sy = Math.max(0, Math.min(ih - side, sy));
            } else if (b.w > b.h * 1.15) {
                const baseSide = Math.max(1, Math.min(b.w, b.h) * 0.66);
                const baseSx = b.x + b.w * 0.5 - baseSide / 2;
                const baseSy = b.y + b.h * 0.42 - baseSide / 2;
                const top = Math.min(baseSy, b.y);
                const bottom = baseSy + baseSide;
                side = Math.max(1, Math.min(ih, bottom - top));
                sx = baseSx + baseSide / 2 - side / 2;
                sy = top;
                sx = Math.max(0, Math.min(iw - side, sx));
                sy = Math.max(0, Math.min(ih - side, sy));
            } else {
                side = Math.max(1, Math.min(b.w, b.h * 0.62));
                sx = b.x + b.w * 0.5 - side / 2;
                sy = b.y;
                sx = Math.max(0, Math.min(iw - side, sx));
                sy = Math.max(0, Math.min(ih - side, sy));
            }
            const spSize = 96;
            const spCx = 30, spCy = 326;
            c.translate(spCx, spCy);
            c.rotate(Math.PI / 4 + rotDeg * Math.PI / 180);
            c.scale(-1, 1);
            c.globalAlpha = 0.48;
            /* 统一按头顶小方框裁切（同圆笙童子）：只露脑袋、不带出脖子/身体，裁切边贴近左下角 */
            c.drawImage(spriteImg, sx, sy, side, side, -spSize / 2, -spSize / 2, spSize, spSize);
            c.restore();
        }

        /* —— 右侧信息纸 —— */
        const p = L.panel;
        if (p) {
            const px = p.x, py = p.panelTop, pw = p.w, ph = p.h;
            const pg = c.createLinearGradient(px, py, px + pw, py + ph);
            pg.addColorStop(0, '#fffefa'); pg.addColorStop(1, tint(acc, 0.965));
            c.save();
            c.shadowColor = 'rgba(55,45,30,0.13)'; c.shadowBlur = 18; c.shadowOffsetY = 5;
            roundRect(c, px, py, pw, ph, 22);
            c.fillStyle = pg; c.fill();
            c.restore();
            roundRect(c, px, py, pw, ph, 22);
            c.strokeStyle = hexA(acc, 0.24); c.lineWidth = 1.4; c.stroke();

            /* 未启用精灵背景板时，用主系别大图标做低透明水印填充右侧留白 */
            if (primaryGlyph && !(spriteImg && o.showTraitSprite)) {
                c.save();
                roundRect(c, px, py, pw, ph, 22);
                c.clip();
                c.globalAlpha = 0.055;
                setIconFont(c, 124); c.fillStyle = shade(primaryColor, 0.72);
                c.textAlign = 'right'; c.textBaseline = 'middle';
                c.fillText(primaryGlyph, px + pw - 16, py + 52);
                c.restore();
            }

            c.textAlign = 'left';
            if (p.effectLines.length) {
                /* 主区块：天禀效果（实色胶囊标签 + 加粗正文） */
                const et = '天禀效果';
                setCleanFont(c, 16, 800);
                const ew = c.measureText(et).width + 24;
                roundRect(c, px + 26, p.effectLabelTop, ew, 28, 14);
                c.fillStyle = acc; c.fill();
                c.fillStyle = on; c.textAlign = 'left'; c.textBaseline = 'middle';
                c.fillText(et, px + 38, p.effectLabelTop + 15);
                c.font = (L.typo.effectWeight || 700) + ' ' + L.typo.effectFont + 'px ' + (L.typo.effectFontCss || CLEAN_FONT);
                c.fillStyle = L.typo.effectColor || '#273541';
                c.textBaseline = 'alphabetic';
                const eh = Math.round(L.typo.effectFont * 1.1);
                let effectY = p.effectTextTop + eh;
                p.effectBlocks.forEach((block, bi) => {
                    if (bi > 0) effectY += p.effectParaGap;
                    block.forEach(ln => {
                        drawTextLine(c, ln, px + 26, effectY, p.w - 52, L.typo.effectFont);
                        effectY += L.typo.effectLine;
                    });
                });
            }
            if (p.descLines.length) {
                if (p.dividerY) {
                    c.save();
                    c.strokeStyle = hexA(acc, 0.28); c.lineWidth = 1.1; c.setLineDash([4, 5]);
                    c.beginPath(); c.moveTo(px + 26, p.dividerY); c.lineTo(px + pw - 26, p.dividerY); c.stroke();
                    c.restore();
                }
                /* 副区块：天禀描述（短横线 + 小标题 + 轻正文） */
                roundRect(c, px + 26, p.descLabelTop + 8, 15, 2.4, 1.2);
                c.fillStyle = hexA(acc, 0.85); c.fill();
                setCleanFont(c, 15, 800); c.fillStyle = shade(acc, 0.60);
                c.textAlign = 'left'; c.textBaseline = 'middle';
                c.fillText('天禀描述', px + 48, p.descLabelTop + 10);
                applyTypoFont(c, {
                    font: L.typo.descFont, weight: L.typo.descWeight || 500,
                    fontCss: L.typo.descFontCss || CLEAN_FONT, color: L.typo.descColor || ''
                }, '#56616d');
                c.textBaseline = 'alphabetic';
                const dh = Math.round(L.typo.descFont * 1.15);
                const descOffs = L.typo.descOffsets || [];
                p.descLines.forEach((ln, i) => drawTextLine(c, ln, px + 26, p.descTextTop + dh + (descOffs[i] != null ? descOffs[i] : i * L.typo.descLine), p.w - 52, L.typo.descFont));
            }
            if (p.originLines.length) {
                setFont(c, 14, 600); c.fillStyle = '#8a929c'; c.textAlign = 'left'; c.textBaseline = 'middle';
                c.fillText(p.originLines[0], px + 26, p.originTop + 10);
            }
        }

        /* —— 页脚 —— */
        if (o.footRight) {
            const fy = L.footY;
            c.strokeStyle = hexA(acc, o.bg === 'deep' ? 0.5 : 0.34);
            c.lineWidth = 1.4; c.setLineDash([5, 6]);
            c.beginPath(); c.moveTo(L.RX, fy); c.lineTo(L.right, fy); c.stroke();
            c.setLineDash([]);
            setFont(c, 18, 800);
            c.fillStyle = o.bg === 'deep' ? tint(acc, 0.35) : shade(acc, 0.66);
            c.textAlign = 'right'; c.textBaseline = 'alphabetic';
            c.fillText(String(o.footRight), L.right, H - 30);
            c.textAlign = 'left';
        }
        return cv;
    }

    function fileName(o) {
        const safe = String([o.name, o.formName].filter(Boolean).join('_') || 'card').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 40);
        const kind = o.label || (o.variant === 'item' ? '道具' : (o.variant === 'move' ? '招式' : (o.variant === 'trait' ? '天禀' : '契约精灵')));
        return safe + '_' + kind + '卡.png';
    }

    function toast(msg, type) {
        if (window.VowmonDialog && window.VowmonDialog.toast) window.VowmonDialog.toast(msg, type || 'success');
        else console.log('[card]', msg);
    }

    async function render(opts, scaleOpt) {
        const sc = Number(scaleOpt);
        const paintScale = sc === 1 || sc === 3 ? sc : 2;
        const o = normalize(opts);
        const itemSample = o.variant === 'item'
            ? [o.id, o.kind, o.group, o.category, o.price, o.currency, o.origin, o.obtain.join(' ')].join(' ')
            : '';
        const moveSample = o.variant === 'move'
            ? [o.id, o.type, o.category, o.power, o.cost, o.tags.join(' '), o.effect, o.desc, o.origin].join(' ')
            : '';
        const traitSample = o.variant === 'trait'
            ? [o.id, o.effect, o.desc, o.origin, o.types.map(t => t.name).join('')].join(' ')
            : '';
        const sample = [o.name, o.label, o.formName, o.badgeValue, o.badgeLabel, o.desc, o.descLabel, moveSample, traitSample,
            o.footLeft, o.footRight, o.dexNo, o.dexNo2,
            o.ability ? (o.ability.tag + o.ability.name + o.ability.text) : '',
            o.info.map(r => r.label + r.value).join(' '),
            (o.stats || []).map(r => r.label + r.value).join(' '),
            (o.rank ? '当前实力' + o.rank.value : '') + (o.quan ? '权柄' + o.quan.value : ''),
            o.types.map(t => t.name).join(''), itemSample].join(' ');

        let traitSprite = null;
        if (o.variant === 'trait' && o.showTraitSprite && o.traitSprites.length) {
            traitSprite = o.traitSprites.find(sp => sp.id === o.traitSpriteId) || o.traitSprites[0];
        }
        const traitSpriteSrc = traitSprite
            ? (o.traitSpriteShiny && traitSprite.shiny ? traitSprite.shiny : traitSprite.image)
            : '';
        const imgP = loadImage(o.variant === 'trait' ? traitSpriteSrc : o.image);
        await ensureFonts(sample, o.badgeValue || (o.variant === 'item' ? o.price : ''));
        const img = await imgP;
        if (o.variant === 'trait') await loadTraitHeadFocus();
        /* 所有异步准备完成后再切倍率，避免预览与下载并发时互相改到 */
        renderScaleFactor = paintScale;
        if (o.variant === 'item') {
            const layout = measureItem(o);
            return paintItem(o, img, layout);
        }
        if (o.variant === 'move') {
            const layout = measureMove(o);
            return paintMove(o, layout);
        }
        if (o.variant === 'trait') {
            const layout = measureTrait(o);
            return paintTrait(o, layout, img);
        }
        const layout = measure(o);
        return paint(o, img, layout);
    }

    function toBlobSafe(cv) {
        return new Promise(resolve => {
            try { cv.toBlob(b => resolve(b), 'image/png'); }
            catch (e) { resolve(null); }
        });
    }

    /* ------------------------------------------------------- 弹窗（选择内容 + 实时预览） */
    let modalEl = null;

    const MODAL_CSS = [
        '.vwc-mask{position:fixed;inset:0;z-index:9999;background:rgba(15,23,32,.55);display:flex;align-items:center;justify-content:center;padding:20px;backdrop-filter:blur(3px);}',
        '.vwc-panel{background:#fff;border-radius:20px;box-shadow:0 24px 64px rgba(15,23,32,.35);display:flex;gap:20px;padding:22px;max-width:920px;width:100%;height:min(88vh,780px);max-height:92vh;overflow:auto;box-sizing:border-box;}',
        '.vwc-preview{flex:1.2;min-width:0;min-height:0;position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center;background:#f2f0ea;border-radius:14px;padding:14px;}',
        '.vwc-preview canvas{max-width:100%;max-height:100%;width:auto;height:auto;display:block;border-radius:14px;box-shadow:0 10px 28px rgba(15,23,32,.25);}',
        '.vwc-side{flex:1;min-width:190px;min-height:0;display:flex;flex-direction:column;gap:12px;}',
        '.vwc-title{font-size:17px;font-weight:900;color:#2d3748;display:flex;align-items:center;gap:8px;flex:none;}',
        '.vwc-title i{color:#d69e2e;}',
        '.vwc-sec{display:flex;flex-direction:column;gap:8px;}',
        /* 外层主区块撑满侧栏剩余高度，选项区才能跟着撑开（否则塌成最小高、按钮挤一团） */
        '.vwc-main{flex:1 1 0;min-height:0;}',
        '.vwc-sec-t{font-size:12px;font-weight:900;color:#a0aec0;letter-spacing:.06em;flex:none;}',
        '.vwc-sec-body{display:flex;flex-direction:column;gap:14px;}',
        /* 选项区自适应占满剩余高度，下载/取消按钮始终钉在右侧底部，矮屏也不用滚动才能看到 */
        '.vwc-scroll{flex:1 1 0;min-height:110px;overflow-y:auto;padding-right:4px;scrollbar-width:thin;}',
        '.vwc-stylerow{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 12px;border:1.5px solid #e3eaf2;border-radius:12px;font-size:14px;font-weight:700;color:#2d3748;}',
        '.vwc-color{width:46px;height:30px;border:none;border-radius:8px;background:none;cursor:pointer;padding:0;}',
        '.vwc-stylerow>span:first-child{flex:none;white-space:nowrap;}',
        '.vwc-fontwrap{display:flex;align-items:center;justify-content:flex-end;gap:6px;flex:1;min-width:0;}',
        '.vwc-fontrange{width:78px;min-width:0;accent-color:#4299e1;cursor:pointer;}',
        '.vwc-fontnum{width:44px;height:28px;border:1.5px solid #e3eaf2;border-radius:8px;background:#fff;color:#2d3748;font-size:13px;font-weight:800;text-align:center;outline:none;font-family:inherit;padding:0;}',
        '.vwc-fontnum:focus{border-color:#9ccfff;box-shadow:0 0 0 2px rgba(66,153,225,.16);}',
        '.vwc-fontnum::placeholder{color:#a0aec0;font-weight:700;}',
        '.vwc-fontnum{-moz-appearance:textfield;appearance:textfield;}',
        '.vwc-fontnum::-webkit-outer-spin-button,.vwc-fontnum::-webkit-inner-spin-button{-webkit-appearance:none;margin:0;}',
        '.vwc-fontpx{font-size:12px;font-weight:700;color:#7a8896;margin-left:-3px;}',
        '.vwc-fontauto{height:26px;padding:0 8px;border:1.5px solid #e3eaf2;border-radius:8px;background:#fff;color:#5a6b7c;font-size:12px;font-weight:700;cursor:pointer;}',
        '.vwc-fontauto.on{background:#e8f4ff;border-color:#9ccfff;color:#1f6fd0;}',
        '.vwc-diyhint{font-size:12px;line-height:1.55;color:#7a8896;padding:2px 4px 0;}',
        /* 卡片生成弹窗的紧凑文字 DIY 面板 */
        '.vwc-diy{display:flex;flex-direction:column;gap:6px;padding:8px 9px;border:1.5px solid #edf1f6;border-radius:12px;background:#f9fbfe;}',
        '.vwc-diy .vwc-stylerow{padding:5px 8px;border:1.5px solid #e8eef5;border-radius:9px;font-size:12.5px;min-height:34px;background:#fff;}',
        '.vwc-diy .vwc-stylerow>span:first-child{color:#526071;font-weight:800;}',
        '.vwc-minibtn{height:26px;padding:0 8px;border:1.5px solid #e3eaf2;border-radius:8px;background:#fff;color:#5a6b7c;font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap;}',
        '.vwc-minibtn:hover{border-color:#9ccfff;color:#1f6fd0;background:#f2f8ff;}',
        '.vwc-seg{display:flex;align-items:center;gap:4px;}',
        '.vwc-seg button{height:26px;padding:0 8px;border:1.5px solid #e3eaf2;border-radius:8px;background:#fff;color:#5a6b7c;font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap;}',
        '.vwc-seg button:hover{border-color:#9ccfff;color:#1f6fd0;}',
        '.vwc-seg button.on{background:#fff6e5;border-color:#f0c36b;color:#b7791f;}',
        '.vwc-val{min-width:38px;text-align:right;font-size:12px;color:#5a6b7c;font-variant-numeric:tabular-nums;font-weight:700;white-space:nowrap;}',
        '.vwc-dd.sm .vwc-dd-btn{height:26px;font-size:12px;padding:0 7px;border-radius:8px;}',
        '.vwc-dd.sm .vwc-dd-menu{top:32px;}',
        '.vwc-dd.sm .vwc-dd-opt{padding:7px 9px;font-size:12px;}',
        '.vwc-diy .vwc-fontrange{width:62px;}',
        '.vwc-diy .vwc-fontnum{height:26px;width:40px;border-radius:8px;font-size:12px;}',
        '.vwc-diy .vwc-fontauto{height:24px;padding:0 6px;font-size:11.5px;}',
        '.vwc-diy .vwc-color{width:32px;height:26px;border:1.5px solid #e3eaf2;border-radius:8px;}',
        '.vwc-color.is-auto{opacity:.45;}',
        '.vwc-select{height:32px;border:1.5px solid #e3eaf2;border-radius:9px;background:#fff;font-size:13px;font-weight:700;color:#2d3748;padding:0 8px;outline:none;cursor:pointer;}',
        '.vwc-dd{position:relative;width:116px;}',
        '.vwc-dd-btn{width:100%;height:32px;border:1.5px solid #e3eaf2;border-radius:9px;background:#fff;font-size:13px;font-weight:700;color:#2d3748;display:flex;align-items:center;justify-content:space-between;padding:0 10px;cursor:pointer;}',
        '.vwc-dd-btn i{font-size:10px;color:#a0aec0;}',
        '.vwc-dd-menu{position:absolute;right:0;top:38px;background:#fff;border-radius:10px;box-shadow:0 10px 28px rgba(15,23,32,.22);border:1px solid #eef1f5;min-width:116px;overflow:hidden;display:none;z-index:20;}',
        '.vwc-dd-menu.open{display:block;}',
        '.vwc-dd-opt{padding:9px 12px;font-size:13px;font-weight:700;color:#2d3748;cursor:pointer;white-space:nowrap;}',
        '.vwc-dd-opt:hover{background:#faf3e0;}',
        '.vwc-dd-opt.sel{color:#d69e2e;}',
        '.vwc-opt{display:flex;align-items:center;gap:10px;padding:10px 12px;border:1.5px solid #e3eaf2;border-radius:12px;cursor:pointer;user-select:none;transition:border-color .15s,background .15s;font-size:14px;font-weight:700;color:#2d3748;}',
        '.vwc-opt:hover{border-color:#d69e2e;}',
        '.vwc-opt.on{border-color:#d69e2e;background:#fffaf0;}',
        '.vwc-opt i{width:16px;text-align:center;color:#d69e2e;font-size:13px;}',
        '.vwc-opt.off i{color:#cbd5e0;}',
        '.vwc-btns{flex:none;display:flex;flex-direction:column;gap:9px;}',
        '.vwc-btn{height:44px;border:none;border-radius:12px;font-size:15px;font-weight:900;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px;transition:filter .15s;}',
        '.vwc-btn.primary{background:linear-gradient(135deg,#f0b429,#d69e2e);color:#fff;box-shadow:0 6px 16px rgba(214,158,46,.4);}',
        '.vwc-btn.primary:hover{filter:brightness(1.06);}',
        '.vwc-btn.ghost{background:#f1f5f9;color:#4a5568;}',
        '.vwc-loading{color:#a0aec0;font-size:13px;font-weight:700;display:flex;align-items:center;justify-content:center;gap:6px;text-align:center;width:100%;}',
        '.vwc-loading.is-empty{margin:auto;padding:0 16px;}',
        '.vwc-loading.is-overlay{position:absolute;inset:0;width:auto;background:rgba(242,240,234,.72);border-radius:14px;z-index:3;}',
        /* 窄屏纵向排布：预览收矮、选项区限高，保证按钮尽量一屏可见 */
        '@media (max-width:640px){.vwc-panel{flex-direction:column;padding:16px;height:auto;max-height:92vh;overflow:auto;}.vwc-side{min-width:0;}.vwc-preview canvas{max-height:42vh;}.vwc-scroll{flex:none;max-height:38vh;}}'
    ].join('');

    function buildModal(onDownload) {
        if (document.getElementById('vwc-style')) {
            document.getElementById('vwc-style').textContent = MODAL_CSS;
        } else {
            const st = document.createElement('style');
            st.id = 'vwc-style';
            st.textContent = MODAL_CSS;
            document.head.appendChild(st);
        }
        const mask = document.createElement('div');
        mask.className = 'vwc-mask';
        mask.innerHTML =
            '<div class="vwc-panel">' +
            '<div class="vwc-preview"><div class="vwc-loading is-empty"><i class="fa-solid fa-spinner fa-spin"></i> 正在生成预览…</div></div>' +
            '<div class="vwc-side">' +
            '<div class="vwc-title"><i class="fa-solid fa-id-card"></i> 生成卡片</div>' +
            '<div class="vwc-sec vwc-main"><div class="vwc-sec-t">卡面内容</div><div class="vwc-sec-body"></div></div>' +
            '<div class="vwc-btns">' +
            '<button class="vwc-btn primary"><i class="fa-solid fa-download"></i> 下载卡片图片</button>' +
            '<button class="vwc-btn ghost"><i class="fa-solid fa-xmark"></i> 取消</button>' +
            '</div></div></div>';
        document.body.appendChild(mask);
        modalEl = mask;

        const close = () => { if (mask._cleanupDD) mask._cleanupDD(); if (mask.parentNode) mask.parentNode.removeChild(mask); if (modalEl === mask) modalEl = null; };
        mask.addEventListener('click', (e) => { if (e.target === mask) close(); });
        mask.querySelector('.vwc-btn.ghost').addEventListener('click', close);
        mask.querySelector('.vwc-btn.primary').addEventListener('click', async () => {
            const btn = mask.querySelector('.vwc-btn.primary');
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 正在生成…';
            try { await onDownload(); } finally { btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-download"></i> 下载卡片图片'; }
        });
        mask._close = close;
        return mask;
    }

    /* ------------------------------------------------------- 弹窗（全量自定义 + 实时预览） */
    async function open(opts) {
        if (modalEl && modalEl._close) modalEl._close();
        const o = normalize(opts);
        const isItem = o.variant === 'item';
        const isMove = o.variant === 'move';
        const isTrait = o.variant === 'trait';

        /* 内容区块：ability / ability2(招式) / stats(资料条，逐项单独开关) / rank(当前实力) / quan(权柄) / info / desc */
        const DEFT_LABEL = {
            ability: '天禀', ability2: '招式',
            rank: '当前实力（位阶）', quan: '权柄（掌权者）',
            info: '资料行（主人 · 性格等）', desc: o.descLabel || '图鉴说明'
        };
        const labels = opts.secLabels || {};
        const isEmpty = (key) =>
            key === 'ability' ? !o.ability :
            key === 'ability2' ? !o.ability2 :
            key === 'stats' ? !o.stats.length :
            key === 'rank' ? !o.rank :
            key === 'quan' ? !o.quan :
            key === 'info' ? !o.info.length : !o.desc;
        /* 天禀/招式默认不勾选；资料条各项 / 当前实力 / 权柄 / 资料行 / 说明默认勾选 */
        const isOn = (key) => !isEmpty(key) && (key === 'desc' || key === 'info' || key === 'stats' || key === 'rank' || key === 'quan');
        const secs = (opts.sections || ['ability', 'info', 'desc']).map(key => ({
            key, label: labels[key] || DEFT_LABEL[key] || key, empty: isEmpty(key), on: isOn(key)
        }));
        /* 资料条逐项开关：主人 / 性格 / 身高 / 体重 各自独立 */
        const statItems = o.stats.map(r => ({
            statKey: String(r.key || r.label || ''),
            label: r.label || r.key || '资料',
            on: true
        })).filter(x => x.statKey);

        /* 卡面元素开关（footRight 关掉后页脚整体消失；再打开恢复默认文案） */
        const els = [
            { key: 'image', label: '图像', on: !!o.image },
            { key: 'types', label: '属性', on: !!o.types.length },
            { key: 'dexNo', label: '编号', on: !!o.dexNo },
            ...(o.dexNo2 ? [{ key: 'dexNo2', label: '国际编号（副编号）', on: false }] : []),
            ...(o.badgeValue ? [{ key: 'badge', label: '右上角徽章（售价等）', on: true }] : []),
            { key: 'name', label: '名字', on: !!o.name },
            ...(o.formName ? [{ key: 'formName', label: '形态名', on: true }] : []),
            { key: 'footRight', label: '右下角 VOWMON WIKI', on: !!o.footRight, footText: String(o.footRight || 'VOWMON WIKI') }
        ];

        /* 异色细节（只有异色卡才出现） */
        const shinyEls = o.shiny ? [
            { key: 'shinyBadge', label: '右上角闪光星章', on: !!o.shinyBadge },
            { key: 'shinySparks', label: '图上金色星光', on: !!o.shinySparks }
        ] : [];

        /* 道具卡专用开关（VOW-222）：内容区块 + 卡面元素，空字段置灰且默认关 */
        const itemHas = isItem ? {
            cats: !!(o.kind || o.group || o.category),
            desc: !!o.desc,
            obtain: o.obtain.length > 0,
            origin: !!o.origin,
            icon: !!(o.image || o.icon || o.iconClass),
            name: !!o.name,
            price: !!o.price,
            id: !!o.id
        } : { cats: false, desc: false, obtain: false, origin: false, icon: false, name: false, price: false, id: false };
        const itemContent = isItem ? [
            { key: 'cats', label: '分类信息', on: false, disabled: !itemHas.cats },
            { key: 'desc', label: '物品说明', on: itemHas.desc, disabled: !itemHas.desc },
            { key: 'obtain', label: '获取方式' + (o.obtain.length > 3 ? '（最多 3 条）' : ''), on: false, disabled: !itemHas.obtain },
            { key: 'origin', label: '来源', on: false, disabled: !itemHas.origin }
        ] : [];
        const itemElem = isItem ? [
            { key: 'icon', label: '图标', on: itemHas.icon, disabled: !itemHas.icon },
            { key: 'name', label: '名称', on: itemHas.name, disabled: !itemHas.name },
            { key: 'price', label: '价格', on: false, disabled: !itemHas.price },
            { key: 'itemId', label: o.id ? '编号（' + itemIdText(o).replace(/^编号\s*/, '') + '）' : '编号', on: false, disabled: !itemHas.id },
            { key: 'foot', label: '页脚（VOWMON WIKI）', on: true }
        ] : [];

        /* 招式卡专用开关：内容区块 + 卡面元素（默认只开名称/属性/分类/威力/效果/说明/页脚，耗能默认关） */
        const moveHas = isMove ? {
            type: !!o.type,
            category: !!o.category,
            tags: o.tags.length > 0,
            effect: !!o.effect,
            desc: !!o.desc,
            origin: !!o.origin,
            name: !!o.name,
            power: o.power !== '',
            cost: o.cost !== '',
            learners: o.learnersCount > 0 || o.stoneCount > 0
        } : { type: false, category: false, tags: false, effect: false, desc: false, origin: false, name: false, power: false, cost: false, learners: false };
        const moveContent = isMove ? [
            { key: 'type', label: '属性', on: moveHas.type, disabled: !moveHas.type },
            { key: 'category', label: '分类', on: moveHas.category, disabled: !moveHas.category },
            { key: 'tags', label: '标签', on: false, disabled: !moveHas.tags },
            { key: 'effect', label: '招式效果', on: moveHas.effect, disabled: !moveHas.effect },
            { key: 'desc', label: '招式说明', on: moveHas.desc, disabled: !moveHas.desc },
            { key: 'origin', label: '来源', on: false, disabled: !moveHas.origin }
        ] : [];
        const moveElem = isMove ? [
            { key: 'name', label: '名称', on: moveHas.name, disabled: !moveHas.name },
            { key: 'power', label: '威力', on: moveHas.power, disabled: !moveHas.power },
            { key: 'cost', label: '耗能', on: false, disabled: !moveHas.cost },
            { key: 'learners', label: '可学精灵数量', on: false, disabled: !moveHas.learners },
            { key: 'foot', label: '页脚（VOWMON WIKI）', on: true }
        ] : [];

        /* 天禀卡专用开关：默认开名称/适用系别/天禀效果/天禀描述/页脚，来源默认关 */
        const traitHas = isTrait ? {
            effect: !!o.effect,
            desc: !!o.desc,
            origin: !!o.origin,
            name: !!o.name,
            types: o.types.length > 0,
            sprite: o.traitSprites.length > 0,
            spriteShiny: o.traitSprites.some(sp => !!sp.shiny)
        } : { effect: false, desc: false, origin: false, name: false, types: false, sprite: false, spriteShiny: false };
        const traitContent = isTrait ? [
            { key: 'effect', label: '天禀效果', on: traitHas.effect, disabled: !traitHas.effect },
            { key: 'desc', label: '天禀描述', on: traitHas.desc, disabled: !traitHas.desc },
            { key: 'origin', label: '来源', on: false, disabled: !traitHas.origin }
        ] : [];
        const traitElem = isTrait ? [
            { key: 'name', label: '名称', on: traitHas.name, disabled: !traitHas.name },
            { key: 'types', label: '属性图标', on: false, disabled: !traitHas.types },
            { key: 'sprite', label: '精灵背景板', on: !!o.showTraitSprite, disabled: !traitHas.sprite },
            { key: 'spriteShiny', label: '异色背景（闪光）', on: false, disabled: !traitHas.spriteShiny },
            { key: 'foot', label: '页脚（VOWMON WIKI）', on: true }
        ] : [];

        /* —— 文字排版 DIY：所有卡种通用，记住上次设置 —— */
        const variantKey = isMove ? 'move' : (isTrait ? 'trait' : (isItem ? 'item' : 'vow'));
        let diyStore = { scale: 2, cards: {} };
        try {
            const rawStore = JSON.parse(localStorage.getItem(DIY_STORE_KEY) || 'null');
            if (rawStore && typeof rawStore === 'object') {
                diyStore = {
                    scale: rawStore.scale === 1 || rawStore.scale === 3 ? rawStore.scale : 2,
                    cards: rawStore.cards && typeof rawStore.cards === 'object' ? rawStore.cards : {}
                };
            }
        } catch (e) { diyStore = { scale: 2, cards: {} }; }
        let exportScale = diyStore.scale;
        const styleState = { accent: o.accent, bg: o.bg || 'ray', layout: o.layout || 'portrait' };
        const traitSpriteState = { id: o.traitSpriteId || (o.traitSprites && o.traitSprites[0] && o.traitSprites[0].id) || '' };
        const textTargets = [];
        if (isTrait) {
            if (o.effect) textTargets.push({ key: 'effect', label: '天禀效果', base: 24, defWrap: 'sentence' });
            if (o.desc) textTargets.push({ key: 'desc', label: '天禀描述', base: 21, defWrap: 'fill' });
        } else if (isMove) {
            if (o.desc) textTargets.push({ key: 'desc', label: '招式说明', base: 23, defWrap: 'fill' });
            if (o.effect) textTargets.push({ key: 'effect', label: '招式效果', base: 24, defWrap: 'fill' });
        } else if (isItem) {
            if (o.desc) textTargets.push({ key: 'desc', label: '物品说明', base: styleState.layout === 'landscape' ? 21 : 26, defWrap: 'fill' });
        } else {
            if (o.ability && (o.ability.text || o.ability.name)) textTargets.push({ key: 'ability', label: (o.ability.tag || '天禀') + '正文', base: 25, defWrap: 'fill' });
            if (o.ability2 && (o.ability2.text || o.ability2.name)) textTargets.push({ key: 'ability2', label: (o.ability2.tag || '招式') + '正文', base: 25, defWrap: 'fill' });
            if (o.desc) textTargets.push({ key: 'desc', label: o.descLabel || '图鉴说明', base: 25, defWrap: 'fill' });
        }
        const blankTextCfg = (t) => ({ size: 0, wrap: t.defWrap, line: 1, gap: -1, family: '', weight: '', color: '' });
        const cleanTextCfg = (raw, t) => {
            const n = cardTextAdj({ textStyle: { [t.key]: raw } }, t.key);
            return { size: n.size, wrap: n.wrap || t.defWrap, line: n.line, gap: n.gap, family: n.family, weight: n.weight, color: n.color };
        };
        const savedCard = diyStore.cards[variantKey] || {};
        const textState = { target: '', cfg: {} };
        textTargets.forEach(t => { textState.cfg[t.key] = cleanTextCfg(savedCard.cfg && savedCard.cfg[t.key], t); });
        textState.target = (savedCard.target && textTargets.some(t => t.key === savedCard.target))
            ? savedCard.target : (textTargets.length ? textTargets[0].key : '');
        const getTextCfg = (key) => {
            const t = textTargets.find(x => x.key === key) || textTargets[0];
            if (!t) return { size: 0, wrap: 'fill', line: 1, gap: -1, family: '', weight: '', color: '' };
            if (!textState.cfg[t.key]) textState.cfg[t.key] = blankTextCfg(t);
            return textState.cfg[t.key];
        };
        const collectTextStyle = () => {
            const out = {};
            textTargets.forEach(t => {
                const c = getTextCfg(t.key);
                out[t.key] = { size: c.size || 0, wrap: c.wrap || t.defWrap, line: c.line || 1, gap: c.gap, family: c.family || '', weight: c.weight || '', color: c.color || '' };
            });
            return out;
        };
        const persistDiy = () => {
            diyStore.scale = exportScale;
            if (textTargets.length) diyStore.cards[variantKey] = { target: textState.target, cfg: collectTextStyle() };
            try { localStorage.setItem(DIY_STORE_KEY, JSON.stringify(diyStore)); } catch (e) {}
        };

        const mask = buildModal(async () => { await save(mask._current(), exportScale); });
        const cardKind = isMove ? '招式卡' : (isTrait ? '天禀卡' : (isItem ? '道具卡' : '精灵卡'));
        mask.querySelector('.vwc-title').innerHTML = '<i class="fa-solid fa-id-card"></i> 生成' + cardKind;
        const prev = mask.querySelector('.vwc-preview');
        const bodySec = mask.querySelector('.vwc-sec-body');

        const buildOpts = () => {
            const cur = normalize(opts);
            if (isItem) {
                const on = {};
                itemContent.concat(itemElem).forEach(x => { on[x.key] = x.on; });
                if (!on.cats) { cur.kind = ''; cur.group = ''; cur.category = ''; }
                if (!on.desc) cur.desc = '';
                if (!on.obtain) cur.obtain = [];
                if (!on.origin) cur.origin = '';
                if (!on.icon) { cur.icon = ''; cur.iconClass = ''; cur.image = ''; cur.hideIcon = true; }
                if (!on.name) cur.name = '';
                if (!on.price) { cur.price = ''; cur.currency = ''; }
                if (!on.itemId) cur.id = '';
                cur.footRight = on.foot ? 'VOWMON WIKI' : '';
                cur.layout = styleState.layout;
                cur.accent = styleState.accent;
                cur.bg = styleState.bg;
                cur.textStyle = collectTextStyle();
                return cur;
            }
            if (isMove) {
                const on = {};
                moveContent.concat(moveElem).forEach(x => { on[x.key] = x.on; });
                if (!on.type) cur.type = '';
                if (!on.category) cur.category = '';
                if (!on.tags) cur.tags = [];
                if (!on.effect) cur.effect = '';
                if (!on.desc) cur.desc = '';
                if (!on.origin) cur.origin = '';
                if (!on.name) cur.name = '';
                if (!on.power) cur.power = '';
                if (!on.cost) cur.cost = '';
                if (!on.learners) { cur.learnersCount = 0; cur.stoneCount = 0; }
                cur.footRight = on.foot ? 'VOWMON WIKI' : '';
                cur.layout = 'landscape';
                cur.accent = styleState.accent;
                cur.bg = styleState.bg;
                cur.textStyle = collectTextStyle();
                return cur;
            }
            if (isTrait) {
                const on = {};
                traitContent.concat(traitElem).forEach(x => { on[x.key] = x.on; });
                if (!on.effect) cur.effect = '';
                if (!on.desc) cur.desc = '';
                if (!on.origin) cur.origin = '';
                if (!on.name) cur.name = '';
                cur.showTraitTypes = !!on.types;
                cur.showTraitSprite = !!on.sprite;
                cur.traitSpriteShiny = !!on.spriteShiny;
                cur.traitSpriteId = traitSpriteState.id || cur.traitSpriteId;
                cur.footRight = on.foot ? 'VOWMON WIKI' : '';
                cur.layout = 'landscape';
                cur.accent = styleState.accent;
                cur.bg = styleState.bg;
                cur.textStyle = collectTextStyle();
                return cur;
            }
            secs.forEach(s => {
                if (s.on) return;
                if (s.key === 'ability') cur.ability = null;
                else if (s.key === 'ability2') cur.ability2 = null;
                else if (s.key === 'rank') cur.rank = null;
                else if (s.key === 'quan') cur.quan = null;
                else if (s.key === 'info') cur.info = [];
                else if (s.key === 'desc') cur.desc = '';
            });
            /* 资料条：关掉的项单独移除 */
            const offStats = statItems.filter(x => !x.on).map(x => x.statKey);
            if (offStats.length) cur.stats = cur.stats.filter(r => offStats.indexOf(String(r.key || r.label || '')) < 0);
            els.forEach(e => {
                if (e.key === 'image' && !e.on) { cur.image = ''; cur.noPlaceholder = true; }
                else if (e.key === 'types' && !e.on) cur.types = [];
                else if (e.key === 'dexNo' && !e.on) cur.dexNo = '';
                else if (e.key === 'dexNo2' && !e.on) cur.dexNo2 = '';
                else if (e.key === 'badge' && !e.on) { cur.badgeValue = ''; cur.badgeLabel = ''; }
                else if (e.key === 'name' && !e.on) cur.name = '';
                else if (e.key === 'formName' && !e.on) cur.formName = '';
                else if (e.key === 'footRight') cur.footRight = e.on ? (e.footText || 'VOWMON WIKI') : '';
            });
            shinyEls.forEach(e => {
                if (e.key === 'shinyBadge') cur.shinyBadge = e.on;
                else if (e.key === 'shinySparks') cur.shinySparks = e.on;
            });
            cur.accent = styleState.accent;
            cur.bg = styleState.bg;
            cur.textStyle = collectTextStyle();
            return cur;
        };
        mask._current = buildOpts;

        /* 预览防抖：连点开关时只重绘最后一次，保证流畅 */
        let renderSeq = 0;
        let timer = null;
        let loadingEl = prev.querySelector('.vwc-loading');
        let previewCanvas = null;
        const showLoading = (first) => {
            if (!loadingEl) loadingEl = document.createElement('div');
            loadingEl.className = 'vwc-loading ' + (first ? 'is-empty' : 'is-overlay');
            loadingEl.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> ' + (first ? '正在生成预览…' : '刷新预览…');
            /* 追到预览框末尾，保证遮罩盖在已有 canvas 上 */
            prev.appendChild(loadingEl);
        };
        const showCanvas = (cv) => {
            if (loadingEl && loadingEl.parentNode) loadingEl.remove();
            if (previewCanvas && previewCanvas.parentNode) previewCanvas.remove();
            if (cv) {
                previewCanvas = cv;
                prev.appendChild(cv);
            } else {
                previewCanvas = null;
                if (!loadingEl) loadingEl = document.createElement('div');
                loadingEl.className = 'vwc-loading is-empty';
                loadingEl.textContent = '预览生成失败';
                prev.appendChild(loadingEl);
            }
        };
        const refreshOpts = () => {
            showLoading(!previewCanvas);
            const seq = ++renderSeq;
            if (timer) clearTimeout(timer);
            timer = setTimeout(async () => {
                const cur = buildOpts();
                let cv = null;
                try { cv = await render(cur); } catch (e) { cv = null; }
                if (!cv && cur.image) { try { cv = await render(Object.assign({}, cur, { image: '', noPlaceholder: false })); } catch (e2) { cv = null; } }
                if (seq !== renderSeq) return;   /* 已有更新的请求，丢弃旧结果 */
                showCanvas(cv);
                if (cv && !fontsComplete) scheduleFontRedraw();
            }, 140);
        };
        /* 首轮字体超时出图后，字体到位只补绘一次；用户已经关窗就不再补 */
        let fontRedrawDone = false;
        let fontRedrawScheduled = false;
        function scheduleFontRedraw() {
            if (fontRedrawDone || fontRedrawScheduled) return;
            fontRedrawScheduled = true;
            onFontsSettled(() => {
                fontRedrawScheduled = false;
                if (fontRedrawDone || modalEl !== mask || !mask.parentNode) return;
                fontRedrawDone = true;
                refreshOpts();
            });
        }

        const makeToggle = (parent, item) => {
            const row = document.createElement('div');
            row.className = 'vwc-opt' + (item.on ? ' on' : ' off');
            row.innerHTML = '<i class="fa-solid ' + (item.on ? 'fa-square-check' : 'fa-square') + '"></i><span>' + item.label + '</span>';
            /* 空字段开关：置灰、默认关、不可点 */
            if (item.disabled) {
                row.classList.remove('on');
                row.classList.add('off');
                row.querySelector('i').className = 'fa-solid fa-square';
                row.style.opacity = '.55';
                row.style.cursor = 'default';
                parent.appendChild(row);
                return row;
            }
            row.addEventListener('click', () => {
                item.on = !item.on;
                row.classList.toggle('on', item.on);
                row.classList.toggle('off', !item.on);
                row.querySelector('i').className = 'fa-solid ' + (item.on ? 'fa-square-check' : 'fa-square');
                refreshOpts();
            });
            parent.appendChild(row);
            return row;
        };
        const makeGroup = (title) => {
            const g = document.createElement('div');
            g.className = 'vwc-sec';
            g.innerHTML = '<div class="vwc-sec-t">' + title + '</div>';
            bodySec.appendChild(g);
            return g;
        };
        const makeStyleRow = (parent, label, ctrlHtml) => {
            const row = document.createElement('div');
            row.className = 'vwc-stylerow';
            row.innerHTML = '<span>' + label + '</span>' + ctrlHtml;
            parent.appendChild(row);
            return row;
        };

        if (isItem) {
            /* —— 道具：内容区块 / 卡面元素（独立开关，实时预览） —— */
            const g1 = makeGroup('内容区块');
            itemContent.forEach(it => makeToggle(g1, it));
            const g2 = makeGroup('卡面元素');
            itemElem.forEach(it => makeToggle(g2, it));
        } else if (isMove) {
            /* —— 招式：内容区块 / 卡面元素（独立开关，实时预览） —— */
            const g1 = makeGroup('内容区块');
            moveContent.forEach(it => makeToggle(g1, it));
            const g2 = makeGroup('卡面元素');
            moveElem.forEach(it => makeToggle(g2, it));
        } else if (isTrait) {
            const g1 = makeGroup('内容区块');
            traitContent.forEach(it => makeToggle(g1, it));
            const g2 = makeGroup('卡面元素');
            traitElem.forEach(it => makeToggle(g2, it));
        } else {
            /* —— 内容区块 ——（资料条拆成逐项开关：主人 / 性格 / 身高 / 体重） */
            const g1 = makeGroup('内容区块');
            secs.forEach(s => {
                if (s.key === 'stats') {
                    if (!s.empty) statItems.forEach(it => makeToggle(g1, it));
                    return;
                }
                const row = makeToggle(g1, s);
                if (s.empty) { row.style.opacity = '.55'; row.style.cursor = 'default'; }
            });

            /* —— 卡面元素 —— */
            const g2 = makeGroup('卡面元素');
            els.forEach(e => {
                if (e.key === 'types' && !o.types.length) { const r = makeToggle(g2, e); r.style.opacity = '.55'; r.style.cursor = 'default'; return; }
                if (e.key === 'dexNo' && !o.dexNo) { const r = makeToggle(g2, e); r.style.opacity = '.55'; r.style.cursor = 'default'; return; }
                if (e.key === 'image' && !o.image) { const r = makeToggle(g2, e); r.style.opacity = '.55'; r.style.cursor = 'default'; return; }
                makeToggle(g2, e);
            });

            /* —— 异色细节 —— */
            if (shinyEls.length) {
                const g3 = makeGroup('异色（闪光）');
                shinyEls.forEach(e => makeToggle(g3, e));
            }
        }

        /* —— 文字排版 DIY：全卡种通用 —— */
        const extraDDClosers = [];
        if (textTargets.length) {
            const gText = makeGroup('文字排版');
            bodySec.insertBefore(gText, bodySec.firstChild);
            const diyBox = document.createElement('div');
            diyBox.className = 'vwc-diy';
            gText.appendChild(diyBox);
            const WRAP_OPTS = [['sentence', '句号换行（一句一行）'], ['fill', '满行换行（写满再换）']];
            const FAMILY_OPTS = [['', '默认字体'], ['wenkai', '文楷'], ['sans', '黑体'], ['serif', '宋体']];
            const WEIGHT_OPTS = [['', '默认字重'], ['regular', '常规'], ['bold', '加粗']];
            const curTarget = () => textTargets.find(x => x.key === textState.target) || textTargets[0];

            const makeDiyDD = (parent, opts, width, onPick) => {
                const dd = document.createElement('div');
                dd.className = 'vwc-dd sm';
                dd.style.width = width + 'px';
                dd.innerHTML = '<button type="button" class="vwc-dd-btn"><span>' + opts[0][1] +
                    '</span><i class="fa-solid fa-chevron-down"></i></button><div class="vwc-dd-menu"></div>';
                parent.appendChild(dd);
                const btn = dd.querySelector('.vwc-dd-btn');
                const menu = dd.querySelector('.vwc-dd-menu');
                menu.style.minWidth = width + 'px';
                const close = () => menu.classList.remove('open');
                opts.forEach(([val, lab]) => {
                    const optEl = document.createElement('div');
                    optEl.className = 'vwc-dd-opt';
                    optEl.dataset.val = val;
                    optEl.textContent = lab;
                    optEl.addEventListener('click', () => { close(); onPick(val); });
                    menu.appendChild(optEl);
                });
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    menu.classList.toggle('open');
                    if (menu.classList.contains('open')) requestAnimationFrame(() => menu.scrollIntoView({ block: 'nearest' }));
                });
                document.addEventListener('click', close);
                extraDDClosers.push(close);
                return {
                    btn, menu,
                    sync(val) {
                        const hit = opts.find(x => x[0] === val) || opts[0];
                        btn.querySelector('span').textContent = hit[1];
                        menu.querySelectorAll('.vwc-dd-opt').forEach(el => el.classList.toggle('sel', el.dataset.val === hit[0]));
                    }
                };
            };

            /* 调整对象 + 一键套用到全部文字块 */
            const tRow = makeStyleRow(diyBox, '调整对象', '');
            const tWrap = document.createElement('span');
            tWrap.className = 'vwc-fontwrap';
            tRow.appendChild(tWrap);
            const tPick = makeDiyDD(tWrap, textTargets.map(t => [t.key, t.label]), 118, (val) => {
                textState.target = val;
                persistDiy();
                syncTextUI();
            });
            const applyAllBtn = document.createElement('button');
            applyAllBtn.type = 'button';
            applyAllBtn.className = 'vwc-minibtn';
            applyAllBtn.textContent = '应用全部';
            applyAllBtn.title = '把当前文字的排版设置复制到这张卡的全部文字块';
            applyAllBtn.addEventListener('click', () => {
                const src = Object.assign({}, getTextCfg(textState.target));
                textTargets.forEach(t => { textState.cfg[t.key] = Object.assign({}, src); });
                persistDiy();
                syncTextUI();
                refreshOpts();
                toast('已应用到全部文字', 'success');
            });
            tWrap.appendChild(applyAllBtn);

            /* 换行方式 */
            const wRow = makeStyleRow(diyBox, '换行方式', '');
            const wPick = makeDiyDD(wRow, WRAP_OPTS, 176, (val) => {
                const t = curTarget();
                if (!t) return;
                getTextCfg(t.key).wrap = val;
                persistDiy();
                syncTextUI();
                refreshOpts();
            });

            /* 字号 */
            const fRow = makeStyleRow(diyBox, '字号',
                '<span class="vwc-fontwrap"><input type="range" class="vwc-fontrange" min="8" max="40" step="1" value="24">' +
                '<input type="number" class="vwc-fontnum" min="8" max="40" step="1" inputmode="numeric" placeholder="自动" aria-label="自定义字号">' +
                '<span class="vwc-fontpx">px</span><button type="button" class="vwc-fontauto on">自动</button></span>');
            const frange = fRow.querySelector('.vwc-fontrange');
            const fnum = fRow.querySelector('.vwc-fontnum');
            const fauto = fRow.querySelector('.vwc-fontauto');

            /* 行距 */
            const lRow = makeStyleRow(diyBox, '行距',
                '<span class="vwc-fontwrap"><input type="range" class="vwc-fontrange" min="0.8" max="1.8" step="0.05" value="1">' +
                '<span class="vwc-val">1.00×</span></span>');
            const lrange = lRow.querySelector('.vwc-fontrange');
            const lval = lRow.querySelector('.vwc-val');

            /* 段间距（句号换行时生效，满行换行时收起） */
            const pRow = makeStyleRow(diyBox, '段间距',
                '<span class="vwc-fontwrap"><input type="range" class="vwc-fontrange" min="0" max="24" step="1" value="0">' +
                '<span class="vwc-val">自动</span></span>');
            const prange = pRow.querySelector('.vwc-fontrange');
            const pval = pRow.querySelector('.vwc-val');

            /* 字体：字体族 / 字重 / 颜色 */
            const fontRow = makeStyleRow(diyBox, '字体', '');
            const fontWrap = document.createElement('span');
            fontWrap.className = 'vwc-fontwrap';
            fontRow.appendChild(fontWrap);
            const famPick = makeDiyDD(fontWrap, FAMILY_OPTS, 84, (val) => {
                const t = curTarget();
                if (!t) return;
                getTextCfg(t.key).family = val;
                persistDiy();
                syncTextUI();
                refreshOpts();
            });
            const wtPick = makeDiyDD(fontWrap, WEIGHT_OPTS, 82, (val) => {
                const t = curTarget();
                if (!t) return;
                getTextCfg(t.key).weight = val;
                persistDiy();
                syncTextUI();
                refreshOpts();
            });
            const colorInput = document.createElement('input');
            colorInput.type = 'color';
            colorInput.className = 'vwc-color';
            colorInput.value = '#273541';
            colorInput.title = '默认颜色（点此自定义）';
            fontWrap.appendChild(colorInput);
            colorInput.addEventListener('input', () => {
                const t = curTarget();
                if (!t) return;
                getTextCfg(t.key).color = colorInput.value;
                colorInput.classList.remove('is-auto');
                colorInput.title = '自定义文字颜色';
                persistDiy();
                refreshOpts();
            });

            /* 预设（一次调整全部文字块） */
            const presetRow = makeStyleRow(diyBox, '预设', '');
            const seg = document.createElement('span');
            seg.className = 'vwc-seg';
            presetRow.appendChild(seg);
            [['tight', '紧凑'], ['std', '标准'], ['loose', '宽松']].forEach(([id, label]) => {
                const b = document.createElement('button');
                b.type = 'button';
                b.dataset.preset = id;
                b.textContent = label;
                b.title = id === 'tight' ? '全部文字：字号-2、行距收紧、段间距 2px'
                    : (id === 'std' ? '全部文字：恢复该卡种的默认排版'
                        : '全部文字：字号+2、行距放宽、段间距 8px');
                b.addEventListener('click', () => {
                    textTargets.forEach(t => {
                        if (id === 'std') { textState.cfg[t.key] = blankTextCfg(t); return; }
                        const c = getTextCfg(t.key);
                        if (id === 'tight') { c.size = Math.max(8, t.base - 2); c.line = 0.88; c.gap = 2; }
                        else { c.size = Math.min(40, t.base + 2); c.line = 1.22; c.gap = 8; }
                    });
                    persistDiy();
                    syncTextUI();
                    refreshOpts();
                });
                seg.appendChild(b);
            });

            const syncTextUI = () => {
                const t = curTarget();
                if (!t) return;
                const cfg = getTextCfg(t.key);
                tPick.sync(t.key);
                wPick.sync(cfg.wrap || t.defWrap);
                famPick.sync(cfg.family || '');
                wtPick.sync(cfg.weight || '');
                const sizeVal = cfg.size || t.base;
                frange.value = String(Math.max(8, Math.min(40, sizeVal)));
                fnum.value = cfg.size ? String(cfg.size) : '';
                fauto.classList.toggle('on', !cfg.size);
                const lineVal = isFinite(cfg.line) ? cfg.line : 1;
                lrange.value = String(lineVal);
                lval.textContent = lineVal.toFixed(2) + '×';
                const isSentence = (cfg.wrap || t.defWrap) === 'sentence';
                pRow.style.display = isSentence ? '' : 'none';
                if (cfg.gap >= 0) {
                    prange.value = String(Math.max(0, Math.min(24, cfg.gap)));
                    pval.textContent = Math.round(cfg.gap) + 'px';
                } else {
                    prange.value = '0';
                    pval.textContent = '自动';
                }
                colorInput.value = cfg.color || '#273541';
                colorInput.classList.toggle('is-auto', !cfg.color);
                colorInput.title = cfg.color ? '自定义文字颜色' : '默认颜色（点此自定义）';
            };
            const setFontSize = (raw, clamp) => {
                const t = curTarget();
                if (!t) return;
                const cfg = getTextCfg(t.key);
                if (raw === '') { cfg.size = 0; syncTextUI(); persistDiy(); refreshOpts(); return; }
                let v = Number(raw);
                if (!isFinite(v)) return;
                if (v < 8 || v > 40) {
                    if (!clamp) return;
                    v = Math.max(8, Math.min(40, Math.round(v)));
                }
                cfg.size = Math.round(v);
                frange.value = String(cfg.size);
                fnum.value = String(cfg.size);
                fauto.classList.remove('on');
                persistDiy();
                refreshOpts();
            };
            frange.addEventListener('input', () => setFontSize(frange.value, false));
            fnum.addEventListener('input', () => {
                const v = fnum.value.trim();
                if (v === '') { setFontSize('', true); return; }
                if (!/^\d+$/.test(v)) return;
                const n = Number(v);
                if (n >= 8 && n <= 40) setFontSize(v, false);
            });
            fnum.addEventListener('change', () => setFontSize(fnum.value.trim(), true));
            fauto.addEventListener('click', () => {
                const t = curTarget();
                if (!t) return;
                getTextCfg(t.key).size = 0;
                syncTextUI();
                persistDiy();
                refreshOpts();
            });
            lrange.addEventListener('input', () => {
                const t = curTarget();
                if (!t) return;
                const v = Math.max(0.8, Math.min(1.8, Math.round(Number(lrange.value) * 100) / 100));
                getTextCfg(t.key).line = v;
                lval.textContent = v.toFixed(2) + '×';
                persistDiy();
                refreshOpts();
            });
            prange.addEventListener('input', () => {
                const t = curTarget();
                if (!t) return;
                const v = Math.max(0, Math.min(24, Math.round(Number(prange.value))));
                getTextCfg(t.key).gap = v;
                pval.textContent = v + 'px';
                persistDiy();
                refreshOpts();
            });
            syncTextUI();
        }

        /* —— 样式：布局（仅道具）/ 边框颜色 / 背景（自定义下拉，不用系统菜单） —— */
        const g4 = makeGroup('样式');
        if (isItem) {
            const layoutRow = makeStyleRow(g4, '布局', '');
            const LAYOUT_OPTS = [['portrait', '竖版图鉴卡'], ['landscape', '横版速查卡']];
            const ldd = document.createElement('div');
            ldd.className = 'vwc-dd';
            ldd.style.width = '132px';
            ldd.innerHTML = '<button type="button" class="vwc-dd-btn"><span>' +
                (LAYOUT_OPTS.find(x => x[0] === styleState.layout) || LAYOUT_OPTS[0])[1] +
                '</span><i class="fa-solid fa-chevron-down"></i></button><div class="vwc-dd-menu"></div>';
            layoutRow.appendChild(ldd);
            const lbtn = ldd.querySelector('.vwc-dd-btn');
            const lmenu = ldd.querySelector('.vwc-dd-menu');
            lmenu.style.minWidth = '132px';
            const closeLD = () => lmenu.classList.remove('open');
            LAYOUT_OPTS.forEach(([val, lab]) => {
                const optEl = document.createElement('div');
                optEl.className = 'vwc-dd-opt' + (val === styleState.layout ? ' sel' : '');
                optEl.textContent = lab;
                optEl.addEventListener('click', () => {
                    styleState.layout = val;
                    lbtn.querySelector('span').textContent = lab;
                    lmenu.querySelectorAll('.vwc-dd-opt').forEach(el => el.classList.remove('sel'));
                    optEl.classList.add('sel');
                    closeLD();
                    refreshOpts();
                });
                lmenu.appendChild(optEl);
            });
            lbtn.addEventListener('click', (e) => {
                e.stopPropagation();
                lmenu.classList.toggle('open');
                if (lmenu.classList.contains('open')) requestAnimationFrame(() => lmenu.scrollIntoView({ block: 'nearest' }));
            });
            document.addEventListener('click', closeLD);
            extraDDClosers.push(closeLD);
        }
        makeStyleRow(g4, '边框颜色', '<input type="color" class="vwc-color" value="' + (o.accent || '#4299e1') + '">');
        const bgRow = makeStyleRow(g4, '背景', '');
        const BG_OPTS = isTrait
            ? [['paper', '暖纸典藏'], ['gradient', '属性渐变'], ['deep', '深色底']]
            : (isMove
                ? [['ray', '属性色底'], ['gradient', '纯色浅底'], ['plain', '浅色纸面']]
                : (isItem ? [['ray', '陈列展台'], ['gradient', '纯渐变'], ['plain', '浅色纸面']] : [['ray', '属性光效'], ['gradient', '纯渐变'], ['plain', '浅色纸面']]));
        const dd = document.createElement('div');
        dd.className = 'vwc-dd';
        dd.innerHTML = '<button type="button" class="vwc-dd-btn"><span>' +
            (BG_OPTS.find(x => x[0] === styleState.bg) || BG_OPTS[0])[1] +
            '</span><i class="fa-solid fa-chevron-down"></i></button><div class="vwc-dd-menu"></div>';
        bgRow.appendChild(dd);
        const ddBtn = dd.querySelector('.vwc-dd-btn');
        const ddMenu = dd.querySelector('.vwc-dd-menu');
        const closeDD = () => ddMenu.classList.remove('open');
        BG_OPTS.forEach(([val, lab]) => {
            const optEl = document.createElement('div');
            optEl.className = 'vwc-dd-opt' + (val === styleState.bg ? ' sel' : '');
            optEl.textContent = lab;
            optEl.addEventListener('click', () => {
                styleState.bg = val;
                ddBtn.querySelector('span').textContent = lab;
                ddMenu.querySelectorAll('.vwc-dd-opt').forEach(el => el.classList.remove('sel'));
                optEl.classList.add('sel');
                closeDD();
                refreshOpts();
            });
            ddMenu.appendChild(optEl);
        });
        ddBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            ddMenu.classList.toggle('open');
            /* 打开下拉时若菜单底部被滚动区裁住，自动滚到刚好露出的位置 */
            if (ddMenu.classList.contains('open')) {
                requestAnimationFrame(() => ddMenu.scrollIntoView({ block: 'nearest' }));
            }
        });
        document.addEventListener('click', closeDD);
        if (isTrait && o.traitSprites.length) {
            const spRow = makeStyleRow(g4, '背景精灵', '');
            const sdd = document.createElement('div');
            sdd.className = 'vwc-dd';
            sdd.style.width = '132px';
            const curSp = o.traitSprites.find(sp => sp.id === traitSpriteState.id) || o.traitSprites[0];
            sdd.innerHTML = '<button type="button" class="vwc-dd-btn"><span>' + curSp.name +
                '</span><i class="fa-solid fa-chevron-down"></i></button><div class="vwc-dd-menu"></div>';
            spRow.appendChild(sdd);
            const sbtn = sdd.querySelector('.vwc-dd-btn');
            const smenu = sdd.querySelector('.vwc-dd-menu');
            smenu.style.minWidth = '132px';
            smenu.style.maxHeight = '190px';
            smenu.style.overflowY = 'auto';
            const closeSD = () => smenu.classList.remove('open');
            o.traitSprites.forEach(sp => {
                const optEl = document.createElement('div');
                optEl.className = 'vwc-dd-opt' + (sp.id === curSp.id ? ' sel' : '');
                optEl.textContent = sp.name;
                optEl.addEventListener('click', () => {
                    traitSpriteState.id = sp.id;
                    sbtn.querySelector('span').textContent = sp.name;
                    smenu.querySelectorAll('.vwc-dd-opt').forEach(el => el.classList.remove('sel'));
                    optEl.classList.add('sel');
                    closeSD();
                    refreshOpts();
                });
                smenu.appendChild(optEl);
            });
            sbtn.addEventListener('click', (e) => {
                e.stopPropagation();
                smenu.classList.toggle('open');
                if (smenu.classList.contains('open')) requestAnimationFrame(() => smenu.scrollIntoView({ block: 'nearest' }));
            });
            document.addEventListener('click', closeSD);
            extraDDClosers.push(closeSD);
        }
        mask._cleanupDD = () => {
            document.removeEventListener('click', closeDD);
            extraDDClosers.forEach(fn => document.removeEventListener('click', fn));
        };
        const colorInput = g4.querySelector('.vwc-color');
        colorInput.addEventListener('input', () => { styleState.accent = colorInput.value; refreshOpts(); });

        /* 导出倍率：1x/2x/3x，记住上次选择 */
        const scaleRow = makeStyleRow(g4, '导出倍率', '');
        const scaleSeg = document.createElement('span');
        scaleSeg.className = 'vwc-seg';
        scaleRow.appendChild(scaleSeg);
        const scaleBtns = [];
        [1, 2, 3].forEach(sc => {
            const b = document.createElement('button');
            b.type = 'button';
            b.dataset.scale = String(sc);
            b.textContent = sc + '×';
            b.title = sc === 1 ? '标准尺寸（导出更快）' : (sc === 2 ? '高清（默认）' : '超高清（像素最大）');
            b.classList.toggle('on', sc === exportScale);
            b.addEventListener('click', () => {
                exportScale = sc;
                scaleBtns.forEach(x => x.classList.toggle('on', Number(x.dataset.scale) === exportScale));
                persistDiy();
            });
            scaleBtns.push(b);
            scaleSeg.appendChild(b);
        });

        bodySec.classList.add('vwc-scroll');
        await refreshOpts();
    }

    async function save(opts, scale) {
        const o = normalize(opts);
        let cv = null;
        try { cv = await render(o, scale); } catch (e) { cv = null; }
        let blob = cv ? await toBlobSafe(cv) : null;
        if (!blob) {
            cv = await render(Object.assign({}, o, { image: '' }), scale);
            blob = await toBlobSafe(cv);
        }
        if (!blob) { toast('生成失败：浏览器拦住了图片，请稍后再试', 'error'); return; }

        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName(o);
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);

        if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) window.open(url, '_blank');
        toast('卡片已生成', 'success');
    }

    /* 有卡片入口的页面提前拉字体 CSS；没有卡片的页面不下载这几 MB 资源 */
    function initFontWarmup() {
        const hasCardEntry = () => !!document.querySelector('.card-share-btn, .trait-card-btn');
        if (hasCardEntry()) { injectFontCss(); return; }
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => {
                if (hasCardEntry()) injectFontCss();
            }, { once: true });
        }
    }
    initFontWarmup();

    window.VowmonCard = { render, open, save };
})();
