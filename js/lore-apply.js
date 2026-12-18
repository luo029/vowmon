/**
 * 页面内容替换器（世界观文本块 CMS 化的渲染端）
 *
 * 数据来自数据仓库的 book/lore-data.json（经 data-loader 加载进 window.allLoreBlocks）：
 *   { "pages": [...], "blocks": { "ranks.c1": { "label": "…", "html": "…" } } }
 *
 * 页面里带 data-lore="页.序" 属性的元素，其 innerHTML 会被 JSON 里的 html 覆盖；
 * 没有对应键 / 数据加载失败时，保留 HTML 里写死的内置文本作为兜底。
 *
 * 替换完成后广播 vowmon:lore-applied 事件，
 * 需要在替换后重新处理文本的脚本（如元域演化史的【属性】胶囊渲染）监听它即可。
 */
(function () {
    'use strict';

    /**
     * 显示层去装饰性英文：数据里的词条偶尔夹带 <span class="post-en">GRAND CROWN</span>、
     * <small>BODY</small>、STEP 1 这类英文小字，这里在渲染时摘掉 / 换成中文，
     * 不改数据本身，后台词条编辑看到的仍是原样。
     */
    function stripDecor(html) {
        var box = document.createElement('div');
        box.innerHTML = html;

        // 1) 整块英文小标签：post-en / sec-en / lore-en / en
        var marks = box.querySelectorAll('.post-en, .sec-en, .lore-en, .en, .en-sub');
        for (var i = 0; i < marks.length; i++) {
            if (marks[i].parentNode) marks[i].parentNode.removeChild(marks[i]);
        }

        // 2) 只有大写英文的 <small>（如「肉身 <small>BODY</small>」）
        var smalls = box.querySelectorAll('small');
        for (var j = 0; j < smalls.length; j++) {
            var st = (smalls[j].textContent || '').trim();
            if (st && /^[A-Za-z][A-Za-z&.'’\-\/ ]*$/.test(st) && smalls[j].parentNode) {
                smalls[j].parentNode.removeChild(smalls[j]);
            }
        }

        var out = box.innerHTML.replace(/\bSTEP\s*(\d+)\b/g, '第 $1 步');

        // 3) 中文后面挂着「· ALL CAPS」的尾巴
        out = out.replace(/([\u4e00-\u9fa5）】」】])\s*[·・]\s*[A-Z][A-Z0-9&.'’\-\/ ]*(?=<|$)/g, '$1');
        return out;
    }

    function apply() {
        var map = window.allLoreBlocks;
        if (!map || typeof map !== 'object') return;
        var nodes = document.querySelectorAll('[data-lore]');
        for (var i = 0; i < nodes.length; i++) {
            var key = nodes[i].getAttribute('data-lore');
            var item = map[key];
            if (item && typeof item.html === 'string') {
                nodes[i].innerHTML = stripDecor(item.html);
            }
        }
        try {
            document.dispatchEvent(new CustomEvent('vowmon:lore-applied'));
        } catch (e) { /* ignore */ }
    }

    window.applyLoreContent = apply;

    // 任何来源的 lore 数据更新（首次加载 / 后台保存广播 / 跨标签页）都重新替换
    document.addEventListener('vowmon:data-changed', function (e) {
        if (e && e.detail && e.detail.key === 'lore') apply();
    });

    function boot() {
        if (!(window.VowmonData && typeof window.VowmonData.softReady === 'function')) return;
        // 静默加载：不显示加载遮罩，失败也不弹错误页（页面有内置兜底文本）
        window.VowmonData.softReady(['lore']).then(apply).catch(function () { /* 保持内置文本 */ });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();
