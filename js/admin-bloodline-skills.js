/* ==========================================================================
   Vowmon Wiki 后台 —— 血脉招式管理
   数据源：vowmon_data/game/bloodline-skills-data.json  { skills: [{id,name,type,note}] }
   编辑 → VowmonStore.save('bloodlineSkills')  → 一键同步推仓库
   ========================================================================== */
const { createApp, ref, computed, onMounted } = Vue;

function normalizeSkill(s) {
    const o = Object.assign({}, s || {});
    o.id = String(o.id == null ? '' : o.id);
    o.name = String(o.name == null ? '' : o.name).trim();
    o.type = String(o.type == null ? '' : o.type).trim();
    o.note = String(o.note == null ? '' : o.note);
    return o;
}

/* 招式名比对口径：去首尾空格、合并连续空格、全角字母数字符号转半角（中文字形不动）。
   引用全是按名字存的，改名前要按这个口径认「同一个名字」，避免全半角/空格差一个就漏改。 */
function normalizeName(value) {
    return String(value == null ? '' : value)
        .replace(/[\uFF01-\uFF5E]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
        .replace(/\u3000/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}
function sameName(a, b) {
    const x = String(a == null ? '' : a).trim();
    const y = String(b == null ? '' : b).trim();
    if (!x || !y) return false;
    return x === y || normalizeName(x) === normalizeName(y);
}

VowmonData.ready(['bloodlineSkills', 'individuals', 'vows']).then(function () {

const app = createApp({
    setup() {
        const config = ref({ token: '', owner: '', dataRepos: 'vowmon_data' });
        const skills = ref([]);
        const individuals = ref([]);
        const vows = ref((typeof allVowsData !== 'undefined' && allVowsData) || []);
        const families = ref({});
        const familyOptions = computed(() => Object.keys(families.value));
        const activeFamily = ref('');
        const familyForm = ref({ name: '', zun: '', skills: {} });
        const loadFamily = (name) => {
            activeFamily.value = name;
            const f = families.value[name] || { zun: '', skills: {} };
            const picks = {};
            typeOptions.forEach(t => { picks[t] = (f.skills || {})[t] || ''; });
            familyForm.value = { name: name || '', zun: f.zun || '', skills: picks };
        };
        const saveFamily = () => {
            const name = String(familyForm.value.name || '').trim();
            if (!name) { VowmonDialog.toast('请填写科名', 'warning'); return; }
            const picks = {};
            typeOptions.forEach(t => { picks[t] = String((familyForm.value.skills || {})[t] || '').trim(); });
            families.value = Object.assign({}, families.value, { [name]: {
                zun: String(familyForm.value.zun || '').trim(),
                skills: picks
            } });
            activeFamily.value = name;
            saveLocal();
            VowmonDialog.toast('已保存「' + name + '」的族尊招式包；记得一键同步', 'success');
        };
        const deleteFamily = () => {
            const name = activeFamily.value;
            if (!name) return;
            VowmonDialog.confirm('确定删除「' + VowmonDialog.esc(name) + '」的招式包吗？', { type: 'danger', html: true, okText: '删除' }).then(ok => {
                if (!ok) return;
                const next = Object.assign({}, families.value);
                delete next[name];
                families.value = next;
                loadFamily('');
                saveLocal();
                VowmonDialog.toast('已删除', 'success');
            });
        };
        const search = ref('');
        const isSyncing = ref(false);
        const showModal = ref(false);
        const isEdit = ref(false);
        const editIndex = ref(-1);
        const form = ref({ id: '', name: '', type: '', note: '' });

        const typeOptions = (typeof typeData !== 'undefined' && Array.isArray(typeData))
            ? typeData.map(t => t.name) : [];
        /* 族尊从御兽精灵档案里选：优先【权】勾选（掌权者）的个体，其余作补充 */
        const quanIndividuals = computed(() => (individuals.value || []).filter(p => p && !(p.rankFlags && p.rankFlags.quan === false)));
        const zunOptions = computed(() => {
            const pool = quanIndividuals.value.length ? quanIndividuals.value : (individuals.value || []);
            const seen = {};
            const out = [];
            pool.forEach(p => {
                const sp = (vows.value || []).find(v => v.id === p.speciesId);
                const name = String((p.nickname && String(p.nickname).trim()) || (sp && sp.name) || (p.speciesId ? '#' + p.speciesId : p.id)).trim();
                if (!name || seen[name]) return;
                seen[name] = true;
                const fam = String((p.taxonomy && p.taxonomy.family) || '');
                out.push({ value: name, label: name, hint: fam ? '掌' + fam : '掌权者' });
            });
            return out;
        });
        const typeIcon = (name) => {
            const t = (typeof typeData !== 'undefined' && Array.isArray(typeData) ? typeData : []).find(x => x.name === name);
            return (t && t.icon) || 'fa-solid fa-circle';
        };
        const typeColor = (name) => {
            const t = (typeof typeData !== 'undefined' && Array.isArray(typeData) ? typeData : []).find(x => x.name === name);
            return (t && t.color) || '#a0aec0';
        };
        const filtered = computed(() => {
            const kw = search.value.trim().toLowerCase();
            if (!kw) return skills.value;
            return skills.value.filter(s => [s.name, s.type, s.note].join(' ').toLowerCase().includes(kw));
        });

        const nextId = () => {
            let max = 0;
            skills.value.forEach(s => {
                const n = parseInt(String(s.id || '').replace(/\D/g, ''), 10);
                if (!isNaN(n) && n > max) max = n;
            });
            return 'bs' + String(max + 1).padStart(3, '0');
        };

        const saveLocal = () => {
            if (window.VowmonStore) VowmonStore.save('bloodlineSkills', { skills: skills.value, families: families.value });
        };

        const openAdd = () => {
            isEdit.value = false;
            editIndex.value = -1;
            form.value = { id: nextId(), name: '', type: '', note: '' };
            showModal.value = true;
        };
        const openEdit = (s, i) => {
            isEdit.value = true;
            editIndex.value = i;
            form.value = normalizeSkill(s);
            showModal.value = true;
        };
        /* 改名级联：精灵档案的 bloodlineSkill、各族尊招式包里引用旧名的项一起改成新名。
           返回 { indChanged, famChanged }，调用方据此提示并决定要不要写 individuals。 */
        const cascadeRename = (oldName, newName) => {
            let indChanged = 0;
            let famChanged = 0;

            /* 1. 精灵档案：只改确实引用旧名的那几条，其余对象原样带回去 */
            const nextInd = (individuals.value || []).map(p => {
                if (p && p.bloodlineSkill && sameName(p.bloodlineSkill, oldName)) {
                    indChanged++;
                    return Object.assign({}, p, { bloodlineSkill: newName });
                }
                return p;
            });
            if (indChanged) {
                individuals.value = nextInd;
                /* 写回 individuals 时以镜像里那份为底，保住 groups / fieldTemplates 等别的字段 */
                if (window.VowmonStore) {
                    const mirror = VowmonStore.getMirror('individuals');
                    const bag = Object.assign({}, (mirror && typeof mirror === 'object' && !Array.isArray(mirror)) ? mirror : {});
                    bag.individuals = nextInd;
                    VowmonStore.save('individuals', bag);
                }
            }

            /* 2. 族尊招式包：逐科逐属性换值，别的属性与 zun 不动 */
            const nextFams = {};
            Object.keys(families.value || {}).forEach(fam => {
                const f = families.value[fam] || {};
                const picks = {};
                let changed = false;
                Object.keys(f.skills || {}).forEach(t => {
                    const v = f.skills[t];
                    if (v && sameName(v, oldName)) { picks[t] = newName; changed = true; }
                    else picks[t] = v;
                });
                if (changed) famChanged++;
                nextFams[fam] = Object.assign({}, f, { skills: picks });
            });
            if (famChanged) {
                families.value = nextFams;
                /* 当前正在编辑的族尊招式包也换掉，界面上不留旧名 */
                const formPicks = Object.assign({}, familyForm.value.skills || {});
                Object.keys(formPicks).forEach(t => {
                    if (formPicks[t] && sameName(formPicks[t], oldName)) formPicks[t] = newName;
                });
                familyForm.value = Object.assign({}, familyForm.value, { skills: formPicks });
            }

            return { indChanged, famChanged };
        };

        const save = () => {
            const item = normalizeSkill(form.value);
            if (!item.name) { VowmonDialog.toast('请填写招式名', 'warning'); return; }
            if (!item.type) { VowmonDialog.toast('请选择所属属性', 'warning'); return; }
            const editing = isEdit.value && editIndex.value > -1;
            const prev = editing ? skills.value[editIndex.value] : null;
            const oldName = prev ? String(prev.name == null ? '' : prev.name).trim() : '';
            /* 引用全按名字关联，重名会分不清是谁：归一后撞名就不让存（编辑时跳过自己） */
            const dupIndex = skills.value.findIndex((s, i) => (!editing || i !== editIndex.value) && sameName(s && s.name, item.name));
            if (dupIndex > -1) {
                VowmonDialog.toast('已经有同名招式「' + String(skills.value[dupIndex].name || '') + '」，换个名字再存', 'warning', { duration: 3200 });
                return;
            }
            if (editing) skills.value.splice(editIndex.value, 1, item);
            else skills.value.push(item);
            saveLocal();

            /* 改名才级联；没改名不做任何多余写入 */
            let msg = '已保存到本机；改完记得点「一键同步」';
            if (editing && oldName && oldName !== item.name) {
                const hit = cascadeRename(oldName, item.name);
                if (hit.famChanged) saveLocal();
                if (hit.indChanged || hit.famChanged) {
                    msg = '已保存；同时更新了 ' + hit.indChanged + ' 个精灵、' + hit.famChanged + ' 处族尊招式包，记得「一键同步」';
                }
            }
            showModal.value = false;
            VowmonDialog.toast(msg, 'success');
        };
        const askDelete = (i, name) => {
            /* 删之前报一下影响面：仍有引用时不静默清空，让同志自己决定 */
            const target = String(name == null ? '' : name).trim();
            let indHits = 0;
            let famHits = 0;
            (individuals.value || []).forEach(p => { if (p && p.bloodlineSkill && sameName(p.bloodlineSkill, target)) indHits++; });
            Object.keys(families.value || {}).forEach(fam => {
                const f = families.value[fam] || {};
                if (Object.keys(f.skills || {}).some(t => f.skills[t] && sameName(f.skills[t], target))) famHits++;
            });
            const impact = (indHits || famHits)
                ? '<div style="margin-top:8px;line-height:1.7;">还有 <b>' + indHits + '</b> 个精灵、<b>' + famHits + '</b> 处族尊招式包在用它。<br>删除后这些引用会断开（不会自动清掉，需要手工改）。</div>'
                : '';
            VowmonDialog.confirm('确定删除血脉招式 <strong>' + VowmonDialog.esc(name) + '</strong> 吗？' + impact, {
                type: 'danger', title: '确认删除', html: true, okText: '删除', cancelText: '再想想'
            }).then(ok => {
                if (!ok) return;
                skills.value.splice(i, 1);
                saveLocal();
                VowmonDialog.toast('已删除', 'success');
            });
        };
        const closeModal = () => { showModal.value = false; };

        const targetRepos = () => String(config.value.dataRepos || '')
            .split(/[\s,，]+/).map(s => s.trim()).filter(Boolean);

        const syncToGitHub = async () => {
            if (!config.value.token || !config.value.owner || !targetRepos().length) {
                VowmonDialog.alert('请先在「精灵管理 → 同步配置」里填写 Token、用户名和数据仓库名', { type: 'warning', title: '还没配置好' });
                return;
            }
            isSyncing.value = true;
            try {
                // 先取云端当前版本做差异预览（文件不存在 = 首次同步，视为空）
                const remoteBag = await GitHubSync.downloadJson(config.value.token, config.value.owner, targetRepos()[0], 'game/bloodline-skills-data.json');
                const res = await VowmonDiff.review({
                    mode: 'push',
                    sourceLabel: '本机草稿',
                    targetLabel: '云端仓库（' + targetRepos()[0] + '）',
                    sections: [
                        { label: '血脉招式', local: skills.value, remote: remoteBag && Array.isArray(remoteBag.skills) ? remoteBag.skills : [], key: s => s.id, name: s => s.name || s.id },
                        { label: '族尊招式包', kind: 'map', local: families.value || {}, remote: (remoteBag && remoteBag.families && typeof remoteBag.families === 'object') ? remoteBag.families : {} }
                    ]
                });
                if (!res.ok) {
                    if (res.empty) VowmonDialog.toast('本机与云端内容一致，无需同步', 'info', { duration: 2600 });
                    return;
                }

                const content = JSON.stringify({ skills: res.sections[0].merged, families: res.sections[1].merged }, null, 1) + '\n';
                for (const repo of targetRepos()) {
                    await GitHubSync.uploadFile(config.value.token, config.value.owner, repo, 'game/bloodline-skills-data.json', content, 'update bloodline skills data');
                }
                // 全选（完整同步）才清「未同步」标记
                if (res.all && window.VowmonStore) VowmonStore.markSynced('bloodlineSkills');
                VowmonDialog.toast('已上传 ' + res.count + ' 处修改，前台一两分钟后更新', 'success');
            } catch (err) {
                VowmonDialog.alert('同步失败，请检查 Token 权限和仓库名。', { type: 'danger', title: '同步失败', detail: err && err.message ? err.message : String(err) });
            } finally { isSyncing.value = false; }
        };

        const pullFromRepo = async () => {
            const repo = targetRepos()[0];
            if (!config.value.token || !config.value.owner || !repo) {
                VowmonDialog.alert('请先在「精灵管理 → 同步配置」里填写 Token、用户名和数据仓库名', { type: 'warning', title: '还没配置好' });
                return;
            }
            isSyncing.value = true;
            try {
                const bag = await GitHubSync.downloadJson(config.value.token, config.value.owner, repo, 'game/bloodline-skills-data.json');
                if (!bag || !Array.isArray(bag.skills)) throw new Error('仓库里没有 game/bloodline-skills-data.json 或字段不是 skills 数组');

                // 弹出差异预览：每条修改可单独勾选是否覆盖本机
                const res = await VowmonDiff.review({
                    mode: 'pull',
                    sourceLabel: '云端仓库（' + repo + '）',
                    targetLabel: '本机草稿',
                    sections: [
                        { label: '血脉招式', local: skills.value, remote: bag.skills, key: s => s.id, name: s => s.name || s.id },
                        { label: '族尊招式包', kind: 'map', local: families.value || {}, remote: (bag.families && typeof bag.families === 'object') ? bag.families : {} }
                    ]
                });
                if (!res.ok) {
                    if (res.empty) VowmonDialog.toast('云端与本机内容一致，无需拉取', 'info', { duration: 2600 });
                    return;
                }

                skills.value = res.sections[0].merged.map(normalizeSkill);
                families.value = res.sections[1].merged;
                loadFamily(Object.keys(families.value)[0] || '');
                if (res.all && window.VowmonStore) VowmonStore.replace('bloodlineSkills', { skills: skills.value, families: families.value });
                else if (window.VowmonStore) VowmonStore.save('bloodlineSkills', { skills: skills.value, families: families.value });
                VowmonDialog.toast('已拉取 ' + res.count + ' 处修改（共 ' + skills.value.length + ' 个血脉招式）', 'success');
            } catch (err) {
                VowmonDialog.alert('拉取失败，请检查 Token 权限和仓库名。', { type: 'danger', title: '拉取失败', detail: err && err.message ? err.message : String(err) });
            } finally { isSyncing.value = false; }
        };

        onMounted(() => {
            try {
                const savedConfig = localStorage.getItem('vowmon_sync_config');
                if (savedConfig) config.value = Object.assign({}, config.value, JSON.parse(savedConfig));
            } catch (e) { console.warn('同步配置解析失败', e); }
            try {
                /* 数据层 keys 已把 skills / families 摊开：allBloodlineSkillsData 是数组，
                   allBloodlineFamiliesData 才是族表；镜像里才是整包 { skills, families } */
                const mirror = window.VowmonStore ? VowmonStore.getMirror('bloodlineSkills') : null;
                const mirrorSkills = (mirror && Array.isArray(mirror.skills)) ? mirror.skills : null;
                const globalSkills = (typeof allBloodlineSkillsData !== 'undefined' && Array.isArray(allBloodlineSkillsData)) ? allBloodlineSkillsData : [];
                skills.value = (mirrorSkills || globalSkills).map(normalizeSkill);
                const indMirror = window.VowmonStore ? VowmonStore.getMirror('individuals') : null;
                individuals.value = (indMirror && Array.isArray(indMirror.individuals))
                    ? indMirror.individuals
                    : ((typeof allIndividualsData !== 'undefined' && Array.isArray(allIndividualsData)) ? allIndividualsData : []);
                const mirrorFams = (mirror && mirror.families && typeof mirror.families === 'object') ? mirror.families : null;
                const globalFams = (typeof allBloodlineFamiliesData !== 'undefined' && allBloodlineFamiliesData && typeof allBloodlineFamiliesData === 'object') ? allBloodlineFamiliesData : {};
                families.value = mirrorFams || globalFams;
                loadFamily(Object.keys(families.value)[0] || '');
            } catch (e) { console.error('血脉招式初始化失败', e); }
        });

        return {
            config, skills, families, familyOptions, activeFamily, familyForm, typeIcon, zunOptions,
            individuals, loadFamily, saveFamily, deleteFamily,
            search, filtered, isSyncing,
            showModal, isEdit, form, typeOptions, typeColor,
            openAdd, openEdit, save, askDelete, closeModal,
            syncToGitHub, pullFromRepo
        };
    }
});
app.component('vow-select', window.VowSelect);
app.component('vow-textarea', window.VowTextarea);
app.mount('#app');
});
