/* ==========================================================================
   Vowmon Wiki 精灵对战引擎 —— 纯逻辑，不含任何 UI
   --------------------------------------------------------------------------
   独立可测：所有函数都是纯计算（随机数通过 rng 注入），页面在 battle/index.html。

   伤害公式（宝可梦官方公式改造，等级 L）：
       基础 = floor(floor(2L/5 + 2) × 威力 × 攻/防) / 50) + 2
       修正 = 能力阶级 × 击中要害 × 本系 1.5 × 属性克制 × 天气 × 场地 × 灼伤 × 随机 0.85~1.0

   机制全部照抄宝可梦（52poke 百科）：
       · 能力变化   ±6 级，+n=×(2+n)/2、-n=×2/(2-n)，攻击/防御/特攻/特防/速度
       · 击中要害   1/24 概率，伤害 ×1.5；要害时攻方降阶按 0、守方升阶按 0 计算
       · 异常状态   灼伤(物伤×0.5+每回合1/16)、中毒(1/8)、剧毒(递增1/16)、
                    麻痹(速度×0.5+25%无法行动)、睡眠(1~3回合)、冰冻(20%/回合解冻)
                    火免疫灼伤、冰免疫冰冻、电免疫麻痹、毒/钢免疫中毒；
                    大日照下不会冰冻；电气场地不入睡；迷雾场地不中异常状态
       · 状态变化   混乱(1~4回合，50%自伤40威力)、畏缩(本回合未行动则无法行动)
       · 优先度     先制招式优先行动（知名先制技名单 + 效果文本含「先制」）
       · 追加效果   异常状态 / 能力升降 / 畏缩 / 混乱 / 吸取回复 / 反作用力伤害
                    —— 全部由招式「效果」文案关键词解析，改文案即可生效
       · 天气/场地  大晴天/下雨/沙暴/冰雹/下雪/大雾/大日照/大雨/大风 + 五场地（电气/青草/精神/迷雾/静音），持续 5 回合
       · 天禀       听风 / 顺风 / 引风（听风犬线）+ 静音（入场钩子 onEntry），其余天禀暂按白板处理
       · 声音招式   静音场地下场上所有精灵（含释放者）无法发声：鸣响/绕梁/合声/初簧/眠歌
                   合声（s016）两段式：第一段发声造成伤害留回响；紧接的下一次行动再使合声 → 特攻 +2
   ========================================================================== */

