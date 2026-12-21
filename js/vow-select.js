/* ==========================================================================
   Vowmon 自定义下拉选择组件 vow-select
   --------------------------------------------------------------------------
   为什么要有它：原生 <select> 弹出的下拉菜单是操作系统样式的「系统弹窗」，
   无法配色、无法带说明文字、移动端更丑。本组件用纯 Vue 自绘菜单，
   视觉与站点弹窗（css/dialog.css）一致。

   用法（后台页面在 createApp 后注册）：
     const app = createApp({ ... });
     app.component('vow-select', window.VowSelect);
     app.mount('#app');

     <vow-select v-model="form.ownerId" :options="ownerOptions"
                 placeholder="（未定 / 无主）"></vow-select>

   options 支持两种形式：
     ['雄', '雌']                                    → 纯字符串
     [{ value: '怕寂寞', label: '怕寂寞', hint: '+攻击 -防御' }]
   注意：in-DOM 模板里必须写 <vow-select ...></vow-select>，不能自闭合。
   ========================================================================== */
(function () {
    'use strict';
    if (window.VowSelect) return;

    window.VowSelect = {
        name: 'VowSelect',
        props: {
            modelValue: { type: String, default: '' },
            options: { type: Array, default: function () { return []; } },
            placeholder: { type: String, default: '请选择' },
            disabled: { type: Boolean, default: false },
            creatable: { type: Boolean, default: false },
            searchable: { type: Boolean, default: false }
        },
        emits: ['update:modelValue'],
        data: function () { return { open: false, keyword: '', typing: false }; },
        computed: {
            list: function () {
                return (this.options || []).map(function (o) {
                    if (typeof o === 'string') return { value: o, label: o, hint: '' };
                    return {
                        value: String(o.value),
                        label: String(o.label != null ? o.label : o.value),
                        hint: o.hint || ''
                    };
                });
            },
            menuList: function () {
                var src = this.list;
                if (this.searchable && this.keyword.trim()) {
                    var k = this.keyword.trim().toLowerCase();
                    src = src.filter(function (o) {
                        return (o.label + ' ' + o.hint).toLowerCase().indexOf(k) >= 0;
                    });
                }
                if (!this.creatable) return src;
                /* 只有「正在往输入框里打字」时才把输入内容当过滤词；
                   选完一项只是点开看列表，要列全部选项，不能只剩选中的那一项 */
                if (!this.typing) return src;
                var q = String(this.modelValue || '').trim().toLowerCase();
                if (!q) return src;
                return src.filter(function (o) { return o.label.toLowerCase().includes(q); }).slice(0, 8);
            },
            /* 自填模式下没匹配到：把已有选项也列出来，避免用户以为「下拉坏了」 */
            fallbackList: function () {
                if (!this.creatable || this.menuList.length) return [];
                return this.list.slice(0, 6);
            },
            current: function () {
                var v = this.modelValue;
                return this.list.find(function (o) { return o.value === v; }) || null;
            }
        },
        methods: {
            closeMenu: function () { this.open = false; this.keyword = ''; this.typing = false; },
            toggle: function () {
                if (this.disabled) return;
                if (this.open) { this.closeMenu(); return; }
                this.keyword = ''; this.typing = false; this.open = true;
            },
            onFocus: function () {
                if (this.disabled || this.open) return;
                this.typing = false; this.open = true;
            },
            pick: function (o) { this.$emit('update:modelValue', o.value); this.closeMenu(); },
            onType: function (e) {
                this.$emit('update:modelValue', e.target.value);
                this.typing = true;
                this.open = true;
            },
            clearSearch: function () {
                this.keyword = '';
                var self = this;
                this.$nextTick(function () {
                    if (self.$refs.searchInput) self.$refs.searchInput.focus();
                });
            },
            onDoc: function (e) {
                if (this.open && this.$el && !this.$el.contains(e.target)) this.closeMenu();
            },
            onKey: function (e) {
                if (e.key === 'Escape' && this.open) { e.stopPropagation(); this.closeMenu(); }
            }
        },
        mounted: function () {
            /* 捕获阶段监听：弹窗根节点上有 @click.stop，冒泡到不了 document，
               只有捕获阶段（document -> 目标）才能在 .stop 拦截前收到事件。
               pointerdown + click 双保险：按下别的区域立刻收起菜单。 */
            document.addEventListener('pointerdown', this.onDoc, true);
            document.addEventListener('click', this.onDoc, true);
        },
        unmounted: function () {
            document.removeEventListener('pointerdown', this.onDoc, true);
            document.removeEventListener('click', this.onDoc, true);
        },
        template:
            '<div class="vsel" :class="{ open: open, disabled: disabled }" @keydown="onKey">' +
            '  <input v-if="creatable" type="text" class="vsel-trigger vsel-input" :value="modelValue" :placeholder="placeholder" :disabled="disabled" @input="onType" @focus="onFocus" @click="onFocus">' +
            '  <button v-else type="button" class="vsel-trigger" :disabled="disabled" @click.stop="toggle">' +
            '    <span class="vsel-label" v-if="current">{{ current.label }}<small class="vsel-hint" v-if="current.hint">{{ current.hint }}</small></span>' +
            '    <span class="vsel-placeholder" v-else>{{ placeholder }}</span>' +
            '    <i class="fa-solid fa-chevron-down vsel-arrow"></i>' +
            '  </button>' +
            '  <transition name="vsel">' +
            '    <div class="vsel-menu" v-if="open">' +
            '      <div class="vsel-searchwrap" v-if="searchable" @click.stop>' +
            '        <i class="fa-solid fa-magnifying-glass vsel-searchicon" aria-hidden="true"></i>' +
            '        <input ref="searchInput" class="vsel-search" v-model="keyword" type="text" inputmode="search" autocomplete="off" spellcheck="false" placeholder="搜索选项…">' +
            '        <button type="button" class="vsel-searchclear" v-if="keyword" @click.stop="clearSearch" aria-label="清空搜索" title="清空搜索"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>' +
            '      </div>' +
            '      <div class="vsel-opt" v-for="o in menuList" :key="o.value"' +
            '           :class="{ on: o.value === modelValue }" @click.stop="pick(o)">' +
            '        <span class="vsel-opt-label">{{ o.label }}<small class="vsel-hint" v-if="o.hint">{{ o.hint }}</small></span>' +
            '        <i class="fa-solid fa-check vsel-opt-check" v-if="o.value === modelValue"></i>' +
            '      </div>' +
            '      <div class="vsel-empty" v-if="!menuList.length">' +
            '        <template v-if="list.length">{{ creatable ? \'无匹配，直接使用「\' + modelValue + \'」\' : \'没有匹配项\' }}</template>' +
            '        <template v-else>{{ creatable ? \'还没有可选项，直接输入即新建\' : \'暂无可选项\' }}</template>' +
            '      </div>' +
            '      <div class="vsel-opt" v-for="o in fallbackList" :key="\'fb\' + o.value" @click.stop="pick(o)">' +
            '        <span class="vsel-opt-label">{{ o.label }}<small class="vsel-hint" v-if="o.hint">{{ o.hint }}</small></span>' +
            '        <i class="fa-solid fa-check vsel-opt-check" v-if="o.value === modelValue"></i>' +
            '      </div>' +
            '    </div>' +
            '  </transition>' +
            '</div>'
    };
})();
