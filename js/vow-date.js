/* ==========================================================================
   Vowmon 日期 / 章节输入组件
   --------------------------------------------------------------------------
   1. vow-date   精灵历日期选择器（12 个月 × 30 天，开局 2333-03-01）
      用法：<vow-date v-model="form.contractDate"></vow-date>
      存储格式：YYYY-MM-DD（兼容旧数据里的 2333.3.4 / 九牧历… 文本）
   2. vow-chapter 章节数字框
      用法：<vow-chapter v-model="m.chapter"></vow-chapter>
      只显示纯数字，存回「第X章」；兼容旧值「第 12 章」。
   依赖：window.VowmonStore.getMirror('intelStory') 可读取当前故事日（没有则回退 2333-03-01）。
   样式：site/css/vow-date.css
   ========================================================================== */
(function () {
    'use strict';
    if (window.VowDate && window.VowChapter) return;

    var MONTHS = 12;
    var MONTH_DAYS = 30;
    var FALLBACK_DAY = '2333-03-01';

    function pad(n) {
        n = String(Math.abs(Math.floor(Number(n) || 0)));
        while (n.length < 2) n = '0' + n;
        return n;
    }

    /* 接受 2333-03-04 / 2333.3.4 / 2333/3/4；月份 1-12、日 1-30（精灵历每月 30 天） */
    function parseDate(value) {
        var m = /^(-?\d{1,6})[-./](\d{1,2})[-./](\d{1,2})$/.exec(String(value || '').trim());
        if (!m) return null;
        var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
        if (mo < 1 || mo > MONTHS || d < 1 || d > MONTH_DAYS) return null;
        return { y: y, m: mo, d: d };
    }

    function keyOf(o) {
        return o.y + '-' + pad(o.m) + '-' + pad(o.d);
    }

    function labelOf(value) {
        var p = parseDate(value);
        if (!p) return String(value || '');
        return p.y + ' 年 ' + p.m + ' 月 ' + p.d + ' 日';
    }

    function compactLabelOf(value) {
        var p = parseDate(value);
        if (!p) return String(value || '');
        return p.y + '.' + p.m + '.' + p.d;
    }

    function storyDay() {
        try {
            var mirror = window.VowmonStore && window.VowmonStore.getMirror
                ? window.VowmonStore.getMirror('intelStory') : null;
            var d = mirror && mirror.story && mirror.story.current;
            if (parseDate(d)) return d;
        } catch (e) { /* 没加载数据时静默回退 */ }
        return FALLBACK_DAY;
    }

    /* 导出给其它后台脚本使用（如自动补录编号历程时用当前故事日） */
    window.VowDateUtil = {
        parse: parseDate,
        key: keyOf,
        label: labelOf,
        compact: compactLabelOf,
        today: storyDay,
        FALLBACK: FALLBACK_DAY
    };

    window.VowDate = {
        name: 'VowDate',
        props: {
            modelValue: { type: String, default: '' },
            placeholder: { type: String, default: '选择日期' },
            compact: { type: Boolean, default: false },
            clearable: { type: Boolean, default: true },
            disabled: { type: Boolean, default: false },
            defaultDate: { type: String, default: '' }
        },
        emits: ['update:modelValue'],
        data: function () {
            return {
                open: false,
                viewY: 2333,
                viewM: 3,
                popPos: { left: '0px', top: '0px' }
            };
        },
        computed: {
            parsed: function () { return parseDate(this.modelValue); },
            label: function () {
                if (!this.modelValue) return '';
                return this.compact ? compactLabelOf(this.modelValue) : labelOf(this.modelValue);
            }
        },
        methods: {
            fallbackDate: function () {
                var d = parseDate(this.defaultDate) || parseDate(storyDay()) || parseDate(FALLBACK_DAY);
                return d || { y: 2333, m: 3, d: 1 };
            },
            todayKey: function () { return storyDay(); },
            todayShort: function () {
                var p = parseDate(storyDay());
                return p ? (p.m + '.' + p.d) : '';
            },
            toggle: function () {
                if (this.disabled) return;
                if (this.open) { this.close(); return; }
                var p = this.parsed || this.fallbackDate();
                this.viewY = p.y;
                this.viewM = p.m;
                this.open = true;
                var self = this;
                this.$nextTick(function () { self.position(); });
            },
            close: function () {
                this.open = false;
            },
            position: function () {
                var trigger = this.$refs.trigger;
                var pop = this.$refs.pop;
                if (!trigger) return;
                var rect = trigger.getBoundingClientRect();
                var vw = window.innerWidth || document.documentElement.clientWidth || 1280;
                var vh = window.innerHeight || document.documentElement.clientHeight || 720;
                var w = Math.min(316, vw - 16);
                var h = pop && pop.offsetHeight ? pop.offsetHeight : 388;
                var left = Math.max(8, Math.min(rect.left, vw - w - 8));
                var top = rect.bottom + 8;
                if (top + h > vh - 8) top = rect.top - h - 8;
                if (top < 8) top = Math.max(8, Math.min(rect.bottom + 8, vh - h - 8));
                this.popPos = { left: left + 'px', top: top + 'px' };
            },
            shiftYear: function (delta) {
                this.viewY = Math.max(1, Math.min(9999, this.viewY + delta));
            },
            shiftMonth: function (delta) {
                var idx = this.viewY * MONTHS + (this.viewM - 1) + delta;
                var y = Math.floor(idx / MONTHS);
                var m = idx - y * MONTHS + 1;
                if (y < 1 || y > 9999) return;
                this.viewY = y;
                this.viewM = m;
            },
            isSelected: function (d) {
                var p = this.parsed;
                return !!p && p.y === this.viewY && p.m === this.viewM && p.d === d;
            },
            isToday: function (d) {
                var p = parseDate(storyDay());
                return !!p && p.y === this.viewY && p.m === this.viewM && p.d === d;
            },
            pickDay: function (d) {
                this.$emit('update:modelValue', keyOf({ y: this.viewY, m: this.viewM, d: d }));
                this.close();
            },
            pickToday: function () {
                var p = parseDate(storyDay()) || this.fallbackDate();
                this.$emit('update:modelValue', keyOf(p));
                this.close();
            },
            clear: function () {
                this.$emit('update:modelValue', '');
                this.close();
            },
            onViewportChange: function () {
                if (!this.open) return;
                var self = this;
                if (this._raf) return;
                this._raf = window.requestAnimationFrame(function () {
                    self._raf = 0;
                    self.position();
                });
            },
            onDoc: function (e) {
                if (!this.open) return;
                var t = e.target;
                if (this.$el && this.$el.contains(t)) return;
                if (this.$refs.pop && this.$refs.pop.contains(t)) return;
                this.close();
            },
            onKey: function (e) {
                if (e.key === 'Escape' && this.open) {
                    e.stopPropagation();
                    this.close();
                    if (this.$refs.trigger) this.$refs.trigger.focus();
                }
            }
        },
        mounted: function () {
            this._onScroll = this.onViewportChange.bind(this);
            this._onResize = this.onViewportChange.bind(this);
            document.addEventListener('pointerdown', this.onDoc, true);
            document.addEventListener('click', this.onDoc, true);
            window.addEventListener('scroll', this._onScroll, true);
            window.addEventListener('resize', this._onResize);
        },
        unmounted: function () {
            document.removeEventListener('pointerdown', this.onDoc, true);
            document.removeEventListener('click', this.onDoc, true);
            window.removeEventListener('scroll', this._onScroll, true);
            window.removeEventListener('resize', this._onResize);
            if (this._raf) window.cancelAnimationFrame(this._raf);
        },
        template:
            '<div class="vdate" :class="{ open: open, compact: compact, disabled: disabled }" @keydown="onKey">' +
            '  <button ref="trigger" type="button" class="vdate-trigger" :disabled="disabled" @click.stop="toggle" aria-haspopup="dialog" :aria-expanded="open ? \'true\' : \'false\'">' +
            '    <i class="fa-solid fa-calendar-days vdate-ico" aria-hidden="true"></i>' +
            '    <span class="vdate-text" v-if="modelValue">{{ label }}</span>' +
            '    <span class="vdate-ph" v-else>{{ placeholder }}</span>' +
            '    <i class="fa-solid fa-chevron-down vdate-arrow" aria-hidden="true"></i>' +
            '  </button>' +
            '  <teleport to="body">' +
            '    <transition name="vd">' +
            '      <div v-if="open" ref="pop" class="vd-pop" :style="popPos" role="dialog" aria-label="选择精灵历日期" @pointerdown.stop @click.stop>' +
            '        <div class="vd-head">' +
            '          <button type="button" class="vd-year-nav" @click="shiftYear(-1)" title="上一年" aria-label="上一年"><i class="fa-solid fa-angles-left"></i></button>' +
            '          <div class="vd-heading">' +
            '            <span class="vd-era">精灵历</span>' +
            '            <strong class="vd-year font-num">{{ viewY }}<small>年</small></strong>' +
            '          </div>' +
            '          <button type="button" class="vd-year-nav" @click="shiftYear(1)" title="下一年" aria-label="下一年"><i class="fa-solid fa-angles-right"></i></button>' +
            '        </div>' +
            '        <div class="vd-month-bar">' +
            '          <button type="button" class="vd-mnav" @click="shiftMonth(-1)" title="上个月" aria-label="上个月"><i class="fa-solid fa-chevron-left"></i></button>' +
            '          <span class="vd-month-title"><b class="font-num">{{ viewM }}</b> 月</span>' +
            '          <button type="button" class="vd-mnav" @click="shiftMonth(1)" title="下个月" aria-label="下个月"><i class="fa-solid fa-chevron-right"></i></button>' +
            '        </div>' +
            '        <div class="vd-months" role="group" aria-label="月份">' +
            '          <button type="button" v-for="m in 12" :key="m" class="vd-mchip" :class="{ on: m === viewM }" @click="viewM = m" :title="m + \' 月\'">{{ m }}</button>' +
            '        </div>' +
            '        <div class="vd-days" role="group" aria-label="日期">' +
            '          <button type="button" v-for="d in 30" :key="d" class="vd-day" :class="{ sel: isSelected(d), today: isToday(d) }" @click="pickDay(d)">{{ d }}</button>' +
            '        </div>' +
            '        <div class="vd-foot">' +
            '          <button type="button" class="vd-today-btn" @click="pickToday"><i class="fa-solid fa-location-crosshairs" aria-hidden="true"></i> 今天 <span class="font-num">{{ todayShort() }}</span></button>' +
            '          <button type="button" class="vd-clear-btn" v-if="clearable && modelValue" @click="clear">清除</button>' +
            '        </div>' +
            '      </div>' +
            '    </transition>' +
            '  </teleport>' +
            '</div>'
    };

    window.VowChapter = {
        name: 'VowChapter',
        props: {
            modelValue: { type: String, default: '' },
            placeholder: { type: String, default: '章号' },
            disabled: { type: Boolean, default: false }
        },
        emits: ['update:modelValue'],
        computed: {
            digits: function () {
                return String(this.modelValue || '').replace(/\D/g, '').slice(0, 4);
            }
        },
        methods: {
            emitDigits: function (raw) {
                raw = String(raw || '').replace(/\D/g, '').slice(0, 4);
                this.$emit('update:modelValue', raw ? ('第' + raw + '章') : '');
                return raw;
            },
            onInput: function (e) {
                e.target.value = this.emitDigits(e.target.value);
            },
            bump: function (delta) {
                if (this.disabled) return;
                var n = Math.max(1, (Number(this.digits) || 0) + delta);
                this.emitDigits(String(n));
            }
        },
        template:
            '<div class="vchap" :class="{ disabled: disabled }">' +
            '  <span class="vchap-pre">第</span>' +
            '  <input class="vchap-input font-num" type="text" inputmode="numeric" maxlength="4" autocomplete="off" spellcheck="false" :value="digits" :placeholder="placeholder" :disabled="disabled" @input="onInput" @keydown.up.prevent="bump(1)" @keydown.down.prevent="bump(-1)">' +
            '  <span class="vchap-post">章</span>' +
            '</div>'
    };
})();