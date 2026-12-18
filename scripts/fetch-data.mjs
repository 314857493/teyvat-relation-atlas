import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const CACHE = path.join(ROOT, 'data/cache');
const AVATAR_DIR = path.join(ROOT, 'public/avatars');
// PNG 源图只留在本地，不放进 Vite 的 public/，避免被整目录拷进 dist。
const AVATAR_SRC_DIR = path.join(ROOT, 'data/avatar-src');
const API = 'https://gi.yatta.moe/api/v2/CHS';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131 Safari/537.36';
const FRESH = process.argv.includes('--fresh');
const PULLED_AT = Date.now();

await fs.mkdir(CACHE, { recursive: true });
await fs.mkdir(AVATAR_DIR, { recursive: true });
await fs.mkdir(AVATAR_SRC_DIR, { recursive: true });

const ELEMENT = {
  Fire: ['火', '#ef7d57'],
  Water: ['水', '#4cc3f2'],
  Wind: ['风', '#74c9b4'],
  Electric: ['雷', '#b48ce0'],
  Ice: ['冰', '#9fd8ea'],
  Rock: ['岩', '#f3b74a'],
  Grass: ['草', '#9fc94a'],
  Multi: ['多元素', '#f3d28a'],
  null: ['无', '#b8bed0'],
};

const REGION = {
  MONDSTADT: ['蒙德', 1],
  LIYUE: ['璃月', 2],
  INAZUMA: ['稻妻', 3],
  SUMERU: ['须弥', 4],
  FONTAINE: ['枫丹', 5],
  NATLAN: ['纳塔', 6],
  NODKRAI: ['挪德卡莱', 7],
  NODKRAI_ZIBAI: ['挪德卡莱', 7],
  SNEZHNAYA: ['至冬', 8],
  SNEZHNAYA_STAR: ['至冬', 8],
  FATUI: ['至冬', 8],
  MAINACTOR: ['旅行者', 0],
  OMNI_SCOURGE: ['其他', 9],
  RANGER: ['其他', 9],
  HVISION: ['其他', 9],
};

const WEAPON = {
  WEAPON_SWORD_ONE_HAND: '单手剑',
  WEAPON_CLAYMORE: '双手剑',
  WEAPON_POLE: '长柄武器',
  WEAPON_BOW: '弓',
  WEAPON_CATALYST: '法器',
};

async function getJSON(url, tries = 4) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      return await res.json();
    } catch (err) {
      if (i === tries - 1) throw err;
      await new Promise((r) => setTimeout(r, 500 * (i + 1)));
    }
  }
}

async function cachedJSON(key, url) {
  const file = path.join(CACHE, key);
  if (!FRESH) {
    try {
      return JSON.parse(await fs.readFile(file, 'utf8'));
    } catch {}
  }
  // Yatta sits behind Cloudflare, which kept serving a 10-day-old avatar list
  // (without the two newest characters) until a cache-busting query was added.
  const sep = url.includes('?') ? '&' : '?';
  const data = await getJSON(`${url}${sep}_=${PULLED_AT}`);
  await fs.writeFile(file, JSON.stringify(data));
  return data;
}

async function pool(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: limit }, worker));
  return out;
}

console.log('Fetching avatar list…');
const list = await cachedJSON('avatar-list.json', `${API}/avatar`);
const items = Object.values(list.data.items);
const byName = new Map();
for (const item of items) {
  if (item.name === '旅行者') continue;
  if (!byName.has(item.name)) byName.set(item.name, item);
}
const roster = [...byName.values()].sort((a, b) => a.release - b.release || a.id - b.id);
console.log(`Roster: ${roster.length} characters`);

const details = await pool(roster, 7, async (item, i) => {
  const [detail, fetter] = await Promise.all([
    cachedJSON(`avatar-${item.id}.json`, `${API}/avatar/${item.id}`),
    cachedJSON(`fetter-${item.id}.json`, `${API}/avatarFetter/${item.id}`),
  ]);
  if (i % 20 === 0) console.log(`  detail ${i + 1}/${roster.length}`);
  return { item, detail: detail.data, fetter: fetter.data };
});

const characters = details.map(({ item, detail, fetter }) => {
  const [nation, regionOrder] = REGION[item.region] || ['其他', 9];
  const [elementName, elementColor] = ELEMENT[item.element] || ELEMENT.null;
  let name = item.name;
  if (item.id === 10000117) name = '奇偶·男';
  if (item.id === 10000118) name = '奇偶·女';
  return {
    id: String(item.id),
    name,
    en: item.route,
    yattaId: item.id,
    icon: item.icon,
    avatar: `/avatars/${item.icon}.png`,
    nation,
    regionOrder,
    element: elementName,
    elementColor,
    rarity: item.rank,
    weapon: WEAPON[item.weaponType] || '—',
    birthday: item.birthday,
    release: item.release,
    releaseDate: new Date(item.release * 1000).toISOString().slice(0, 10),
    title: detail.fetter?.title || '',
    description: detail.fetter?.detail || '',
    constellation: detail.fetter?.constellation || '',
    faction: detail.fetter?.native || '',
    cv: detail.fetter?.cv?.CHS || '',
    quotes: fetter.quotes || {},
    stories: fetter.story || {},
    source: {
      amber: `https://gi.yatta.moe/chs/archive/avatar/${item.id}`,
      biligame: `https://wiki.biligame.com/ys/${encodeURIComponent(name)}`,
    },
  };
});

