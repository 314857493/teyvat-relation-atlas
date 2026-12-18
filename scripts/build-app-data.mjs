import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const chars = JSON.parse(await fs.readFile(path.join(ROOT, 'data/characters.raw.json'), 'utf8'));
const curated = JSON.parse(await fs.readFile(path.join(ROOT, 'data/relations.curated.json'), 'utf8'));

const byName = new Map(chars.map((c) => [c.name, c]));
if (!byName.has('薇斯纳')) throw new Error('curated validation failed: missing roster');

// A couple of hand corrections to the upstream region grouping.
const regionFix = {
  兹白: ['璃月', 2],
  '奇偶·男': ['其他', 9],
  '奇偶·女': ['其他', 9],
};
for (const [name, [nation, order]] of Object.entries(regionFix)) {
  const c = byName.get(name);
  if (c) {
    c.nation = nation;
    c.regionOrder = order;
  }
}

const curatedMap = new Map();
for (const edge of curated) {
  if (!byName.has(edge.source) || !byName.has(edge.target)) {
    throw new Error(`Unknown curated character: ${edge.source} -> ${edge.target}`);
  }
  if (edge.source === edge.target) continue;
  const key = [edge.source, edge.target].sort().join('␟');
  if (curatedMap.has(key)) {
    console.warn('duplicate curated edge, keeping first:', key);
    continue;
  }
  curatedMap.set(key, edge);
}

const nameSet = new Set(chars.map((c) => c.name));

function cleanText(text = '') {
  return text.replace(/<color=[^>]+>/gi, '').replace(/<\/color>/gi, '');
}

function wikiName(name) {
  if (name === '奇偶·男') return '奇偶·男性';
  if (name === '奇偶·女') return '奇偶·女性';
  return name;
}
const aliases = new Map(
  Object.entries({
    旅行者: '空',
    小吉祥草王: '纳西妲',
    布耶尔: '纳西妲',
    草之神: '纳西妲',
    摩拉克斯: '钟离',
    岩王帝君: '钟离',
    岩之神: '钟离',
    巴巴托斯: '温迪',
    风之神: '温迪',
    巴尔: '雷电将军',
    雷之神: '雷电将军',
    火神大人: '玛薇卡',
    火之神: '玛薇卡',
    公子: '达达利亚',
    散兵: '流浪者',
    国崩: '流浪者',
    仆人: '阿蕾奇诺',
    少女: '哥伦比娅',
    木偶: '桑多涅',
    父亲: '阿蕾奇诺',
    派蒙: '派蒙',
    女皇: '安娜丝塔夏',
    女皇陛下: '安娜丝塔夏',
    冰之女皇: '安娜丝塔夏',
    至冬女皇: '安娜丝塔夏',
    瓦沙嘉: '安娜丝塔夏',
  }),
);
const hearth = new Set(['林尼', '琳妮特', '菲米尼']);
const composite = {
  林尼和琳妮特: ['林尼', '琳妮特'],
  林尼与琳妮特: ['林尼', '琳妮特'],
  艾尔海森和卡维: ['艾尔海森', '卡维'],
};

function cleanTitle(title) {
  return title
    .replace(/^关于/, '')
    .replace(/…+$/g, '')
    .replace(/·.*$/g, '')
    .replace(/自己$/, '')
    .replace(/[「」『』]/g, '')
    .trim();
}

function resolveTarget(from, rawTitle) {
  const key = cleanTitle(rawTitle);
  if (!key) return [];
  if (
    /^(我们|自己|亲人|父母|尘世七执政|月之轮|神之眼|月之意志|三月女神|月神|深渊力量|星之楔|三相月临|库塔尔|「库塔尔」)$/.test(
      key,
    )
  )
    return [];
  if (key === '父亲' && !hearth.has(from)) return [];
  if (composite[key]) return composite[key];
  if (nameSet.has(key)) return [key];
  if (aliases.has(key)) {
    const v = aliases.get(key);
    if (nameSet.has(v)) return [v];
  }
  for (const [alias, target] of aliases) {
    if (key.startsWith(alias) && key.length > alias.length) return [target];
  }
  for (const name of nameSet) {
    if (key.startsWith(name) && key.length > name.length) return [name];
  }
  return [];
}

