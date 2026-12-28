/* ==========================================================================
   Vowmon Wiki 后台 —— 情报台（故事日 / 四板块 / 信源 / 私信）
   --------------------------------------------------------------------------
   数据链路：
     编辑 -> 自动存草稿 localStorage（vowmon_intel_draft）
          -> VowmonStore.save('intelStory' / 'intelSources') 写本机镜像（前台 story 立即生效）
          -> 「一键同步」把改动推到 vowmon_data 仓库（按月分文件）
   正式文件：intel/story.json / intel/sources.json /
             intel/boards/YYYY-MM.json / intel/dm/YYYY-MM.json
   注意：这里只存事实（日期、文本、兑现状态），当天是否交手 / 每天固定 3 条上限
        全部由 js/intel-core.js 的 IntelState 现算，前台与本页共用同一套口径。
   ========================================================================== */

const { createApp, ref, computed, watch, onMounted } = Vue;

const DRAFT_KEY = 'vowmon_intel_draft';
const TIER_KEYS = ['top', 'blast', 'hot'];
const BOARD_KEYS = ['gossip', 'contest', 'resource', 'manual'];

function emptyBoards() {
    const o = {};
    BOARD_KEYS.forEach(function (b) {
        o[b] = {};
        TIER_KEYS.forEach(function (t) { o[b][t] = { text: '', used: 'open', note: '' }; });
    });
    return o;
}

function clone(v) { return JSON.parse(JSON.stringify(v)); }