// The two Traveler siblings are distinct characters in the story. Use one node each
// instead of the 14 element-specific avatar rows returned by the API.
const travelers = [
  {
    id: 'aether',
    name: '空',
    en: 'Aether',
    yattaId: 10000005,
    icon: 'UI_AvatarIcon_PlayerBoy',
    avatar: '/avatars/UI_AvatarIcon_PlayerBoy.png',
    nation: '旅行者',
    regionOrder: 0,
    element: '多元素',
    elementColor: '#f3d28a',
    rarity: 5,
    weapon: '单手剑',
    birthday: [10, 29],
    release: 1601244000,
    releaseDate: '2020-09-28',
    title: '异世而来的旅人',
    description: '从世界之外漂流而来的旅行者，在提瓦特寻找失散的血亲。与派蒙一同旅行，旅程中结识了七国的众多伙伴。',
    constellation: '旅人座',
    faction: '旅行者',
    cv: '龙',
    quotes: {},
    stories: {},
    source: {
      amber: 'https://gi.yatta.moe/chs/archive/avatar/10000005',
      biligame: 'https://wiki.biligame.com/ys/%E7%A9%BA',
    },
  },
  {
    id: 'paimon',
    name: '派蒙',
    en: 'Paimon',
    yattaId: null,
    icon: 'UI_AvatarIcon_Paimon',
    avatar: '/avatars/UI_AvatarIcon_Paimon.png',
    nation: '旅行者',
    regionOrder: 0,
    element: '无',
    elementColor: '#c8c2b4',
    rarity: 0,
    weapon: '—',
    birthday: null,
    release: 1601244000,
    releaseDate: '2020-09-28',
    title: '最好的伙伴',
    description: '旅行者在提瓦特结识的第一位伙伴，也是旅程中最忠实的同行者。贪吃、爱财、好奇心旺盛，却总在最关键的时候站在旅行者身边。',
    constellation: '—',
    faction: '旅行者',
    cv: '多多poi',
    quotes: {},
    stories: {},
    source: {
      amber: 'https://gi.yatta.moe/assets/UI/UI_AvatarIcon_Paimon.png',
      biligame: 'https://wiki.biligame.com/ys/%E6%B4%BE%E8%92%99',
    },
  },
  {
    id: 'lumine',
    name: '荧',
    en: 'Lumine',
    yattaId: 10000007,
    icon: 'UI_AvatarIcon_PlayerGirl',
    avatar: '/avatars/UI_AvatarIcon_PlayerGirl.png',
    nation: '旅行者',
    regionOrder: 0,
    element: '多元素',
    elementColor: '#f3d28a',
    rarity: 5,
    weapon: '单手剑',
    birthday: [10, 29],
    release: 1601244000,
    releaseDate: '2020-09-28',
    title: '异世而来的旅人',
    description: '与兄长空失散的血亲，在提瓦特以「反主」的身份行走。兄妹重逢，是这段旅程最深处的牵挂。',
    constellation: '旅人座',
    faction: '旅行者',
    cv: '宴宁',
    quotes: {},
    stories: {},
    source: {
      amber: 'https://gi.yatta.moe/chs/archive/avatar/10000007',
      biligame: 'https://wiki.biligame.com/ys/%E8%8D%A7',
    },
  },
];
characters.unshift(...travelers);

// Download and round the avatar images. A subtle element-coloured rim is baked in
// so the avatars still read well against the dark canvas.
console.log('Downloading avatars…');
let done = 0;
await pool(characters, 8, async (char) => {
  const file = path.join(AVATAR_SRC_DIR, `${char.icon}.png`);
  try {
    await fs.access(file);
  } catch {
    const res = await fetch(`https://gi.yatta.moe/assets/UI/${char.icon}.png`, {
      headers: { 'User-Agent': UA },
    });
    if (!res.ok) throw new Error(`avatar ${char.name}: ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    await fs.writeFile(path.join(CACHE, `${char.icon}.png`), buf);
  }
  done++;
  if (done % 25 === 0) console.log(`  avatar ${done}/${characters.length}`);
});

await pool(characters, 4, async (char) => {
  const raw = path.join(CACHE, `${char.icon}.png`);
  const out = path.join(AVATAR_SRC_DIR, `${char.icon}.png`);
  const webpOut = path.join(AVATAR_DIR, `${char.icon}.webp`);
  const size = 176;
  const mask = Buffer.from(
    `<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2 - 1}" fill="#fff"/></svg>`,
  );
  const base = await sharp({
    create: { width: size, height: size, channels: 4, background: { r: 20, g: 26, b: 43, alpha: 1 } },
  })
    .composite([
      { input: await sharp(raw).resize(size, size, { fit: 'cover' }).toBuffer(), blend: 'over' },
    ])
    .png()
    .toBuffer();
  const rounded = await sharp(base)
    .composite([{ input: mask, blend: 'dest-in' }])
    .png()
    .toBuffer();
  await sharp(rounded)
    .composite([
      {
        input: Buffer.from(
          `<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2 - 2}" fill="none" stroke="#ffffff" stroke-opacity=".55" stroke-width="2"/></svg>`,
        ),
      },
    ])
    .png({ compressionLevel: 9 })
    .toFile(out);
  // 同步产出 WebP：PNG 是 5.94MB，WebP 只有 1.09MB，页面实际引用后者。
  await sharp(out).webp({ quality: 82, effort: 6 }).toFile(webpOut);
});

await fs.writeFile(path.join(ROOT, 'data/characters.raw.json'), JSON.stringify(characters, null, 2));
console.log(`Saved ${characters.length} characters.`);