const BattleEngine = (function () {
    'use strict';

    /* ------------------------------------------------------------ 天气 / 场地定义 */

    const WEATHERS = {
        sun:      { key: 'sun',      name: '大晴天', icon: '☀️', color: '#d97706', desc: '火系伤害 ×1.5，水系 ×0.5' },
        rain:     { key: 'rain',     name: '下雨',   icon: '🌧️', color: '#2563eb', desc: '水系伤害 ×1.5，火系 ×0.5；打雷必中' },
        sand:     { key: 'sand',     name: '沙暴',   icon: '🌪️', color: '#b45309', desc: '回合末非地面/岩石/钢系受 1/16 伤害；岩石系特防 ×1.5' },
        hail:     { key: 'hail',     name: '冰雹',   icon: '🧊', color: '#3b82f6', desc: '回合末非冰系受 1/16 伤害；暴风雪必中' },
        snow:     { key: 'snow',     name: '下雪',   icon: '🌨️', color: '#93c5fd', desc: '冰系防御 ×1.5（无回合末伤害）' },
        fog:      { key: 'fog',      name: '大雾',   icon: '🌫️', color: '#6b7280', desc: '招式命中率 ×0.6' },
        desolate: { key: 'desolate', name: '大日照', icon: '🔥', color: '#c2410c', desc: '火系 ×1.5，水系招式完全失效' },
        deluge:   { key: 'deluge',   name: '大雨',   icon: '🌊', color: '#1d4ed8', desc: '水系 ×1.5，火系招式完全失效' },
        gale:     { key: 'gale',     name: '大风',   icon: '🌬️', color: '#0d9488', desc: '只作「有风」判定（听风 / 顺风 / 引风 生效）；本身不增伤、不改命中' }
    };

    const TERRAINS = {
        electric: { key: 'electric', name: '电气场地', icon: '⚡', color: '#eab308', boostType: '电',     desc: '电系伤害 ×1.3；地面上的精灵不会入睡' },
        grassy:   { key: 'grassy',   name: '青草场地', icon: '🌿', color: '#22c55e', boostType: '草',     desc: '草系伤害 ×1.3；回合末双方回复 1/16 最大体力' },
        psychic:  { key: 'psychic',  name: '精神场地', icon: '🔮', color: '#ec4899', boostType: '超能力', desc: '超能力系伤害 ×1.3' },
        misty:    { key: 'misty',    name: '迷雾场地', icon: '💨', color: '#c084fc', vsType: '龙',        desc: '龙系伤害 ×0.5；不会陷入异常状态' },
        silence:  { key: 'silence',  name: '静音',     icon: '🔇', color: '#475569',                       desc: '场上所有精灵无法发声（敌我双方，包括释放者自己），声音招式不可用' }
    };

    /* 招式触发天气/场地的持续回合（宝可梦标准：5 回合） */
    const FIELD_TURNS = 5;

    /* 天气触发关键词：按优先级依次匹配（大日照/大雨要在普通晴雨之前，避免「日照」「大雨」误匹配） */
    const WEATHER_KEYWORDS = [
        { key: 'desolate', re: /大日照|烈日当空|炽烈日照/ },
        { key: 'deluge',   re: /始源之海|无尽暴雨|滂沱大雨/ },
        { key: 'gale',     re: /大风|刮起大风/ },
        { key: 'sun',      re: /烈阳|大晴天|日照|阳光|放晴|烈日/ },
        { key: 'rain',     re: /下雨|降雨|大雨|雨天|求雨/ },
        { key: 'sand',     re: /沙暴|沙尘/ },
        { key: 'hail',     re: /冰雹|暴雪/ },
        { key: 'snow',     re: /下雪|降雪|落雪|飘雪/ },
        { key: 'fog',      re: /起雾|大雾|浓雾/ }
    ];

    const TERRAIN_KEYWORDS = [
        { key: 'electric', re: /电气场地|电场/ },
        { key: 'grassy',   re: /青草场地|草场/ },
        { key: 'psychic',  re: /精神场地/ },
        { key: 'misty',    re: /迷雾场地|迷雾/ },
        /* 「对静音天禀的精灵无效」这类效果文案不能误判成静音场地招式，故排除「静音天禀」 */
        { key: 'silence',  re: /静音场地|静音(?!天禀)/ }
    ];

    /**
     * 识别一个招式是否改变天气/场地。
     * 规则：只在变化类招式里找，避免攻击招式效果描述里带「下雨」被误伤。
     * 返回 { type: 'weather'|'terrain', key } 或 null。
     */
    function detectFieldSkill(skill) {
        if (!skill || skill.category !== '变化') return null;
        const text = String(skill.name || '') + ' ' + String(skill.effect || '');
        if (/清空|消除.*天气|天气恢复正常/.test(text)) return { type: 'weather', key: null };
        for (const w of WEATHER_KEYWORDS) if (w.re.test(text)) return { type: 'weather', key: w.key };
        for (const t of TERRAIN_KEYWORDS) if (t.re.test(text)) return { type: 'terrain', key: t.key };
        return null;
    }

    /* 极端天气下设置其他天气的招式会失败（大日照挡雨、大雨挡晴）；
       大风 gale 也按此口径：大日照 / 大雨之下刮不起大风（weatherChangeBlocked(cur, 'gale') === true） */
    function weatherChangeBlocked(cur, next) {
        if (cur === 'desolate') return next !== 'sun' && next !== null;
        if (cur === 'deluge') return next !== 'rain' && next !== null;
        return false;
    }

    /* ------------------------------------------------------------ 声音招式 / 天禀 */

    /* 声音招式名单（任务卡 VOW-180 确认的 5 条；数据暂无 sound 字段，按 id / 名称判定，不改 datas） */
    const SOUND_SKILLS = [
        { id: 's008', name: '鸣响' },
        { id: 's015', name: '绕梁' },
        { id: 's016', name: '合声' },
        { id: 's019', name: '初簧' },
        { id: 's024', name: '眠歌' }
    ];

    /* 合声（两段式）专用：第一段发声造成伤害并留下回响，紧接的下一次行动再用合声 → 与回响交叠，特攻 +2 */
    const ECHO_SKILL = { id: 's016', name: '合声' };

    function isSoundSkill(skill) {
        if (!skill) return false;
        if (skill.sound === true) return true;
        const id = String(skill.id == null ? '' : skill.id);
        const name = String(skill.name || '');
        return SOUND_SKILLS.some(x => (id && id === x.id) || (name && name === x.name));
    }

    function isEchoSkill(skill) {
        if (!skill) return false;
        const id = String(skill.id == null ? '' : skill.id);
        return (id && id === ECHO_SKILL.id) || String(skill.name || '') === ECHO_SKILL.name;
    }

    /** 招式当前能不能使出来：静音场地之下，声音招式对场上所有精灵（敌我双方、包括释放者自己）均不可用 */
    function canUseSkill(fighter, skill, field) {
        if (field && field.terrain === 'silence' && isSoundSkill(skill)) {
            return {
                ok: false,
                reason: '静音场地之下，' + ((fighter && fighter.name) || '精灵') + '无法发声，声音招式「' + (skill && skill.name || '') + '」不可用'
            };
        }
        return { ok: true, reason: '' };
    }

    /* 已接入引擎的天禀名 */
    const ABILITY_NAMES = { tingfeng: '听风', shunfeng: '顺风', yinfeng: '引风', jingyin: '静音' };

    function hasAbility(f, name) {
        return !!(f && name && String(f.ability || '').trim() === name);
    }

    /* ------------------------------------------------------------ 异常状态定义 */

    const STATUS_META = {
        burn:      { key: 'burn',      name: '灼伤', icon: '🔥', color: '#ea580c', desc: '物理伤害 ×0.5，回合末损失 1/16 最大体力' },
        para:      { key: 'para',      name: '麻痹', icon: '⚡', color: '#ca8a04', desc: '速度 ×0.5，25% 无法行动' },
        poison:    { key: 'poison',    name: '中毒', icon: '☠️', color: '#7c3aed', desc: '回合末损失 1/8 最大体力' },
        badpoison: { key: 'badpoison', name: '剧毒', icon: '☠️', color: '#6d28d9', desc: '回合末损失递增（1/16、2/16…最多 15/16）' },
        sleep:     { key: 'sleep',     name: '睡眠', icon: '💤', color: '#64748b', desc: '1~3 回合无法行动后自然苏醒' },
        freeze:    { key: 'freeze',    name: '冰冻', icon: '🧊', color: '#0ea5e9', desc: '无法行动，每回合 20% 解冻；受火系招式立即解冻' }
    };
    const CONFUSION_META = { key: 'confusion', name: '混乱', icon: '💫', color: '#db2777', desc: '1~4 回合内 50% 攻击自己' };

    /* 属性对异常状态的免疫（宝可梦规则） */
    const STATUS_IMMUNE_TYPES = {
        burn: ['火'],
        freeze: ['冰'],
        para: ['电'],
        poison: ['毒', '钢'],
        badpoison: ['毒', '钢']
    };

    /* 先制招式名单（52poke「优先度」条目） */
    const PRIORITY_MOVES = {
        '神速': 2, '电光一闪': 1, '子弹拳': 1, '冰砾': 1, '音速拳': 1, '影子偷袭': 1, '突袭': 1,
        '真空波': 1, '水流喷射': 1, '飞水手里剑': 1, '击掌奇袭': 3, '守住': 4, '看穿': 4, '挺住': 4, '佯攻': 2
    };

    /* ------------------------------------------------------------ 能力阶级 */

    // natures-data 里 up/down 用中文能力名，映射到内部键
    const STAT_NAME_TO_KEY = { '攻击': 'atk', '防御': 'def', '特攻': 'spa', '特防': 'spd', '速度': 'spe' };
    const STAT_KEY_TO_NAME = { atk: '攻击', def: '防御', spa: '特攻', spd: '特防', spe: '速度' };

    /* ±6 级修正倍率：+n = (2+n)/2，-n = 2/(2-n)（宝可梦第三世代起标准） */
    function stageMult(stage) {
        const s = Math.max(-6, Math.min(6, stage | 0));
        return s >= 0 ? (2 + s) / 2 : 2 / (2 - s);
    }

    /**
     * 宝可梦能力值公式（个体值按满值 31、无努力值折算）：
     *   HP    = floor((2×种族 + 31) × L / 100) + L + 10
     *   其他  = (floor((2×种族 + 31) × L / 100) + 5) × 性格修正
     */
    function computeStats(base, level, nature) {
        const L = Math.max(1, level | 0);
        const stat = (key) => {
            const b = base[key] === undefined ? 1 : base[key];
            return Math.floor((2 * b + 31) * L / 100) + 5;
        };
        const out = {
            hp: Math.floor((2 * (base.hp === undefined ? 1 : base.hp) + 31) * L / 100) + L + 10,
            atk: stat('atk'),
            def: stat('def'),
            spa: stat('spa'),
            spd: stat('spd'),
            spe: stat('spe')
        };

        // 性格加减（±10%）
        if (nature) {
            const up = STAT_NAME_TO_KEY[nature.up];
            const down = STAT_NAME_TO_KEY[nature.down];
            if (up && up !== 'hp') out[up] = Math.floor(out[up] * 1.1);
            if (down && down !== 'hp') out[down] = Math.floor(out[down] * 0.9);
        }
        return out;
    }

    /**
     * 有效能力阶级（不改写 stages）：
     *   顺风（t017）—— 天气为大风 gale 时速度临时 +1（与已有升降叠加，之后夹在 ±6 内）；风停即失效，不留永久改动
     * 其他能力原样返回 stages 里的值。
     */
    function effStages(f, field) {
        const st = (f && f.stages) || {};
        const out = {
            atk: st.atk || 0,
            def: st.def || 0,
            spa: st.spa || 0,
            spd: st.spd || 0,
            spe: st.spe || 0
        };
        if (field && field.weather === 'gale' && hasAbility(f, ABILITY_NAMES.shunfeng)) {
            out.spe = Math.max(-6, Math.min(6, out.spe + 1));
        }
        return out;
    }

    /* 麻痹 ×0.5 + 有效速度阶级（行动顺序用；field 可选，传入时计入顺风） */
    function effSpeed(f, field) {
        let v = f.stats.spe * stageMult(effStages(f, field).spe);
        if (f.status && f.status.key === 'para') v *= 0.5;
        return v;
    }

    /**
     * 组装一名参战精灵。
     * vow      种族数据（types / stats / image / name / ability）
     * opts     { side, level, nature, skills: [{name,type,category,power}], displayName, image, ability }
     *          ability 不传时取 vow.ability；传空串 '' 表示这只精灵不带天禀
     */
    function buildFighter(vow, opts) {
        const o = opts || {};
        const level = Math.max(1, Math.min(100, o.level || 50));
        const base = vow.stats || {};
        return {
            side: o.side || 'A',
            name: o.displayName || vow.name,
            speciesName: vow.name,
            types: (vow.types || []).slice(),
            level: level,
            image: o.image !== undefined ? o.image : (vow.image || ''),
            stats: computeStats(base, level, o.nature),
            skills: (o.skills || []).slice(),
            ability: String((o.ability !== undefined ? o.ability : (vow.ability || '')) || '').trim(),   // 天禀名，可空
            stages: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
            status: null,        // 异常状态 { key, turns }（灼伤/中毒等 turns 无意义）
            confusion: 0,        // 状态变化：混乱剩余行动次数
            flinch: false,       // 状态变化：畏缩（本回合未行动则跳过）
            toxicCounter: 1,     // 剧毒伤害计数
            echo: false,         // 合声（s016）第一段已发出、留下的回响（留到紧接着的下一次行动）
            maxHp: 0,
            hp: 0
        };
    }

    const initHp = (fighter) => { fighter.maxHp = fighter.stats.hp; fighter.hp = fighter.stats.hp; };

    /* ------------------------------------------------------------ 追加效果解析 */

    /**
     * 从招式「效果」文案解析追加效果。全部来自 52poke「追加效果」条目分类：
     *   异常状态 / 能力升降 / 畏缩 / 混乱 / 吸取回复 / 反作用力
     * 返回数组，元素形如：
     *   { type:'status', key:'burn', chance:0.1 }
     *   { type:'stat', target:'self'|'foe', stat:'atk', delta:1, chance:1 }
     *   { type:'flinch'|'confusion', chance }
     *   { type:'drain', frac:0.5 } / { type:'recoil', frac:0.25 }
     */
    function parseEffects(skill) {
        const text = String(skill.effect || '');
        if (!text) return [];
        const out = [];
        const sentences = text.split(/[\r\n。；]+/).map(s => s.trim()).filter(Boolean);
        const chanceOf = (seg, target) => {
            if (target === 'self') return 1;   // 自我强化 / 自我削弱是写明的事实，不掷骰
            const m = seg.match(/(\d+(?:\.\d+)?)%/);
            if (m) return Math.min(1, parseFloat(m[1]) / 100);
            if (/有时|偶尔|几率|概率|一定几率|可能/.test(seg)) return 0.1;
            if (skill.category === '变化') return 1;
            return 0.1;   // 攻击招式未写概率时按宝可梦最常见的 10% 处理
        };
        const segmentFor = (re) => sentences.find(seg => re.test(seg)) || '';

        // 异常状态（混乱单独归类为状态变化）；概率只取关键词所在句
        const stMap = [
            [/灼伤|灼烧|烧伤|炙烧|烫伤/, 'burn', 'status'],
            [/麻痹/, 'para', 'status'],
            [/剧毒/, 'badpoison', 'status'],
            [/中毒/, 'poison', 'status'],
            [/冰冻|冻僵/, 'freeze', 'status'],
            [/睡眠|催眠|陷入沉睡|哈欠/, 'sleep', 'status']
        ];
        for (const [re, key, type] of stMap) {
            const seg = segmentFor(re);
            if (seg) { out.push({ type: type, key: key, chance: chanceOf(seg) }); break; }
        }
        const confusionSeg = segmentFor(/混乱/);
        if (confusionSeg) out.push({ type: 'confusion', chance: chanceOf(confusionSeg) });
        const flinchSeg = segmentFor(/畏缩|退缩|害怕/);
        if (flinchSeg) out.push({ type: 'flinch', chance: chanceOf(flinchSeg) });

        // 能力变化：逐句解析（「令目标的攻击降低1级」「提高自己的防御」等）
        for (const seg of sentences) {
            const m = seg.match(/(攻击|防御|特攻|特防|速度)[^\u4e00-\u9fa5]{0,6}?(提高|提升|上升|增强|降低|下降|减弱)(?:\s*)(\d)?\s*级?/);
            if (!m) continue;
            const stat = STAT_NAME_TO_KEY[m[1]];
            if (!stat) continue;
            if (/无视|无法/.test(seg)) continue;
            /* 条件触发的二段效果（如合声「再次使用本招式…自身特攻提高 2 级」）不是当回合立即结算，
               交给招式专用逻辑处理，这里跳过避免重复结算 */
            if (/再次使用本招式|第二回合/.test(seg)) continue;
            const up = /提高|提升|上升|增强/.test(m[2]);
            const delta = (m[3] ? parseInt(m[3]) : (/大幅|巨幅|极大幅/.test(seg) ? 2 : 1)) * (up ? 1 : -1);
            let target;
            if (/目标|对手|对方/.test(seg) && !/自己|自身/.test(seg)) target = 'foe';
            else if (/自己|自身|我方/.test(seg)) target = 'self';
            else target = up ? 'self' : 'foe';
            out.push({ type: 'stat', target: target, stat: stat, delta: delta, chance: chanceOf(seg, target) });
        }

        // 吸取 / 反作用力
        if (/回复[^。\n]{0,10}伤害|吸取|吸血|吸收/.test(text)) out.push({ type: 'drain', frac: /一半|1\/2/.test(text) ? 0.5 : 0.25 });
        if (/反作用|自己[^。\n]{0,12}受到[^。\n]{0,12}伤害|受到不小的伤害/.test(text)) out.push({ type: 'recoil', frac: /三分之一|1\/3/.test(text) ? 1 / 3 : 0.25 });
        return out;
    }

    /* 优先度：数据字段优先，其次知名先制技名单，最后效果文本含「先制」 */
    function getPriority(skill) {
        if (!skill) return 0;
        if (typeof skill.priority === 'number') return skill.priority;
        if (PRIORITY_MOVES[skill.name]) return PRIORITY_MOVES[skill.name];
        if (/先制|必定先攻|先手攻击/.test(String(skill.effect || ''))) return 1;
        return 0;
    }

    /* ------------------------------------------------------------ 伤害计算 */

    /** 天气对招式威力的影响。返回 { mult, failed }，failed 表示招式完全失效 */
    function weatherDamageMult(weatherKey, skillType) {
        if (weatherKey === 'sun') {
            if (skillType === '火') return { mult: 1.5 };
            if (skillType === '水') return { mult: 0.5 };
        }
        if (weatherKey === 'desolate') {
            if (skillType === '火') return { mult: 1.5 };
            if (skillType === '水') return { failed: true };
        }
        if (weatherKey === 'rain') {
            if (skillType === '水') return { mult: 1.5 };
            if (skillType === '火') return { mult: 0.5 };
        }
        if (weatherKey === 'deluge') {
            if (skillType === '水') return { mult: 1.5 };
            if (skillType === '火') return { failed: true };
        }
        return { mult: 1 };
    }

    function terrainDamageMult(terrainKey, skillType) {
        const t = TERRAINS[terrainKey];
        if (!t) return 1;
        if (t.boostType && skillType === t.boostType) return 1.3;
        if (t.vsType && skillType === t.vsType) return 0.5;
        return 1;
    }

    /* 暴雨中的打雷 / 冰雹中的暴风雪必中（宝可梦规则） */
    const ALWAYS_HIT_IN_WEATHER = [
        { re: /打雷|鸣雷|雷击|雷霆/, weather: 'rain' },
        { re: /暴风雪|雪崩/, weather: 'hail' }
    ];

    /**
     * 计算一次攻击。返回事件对象（含伤害、倍率明细、是否命中/失效/要害）。
     * field = { weather, terrain, weatherTurns, terrainTurns }
     */
    function calcAttack(attacker, defender, skill, field, rng) {
        const random = rng || Math.random;
        const ev = {
            kind: 'attack',
            attacker: attacker.name,
            defender: defender.name,
            skill: skill,
            missed: false,
            failed: false,
            critical: false,
            damage: 0,
            effectiveness: 1,
            breakdown: []
        };

        // 极端天气下的招式失效（大日照下水系 / 大雨下火系）
        const w0 = weatherDamageMult(field.weather, skill.type);
        if (w0.failed) {
            ev.failed = true;
            ev.text = (WEATHERS[field.weather] || {}).name + '之下，' + skill.type + '属性招式完全失效——' + attacker.name + '的' + skill.name + '没能造成任何伤害！';
            return ev;
        }

        // 命中判定：大雾 ×0.6；暴雨中的打雷 / 冰雹中的暴风雪必中
        const always = ALWAYS_HIT_IN_WEATHER.find(h => h.weather === field.weather && h.re.test(String(skill.name || '')));
        if (!always && field.weather === 'fog' && random() > 0.6) {
            ev.missed = true;
            ev.text = attacker.name + '的' + skill.name + '在大雾中偏了，没有命中！';
            return ev;
        }
        if (always && field.weather === 'fog' && random() > 0.9) {
            ev.missed = true;
            ev.text = attacker.name + '的' + skill.name + '在大雾中偏了，没有命中！';
            return ev;
        }

        const typeMult = (typeof getComboMultiplier === 'function')
            ? getComboMultiplier(skill.type, defender.types || [])
            : 1;
        ev.effectiveness = typeMult;
        if (typeMult === 0) {
            ev.damage = 0;
            ev.text = '这对' + defender.name + '完全没有效果…';
            return ev;
        }

        const isPhysical = skill.category === '物理';
        // 能力阶级修正（击中要害时：攻方降阶按 0、守方升阶按 0——宝可梦第三世代起规则）
        const crit = random() < 1 / 24;
        ev.critical = crit;
        const offKey = isPhysical ? 'atk' : 'spa';
        const defKey = isPhysical ? 'def' : 'spd';
        const offStage = crit ? Math.max(0, attacker.stages[offKey]) : attacker.stages[offKey];
        const defStage = crit ? Math.min(0, defender.stages[defKey]) : defender.stages[defKey];
        const A = Math.floor(attacker.stats[offKey] * stageMult(offStage));
        let D = Math.floor(defender.stats[defKey] * stageMult(defStage));
        if (crit) ev.breakdown.push('击中要害！');
        if (offStage !== 0) ev.breakdown.push(STAT_KEY_TO_NAME[offKey] + (offStage > 0 ? '+' : '') + offStage + '（×' + stageMult(offStage).toFixed(2) + '）');
        if (defStage !== 0) ev.breakdown.push('对方' + STAT_KEY_TO_NAME[defKey] + (defStage > 0 ? '+' : '') + defStage + '（×' + stageMult(defStage).toFixed(2) + '）');

        const power = Math.max(1, skill.power || 40);

        // 沙暴：岩石系特防 ×1.5；下雪：冰系防御 ×1.5（宝可梦规则）
        if (field.weather === 'sand' && !isPhysical && (defender.types || []).indexOf('岩石') !== -1) {
            D = Math.floor(D * 1.5);
            ev.breakdown.push('沙暴中岩石系特防 ×1.5');
        }
        if (field.weather === 'snow' && isPhysical && (defender.types || []).indexOf('冰') !== -1) {
            D = Math.floor(D * 1.5);
            ev.breakdown.push('下雪中冰系防御 ×1.5');
        }

        // 宝可梦官方公式（Gen5+ 取整方式）
        let base = Math.floor(Math.floor((Math.floor(2 * attacker.level / 5) + 2) * power * A / D) / 50) + 2;
        ev.breakdown.push('基础伤害 ' + base);

        let mult = 1;
        if (crit) { mult *= 1.5; ev.breakdown.push('击中要害 ×1.5'); }

        const stab = (attacker.types || []).indexOf(skill.type) !== -1;
        if (stab) { mult *= 1.5; ev.breakdown.push('本系加成 ×1.5'); }

        if (typeMult !== 1) { mult *= typeMult; ev.breakdown.push('属性克制 ×' + typeMult); }

        const wMult = w0.mult;
        if (wMult !== 1) { mult *= wMult; ev.breakdown.push((WEATHERS[field.weather] || {}).name + ' ×' + wMult); }

        const tMult = terrainDamageMult(field.terrain, skill.type);
        if (tMult !== 1) { mult *= tMult; ev.breakdown.push((TERRAINS[field.terrain] || {}).name + ' ×' + tMult); }

        // 灼伤：物理伤害 ×0.5（宝可梦规则）
        if (attacker.status && attacker.status.key === 'burn' && isPhysical) {
            mult *= 0.5;
            ev.breakdown.push('灼伤 ×0.5');
        }

        const roll = (0.85 + random() * 0.15);
        mult *= roll;
        ev.breakdown.push('随机波动 ×' + roll.toFixed(2));

        const damage = Math.max(1, Math.floor(base * mult));
        ev.damage = damage;
        ev.text = attacker.name + '使用了' + skill.name + '！'
            + (crit ? '击中了要害！' : '')
            + (typeMult > 1 ? '效果拔群！' : (typeMult < 1 ? '效果不理想…' : ''));
        return ev;
    }

    /* ------------------------------------------------------------ 状态施加 */

    /**
     * 尝试给目标施加异常状态 / 混乱。
     * 返回事件；失败（免疫/已有状态）返回 note 事件。
     */
    function applyStatus(attacker, target, key, field) {
        const label = key === 'confusion' ? CONFUSION_META.name : STATUS_META[key].name;
        // 迷雾场地：不会陷入异常状态（宝可梦规则）；电气场地：不会入睡
        if (field.terrain === 'misty' && key !== 'confusion') {
            return { kind: 'note', text: '迷雾场地守护着' + target.name + '，不会陷入' + label + '状态。' };
        }
        if (field.terrain === 'electric' && key === 'sleep') {
            return { kind: 'note', text: '电气场地之下，' + target.name + '不会入睡。' };
        }
        if (key !== 'confusion') {
            // 异常状态不可共存（宝可梦规则）
            if (target.status) {
                return { kind: 'note', text: target.name + '已经处于' + STATUS_META[target.status.key].name + '状态，不会陷入' + label + '。' };
            }
            // 属性免疫
            const immune = STATUS_IMMUNE_TYPES[key] || [];
            if ((target.types || []).some(t => immune.indexOf(t) !== -1)) {
                return { kind: 'note', text: target.name + '是' + immune.join('/') + '属性，免疫' + label + '状态。' };
            }
            // 大日照下不会冰冻（宝可梦规则）
            if (key === 'freeze' && (field.weather === 'sun' || field.weather === 'desolate')) {
                return { kind: 'note', text: (WEATHERS[field.weather] || {}).name + '之下，' + target.name + '不会陷入冰冻状态。' };
            }
            const meta = STATUS_META[key];
            target.status = { key: key, turns: key === 'sleep' ? 1 + Math.floor(Math.random() * 3) : 0 };
            return { kind: 'status', text: target.name + '陷入了' + meta.name + '状态！（' + meta.desc + '）', side: target.side, key: key };
        }
        // 混乱（状态变化，可与异常状态共存）
        if (target.confusion > 0) {
            return { kind: 'note', text: target.name + '已经处于混乱状态。' };
        }
        target.confusion = 1 + Math.floor(Math.random() * 4);   // 1~4 行动次数
        return { kind: 'status', text: target.name + '混乱了！（' + CONFUSION_META.desc + '）', side: target.side, key: 'confusion' };
    }

    /** 能力阶级变化（±6 级封顶，宝可梦规则） */
    function applyStatChange(target, stat, delta) {
        const name = STAT_KEY_TO_NAME[stat];
        const before = target.stages[stat];
        const after = Math.max(-6, Math.min(6, before + delta));
        target.stages[stat] = after;
        if (after === before) {
            return { kind: 'note', text: target.name + '的' + name + '已经无法再' + (delta > 0 ? '提高' : '降低') + '了！' };
        }
        const steps = Math.abs(after - before);
        const word = delta > 0 ? (steps >= 2 ? '大幅提高了' : '提高了') : (steps >= 2 ? '大幅降低了' : '降低了');
        return { kind: 'stat-change', text: target.name + '的' + name + word + steps + '级！', side: target.side, stat: stat, delta: delta, after: after };
    }

    /* ------------------------------------------------------------ 回合流程 */

    /** 回合末结算：异常状态磨血 → 天气磨血/青草回复 → 天气/场地消退 */
    function endOfTurn(a, b, field, events) {
        for (const f of [a, b]) {
            if (f.hp <= 0) continue;
            if (f.status && f.status.key === 'burn') {
                const dmg = Math.max(1, Math.floor(f.maxHp / 16));
                f.hp = Math.max(0, f.hp - dmg);
                events.push({ kind: 'status-dmg', text: '灼伤折磨着' + f.name + '，损失了 ' + dmg + ' 点体力。', side: f.side, hpAfter: f.hp });
                if (f.hp <= 0) events.push({ kind: 'faint', text: f.name + '倒下了！' });
            } else if (f.status && (f.status.key === 'poison' || f.status.key === 'badpoison')) {
                const n = f.status.key === 'poison' ? 8 : 16;
                const cnt = f.status.key === 'badpoison' ? Math.min(15, f.toxicCounter++) : 1;
                const dmg = Math.max(1, Math.floor(f.maxHp * cnt / n));
                f.hp = Math.max(0, f.hp - dmg);
                events.push({ kind: 'status-dmg', text: '毒素侵蚀着' + f.name + '，损失了 ' + dmg + ' 点体力。', side: f.side, hpAfter: f.hp });
                if (f.hp <= 0) events.push({ kind: 'faint', text: f.name + '倒下了！' });
            }
        }
        // 天气磨血 / 青草回复
        for (const f of [a, b]) {
            if (f.hp <= 0) continue;
            if (field.weather === 'sand' || field.weather === 'hail') {
                const immune = field.weather === 'sand' ? ['地面', '岩石', '钢'] : ['冰'];
                const hurt = !(f.types || []).some(t => immune.indexOf(t) !== -1);
                if (!hurt) {
                    events.push({ kind: 'note', text: f.name + '不受' + (WEATHERS[field.weather] || {}).name + '影响。' });
                } else {
                    const dmg = Math.max(1, Math.floor(f.maxHp / 16));
                    f.hp = Math.max(0, f.hp - dmg);
                    events.push({ kind: 'chip', text: (WEATHERS[field.weather] || {}).name + '刮着，' + f.name + '受到了 ' + dmg + ' 点伤害！', side: f.side, hpAfter: f.hp });
                    if (f.hp <= 0) events.push({ kind: 'faint', text: f.name + '倒下了！' });
                }
            }
            if (field.terrain === 'grassy') {
                const heal = Math.max(1, Math.floor(f.maxHp / 16));
                f.hp = Math.min(f.maxHp, f.hp + heal);
                events.push({ kind: 'heal', text: '青草场地滋养着' + f.name + '，回复了 ' + heal + ' 点体力。', side: f.side, hpAfter: f.hp });
            }
        }
        // 天气 / 场地消退
        const defs = [
            ['weather', 'weatherTurns', '天气', 'weather-end'],
            ['terrain', 'terrainTurns', '场地', 'terrain-end']
        ];
        for (const [key, nKey, label, kind] of defs) {
            const n = field[nKey];
            if (typeof n !== 'number' || !isFinite(n) || n <= 0) continue;
            field[nKey] = n - 1;
            if (field[nKey] === 0 && field[key]) {
                events.push({ kind: kind, text: label + '的效果消失了。', key: field[key] });
                field[key] = null;
            }
        }
    }

    /**
     * 入场钩子：一名精灵上场（开战首发 / 重新入场）时调用一次，可重复调用（重复入场 = 再调一次）。
     *   · 引风（t018）：天气没被 weatherChangeBlocked 挡住 → 天气变 gale 并刷新 5 回合，自身速度 +1；
     *                   被大日照 / 大雨挡住 → 天气与速度都不生效（只推一条说明事件）；已是 gale 也刷新 5 回合。
     *   · 静音（t015）：把场地变为「静音」并刷新 5 回合（顶掉原场地 / 刷新已有静音）。
     * 会修改 field 与 fighter.stages，返回事件数组；events 参数可传入现成数组以便收集。
     */
    function onEntry(fighter, field, events) {
        const out = events || [];
        if (!fighter || !field) return out;
        if (fighter.hp !== undefined && fighter.hp <= 0) return out;

        if (hasAbility(fighter, ABILITY_NAMES.yinfeng)) {
            const cur = field.weather;
            if (weatherChangeBlocked(cur, 'gale')) {
                out.push({
                    kind: 'ability', ability: '引风',
                    text: (WEATHERS[cur] || {}).name + '之下，' + fighter.name + '的「引风」被压住了，刮不起大风！'
                });
            } else {
                field.weather = 'gale';
                field.weatherTurns = FIELD_TURNS;
                out.push({
                    kind: 'weather', ability: '引风', key: 'gale', prev: cur,
                    text: fighter.name + '的「引风」发动，刮起了大风！（' + WEATHERS.gale.desc + '，持续 ' + FIELD_TURNS + ' 回合）'
                });
                if (!fighter.stages) fighter.stages = { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
                out.push(applyStatChange(fighter, 'spe', 1));
            }
        }

        if (hasAbility(fighter, ABILITY_NAMES.jingyin)) {
            const prev = field.terrain;
            field.terrain = 'silence';
            field.terrainTurns = FIELD_TURNS;
            out.push({
                kind: 'terrain', ability: '静音', key: 'silence', prev: prev,
                text: fighter.name + '的「静音」发动，场地变成了静音！（' + TERRAINS.silence.desc + '，持续 ' + FIELD_TURNS + ' 回合）'
            });
        }
        return out;
    }

    /**
     * 执行一个回合。
     * a / b     两名参战精灵（buildFighter 产物，已 initHp）
     * skillA/B  双方本回合选的招式对象
     * field     { weather, terrain, weatherTurns, terrainTurns }（会被本函数修改）
     * rng       可注入的随机函数
     * 返回 { events: [...], over: bool, winner: name|null }
     */
    function executeTurn(a, b, skillA, skillB, field, rng) {
        const random = rng || Math.random;
        const events = [];
        const acted = new Set();   // 已行动的精灵（畏缩判定用）

        /** 单个行动（先手判定后的全部状态检查） */
        const act = (attacker, defender, skill) => {
            if (attacker.hp <= 0) return;

            // 畏缩（宝可梦：本回合未行动时无法使出招式）
            if (attacker.flinch) {
                attacker.flinch = false;
                events.push({ kind: 'flinch', text: attacker.name + '因为害怕而畏缩了，无法使出招式！' });
                return;
            }

            // 混乱（宝可梦：50% 攻击自己，40 威力物理）
            if (attacker.confusion > 0) {
                attacker.confusion--;
                if (random() < 0.5) {
                    const selfEv = calcAttack(attacker, attacker, { name: '混乱中的胡乱攻击', type: '一般', category: '物理', power: 40 }, field, random);
                    selfEv.attacker = attacker.name;
                    selfEv.defender = attacker.name;
                    selfEv.text = attacker.name + '混乱了，攻击了自己！';
                    selfEv.selfHit = true;
                    events.push(selfEv);
                    if (!selfEv.missed && selfEv.damage > 0) {
                        attacker.hp = Math.max(0, attacker.hp - selfEv.damage);
                        selfEv.defenderHpAfter = attacker.hp;
                        if (attacker.hp <= 0) events.push({ kind: 'faint', text: attacker.name + '倒下了！' });
                    }
                    if (attacker.confusion <= 0) events.push({ kind: 'note', text: attacker.name + '的混乱解除了。' });
                    return;
                }
                if (attacker.confusion <= 0) {
                    events.push({ kind: 'note', text: attacker.name + '的混乱解除了。' });
                } else {
                    events.push({ kind: 'note', text: attacker.name + '头晕目眩，但稳住了心神…' });
                }
            }

            // 睡眠（宝可梦：1~3 回合后苏醒，苏醒当回合可行动）
            if (attacker.status && attacker.status.key === 'sleep') {
                if (attacker.status.turns > 1) {
                    attacker.status.turns--;
                    events.push({ kind: 'note', text: attacker.name + '睡得很沉…（还剩 ' + attacker.status.turns + ' 回合）' });
                    return;
                }
                attacker.status = null;
                events.push({ kind: 'note', text: attacker.name + '醒过来了！' });
            }

            // 冰冻（宝可梦：每回合 20% 解冻，受火系招式解冻）
            if (attacker.status && attacker.status.key === 'freeze') {
                if (random() < 0.2) {
                    attacker.status = null;
                    events.push({ kind: 'note', text: attacker.name + '的冰冻解除了！' });
                } else {
                    events.push({ kind: 'note', text: attacker.name + '被冻住了，动弹不得…' });
                    return;
                }
            }

            // 麻痹（宝可梦：25% 无法行动）
            if (attacker.status && attacker.status.key === 'para' && random() < 0.25) {
                events.push({ kind: 'note', text: attacker.name + '身体麻痹，无法行动！' });
                return;
            }

            // 静音场地：场上所有精灵（敌我双方、包括释放者自己）无法发声，声音招式使不出来
            if (field.terrain === 'silence' && isSoundSkill(skill)) {
                attacker.echo = false;   // 合声第二段被静音截断：回响散掉，拿不到特攻 +2
                events.push({ kind: 'note', text: '静音场地之下，' + attacker.name + '无法发声，' + skill.name + '使不出来！' });
                return;
            }

            // 合声（s016）两段式：第一段发声造成伤害并留下回响；紧接着的下一次行动再次使合声
            // → 与回响交叠，自身特攻 +2（第二段只结算强化，不再造成伤害）；改用别的招式则回响散掉
            if (isEchoSkill(skill) && attacker.echo) {
                attacker.echo = false;
                events.push({ kind: 'ability', ability: '合声', text: attacker.name + '的合声与回响交叠，音层更厚了！' });
                events.push(applyStatChange(attacker, 'spa', 2));
                return;
            }

            // 天气 / 场地招式
            const fieldChange = detectFieldSkill(skill);
            if (fieldChange) {
                if (fieldChange.type === 'weather') {
                    const cur = field.weather;
                    if (fieldChange.key !== null && fieldChange.key !== cur && weatherChangeBlocked(cur, fieldChange.key)) {
                        events.push({
                            kind: 'note',
                            text: (WEATHERS[cur] || {}).name + '之下，' + attacker.name + '的' + skill.name + '无法改变天气！'
                        });
                        return;
                    }
                    field.weather = fieldChange.key;
                    field.weatherTurns = fieldChange.key === null ? Infinity : FIELD_TURNS;
                    const w = WEATHERS[fieldChange.key];
                    events.push({
                        kind: 'weather',
                        text: w ? (attacker.name + '使用了' + skill.name + '，天气变成了' + w.name + '！（' + w.desc + '，持续 ' + FIELD_TURNS + ' 回合）')
                                : (attacker.name + '使用了' + skill.name + '，天气恢复了正常。'),
                        key: fieldChange.key,
                        prev: cur
                    });
                } else {
                    const prevTerrain = field.terrain;   // 先记旧场地再赋值，prev 才不是新场地（VOW-180 顺手修）
                    field.terrain = fieldChange.key;
                    field.terrainTurns = fieldChange.key === null ? Infinity : FIELD_TURNS;
                    const t = TERRAINS[fieldChange.key];
                    events.push({
                        kind: 'terrain',
                        text: attacker.name + '使用了' + skill.name + '，' + (t ? '场地变成了' + t.name + '！（' + t.desc + '，持续 ' + FIELD_TURNS + ' 回合）' : '场地恢复了正常。'),
                        key: fieldChange.key,
                        prev: prevTerrain
                    });
                }
                return;
            }

            const ev = calcAttack(attacker, defender, skill, field, random);
            events.push(ev);
            // 合声（s016）第一段已发出：留下回响到紧接着的下一次行动（没命中也是发声过了）
            if (isEchoSkill(skill)) attacker.echo = true;
            if (ev.missed || ev.failed) return;

            if (ev.damage > 0) {
                defender.hp = Math.max(0, defender.hp - ev.damage);
                ev.defenderHpAfter = defender.hp;
                if (defender.hp <= 0) {
                    events.push({ kind: 'faint', text: defender.name + '倒下了！' });
                    return;
                }
                // 火系招式命中冰冻目标 → 解冻（宝可梦规则）
                if (defender.status && defender.status.key === 'freeze' && skill.type === '火') {
                    defender.status = null;
                    events.push({ kind: 'note', text: '烈焰融化了坚冰，' + defender.name + '的冰冻解除了！' });
                }
            }

            // 追加效果（宝可梦：命中之后按概率触发）
            for (const fx of parseEffects(skill)) {
                if (random() >= (fx.chance === undefined ? 1 : fx.chance)) continue;
                if (fx.type === 'status' || fx.type === 'confusion') {
                    if (ev.damage <= 0) continue;
                    events.push(applyStatus(attacker, defender, fx.type === 'confusion' ? 'confusion' : fx.key, field));
                } else if (fx.type === 'flinch') {
                    if (ev.damage <= 0 || acted.has(defender)) continue;
                    defender.flinch = true;
                    events.push({ kind: 'note', text: defender.name + '被吓得畏缩了！' });
                } else if (fx.type === 'stat') {
                    const target = fx.target === 'self' ? attacker : defender;
                    // 听风（t016）：大风时自身能力等级不会被对手降低（对手招式造成的降阶一律无效）；
                    // 自身招式自带的「自降」副作用（target === attacker）照旧；风起前已降的不回升；风停即失效
                    if (fx.delta < 0 && target === defender && field.weather === 'gale' && hasAbility(defender, ABILITY_NAMES.tingfeng)) {
                        events.push({ kind: 'ability', ability: '听风', text: '听风：大风之中，' + defender.name + '的' + STAT_KEY_TO_NAME[fx.stat] + '不会被对手降低！' });
                    } else {
                        events.push(applyStatChange(target, fx.stat, fx.delta));
                    }
                } else if (fx.type === 'drain' && ev.damage > 0) {
                    const heal = Math.max(1, Math.floor(ev.damage * fx.frac));
                    attacker.hp = Math.min(attacker.maxHp, attacker.hp + heal);
                    events.push({ kind: 'heal', text: attacker.name + '吸取了力量，回复了 ' + heal + ' 点体力。', side: attacker.side, hpAfter: attacker.hp });
                } else if (fx.type === 'recoil' && ev.damage > 0) {
                    const rec = Math.max(1, Math.floor(ev.damage * fx.frac));
                    attacker.hp = Math.max(0, attacker.hp - rec);
                    events.push({ kind: 'status-dmg', text: attacker.name + '受到了 ' + rec + ' 点反作用力伤害！', side: attacker.side, hpAfter: attacker.hp });
                    if (attacker.hp <= 0) events.push({ kind: 'faint', text: attacker.name + '倒下了！' });
                }
            }
        };

        // 合声回响只留到紧接着的这一回合：回合开始时已经带着回响、这回合又没用上 → 回合末散掉
        const echoAtStart = { a: !!a.echo, b: !!b.echo };

        // 行动顺序：先比优先度（先制招式必先动），同优先度比速度（计入顺风），同速随机（宝可梦规则）
        const priA = getPriority(skillA), priB = getPriority(skillB);
        let aFirst;
        if (priA !== priB) aFirst = priA > priB;
        else {
            const speA = effSpeed(a, field), speB = effSpeed(b, field);
            aFirst = speA > speB || (speA === speB && random() < 0.5);
        }
        const order = aFirst
            ? [[a, b, skillA], [b, a, skillB]]
            : [[b, a, skillB], [a, b, skillA]];

        if (priA !== priB) {
            const fast = priA > priB ? a.name : b.name;
            events.push({ kind: 'note', text: fast + '的招式优先度更高，抢先行动！' });
        }

        for (const [att, def, skill] of order) {
            act(att, def, skill);
            acted.add(att);
        }

        // 上一回合留下的合声回响，这一回合没接上（改用别的招式 / 被静音 / 没能行动）就散掉
        if (a.echo && echoAtStart.a) a.echo = false;
        if (b.echo && echoAtStart.b) b.echo = false;

        // 回合末：异常状态磨血 → 天气磨血/青草回复 → 天气/场地消退
        endOfTurn(a, b, field, events);

        const over = a.hp <= 0 || b.hp <= 0;
        return {
            events: events,
            over: over,
            winner: over ? (a.hp > 0 ? a.name : (b.hp > 0 ? b.name : null)) : null
        };
    }

    /** 清除双方全部状态（异常状态/混乱/能力阶级/畏缩/合声回响），供页面重置按钮调用 */
    function clearStates(f) {
        f.status = null;
        f.confusion = 0;
        f.flinch = false;
        f.toxicCounter = 1;
        f.echo = false;
        f.stages = { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
    }

    return {
        WEATHERS: WEATHERS,
        TERRAINS: TERRAINS,
        STATUS_META: STATUS_META,
        CONFUSION_META: CONFUSION_META,
        FIELD_TURNS: FIELD_TURNS,
        SOUND_SKILLS: SOUND_SKILLS,
        ABILITY_NAMES: ABILITY_NAMES,
        detectFieldSkill: detectFieldSkill,
        parseEffects: parseEffects,
        getPriority: getPriority,
        stageMult: stageMult,
        computeStats: computeStats,
        buildFighter: buildFighter,
        initHp: initHp,
        calcAttack: calcAttack,
        executeTurn: executeTurn,
        clearStates: clearStates,
        isSoundSkill: isSoundSkill,
        canUseSkill: canUseSkill,
        hasAbility: hasAbility,
        effStages: effStages,
        effSpeed: effSpeed,
        onEntry: onEntry
    };
})();

// 挂到 window 上，方便页面与其他脚本以 window.BattleEngine 访问
window.BattleEngine = BattleEngine;
