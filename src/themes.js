/**
 * 主题群像。
 *
 * 地区按国籍切分；主题则按组织与故事线切分，让 129 人的全图收拢成能一眼读完的群像。
 * 成员表按最新剧情口径整理；包含曾任 / 相关者时会在主题描述里标明。
 */
export const THEMES = [
  {
    id: 'archons',
    name: '尘世七执政',
    kicker: 'THE SEVEN ARCHONS',
    color: '#e7c27d',
    description: '风、岩、雷、草、水、火、冰——七国神座与执政者们；水之位包含了以人类之身谢幕的芙宁娜。',
    members: ['温迪', '钟离', '雷电将军', '纳西妲', '芙宁娜', '玛薇卡', '安娜丝塔夏'],
  },
  {
    id: 'fatui',
    name: '愚人众执行官',
    kicker: 'FATUI HARBINGERS',
    color: '#b48ce0',
    description: '曾在或仍在冰之女皇麾下的执行官们；含曾任第六席「散兵」的流浪者，以及后来离开愚人众的哥伦比娅。',
    members: ['达达利亚', '流浪者', '阿蕾奇诺', '哥伦比娅', '桑多涅'],
  },
  {
    id: 'knights',
    name: '西风骑士团',
    kicker: 'KNIGHTS OF FAVONIUS',
    color: '#7ec8e3',
    description: '守护蒙德自由的骑士们，从代理团长琴到远征的大团长法尔伽。',
    members: ['安柏', '凯亚', '可莉', '丽莎', '诺艾尔', '琴', '砂糖', '阿贝多', '优菈', '米卡', '法尔伽', '洛恩'],
  },
  {
    id: 'adepti',
    name: '璃月仙家',
    kicker: 'ADEPTI OF LIYUE',
    color: '#9fc94a',
    description: '岩王帝君与守望璃月的仙人、仙家子弟们。',
    members: ['钟离', '魈', '甘雨', '申鹤', '闲云', '兹白', '瑶瑶', '烟绯'],
  },
  {
    id: 'hearth',
    name: '壁炉之家',
    kicker: 'THE HOUSE OF THE HEARTH',
    color: '#ef7d57',
    description: '「仆人」阿蕾奇诺与她的孩子们，一处由「父亲」撑起的家。',
    members: ['阿蕾奇诺', '林尼', '琳妮特', '菲米尼'],
  },
  {
    id: 'hexenzirkel',
    name: '魔女与猎人',
    kicker: 'WITCHES & HUNTERS',
    color: '#c8a7ff',
    description: '魔女会的成员尼可与莫娜、魔女M笔下的龙杜林，以及追踪魔女的猎人布伦妮。',
    members: ['尼可', '莫娜', '杜林', '布伦妮'],
  },
  {
    id: 'yashiro',
    name: '社奉行',
    kicker: 'YASHIRO COMMISSION',
    color: '#9fd8ea',
    description: '神里兄妹与社奉行、终末番的家臣们。',
    members: ['神里绫人', '神里绫华', '托马', '早柚'],
  },
];

export const THEME_MAP = Object.fromEntries(THEMES.map((theme) => [theme.id, theme]));

export const THEME_MEMBER_SETS = Object.fromEntries(
  THEMES.map((theme) => [theme.id, new Set(theme.members)]),
);
