/* ==========================================================================
   Vowmon Wiki · 神话原型库（佛教 / 印度 / 耆那 / 锡克 / 日本妖怪）
   追加索引，不存典籍原文。加载顺序：myth-data.js → myth-data-cn.js → 本文件。
   ========================================================================== */
(function () {
    'use strict';

    var P = [
        ['buddhist-guardians', '佛教护法', 'Buddhist Guardians', 'south-asia', '佛典体系', '帝释、梵天、四大天王、天龙八部与明王，护持佛法的战斗面。', 'https://www.godchecker.com/buddhist-mythology/pantheon/'],
        ['buddhist-arhat', '佛教罗汉', 'Buddhist Arhats', 'south-asia', '佛典体系', '佛陀弟子与十六罗汉，各有第一法门，是“人也能修成”的原型。', 'https://www.godchecker.com/buddhist-mythology/pantheon/'],
        ['jain', '耆那教', 'Jain', 'south-asia', '印度宗教', '二十四位渡津者与守护神，极端苦行与非暴力。', 'https://www.godchecker.com/'],
        ['sikh', '锡克教', 'Sikh', 'south-asia', '印度宗教', '十位宗师与永恒之神，尚武、平等与共同体。', 'https://www.godchecker.com/'],
        ['japanese-yokai', '日本妖怪', 'Yokai', 'east-asia', '平安—江户', '百鬼夜行、天狗、河童与狐妖，日本民间想象的怪物谱。', 'https://www.godchecker.com/japanese-mythology/pantheon/']
    ];

    var D = [
        // 佛
        ['buddhist', 'dipankara', '燃灯佛', 'Dipankara', '灯', '过去佛、授记、光明', '灯', '过去佛，为释迦授记。', '过去佛光，授记，灯焰。', '光/火'],
        ['buddhist', 'bhaishajya', '药师佛', 'Bhaisajyaguru', '药', '医药、琉璃、治愈', '药钵', '东方净琉璃世界教主。', '琉璃治愈，药钵，瘟疫净化。', '水/草'],
        ['buddhist', 'amitabha', '阿弥陀佛', 'Amitabha', '接', '无量光、净土、接引', '莲', '西方极乐世界教主。', '无量光，接引往生，莲台。', '光/水'],
        ['buddhist', 'akshobhya', '阿閦佛', 'Akshobhya', '动', '不动、东方、金刚', '金刚杵', '东方妙喜世界教主。', '不动金刚，嗔怒转化，盾。', '钢/光'],
        ['buddhist', 'ratnasambhava', '宝生佛', 'Ratnasambhava', '宝', '宝、南方、平等', '宝珠', '南方宝生世界教主。', '宝珠赐福，平等性智，财富。', '光/妖精'],
        ['buddhist', 'amoghasiddhi', '不空成就佛', 'Amoghasiddhi', '成', '北方、事业、风', '十字杵', '北方成就世界教主。', '事业成就，风刃，无惧。', '飞行/钢'],
        ['buddhist', 'vairocana', '毗卢遮那佛', 'Vairocana', '法', '法身、光明、宇宙', '日轮', '法身佛，五佛中央。', '法界光明，宇宙领域，净化。', '光/超能'],
        ['buddhist', 'locana', '卢舍那佛', 'Locana', '报', '报身、光明、华严', '莲', '报身佛，华严世界。', '华严莲台，光明报身，法界。', '光/草'],

        // 菩萨
        ['buddhist', 'akasagarbha', '虚空藏', 'Akasagarbha', '空', '智慧、财富、虚空', '宝珠', '虚空藏菩萨，赐智慧与财富。', '虚空宝库，智慧剑，财富。', '超能/光'],
        ['buddhist', 'mahastamaprapta', '大势至', 'Mahastamaprapta', '势', '智慧、光明、念佛', '莲', '大势至菩萨，以智慧光普照。', '智慧光，念佛护盾，大势。', '光/超能'],
        ['buddhist', 'suryaprabha', '日光菩萨', 'Suryaprabha', '日', '日光、治愈、阳', '日', '日光菩萨，药师佛胁侍。', '日光治愈，阳炎，驱邪。', '光/火'],
        ['buddhist', 'candraprabha', '月光菩萨', 'Candraprabha', '月', '月光、清凉、阴', '月', '月光菩萨，药师佛胁侍。', '月光清凉，夜域，治愈。', '幽灵/水'],
        ['buddhist', 'bhaisajyaraja', '药王菩萨', 'Bhaisajyaraja', '药', '药、治愈、苦行', '药', '药王菩萨，以身供佛。', '药身治愈，苦行，解毒。', '草/光'],
        ['buddhist', 'bhaisajyasamudgata', '药上菩萨', 'Bhaisajyasamudgata', '药', '药、治愈、净化', '药', '药上菩萨，与药王同行。', '药雾净化，解毒，治愈。', '草/水'],
        ['buddhist', 'vimalakirti', '维摩诘', 'Vimalakirti', '辩', '智慧、辩才、居士', '经卷', '在家菩萨，以辩才示不二法门。', '辩才无碍，智慧剑，幻象。', '超能/光'],
        ['buddhist', 'cundi', '准提菩萨', 'Cundi', '准', '准提、满愿、光明', '准提镜', '准提佛母，满众生愿。', '满愿，准提镜，光明。', '光/超能'],

        // 明王
        ['buddhist-guardians', 'mahamayuri', '孔雀明王', 'Mahamayuri', '孔', '孔雀、解毒、护法', '孔雀', '孔雀明王，以孔雀羽解毒。', '孔雀羽解毒，毒特攻，飞行。', '飞行/草'],
        ['buddhist-guardians', 'acala', '不动明王', 'Acala', '不', '愤怒、不动、火', '剑', '不动明王，降伏一切魔障。', '不动怒火，剑，魔障特攻。', '火/钢'],
        ['buddhist-guardians', 'trailokyavijaya', '降三世明王', 'Trailokyavijaya', '降', '降伏、三界、怒', '三叉戟', '降三世明王，降伏三界。', '三界降伏，三叉戟，威压。', '钢/恶'],
        ['buddhist-guardians', 'kundali', '军荼利明王', 'Kundali', '甘', '甘露、毒、军荼利', '瓶', '军荼利明王，掌甘露与解毒。', '甘露解毒，毒蛇，瓶。', '水/毒'],
        ['buddhist-guardians', 'yamantaka', '大威德明王', 'Yamantaka', '威', '阎魔、死亡、威', '牛头', '大威德明王，降伏阎魔。', '阎魔降伏，牛头，死亡。', '幽灵/火'],
        ['buddhist-guardians', 'vajrayaksha', '金刚夜叉明王', 'Vajrayaksha', '叉', '夜叉、食、怒', '叉', '金刚夜叉明王，啖食恶业。', '食恶业，夜叉，恐惧。', '恶/钢'],
        ['buddhist-guardians', 'hayagriva', '马头明王', 'Hayagriva', '马', '马头、毒、怒', '马头', '马头明王，观音愤怒化身。', '马头嘶鸣，毒蛇，疾驰。', '飞行/毒'],
        ['buddhist-guardians', 'ragaraja', '爱染明王', 'Ragaraja', '染', '爱染、欲望、弓', '弓', '爱染明王，以爱欲调伏。', '爱染弓，魅惑，欲望反转。', '妖精/火'],

        // 罗汉
        ['buddhist-arhat', 'sariputra', '舍利弗', 'Sariputra', '智', '智慧、第一', '经', '智慧第一。', '智慧剑，经卷，预判。', '超能/光'],
        ['buddhist-arhat', 'maudgalyayana', '目犍连', 'Maudgalyayana', '通', '神通、救母、天眼', '锡杖', '神通第一，救母出地狱。', '天眼，锡杖破狱，神通。', '超能/幽灵'],
        ['buddhist-arhat', 'ananda', '阿难', 'Ananda', '闻', '多闻、记忆、侍者', '经', '多闻第一，佛侍者。', '记忆复刻，经卷，护盾。', '超能/光'],
        ['buddhist-arhat', 'mahakasyapa', '迦叶', 'Mahakasyapa', '苦', '苦行、头陀、禅', '钵', '头陀第一，禅宗初祖。', '苦行，禅定，钵。', '草/超能'],
        ['buddhist-arhat', 'subhuti', '须菩提', 'Subhuti', '空', '空性、解空、智慧', '经', '解空第一。', '空性免疫，解空，智慧。', '超能/幽灵'],
        ['buddhist-arhat', 'purna', '富楼那', 'Purna', '说', '说法、辩才', '经', '说法第一。', '辩才，法音，教化。', '超能/光'],
        ['buddhist-arhat', 'katyayana', '迦旃延', 'Katyayana', '论', '论议、分别', '经', '论议第一。', '论议锁定，分析弱点，法。', '超能/钢'],
        ['buddhist-arhat', 'aniruddha', '阿那律', 'Aniruddha', '眼', '天眼、视力', '眼', '天眼第一。', '天眼，透视，远程。', '光/超能'],
        ['buddhist-arhat', 'upali', '优波离', 'Upali', '戒', '戒律、持戒', '戒', '持戒第一。', '戒律锁，破戒反噬，护盾。', '钢/光'],
        ['buddhist-arhat', 'rahula', '罗睺罗', 'Rahula', '密', '密行、佛子', '莲', '密行第一，佛陀之子。', '密行隐匿，莲，佛子。', '超能/草'],
        ['buddhist-arhat', 'pindola', '宾头卢', 'Pindola', '福', '福田、长寿', '钵', '福田第一，长寿。', '福田，长寿，钵。', '草/光'],
        ['buddhist-arhat', 'xianglong', '降龙罗汉', 'Xianglong', '龙', '降龙、神通', '龙', '降龙罗汉，以神通伏龙。', '降龙，龙形，神通。', '龙/钢'],
        ['buddhist-arhat', 'fuhu', '伏虎罗汉', 'Fuhu', '虎', '伏虎、力量', '虎', '伏虎罗汉，伏虎。', '伏虎，虎群，力量。', '格斗/地面'],
        ['buddhist-arhat', 'kanaka', '迦诺迦伐蹉', 'Kanaka', '钵', '罗汉、福田', '钵', '十八罗汉之一。', '福田，钵，护盾。', '草/光'],
        ['buddhist-arhat', 'vanavasa', '伐那婆斯', 'Vanavasa', '林', '罗汉、森林', '林', '十八罗汉之一。', '森林，隐匿，藤。', '草/地面'],

        // 护法
        ['buddhist-guardians', 'shakra', '帝释天', 'Shakra', '帝', '忉利天、雷电、护法', '金刚杵', '佛教护法，忉利天主。', '雷杵，天界，护法。', '雷/飞行'],
        ['buddhist-guardians', 'brahma-buddhist', '梵天', 'Brahma', '梵', '色界、创造、护法', '莲', '佛教护法梵天。', '梵天，光，护法。', '光/超能'],
        ['buddhist-guardians', 'dhritarashtra', '持国天王', 'Dhritarashtra', '东', '东方、音乐、护法', '琵琶', '四大天王之一，持琵琶。', '琵琶音波，东方，护法。', '超能/光'],
        ['buddhist-guardians', 'virudhaka', '增长天王', 'Virudhaka', '南', '南方、剑、护法', '剑', '四大天王之一，持剑。', '剑阵，南方，增长。', '钢/光'],
        ['buddhist-guardians', 'virupaksha', '广目天王', 'Virupaksha', '西', '西方、龙、护法', '龙', '四大天王之一，持龙索。', '龙索，西方，天眼。', '水/光'],
        ['buddhist-guardians', 'vaishravana', '多闻天王', 'Vaishravana', '北', '北方、伞、财', '伞', '四大天王之一，持伞，掌财。', '宝伞，财富，北方。', '光/妖精'],
        ['buddhist-guardians', 'weituo', '韦驮', 'Weituo', '护', '护法、金刚、快速', '金刚杵', '佛教护法韦驮，护寺院。', '韦驮速，金刚杵，护法。', '钢/飞行'],
        ['buddhist-guardians', 'hariti', '鬼子母', 'Hariti', '母', '母性、儿童、护法', '孩子', '鬼子母，从食子到护子。', '母性护盾，儿童，鬼群。', '幽灵/草'],
        ['buddhist-guardians', 'benzaiten', '辩才天', 'Benzaiten', '乐', '音乐、语言、水', '琵琶', '佛教辩才天，掌音乐与语言。', '琵琶，语言，水。', '超能/水'],
        ['buddhist-guardians', 'sridevi', '吉祥天', 'Sri Devi', '吉', '财富、吉祥、护法', '莲', '佛教吉祥天，掌财富。', '财富，莲，吉祥。', '光/妖精'],
        ['buddhist-guardians', 'kangiten', '欢喜天', 'Kangiten', '喜', '障碍、双身、财富', '象', '佛教欢喜天，双身象头。', '破除障碍，双身，财富。', '超能/草'],
        ['buddhist-guardians', 'marici', '摩利支天', 'Marici', '隐', '隐身、光明、战', '猪', '摩利支天，隐身护法。', '隐身，光，猪车。', '光/飞行'],
        ['buddhist-guardians', 'sanjaya', '散脂大将', 'Sanjaya', '将', '药叉、护法、军', '叉', '散脂大将，药叉将。', '药叉军，护法，叉。', '钢/幽灵'],
        ['buddhist-guardians', 'guhyapada', '金刚密迹', 'Guhyapada', '密', '密迹、金刚、护法', '金刚杵', '金刚密迹，护法夜叉。', '密迹，金刚杵，隐匿。', '钢/超能'],

        // 天龙八部
        ['buddhist-guardians', 'deva', '天', 'Deva', '天', '天界、福报、护法', '天冠', '天龙八部之首。', '天界，福报，光。', '光/飞行'],
        ['buddhist-guardians', 'naga-buddhist', '龙', 'Naga', '龙', '龙、水、护法', '蛇冠', '天龙八部之龙。', '水，龙形，毒。', '水/龙'],
        ['buddhist-guardians', 'yaksha', '夜叉', 'Yaksha', '夜', '夜叉、飞行、护法', '叉', '天龙八部之夜叉。', '飞行，叉，鬼。', '幽灵/飞行'],
        ['buddhist-guardians', 'gandharva', '乾闼婆', 'Gandharva', '香', '香、音乐、天', '琴', '天龙八部之乐神。', '音乐，香气，飞行。', '超能/飞行'],
        ['buddhist-guardians', 'asura', '阿修罗', 'Asura', '修', '战争、嫉妒、天', '剑', '天龙八部之阿修罗。', '战争，嫉妒强化，天。', '格斗/恶'],
        ['buddhist-guardians', 'garuda-buddhist', '迦楼罗', 'Garuda', '翅', '鸟、蛇敌、护法', '金翅', '天龙八部之金翅鸟。', '金翅，蛇特攻，飞行。', '飞行/钢'],
        ['buddhist-guardians', 'kinnara', '紧那罗', 'Kinnara', '歌', '歌、舞、天', '琴', '天龙八部之歌神。', '歌舞，音波，飞行。', '超能/飞行'],
        ['buddhist-guardians', 'mahoraga', '摩睺罗迦', 'Mahoraga', '蟒', '蟒、地、护法', '蛇', '天龙八部之蟒神。', '地行，蟒身，毒。', '地面/毒'],

        // 印度补全
        ['hindu', 'krishna', '克里希纳', 'Krishna', '牧', '爱、智慧、化身', '笛', '毗湿奴第八化身，牧牛与《薄伽梵歌》导师。', '笛声魅惑，化身，战车驾驭。', '妖精/超能'],
        ['hindu', 'rama', '罗摩', 'Rama', '王', '王权、弓、正义', '弓', '毗湿奴第七化身，流放后救妻。', '神弓，王权，正义。', '钢/光'],
        ['hindu', 'parvati', '帕尔瓦蒂', 'Parvati', '雪', '雪山、婚姻、母性', '雪山', '雪山神女，湿婆之妻。', '雪山治愈，母性，婚姻。', '冰/草'],
        ['hindu', 'durga', '杜尔迦', 'Durga', '战', '战争、保护、九夜', '三叉戟', '难近母，十臂战神。', '十臂，三叉戟，保护。', '格斗/光'],
        ['hindu', 'ganga', '恒河女神', 'Ganga', '河', '恒河、净化、水', '水', '恒河女神，冲洗罪业。', '恒河净化，水，治愈。', '水/光'],
        ['hindu', 'yamuna', '亚穆纳女神', 'Yamuna', '河', '亚穆纳、水、净化', '水', '亚穆纳河女神。', '河水，净化，水盾。', '水/草'],
        ['hindu', 'surya', '苏利耶', 'Surya', '日', '太阳、光明、治愈', '日轮', '太阳神，每日驾车巡天。', '日轮，光明，治愈。', '火/光'],
        ['hindu', 'chandra', '旃陀罗', 'Chandra', '月', '月亮、夜晚、植物', '月轮', '月神，掌月相与植物。', '月相，夜，植物。', '幽灵/草'],
        ['hindu', 'kubera', '俱毗罗', 'Kubera', '财', '财富、宝藏、北方', '宝库', '财神，守护北方宝藏。', '宝藏，财富，北方。', '妖精/光'],
        ['hindu', 'rahu', '罗睺', 'Rahu', '蚀', '日食、月食、阴影', '蛇头', '吞日月的阿修罗。', '日食，阴影，蛇头。', '恶/幽灵'],
        ['hindu', 'ketu', '计都', 'Ketu', '彗', '彗星、解脱、阴影', '彗星', '彗星与解脱之星。', '彗星，阴影，解脱。', '幽灵/光'],
        ['hindu', 'narasimha', '那罗辛哈', 'Narasimha', '狮', '狮人、护法、愤怒', '狮爪', '毗湿奴狮人化身，撕开暴君。', '狮爪，护法，愤怒。', '格斗/钢'],
        ['hindu', 'vamana', '筏摩那', 'Vamana', '步', '三步、矮身、王权', '步', '毗湿奴矮身化身，三步夺回三界。', '三步领域，矮身闪避，王权。', '超能/地面'],
        ['hindu', 'matsya', '摩蹉', 'Matsya', '鱼', '鱼、洪水、救世', '鱼', '毗湿奴鱼化身，拖船避洪水。', '鱼形，洪水，救世。', '水/龙'],
        ['hindu', 'kalki', '迦尔吉', 'Kalki', '马', '终末、白马、审判', '白马', '毗湿奴未来化身，骑白马终末。', '白马，终末审判，剑。', '钢/光'],
        ['hindu', 'arjuna', '阿周那', 'Arjuna', '箭', '弓箭、英雄、犹豫', '弓', '《薄伽梵歌》中的英雄。', '神箭，英雄，犹豫反转。', '钢/光'],
        ['hindu', 'bhima', '怖军', 'Bhima', '力', '巨力、狼腹、战斗', '狼牙棒', '般度五子之二，巨力。', '巨力，狼牙棒，狼腹。', '格斗/地面'],
        ['hindu', 'draupadi', '黑公主', 'Draupadi', '火', '火祭、王妃、复仇', '火', '般度五子共同之妻，火中生。', '火祭，王妃，复仇。', '火/妖精'],
        ['hindu', 'karna', '迦尔纳', 'Karna', '日', '太阳、弓、悲剧', '弓', '太阳之子，悲剧英雄。', '太阳弓，悲剧，铠甲。', '火/钢'],
        ['hindu', 'drona', '德罗纳', 'Drona', '师', '武艺、导师、兵法', '弓', '般度与俱卢两族的武术导师。', '武艺传授，兵法，弓。', '钢/超能'],

        // 耆那
        ['jain', 'rishabhanatha', '勒舍婆那陀', 'Rishabhanatha', '牛', '第一位渡津者、王权', '牛', '耆那教第一位渡津者。', '王权，苦行，牛。', '光/地面'],
        ['jain', 'neminatha', '内米那陀', 'Neminatha', '弓', '第二十二位、弓箭', '弓', '第二十二位渡津者。', '弓，苦行，非暴力。', '钢/光'],
        ['jain', 'parshvanatha', '帕尔湿瓦那陀', 'Parshvanatha', '蛇', '第二十三位、蛇', '蛇', '第二十三位渡津者，蛇冠。', '蛇冠，非暴力，苦行。', '幽灵/草'],
        ['jain', 'mahavira', '摩诃毗罗', 'Mahavira', '大', '第二十四位、苦行', '白袍', '第二十四位渡津者，大雄。', '苦行，非暴力，白袍。', '光/草'],
        ['jain', 'padmavati', '帕德玛瓦蒂', 'Padmavati', '莲', '守护、莲花、蛇', '莲', '帕尔湿瓦那陀的守护女神。', '莲，蛇，守护。', '水/妖精'],
        ['jain', 'ambika', '安比卡', 'Ambika', '母', '母神、芒果、守护', '芒果', '内米那陀的守护女神。', '芒果，母神，守护。', '草/光'],

        // 锡克
        ['sikh', 'waheguru', '瓦赫古鲁', 'Waheguru', '神', '永恒、光明、音', '光', '锡克教对神的称呼，赞叹之光。', '光明，音，永恒。', '光/超能'],
        ['sikh', 'guru-nanak', '那纳克', 'Guru Nanak', '祖', '祖师、平等、一神', '杖', '锡克教第一代祖师。', '一神，平等，杖。', '光/草'],
        ['sikh', 'guru-gobind', '戈宾德·辛格', 'Guru Gobind Singh', '剑', '第十代、卡尔萨、剑', '剑', '第十代祖师，创立卡尔萨。', '剑，卡尔萨，尚武。', '钢/光'],
        ['sikh', 'guru-arjan', '阿尔詹', 'Guru Arjan', '经', '经典、殉道、社区', '经', '第五代祖师，编纂《阿底·格兰特》。', '经典，殉道，社区。', '光/钢'],
        ['sikh', 'khalsa', '卡尔萨', 'Khalsa', '团', '共同体、尚武、平等', '剑', '锡克教受洗共同体。', '共同体，剑，平等。', '钢/光'],

        // 日本妖怪
        ['japanese-yokai', 'shuten-doji', '酒吞童子', 'Shuten Doji', '酒', '鬼王、酒、头颅', '酒葫芦', '大江山鬼王，嗜酒，被源赖光斩杀。', '酒雾，鬼王，头颅飞行。', '恶/火'],
        ['japanese-yokai', 'ibaraki-doji', '茨木童子', 'Ibaraki Doji', '茨', '鬼、臂、罗生门', '鬼臂', '罗生门之鬼，被渡边纲斩臂。', '鬼臂，再生，罗生门。', '恶/格斗'],
        ['japanese-yokai', 'tamamo', '玉藻前', 'Tamamo no Mae', '狐', '九尾、魅惑、宫廷', '九尾', '九尾狐化美女，祸乱宫廷。', '九尾，魅惑，宫廷诅咒。', '妖精/火'],
        ['japanese-yokai', 'daitengu', '大天狗', 'Daitengu', '天', '山、风、傲慢', '羽扇', '山中大天狗，统领小天狗。', '羽扇飓风，山域，傲慢。', '飞行/恶'],
        ['japanese-yokai', 'karasu-tengu', '鸦天狗', 'Karasu Tengu', '鸦', '鸦、山、剑', '羽', '鸦头天狗，山伏之敌。', '鸦羽，山剑，突袭。', '飞行/钢'],
        ['japanese-yokai', 'onikiri', '鬼切', 'Onikiri', '切', '斩鬼、刀、源氏', '刀', '源氏名刀，斩鬼。', '斩鬼刀，鬼特攻，居合。', '钢/光'],
        ['japanese-yokai', 'kappa', '河童', 'Kappa', '河', '河、水、盘子', '黄瓜', '河童，头顶水盘，力大。', '水盘，河域，黄瓜。', '水/格斗'],
        ['japanese-yokai', 'zashiki', '座敷童子', 'Zashiki Warashi', '童', '家宅、福气、孩童', '童', '座敷童子，带来家运。', '家宅福气，孩童，隐身。', '妖精/光'],
        ['japanese-yokai', 'mokumokuren', '目目连', 'Mokumokuren', '目', '眼睛、墙壁、注视', '眼', '墙壁上长满眼睛的妖怪。', '墙壁眼，注视，恐惧。', '幽灵/恶'],
        ['japanese-yokai', 'hyakki', '百鬼夜行', 'Hyakki Yagyo', '百', '群鬼、夜、游行', '灯笼', '百鬼在夜间列队游行。', '鬼群，夜行，恐惧。', '恶/幽灵'],
        ['japanese-yokai', 'nurikabe', '涂壁', 'Nurikabe', '壁', '墙壁、阻挡、迷路', '墙', '挡住夜路的墙壁妖怪。', '墙壁阻挡，迷宫，土。', '地面/恶'],
        ['japanese-yokai', 'karakasa', '唐伞小僧', 'Karakasa Kozo', '伞', '伞、跳、独眼', '伞', '独眼独脚的伞妖。', '伞跳，独眼，突袭。', '妖精/飞行'],
        ['japanese-yokai', 'chochin', '提灯妖怪', 'Chochin Obake', '灯', '灯、火、惊吓', '提灯', '提灯化成的妖怪。', '灯火，惊吓，照明。', '火/妖精'],
        ['japanese-yokai', 'hashihime', '桥姬', 'Hashihime', '桥', '桥、水、嫉妒', '桥', '桥边女妖，因嫉妒作祟。', '桥域，水，嫉妒诅咒。', '水/幽灵'],
        ['japanese-yokai', 'hone-onna', '骨女', 'Hone Onna', '骨', '骨、女、诱惑', '骨', '白骨女妖，以美色诱人。', '骨身，魅惑，不死。', '幽灵/妖精'],
        ['japanese-yokai', 'jorogumo', '女郎蜘蛛', 'Jorogumo', '蛛', '蜘蛛、化女、网', '蛛网', '女郎蜘蛛，化美女结网。', '蛛网，化形，毒。', '虫/妖精'],
        ['japanese-yokai', 'futakuchi', '二口女', 'Futakuchi Onna', '口', '两张嘴、吃、后脑', '口', '后脑长嘴的女人。', '双口，吞噬，后脑。', '恶/地面'],
        ['japanese-yokai', 'yamamba', '山姥', 'Yamamba', '姥', '山、老女、吃人', '山', '山中老女妖，吃人。', '山域，老女，吞噬。', '草/恶'],
        ['japanese-yokai', 'kamaitachi', '镰鼬', 'Kamaitachi', '镰', '风、镰、切', '镰', '风中之妖，以镰切人。', '风镰，切裂，疾风。', '飞行/钢'],
        ['japanese-yokai', 'nekomata', '猫又', 'Nekomata', '猫', '猫、双尾、亡灵', '猫', '老猫化妖，双尾。', '猫身，双尾，亡灵。', '妖精/幽灵']
    ];

    var base = window.MYTH_DATA;
    if (!base) return;

    var added = {};
    P.forEach(function (r) {
        var item = { id: r[0], name: r[1], en: r[2], region: r[3], era: r[4], blurb: r[5], source: r[6] };
        base.pantheons.push(item);
        added[item.id] = item;
    });

    function meta(id) {
        if (added[id]) return added[id];
        return base.pantheons.find(function (p) { return p.id === id; });
    }

    var start = base.deities.length;
    D.forEach(function (r, i) {
        var p = meta(r[0]);
        base.deities.push({
            idx: start + i,
            p: r[0],
            id: r[0] + '-' + r[1],
            name: r[2],
            en: r[3],
            glyph: r[4],
            domains: r[5].split('、'),
            symbol: r[6],
            note: r[7],
            seed: r[8],
            types: r[9].split('/'),
            pantheon: p ? p.name : r[0],
            region: p ? p.region : 'south-asia',
            source: p ? p.source : 'https://www.godchecker.com/'
        });
    });
})();
