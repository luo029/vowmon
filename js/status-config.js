/* ==========================================================================
   Vowmon 状态共享表 —— 技能详情页 / 规则说明等只读展示使用
   --------------------------------------------------------------------------
   战斗判定仍以 js/battle-engine.js 的 STATUS_META 为准，本表不改判定逻辑。
   颜色只给 CSS 变量名，由调用方决定怎么取值。
   ========================================================================== */
window.STATUS_CONFIG = [
    {
        key: 'burn', name: '灼伤', icon: '🔥', varName: '--status-burn',
        desc: '物理伤害 ×0.5；回合末损失最大体力的 1/16',
        immune: '火'
    },
    {
        key: 'para', name: '麻痹', icon: '⚡', varName: '--status-para',
        desc: '速度 ×0.5；每次行动 25% 无法行动',
        immune: '电'
    },
    {
        key: 'poison', name: '中毒', icon: '☠️', varName: '--status-poison',
        desc: '回合末损失最大体力的 1/8',
        immune: '毒、钢'
    },
    {
        key: 'badpoison', name: '剧毒', icon: '☠️', varName: '--status-badpoison',
        desc: '回合末损失 1/16 → 2/16 → …，最多 15/16',
        immune: '毒、钢'
    },
    {
        key: 'sleep', name: '睡眠', icon: '💤', varName: '--status-sleep',
        desc: '1~3 回合无法行动后自然苏醒；电气场地不入睡',
        immune: ''
    },
    {
        key: 'freeze', name: '冰冻', icon: '🧊', varName: '--status-freeze',
        desc: '无法行动；每回合 20% 解冻；受火系招式立即解冻',
        immune: '冰'
    },
    {
        key: 'confusion', name: '混乱', icon: '💫', varName: '--status-confusion',
        desc: '1~4 回合内 50% 攻击自己',
        immune: ''
    }
];

window.STATUS_BY_NAME = {
    '灼伤': 'burn',
    '灼烧': 'burn',
    '烧伤': 'burn',
    '炙烧': 'burn',
    '烫伤': 'burn',
    '麻痹': 'para',
    '中毒': 'poison',
    '剧毒': 'badpoison',
    '睡眠': 'sleep',
    '催眠': 'sleep',
    '冰冻': 'freeze',
    '冻僵': 'freeze',
    '混乱': 'confusion'
};
