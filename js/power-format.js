/* 威力显示：数字（含 0）原样输出，空值才用占位符。 */
(function (root) {
    function isPowerEmpty(power) {
        return power === null || power === undefined || power === '';
    }

    function formatPower(power, emptyText) {
        if (isPowerEmpty(power)) return emptyText === undefined ? '—' : emptyText;
        return String(power);
    }

    function hasPower(power) {
        return !isPowerEmpty(power);
    }

    root.VowPower = {
        isPowerEmpty: isPowerEmpty,
        formatPower: formatPower,
        hasPower: hasPower
    };
})(window);
