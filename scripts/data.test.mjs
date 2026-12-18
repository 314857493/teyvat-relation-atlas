import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const readJSON = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const characters = readJSON('src/data/characters.json');
const relations = readJSON('src/data/relations.json');
const curated = readJSON('data/relations.curated.json');
const meta = readJSON('src/data/meta.json');
const { THEMES } = await import('../src/themes.js');

test('roster and relation counts match meta', () => {
  assert.equal(characters.length, meta.characters);
  assert.equal(relations.length, meta.relations);
  assert.equal(relations.filter((r) => r.curated).length, meta.curated);
  assert.equal(relations.filter((r) => r.category === 'mention').length, meta.mentions);
  assert.equal(new Set(characters.map((c) => c.id)).size, characters.length);
  assert.equal(new Set(characters.map((c) => c.name)).size, characters.length);
});

test('relations have valid endpoints, unique unordered pairs, no self loops', () => {
  const names = new Set(characters.map((c) => c.name));
  const keys = new Set();
  for (const r of relations) {
    assert.ok(names.has(r.source), `unknown source: ${r.source}`);
    assert.ok(names.has(r.target), `unknown target: ${r.target}`);
    assert.notEqual(r.source, r.target);
    const key = [r.source, r.target].sort().join('|');
    assert.ok(!keys.has(key), `duplicate pair: ${key}`);
    keys.add(key);
  }
  const degree = new Map();
  for (const r of relations) {
    for (const name of [r.source, r.target]) degree.set(name, (degree.get(name) || 0) + 1);
  }
  for (const c of characters) assert.equal(c.degree, degree.get(c.name) || 0, `degree: ${c.name}`);
  assert.equal(relations.filter((r) => r.curated).length, curated.length);
});

test('category totals equal meta.categories', () => {
  const counts = {};
  for (const r of relations) counts[r.category] = (counts[r.category] || 0) + 1;
  assert.deepEqual(counts, meta.categories);
});

test('theme members are valid, unique and match reviewed membership', () => {
  const names = new Map(characters.map((c) => [c.name, c]));
  const ids = new Set();
  for (const theme of THEMES) {
    assert.ok(theme.id && !ids.has(theme.id), `theme id: ${theme.id}`);
    ids.add(theme.id);
    assert.equal(new Set(theme.members).size, theme.members.length, `duplicate member in ${theme.id}`);
    for (const name of theme.members) assert.ok(names.has(name), `unknown theme member: ${theme.id}/${name}`);
  }
  const members = (id) => THEMES.find((t) => t.id === id).members;
  assert.ok(!members('hexenzirkel').includes('丽莎'), '丽莎明确说自己不是魔女会成员');
  assert.ok(members('adepti').includes('烟绯'), '烟绯是仙家血脉 / 年轻一代仙人');
  assert.ok(members('hexenzirkel').includes('杜林'));
  assert.ok(members('archons').includes('安娜丝塔夏'));
  assert.ok(members('archons').includes('芙宁娜'));
});

test('curated data covers every playable character and stays in sync', () => {
  const names = new Set(characters.map((c) => c.name));
  const touched = new Set();
  for (const e of curated) {
    assert.ok(names.has(e.source) && names.has(e.target), `curated unknown: ${e.source}->${e.target}`);
    assert.ok(['family', 'mentor', 'friend', 'rival', 'colleague', 'bond'].includes(e.category));
    assert.ok(e.note && e.label && e.prov);
    touched.add(e.source);
    touched.add(e.target);
  }
  assert.equal(touched.size, characters.length, 'every character has at least one curated relation');
});
