/* Vowmon Wiki · 神话神谱：阶层定义、手工校订与创世条目 */
(function () {
    'use strict';

    window.MYTH_TREE_TIERS = [
        { n: 1, key: 'origin', name: '原初 · 创世', hint: '世界还没成形时的海水、混沌、宇宙蛋与最初的光。' },
        { n: 2, key: 'supreme', name: '至高 · 王权', hint: '坐在神座上的那一位，掌天命、王权与神界秩序。' },
        { n: 3, key: 'nature', name: '天体 · 自然', hint: '太阳、月亮、雷雨、山川、海洋、火与丰产。' },
        { n: 4, key: 'craft', name: '文明 · 技艺', hint: '战争、智慧、文字、工艺、爱欲、商业与医农。' },
        { n: 5, key: 'death', name: '死亡 · 冥界', hint: '冥王、判官、引魂者、墓土与轮回的守门人。' },
        { n: 6, key: 'hero', name: '英雄 · 祖灵', hint: '半神、始祖、史诗英雄与被打捞上来的凡人。' },
        { n: 7, key: 'spirit', name: '精怪 · 异闻', hint: '妖狐、鬼魅、巨兽、异兽与不该出现在神谱里的东西。' }
    ];

    /* 只校订辨识度最高的主神；其余按神职关键词自动落层。 */
    window.MYTH_TREE_RANKS = {
        'greek-chaos': 1, 'greek-gaia': 1, 'greek-uranus': 1, 'greek-pontus': 1, 'greek-erebus': 1,
        'greek-nyx': 1, 'greek-tartarus': 1, 'greek-eros': 1, 'greek-aether': 1, 'greek-hemera': 1,
        'greek-cronus': 1, 'greek-rhea': 1, 'greek-oceanus': 1, 'greek-tethys': 1, 'greek-hyperion': 1, 'greek-atlas': 1,
        'greek-zeus': 2, 'greek-hera': 2, 'greek-poseidon': 2, 'greek-hades': 2,
        'greek-apollo': 3, 'greek-artemis': 3, 'greek-demeter': 3, 'greek-athena': 4, 'greek-ares': 4,
        'greek-aphrodite': 4, 'greek-hermes': 4, 'greek-hephaestus': 4, 'greek-dionysus': 4, 'greek-hestia': 4,
        'greek-persephone': 5, 'greek-hecate': 5, 'greek-thanatos': 5, 'greek-hypnos': 5,
        'greek-heracles': 6, 'greek-perseus': 6, 'greek-theseus': 6, 'greek-achilles': 6, 'greek-odysseus': 6,
        'greek-medusa': 7, 'greek-cerberus': 7, 'greek-chimera': 7,

        'roman-janus': 1, 'roman-saturn': 1, 'roman-ops': 1,
        'roman-jupiter': 2, 'roman-juno': 2, 'roman-neptune': 2, 'roman-pluto': 2,
        'roman-apollo': 3, 'roman-diana': 3, 'roman-ceres': 3, 'roman-minerva': 4, 'roman-mars': 4,
        'roman-venus': 4, 'roman-mercury': 4, 'roman-vulcan': 4, 'roman-vesta': 4, 'roman-fortuna': 4,
        'roman-proserpina': 5, 'roman-faunus': 7,

        'norse-ymir': 1, 'norse-borr': 1, 'norse-bestla': 1,
        'norse-odin': 2, 'norse-frigg': 2, 'norse-thor': 2,
        'norse-baldr': 3, 'norse-freyr': 3, 'norse-njord': 3, 'norse-skadi': 3,
        'norse-freyja': 4, 'norse-loki': 4, 'norse-heimdall': 4, 'norse-tyr': 4, 'norse-bragi': 4, 'norse-idun': 4,
        'norse-hel': 5, 'norse-fenrir': 7, 'norse-jormungandr': 7, 'norse-surtr': 7, 'norse-nidhogg': 7,
        'norse-valkyrie': 6,

        'egyptian-nun': 1, 'egyptian-atum': 1, 'egyptian-ptah': 1, 'egyptian-geb': 1, 'egyptian-nut': 1,
        'egyptian-shu': 1, 'egyptian-tefnut': 1, 'egyptian-khnum': 1, 'egyptian-neith': 1,
        'egyptian-ra': 2, 'egyptian-amun': 2, 'egyptian-aten': 2, 'egyptian-osiris': 2, 'egyptian-isis': 2,
        'egyptian-horus': 2, 'egyptian-mut': 2,
        'egyptian-hathor': 3, 'egyptian-sobek': 3, 'egyptian-bennu': 3, 'egyptian-satis': 3, 'egyptian-anuket': 3,
        'egyptian-set': 4, 'egyptian-thoth': 4, 'egyptian-maat': 4, 'egyptian-sekhmet': 4, 'egyptian-nephthys': 4,
        'egyptian-taweret': 4,
        'egyptian-anubis': 5, 'egyptian-ammit': 7, 'egyptian-apophis': 7, 'egyptian-bes': 7,

        'mesopotamian-tiamat': 1, 'mesopotamian-ninhursag': 1,
        'mesopotamian-anu': 2, 'mesopotamian-enlil': 2, 'mesopotamian-enki': 2, 'mesopotamian-marduk': 2,
        'mesopotamian-ashur': 2,
        'mesopotamian-shamash': 3, 'mesopotamian-utu': 3, 'mesopotamian-nanna': 3, 'mesopotamian-ishkur': 3,
        'mesopotamian-inanna': 4, 'mesopotamian-ninurta': 4, 'mesopotamian-gula': 4, 'mesopotamian-nabu': 4,
        'mesopotamian-nisaba': 4,
        'mesopotamian-nergal': 5, 'mesopotamian-ereshkigal': 5, 'mesopotamian-dumuzi': 5,
        'mesopotamian-gilgamesh': 6,

        'hindu-brahma': 1, 'hindu-vishnu': 2, 'hindu-shiva': 2, 'hindu-indra': 2,
        'hindu-krishna': 2, 'hindu-rama': 2,
        'hindu-agni': 3, 'hindu-vayu': 3, 'hindu-varuna': 3, 'hindu-surya': 3, 'hindu-chandra': 3,
        'hindu-lakshmi': 4, 'hindu-saraswati': 4, 'hindu-ganesha': 4, 'hindu-durga': 4, 'hindu-kali': 4,
        'hindu-kubera': 4,
        'hindu-yama': 5, 'hindu-rahu': 7, 'hindu-ketu': 7, 'hindu-naga': 7,
        'hindu-hanuman': 6, 'hindu-arjuna': 6, 'hindu-bhima': 6, 'hindu-karna': 6, 'hindu-garuda': 6,

        'chinese-pangu': 1, 'chinese-nuwa': 1, 'chinese-hundun': 1,
        'chinese-fuxi': 2, 'chinese-xiwangmu': 2, 'chinese-yudi': 2,
        'chinese-gonggong': 3, 'chinese-zhurong': 3, 'chinese-leigong': 3, 'chinese-dianmu': 3, 'chinese-longwang': 3,
        'chinese-erlang': 4, 'chinese-yuelao': 4,
        'chinese-zhong-kui': 5,
        'chinese-huangdi': 6, 'chinese-yandi': 6, 'chinese-chiyou': 6, 'chinese-nezha': 6, 'chinese-sun-wukong': 6,
        'chinese-baize': 7, 'chinese-taotie': 7, 'chinese-qiongqi': 7, 'chinese-qilin': 7,
        'chinese-fenghuang': 7, 'chinese-qinglong': 7, 'chinese-baihu': 7, 'chinese-zhuque': 7, 'chinese-xuanwu': 7,

        'taoism-yuanshi-tianzun': 1, 'taoism-lingbao-tianzun': 2, 'taoism-daode-tianzun': 2,
        'taoism-ziwei-dadi': 2, 'taoism-gouchen-dadi': 2, 'taoism-houtu': 2, 'taoism-doumu': 2,
        'taoism-guandi': 4, 'taoism-mazu': 4, 'taoism-wenchang': 4, 'taoism-cai-shen': 4,
        'taoism-taiyi-jiuku': 4, 'taoism-leisheng-puhua': 3,

        'japanese-izanagi': 1, 'japanese-izanami': 1,
        'japanese-amaterasu': 2, 'japanese-susanoo': 2, 'japanese-ookuninushi': 2,
        'japanese-tsukuyomi': 3, 'japanese-inari': 3, 'japanese-raijin': 3, 'japanese-fujin': 3,
        'japanese-bishamonten': 4, 'japanese-ebisu': 4, 'japanese-daikokuten': 4, 'japanese-benzaiten': 4,
        'japanese-jurojin': 4, 'japanese-fukurokuju': 4,
        'japanese-shinigami': 5,
        'japanese-yamata-no-orochi': 7, 'japanese-tengu': 7, 'japanese-kitsune': 7, 'japanese-yuki-onna': 7,
        'japanese-tanuki': 7, 'japanese-oni': 7, 'japanese-nue': 7, 'japanese-tsuchigumo': 7,

        'aztec-ometeotl': 1, 'aztec-coatlicue': 1,
        'aztec-tezcatlipoca': 2, 'aztec-quetzalcoatl': 2, 'aztec-huitzilopochtli': 2,
        'aztec-tlaloc': 3, 'aztec-xipe-totec': 3,
        'aztec-mictlantecuhtli': 5, 'aztec-xolotl': 7,
        'maya-itzamna': 2, 'maya-kukulkan': 2, 'maya-chaac': 3, 'maya-ixchel': 4,
        'maya-yum-kaax': 3, 'maya-ah-puch': 5, 'maya-hunahpu': 6,
        'inca-viracocha': 1, 'inca-inti': 2, 'inca-pachamama': 3, 'inca-mama-quilla': 3, 'inca-supay': 5,

        'polynesian-tangaroa': 2, 'polynesian-tane': 3, 'polynesian-tu': 4, 'polynesian-rono': 3,
        'polynesian-maui': 6,
        'maori-ranginui': 1, 'maori-papatuanuku': 1, 'maori-tumatauenga': 4, 'maori-hine-titama': 5,

        'buddhist-shakyamuni': 2, 'buddhist-amitabha': 2, 'buddhist-vairocana': 2,
        'buddhist-avalokiteshvara': 4, 'buddhist-manjushri': 4, 'buddhist-samantabhadra': 4,
        'buddhist-ksitigarbha': 5, 'buddhist-maitreya': 2, 'buddhist-yama-buddhist': 5,
        'tibetan-padmasambhava': 2, 'tibetan-mahakala': 4, 'tibetan-palden-lhamo': 4,
        'tibetan-pehar': 4, 'tibetan-nyenchen-tanglha': 3,

        'persian-ahura-mazda': 2, 'persian-angra-mainyu': 7, 'persian-mithra': 3,
        'persian-anahita': 3, 'persian-verethragna': 4, 'persian-zahhak': 7,
        'canaanite-el': 2, 'canaanite-baal': 2, 'canaanite-asherah': 3, 'canaanite-anat': 4,
        'canaanite-mot': 5,
        'abrahamic-michael': 4, 'abrahamic-gabriel': 4, 'abrahamic-raphael': 4, 'abrahamic-uriel': 4,
        'abrahamic-metatron': 2, 'abrahamic-lucifer': 7, 'abrahamic-lilith': 7
    };

    window.MYTH_TREE_LORE = {
        greek: {
            creation: '卡俄斯先于一切出现，盖亚、塔耳塔罗斯与厄洛斯随之成形；乌拉诺斯被克洛诺斯推翻，克洛诺斯又被宙斯推翻，世界从原初走到奥林匹斯。',
            supreme: '宙斯',
            structure: '原初 → 泰坦 → 奥林匹斯十二神 → 半神与英雄 → 精怪'
        },
        roman: {
            creation: '雅努斯与萨图尔努斯代表最初的时间与播种；朱庇特推翻萨图尔努斯后，罗马把希腊神谱改写成自己的城邦秩序。',
            supreme: '朱庇特',
            structure: '初始双面神 → 农神 → 卡皮托利三神 → 城邦守护神 → 家神与英雄'
        },
        norse: {
            creation: '冰与火在金伦加鸿沟相遇，尤弥尔从冰中诞生；奥丁三兄弟杀死尤弥尔，用他的身体造出中庭，世界树撑起九界。',
            supreme: '奥丁',
            structure: '原初巨人 → 阿萨与华纳 → 自然与战争神 → 冥界与巨兽 → 英灵'
        },
        egyptian: {
            creation: '努恩的原初之水升起第一块土，阿图姆从水中出现；拉乘太阳船巡天，奥西里斯死而复生，荷鲁斯夺回王座。',
            supreme: '拉',
            structure: '原初之水 → 九柱神 → 太阳船 → 冥界审判 → 护符与精怪'
        },
        mesopotamian: {
            creation: '阿普苏与提亚马特生下众神；提亚马特被马尔杜克击杀，她的身体被劈成天地，马尔杜克以五十个名字确立王权。',
            supreme: '马尔杜克',
            structure: '原初双水 → 苏美尔大神 → 巴比伦七神 → 冥界 → 英雄'
        },
        hindu: {
            creation: '梵天从金卵中出生，以一声“唵”展开世界；毗湿奴维持，湿婆毁灭，三者在劫波中循环。',
            supreme: '梵天 / 毗湿奴 / 湿婆',
            structure: '三相神 → 因陀罗天界 → 自然与星辰 → 女神与仙人 → 冥界 → 史诗英雄'
        },
        buddhist: {
            creation: '佛教不立唯一创世神，以“成住坏空”的劫波循环解释世界；法身、报身、化身三身构成佛的层次。',
            supreme: '释迦牟尼',
            structure: '法身 → 报身 → 化身 → 菩萨 → 护法 → 地狱与饿鬼'
        },
        taoism: {
            creation: '大道先于天地，三清由道气化生；元始开劫，灵宝立教，道德垂法，世界在劫运中反复。',
            supreme: '三清',
            structure: '三清 → 四御 → 星斗雷部 → 仙真 → 地府'
        },
        chinese: {
            creation: '盘古在混沌中开天辟地，死后化为山川日月；女娲抟土造人、炼石补天，三皇五帝把神谱接到人间。',
            supreme: '玉皇大帝',
            structure: '盘古 → 女娲 → 三皇五帝 → 天庭 → 自然神 → 地府 → 精怪'
        },
        japanese: {
            creation: '伊邪那岐与伊邪那美站在天之浮桥，用天之沼矛搅出淤能碁吕岛；伊邪那美死后成为黄泉之主，天照从眼中出生。',
            supreme: '天照大神',
            structure: '创世双神 → 三贵子 → 自然与稻荷 → 七福神 → 黄泉 → 妖怪'
        },
        korean: {
            creation: '桓因居天界，桓雄带三千天兵下到太白山，与熊女成婚生下檀君；檀君建立古朝鲜。',
            supreme: '桓因',
            structure: '天界父神 → 天王 → 熊女与檀君 → 山神 → 家神'
        },
        aztec: {
            creation: '奥梅特奥特尔在双蛇环绕中生出四子；四子托起天空，第五太阳纪元由牺牲与玉米维系。',
            supreme: '奥梅特奥特尔',
            structure: '双性创世 → 四子 → 太阳与战争 → 雨与玉米 → 冥界 → 精怪'
        },
        maya: {
            creation: '伊察姆纳在宇宙海中抬起天空，库库尔坎带来风与文明；玉米神从冥界复活，成为人类的种子。',
            supreme: '伊察姆纳',
            structure: '创世天父 → 羽蛇 → 雨与玉米 → 冥界 → 双子英雄'
        },
        inca: {
            creation: '维拉科查从的的喀喀湖升起，用呼吸造出太阳、月亮与人类；因蒂是王权与帝国的太阳。',
            supreme: '维拉科查',
            structure: '创世者 → 太阳 → 大地母 → 月母 → 冥界'
        },
        polynesian: {
            creation: '伊奥在黑暗中独存，以一声令下分出天海；坦加罗阿从海中生出岛屿与万物。',
            supreme: '伊奥 / 坦加罗阿',
            structure: '至高伊奥 → 海神 → 天父 → 森林与人类 → 英雄毛伊'
        },
        maori: {
            creation: '兰吉努伊与帕帕图阿努库紧紧相拥，世界没有光；图马陶恩加把父母分开，森林、海洋与战争随之出现。',
            supreme: '兰吉努伊与帕帕图阿努库',
            structure: '天地父母 → 七子 → 森林与海 → 战争 → 冥界'
        },
        persian: {
            creation: '阿胡拉·马兹达在无限时间中造出光明与生命，安格拉·曼纽以黑暗与谎言反击；世界在九千年的周期中交锋。',
            supreme: '阿胡拉·马兹达',
            structure: '无限时间 → 光明与黑暗 → 七善神 → 自然与胜利 → 恶灵'
        },
        canaanite: {
            creation: '埃尔是众神之父，巴力击败海神雅姆与死神莫特，阿纳特为巴力复仇；王权在死亡与复活之间循环。',
            supreme: '埃尔 / 巴力',
            structure: '众神之父 → 巴力王权 → 海与死 → 战争女神 → 冥界'
        },
        abrahamic: {
            creation: '无始之光先于深渊，天使阶层从最高处向下排列；路西法坠落，米迦勒守住天门。',
            supreme: '无始之光',
            structure: '光界 → 天使长 → 天使阶层 → 堕天使 → 人类祖灵'
        },
        shanhaijing: {
            creation: '《山海经》没有单一创世神，以山川、海荒与异兽构成世界；每一座山都有山神，每一条水都有水怪。',
            supreme: '无统一至高神，按山川与帝俊、西王母分权',
            structure: '山川 → 山神水神 → 帝俊与西王母 → 异兽 → 精怪'
        }
    };
})();
