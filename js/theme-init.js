/* 后台等无导航页的轻量主题初始化：在 CSS 前把 localStorage / 系统主题落到 <html>。 */
(function () {
    var key = 'vowmon-theme';
    var mode = 'auto';
    try { mode = localStorage.getItem(key) || 'auto'; } catch (e) { }
    if (mode !== 'light' && mode !== 'dark' && mode !== 'auto') mode = 'auto';
    var dark = mode === 'dark' || (mode === 'auto' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    document.documentElement.setAttribute('data-theme-mode', mode);
}());
