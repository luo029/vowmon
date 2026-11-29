/* ==========================================================================
   Vowmon Wiki · 神话原型库（欧洲 / 非洲 / 美洲 / 大洋洲补全）
   追加索引，不存典籍原文。加载顺序：myth-data.js → cn → in → 本文件。
   ========================================================================== */
(function () {
    'use strict';

    var P = [
        ['hittite', '赫梯神话', 'Hittite', 'west-asia', '青铜时代', '安纳托利亚高原的雷神与丰饶神系，神话常与王权仪式绑定。', 'https://www.godchecker.com/hittite-mythology/pantheon/'],
        ['etruscan', '伊特鲁里亚神话', 'Etruscan', 'europe', '前罗马', '意大利半岛原住民的神系，罗马占卜与冥界观念的源头之一。', 'https://www.godchecker.com/etruscan-mythology/pantheon/'],
        ['sami', '萨米神话', 'Sami', 'europe', '北极圈', '极光、驯鹿与萨满鼓，北欧边缘的寒地信仰。', 'https://www.godchecker.com/sami-mythology/pantheon/'],
        ['gaulish', '高卢神话', 'Gaulish', 'europe', '铁器时代', '凯尔特大陆分支，橡树、战神与三头神。', 'https://www.maryjones.us/ctexts/index.html'],
        ['welsh', '威尔士神话', 'Welsh', 'europe', '中世纪', '《马比诺吉昂》的魔法宫廷、变形与不列颠传说。', 'https://www.maryjones.us/ctexts/index.html'],
        ['basque', '巴斯克神话', 'Basque', 'europe', '比利牛斯', '欧洲最古老的语言之一，女神 Mari 与地底世界。', 'https://www.godchecker.com/'],
        ['albanian', '阿尔巴尼亚神话', 'Albanian', 'europe', '巴尔干', '山鹰之国的地方精灵、命运女神与龙蛇。', 'https://www.godchecker.com/'],
        ['romani', '罗姆神话', 'Romani', 'europe', '流浪民族', '黑圣女、命运与土地，跨越巴尔干与伊比利亚。', 'https://www.godchecker.com/'],
        ['akan', '阿肯神话', 'Akan', 'africa', '加纳', '黄金海岸的至高神、大地女神与蜘蛛故事。', 'https://www.godchecker.com/african-mythology/pantheon/'],
        ['zulu', '祖鲁神话', 'Zulu', 'africa', '南非', '祖鲁人的造物主、风暴公主与夜行鬼。', 'https://www.godchecker.com/african-mythology/pantheon/'],
        ['kongo', '刚果神话', 'Kongo', 'africa', '中非', '刚果河畔的造物主、水灵与祖先。', 'https://www.godchecker.com/african-mythology/pantheon/'],
        ['ethiopian', '埃塞俄比亚神话', 'Ethiopian', 'africa', '东非', '古老高地的神、 zar 与 Buda，伊斯兰与基督教之前的信仰层。', 'https://www.godchecker.com/african-mythology/pantheon/'],
        ['nubian', '努比亚神话', 'Nubian', 'africa', '尼罗河', '埃及南邻的神系，狮神、鹰神与尼罗河洪水。', 'https://www.godchecker.com/african-mythology/pantheon/'],
        ['berber', '柏柏尔神话', 'Berber', 'africa', '北非', '撒哈拉与阿特拉斯山的雨神、月神与地方圣者。', 'https://www.godchecker.com/african-mythology/pantheon/'],
        ['khmer', '高棉神话', 'Khmer', 'southeast-asia', '吴哥', '吴哥寺的印度化神系与地方 Neak Ta 土地灵。', 'https://www.godchecker.com/southeast-asian-mythology/pantheon/'],
        ['burmese', '缅甸神话', 'Burmese', 'southeast-asia', '蒲甘', '三十七 Nat 神与 Thagyamin，佛教之前的精灵谱。', 'https://www.godchecker.com/southeast-asian-mythology/pantheon/'],
        ['lao', '老挝神话', 'Lao', 'southeast-asia', '澜沧', '湄公河的 Phi、Nang Thorani 与印度化史诗。', 'https://www.godchecker.com/southeast-asian-mythology/pantheon/'],
        ['malay', '马来神话', 'Malay', 'southeast-asia', '马来半岛', 'Hantu 鬼怪、Naga 与英雄 Hang Tuah。', 'https://www.godchecker.com/southeast-asian-mythology/pantheon/'],
        ['manchu', '满族神话', 'Manchu', 'north-asia', '东北亚', '萨满教的天、地、火、水、木五界神灵。', 'https://www.godchecker.com/'],
        ['cherokee', '切罗基神话', 'Cherokee', 'americas', '北美东南', '大灵、玉米母亲与 Uktena 巨蛇。', 'https://www.godchecker.com/native-american-mythology/pantheon/'],
        ['hopi', '霍皮神话', 'Hopi', 'americas', '北美西南', 'Kachina 神灵、蜘蛛女与地下世界。', 'https://www.godchecker.com/native-american-mythology/pantheon/'],
        ['iroquois', '易洛魁神话', 'Iroquois', 'americas', '北美东北', '天空女、玉米母亲与假面医者。', 'https://www.godchecker.com/native-american-mythology/pantheon/'],
        ['navajo', '纳瓦霍神话', 'Navajo', 'americas', '北美西南', '变化女、双生英雄与蜘蛛女，治病的仪式神话。', 'https://www.godchecker.com/native-american-mythology/pantheon/'],
        ['zapotec', '萨波特克神话', 'Zapotec', 'americas', '墨西哥南部', '玉米神、蝙蝠神与地下世界。', 'https://www.godchecker.com/zapotec-mythology/pantheon/'],
        ['mapuche', '马普切神话', 'Mapuche', 'americas', '智利南部', '火山、海怪与 Wekufe 恶灵。', 'https://www.godchecker.com/south-american-mythology/pantheon/'],
        ['tupi', '图皮—瓜拉尼神话', 'Tupi-Guarani', 'americas', '亚马逊', '太阳、月神与森林守护者 Curupira。', 'https://www.godchecker.com/south-american-mythology/pantheon/'],
        ['melanesian', '美拉尼西亚神话', 'Melanesian', 'oceania', '太平洋', '创世双神、海蛇与禁忌。', 'https://www.godchecker.com/melanesian-mythology/pantheon/'],
        ['micronesian', '密克罗尼西亚神话', 'Micronesian', 'oceania', '太平洋', '航海神、天空神与环礁创世。', 'https://www.godchecker.com/micronesian-mythology/pantheon/'],
        ['fijian', '斐济神话', 'Fijian', 'oceania', '太平洋', 'Ndengei 创世神、鲨神 Dakuwaqa 与芋头。', 'https://www.godchecker.com/melanesian-mythology/pantheon/'],
        ['papuan', '巴布亚神话', 'Papuan', 'oceania', '新几内亚', '岛屿部族的创世者、祖灵与巫术。', 'https://www.godchecker.com/melanesian-mythology/pantheon/']
    ];

    var D = [
        // 赫梯
        ['hittite', 'teshub', '特舒布', 'Teshub', '雷', '风暴、雷、王权', '雷斧', '赫梯雷神，风暴与王权之主。', '雷斧，风暴，王权。', '雷/钢'],
        ['hittite', 'hepat', '赫帕特', 'Hepat', '后', '王后、丰饶、母神', '王冠', '特舒布之妻，众神之后。', '王后，丰饶，母神。', '光/草'],
        ['hittite', 'kumarbi', '库马尔比', 'Kumarbi', '父', '旧神、创造、王权', '权杖', '旧神之父，生出挑战雷神的巨兽。', '旧神，创造，王权篡夺。', '超能/地面'],
        ['hittite', 'ullikummi', '乌利库米', 'Ullikummi', '石', '巨石、挑战、增长', '巨石', '库马尔比所生的巨石巨兽，向雷神挑战。', '巨石增长，雷神特攻，地裂。', '岩石/地面'],
        ['hittite', 'inara', '伊娜拉', 'Inara', '勇', '狩猎、驱邪、女性', '弓', '赫梯女猎神，设宴诱捕恶兽。', '狩猎，设宴，驱邪。', '草/钢'],
        ['hittite', 'telepinu', '泰勒皮努', 'Telepinu', '丰', '丰饶、消失、复苏', '麦穗', '消失的丰饶神，归来时大地复苏。', '消失与复苏，丰饶，季节。', '草/地面'],
        ['hittite', 'arinna', '阿林娜', 'Arinna', '日', '太阳、母神、王权', '日轮', '阿林娜的太阳女神，王权守护者。', '日轮，母神，王权。', '光/火'],
        ['hittite', 'illuyanka', '伊卢扬卡', 'Illuyanka', '蛇', '巨蛇、洪水、混沌', '蛇', '与雷神反复交战的巨蛇。', '巨蛇，洪水，雷神宿敌。', '毒/水'],

        // 伊特鲁里亚
        ['etruscan', 'tinia', '提尼亚', 'Tinia', '雷', '天空、雷霆、王权', '雷', '伊特鲁里亚最高雷神。', '雷霆，王权，天象。', '雷/光'],
        ['etruscan', 'uni', '尤尼', 'Uni', '后', '王后、婚姻、城邦', '王冠', '最高女神，与提尼亚配偶。', '王后，婚姻，城邦。', '光/超能'],
        ['etruscan', 'menrva', '门尔瓦', 'Menrva', '智', '智慧、战争、工艺', '矛', '智慧与战争女神，罗马密涅瓦的前身。', '智慧，矛，工艺。', '钢/超能'],
        ['etruscan', 'maris', '马里斯', 'Maris', '战', '战争、农业、青春', '矛', '战神，亦与农事相关。', '战争，青春，农业。', '格斗/草'],
        ['etruscan', 'turan', '图兰', 'Turan', '爱', '爱、美、欲望', '玫瑰', '爱与美之女神。', '魅惑，玫瑰，爱。', '妖精/光'],
        ['etruscan', 'aplu', '阿普卢', 'Aplu', '日', '太阳、预言、治愈', '弓', '太阳与预言之神，对应阿波罗。', '日光，预言，治愈。', '光/火'],
        ['etruscan', 'charun', '卡戎', 'Charun', '冥', '冥界、死亡、锤', '锤', '冥界引魂者，持锤。', '亡魂引渡，冥锤，死亡。', '幽灵/恶'],
        ['etruscan', 'vanth', '万特', 'Vanth', '冥', '冥界、命运、女', '蛇', '冥界女使，持蛇与钥匙。', '冥界钥匙，蛇，命运。', '幽灵/超能'],

        // 萨米
        ['sami', 'beaivi', '贝维', 'Beaivi', '日', '太阳、温暖、生命', '日轮', '萨米太阳女神，赐予温暖。', '日轮，温暖，生命。', '光/火'],
        ['sami', 'radien', '拉迪恩', 'Radien', '天', '天空、创造、统治', '天', '萨米天空与创造之神。', '天空，创造，统治。', '光/飞行'],
        ['sami', 'leaibolmmai', '莱博尔迈', 'Leaibolmmai', '猎', '狩猎、森林、兽', '兽', '狩猎与森林之神。', '狩猎，森林，兽群。', '草/地面'],
        ['sami', 'saarakka', '萨拉卡', 'Saarakka', '母', '生育、驯鹿、女性', '鹿', '驯鹿与生育女神。', '驯鹿，生育，母性。', '草/冰'],
        ['sami', 'veralden', '维拉尔登', 'Veralden', '祖', '祖先、命运、土地', '鼓', '祖先与命运之神。', '祖灵，命运，萨满鼓。', '超能/地面'],
        ['sami', 'tiermes', '蒂尔梅斯', 'Tiermes', '雷', '雷、山、审判', '雷', '雷与山神，审判者。', '雷，山，审判。', '雷/岩石'],

        // 高卢
        ['gaulish', 'toutatis', '图塔蒂斯', 'Toutatis', '族', '部落、保护、战争', '图腾', '高卢部落守护神。', '部落庇护，战争，图腾。', '钢/光'],
        ['gaulish', 'esus', '埃苏斯', 'Esus', '斧', '战争、伐木、献祭', '斧', '以斧伐木的战争神。', '巨斧，战争，伐木。', '钢/地面'],
        ['gaulish', 'taranis', '塔拉尼斯', 'Taranis', '雷', '雷霆、风暴、天', '雷', '高卢雷神。', '雷霆，风暴，天。', '雷/飞行'],
        ['gaulish', 'cernunnos', '刻耳努诺斯', 'Cernunnos', '角', '鹿角、自然、丰饶', '鹿角', '鹿角神，自然与丰饶。', '鹿角，自然，兽群。', '草/地面'],
        ['gaulish', 'epona', '埃波娜', 'Epona', '马', '马、骑士、丰饶', '马', '马神，保护骑士与马匹。', '马群，骑乘，丰饶。', '地面/草'],
        ['gaulish', 'sucellos', '苏凯洛斯', 'Sucellos', '锤', '锤、土地、丰饶', '锤', '持锤的丰饶与土地神。', '巨锤，土地，丰饶。', '地面/钢'],
        ['gaulish', 'nantosuelta', '南托苏尔塔', 'Nantosuelta', '巢', '家宅、丰饶、蜂', '巢', '家宅与丰饶女神，持蜂巢。', '家宅，蜂群，丰饶。', '草/虫'],
        ['gaulish', 'rosmerta', '罗斯梅塔', 'Rosmerta', '丰', '丰饶、贸易、财富', '钱袋', '丰饶与贸易女神。', '财富，贸易，丰饶。', '妖精/草'],

        // 威尔士
        ['welsh', 'arawn', '阿拉温', 'Arawn', '冥', '冥界、狩猎、王', '猎犬', '冥界之王，与亚瑟的猎手交换一年。', '冥界，猎犬，王权。', '幽灵/地面'],
        ['welsh', 'bran', '布兰', 'Bran', '王', '王权、巨人、渡海', '王冠', '巨人王布兰，渡海征战。', '巨身，王权，渡海。', '地面/钢'],
        ['welsh', 'ceridwen', '凯丽德温', 'Ceridwen', '巫', '魔法、酿造、变形', '坩埚', '魔法坩埚与变形女神。', '坩埚，变形，魔法。', '超能/草'],
        ['welsh', 'rhiannon', '里安农', 'Rhiannon', '马', '马、婚姻、鸟', '马', '马与婚姻女神，鸟鸣能催眠。', '马，鸟鸣，催眠。', '妖精/飞行'],
        ['welsh', 'pryderi', '普里德里', 'Pryderi', '子', '王子、谜题、成长', '王冠', '里安农之子，历经试炼。', '王子，谜题，成长。', '光/超能'],
        ['welsh', 'taliesin', '塔列辛', 'Taliesin', '诗', '诗歌、预言、变形', '诗', '最著名的威尔士诗人与先知。', '诗歌，预言，变形。', '超能/光'],
        ['welsh', 'gwyn', '格温', 'Gwyn ap Nudd', '冬', '荒野、猎魂、冬', '猎犬', '荒野与猎魂之王。', '猎魂，冬，荒野。', '幽灵/冰'],
        ['welsh', 'blodeuwedd', '布洛德维德', 'Blodeuwedd', '花', '花、变形、背叛', '花', '由花造出的女子，后化为猫头鹰。', '花，变形，背叛。', '草/妖精'],

        // 巴斯克
        ['basque', 'mari', '玛莉', 'Mari', '母', '大地、天气、母神', '山', '巴斯克大地女神，掌天气。', '天气，大地，母神。', '地面/雷'],
        ['basque', 'sugaar', '苏加尔', 'Sugaar', '蛇', '雷、蛇、地底', '蛇', '蛇形雷神，与玛莉相伴。', '蛇形，雷，地底。', '雷/毒'],
        ['basque', 'ama-lur', '阿玛·鲁尔', 'Ama Lur', '地', '大地、母性、生育', '大地', '大地母亲。', '大地，母性，生育。', '地面/草'],
        ['basque', 'eguzki', '埃古兹基', 'Eguzki', '日', '太阳、光明、女儿', '日轮', '太阳女神，玛莉之女。', '日光，光明，女儿。', '光/火'],
        ['basque', 'ilazki', '伊拉兹基', 'Ilazki', '月', '月亮、夜晚、女儿', '月轮', '月亮女神，玛莉之女。', '月光，夜，女儿。', '幽灵/光'],
        ['basque', 'tartalo', '塔尔塔罗', 'Tartalo', '兽', '独眼、牧羊、吃人', '独眼', '独眼巨人，牧羊食人。', '独眼，巨力，牧群。', '地面/恶'],

        // 阿尔巴尼亚
        ['albanian', 'zana', '扎娜', 'Zana', '命', '命运、山、女性', '山', '山中的命运女神。', '命运，山，女性。', '超能/草'],
        ['albanian', 'ora', '奥拉', 'Ora', '命', '命运、守护、个人', '线', '个人命运守护灵。', '命运线，守护，预兆。', '超能/光'],
        ['albanian', 'vitore', '维托雷', 'Vitore', '家', '家宅、幸运、蛇', '蛇', '家宅幸运蛇灵。', '家宅，幸运，蛇。', '妖精/地面'],
        ['albanian', 'bolla', '博拉', 'Bolla', '蛇', '蛇、变形、食人', '蛇', '蛇形妖怪，平日闭眼，睁眼即吞噬。', '蛇形，吞噬，变形。', '毒/恶'],
        ['albanian', 'kulshedra', '库尔舍德拉', 'Kulshedra', '龙', '巨龙、洪水、旱', '龙', '巨龙，能引发洪水与干旱。', '巨龙，洪水，旱灾。', '龙/水'],

        // 罗姆
        ['romani', 'sara-kali', '莎拉·卡莉', 'Sara Kali', '圣', '黑圣女、守护、海', '黑圣母', '罗姆人的黑圣女，海边的守护者。', '黑圣女，海，守护。', '幽灵/水'],
        ['romani', 'del', '德尔', 'Del', '神', '神、光、天', '光', '罗姆语中的神与光。', '光，天，神。', '光/飞行'],
        ['romani', 'beng', '本格', 'Beng', '魔', '恶魔、诱惑、夜', '夜', '罗姆神话中的恶魔。', '夜，诱惑，恶魔。', '恶/幽灵'],
        ['romani', 'phuv', '普夫', 'Phuv', '地', '大地、母性、丰饶', '大地', '大地母亲。', '大地，母性，丰饶。', '地面/草'],

        // 阿肯
        ['akan', 'asase-yaa', '阿萨塞·雅', 'Asase Yaa', '地', '大地、丰饶、死亡', '大地', '阿肯大地女神，掌丰饶与埋葬。', '大地，丰饶，死亡。', '地面/草'],
        ['akan', 'tano', '塔诺', 'Tano', '河', '河流、战争、净化', '河', '塔诺河神，亦为战神。', '河流，战争，净化。', '水/钢'],
        ['akan', 'bia', '比亚', 'Bia', '山', '山、力量、边界', '山', '山与边界之神。', '山，力量，边界。', '地面/钢'],
        ['akan', 'aberewa', '阿贝雷瓦', 'Aberewa', '老', '老妇、智慧、土地', '杖', '老妇女神，掌土地与智慧。', '老妇，智慧，土地。', '地面/超能'],

        // 祖鲁
        ['zulu', 'unkulunkulu', '乌恩库伦库鲁', 'Unkulunkulu', '创', '创造、祖先、至高', '天', '祖鲁至高造物主与祖先。', '创造，祖先，天。', '光/地面'],
        ['zulu', 'nomkhubulwane', '诺姆库布瓦内', 'Nomkhubulwane', '雨', '雨、丰饶、少女', '雨', '雨与丰饶女神。', '降雨，丰饶，少女。', '水/草'],
        ['zulu', 'umvelinqangi', '乌姆维林坎吉', 'uMvelinqangi', '天', '天、创世、雷', '雷', '天与创世神，雷声即其声。', '天，雷，创世。', '雷/飞行'],
        ['zulu', 'inkosazana', '因科萨扎娜', 'Inkosazana', '公主', '公主、天、丰饶', '天', '天公主，掌丰饶与天气。', '天，丰饶，公主。', '光/水'],
        ['zulu', 'tokoloshe', '托科洛谢', 'Tokoloshe', '鬼', '夜、恶作剧、恐惧', '夜', '夜间小鬼，恶作剧与恐惧。', '夜，恶作剧，恐惧。', '恶/幽灵'],
        ['zulu', 'impundulu', '因蓬杜卢', 'Impundulu', '雷', '雷鸟、风暴、吸血', '雷', '雷鸟，拍翅生雷。', '雷鸟，风暴，吸血。', '雷/飞行'],

        // 刚果
        ['kongo', 'nzambi', '恩赞比', 'Nzambi', '创', '创造、至高、天', '天', '刚果至高造物主。', '创造，天，至高。', '光/飞行'],
        ['kongo', 'simbi', '辛比', 'Simbi', '水', '水灵、魔法、祖先', '水', '水与魔法精灵。', '水，魔法，祖先。', '水/超能'],
        ['kongo', 'kalunga', '卡伦加', 'Kalunga', '冥', '冥界、海、死亡', '海', '冥界与海洋的边界。', '冥界，海，死亡。', '水/幽灵'],
        ['kongo', 'nzuzi', '恩祖齐', 'Nzuzi', '灵', '灵、占卜、保护', '灵', '占卜与保护灵。', '占卜，保护，灵。', '超能/光'],
        ['kongo', 'mbumba', '姆本巴', 'Mbumba', '龙', '龙、水、雨', '龙', '刚果水龙，掌雨。', '龙，水，雨。', '水/龙'],
        ['kongo', 'lemba', '伦巴', 'Lemba', '医', '医药、净化、仪式', '药', '医药与净化之神。', '医药，净化，仪式。', '草/光'],

        // 埃塞俄比亚
        ['ethiopian', 'waaq', '瓦克', 'Waaq', '天', '天空、创造、至高', '天', '奥罗莫人的至高天神。', '天空，创造，至高。', '光/飞行'],
        ['ethiopian', 'ayana', '阿亚纳', 'Ayana', '创', '创造、丰饶、时间', '日', '创造与丰饶之神。', '创造，丰饶，时间。', '光/草'],
        ['ethiopian', 'atete', '阿泰特', 'Atete', '母', '母神、生育、丰饶', '莲', '生育与丰饶女神。', '生育，丰饶，母神。', '草/水'],
        ['ethiopian', 'zar', '扎尔', 'Zar', '灵', '附体、疾病、仪式', '鼓', '附体灵，掌疾病与仪式。', '附体，疾病，鼓。', '幽灵/超能'],
        ['ethiopian', 'buda', '布达', 'Buda', '邪', '邪眼、变身、恐惧', '眼', '邪眼与变身恶灵。', '邪眼，变身，恐惧。', '恶/幽灵'],
        ['ethiopian', 'ganna', '甘纳', 'Ganna', '节', '节日、丰饶、社群', '火', '丰饶与节庆之神。', '节日，丰饶，火。', '草/光'],

        // 努比亚
        ['nubian', 'mandulis', '曼杜利斯', 'Mandulis', '日', '太阳、王权、复活', '日轮', '努比亚太阳神，与王权复活相关。', '日轮，王权，复活。', '光/火'],
        ['nubian', 'apedemak', '阿佩德马克', 'Apedemak', '狮', '狮、战争、王权', '狮', '狮头战神，麦罗埃主神。', '狮头，战争，王权。', '格斗/光'],
        ['nubian', 'dedun', '德敦', 'Dedun', '香', '香料、财富、南方', '香', '南方香料与财富之神。', '香料，财富，南方。', '草/妖精'],
        ['nubian', 'sebiumeker', '塞比乌梅克', 'Sebiumeker', '守', '守门、保护、王权', '门', '守门与保护神。', '守门，保护，王权。', '钢/地面'],
        ['nubian', 'arensnuphis', '阿伦斯努菲斯', 'Arensnuphis', '伴', '伴神、狩猎、尼罗河', '弓', '尼罗河伴神与猎手。', '狩猎，尼罗河，伴神。', '草/水'],
        ['nubian', 'amun-napata', '纳帕塔的阿蒙', 'Amun of Napata', '王', '王权、神谕、天', '王冠', '纳帕塔的阿蒙，王权神谕。', '王权，神谕，天。', '光/飞行'],

        // 柏柏尔
        ['berber', 'anzar', '安扎尔', 'Anzar', '雨', '雨、水、丰饶', '雨', '柏柏尔雨神。', '降雨，水，丰饶。', '水/草'],
        ['berber', 'ayyur', '阿尤尔', 'Ayyur', '月', '月亮、时间、夜', '月', '柏柏尔月神。', '月相，时间，夜。', '幽灵/光'],
        ['berber', 'tafukt', '塔芙克特', 'Tafukt', '日', '太阳、光明、女', '日轮', '柏柏尔太阳女神。', '日光，光明，女。', '光/火'],
        ['berber', 'imi-n-tud', '伊米·恩·图德', 'Imi n Tud', '泉', '泉水、生命、治愈', '泉', '泉水与生命之神。', '泉水，治愈，生命。', '水/草'],
        ['berber', 'sidi-chamharouch', '西迪·沙姆哈鲁什', 'Sidi Chamharouch', '圣', '圣者、山、治愈', '山', '阿特拉斯山的圣者。', '山，治愈，圣者。', '地面/光'],
        ['berber', 'tanit', '塔尼特', 'Tanit', '母', '母神、天空、迦太基', '符号', '迦太基母神，柏柏尔与布匿交界。', '母神，天空，符号。', '光/草'],

        // 高棉
        ['khmer', 'preah-thong', '普利安·通', 'Preah Thong', '王', '王权、建国、婆罗门', '王冠', '高棉建国神话中的婆罗门王子。', '王权，建国，婆罗门。', '光/钢'],
        ['khmer', 'neang-neak', '嫩·涅克', 'Neang Neak', '龙', '龙女、水、建国', '蛇', '蛇龙公主，与普利安·通建国。', '龙女，水，建国。', '水/龙'],
        ['khmer', 'neak-ta', '涅克塔', 'Neak Ta', '地', '土地、守护、地方', '石', '柬埔寨地方土地灵。', '土地，守护，地方。', '地面/幽灵'],
        ['khmer', 'preah-prom', '普利安·普罗姆', 'Preah Prom', '梵', '梵天、创造、护法', '四面', '高棉化的梵天。', '四面，创造，护法。', '超能/光'],
        ['khmer', 'preah-en', '普利安·恩', 'Preah En', '神', '守护、城门、王权', '门', '城门守护神。', '城门，守护，王权。', '钢/地面'],
        ['khmer', 'mae-thorani', '梅·托拉尼', 'Mae Thorani', '地', '大地、水、见证', '发', '大地女神，以长发绞杀魔军。', '大地，水，发绞。', '地面/水'],
        ['khmer', 'preah-chan', '普利安·陈', 'Preah Chan', '月', '月亮、夜晚、占卜', '月', '月神与占卜。', '月，夜，占卜。', '幽灵/光'],
        ['khmer', 'areak', '阿瑞克', 'Areak', '灵', '地方灵、守护、雨', '灵', '地方守护灵。', '地方，守护，雨。', '草/地面'],

        // 缅甸
        ['burmese', 'thagyamin', '帝释天', 'Thagyamin', '帝', '天、雨、王权', '雷', '缅甸 Nat 之首，帝释天。', '天，雨，王权。', '雷/光'],
        ['burmese', 'min-mahagiri', '敏·马哈吉里', 'Min Mahagiri', '火', '火、家宅、守护', '火', '家宅火神，被奉为 Nat。', '火，家宅，守护。', '火/幽灵'],
        ['burmese', 'mae-wunna', '梅·温娜', 'Mae Wunna', '母', '母神、丰饶、水', '水', '母神与丰饶。', '母神，丰饶，水。', '水/草'],
        ['burmese', 'byinnya', '宾尼亚', 'Byinnya', '王', '王权、守护、Nat', '王冠', 'Nat 神中的王者。', '王权，守护，Nat。', '光/钢'],
        ['burmese', 'shin-nemi', '信·内米', 'Shin Nemi', '佛', '佛、预兆、护法', '佛', '佛教护法 Nat。', '佛，预兆，护法。', '光/超能'],
        ['burmese', 'nga-mwe', '恩加·姆韦', 'Nga Mwe', '水', '水、河、Nat', '水', '河神 Nat。', '水，河，Nat。', '水/幽灵'],
        ['burmese', 'popa', '波帕山', 'Mount Popa', '山', '圣山、Nat、朝圣', '山', '缅甸 Nat 圣山。', '圣山，Nat，朝圣。', '地面/光'],
        ['burmese', 'nats', '纳特', 'Nats', '灵', '精灵、守护、地方', '灵', '缅甸三十七 Nat 神灵群。', '灵群，守护，地方。', '幽灵/草'],

        // 老挝
        ['lao', 'phya-thaen', '帕·天', 'Phya Thaen', '天', '天、创造、王权', '天', '老挝至高天神。', '天，创造，王权。', '光/飞行'],
        ['lao', 'nang-thorani', '南·托拉尼', 'Nang Thorani', '地', '大地、水、见证', '发', '大地女神，拧发成河。', '大地，水，发河。', '水/地面'],
        ['lao', 'phra-lak', '帕·拉克', 'Phra Lak', '弟', '兄弟、忠诚、战斗', '弓', '《罗摩衍那》老挝版的弟弟。', '兄弟，忠诚，弓。', '钢/光'],
        ['lao', 'phra-ram', '帕·拉姆', 'Phra Ram', '王', '王权、正义、弓', '弓', '老挝版罗摩。', '王权，正义，弓。', '钢/光'],
        ['lao', 'naga-lao', '那伽', 'Naga', '蛇', '蛇、湄公河、水', '蛇', '湄公河蛇神。', '蛇，湄公河，水。', '水/毒'],
        ['lao', 'phi', '皮', 'Phi', '灵', '地方灵、森林、家宅', '灵', '老挝地方精灵群。', '灵，森林，家宅。', '幽灵/草'],

        // 马来
        ['malay', 'hang-tuah', '汉都亚', 'Hang Tuah', '勇', '英雄、剑、忠诚', '剑', '马六甲传奇英雄。', '剑，忠诚，英雄。', '钢/光'],
        ['malay', 'hang-jebat', '汉惹拔', 'Hang Jebat', '叛', '叛乱、兄弟、复仇', '剑', '为兄复仇的叛将。', '叛乱，复仇，剑。', '钢/恶'],
        ['malay', 'puteri-ledang', '乐当公主', 'Puteri Gunung Ledang', '山', '山、爱情、考验', '山', '乐当山公主，提出不可能的条件。', '山，爱情考验，幻术。', '草/妖精'],
        ['malay', 'naga-chini', '珍尼湖那伽', 'Naga Tasik Chini', '龙', '湖、龙、水', '龙', '珍尼湖的龙神。', '湖，龙，水。', '水/龙'],
        ['malay', 'hantu-raya', '大鬼', 'Hantu Raya', '鬼', '恶作剧、替身、家宅', '鬼', '能替人劳作的大鬼。', '替身，恶作剧，家宅。', '幽灵/恶'],
        ['malay', 'orang-minyak', '油人', 'Orang Minyak', '油', '油脂、夜行、侵扰', '油', '涂油夜行的鬼。', '油身，夜行，滑溜。', '恶/幽灵'],
        ['malay', 'pontianak', '庞蒂亚纳克', 'Pontianak', '产', '难产、女鬼、夜', '夜', '难产而死的女鬼。', '夜，女鬼，恐惧。', '幽灵/妖精'],
        ['malay', 'langsuir', '朗苏尔', 'Langsuir', '翅', '女鬼、翅膀、夜', '翅', '长翅女鬼。', '翅，夜，魅惑。', '飞行/幽灵'],

        // 满族
        ['manchu', 'abka-enduri', '阿布卡·恩都里', 'Abka Enduri', '天', '天、创造、萨满', '天', '满族天神。', '天，创造，萨满。', '光/飞行'],
        ['manchu', 'bana-enduri', '巴纳·恩都里', 'Bana Enduri', '地', '大地、丰饶、母', '地', '满族地神。', '大地，丰饶，母。', '地面/草'],
        ['manchu', 'tuwa-enduri', '图瓦·恩都里', 'Tuwa Enduri', '火', '火、家宅、净化', '火', '满族火神。', '火，家宅，净化。', '火/光'],
        ['manchu', 'muke-enduri', '穆克·恩都里', 'Muke Enduri', '水', '水、河流、净化', '水', '满族水神。', '水，河流，净化。', '水/草'],
        ['manchu', 'moo-enduri', '莫·恩都里', 'Moo Enduri', '木', '木、森林、生长', '木', '满族木神。', '木，森林，生长。', '草/地面'],
        ['manchu', 'okto', '奥克托', 'Okto', '母', '母神、生育、萨满', '鼓', '满族萨满母神。', '母神，生育，鼓。', '超能/草'],

        // 切罗基
        ['cherokee', 'unetlanvhi', '乌内特拉恩维', 'Unetlanvhi', '创', '创造、至高、天', '天', '切罗基至高造物主。', '创造，天，至高。', '光/飞行'],
        ['cherokee', 'kanati', '卡纳蒂', 'Kanati', '猎', '狩猎、鹿、父亲', '弓', '猎手与鹿的守护者。', '狩猎，鹿，弓。', '草/地面'],
        ['cherokee', 'selu', '塞卢', 'Selu', '农', '玉米、母亲、丰饶', '玉米', '玉米母亲。', '玉米，丰饶，母性。', '草/地面'],
        ['cherokee', 'uktena', '乌克特纳', 'Uktena', '蛇', '巨蛇、毒、水晶', '水晶', '巨大水蛇，额上有水晶。', '巨蛇，毒，水晶。', '毒/水'],
        ['cherokee', 'nunnehi', '努内希', 'Nunnehi', '灵', '灵、守护、隐形', '灵', '隐形守护灵。', '隐形，守护，灵。', '幽灵/光'],
        ['cherokee', 'tsul-kalu', '楚尔·卡卢', 'Tsul Kalu', '山', '山、斜眼、狩猎', '山', '斜眼山神。', '山，狩猎，斜眼。', '地面/草'],
        ['cherokee', 'raven-mocker', '鸦嘲者', 'Raven Mocker', '鸦', '鸦、死亡、巫', '鸦', '吸取亡者寿命的鸦巫。', '鸦，死亡，吸命。', '恶/飞行'],
        ['cherokee', 'stone-coat', '石衣', 'Stone Coat', '石', '石皮、疾病、力', '石', '石皮怪物，带来疾病。', '石皮，疾病，巨力。', '岩石/恶'],

        // 霍皮
        ['hopi', 'maasaw', '马萨乌', 'Maasaw', '死', '死亡、土地、守门', '骷髅', '霍皮死亡与土地之神。', '死亡，土地，守门。', '幽灵/地面'],
        ['hopi', 'kachina', '卡奇纳', 'Kachina', '灵', '雨、丰饶、仪式', '娃娃', '霍皮神灵群，带来雨与丰收。', '雨，丰饶，仪式。', '水/草'],
        ['hopi', 'spider-woman', '蜘蛛女', 'Spider Woman', '蛛', '创造、智慧、编织', '蛛网', '蜘蛛女，帮助创造与编织。', '蛛网，创造，智慧。', '虫/超能'],
        ['hopi', 'huruing-wuhti', '胡鲁英·伍蒂', 'Huruing Wuhti', '硬', '硬物、创造、东方', '石', '硬物女神，造出太阳。', '硬物，创造，光。', '岩石/光'],
        ['hopi', 'palulukon', '帕卢卢孔', 'Palulukon', '水', '水、蛇、地下', '蛇', '地下水蛇。', '水，蛇，地下。', '水/毒'],
        ['hopi', 'hard-beings', '硬存在', 'Hard Beings', '硬', '硬物、守护、力量', '石', '霍皮硬物精灵。', '硬物，守护，力量。', '岩石/钢'],

        // 易洛魁
        ['iroquois', 'great-spirit', '大灵', 'Great Spirit', '灵', '创造、万物、灵', '风', '易洛魁至高灵力。', '万物，灵，风。', '光/飞行'],
        ['iroquois', 'sky-woman', '天空女', 'Sky Woman', '天', '天空、坠落、创造', '天', '从天坠落的创世女性。', '天空，坠落，创造。', '光/草'],
        ['iroquois', 'flint', '燧石', 'Flint', '石', '燧石、对抗、创造', '石', '与善创世者对立的燧石。', '燧石，对抗，石。', '岩石/恶'],
        ['iroquois', 'sapling', '树苗', 'Sapling', '木', '生长、善、创造', '木', '善创世者，种出万物。', '生长，善，木。', '草/光'],
        ['iroquois', 'corn-mother', '玉米母亲', 'Corn Mother', '农', '玉米、母性、丰饶', '玉米', '玉米母亲，赐予主食。', '玉米，丰饶，母性。', '草/地面'],
        ['iroquois', 'thunderer', '雷者', 'Thunderer', '雷', '雷、风暴、守护', '雷', '雷与风暴的守护者。', '雷，风暴，守护。', '雷/飞行'],
        ['iroquois', 'false-face', '假面', 'False Face', '医', '治病、面具、仪式', '面具', '假面医者，以仪式治病。', '面具，治病，仪式。', '超能/草'],
        ['iroquois', 'onatah', '奥纳塔', 'Onatah', '玉米', '玉米、田野、女', '玉米', '玉米精灵。', '玉米，田野，女。', '草/光'],

        // 纳瓦霍
        ['navajo', 'changing-woman', '变化女', 'Changing Woman', '变', '变化、生育、大地', '日', '纳瓦霍核心女神，随季节变化。', '变化，生育，大地。', '光/草'],
        ['navajo', 'white-shell-woman', '白贝女', 'White Shell Woman', '贝', '白贝、月亮、女', '贝', '与变化女同源的白贝女神。', '白贝，月，女。', '光/水'],
        ['navajo', 'monster-slayer', '杀怪者', 'Monster Slayer', '勇', '英雄、战斗、保护', '弓', '双生英雄之一。', '英雄，弓，保护。', '钢/光'],
        ['navajo', 'born-for-water', '为水而生', 'Born for Water', '勇', '英雄、水、追踪', '水', '双生英雄之一。', '水，追踪，英雄。', '水/钢'],
        ['navajo', 'spider-woman-navajo', '蜘蛛女', 'Spider Woman', '蛛', '编织、智慧、创造', '蛛网', '纳瓦霍蜘蛛女，教人编织。', '编织，智慧，蛛网。', '虫/超能'],
        ['navajo', 'coyote-navajo', '郊狼', 'Coyote', '诈', '诡计、故事、破坏', '郊狼', '纳瓦霍诡计者。', '诡计，故事，破坏。', '恶/地面'],
        ['navajo', 'talking-god', '言神', 'Talking God', '言', '语言、仪式、神', '面具', '纳瓦霍言神，主持仪式。', '语言，仪式，面具。', '超能/光'],
        ['navajo', 'big-god', '大神', 'Big God', '神', '神、仪式、守护', '面具', '纳瓦霍大神。', '神，仪式，守护。', '光/地面'],

        // 萨波特克
        ['zapotec', 'pitao-cozobi', '皮陶·科佐比', 'Pitao Cozobi', '玉', '玉米、丰饶、玉', '玉米', '萨波特克玉米神。', '玉米，丰饶，玉。', '草/地面'],
        ['zapotec', 'pitao-bezelahi', '皮陶·贝泽拉希', 'Pitao Bezelahi', '日', '太阳、光明、王', '日轮', '太阳与王权神。', '日轮，光明，王。', '光/火'],
        ['zapotec', 'coqui-xee', '科基·谢', 'Coqui Xee', '创', '创造、至高、天', '天', '萨波特克至高创世神。', '创造，天，至高。', '光/飞行'],
        ['zapotec', 'coqui-bezelao', '科基·贝泽劳', 'Coqui Bezelao', '冥', '冥界、死亡、地下', '骷髅', '冥界与死亡神。', '冥界，死亡，地下。', '幽灵/地面'],
        ['zapotec', 'xonaxi-quecuya', '肖纳希·克库亚', 'Xonaxi Quecuya', '母', '母神、大地、生育', '地', '大地母神。', '母神，大地，生育。', '地面/草'],
        ['zapotec', 'pitao-huia', '皮陶·胡亚', 'Pitao Huia', '风', '风、雨、天', '风', '风与雨神。', '风，雨，天。', '飞行/水'],

        // 马普切
        ['mapuche', 'ngenechen', '恩格内琴', 'Ngenechen', '创', '创造、大地、至高', '地', '马普切至高创世者。', '创造，大地，至高。', '光/地面'],
        ['mapuche', 'kai-kai', '凯凯', 'Kai Kai', '水', '洪水、海、毁灭', '水', '引发洪水的海怪。', '洪水，海，毁灭。', '水/恶'],
        ['mapuche', 'ten-ten', '腾腾', 'Ten Ten', '地', '地震、地、对抗', '地', '引发地震的地灵。', '地震，地，对抗。', '地面/恶'],
        ['mapuche', 'wekufe', '韦库菲', 'Wekufe', '恶', '恶灵、疾病、恐惧', '恶', '马普切恶灵。', '恶灵，疾病，恐惧。', '恶/幽灵'],
        ['mapuche', 'kalku', '卡尔库', 'Kalku', '巫', '巫术、变形、诅咒', '巫', '马普切巫者。', '巫术，变形，诅咒。', '超能/恶'],
        ['mapuche', 'antu', '安图', 'Antü', '日', '太阳、光明、昼', '日轮', '太阳与白昼。', '日轮，光明，昼。', '光/火'],
        ['mapuche', 'kuyen', '库延', 'Kuyén', '月', '月亮、夜、女', '月轮', '月亮与夜晚。', '月，夜，女。', '幽灵/光'],
        ['mapuche', 'elche', '埃尔切', 'Elche', '祖', '祖先、土地、守护', '灵', '土地祖灵。', '祖灵，土地，守护。', '地面/幽灵'],

        // 图皮
        ['tupi', 'tupa', '图帕', 'Tupã', '雷', '雷、创造、至高', '雷', '图皮至高雷神与创世者。', '雷，创造，至高。', '雷/光'],
        ['tupi', 'guaraci', '瓜拉西', 'Guaraci', '日', '太阳、光明、创造', '日轮', '太阳神。', '日轮，光明，创造。', '光/火'],
        ['tupi', 'jaci', '雅西', 'Jaci', '月', '月亮、夜、植物', '月轮', '月神。', '月，夜，植物。', '幽灵/草'],
        ['tupi', 'anhanga', '安汉加', 'Anhanga', '恶', '恶灵、幻觉、森林', '幻', '森林恶灵，制造幻觉。', '幻觉，森林，恶灵。', '恶/草'],
        ['tupi', 'curupira', '库鲁皮拉', 'Curupira', '林', '森林、足迹、守护', '反足', '脚掌反向的森林守护者。', '反足迷踪，森林，守护。', '草/地面'],
        ['tupi', 'boitata', '博伊塔塔', 'Boitatá', '火', '火蛇、田野、保护', '火蛇', '保护田野的火蛇。', '火蛇，田野，保护。', '火/蛇'],
        ['tupi', 'iara', '伊亚拉', 'Iara', '水', '水、魅惑、河', '水', '水中的女妖，以歌声诱人。', '水，歌声魅惑，河。', '水/妖精'],
        ['tupi', 'saci', '萨西', 'Saci', '风', '独脚、恶作剧、风', '红帽', '独脚风精，恶作剧。', '独脚，旋风，恶作剧。', '飞行/恶'],

        // 美拉尼西亚
        ['melanesian', 'to-kabinana', '托·卡比纳纳', 'To Kabinana', '创', '创造、善、造物', '木', '创世双神中的善神。', '创造，善，木。', '光/草'],
        ['melanesian', 'to-karvuvu', '托·卡尔武武', 'To Karvuvu', '拙', '拙劣、破坏、模仿', '木', '创世双神中的拙劣者。', '拙劣模仿，破坏，木。', '恶/草'],
        ['melanesian', 'qat', '卡特', 'Qat', '创', '创造、海岛、夜', '岛', '瓦努阿图创世者。', '海岛，创造，夜。', '光/水'],
        ['melanesian', 'marawa', '马拉瓦', 'Marawa', '海', '海、蜘蛛、对抗', '蛛', '蜘蛛创世者，与 Qat 对立。', '海，蛛网，对抗。', '水/虫'],
        ['melanesian', 'hiyoyoa', '希约约阿', 'Hiyoyoa', '冥', '冥界、海、死亡', '海', '冥界与海神。', '冥界，海，死亡。', '水/幽灵'],
        ['melanesian', 'tabu', '塔布', 'Tabu', '禁', '禁忌、守护、规则', '禁', '禁忌与规则之灵。', '禁忌，规则，守护。', '超能/幽灵'],

        // 密克罗尼西亚
        ['micronesian', 'aluluei', '阿卢卢埃', 'Aluluei', '航', '航海、星辰、智慧', '星', '航海与星辰之神。', '航海，星辰，智慧。', '光/水'],
        ['micronesian', 'luk', '卢克', 'Luk', '创', '创造、天空、光', '光', '创世与光神。', '创造，天空，光。', '光/飞行'],
        ['micronesian', 'anulap', '阿努拉普', 'Anulap', '天', '天、魔法、知识', '天', '天与魔法之神。', '天，魔法，知识。', '超能/飞行'],
        ['micronesian', 'olofat', '奥洛法特', 'Olofat', '火', '火、诡计、飞升', '火', '火与诡计之神，飞升天界。', '火，诡计，飞行。', '火/飞行'],
        ['micronesian', 'nahwe', '纳赫韦', 'Nahwe', '灵', '祖灵、守护、地方', '灵', '地方祖灵。', '祖灵，守护，地方。', '幽灵/地面'],

        // 斐济
        ['fijian', 'ndengei', '恩登盖', 'Ndengei', '创', '创造、蛇、至高', '蛇', '斐济至高蛇形创世神。', '蛇形创世，至高，地。', '龙/地面'],
        ['fijian', 'degei', '德盖', 'Degei', '创', '创造、蛇、审判', '蛇', '蛇形创世与审判神。', '蛇，审判，创世。', '龙/幽灵'],
        ['fijian', 'dakuwaqa', '达库瓦卡', 'Dakuwaqa', '鲨', '鲨鱼、海、守护', '鲨', '鲨神，守护礁石与渔民。', '鲨，海，守护。', '水/格斗'],
        ['fijian', 'tui', '图伊', 'Tui', '王', '王权、天、守护', '王冠', '王权与天神。', '王权，天，守护。', '光/钢'],
        ['fijian', 'ratumaibulu', '拉图迈布卢', 'Ratumaibulu', '农', '芋头、丰饶、土地', '芋', '芋头与丰饶神。', '芋头，丰饶，土地。', '草/地面'],

        // 巴布亚
        ['papuan', 'nugu', '努古', 'Nugu', '创', '创造、祖灵、土地', '灵', '巴布亚创世祖灵。', '创造，祖灵，土地。', '光/地面'],
        ['papuan', 'tuma', '图马', 'Tuma', '海', '海、潮汐、守护', '海', '海与潮汐神。', '海，潮汐，守护。', '水/光'],
        ['papuan', 'hena', '赫纳', 'Hena', '灵', '灵、巫术、治愈', '灵', '巫术与治愈灵。', '巫术，治愈，灵。', '超能/草'],
        ['papuan', 'uku', '乌库', 'Uku', '祖', '祖先、部族、守护', '祖', '部族祖灵。', '祖灵，部族，守护。', '幽灵/地面'],
        ['papuan', 'imua', '伊穆阿', 'Imua', '创', '创造、海、岛屿', '岛', '海岛创世者。', '创造，海，岛屿。', '水/地面']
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
            region: p ? p.region : 'cross',
            source: p ? p.source : 'https://www.godchecker.com/'
        });
    });
})();
