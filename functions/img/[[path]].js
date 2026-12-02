/**
 * 图片 CDN 代理（Cloudflare Pages Functions）
 *
 *   站点地址 /img/sprites/001.png
 *     -> 源站 raw.githubusercontent.com/luo029/vowmon_imgs/main/sprites/001.png
 *     -> 失败时回退 cdn.jsdelivr.net/gh/luo029/vowmon_imgs@main/sprites/001.png
 *
 * 为什么这么做：
 *  1. 图片仓库里的原图走 Cloudflare 边缘节点回源，之后的访问全部命中 CF 缓存，
 *     不再每次都去 GitHub（对国内网络更稳、更快）。
 *  2. 换图片仓库 / 换分支只改下面 UPSTREAMS 一处，前台 imgCdnBase 不用动。
 *  3. 图片内容不可变（按编号命名），所以可以给 1 年强缓存。
 *
 * 注意：只有 /img/* 会走到这个函数（见 _routes.json），其余静态文件不消耗函数额度。
 */

const UPSTREAMS = [
    'https://raw.githubusercontent.com/luo029/vowmon_imgs/main',
    'https://cdn.jsdelivr.net/gh/luo029/vowmon_imgs@main',
];

// 只代理图片，避免被当成通用代理滥用
const ALLOWED_EXT = /\.(png|jpe?g|webp|gif|svg|avif|bmp|ico)$/i;

// 7 天：图片访问绝大多数命中边缘缓存，访客浏览器也会长缓存（重复访问零请求，前台秒开）。
// 后台替换了同名图片想立刻生效：改 js/site-config.js 里的 imgVer 版本号，
// 全站图片 URL 带 ?v=新值，缓存键带 query，自动回源拿新图。
const CACHE_TTL = 604800;

function notFound(msg, status = 404, maxAge = 60) {
    return new Response(msg, {
        status,
        headers: {
            'content-type': 'text/plain; charset=utf-8',
            'cache-control': `public, max-age=${maxAge}`,
        },
    });
}

export async function onRequestGet(context) {
    const { params, request } = context;

    let path;
    try {
        const raw = Array.isArray(params.path) ? params.path.join('/') : (params.path || '');
        path = decodeURIComponent(raw || '');
    } catch {
        return notFound('Bad path', 400);
    }

    if (!path || path.includes('..') || !ALLOWED_EXT.test(path)) {
        return notFound('Not Found');
    }

    // 先查 CF 边缘缓存（命中时零回源）。缓存键带 query，方便用 ?v=xxx 手动破缓存。
    const cache = caches.default;
    const search = new URL(request.url).search;
    const cacheKey = new Request(new URL('/__img/' + path + search, request.url).toString(), { method: 'GET' });
    const cached = await cache.match(cacheKey);
    if (cached) return cached;

    // 回源 URL 带一次性 cache-bust：Cloudflare 的 cf.cacheEverything 会把上游 404 也缓存
    // （最长 7 天），新图入库后旧 URL 的负缓存会让代理持续 404。成功结果仍由上面的
    // Cache API 按 CACHE_TTL 缓存，正常情况下不会反复回源。
    const upstreamBust = '?v=' + Date.now().toString(36);

    // WebP 优先：同名 .webp 存在则用（体积约为 PNG 的 1/6），不存在继续用原图。
    // 仓库图片按编号命名，webp 由后台上传时自动生成（image-utils.js）。
    const webpPath = path.replace(/\.(png|jpe?g|bmp)$/i, '.webp');
    if (webpPath !== path) {
        for (const base of UPSTREAMS) {
            let up;
            try {
                up = await fetch(`${base}/${webpPath}${upstreamBust}`, { cf: { cacheEverything: true, cacheTtl: CACHE_TTL } });
            } catch { continue; }
            if (up.ok && up.body) {
                const res = new Response(up.body, {
                    status: 200,
                    headers: {
                        'content-type': 'image/webp',
                        'cache-control': `public, max-age=${CACHE_TTL}, immutable`,
                        'access-control-allow-origin': '*',
                        'x-img-source': base.includes('jsdelivr') ? 'jsdelivr' : 'github',
                        'x-img-format': 'webp',
                    },
                });
                context.waitUntil(cache.put(cacheKey, res.clone()));
                return res;
            }
        }
    }

    for (const base of UPSTREAMS) {
        let upstream;
        try {
            upstream = await fetch(`${base}/${path}${upstreamBust}`, {
                cf: { cacheEverything: true, cacheTtl: CACHE_TTL },
            });
        } catch {
            continue;
        }
        if (!upstream.ok || !upstream.body) continue;

        const res = new Response(upstream.body, {
            status: 200,
            headers: {
                'content-type': upstream.headers.get('content-type') || 'image/png',
                'cache-control': `public, max-age=${CACHE_TTL}, immutable`,
                'access-control-allow-origin': '*',
                'x-img-source': base.includes('jsdelivr') ? 'jsdelivr' : 'github',
            },
        });

        context.waitUntil(cache.put(cacheKey, res.clone()));
        return res;
    }

    // 两边都挂了：短缓存 404，避免把失败结果长期钉在边缘
    return notFound('Image not found', 404, 60);
}