VowmonData.ready(['intelStory', 'intelSources', 'vows', 'characters', 'individuals'], { fresh: true }).then(function () {

const app = createApp({
    setup() {
        /* ---------------------------------------------------------- 同步配置 */
        const config = ref({ token: '', owner: '', dataRepos: 'vowmon_data' });
        const isSyncing = ref(false);

        /* ------------------------------------------------------------ 状态 */
        const story = ref({ start: '2333-03-01', current: '2333-03-01' });
        const sources = ref([]);
        const months = ref({});
        const boardDate = ref('');
        const newBattle = ref({});
        const savedSnapshot = ref('');
        const syncedSnapshot = ref('');
        const hasDraft = ref(false);
        const editNotice = ref(false);
        const hydrated = ref(false);

        const dmFrom = ref('');
        const dmDate = ref('');
        const dmText = ref('');
        const srcQ = ref('');
        const dmQ = ref('');
        const editSrc = ref(-1);

        const vows = ref((typeof allVowsData !== 'undefined' && allVowsData) || []);
        const characters = ref((typeof allCharactersData !== 'undefined' && allCharactersData) || []);
        const individuals = ref((typeof allIndividualsData !== 'undefined' && allIndividualsData) || []);

        const boardMeta = IntelMeta.BOARDS;
        const tiers = IntelMeta.TIERS;

        /* ---------------------------------------------------------- 派生信息 */
        const currentLabel = computed(function () {
            return IntelCal.valid(story.value.current) ? IntelCal.label(story.value.current) : '日期无效';
        });
        const dayNo = computed(function () {
            const n = IntelCal.diffDays(story.value.start, story.value.current);
            return (n === null || n < 0) ? 0 : n + 1;
        });
        const boardDateLabel = computed(function () {
            return IntelCal.valid(boardDate.value) ? IntelCal.label(boardDate.value) : '日期无效';
        });
        const monthKeys = computed(function () {
            return Object.keys(months.value).sort().filter(function (mk) {
                const pack = months.value[mk] || {};
                const b = (pack.boards && pack.boards.days) || {};
                const d = (pack.dm && pack.dm.days) || {};
                return Object.keys(b).length || Object.keys(d).length;
            });
        });

        /* ------------------------------------------------------------ 月份 */
        function ensureMonth(mk) {
            if (!mk) return null;
            if (!months.value[mk]) months.value[mk] = IntelData.emptyMonth(mk);
            const pack = months.value[mk];
            if (!pack.boards) pack.boards = IntelData.emptyMonth(mk);
            if (!pack.dm) pack.dm = IntelData.emptyMonth(mk);
            if (!pack.boards.days) pack.boards.days = {};
            if (!pack.dm.days) pack.dm.days = {};
            return pack;
        }

        function dayBoards(dateStr, create) {
            if (!IntelCal.valid(dateStr)) return null;
            const mk = IntelCal.monthKey(dateStr);
            const pack = ensureMonth(mk);
            if (!pack.boards.days[dateStr]) {
                if (!create) return null;
                pack.boards.days[dateStr] = emptyBoards();
            }
            const day = pack.boards.days[dateStr];
            BOARD_KEYS.forEach(function (b) {
                if (!day[b]) day[b] = {};
                TIER_KEYS.forEach(function (t) {
                    if (!day[b][t]) day[b][t] = { text: '', used: 'open', note: '' };
                });
            });
            return day;
        }

        /* 模板里直接改 cell(...) 的字段：先建好结构再返回对象 */
        function cell(boardKey, tierKey) {
            const day = dayBoards(boardDate.value, true);
            if (!day) return { text: '', used: 'open', note: '' };
            return day[boardKey][tierKey];
        }

        /* ------------------------------------------------------------ 校验 */
        const storyIssue = computed(function () {
            if (!IntelCal.valid(story.value.start)) return '故事起点不是合法日期（例：2333-03-01）';
            if (!IntelCal.valid(story.value.current)) return '当前故事日不是合法日期';
            const n = IntelCal.diffDays(story.value.start, story.value.current);
            if (n !== null && n < 0) return '当前故事日早于故事起点';
            return '';
        });
        const sourceIssue = computed(function () {
            const ids = {}, out = [];
            sources.value.forEach(function (s) {
                const id = String(s.id || '').trim();
                if (!id) out.push('有信源没填 ID');
                else if (ids[id]) out.push('信源 ID 重复：' + id);
                ids[id] = 1;
                (s.battle || []).forEach(function (d) {
                    if (!IntelCal.valid(d)) out.push((s.name || id) + ' 的对战日期不合法：' + d);
                });
            });
            return out.join('；');
        });
        const issues = computed(function () {
            const list = [];
            if (storyIssue.value) list.push(storyIssue.value);
            if (sourceIssue.value) list.push(sourceIssue.value);
            if (!IntelCal.valid(boardDate.value)) list.push('板块编辑日期不合法');
            return list;
        });
        const dupList = computed(function () {
            const day = dayBoards(boardDate.value, false);
            if (!day) return [];
            const seen = {}, dup = [];
            BOARD_KEYS.forEach(function (b) {
                TIER_KEYS.forEach(function (t) {
                    const txt = String((day[b] && day[b][t] && day[b][t].text) || '').replace(/[\s，。、；：！？“”‘’「」（）()·—…]/g, '');
                    if (!txt) return;
                    if (seen[txt]) { if (dup.indexOf(txt) === -1) dup.push(seen[txt]); }
                    else seen[txt] = String(day[b][t].text);
                });
            });
            return dup;
        });

        /* ---------------------------------------------------------- 序列化 */
        function coreSnapshot() {
            return JSON.stringify({
                story: {
                    start: story.value.start, current: story.value.current,
                },
                sources: sources.value.map(normalizeSource),
                months: months.value
            });
        }
        function buildDraft() {
            return {
                v: 1,
                savedAt: new Date().toISOString(),
                story: {
                    start: story.value.start, current: story.value.current,
                },
                sources: sources.value.map(normalizeSource),
                months: months.value
            };
        }
        const dirty = computed(function () { return coreSnapshot() !== savedSnapshot.value; });
        const remind = computed(function () { return dirty.value || editNotice.value; });
        const stateText = computed(function () {
            if (dirty.value) return '有改动还没保存';
            if (coreSnapshot() !== syncedSnapshot.value) return '草稿已保存，未同步到仓库';
            return '已与仓库一致';
        });

        let autoTimer = null;
        function scheduleAutoSave() {
            if (autoTimer) clearTimeout(autoTimer);
            autoTimer = setTimeout(function () { saveLocal(true); }, 900);
        }
        watch([story, sources, months], function () {
            if (hydrated.value) editNotice.value = true;
            scheduleAutoSave();
        }, { deep: true });

        function saveLocal(silent) {
            try { localStorage.setItem(DRAFT_KEY, JSON.stringify(buildDraft())); } catch (e) { /* ignore */ }
            savedSnapshot.value = coreSnapshot();
            hasDraft.value = true;
            if (!silent) editNotice.value = false;
            if (window.VowmonStore) {
                VowmonStore.save('intelStory', { story: { start: story.value.start, current: story.value.current } });
                VowmonStore.save('intelSources', { sources: sources.value.map(normalizeSource) });
            }
            if (!silent && window.VowmonDialog) {
                VowmonDialog.toast('已保存草稿。改完记得同步到仓库，正式前台才会更新', 'success', { duration: 2800 });
            }
        }

        /* ------------------------------------------------------------ 信源 */
        function normalizeSource(s) {
            const out = {
                id: String((s && s.id) || '').trim(),
                name: String((s && s.name) || '').trim(),
                kind: (s && s.kind === 'vow') ? 'vow' : 'person',
                title: String((s && s.title) || ''),
                avatar: String((s && s.avatar) || ''),
                battle: IntelState.sortedBattle(s && s.battle),
                muted: !!(s && s.muted)
            };
            if (out.kind === 'vow' && s && s.speciesId) out.speciesId = String(s.speciesId);
            if (s && s.note) out.note = String(s.note);
            return out;
        }

        function statusOf(s) { return IntelState.status(s, story.value.current); }

        function avatarOf(s) {
            const direct = IntelUtil.avatarOf(s, vows.value);
            if (direct) return direct;
            if (s.kind === 'person') {
                const c = characters.value.find(function (x) { return String(x.id) === String(s.id); });
                if (c && c.avatar) return IntelUtil.imageUrl(c.avatar);
            }
            return '';
        }

        /* 从档案选人：御兽人物（characters）/ 御兽精灵（individuals） */
        const pickOpen = ref(false);
        const pickTab = ref('person');
        const pickQ = ref('');
        const pickFor = ref(-1);

        const pickPeople = computed(function () {
            return (characters.value || []).map(function (c) {
                return {
                    id: c.id, name: c.name || c.id,
                    sub: [c.faction, c.title].filter(Boolean).join(' · ') || '御兽人物',
                    avatar: avatarOf({ kind: 'person', id: c.id, avatar: c.avatar }),
                    kind: 'person'
                };
            });
        });
        const pickVows = computed(function () {
            return (individuals.value || []).map(function (it) {
                const sp = (vows.value || []).find(function (v) { return String(v.id) === String(it.speciesId); });
                return {
                    id: it.id, name: it.nickname || it.id, speciesId: it.speciesId,
                    sub: (sp ? sp.name : '种族 ' + (it.speciesId || '?')) + ' · Lv.' + (it.level || '?'),
                    avatar: sp ? IntelUtil.imageUrl(sp.image) : '',
                    kind: 'vow'
                };
            });
        });
        const pickRows = computed(function () {
            const list = pickTab.value === 'person' ? pickPeople.value : pickVows.value;
            const q = String(pickQ.value || '').trim();
            if (!q) return list;
            return list.filter(function (x) { return (x.name + ' ' + x.sub + ' ' + x.id).indexOf(q) >= 0; });
        });
        function openPicker(tab, idx) {
            pickTab.value = tab === 'vow' ? 'vow' : 'person';
            pickQ.value = '';
            pickFor.value = (typeof idx === 'number') ? idx : -1;
            pickOpen.value = true;
        }
        function closePicker() { pickOpen.value = false; }
        function applyPick(item) {
            let idx = pickFor.value;
            if (idx < 0 || idx >= sources.value.length) {
                sources.value.push({ id: '', name: '', kind: 'person', title: '', avatar: '', battle: [], muted: false });
                idx = sources.value.length - 1;
            }
            const s = sources.value[idx];
            s.kind = item.kind === 'vow' ? 'vow' : 'person';
            s.name = item.name || '';
            s.id = item.id || s.id;
            s.title = item.sub || '';
            if (s.kind === 'vow') s.speciesId = item.speciesId || '';
            else delete s.speciesId;
            s.avatar = item.avatar || s.avatar || '';
            if (!Array.isArray(s.battle)) s.battle = [];
            if (!s.battle.length && story.value.current) s.battle = [story.value.current];
            pickOpen.value = false;
            editSrc.value = idx;
        }

        function toggleSrcEdit(i) { editSrc.value = editSrc.value === i ? -1 : i; }
        function srcLast(s) { return IntelState.lastBattle(s) || ''; }

        function sparkOf(s) { return (s && s.battle ? s.battle.length : 0); }
        const onlineCount = computed(function () { return sources.value.filter(function (s) { return statusOf(s).online; }).length; });
        function srcMatch(s) {
            const q = srcQ.value.trim().toLowerCase();
            if (!q) return true;
            return [s.name, s.id, s.title].join(' ').toLowerCase().indexOf(q) >= 0;
        }
        const srcShown = computed(function () { return sources.value.filter(srcMatch).length; });
        const dmPeople = computed(function () {
            const q = dmQ.value.trim().toLowerCase();
            if (!q) return sources.value;
            return sources.value.filter(function (s) { return [s.name, s.id].join(' ').toLowerCase().indexOf(q) >= 0; });
        });
        function addSource() {
            const n = sources.value.length + 1;
            sources.value.push({
                id: 'src' + Date.now().toString(36).slice(-5),
                name: '新信源 ' + n, kind: 'person', title: '', avatar: '',
                battle: story.value.current ? [story.value.current] : [], muted: false
            });
            editSrc.value = sources.value.length - 1;
        }

        async function purgeDms(id) {
            const need = monthRange(story.value.start, story.value.current);
            await Promise.all(need.map(function (mk) {
                if (months.value[mk]) return null;
                return IntelData.monthData(mk).then(function (p) { months.value[mk] = p; });
            }));
            Object.keys(months.value).forEach(function (mk) {
                const days = months.value[mk] && months.value[mk].dm && months.value[mk].dm.days;
                if (!days) return;
                Object.keys(days).forEach(function (d) {
                    const arr = days[d] || [];
                    const left = arr.filter(function (m) { return m.from !== id; });
                    if (left.length === arr.length) return;
                    if (left.length) days[d] = left;
                    else delete days[d];
                });
            });
        }
        function removeSource(i) {
            const s = sources.value[i];
            const go = async function () {
                await purgeDms(s.id);
                sources.value.splice(i, 1);
                if (editSrc.value === i) editSrc.value = -1;
                else if (editSrc.value > i) editSrc.value -= 1;
                if (dmFrom.value === s.id) dmFrom.value = sources.value.length ? sources.value[0].id : '';
            };
            if (window.VowmonDialog) {
                VowmonDialog.confirm('删除信源「' + (s.name || s.id) + '」？他的全部私信也会一起删掉，好友列表和私信箱都不会再出现。', { type: 'warning', title: '删除信源', okText: '删除' })
                    .then(function (ok) { if (ok) go(); });
            } else go();
        }

        function addBattle(i) {
            const s = sources.value[i];
            const d = String(newBattle.value[i] || '').trim();
            if (!IntelCal.valid(d)) {
                VowmonDialog.alert('对战日期格式应为 2333-03-04（精灵历：年-月-日）', { type: 'warning', title: '日期不对' });
                return;
            }
            if (IntelCal.diffDays(story.value.current, d) > 0) {
                VowmonDialog.alert('不能填还没发生的日期（当前故事日：' + story.value.current + '）', { type: 'warning', title: '日期超了' });
                return;
            }
            s.battle = IntelState.sortedBattle((s.battle || []).concat([d]));
            newBattle.value[i] = '';
        }

        function removeBattle(i, di) {
            const s = sources.value[i];
            s.battle.splice(di, 1);
        }

        /* ------------------------------------------------------------ 板块 */
        function stepBoardDate(n) {
            const d = IntelCal.addDays(boardDate.value, n);
            if (d) boardDate.value = d;
        }
        function copyPrevDay() {
            if (!IntelCal.valid(boardDate.value)) return;
            const prev = IntelCal.addDays(boardDate.value, -1);
            const src = dayBoards(prev, false);
            if (!src) {
                VowmonDialog.toast('前一天没有内容可以复制', 'info');
                return;
            }
            const dst = dayBoards(boardDate.value, true);
            BOARD_KEYS.forEach(function (b) {
                TIER_KEYS.forEach(function (t) {
                    const v = (src[b] && src[b][t]) || {};
                    dst[b][t] = { text: v.text || '', used: 'open', note: '' };
                });
            });
            VowmonDialog.toast('已复制 ' + prev + ' 的三档内容（兑现状态重置为未用，请逐条改成新事件）', 'info', { duration: 3000 });
        }
        function clearDay() {
            const day = dayBoards(boardDate.value, true);
            if (!day) return;
            BOARD_KEYS.forEach(function (b) {
                TIER_KEYS.forEach(function (t) { day[b][t] = { text: '', used: 'open', note: '' }; });
            });
        }

        /* ------------------------------------------------------------ 私信 */
        const dmFromName = computed(function () {
            const s = sources.value.find(function (x) { return x.id === dmFrom.value; });
            return s ? s.name : '（未选）';
        });
        const dmSrc = computed(function () {
            return sources.value.find(function (x) { return x.id === dmFrom.value; }) || null;
        });
        /* 所选信源在所选日期是否已交手：'met' / 'none'（没选信源或日期不合法时为空） */
        const dmBattleState = computed(function () {
            if (!dmFrom.value || !IntelCal.valid(dmDate.value)) return '';
            return IntelState.hasBattleOn(dmSrc.value, dmDate.value) ? 'met' : 'none';
        });
        function dmHasBattle(s) { return IntelState.hasBattleOn(s, dmDate.value); }
        /* 只显示所选日期当天的心声（按录入先后：第一条=最先录的，最后一条=最后录的） */
        const dmDayList = computed(function () {
            if (!dmFrom.value || !IntelCal.valid(dmDate.value)) return [];
            const mk = IntelCal.monthKey(dmDate.value);
            const pack = months.value[mk] || {};
            const list = (pack.dm && pack.dm.days && pack.dm.days[dmDate.value]) || [];
            const out = [];
            list.forEach(function (m, idx) {
                if (m.from !== dmFrom.value) return;
                /* 旧记录可能遗留 slot 字段，这里忽略、不再显示 */
                out.push({ date: dmDate.value, text: m.text || '', mk: mk, idx: idx });
            });
            return out;
        });
        /* 所选信源在所选日期已经录了几条（用于配额点 / 空位提示） */
        const dmDateCount = computed(function () { return dmDayList.value.length; });
        const dmIssue = computed(function () {
            if (!dmFrom.value) return '先选一个人';
            if (!IntelCal.valid(dmDate.value)) return '日期格式应为 2333-03-04';
            if (IntelCal.diffDays(story.value.current, dmDate.value) > 0) return '不能给还没到的日子发消息';
            if (!IntelState.hasBattleOn(dmSrc.value, dmDate.value)) return '这一天没有和这个人对战，不能录入心声';
            if (dmDateCount.value >= IntelState.DAILY_LIMIT) return '这一天已经 ' + IntelState.DAILY_LIMIT + ' 条，到上限了';
            return '';
        });
        function addDm() {
            if (dmIssue.value) {
                VowmonDialog.alert(dmIssue.value, { type: 'warning', title: '还不能添加' });
                return;
            }
            const text = String(dmText.value || '').trim();
            if (!text) { VowmonDialog.alert('写一句他说的 / 他心里想的话', { type: 'warning', title: '空的' }); return; }
            const mk = IntelCal.monthKey(dmDate.value);
            const pack = ensureMonth(mk);
            if (!pack.dm.days[dmDate.value]) pack.dm.days[dmDate.value] = [];
            pack.dm.days[dmDate.value].push({ from: dmFrom.value, text: text });
            dmText.value = '';
        }
        function removeDm(m) {
            const arr = months.value[m.mk].dm.days[m.date] || [];
            const i = arr.findIndex(function (x) { return x.from === dmFrom.value && x.text === m.text; });
            if (i > -1) arr.splice(i, 1);
        }

        /* ------------------------------------------------------ 草稿/备份 */
        function discardDraft() {
            if (!window.VowmonDialog) { location.reload(); return; }
            VowmonDialog.confirm('丢弃本机草稿并从仓库重新读取？未同步的改动会全部消失。', { type: 'warning', title: '丢弃草稿', okText: '丢弃' })
                .then(function (ok) {
                    if (!ok) return;
                    try { localStorage.removeItem(DRAFT_KEY); } catch (e) { /* ignore */ }
                    location.reload();
                });
        }
        function exportDraft() {
            const blob = new Blob([JSON.stringify(buildDraft(), null, 1)], { type: 'application/json' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = 'vowmon-intel-draft-' + (story.value.current || 'day') + '.json';
            a.click();
            setTimeout(function () { URL.revokeObjectURL(a.href); }, 800);
        }
        function importDraft(e) {
            const file = e.target.files && e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = function () {
                let d = null;
                try { d = JSON.parse(String(reader.result)); } catch (err) { d = null; }
                if (!d || !d.story || !Array.isArray(d.sources) || !d.months) {
                    VowmonDialog.alert('这个文件不像是情报台导出的草稿（需要 story / sources / months 三段）', { type: 'danger', title: '导入失败' });
                    return;
                }
                story.value = Object.assign({ start: '2333-03-01', current: '2333-03-01' }, d.story);
                sources.value = d.sources.map(normalizeSource);
                months.value = d.months;
                boardDate.value = story.value.current;
                saveLocal(false);
                VowmonDialog.toast('已导入 ' + sources.value.length + ' 个信源、' + Object.keys(months.value).length + ' 个月份', 'success');
            };
            reader.readAsText(file);
            e.target.value = '';
        }

        /* ---------------------------------------------------------- 同步 */
        function targetRepos() {
            return String(config.value.dataRepos || '').split(/[\s,，]+/).map(function (s) { return s.trim(); }).filter(Boolean);
        }

        function buildJobs() {
            const list = [
                {
                    file: 'intel/story.json', label: '情报日历', kind: 'map', remoteField: 'story',
                    local: { start: story.value.start, current: story.value.current },
                    wrap: function (m) { return { story: m }; }
                },
                {
                    file: 'intel/sources.json', label: '信源名单', kind: 'array', remoteField: 'sources',
                    local: sources.value.map(normalizeSource),
                    key: function (s) { return s.id; },
                    name: function (s) { return s.name || s.id; },
                    wrap: function (m) { return { sources: m }; }
                }
            ];
            Object.keys(months.value).sort().forEach(function (mk) {
                const pack = months.value[mk] || {};
                const bd = (pack.boards && pack.boards.days) || {};
                const dd = (pack.dm && pack.dm.days) || {};
                if (Object.keys(bd).length) {
                    list.push({
                        file: 'intel/boards/' + mk + '.json', label: '四板块 ' + mk, kind: 'map', remoteField: 'days',
                        local: bd, wrap: function (m) { return { month: mk, days: m }; }
                    });
                }
                if (Object.keys(dd).length) {
                    list.push({
                        file: 'intel/dm/' + mk + '.json', label: '私信 ' + mk, kind: 'map', remoteField: 'days',
                        local: dd, wrap: function (m) { return { month: mk, days: m }; }
                    });
                }
            });
            return list;
        }

        async function fetchRemotes(jobs) {
            const repo = targetRepos()[0];
            const out = [];
            for (let i = 0; i < jobs.length; i++) {
                let bag = null;
                try {
                    bag = await GitHubSync.downloadJson(config.value.token, config.value.owner, repo, jobs[i].file);
                } catch (e) { bag = null; }
                const field = jobs[i].remoteField;
                out.push((bag && bag[field]) ? bag[field] : (jobs[i].kind === 'map' ? {} : []));
            }
            return out;
        }

        function checkConfig() {
            if (!config.value.token || !config.value.owner || !targetRepos().length) {
                VowmonDialog.alert('请先在「精灵管理 → 同步配置」里填写 Token、用户名和数据仓库名', { type: 'warning', title: '还没配置好' });
                return false;
            }
            if (issues.value.length) {
                VowmonDialog.alert('先把这些问题解决：<br>· ' + issues.value.join('<br>· '), { type: 'warning', title: '数据不完整', html: true });
                return false;
            }
            return true;
        }

        async function syncToGitHub() {
            if (isSyncing.value) return;
            if (!checkConfig()) return;
            isSyncing.value = true;
            try {
                const jobs = buildJobs();
                const remotes = await fetchRemotes(jobs);
                const sections = jobs.map(function (j, i) {
                    return {
                        label: j.label + '（' + j.file + '）',
                        kind: j.kind,
                        local: j.local,
                        remote: remotes[i],
                        key: j.key,
                        name: j.name
                    };
                });
                const res = await VowmonDiff.review({
                    mode: 'push',
                    sourceLabel: '本机草稿',
                    targetLabel: '云端仓库（' + targetRepos()[0] + '）',
                    sections: sections
                });
                if (!res.ok) {
                    if (res.empty) VowmonDialog.toast('本机与仓库完全一致，无需同步', 'info', { duration: 2400 });
                    return;
                }
                const touched = {};
                for (let i = 0; i < jobs.length; i++) {
                    const sec = res.sections[i];
                    const content = JSON.stringify(jobs[i].wrap(sec.merged), null, 1) + '\n';
                    const oldContent = JSON.stringify(jobs[i].wrap(remotes[i]), null, 1) + '\n';
                    if (content === oldContent) continue;
                    touched[jobs[i].file] = true;
                    for (const repo of targetRepos()) {
                        await GitHubSync.uploadFile(config.value.token, config.value.owner, repo, jobs[i].file, content, 'update ' + jobs[i].file);
                    }
                }
                if (window.VowmonStore) {
                    VowmonStore.markSynced('intelStory');
                    VowmonStore.markSynced('intelSources');
                }
                syncedSnapshot.value = coreSnapshot();
                saveLocal(true);
                editNotice.value = false;
                const n = Object.keys(touched).length;
                VowmonDialog.toast('已同步 ' + n + ' 个文件（共 ' + res.count + ' 处改动），前台一两分钟后更新', 'success', { duration: 3600 });
            } catch (err) {
                VowmonDialog.alert('同步失败，请检查 Token 权限和仓库名。', {
                    type: 'danger', title: '同步失败',
                    detail: err && err.message ? err.message : String(err)
                });
            } finally {
                isSyncing.value = false;
            }
        }

        async function pullFromRepo() {
            if (isSyncing.value) return;
            if (!config.value.token || !config.value.owner || !targetRepos().length) {
                VowmonDialog.alert('请先在「精灵管理 → 同步配置」里填写 Token、用户名和数据仓库名', { type: 'warning', title: '还没配置好' });
                return;
            }
            isSyncing.value = true;
            try {
                const jobs = buildJobs();
                const remotes = await fetchRemotes(jobs);
                const sections = jobs.map(function (j, i) {
                    return {
                        label: j.label + '（' + j.file + '）',
                        kind: j.kind,
                        local: j.local,
                        remote: remotes[i],
                        key: j.key,
                        name: j.name
                    };
                });
                const res = await VowmonDiff.review({
                    mode: 'pull',
                    sourceLabel: '云端仓库（' + targetRepos()[0] + '）',
                    targetLabel: '本机草稿',
                    sections: sections
                });
                if (!res.ok) {
                    if (res.empty) VowmonDialog.toast('云端与本机一致，无需拉取', 'info', { duration: 2400 });
                    return;
                }
                for (let i = 0; i < jobs.length; i++) {
                    const j = jobs[i];
                    const merged = res.sections[i].merged;
                    const name = j.file;
                    if (name === 'intel/story.json') {
                        story.value = Object.assign({ start: '2333-03-01', current: '2333-03-01' }, merged);
                    } else if (name === 'intel/sources.json') {
                        sources.value = (merged || []).map(normalizeSource);
                    } else if (/^intel\/boards\/.+\.json$/.test(name)) {
                        const mk = name.replace('intel/boards/', '').replace('.json', '');
                        const pack = ensureMonth(mk);
                        pack.boards.days = merged || {};
                    } else if (/^intel\/dm\/.+\.json$/.test(name)) {
                        const mk = name.replace('intel/dm/', '').replace('.json', '');
                        const pack = ensureMonth(mk);
                        pack.dm.days = merged || {};
                    }
                }
                saveLocal(true);
                syncedSnapshot.value = coreSnapshot();
                editNotice.value = false;
                VowmonDialog.toast('已拉取 ' + res.count + ' 处修改', 'success', { duration: 3200 });
            } catch (err) {
                VowmonDialog.alert('拉取失败，请检查 Token 权限和仓库名。', {
                    type: 'danger', title: '拉取失败',
                    detail: err && err.message ? err.message : String(err)
                });
            } finally {
                isSyncing.value = false;
            }
        }

        /* ---------------------------------------------------------- 预览 */
        function openPreview(which) {
            saveLocal(true);
            const d = IntelCal.valid(boardDate.value) ? boardDate.value : story.value.current;
            const url = (which === 'archive' ? '../records/memo-archive.html' : '../records/memo.html')
                + '?preview=1&date=' + encodeURIComponent(d)
                + (which === 'archive' ? '&mode=day' : '');
            window.open(url, '_blank');
        }

        /* ---------------------------------------------------------- 初始化 */
        function monthRange(a, b) {
            const out = [];
            let cur = IntelCal.monthKey(a);
            const endIdx = IntelCal.index(IntelCal.monthKey(b) + '-01');
            let guard = 0;
            while (cur && guard++ < 240) {
                if (IntelCal.index(cur + '-01') > endIdx) break;
                out.push(cur);
                const last = IntelCal.monthLast(cur);
                if (IntelCal.index(last) >= endIdx) break;
                cur = IntelCal.monthKey(IntelCal.addDays(last, 1));
            }
            return out;
        }

        async function loadMonthsFromRepo(start, current) {
            const list = monthRange(start, current).slice(-12);
            const packs = {};
            await Promise.all(list.map(async function (mk) {
                const p = await IntelData.monthData(mk);
                packs[mk] = p;
            }));
            months.value = packs;
        }

        onMounted(async function () {
            try {
                const saved = localStorage.getItem('vowmon_sync_config');
                if (saved) config.value = Object.assign({}, config.value, JSON.parse(saved));
            } catch (e) { console.warn('同步配置解析失败', e); }

            let draft = null;
            try { draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch (e) { draft = null; }

            if (draft && draft.story) {
                story.value = Object.assign({ start: '2333-03-01', current: '2333-03-01' }, draft.story);
                sources.value = (draft.sources || []).map(normalizeSource);
                months.value = draft.months || {};
                Object.keys(months.value).forEach(function (mk) { ensureMonth(mk); });
                hasDraft.value = true;
                boardDate.value = story.value.current;
                savedSnapshot.value = coreSnapshot();
                syncedSnapshot.value = savedSnapshot.value;
            } else {
                const mirrorStory = window.VowmonStore ? VowmonStore.getMirror('intelStory') : null;
                const mirrorSources = window.VowmonStore ? VowmonStore.getMirror('intelSources') : null;
                const s = (mirrorStory && mirrorStory.story) || ((typeof allIntelStoryData !== 'undefined' && allIntelStoryData) || {});
                story.value = Object.assign({ start: '2333-03-01', current: '2333-03-01' }, s);
                if ((story.value.start && !IntelCal.valid(story.value.start)) || !story.value.current) {
                    story.value.start = '2333-03-01';
                    story.value.current = '2333-03-01';
                }
                const src = (mirrorSources && mirrorSources.sources) || ((typeof allIntelSourcesData !== 'undefined' && allIntelSourcesData) || []);
                sources.value = (src || []).map(normalizeSource);
                boardDate.value = story.value.current;
                await loadMonthsFromRepo(story.value.start, story.value.current);
                savedSnapshot.value = coreSnapshot();
                syncedSnapshot.value = savedSnapshot.value;
            }
            if (!boardDate.value) boardDate.value = story.value.current;
            if (!dmFrom.value && sources.value.length) dmFrom.value = sources.value[0].id;
            if (!dmDate.value) dmDate.value = story.value.current;
            hydrated.value = true;
        });

        function bumpDay(n) {
            const d = IntelCal.addDays(story.value.current, n);
            if (!d) return;
            if (IntelCal.diffDays(story.value.start, d) < 0) return;
            story.value.current = d;
            boardDate.value = d;
            dmDate.value = d;
        }

        /* 故事日改了：板块日期若原来就跟着当天，就一起走 */
        let lastStoryDay = story.value.current;
        watch(function () { return story.value.current; }, function (v) {
            if (boardDate.value === lastStoryDay) boardDate.value = v;
            if (!IntelCal.valid(dmDate.value) || dmDate.value === lastStoryDay) dmDate.value = v;
            lastStoryDay = v;
        });

        return {
            config, isSyncing, story, sources, months, boardDate, newBattle, hasDraft,
            dmFrom, dmDate, dmText, dmFromName, dmDayList, dmIssue, dmBattleState, dmHasBattle, dmDateCount,
            dailyLimit: IntelState.DAILY_LIMIT,
            boardMeta, tiers, currentLabel, dayNo, boardDateLabel, monthKeys,
            cell, statusOf, avatarOf, addSource, removeSource, addBattle, removeBattle,
            individuals, pickOpen, pickTab, pickQ, pickPeople, pickVows, pickRows, openPicker, closePicker, applyPick,
            sparkOf, onlineCount, srcQ, srcMatch, srcShown, dmQ, dmPeople,
            editSrc, toggleSrcEdit, srcLast,
            stepBoardDate, copyPrevDay, clearDay, addDm, removeDm,
            storyIssue, sourceIssue, issues, dupList, dirty, remind, stateText,
            saveLocal, discardDraft, exportDraft, importDraft,
            syncToGitHub, pullFromRepo, openPreview, bumpDay,
            IntelUtil
        };
    }
});
app.mount('#app');
});