const edgeMap = new Map();
function keyOf(a, b) {
  return [a, b].sort().join('␟');
}

for (const char of chars) {
  for (const quote of Object.values(char.quotes || {})) {
    if (!quote?.title?.startsWith('关于')) continue;
    for (const target of resolveTarget(char.name, quote.title)) {
      if (target === char.name || !nameSet.has(target)) continue;
      const key = keyOf(char.name, target);
      if (!edgeMap.has(key)) {
        edgeMap.set(key, { source: char.name, target, quotes: [] });
      }
      edgeMap.get(key).quotes.push({ from: char.name, title: quote.title, text: quote.text });
    }
  }
}

const PROV = {
  voice: { label: '角色语音', url: 'yatta' },
  story: { label: '角色故事', url: 'biligame' },
  main: { label: '游戏主线', url: 'mihoyo' },
  graph: { label: 'GraphLink 关系图', url: 'graphlink' },
  note: { label: '整理者注', url: null },
};

const sourceUrls = {
  yatta: (c) => `https://gi.yatta.moe/chs/archive/avatar/${c.yattaId}`,
  biligame: (c) => `https://wiki.biligame.com/ys/${encodeURIComponent(c.name)}`,
  mihoyo: () => 'https://baike.mihoyo.com/ys/obc/?visit_device=pc&bbs_presentation_style=no_header',
  graphlink: () => 'https://github.com/Houraiji/genshin-lore-graph',
};

const edges = [];
for (const [key, voice] of edgeMap) {
  const cur = curatedMap.get(key);
  const sourceChar = byName.get(cur?.source || voice.source);
  const prov = PROV[cur?.prov || 'voice'];
  const quotes = voice.quotes;
  const best = quotes.find((q) => q.from !== quotes[0]?.from) || quotes[0];
  edges.push({
    id: key.replace('␟', '__'),
    source: cur?.source || voice.source,
    target: cur?.target || voice.target,
    category: cur?.category || 'mention',
    label: cur?.label || '语音提及',
    note: cur?.note || '',
    provenance: prov.label,
    provenanceUrl: prov.url && sourceUrls[prov.url] ? sourceUrls[prov.url](sourceChar) : null,
    curated: Boolean(cur),
    weight: cur ? 3 : 1,
    evidence: cleanText(best?.text || ''),
    quotes: quotes.slice(0, 6).map((q) => ({ ...q, text: cleanText(q.text) })),
  });
}

for (const [key, cur] of curatedMap) {
  if (edgeMap.has(key)) continue;
  const sourceChar = byName.get(cur.source);
  const prov = PROV[cur.prov || 'note'];
  edges.push({
    id: key.replace('␟', '__'),
    source: cur.source,
    target: cur.target,
    category: cur.category,
    label: cur.label,
    note: cur.note || '',
    provenance: prov.label,
    provenanceUrl: prov.url && sourceUrls[prov.url] ? sourceUrls[prov.url](sourceChar) : null,
    curated: true,
    weight: 3,
    evidence: cur.note || '',
    quotes: [],
  });
}

const catOrder = { family: 0, mentor: 1, friend: 2, rival: 3, colleague: 4, bond: 5, mention: 6 };
edges.sort((a, b) => {
  const ca = catOrder[a.category] ?? 9;
  const cb = catOrder[b.category] ?? 9;
  return ca - cb || a.source.localeCompare(b.source, 'zh') || a.target.localeCompare(b.target, 'zh');
});

const degree = {};
for (const e of edges) {
  degree[e.source] = (degree[e.source] || 0) + 1;
  degree[e.target] = (degree[e.target] || 0) + 1;
}
const missing = chars.filter((c) => !degree[c.name]).map((c) => c.name);
if (missing.length) console.warn('isolated characters:', missing);

