(function () {
    'use strict';

    var cfg = window.VOWMON_SITE_CONFIG || {};
    var BASES = [
        String(cfg.dataCdnBase || '').replace(/\/+$/, ''),
        'https://cdn.jsdelivr.net/gh/luo029/vowmon_data@main',
        'https://raw.githubusercontent.com/luo029/vowmon_data/main'
    ].filter(Boolean);

    var CACHE_KEY = 'vowmon_myth_data_cache_v1';
    var CACHE_TTL = 5 * 60 * 1000;
    var promise = null;
    var bootEl = null;

    function validData(data) {
        return !!(data && Array.isArray(data.deities) && Array.isArray(data.pantheons));
    }

    function readCache() {
        try {
            var raw = sessionStorage.getItem(CACHE_KEY);
            if (!raw) return null;
            var bag = JSON.parse(raw);
            if (!bag || !bag.ts || Date.now() - bag.ts > CACHE_TTL) return null;
            return validData(bag.data) ? bag.data : null;
        } catch (e) {
            return null;
        }
    }

    function writeCache(data) {
        try {
            var json = JSON.stringify(data);
            // 约 1.2MB；超出配额或浏览器禁用 sessionStorage 时静默跳过，不影响加载
            if (json.length > 3500000) return;
            sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), data: data }));
        } catch (e) { /* 忽略配额 / 隐私模式报错 */ }
    }

    function showBoot() {
        if (bootEl || !document.body) return;
        if (!document.getElementById('myth-boot-style')) {
            var st = document.createElement('style');
            st.id = 'myth-boot-style';
            st.textContent = '@keyframes mythSpin{to{transform:rotate(360deg)}}';
            document.head.appendChild(st);
        }
        bootEl = document.createElement('div');
        bootEl.id = 'myth-boot';
        bootEl.setAttribute('style', 'position:fixed;inset:0;z-index:99999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#fff;color:#6b7280;font:600 14px/1.6 system-ui,-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif');
        bootEl.innerHTML = '<div style="width:34px;height:34px;border-radius:50%;border:3px solid #f3e7cf;border-top-color:#c79a3e;animation:mythSpin .7s linear infinite"></div><div>正在加载神话数据…</div>';
        document.body.appendChild(bootEl);
    }

    function hideBoot() {
        if (!bootEl) return;
        if (bootEl.parentNode) bootEl.parentNode.removeChild(bootEl);
        bootEl = null;
    }

    function failBoot(err) {
        if (!bootEl) return;
        bootEl.innerHTML = '<div style="font-size:15px;font-weight:800;color:#b34a2e">神话数据加载失败</div>' +
            '<div style="max-width:520px;text-align:center;line-height:1.7">' + String(err && err.message || err) + '</div>' +
            '<button id="myth-boot-retry" style="margin-top:6px;padding:8px 18px;border:0;border-radius:999px;background:#c79a3e;color:#fff;font-weight:700;cursor:pointer">重新加载</button>';
        var btn = bootEl.querySelector('#myth-boot-retry');
        if (btn) btn.onclick = function () { location.reload(); };
    }

    async function fetchOne(base) {
        var res = await fetch(base + '/reference/myth-data.json');
        if (!res.ok) throw new Error(base + ' HTTP ' + res.status);
        var data = await res.json();
        if (!validData(data)) {
            throw new Error(base + ' 数据结构不正确');
        }
        return data;
    }

    function load(opts) {
        var silent = !!(opts && opts.silent);
        if (!promise) {
            var cached = readCache();
            if (cached) {
                window.MYTH_DATA = cached;
                promise = Promise.resolve(cached);
                return promise;
            }
            promise = (async function () {
                var lastErr;
                for (var i = 0; i < BASES.length; i++) {
                    try {
                        var data = await fetchOne(BASES[i]);
                        writeCache(data);
                        return data;
                    }
                    catch (e) { lastErr = e; }
                }
                throw lastErr || new Error('全部数据源不可用');
            })();
        }
        if (!silent) showBoot();
        return promise.then(function (data) {
            window.MYTH_DATA = data;
            if (!silent) hideBoot();
            return data;
        }, function (err) {
            if (!silent) failBoot(err);
            throw err;
        });
    }

    window.MythData = {
        load: load,
        reset: function () { promise = null; }
    };
})();