// Keep only fields the app needs, plus a stable degree counter.
const outChars = chars
  .map((c) => ({
    id: c.id,
    name: c.name,
    en: c.en,
    // 头像统一转为 WebP（见 scripts/optimize-avatars.mjs），体积只有 PNG 的 18%
    avatar: c.avatar.replace(/^\//, '').replace(/\.png$/, '.webp'),
    nation: c.nation,
    regionOrder: c.regionOrder,
    element: c.element,
    elementColor: c.elementColor,
    rarity: c.rarity,
    weapon: c.weapon,
    birthday: c.birthday,
    release: c.release,
    releaseDate: c.releaseDate,
    title: c.title || (c.name.startsWith('奇偶') ? '千星奇域的人偶' : ''),
    description:
      c.name === '荧'
        ? `${c.description} 作为「反主」，她的故事主要围绕深渊教团与戴因斯雷布展开，与可玩角色的直接交集相对较少。`
        : c.description,
    constellation: c.constellation,
    faction: c.faction,
    cv: c.cv,
    degree: degree[c.name] || 0,
    sources: [
      { label: 'Biligame WIKI', url: `https://wiki.biligame.com/ys/${encodeURIComponent(wikiName(c.name))}` },
      ...(c.yattaId
        ? [{ label: 'Project Amber', url: `https://gi.yatta.moe/chs/archive/avatar/${c.yattaId}` }]
        : []),
    ],
  }))
  .sort((a, b) => a.regionOrder - b.regionOrder || a.release - b.release || a.name.localeCompare(b.name, 'zh'));

const cats = {};
for (const e of edges) cats[e.category] = (cats[e.category] || 0) + 1;

const meta = {
  generatedAt: new Date().toISOString(),
  characters: outChars.length,
  relations: edges.length,
  curated: edges.filter((e) => e.curated).length,
  mentions: edges.filter((e) => e.category === 'mention').length,
  categories: cats,
  nations: [...new Set(outChars.map((c) => c.nation))],
  sources: [
    {
      id: 'biligame',
      name: '原神 Biligame WIKI',
      url: 'https://wiki.biligame.com/ys/',
      note: '角色条目、角色故事与设定核对；每个角色详情中提供直达链接。',
    },
    {
      id: 'amber',
      name: 'Project Amber / Yatta',
      url: 'https://gi.yatta.moe/',
      note: '角色基础资料、头像资源与「关于…」角色语音（额外收录来源）。',
    },
    {
      id: 'mihoyo',
      name: '米游社 · 观测枢',
      url: 'https://baike.mihoyo.com/ys/obc/?visit_device=pc&bbs_presentation_style=no_header',
      note: '官方设定与剧情参考。',
    },
    {
      id: 'graphlink',
      name: 'GraphLink 原神人物关系图',
      url: 'https://github.com/Houraiji/genshin-lore-graph',
      note: '人物关系参考（额外收录来源）；用于交叉核对并补充少量关系，主要关系仍以角色语音与人工整理为准。',
    },
    {
      id: 'game',
      name: '《原神》游戏内文本',
      url: 'https://ys.mihoyo.com/',
      note: '主线、角色故事、活动剧情与角色语音。',
    },
  ],
};

await fs.mkdir(path.join(ROOT, 'src/data'), { recursive: true });
await fs.writeFile(path.join(ROOT, 'src/data/characters.json'), JSON.stringify(outChars, null, 2));
await fs.writeFile(path.join(ROOT, 'src/data/relations.json'), JSON.stringify(edges, null, 2));
await fs.writeFile(path.join(ROOT, 'src/data/meta.json'), JSON.stringify(meta, null, 2));

console.log({
  characters: outChars.length,
  relations: edges.length,
  curated: meta.curated,
  mentions: meta.mentions,
  categories: cats,
  isolated: missing,
});
