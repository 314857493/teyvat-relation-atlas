import './style.css';
import characters from './data/characters.json';
import relations from './data/relations.json';
import meta from './data/meta.json';
import { renderArcChart, preloadArcChart } from './arc-chart.js';
import {
  CATEGORIES,
  CATEGORY_MAP,
  buildLayout,
  buildArcs,
  buildCircularLayout,
  buildCircularArcs,
  buildArcHitIndex,
  pickArc,
  NATION_COLORS,
  ringArcPath,
  arcToPath,
  stripTags,
} from './geometry.js';
import { THEMES, THEME_MAP, THEME_MEMBER_SETS } from './themes.js';

// 尽早触发 G2 的按需加载：模块一求值就开始下载，
// 与主 bundle 的解析并行，缩短「有头像、没弧线」的空窗期。
preloadArcChart();

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const charMap = new Map(characters.map((c) => [c.name, c]));
const relationByChar = new Map();
for (const relation of relations) {
  if (!relationByChar.has(relation.source)) relationByChar.set(relation.source, []);
  if (!relationByChar.has(relation.target)) relationByChar.set(relation.target, []);
  relationByChar.get(relation.source).push(relation);
  relationByChar.get(relation.target).push(relation);
}

// 关系链查询用的无向邻接表；核心关系权重大，同一层里优先走更"实"的边。
const neighborIndex = new Map(characters.map((c) => [c.name, []]));
for (const relation of relations) {
  neighborIndex.get(relation.source)?.push({ name: relation.target, relation });
  neighborIndex.get(relation.target)?.push({ name: relation.source, relation });
}
for (const list of neighborIndex.values()) {
  list.sort((a, b) => b.relation.weight - a.relation.weight || a.name.localeCompare(b.name, 'zh'));
}

for (const theme of THEMES) {
  for (const name of theme.members) {
    if (!charMap.has(name)) throw new Error(`Unknown theme member: ${theme.id} / ${name}`);
  }
}

const NATION_ORDER = ['全部', ...meta.nations];
const NATION_TITLES = {
  全部: ['ALL OF TEYVAT', '七国与旅途的相遇'],
  旅行者: ['TRAVELERS', '世界之外的旅人'],
  蒙德: ['MONDSTADT', '自由之都的微风'],
  璃月: ['LIYUE', '契约之地的岩火'],
  稻妻: ['INAZUMA', '永恒之国的雷光'],
  须弥: ['SUMERU', '智慧之树的雨林'],
  枫丹: ['FONTAINE', '正义之廷的潮汐'],
  纳塔: ['NATLAN', '战争之国的烈焰'],
  挪德卡莱: ['NOD-KRAI', '月下边陲的灯影'],
  至冬: ['SNEZHNAYA', '冰雪王座的锋刃'],
  其他: ['ELSEWHERE', '世界之外的来客'],
};

const ALIASES = {
  空: ['旅行者', 'Aether', '男主'],
  荧: ['反主', 'Lumine', '女主'],
  派蒙: ['Paimon', '应急食品'],
  温迪: ['风神', '巴巴托斯', 'Venti'],
  钟离: ['岩王帝君', '摩拉克斯', '岩神', 'Zhongli'],
  雷电将军: ['雷神', '影', '雷电影', '巴尔', 'Raiden Shogun'],
  纳西妲: ['草神', '小吉祥草王', '布耶尔', 'Nahida'],
  芙宁娜: ['水神', '芙卡洛斯', 'Furina'],
  玛薇卡: ['火神', 'Mavuika'],
  安娜丝塔夏: ['女皇', '冰之女皇', '冰神', '至冬女皇', '女皇陛下', '瓦沙嘉', 'Anastasya'],
  达达利亚: ['公子', 'Tartaglia', 'Childe'],
  流浪者: ['散兵', '国崩', 'Wanderer', 'Scaramouche'],
  阿蕾奇诺: ['仆人', 'Arlecchino'],
  哥伦比娅: ['少女', '月之少女', 'Columbina'],
  桑多涅: ['木偶', 'Sandrone'],
  丝柯克: ['极恶骑', 'Skirk'],
  法尔伽: ['大团长', 'Varka', '法尔加'],
  兹白: ['白马仙人', 'Zibai'],
  爱诺: ['Aino'],
  伊涅芙: ['Ineffa'],
  菈乌玛: ['Lauma'],
  菲林斯: ['Flins'],
  奈芙尔: ['Nefer'],
  叶洛亚: ['Illuga'],
  莉奈娅: ['Linnea'],
  尼可: ['Nicole'],
  布伦妮: ['Prune'],
  洛恩: ['Lohen'],
  奥黛塔: ['Odette'],
  薇斯纳: ['Vesna'],
  米提亚: ['Mitya'],
  瓦列里: ['Valeriy'],
  沃雅妮莎: ['Vodyanitsa'],
  阿罗夏: ['Alyosha'],
  雅珂达: ['Jahoda'],
  杜林: ['Durin'],
};

const state = {
  nation: '全部',
  layoutMode: 'circular',
  hidden: new Set(['mention']),
  selected: null,
  hovered: null,
  expandedMentions: null,
  expandedCategories: new Set(),
  renderError: null,
  chart: null,
  layout: null,
  nodeIndex: new Map(),
  arcs: [],
  arcHitIndex: [],
  hoveredArc: null,
  tooltipArc: null,
  tooltipSize: null,
  visibleChars: [],
  lastSize: { w: 0, h: 0 },
  scrollTouched: false,
  searchIndex: 0,
  searchResults: [],
  tooltipName: null,
  tooltipAnchor: null,
  booted: false,
  hasRendered: false,
  chartReady: false,
  compareFrom: null,
  layoutScope: null,
  theme: null,
  path: null,
  pathPicks: { from: null, to: null },
  pathSuggest: {
    from: { names: [], active: 0 },
    to: { names: [], active: 0 },
  },
};

const els = {
  heroStats: $('#hero-stats'),
  nationTabs: $('#nation-tabs'),
  legend: $('#legend'),
  viewCount: $('#view-count'),
  stageKicker: $('#stage-kicker'),
  stageName: $('#stage-name'),
  stageMeta: $('#stage-meta'),
  viewport: $('#viewport'),
  canvasWrap: $('#canvas-wrap'),
  bands: $('#bands'),
  chart: $('#chart'),
  arcLoading: $('#arc-loading'),
  highlight: $('#highlight'),
  nodes: $('#nodes'),
  panel: $('#panel'),
  panelInner: $('#panel-inner'),
  minimap: $('#minimap'),
  minimapTrack: $('#minimap-track'),
  minimapWindow: $('#minimap-window'),
  scrollHint: $('#scroll-hint'),
  layoutToggle: $('#layout-toggle'),
  ringCore: $('#ring-core'),
  ringLegend: $('#ring-legend'),
  mentionToggle: $('#mention-toggle'),
  searchTrigger: $('#search-trigger'),
  searchPopover: $('#search-popover'),
  searchInput: $('#search-input'),
  searchResults: $('#search-results'),
  searchStatus: $('#search-status'),
  tooltip: $('#node-tooltip'),
  arcTooltip: $('#arc-tooltip'),
  backToChart: $('#back-to-chart'),
  relationDialog: $('#relation-dialog'),
  relationPair: $('#relation-dialog-pair'),
  relationMeta: $('#relation-dialog-meta'),
  relationBody: $('#relation-dialog-body'),
  relationClose: $('#relation-dialog-close'),
  sourceDialog: $('#source-dialog'),
  dialogBody: $('#dialog-body'),
  dialogClose: $('#dialog-close'),
  dialogOk: $('#dialog-ok'),
  aboutTrigger: $('#about-trigger'),
  originBtn: $('#origin-btn'),
  loading: $('#loading'),
  themeTrigger: $('#theme-trigger'),
  themeTriggerLabel: $('#theme-trigger-label'),
  themeClear: $('#theme-clear'),
  themeDialog: $('#theme-dialog'),
  themeDialogClose: $('#theme-dialog-close'),
  themeReset: $('#theme-reset'),
  themeGrid: $('#theme-grid'),
  pathTrigger: $('#path-trigger'),
  pathHint: $('#path-hint'),
  pathDialog: $('#path-dialog'),
  pathDialogClose: $('#path-dialog-close'),
  pathFromInput: $('#path-from-input'),
  pathToInput: $('#path-to-input'),
  pathFromSuggest: $('#path-from-suggest'),
  pathToSuggest: $('#path-to-suggest'),
  pathSwap: $('#path-swap'),
  pathClear: $('#path-clear'),
  pathSearch: $('#path-search'),
  pathRange: $('#path-range'),
  pathResult: $('#path-result'),
  retryRender: $('#retry-render'),
};

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * 当前画面的角色范围：优先应用主题，否则应用地区筛选。
 * 主题与地区是同一层级的「看什么」开关，避免叠加后出现空集。
 */
function scopedCharacters() {
  if (state.theme && THEME_MEMBER_SETS[state.theme]) {
    const members = THEME_MEMBER_SETS[state.theme];
    return characters.filter((c) => members.has(c.name));
  }
  return state.nation === '全部' ? characters : characters.filter((c) => c.nation === state.nation);
}

function scopeKey() {
  return state.theme ? `theme:${state.theme}` : `nation:${state.nation}`;
}

function inScope(name) {
  const char = charMap.get(name);
  if (!char) return false;
  if (state.theme && THEME_MEMBER_SETS[state.theme]) {
    return THEME_MEMBER_SETS[state.theme].has(name);
  }
  return state.nation === '全部' || char.nation === state.nation;
}

function cancelCompare() {
  if (!state.compareFrom) return;
  state.compareFrom = null;
  els.canvasWrap.classList.remove('is-compare');
  updateCompareHint();
}

function focusPanelHeading() {
  els.panelInner.querySelector('[data-panel-heading]')?.focus({ preventScroll: true });
}

function focusNodeByName(name) {
  if (!name) return;
  const node = $$('.node', els.nodes).find((candidate) => candidate.dataset.id === name);
  node?.focus({ preventScroll: true });
}

/* ------------------------------------------------------------------ */
/* Header, filters, sources                                            */
/* ------------------------------------------------------------------ */

function buildHeroStats() {
  els.heroStats.innerHTML = `
    <div class="hero-stat"><strong>${meta.characters}</strong><span>位角色</span></div>
    <div class="hero-stat"><strong>${meta.relations}</strong><span>条关系</span></div>
    <div class="hero-stat"><strong>${meta.curated}</strong><span>条核心</span></div>
  `;
}

function buildNationTabs() {
  const counts = {};
  for (const c of characters) counts[c.nation] = (counts[c.nation] || 0) + 1;
  els.nationTabs.innerHTML = NATION_ORDER.map((nation) => {
    const count = nation === '全部' ? characters.length : counts[nation] || 0;
    if (!count) return '';
    return `
      <button class="nation-tab${!state.theme && state.nation === nation ? ' is-active' : ''}" type="button"
        aria-pressed="${!state.theme && state.nation === nation}" data-nation="${escapeHtml(nation)}">
        ${escapeHtml(nation)}<span class="count">${count}</span>
      </button>`;
  }).join('');
}

/**
 * 当前主题 / 地区筛选下，每个关系类型实际有多少条边。
 * 图例若始终展示全局计数，用户在「蒙德」视图里点击「伙伴 129」只会看到个位数，
 * 数字与结果对不上会直接误导筛选判断。
 */
function categoryCountsFor() {
  const scoped = scopedCharacters();
  const inScope = scoped.length === characters.length ? null : new Set(scoped.map((c) => c.name));
  const counts = {};
  for (const relation of relations) {
    if (inScope && (!inScope.has(relation.source) || !inScope.has(relation.target))) continue;
    counts[relation.category] = (counts[relation.category] || 0) + 1;
  }
  return counts;
}

function buildLegend() {
  const counts = categoryCountsFor();
  els.legend.innerHTML = CATEGORIES.map((cat) => {
    const hidden = state.hidden.has(cat.id);
    const count = counts[cat.id] || 0;
    return `
      <button class="legend-chip${hidden ? ' is-off' : ''}" type="button" data-cat="${cat.id}"
        aria-pressed="${!hidden}" title="${escapeHtml(cat.desc)}"
        data-count="${count}">
        <span class="dot" style="--c:${cat.color}"></span>${cat.label}
        <span style="opacity:.5">${count}</span>
      </button>`;
  }).join('');
}

/**
 * 只刷新图例数字，不重建按钮（保留焦点与过渡）。
 */
function refreshLegendCounts() {
  const counts = categoryCountsFor();
  $$('.legend-chip', els.legend).forEach((chip) => {
    const count = counts[chip.dataset.cat] || 0;
    if (chip.dataset.count === String(count)) return;
    chip.dataset.count = String(count);
    const badge = chip.lastElementChild;
    if (badge) badge.textContent = count;
  });
}

function updateNationTabs() {
  $$('.nation-tab', els.nationTabs).forEach((tab) => {
    const active = !state.theme && tab.dataset.nation === state.nation;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-pressed', String(active));
  });
}

function updateLegend() {
  $$('.legend-chip', els.legend).forEach((chip) => {
    const hidden = state.hidden.has(chip.dataset.cat);
    chip.classList.toggle('is-off', hidden);
    chip.setAttribute('aria-pressed', String(!hidden));
  });
  els.mentionToggle.checked = !state.hidden.has('mention');
}

function updateStageTitle() {
  if (state.theme && THEME_MAP[state.theme]) {
    const theme = THEME_MAP[state.theme];
    els.stageKicker.textContent = theme.kicker;
    els.stageName.textContent = theme.name;
    return;
  }
  const [kicker, title] = NATION_TITLES[state.nation] || NATION_TITLES.全部;
  els.stageKicker.textContent = kicker;
  els.stageName.textContent = title;
}

function updateLayoutToggle() {
  $$('[data-layout]', els.layoutToggle).forEach((btn) => {
    const active = btn.dataset.layout === state.layoutMode;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}

/* ------------------------------------------------------------------ */
/* Theme ensembles                                                     */
/* ------------------------------------------------------------------ */

function themeCardHtml(theme) {
  const members = theme.members.map((name) => charMap.get(name)).filter(Boolean);
  const active = state.theme === theme.id;
  const shown = members.slice(0, 8);
  return `<button class="theme-card${active ? ' is-active' : ''}" type="button" data-theme="${theme.id}"
    aria-pressed="${active}" style="--tc:${theme.color}">
    <span class="tc-head">
      <span class="tc-kicker">${escapeHtml(theme.kicker)}</span>
      <span class="tc-count">${members.length} 人</span>
    </span>
    <span class="tc-name">${escapeHtml(theme.name)}</span>
    <span class="tc-desc">${escapeHtml(theme.description)}</span>
    <span class="tc-avatars">
      ${shown
        .map(
          (c) =>
            `<img src="${escapeHtml(c.avatar)}" alt="" loading="lazy" style="--el:${c.elementColor}" />`,
        )
        .join('')}
      ${members.length > shown.length ? `<span class="tc-more">+${members.length - shown.length}</span>` : ''}
    </span>
    <span class="tc-names">${members.map((c) => escapeHtml(c.name)).join('、')}</span>
    ${active ? '<span class="tc-active">当前主题</span>' : ''}
  </button>`;
}

function renderThemeDialog() {
  els.themeGrid.innerHTML = THEMES.map(themeCardHtml).join('');
}

function openThemeDialog() {
  renderThemeDialog();
  if (!els.themeDialog.open) els.themeDialog.showModal();
  requestAnimationFrame(() => {
    const activeCard = els.themeGrid.querySelector('.theme-card.is-active');
    (activeCard || els.themeGrid.querySelector('.theme-card'))?.focus();
  });
}

function updateThemeUI() {
  const theme = state.theme ? THEME_MAP[state.theme] : null;
  els.themeTrigger.classList.toggle('is-active', Boolean(theme));
  els.themeTriggerLabel.textContent = theme ? theme.name : '主题群像';
  els.themeTrigger.style.setProperty('--tc', theme ? theme.color : '#e7c27d');
  els.themeClear.style.setProperty('--tc', theme ? theme.color : '#e7c27d');
  els.themeTrigger.setAttribute('aria-pressed', String(Boolean(theme)));
  els.themeTrigger.setAttribute('aria-label', theme ? `当前主题：${theme.name}，点击切换主题` : '打开主题群像');
  els.themeClear.hidden = !theme;
}

/**
 * 应用（或退出）一个主题。主题与地区筛选互斥；进入主题时回到「全部」地区。
 * @param {string | null} themeId
 * @param {{ resetAll?: boolean, push?: boolean }} options resetAll 表示同时把地区恢复为「全部」
 */
async function applyTheme(themeId, { resetAll = false, push = true } = {}) {
  const nextTheme = themeId && THEME_MAP[themeId] ? themeId : null;
  state.theme = nextTheme;
  if (resetAll || nextTheme) state.nation = '全部';
  state.hovered = null;
  state.expandedMentions = null;
  state.expandedCategories = new Set();
  if (state.selected && !inScope(state.selected)) state.selected = null;
  if (state.path) clearPath({ repaint: false, syncUrl: false });
  cancelCompare();
  hideTooltip();
  clearArcHover();
  updateThemeUI();
  updateNationTabs();
  refreshLegendCounts();
  updateStageTitle();
  renderPanel();
  els.panel.scrollTop = 0;
  updateBackToChart();
  updateUrlState({ push });
  await requestRender({ preserveScroll: false, resetScroll: true });
}

function renderCircularBackdrop(layout) {
  const { width, height, center, rings, maxR } = layout;
  const parts = [];
  if (layout.centerItems?.length) {
    const haloR = layout.centerRadius + Math.max(...layout.centerItems.map((i) => i.size)) / 2 + 15;
    parts.push(
      `<circle class="center-halo" cx="${center.x}" cy="${center.y}" r="${haloR.toFixed(1)}" />`,
    );
  }
  for (const ring of rings) {
    parts.push(`<circle class="ring-disc" cx="${center.x}" cy="${center.y}" r="${ring.radius}" />`);
    parts.push(`<circle class="ring-guide" cx="${center.x}" cy="${center.y}" r="${ring.radius}" />`);
    for (const group of ring.groups) {
      const color = NATION_COLORS[group.nation] || '#b8bed0';
      parts.push(
        `<path class="nation-arc" stroke="${color}" d="${ringArcPath(
          center.x,
          center.y,
          ring.radius + 16,
          group.start,
          group.end,
        )}" />`,
      );
    }
  }
  parts.push(`<circle class="ring-guide" cx="${center.x}" cy="${center.y}" r="${(maxR * 0.19).toFixed(1)}" />`);
  return `<svg class="ring-svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true">${parts.join('')}</svg>`;
}

function buildAboutDialog() {
  const extra = new Set(['amber', 'graphlink']);
  els.dialogBody.innerHTML = `
    <p class="dialog-intro">
      这是一张以《原神》角色为节点的关系图谱。默认是三层同心圆环，也可以切换为沿地区与实装时间排列的线性轴；弧线表示关系。
      默认展示人工整理的核心关系，打开「语音提及」可以看到角色语音中互相提到对方的完整网络。
    </p>
    <div class="dialog-stats">
      <div><strong>${meta.characters}</strong><span>角色</span></div>
      <div><strong>${meta.relations}</strong><span>关系</span></div>
      <div><strong>${meta.curated}</strong><span>核心关系</span></div>
      <div><strong>${meta.mentions}</strong><span>语音提及</span></div>
    </div>
    <h3>数据来源</h3>
    <div class="source-grid">
      ${meta.sources
        .map(
          (s) => `
        <a class="source-card" href="${s.url}" target="_blank" rel="noopener noreferrer">
          <div class="sc-name">${escapeHtml(s.name)}${extra.has(s.id) ? '<span>额外收录</span>' : ''}</div>
          <p>${escapeHtml(s.note)}</p>
        </a>`,
        )
        .join('')}
    </div>
    <h3>整理方法</h3>
    <ul class="method-list">
      <li>角色范围：${meta.characters} 位角色，包含全部可玩角色、旅行者兄妹、派蒙与千星奇域人偶；不含 NPC。</li>
      <li>核心关系：人工整理 ${meta.curated} 条，依据角色故事、主线剧情与角色语音，并为每条关系标注出处。</li>
      <li>语音提及：从角色语音「关于…」中抽取 ${meta.mentions} 条可玩角色之间的提及；双向提及合并为一条边，不代表亲密程度。</li>
      <li>排序：按地区与实装时间排列；弧线跨度越大，弧顶越高。切换地区可放大查看局部网络。</li>
      <li>局限：语音提及不等于关系强度；部分联系为整理者推断并标注「整理者注」；内容含剧透，数据截至 2026-12-18。</li>
      <li>本图谱为非官方粉丝整理，与 HoYoverse / miHoYo 无关；角色与素材版权归原权利方所有。</li>
    </ul>
  `;
}

/* ------------------------------------------------------------------ */
/* Rendering                                                           */
/* ------------------------------------------------------------------ */

let renderQueue = Promise.resolve();

function requestRender(options = {}) {
  renderQueue = renderQueue
    .then(async () => {
      await doRender(options);
      state.renderError = null;
      els.loading.classList.remove('is-error');
      if (els.retryRender) els.retryRender.hidden = true;
      return true;
    })
    .catch((error) => {
      console.error(error);
      state.renderError = error;
      els.loading.classList.remove('is-done');
      els.loading.classList.add('is-error');
      els.loading.querySelector('p').textContent = '关系弧线绘制失败，请重试';
      if (els.retryRender) els.retryRender.hidden = false;
      return false;
    });
  return renderQueue;
}

async function doRender({
  preserveScroll = true,
  scrollTo = null,
  resetScroll = false,
  edgesOnly = false,
  onNodesReady = null,
} = {}) {
  if (
    edgesOnly &&
    state.layout &&
    state.layoutScope === scopeKey() &&
    state.layout.mode === state.layoutMode &&
    state.chart
  ) {
    await updateEdgesOnly();
    return;
  }

  const prevScroll = els.viewport.scrollLeft;
  const chars = scopedCharacters();
  if (!chars.length) return;

  if (state.selected && !chars.some((c) => c.name === state.selected)) {
    state.selected = null;
    state.expandedMentions = null;
    renderPanel();
  }
  if (state.hovered && !chars.some((c) => c.name === state.hovered)) state.hovered = null;

  const width = els.viewport.clientWidth || window.innerWidth - 40;
  const height = els.viewport.clientHeight || 640;
  const circular = state.layoutMode === 'circular';
  const layout = circular
    ? buildCircularLayout(chars, {
        nation: state.nation,
        viewportWidth: width,
        viewportHeight: height,
        singleRing: Boolean(state.theme),
      })
    : buildLayout(chars, { nation: state.nation, viewportWidth: width, viewportHeight: height });
  const itemIndex = new Map(layout.items.map((c) => [c.name, c]));
  const arcs = circular
    ? buildCircularArcs(relations, layout, state.hidden, itemIndex)
    : buildArcs(relations, layout, state.hidden, itemIndex);

  state.layout = layout;
  state.layoutScope = scopeKey();
  state.nodeIndex = itemIndex;
  state.arcs = arcs;
  state.visibleChars = layout.items;
  state.lastSize = { w: width, h: height };

  const animateNodes = !state.hasRendered;
  els.nodes.classList.toggle('is-animated', animateNodes);

  els.viewport.classList.toggle('is-circular', circular);
  els.canvasWrap.classList.toggle('layout-circular', circular);
  els.canvasWrap.classList.toggle('show-labels', circular && layout.single);
  els.scrollHint.hidden = circular;
  els.ringCore.hidden = !circular || Boolean(layout.centerItems?.length);
  els.ringCore.classList.toggle('is-trio', circular && Boolean(layout.centerItems?.length));
  els.ringLegend.hidden = !circular || layout.single;
  if (circular) els.minimap.classList.remove('is-visible');

  els.canvasWrap.style.width = `${layout.width}px`;
  els.canvasWrap.style.height = `${layout.height}px`;
  els.chart.style.width = `${layout.width}px`;
  els.chart.style.height = `${layout.height}px`;
  els.highlight.setAttribute('viewBox', `0 0 ${layout.width} ${layout.height}`);
  els.highlight.setAttribute('width', String(layout.width));
  els.highlight.setAttribute('height', String(layout.height));

  if (circular) {
    els.bands.innerHTML = renderCircularBackdrop(layout);
  } else {
    els.bands.innerHTML =
      `<div class="axis-line" style="top:${layout.height - layout.baseline}px"></div>` +
      layout.groups
        .map((group) => {
          const w = Math.max(0, group.end - group.start);
          return `<div class="band" style="left:${group.start}px;width:${w}px">
            <div class="band-label">${escapeHtml(group.nation)}<span class="band-sub">${group.items.length}</span></div>
          </div>`;
        })
        .join('');
  }

  const empty = $('#chart-empty');
  if (empty) empty.hidden = arcs.length > 0;

  // 库还没就绪时先给个轻提示：节点已经可点，只是弧线还在路上。
  if (!state.chartReady && els.arcLoading) els.arcLoading.hidden = false;

  els.nodes.innerHTML = layout.items
    .map((item, index) => {
      if (circular) {
        const lx = item.center
          ? item.labelDx
          : Math.cos(item.angle) * (item.size / 2 + 9);
        const ly = item.center
          ? item.labelDy
          : Math.sin(item.angle) * (item.size / 2 + 9);
        return `<button class="node${item.center ? ' is-center' : ''}" type="button" data-id="${escapeHtml(item.name)}"
          data-index="${index}" tabindex="-1"
          style="left:${item.x.toFixed(2)}px;top:${item.y.toFixed(2)}px;--size:${item.size}px;--el:${item.elementColor};--i:${index};--lx:${lx.toFixed(2)}px;--ly:${ly.toFixed(2)}px"
          aria-label="${escapeHtml(item.name)}，${escapeHtml(item.nation)}，${item.degree} 条关系，按方向键浏览">
          <span class="node-ring"><img src="${escapeHtml(item.avatar)}" alt="" loading="lazy" decoding="async" /></span>
          <span class="node-label">${escapeHtml(item.name)}</span>
        </button>`;
      }
      const y = layout.height - layout.baseline;
      return `<button class="node" type="button" data-id="${escapeHtml(item.name)}"
        data-index="${index}" tabindex="-1"
        style="left:${item.x.toFixed(2)}px;top:${y}px;--size:${item.size}px;--el:${item.elementColor};--i:${index}"
        aria-label="${escapeHtml(item.name)}，${escapeHtml(item.nation)}，${item.degree} 条关系，按方向键浏览">
        <span class="node-ring"><img src="${escapeHtml(item.avatar)}" alt="" loading="lazy" decoding="async" /></span>
        <span class="node-label">${escapeHtml(item.name)}</span>
      </button>`;
    })
    .join('');

  // 节点已经就位就先允许交互，弧线的加载 / 重绘放到后面独立完成。
  if (!circular) {
    if (resetScroll) {
      els.viewport.scrollLeft = 0;
    } else if (preserveScroll) {
      els.viewport.scrollLeft = Math.min(prevScroll, Math.max(0, layout.width - width));
    }
  }

  applyFocus();
  syncRovingTabStop();
  updateMinimap();
  updateViewCount();
  if (typeof onNodesReady === 'function') onNodesReady();

  state.chart = await renderArcChart(els.chart, {
    width: layout.width,
    height: layout.height,
    baseline: circular ? null : layout.baseline,
    arcs,
    existing: state.chart,
  });
  state.chartReady = true;
  if (els.arcLoading) els.arcLoading.hidden = true;
  state.hasRendered = true;

  if (scrollTo && !circular) requestAnimationFrame(() => scrollToCharacter(scrollTo, 'auto'));
  else if (state.path && !circular) requestAnimationFrame(() => scrollPathIntoView('auto'));
}

async function updateEdgesOnly() {
  const circular = state.layoutMode === 'circular';
  const arcs = circular
    ? buildCircularArcs(relations, state.layout, state.hidden, state.nodeIndex)
    : buildArcs(relations, state.layout, state.hidden, state.nodeIndex);
  state.arcs = arcs;

  const empty = $('#chart-empty');
  if (empty) empty.hidden = arcs.length > 0;

  state.chart = await renderArcChart(els.chart, {
    width: state.layout.width,
    height: state.layout.height,
    baseline: circular ? null : state.layout.baseline,
    arcs,
    existing: state.chart,
  });

  applyFocus();
  updateViewCount();
}

function updateViewCount() {
  const cats = new Set(state.arcs.map((a) => a.relation.category));
  const mentionVisible = !state.hidden.has('mention');
  const summary = `${state.visibleChars.length} 位角色 · ${state.arcs.length} 条弧线${
    mentionVisible ? ' · 含语音' : ' · 核心'
  }`;
  els.viewCount.textContent = summary;
  if (els.stageMeta) els.stageMeta.textContent = summary;
  els.viewport.dataset.cats = [...cats].join(',');
  state.arcHitIndex = buildArcHitIndex(state.arcs, state.layout?.height || 0);
}

/* ------------------------------------------------------------------ */
/* Arc picking                                                         */
/* ------------------------------------------------------------------ */

function arcCategory(arc) {
  return CATEGORY_MAP[arc.relation.category] || CATEGORY_MAP.mention;
}

function arcPair(arc) {
  return [arc.relation.source, arc.relation.target];
}

/**
 * 弧线在指针下的高亮：把被指到的那一条画到高亮层，
 * 其余弧线与节点压暗，让「这条线是谁和谁」一眼可辨。
 */
function paintPickedArc(arc) {
  if (!arc) {
    els.highlight.innerHTML = '';
    els.canvasWrap.classList.remove('is-arc-hover');
    els.viewport.classList.remove('is-picking-arc');
    // 必须一并清掉节点上的 is-dim / is-related：
    // 否则离开弧线后 100 多个头像会永久停在暗态（曾因此表现为「头像半透明」）。
    for (const node of $$('.node', els.nodes)) {
      node.classList.remove('is-dim', 'is-related');
    }
    return;
  }
  const cat = arcCategory(arc);
  els.canvasWrap.classList.add('is-arc-hover');
  els.viewport.classList.add('is-picking-arc');
  // 描边只比常态略粗一点，避免「线突然炸开」的观感；光晕靠一层低透明度宽描边，
  // 不用 drop-shadow，单帧渲染成本不变。
  const d = arcToPath(arc, state.layout.height);
  // 不压暗整图，改为把这一条画「亮、粗、带光晕」：
  // 底色用近乎白色的细线压住原色，外圈再叠一层同色光晕，在密集线网里才跳得出来。
  els.highlight.innerHTML =
    `<path class="is-picked-glow" d="${d}" stroke="${cat.color}" stroke-width="9" opacity="0.16" />` +
    `<path class="is-picked-halo" d="${d}" stroke="${cat.color}" stroke-width="4" opacity="0.55" />` +
    `<path class="is-picked" d="${d}" stroke="#fff" stroke-width="2.2" opacity="0.92" />` +
    `<path class="is-picked-core" d="${d}" stroke="${cat.color}" stroke-width="1.2" opacity="1" />`;
  // 弧线悬停只点亮两端节点，不压暗其余 125 个：
  // 大面积 dim 会让整张图蒙上一层灰雾，反而看不清这条线连的是谁。
  const [a, b] = arcPair(arc);
  for (const node of $$('.node', els.nodes)) {
    const id = node.dataset.id;
    node.classList.toggle('is-related', id === a || id === b);
    node.classList.remove('is-dim');
  }
}

/**
 * 悬停气泡。
 *
 * 内容只在「换了一条弧线」时重建；指针在同一条弧上移动只是改定位，
 * 否则每次 pointermove 都会重新解析 HTML 并触发一次强制回流。
 * 尺寸也做了缓存，避免每帧 getBoundingClientRect 打断渲染管线。
 */
function showArcTooltip(arc, x, y) {
  if (!arc || !els.arcTooltip) return;
  if (state.tooltipArc !== arc) {
    state.tooltipArc = arc;
    const cat = arcCategory(arc);
    const [a, b] = arcPair(arc);
    const rel = arc.relation;
    els.arcTooltip.innerHTML = `
      <div class="at-pair">${escapeHtml(a)}<i>↔</i>${escapeHtml(b)}</div>
      <div class="at-line" style="--c:${cat.color}">
        <span class="at-dot"></span>
        <span class="at-label">${escapeHtml(rel.label || cat.label)}</span>
      </div>
      <div class="at-meta">${escapeHtml(rel.provenance || '整理者注')}${
        rel.curated ? ' · 核心关系' : ''
      }</div>
      <div class="at-hint">点击查看语音原文</div>`;
    els.arcTooltip.hidden = false;
    const rect = els.arcTooltip.getBoundingClientRect();
    state.tooltipSize = { w: rect.width, h: rect.height };
  }
  // 偏移量放大到 22px，避免气泡压住正在高亮的那条弧线本身
  const size = state.tooltipSize || { w: 200, h: 90 };
  const gap = 22;
  let left = x + gap;
  let top = y + gap;
  if (left + size.w > window.innerWidth - 12) left = x - size.w - gap;
  if (top + size.h > window.innerHeight - 12) top = y - size.h - gap;
  els.arcTooltip.style.left = `${Math.max(10, left)}px`;
  els.arcTooltip.style.top = `${Math.max(10, top)}px`;
}

function hideArcTooltip() {
  if (!els.arcTooltip) return;
  els.arcTooltip.hidden = true;
  state.tooltipArc = null;
  state.tooltipSize = null;
}

function clearArcHover() {
  const had = Boolean(state.hoveredArc) || els.canvasWrap.classList.contains('is-arc-hover');
  if (!had) return;
  state.hoveredArc = null;
  hideArcTooltip();
  paintPickedArc(null);
  // 恢复当前聚焦态；若有关系链高亮，也在这里把它重新画回来。
  if (state.hovered || state.selected || state.path) applyFocus();
}

/**
 * 指针命中弧线。坐标系必须与 canvas-wrap 对齐：
 * geometry 的弧线点已按「屏幕 y」存储（见 arcScreenPoints）。
 */
function arcAtPointer(event) {
  if (!state.arcs.length || !state.layout) return null;
  const wrap = els.canvasWrap.getBoundingClientRect();
  const x = event.clientX - wrap.left;
  const y = event.clientY - wrap.top;
  if (x < -20 || y < -20 || x > wrap.width + 20 || y > wrap.height + 20) return null;
  return pickArc(state.arcHitIndex, x, y, 9);
}

/* ------------------------------------------------------------------ */
/* Relation dossier                                                    */
/* ------------------------------------------------------------------ */

/**
 * 按角色对查找关系。
 *
 * 数据里每对角色最多一条边，所以按 (source,target) 的无序对查即可。
 */
const relationByPair = new Map();
for (const relation of relations) {
  relationByPair.set([relation.source, relation.target].sort().join('\u0000'), relation);
}

function relationBetween(a, b) {
  return relationByPair.get([a, b].sort().join('\u0000')) || null;
}

/**
 * 两位角色之间没有直接关系时的说明弹层。
 * 这比什么都不发生要好：用户明确知道「查过了，没有」。
 */
function openNoRelationDialog(a, b) {
  if (!els.relationDialog) return;
  const ca = charMap.get(a);
  const cb = charMap.get(b);
  if (!ca || !cb) return;
  els.relationPair.innerHTML = `
    <img class="rp-face" src="${escapeHtml(ca.avatar)}" alt="" style="--el:${ca.elementColor}" />
    <div class="rp-names">
      <h2 id="relation-dialog-title">${escapeHtml(ca.name)}<i>↔</i>${escapeHtml(cb.name)}</h2>
      <p>暂无直接关系</p>
    </div>
    <img class="rp-face" src="${escapeHtml(cb.avatar)}" alt="" style="--el:${cb.elementColor}" />`;
  els.relationMeta.innerHTML = '';
  els.relationBody.innerHTML = `
    <p class="rd-empty">这两位角色之间没有收录直接关系。可以分别查看他们的档案，或打开「语音提及」层看看更松散的提及网络；也可以沿路过的伙伴，找一条最短的关系链。</p>
    <div class="relation-dialog-actions">
      <button class="primary-btn" type="button" data-path-from="${escapeHtml(ca.name)}" data-path-to="${escapeHtml(cb.name)}">查找两人的关系链</button>
      <button class="ghost-btn small" type="button" data-goto="${escapeHtml(ca.name)}">查看 ${escapeHtml(ca.name)}</button>
      <button class="ghost-btn small" type="button" data-goto="${escapeHtml(cb.name)}">查看 ${escapeHtml(cb.name)}</button>
    </div>`;
  if (!els.relationDialog.open) els.relationDialog.showModal();
}

function openRelationDialog(relation) {
  if (!els.relationDialog || !relation) return;
  const cat = CATEGORY_MAP[relation.category] || CATEGORY_MAP.mention;
  const a = charMap.get(relation.source);
  const b = charMap.get(relation.target);
  if (!a || !b) return;

  els.relationPair.innerHTML = `
    <img class="rp-face" src="${escapeHtml(a.avatar)}" alt="" style="--el:${a.elementColor}" />
    <div class="rp-names">
      <h2 id="relation-dialog-title">${escapeHtml(a.name)}<i>↔</i>${escapeHtml(b.name)}</h2>
      <p>${escapeHtml(relation.label || cat.label)}</p>
    </div>
    <img class="rp-face" src="${escapeHtml(b.avatar)}" alt="" style="--el:${b.elementColor}" />`;

  const source =
    relation.provenanceUrl && relation.provenance
      ? `<a href="${escapeHtml(relation.provenanceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(
          relation.provenance,
        )} ↗</a>`
      : escapeHtml(relation.provenance || '整理者注');

  els.relationMeta.innerHTML = `
    <span class="rd-chip" style="--c:${cat.color}"><span class="dot"></span>${escapeHtml(cat.label)}</span>
    <span class="rd-chip" style="--c:#e7c27d">${relation.curated ? '核心关系' : '语音提及'}</span>
    <span class="rd-src">出处：${source}</span>`;

  const note = stripTags(relation.note || '');
  const quotes = Array.isArray(relation.quotes) ? relation.quotes : [];
  const evidence = stripTags(relation.evidence || '');

  const parts = [];
  if (note) parts.push(`<h3>关系说明</h3><p class="rd-note">${escapeHtml(note)}</p>`);
  if (quotes.length) {
    parts.push('<h3>语音原文</h3>');
    for (const quote of quotes) {
      parts.push(`
        <blockquote class="rd-quote">
          <span class="q-from">${escapeHtml(quote.from || '')} · ${escapeHtml(quote.title || '')}</span>
          <p>${escapeHtml(stripTags(quote.text || ''))}</p>
        </blockquote>`);
    }
  } else if (evidence && evidence !== note) {
    const heading =
      relation.provenance === '角色语音'
        ? '语音原文'
        : relation.provenance === '角色故事'
          ? '角色故事'
          : relation.provenance === '游戏主线'
            ? '主线摘录'
            : '来源摘录';
    parts.push(`<h3>${heading}</h3><blockquote class="rd-quote"><p>${escapeHtml(evidence)}</p></blockquote>`);
  } else if (!note) {
    parts.push('<p class="rd-empty">这条关系来自人工整理，没有对应的语音条目。</p>');
  }

  parts.push(`
    <div class="relation-dialog-actions">
      <button class="primary-btn" type="button" data-goto="${escapeHtml(a.name)}">查看 ${escapeHtml(a.name)}</button>
      <button class="ghost-btn small" type="button" data-goto="${escapeHtml(b.name)}">查看 ${escapeHtml(b.name)}</button>
    </div>`);

  els.relationBody.innerHTML = parts.join('');
  if (!els.relationDialog.open) els.relationDialog.showModal();
}

/* ------------------------------------------------------------------ */
/* Relation path                                                       */
/* ------------------------------------------------------------------ */

/**
 * 在目前开启的关系类型上做无权 BFS。
 * 129 个节点 / 804 条边，数组队列足够快；同层邻居按核心优先、名称排序，结果稳定。
 */
function findShortestPath(from, to) {
  if (!charMap.has(from) || !charMap.has(to)) return null;
  if (from === to) return { from, to, names: [from], relations: [] };
  const previous = new Map([[from, null]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    for (const neighbor of neighborIndex.get(current) || []) {
      if (state.hidden.has(neighbor.relation.category) || previous.has(neighbor.name)) continue;
      previous.set(neighbor.name, { from: current, relation: neighbor.relation });
      if (neighbor.name === to) {
        const names = [to];
        const steps = [];
        let cursor = to;
        while (cursor !== from) {
          const step = previous.get(cursor);
          steps.unshift(step.relation);
          cursor = step.from;
          names.unshift(cursor);
        }
        return { from, to, names, relations: steps };
      }
      queue.push(neighbor.name);
    }
  }
  return null;
}

function commonNeighborsFor(from, to) {
  const neighborsOf = (name) =>
    new Set(
      (neighborIndex.get(name) || [])
        .filter((neighbor) => !state.hidden.has(neighbor.relation.category))
        .map((neighbor) => neighbor.name),
    );
  const a = neighborsOf(from);
  const b = neighborsOf(to);
  return [...a]
    .filter((name) => b.has(name) && name !== from && name !== to)
    .sort((x, y) => (charMap.get(y)?.degree || 0) - (charMap.get(x)?.degree || 0));
}

function renderPathHint() {
  if (!els.pathHint) return;
  if (!state.path) {
    els.pathHint.hidden = true;
    els.pathHint.innerHTML = '';
    return;
  }
  const { names, relations: steps } = state.path;
  els.pathHint.hidden = false;
  els.pathHint.innerHTML = `
    <span class="ph-dot" aria-hidden="true"></span>
    <span class="ph-kicker">关系链</span>
    <span class="ph-chain" title="${escapeHtml(names.join(' → '))}">${names
      .map((name) => escapeHtml(name))
      .join('<i aria-hidden="true">→</i>')}</span>
    <span class="ph-hops">${steps.length} 跳</span>
    ${state.layoutMode === 'linear' ? '<button class="ph-btn" type="button" data-path-circular>环形</button>' : ''}
    <button class="ph-btn" type="button" data-path-reopen>查看</button>
    <button class="ph-btn" type="button" data-path-clear>清除</button>`;
}

function clearPath({ repaint = true, syncUrl = true } = {}) {
  if (!state.path) return;
  state.path = null;
  renderPathHint();
  if (syncUrl) updateUrlState();
  if (repaint) applyFocus();
}

function pathInput(side) {
  return side === 'from' ? els.pathFromInput : els.pathToInput;
}

function pathSuggestEl(side) {
  return side === 'from' ? els.pathFromSuggest : els.pathToSuggest;
}

function hidePathSuggest(side) {
  const input = pathInput(side);
  pathSuggestEl(side).hidden = true;
  input.setAttribute('aria-expanded', 'false');
  input.removeAttribute('aria-activedescendant');
}

function hidePathSuggestions() {
  hidePathSuggest('from');
  hidePathSuggest('to');
}

function renderPathSuggestions(side, query) {
  const input = pathInput(side);
  const suggest = pathSuggestEl(side);
  const other = state.pathPicks[side === 'from' ? 'to' : 'from'];
  const results = searchEntries(query).filter((c) => c.name !== other).slice(0, 8);
  state.pathSuggest[side] = { names: results.map((c) => c.name), active: 0 };
  suggest.innerHTML = results.length
    ? results
        .map(
          (c, i) => `<button class="path-suggestion${i === 0 ? ' is-active' : ''}" type="button" role="option"
        id="path-${side}-opt-${i}" aria-selected="${i === 0}" data-name="${escapeHtml(c.name)}">
        <img src="${escapeHtml(c.avatar)}" alt="" loading="lazy" />
        <span class="ps-name">${escapeHtml(c.name)}</span>
        <span class="ps-meta">${escapeHtml(c.nation)} · ${c.degree} 条</span>
      </button>`,
        )
        .join('')
    : '<div class="path-suggest-empty">没有找到匹配的角色</div>';
  suggest.hidden = false;
  input.setAttribute('aria-expanded', 'true');
  if (results.length) input.setAttribute('aria-activedescendant', `path-${side}-opt-0`);
  else input.removeAttribute('aria-activedescendant');
}

function movePathSuggestion(side, delta) {
  const data = state.pathSuggest[side];
  if (!data?.names.length) return;
  data.active = (data.active + delta + data.names.length) % data.names.length;
  const suggest = pathSuggestEl(side);
  $$('.path-suggestion', suggest).forEach((el, i) => {
    const on = i === data.active;
    el.classList.toggle('is-active', on);
    el.setAttribute('aria-selected', String(on));
  });
  pathInput(side).setAttribute('aria-activedescendant', `path-${side}-opt-${data.active}`);
  $$('.path-suggestion', suggest)[data.active]?.scrollIntoView({ block: 'nearest' });
}

function renderPathRange() {
  const active = relations.filter((relation) => !state.hidden.has(relation.category)).length;
  const leavesScope = Boolean(state.theme) || state.nation !== '全部';
  els.pathRange.textContent = `搜索范围：${leavesScope ? '全图（会退出当前主题/地区）' : '当前视图'} · 当前开启 ${active} 条关系${
    state.hidden.has('mention') ? '' : '（含语音提及）'
  }`;
}

function renderPathMessage(message) {
  els.pathResult.innerHTML = `<div class="path-empty"><p>${escapeHtml(message)}</p></div>`;
}

function renderPathResult(result) {
  if (!result) {
    els.pathResult.innerHTML =
      '<p class="path-placeholder">选好两位角色后，就能看到一条最短的关系链。</p>';
    return;
  }
  const parts = [];
  result.names.forEach((name, index) => {
    const char = charMap.get(name);
    if (!char) return;
    parts.push(`<button class="path-person" type="button" data-path-goto="${escapeHtml(name)}"
      title="查看 ${escapeHtml(name)} 的档案"><img src="${escapeHtml(char.avatar)}" alt=""
      style="--el:${char.elementColor}" /><span>${escapeHtml(name)}</span></button>`);
    if (index < result.relations.length) {
      const relation = result.relations[index];
      const cat = CATEGORY_MAP[relation.category] || CATEGORY_MAP.mention;
      parts.push(`<button class="path-edge" type="button" data-path-edge="${escapeHtml(relation.id)}"
        style="--c:${cat.color}" title="查看这条关系的出处">
        <span class="pe-label">${escapeHtml(relation.label || cat.label)}</span><span class="pe-arrow" aria-hidden="true">→</span>
      </button>`);
    }
  });
  const common = commonNeighborsFor(result.from, result.to).slice(0, 6);
  els.pathResult.innerHTML = `
    <div class="path-summary">
      <span class="path-summary-label">最短关系链</span>
      <strong>${result.relations.length} 跳</strong>
      <span class="path-summary-pair">${escapeHtml(result.from)} → ${escapeHtml(result.to)}</span>
    </div>
    <div class="path-trail" aria-label="${escapeHtml(result.names.join(' → '))}">${parts.join('')}</div>
    ${
      common.length
        ? `<div class="path-common"><span class="pc-label">两人共同认识</span>${common
            .map(
              (name) =>
                `<button class="path-common-name" type="button" data-path-goto="${escapeHtml(name)}">${escapeHtml(name)}</button>`,
            )
            .join('')}</div>`
        : ''
    }
    <div class="path-result-actions">
      <button class="primary-btn" type="button" data-path-close>在图上查看</button>
      <button class="ghost-btn small" type="button" data-path-reset>换一组</button>
      ${
        state.layoutMode === 'linear'
          ? '<button class="ghost-btn small" type="button" data-path-circular>切到环形看全链</button>'
          : ''
      }
    </div>`;
}

function openPathDialog({ from = state.path?.from ?? null, to = state.path?.to ?? null } = {}) {
  if (!els.pathDialog) return;
  const currentMatches =
    state.path && state.path.from === from && state.path.to === to;
  if (!currentMatches && state.path) clearPath();
  state.pathPicks = { from: charMap.has(from) ? from : null, to: charMap.has(to) ? to : null };
  els.pathFromInput.value = state.pathPicks.from || '';
  els.pathToInput.value = state.pathPicks.to || '';
  hidePathSuggestions();
  renderPathRange();
  if (currentMatches) renderPathResult(state.path);
  else renderPathResult(null);
  if (!els.pathDialog.open) els.pathDialog.showModal();
  requestAnimationFrame(() => {
    if (!state.pathPicks.from) els.pathFromInput.focus();
    else if (!state.pathPicks.to) els.pathToInput.focus();
    else els.pathSearch.focus();
  });
}

function choosePathPick(side, name) {
  if (!charMap.has(name)) return;
  state.pathPicks[side] = name;
  pathInput(side).value = name;
  hidePathSuggest(side);
  if (state.path && (state.path.from !== state.pathPicks.from || state.path.to !== state.pathPicks.to)) {
    clearPath();
  }
  if (state.pathPicks.from && state.pathPicks.to) {
    runPathSearch();
    return;
  }
  renderPathResult(null);
  const otherSide = side === 'from' ? 'to' : 'from';
  requestAnimationFrame(() => {
    const otherInput = pathInput(otherSide);
    otherInput.focus();
    renderPathSuggestions(otherSide, '');
  });
}

function resetPathPicks({ focus = true } = {}) {
  state.pathPicks = { from: null, to: null };
  els.pathFromInput.value = '';
  els.pathToInput.value = '';
  hidePathSuggestions();
  clearPath();
  renderPathResult(null);
  if (focus) els.pathFromInput.focus();
}

async function runPathSearch() {
  const from = state.pathPicks.from;
  const to = state.pathPicks.to;
  if (!from || !to) {
    clearPath();
    renderPathMessage('请先选择两位角色（可以输入名字或别名，再点候选）。');
    (!from ? els.pathFromInput : els.pathToInput).focus();
    return null;
  }
  if (from === to) {
    clearPath();
    renderPathMessage('起点和终点是同一位角色，请换一位。');
    return null;
  }
  const result = findShortestPath(from, to);
  if (!result) {
    clearPath();
    els.pathResult.innerHTML = `<div class="path-empty">
      <p>在当前开启的关系类型下，暂时找不到两人的连线。</p>
      <button class="ghost-btn small" type="button" data-path-retry>恢复核心关系再查</button>
    </div>`;
    return null;
  }

  state.path = { from: result.from, to: result.to, names: result.names, relations: result.relations };
  renderPathHint();
  renderPathResult(result);

  const hadScope = Boolean(state.theme) || state.nation !== '全部';
  if (state.theme) {
    state.theme = null;
    updateThemeUI();
  }
  state.nation = '全部';
  state.selected = null;
  state.expandedMentions = null;
  state.hovered = null;
  cancelCompare();
  hideTooltip();
  clearArcHover();
  renderPanel();
  updateNationTabs();
  refreshLegendCounts();
  updateStageTitle();
  updateBackToChart();
  updateUrlState({ push: true });
  if (hadScope) await requestRender({ preserveScroll: false, resetScroll: true });
  else applyFocus();
  if (state.layoutMode === 'linear') {
    requestAnimationFrame(() => scrollPathIntoView(hadScope ? 'auto' : 'smooth'));
  }
  return result;
}

/* ------------------------------------------------------------------ */
/* Focus / highlight                                                   */
/* ------------------------------------------------------------------ */

function applyFocus() {
  const focusId = state.hovered || state.selected;
  const nodes = $$('.node', els.nodes);
  els.canvasWrap.classList.toggle('is-hovering', Boolean(state.hovered));
  if (!focusId) {
    els.canvasWrap.classList.remove('is-focusing');
    for (const node of nodes) {
      node.classList.remove('is-dim', 'is-related', 'is-focused', 'is-path', 'is-path-end');
    }
    els.highlight.innerHTML = '';
    if (state.path) {
      const pathNames = new Set(state.path.names);
      const endpoints = new Set([state.path.from, state.path.to]);
      for (const node of nodes) {
        const id = node.dataset.id;
        node.classList.toggle('is-path', pathNames.has(id));
        node.classList.toggle('is-path-end', endpoints.has(id));
        node.classList.toggle('is-dim', !pathNames.has(id));
      }
      const relIds = new Set(state.path.relations.map((relation) => relation.id));
      els.canvasWrap.classList.add('is-path-mode');
      els.highlight.innerHTML = state.arcs
        .filter((arc) => relIds.has(arc.relation.id))
        .map((arc) => {
          const cat = arcCategory(arc);
          const d = arcToPath(arc, state.layout.height);
          return (
            `<path class="is-path-glow" d="${d}" stroke="${cat.color}" stroke-width="11" opacity="0.14" />` +
            `<path class="is-path-halo" d="${d}" stroke="${cat.color}" stroke-width="4.5" opacity="0.52" />` +
            `<path class="is-path-line" d="${d}" stroke="#fff" stroke-width="2.2" opacity="0.9" />` +
            `<path class="is-path-core" d="${d}" stroke="${cat.color}" stroke-width="1.2" opacity="1" />`
          );
        })
        .join('');
    } else {
      els.canvasWrap.classList.remove('is-path-mode');
    }
    return;
  }
  els.canvasWrap.classList.remove('is-path-mode');
  const item = state.nodeIndex.get(focusId);
  if (!item) {
    for (const node of nodes) node.classList.remove('is-path', 'is-path-end');
    return;
  }
  const related = new Set([focusId]);
  const focusArcs = [];
  for (const arc of state.arcs) {
    if (arc.relation.source === focusId || arc.relation.target === focusId) {
      related.add(arc.relation.source);
      related.add(arc.relation.target);
      focusArcs.push(arc);
    }
  }
  els.canvasWrap.classList.add('is-focusing');
  for (const node of nodes) {
    const id = node.dataset.id;
    node.classList.remove('is-path', 'is-path-end');
    node.classList.toggle('is-focused', id === focusId);
    node.classList.toggle('is-related', id !== focusId && related.has(id));
    node.classList.toggle('is-dim', !related.has(id));
  }
  els.highlight.innerHTML = focusArcs
    .map((arc) => {
      const cat = CATEGORY_MAP[arc.relation.category] || CATEGORY_MAP.mention;
      return `<path d="${arcToPath(arc, state.layout.height)}" stroke="${cat.color}"
        stroke-width="${arc.relation.category === 'mention' ? 1.6 : 2.9}" opacity="${
          arc.relation.category === 'mention' ? 0.7 : 0.98
        }" />`;
    })
    .join('');
}

/**
 * Roving tabindex。
 *
 * 127 个节点若都参与 Tab 序列，用户要按 159 次才能走完一页。
 * 这里只让「当前焦点节点」保留 tabindex=0，其余设为 -1，
 * 进入图谱后改用方向键在节点间移动，Tab 依然能一键跳出。
 */
function syncRovingTabStop(name = null) {
  const nodes = $$('.node', els.nodes);
  if (!nodes.length) return;
  const active = name || state.selected || state.hovered;
  let target = nodes.find((n) => n.dataset.id === active);
  // 没有选中时，取关系最多的那个节点作为入口（通常是旅行者）。
  if (!target) {
    target = nodes.reduce((best, n) => {
      const d = charMap.get(n.dataset.id)?.degree || 0;
      const bd = best ? charMap.get(best.dataset.id)?.degree || 0 : -1;
      return d > bd ? n : best;
    }, null);
  }
  for (const n of nodes) n.tabIndex = n === target ? 0 : -1;
}

/**
 * 方向键在节点间移动。
 *
 * 环形布局按角度环绕，线性布局按 x 轴前后跳；
 * 只处理方向键，其余按键交还给浏览器，避免和页面滚动冲突。
 */
function moveNodeFocus(fromNode, key) {
  const nodes = $$('.node', els.nodes);
  if (!nodes.length) return;
  const i = nodes.indexOf(fromNode);
  if (i < 0) return;

  if (state.layoutMode !== 'circular') {
    const delta = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0;
    if (!delta) return;
    const next = nodes[Math.max(0, Math.min(nodes.length - 1, i + delta))];
    next.focus();
    return;
  }

  // 环形：按极角排序，方向键在圆周上前后移动。
  const cx = state.layout.center?.x ?? state.layout.width / 2;
  const cy = state.layout.center?.y ?? state.layout.height / 2;
  const angleOf = (n) => {
    const item = state.nodeIndex.get(n.dataset.id);
    return item ? Math.atan2(item.y - cy, item.x - cx) : 0;
  };
  const ordered = nodes
    .filter((n) => !state.nodeIndex.get(n.dataset.id)?.center)
    .sort((a, b) => angleOf(a) - angleOf(b));
  const j = ordered.indexOf(fromNode);
  if (j < 0) {
    // 圆心节点：方向键跳到环上第一个节点。
    ordered[0]?.focus();
    return;
  }
  const delta = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : -1;
  ordered[(j + delta + ordered.length) % ordered.length].focus();
}

function isMobileLayout() {
  return window.matchMedia('(max-width: 900px)').matches;
}

function defaultLayoutMode() {
  // 手机竖屏下 129 人的环形图不可读；默认用可横向滚动的线性图，用户仍可手动切回环形。
  return window.matchMedia('(max-width: 640px)').matches ? 'linear' : 'circular';
}

/**
 * 移动端选完角色后整页滚到面板、图完全离开屏幕，
 * 需要给一条明确的回图路径，而不是让用户手动上滑 749px。
 */
/**
 * 对照模式提示。
 *
 * 进入后顶部显示「正在查找 X 与谁的关系」，并给一个取消入口，
 * 避免用户点了按钮后不知道接下来该做什么。
 */
function updateCompareHint() {
  const el = $('#compare-hint');
  if (!el) return;
  if (!state.compareFrom) {
    el.hidden = true;
    el.innerHTML = '';
    return;
  }
  el.hidden = false;
  el.innerHTML = `<span class="ch-dot"></span>正在查找 <strong>${escapeHtml(
    state.compareFrom,
  )}</strong> 与谁的关系 · 点击另一位角色<button class="ch-cancel" type="button" data-cancel-compare>取消</button>`;
}

function enterCompareMode(from) {
  if (state.path) clearPath();
  state.compareFrom = from;
  els.canvasWrap.classList.add('is-compare');
  updateCompareHint();
  if (isMobileLayout()) {
    requestAnimationFrame(() => els.viewport.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  }
}

function updateBackToChart() {
  if (!els.backToChart) return;
  const shouldShow = isMobileLayout() && Boolean(state.selected) && window.scrollY > 120;
  els.backToChart.hidden = !shouldShow;
}

function revealPanelOnMobile() {
  if (!isMobileLayout()) return;
  setTimeout(() => {
    els.panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    updateBackToChart();
  }, 120);
}

function scrollToCharacter(name, behavior = 'smooth') {
  if (state.layoutMode === 'circular') return;
  const item = state.nodeIndex.get(name);
  if (!item) return;
  const left = item.x - els.viewport.clientWidth / 2 + item.size / 2;
  els.viewport.scrollTo({ left: Math.max(0, left), behavior });
}

/**
 * 线性模式下查找关系链后，把视口移到路径的中段（跨度太大时以起点为锚），
 * 否则默认停在最左端时，整条高亮路径可能完全在屏幕之外。
 */
function scrollPathIntoView(behavior = 'smooth') {
  if (state.layoutMode !== 'linear' || !state.path) return;
  const items = state.path.names.map((name) => state.nodeIndex.get(name)).filter(Boolean);
  if (!items.length) return;
  const minX = Math.min(...items.map((item) => item.x));
  const maxX = Math.max(...items.map((item) => item.x));
  const viewportWidth = els.viewport.clientWidth;
  const startItem = state.nodeIndex.get(state.path.from);
  const target =
    maxX - minX > viewportWidth * 0.8
      ? (startItem?.x ?? minX) - 90
      : (minX + maxX) / 2 - viewportWidth / 2;
  els.viewport.scrollTo({ left: Math.max(0, target), behavior });
}

async function switchPathToCircular() {
  if (state.layoutMode === 'circular') return;
  state.layoutMode = 'circular';
  updateLayoutToggle();
  renderPathHint();
  updateUrlState();
  if (els.pathDialog?.open) els.pathDialog.close();
  await requestRender({ preserveScroll: false, resetScroll: true });
}

/* ------------------------------------------------------------------ */
/* Panel                                                               */
/* ------------------------------------------------------------------ */

/**
 * 面板是否显示语音提及层。
 *
 * 三态：null = 跟随顶部全局开关；true/false = 用户在本面板里显式展开/折叠。
 * 只用布尔值无法区分「用户主动折叠」和「默认未展开」，
 * 会导致全局开启后面板仍然提示「展开 +」。
 */
function showMentionsNow() {
  if (state.expandedMentions === null) return !state.hidden.has('mention');
  return state.expandedMentions === true;
}

function relationRowsFor(name) {
  const list = relationByChar.get(name) || [];
  return [...list].sort((a, b) => {
    const order = { family: 0, mentor: 1, friend: 2, rival: 3, colleague: 4, bond: 5, mention: 6 };
    return (order[a.category] ?? 9) - (order[b.category] ?? 9) || b.weight - a.weight;
  });
}

function relationItemHtml(relation, currentName) {
  const otherName = relation.source === currentName ? relation.target : relation.source;
  const other = charMap.get(otherName);
  if (!other) return '';
  const cat = CATEGORY_MAP[relation.category] || CATEGORY_MAP.mention;
  const detail = relation.note || relation.evidence || '';
  const note = stripTags(detail).slice(0, 150);
  const source =
    relation.provenanceUrl && relation.provenance && relation.provenance !== '整理者注'
      ? `<a href="${relation.provenanceUrl}" target="_blank" rel="noopener noreferrer">${escapeHtml(
          relation.provenance,
        )}</a>`
      : escapeHtml(relation.provenance || '整理者注');
  const moreId = relation.id || `${relation.source}__${relation.target}`;
  const hasDetail = Boolean(relation.note || relation.evidence || (relation.quotes || []).length);
  return `<div class="relation-row">
    <button class="relation-item" type="button" data-target="${escapeHtml(otherName)}"
      data-focus-key="relation:${escapeHtml(otherName)}"
      aria-label="查看角色 ${escapeHtml(otherName)}">
      <img src="${escapeHtml(other.avatar)}" alt="" loading="lazy" />
      <span class="relation-main">
        <span class="relation-line">
          <strong>${escapeHtml(otherName)}</strong>
          <span class="relation-label" style="--c:${cat.color}">${escapeHtml(relation.label || cat.label)}</span>
        </span>
        ${note ? `<span class="relation-note">${escapeHtml(note)}</span>` : ''}
        <span class="relation-src">${source}</span>
      </span>
    </button>
    ${
      hasDetail
        ? `<button class="relation-more" type="button" data-arc="${escapeHtml(moreId)}"
      data-focus-key="relation-detail:${escapeHtml(otherName)}"
      aria-label="查看 ${escapeHtml(currentName)} 与 ${escapeHtml(otherName)} 的关系详情"
      title="关系详情">
      <span aria-hidden="true">❝</span>
    </button>`
        : ''
    }
  </div>`;
}

const GROUP_PREVIEW = 4;

function renderPanel() {
  const activeElement = document.activeElement;
  const hadPanelFocus = els.panelInner.contains(activeElement);
  const focusKey = hadPanelFocus ? activeElement.dataset.focusKey || null : null;
  if (!state.selected) {
    const theme = state.theme ? THEME_MAP[state.theme] : null;
    const hubs = [...scopedCharacters()].sort((a, b) => b.degree - a.degree).slice(0, 7);
    const intro = theme
      ? `${escapeHtml(theme.description)} 点击任意头像查看档案；悬停可以点亮与 Ta 相连的弧线。`
      : state.layoutMode === 'circular'
        ? '圆心是旅行者三人组（空 / 荧 / 派蒙），外圈依次是蒙德、璃月 / 稻妻、须弥—至冬。点击任意头像查看档案；悬停可以点亮与 Ta 相连的弧线。'
        : '当前为线性弧长连接图：横向滚动可沿地区与实装时间探索。点击任意头像查看档案；悬停可以点亮与 Ta 相连的弧线。';
    els.panelInner.innerHTML = `
      <div class="panel-empty">
        <div class="panel-eyebrow">RELATION DOSSIER<span class="line"></span></div>
        <div class="panel-illustration">
          <span class="sigil">✦</span>
          <span class="caption">THE STARS REMEMBER EVERY BOND</span>
        </div>
        <h2>${theme ? escapeHtml(theme.name) : '从一位角色开始'}</h2>
        <p>${intro}${theme ? '' : ' 打开「语音提及」可以看到更完整的提及网络。'}</p>
        <div class="panel-hubs">
          <h3><span>关系最密集的角色</span><span>CONNECTIONS</span></h3>
          ${hubs
            .map(
              (c) => `<button class="hub-row" type="button" data-target="${escapeHtml(c.name)}">
                <img src="${escapeHtml(c.avatar)}" alt="" loading="lazy" />
                <span class="hub-name">${escapeHtml(c.name)}</span>
                <span class="hub-degree">${c.degree} 条</span>
              </button>`,
            )
            .join('')}
        </div>
      </div>`;
    return;
  }

  const char = charMap.get(state.selected);
  if (!char) return;
  const allRelations = relationRowsFor(char.name);
  const groups = [];
  for (const cat of CATEGORIES) {
    const rows = allRelations.filter((r) => r.category === cat.id);
    if (rows.length) groups.push({ cat, rows });
  }
  const mentionGroup = groups.find((g) => g.cat.id === 'mention');
  const visibleGroups = groups.filter((g) => g.cat.id !== 'mention' && !state.hidden.has(g.cat.id));
  // 顶部开关已经打开「语音提及」时，面板默认就展开，不需要用户再点一次。
  const mentionOn = !state.hidden.has('mention');
  const showMentions = showMentionsNow();
  if (mentionGroup && showMentions) visibleGroups.push(mentionGroup);
  // 头部徽章必须反映「此刻真正列出的条数」，否则会出现「26 条关系」但只看到 9 条。
  const visibleCount = visibleGroups.reduce((n, g) => n + g.rows.length, 0);
  const hiddenCoreCount = groups
    .filter((g) => g.cat.id !== 'mention' && state.hidden.has(g.cat.id))
    .reduce((sum, g) => sum + g.rows.length, 0);
  const collapsedMentionCount = mentionGroup && !showMentions ? mentionGroup.rows.length : 0;
  const countTitle =
    visibleCount === allRelations.length
      ? `共 ${allRelations.length} 条关系`
      : `共 ${allRelations.length} 条关系，当前筛选下 ${visibleCount} 条${
          hiddenCoreCount ? `；${hiddenCoreCount} 条因关系类型筛选被隐藏` : ''
        }${collapsedMentionCount ? `；${collapsedMentionCount} 条语音提及折叠中` : ''}`;

  els.panelInner.innerHTML = `
    <div class="panel-profile" style="--el:${char.elementColor}">
      <button class="panel-close" type="button" data-close-selection data-focus-key="panel-close" aria-label="取消选择" title="取消选择">×</button>
      <div class="profile-avatar"><img src="${escapeHtml(char.avatar)}" alt="${escapeHtml(char.name)}" /></div>
      <div class="profile-copy">
        <p class="profile-title">${escapeHtml(char.title || '提瓦特角色')}</p>
        <h2 tabindex="-1" data-panel-heading>${escapeHtml(char.name)}</h2>
        <p class="profile-sub">${escapeHtml(char.en)} · ${escapeHtml(char.nation)}</p>
      </div>
    </div>
    <div class="profile-tags" style="--el:${char.elementColor}">
      <span class="tag element">${escapeHtml(char.element)}</span>
      ${char.rarity ? `<span class="tag rarity">${'★'.repeat(char.rarity)}</span>` : ''}
      <span class="tag">${escapeHtml(char.weapon)}</span>
      <span class="tag" title="${countTitle}">${
          visibleCount === allRelations.length
            ? `${allRelations.length} 条关系`
            : `${visibleCount} / ${allRelations.length} 条关系`
        }</span>
    </div>
    <p class="profile-desc">${escapeHtml(char.description)}</p>
    <div class="profile-grid">
      <div><span>生日</span><strong>${char.birthday ? `${char.birthday[0]}月${char.birthday[1]}日` : '—'}</strong></div>
      <div><span>阵营</span><strong>${escapeHtml(char.faction || '—')}</strong></div>
      <div><span>命座</span><strong>${escapeHtml(char.constellation || '—')}</strong></div>
      <div><span>CV</span><strong>${escapeHtml(char.cv || '—')}</strong></div>
    </div>
    <div class="source-links">
      ${char.sources.map((s) => `<a href="${s.url}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.label)} ↗</a>`).join('')}
    </div>
    <button class="panel-compare" type="button" data-compare-with="${escapeHtml(char.name)}" data-focus-key="compare">
      <span aria-hidden="true">⇄</span> 查看与另一位角色的关系
    </button>
    <button class="panel-path" type="button" data-find-path="${escapeHtml(char.name)}" data-focus-key="path">
      <span aria-hidden="true">⇢</span> 查找 TA 的关系链
    </button>
    ${
      visibleGroups.length
        ? visibleGroups
            .map(({ cat, rows }) => {
              const collapsible = cat.id !== 'mention' && rows.length > GROUP_PREVIEW;
              const expanded = !collapsible || state.expandedCategories.has(cat.id);
              const shownRows = expanded ? rows : rows.slice(0, GROUP_PREVIEW);
              return `
        <div class="relation-section">
          <div class="relation-head" style="--c:${cat.color}">
            <span class="dot"></span>${cat.label}<span class="n">${rows.length}</span><span class="rule"></span>
          </div>
          ${shownRows.map((r) => relationItemHtml(r, char.name)).join('')}
          ${
            collapsible
              ? `<button class="relation-expand" type="button" data-expand-cat="${cat.id}"
            data-focus-key="expand:${cat.id}" aria-expanded="${expanded}">
            ${expanded ? '收起' : `展开其余 ${rows.length - GROUP_PREVIEW} 条`}
            <span aria-hidden="true">${expanded ? '−' : '+'}</span></button>`
              : ''
          }
        </div>`;
            })
            .join('')
        : `<div class="empty-relations">当前筛选下没有可展示的关系。打开更多关系类型，或在「全部」视图中查看跨地区联系。</div>`
    }
    ${
      mentionGroup && !showMentions
        ? `<button class="mentions-toggle" type="button" data-mention-toggle data-focus-key="mention-toggle" aria-expanded="false">
            <span>还有 ${mentionGroup.rows.length} 条语音提及</span><span>展开 +</span>
          </button>`
        : ''
    }
    ${
      mentionGroup && showMentions
        ? `<button class="mentions-toggle" type="button" data-mention-toggle data-focus-key="mention-toggle" aria-expanded="true">
            <span>收起 ${mentionGroup.rows.length} 条语音提及</span><span>收起 −</span>
          </button>`
        : ''
    }
    ${
      mentionGroup && !mentionOn
        ? `<p class="mentions-hint">顶部「语音提及」开关可让全图同时显示这一层。</p>`
        : ''
    }
    <button class="panel-clear" type="button" data-close-selection data-focus-key="clear">
      <span>×</span> 取消选择
    </button>
  `;
  if (hadPanelFocus) {
    const restored = focusKey
      ? $$('[data-focus-key]', els.panelInner).find((node) => node.dataset.focusKey === focusKey)
      : null;
    if (restored) restored.focus({ preventScroll: true });
    else focusPanelHeading();
  }
}

/* ------------------------------------------------------------------ */
/* Search                                                              */
/* ------------------------------------------------------------------ */

/**
 * 搜索打分。
 *
 * 除了名字/英文名/别名，也匹配称号、地区、阵营、CV、命座。
 * 这样输入「璃月」「尘世闲游」「彭博」都能直接命中，而不是只能靠角色名。
 *
 * 分档保证精确名字永远排在群体字段之前：
 *   0–2  名字 / 英文名 / 别名
 *   3–5  称号 / 命座 / CV
 *   6–8  地区 / 阵营（群体字段，会一次命中很多人）
 */
const SEARCH_TIERS = [
  { bonus: 0, fields: ['name', 'en'] },
  { bonus: 3, fields: ['title', 'constellation', 'cv'] },
  { bonus: 6, fields: ['nation', 'faction'] },
];

function searchScore(char, q) {
  let best = 99;
  const consider = (value, bonus) => {
    if (!value) return;
    const n = String(value).toLowerCase();
    if (n === q) best = Math.min(best, bonus);
    else if (n.startsWith(q)) best = Math.min(best, bonus + 1);
    else if (n.includes(q)) best = Math.min(best, bonus + 2);
  };
  for (const tier of SEARCH_TIERS) {
    for (const field of tier.fields) consider(char[field], tier.bonus);
  }
  for (const alias of ALIASES[char.name] || []) consider(alias, 0);
  return best;
}

function searchEntries(query) {
  const q = query.trim().toLowerCase();
  const scored = [];
  for (const char of characters) {
    const score = q === '' ? 10 - Math.min(8, char.degree / 5) : searchScore(char, q);
    if (score < 99) scored.push({ char, score });
  }
  return scored.sort((a, b) => a.score - b.score || b.char.degree - a.char.degree).slice(0, 9).map((x) => x.char);
}

function renderSearch(query = '') {
  state.searchResults = searchEntries(query);
  state.searchIndex = 0;
  if (!state.searchResults.length) {
    els.searchResults.innerHTML = `<div class="search-empty">没有找到匹配的角色</div>`;
    syncSearchActiveDescendant();
    if (els.searchStatus) els.searchStatus.textContent = '没有找到匹配的角色';
    return;
  }
  if (els.searchStatus) els.searchStatus.textContent = `找到 ${state.searchResults.length} 位匹配角色`;
  els.searchResults.innerHTML = state.searchResults
    .map(
      (c, i) => `<button class="search-result${i === 0 ? ' is-active' : ''}" type="button" tabindex="-1"
        role="option" id="search-opt-${i}" aria-selected="${i === 0}" data-id="${escapeHtml(c.name)}">
        <img src="${escapeHtml(c.avatar)}" alt="" loading="lazy" />
        <span class="sr-name">${escapeHtml(c.name)}</span>
        <span class="sr-meta">${escapeHtml(c.nation)} · ${c.degree} 条</span>
      </button>`,
    )
    .join('');
  syncSearchActiveDescendant();
}

/**
 * 把当前高亮的搜索结果挂到 combobox 的 aria-activedescendant 上，
 * 屏幕阅读器才会在方向键移动时朗读对应选项。
 */
function syncSearchActiveDescendant() {
  const input = els.searchInput;
  if (!input) return;
  if (!state.searchResults.length) {
    input.removeAttribute('aria-activedescendant');
    return;
  }
  input.setAttribute('aria-activedescendant', `search-opt-${state.searchIndex}`);
}

function openSearch() {
  els.searchPopover.hidden = false;
  els.searchInput.value = '';
  renderSearch('');
  requestAnimationFrame(() => els.searchInput.focus());
}

function closeSearch({ restoreFocus = false } = {}) {
  els.searchPopover.hidden = true;
  els.searchInput.blur();
  if (restoreFocus) els.searchTrigger.focus();
}

function moveSearch(delta) {
  if (!state.searchResults.length) return;
  state.searchIndex = (state.searchIndex + delta + state.searchResults.length) % state.searchResults.length;
  $$('.search-result', els.searchResults).forEach((row, i) => {
    const on = i === state.searchIndex;
    row.classList.toggle('is-active', on);
    row.setAttribute('aria-selected', String(on));
  });
  syncSearchActiveDescendant();
  const active = $$('.search-result', els.searchResults)[state.searchIndex];
  active?.scrollIntoView({ block: 'nearest' });
}

async function chooseSearchResult(name) {
  closeSearch();
  await selectCharacter(name);
  revealPanelOnMobile();
  focusPanelHeading();
}

/* ------------------------------------------------------------------ */
/* Selection                                                           */
/* ------------------------------------------------------------------ */

async function selectCharacter(name, { scroll = true, updateUrl = true, resetPanelScroll = true } = {}) {
  const char = charMap.get(name);
  if (!char) return;

  // 对照模式：已选定第一位角色，现在点到的第二位直接打开两人的关系档案。
  if (state.compareFrom) {
    const from = state.compareFrom;
    cancelCompare();
    if (from === name) return;
    const relation = relationBetween(from, name);
    if (relation) openRelationDialog(relation);
    else openNoRelationDialog(from, name);
    return;
  }

  const needThemeExit = Boolean(state.theme) && !inScope(name);
  const needNationSwitch = !state.theme && state.nation !== '全部' && char.nation !== state.nation;
  const changed = state.selected !== name;
  state.selected = name;
  state.expandedMentions = null;
  state.expandedCategories = new Set();
  state.hovered = null;
  clearArcHover();
  renderPanel();
  // 面板重建后 scrollTop 会被夹到新内容的 max，
  // 用户从长面板跳到短面板时会落在「取消选择」附近，看不到新角色的头部。
  if (changed && resetPanelScroll) els.panel.scrollTop = 0;
  if (needThemeExit) {
    state.theme = null;
    state.nation = '全部';
    updateThemeUI();
    updateNationTabs();
    refreshLegendCounts();
    updateStageTitle();
    await requestRender({ preserveScroll: false, scrollTo: scroll ? name : null });
  } else if (needNationSwitch) {
    state.nation = '全部';
    updateNationTabs();
    refreshLegendCounts();
    updateStageTitle();
    await requestRender({ preserveScroll: false, scrollTo: scroll ? name : null });
  } else {
    applyFocus();
    if (scroll) scrollToCharacter(name);
  }
  updateBackToChart();
  if (updateUrl) updateUrlState({ push: changed });
}

function clearSelection({ history = true } = {}) {
  const previous = state.selected;
  cancelCompare();
  state.selected = null;
  state.expandedMentions = null;
  state.expandedCategories = new Set();
  state.hovered = null;
  hideTooltip();
  clearArcHover();
  renderPanel();
  applyFocus();
  if (history) updateUrlState();
  if (previous && document.activeElement === document.body) focusNodeByName(previous);
}

/**
 * 把当前可分享的状态写进 URL。
 *
 * layout / hide 也要写：用户分享「线性 + 只看师徒」的视图时，
 * 对方打开应当看到同一张图，而不是默认的环形全量图。
 */
function currentUrl() {
  const url = new URL(window.location.href);
  if (state.selected) url.searchParams.set('char', state.selected);
  else url.searchParams.delete('char');
  if (state.theme) url.searchParams.set('theme', state.theme);
  else url.searchParams.delete('theme');
  if (!state.theme && state.nation !== '全部') url.searchParams.set('nation', state.nation);
  else url.searchParams.delete('nation');
  if (state.layoutMode !== 'circular') url.searchParams.set('layout', state.layoutMode);
  else url.searchParams.delete('layout');
  // 默认隐藏「语音提及」。只有偏离该默认值时才写 show，
  // 这样「三个都关掉」和「七个全开」都能被准确还原。
  const shown = CATEGORIES.map((c) => c.id).filter((id) => !state.hidden.has(id));
  const isDefault = state.hidden.size === 1 && state.hidden.has('mention');
  if (isDefault) url.searchParams.delete('show');
  else url.searchParams.set('show', shown.join(','));
  if (state.path?.from && state.path?.to) {
    url.searchParams.set('path', `${state.path.from},${state.path.to}`);
  } else {
    url.searchParams.delete('path');
  }
  return url;
}

/**
 * @param {boolean} push true 时写入一条历史记录，让浏览器后退能回到上一个角色/筛选。
 */
function updateUrlState({ push = false } = {}) {
  const url = currentUrl();
  if (url.href === window.location.href) return;
  if (push) history.pushState({ atlas: true }, '', url);
  else history.replaceState({ atlas: true }, '', url);
}

function readStateFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const theme = params.get('theme');
  const hasTheme = Boolean(theme && THEME_MAP[theme]);
  if (hasTheme) {
    state.theme = theme;
    state.nation = '全部';
  }
  const nation = params.get('nation');
  if (!hasTheme && nation && NATION_ORDER.includes(nation)) state.nation = nation;

  const layout = params.get('layout');
  if (layout === 'linear' || layout === 'circular') state.layoutMode = layout;

  const show = params.get('show');
  if (show !== null) {
    const raw = show.split(',').map((s) => s.trim()).filter(Boolean);
    const known = new Set(CATEGORIES.map((c) => c.id));
    const ids = raw.filter((id) => known.has(id));
    if (!raw.length) state.hidden = new Set(known);
    else if (ids.length) state.hidden = new Set([...known].filter((id) => !ids.includes(id)));
  }

  const char = params.get('char');
  if (char && charMap.has(char)) {
    state.selected = char;
    if (state.theme && !THEME_MEMBER_SETS[state.theme].has(char)) {
      state.theme = null;
      state.nation = '全部';
    } else if (!state.theme && nation && charMap.get(char).nation !== nation) {
      state.nation = '全部';
    }
  }

  const pathParam = params.get('path');
  if (pathParam) {
    const [from, to] = pathParam.split(',').map((s) => s.trim());
    if (charMap.has(from) && charMap.has(to) && from !== to) {
      const result = findShortestPath(from, to);
      if (result) {
        state.path = { from: result.from, to: result.to, names: result.names, relations: result.relations };
      }
    }
  }
}

/**
 * 浏览器前进/后退：把 URL 还原成界面状态，而不是直接离开站点。
 */
let historySyncing = false;
let historyPending = false;
async function restoreFromHistory() {
  if (historySyncing) {
    historyPending = true;
    return;
  }
  historySyncing = true;
  try {
    const prevNation = state.nation;
    const prevLayout = state.layoutMode;
    const prevTheme = state.theme;
    const prevHidden = [...state.hidden].sort().join('\u0000');
    state.selected = null;
    state.expandedMentions = null;
    state.expandedCategories = new Set();
    state.hovered = null;
    state.hidden = new Set(['mention']);
    state.nation = '全部';
    state.layoutMode = 'circular';
    state.theme = null;
    state.path = null;
    state.pathPicks = { from: null, to: null };
    cancelCompare();

    const params = new URLSearchParams(window.location.search);
    const char = params.get('char');
    readStateFromUrl();

    renderPathHint();
    updateThemeUI();
    updateNationTabs();
    updateLayoutToggle();
    updateLegend();
    refreshLegendCounts();
    updateStageTitle();
    renderPanel();
    hideTooltip();
    clearArcHover();

    const nextHidden = [...state.hidden].sort().join('\u0000');
    const fullScopeChanged =
      state.nation !== prevNation || state.layoutMode !== prevLayout || state.theme !== prevTheme;
    if (fullScopeChanged) {
      await requestRender({ preserveScroll: false, resetScroll: !char });
    } else if (nextHidden !== prevHidden) {
      await requestRender({ edgesOnly: true });
    } else {
      applyFocus();
    }
    if (char) {
      renderPanel();
      applyFocus();
      if (state.layoutMode === 'linear') requestAnimationFrame(() => scrollToCharacter(char, 'auto'));
    }
    updateBackToChart();
  } finally {
    historySyncing = false;
    if (historyPending) {
      historyPending = false;
      queueMicrotask(() => restoreFromHistory());
    }
  }
}

/* ------------------------------------------------------------------ */
/* Tooltip / minimap / scroll                                          */
/* ------------------------------------------------------------------ */

function showTooltip(name, anchor) {
  const char = charMap.get(name);
  if (!char || !anchor) return;
  state.tooltipName = name;
  state.tooltipAnchor = anchor;
  const rows = relationRowsFor(name)
    .filter((r) => r.category !== 'mention')
    .slice(0, 3);
  const rect = anchor.getBoundingClientRect();
  els.tooltip.innerHTML = `
    <div class="tt-name">${escapeHtml(char.name)}</div>
    <div class="tt-sub">${escapeHtml(char.title || '')} · ${escapeHtml(char.nation)} · ${char.degree} 条关系</div>
    <div class="tt-tags">
      ${rows
        .map((r) => {
          const other = r.source === name ? r.target : r.source;
          const cat = CATEGORY_MAP[r.category] || CATEGORY_MAP.mention;
          return `<span class="tt-tag" style="color:${cat.color}">${escapeHtml(other)} · ${escapeHtml(r.label)}</span>`;
        })
        .join('')}
    </div>`;
  els.tooltip.hidden = false;
  const tw = els.tooltip.offsetWidth;
  const th = els.tooltip.offsetHeight;
  let left = rect.left + rect.width / 2 - tw / 2;
  left = Math.max(10, Math.min(window.innerWidth - tw - 10, left));
  let top = rect.top - th - 12;
  if (top < 76) top = rect.bottom + 12;
  els.tooltip.style.left = `${left}px`;
  els.tooltip.style.top = `${top}px`;
}

function hideTooltip() {
  els.tooltip.hidden = true;
  state.tooltipName = null;
  state.tooltipAnchor = null;
}

function buildMinimap() {
  if (!state.layout) return;
  els.minimapTrack.innerHTML = state.layout.groups
    .map((g) => `<div class="minimap-seg" style="flex:${Math.max(1, g.end - g.start)}"></div>`)
    .join('');
}

function updateMinimap() {
  if (state.layoutMode === 'circular') {
    els.minimap.classList.remove('is-visible');
    return;
  }
  buildMinimap();
  const { scrollWidth, clientWidth, scrollLeft } = els.viewport;
  const visible = scrollWidth > clientWidth + 12;
  els.minimap.classList.toggle('is-visible', visible);
  if (!visible) return;
  const leftPct = (scrollLeft / scrollWidth) * 100;
  const widthPct = (clientWidth / scrollWidth) * 100;
  els.minimapWindow.style.left = `${leftPct}%`;
  els.minimapWindow.style.width = `${widthPct}%`;
}

function minimapScrollFromEvent(event) {
  const rect = els.minimap.getBoundingClientRect();
  const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
  const max = els.viewport.scrollWidth - els.viewport.clientWidth;
  els.viewport.scrollLeft = ratio * max;
}

let minimapDragging = false;

/* ------------------------------------------------------------------ */
/* Events                                                              */
/* ------------------------------------------------------------------ */

function resetView() {
  state.hovered = null;
  state.selected = null;
  state.expandedMentions = null;
  state.expandedCategories = new Set();
  cancelCompare();
  state.path = null;
  state.pathPicks = { from: null, to: null };
  renderPathHint();
  state.theme = null;
  state.nation = '全部';
  state.hidden = new Set(['mention']);
  state.layoutMode = defaultLayoutMode();
  hideTooltip();
  clearArcHover();
  updateThemeUI();
  updateNationTabs();
  updateLayoutToggle();
  updateLegend();
  refreshLegendCounts();
  updateStageTitle();
  renderPanel();
  els.panel.scrollTop = 0;
  updateBackToChart();
  updateUrlState({ push: true });
  requestRender({ preserveScroll: false, resetScroll: true });
  if (state.layoutMode === 'linear') els.viewport.scrollTo({ left: 0, behavior: 'smooth' });
  applyFocus();
}

function bindEvents() {
  els.nationTabs.addEventListener('click', (event) => {
    const tab = event.target.closest('[data-nation]');
    if (!tab || (!state.theme && tab.dataset.nation === state.nation)) return;
    state.theme = null;
    state.nation = tab.dataset.nation;
    state.hovered = null;
    state.expandedMentions = null;
    state.expandedCategories = new Set();
    cancelCompare();
    if (state.path) clearPath({ repaint: false, syncUrl: false });
    // 已选角色若不在新地区，选择本身也失去意义；在地区内则保留，避免来回切换时丢失上下文。
    if (state.selected && !inScope(state.selected)) {
      state.selected = null;
    }
    updateThemeUI();
    updateNationTabs();
    refreshLegendCounts();
    updateStageTitle();
    renderPanel();
    els.panel.scrollTop = 0;
    updateBackToChart();
    updateUrlState({ push: true });
    requestRender({ preserveScroll: false, resetScroll: true });
  });

  els.legend.addEventListener('click', (event) => {
    const chip = event.target.closest('[data-cat]');
    if (!chip) return;
    const cat = chip.dataset.cat;
    if (state.hidden.has(cat)) state.hidden.delete(cat);
    else state.hidden.add(cat);
    if (state.path) clearPath({ repaint: false });
    updateLegend();
    updateUrlState({ push: false });
    if (state.selected) renderPanel();
    requestRender({ edgesOnly: true });
  });

  els.mentionToggle.addEventListener('change', () => {
    const turningOn = els.mentionToggle.checked;
    if (turningOn) state.hidden.delete('mention');
    else state.hidden.add('mention');
    // 全局关掉这一层时，面板里也用不着继续展开。
    if (!turningOn) state.expandedMentions = null;
    if (state.path) clearPath({ repaint: false });
    updateLegend();
    updateUrlState({ push: false });
    if (state.selected) renderPanel();
    requestRender({ edgesOnly: true });
  });

  els.nodes.addEventListener('mouseover', (event) => {
    const node = event.target.closest('.node');
    if (!node) return;
    if (event.relatedTarget && node.contains(event.relatedTarget)) return;
    if (state.hoveredArc) {
      state.hoveredArc = null;
      hideArcTooltip();
    }
    state.hovered = node.dataset.id;
    applyFocus();
    showTooltip(node.dataset.id, node);
  });

  els.nodes.addEventListener('mouseout', (event) => {
    const node = event.target.closest('.node');
    if (!node) return;
    if (event.relatedTarget && node.contains(event.relatedTarget)) return;
    state.hovered = null;
    applyFocus();
    hideTooltip();
  });

  els.nodes.addEventListener('focusin', (event) => {
    const node = event.target.closest('.node');
    if (!node) return;
    syncRovingTabStop(node.dataset.id);
    state.hovered = node.dataset.id;
    applyFocus();
    showTooltip(node.dataset.id, node);
  });

  els.nodes.addEventListener('focusout', (event) => {
    const node = event.target.closest('.node');
    if (!node) return;
    if (event.relatedTarget && node.contains(event.relatedTarget)) return;
    state.hovered = null;
    applyFocus();
    hideTooltip();
  });

  els.nodes.addEventListener('keydown', (event) => {
    const node = event.target.closest('.node');
    if (!node) return;
    const keys = ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    moveNodeFocus(node, event.key);
  });

  els.nodes.addEventListener('click', (event) => {
    const node = event.target.closest('.node');
    if (!node) return;
    hideTooltip();
    if (state.selected === node.dataset.id) {
      clearSelection();
      return;
    }
    selectCharacter(node.dataset.id);
    revealPanelOnMobile();
  });

  /* ---- 弧线命中：把「这条线是谁和谁」变成可直接操作的对象 ---- */
  els.viewport.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') return;
    if (event.target.closest('.node')) {
      if (state.hoveredArc) {
        state.hoveredArc = null;
        hideArcTooltip();
        if (state.hovered || state.selected) applyFocus();
        else paintPickedArc(null);
      }
      return;
    }
    const arc = arcAtPointer(event);
    if (!arc) {
      if (state.hoveredArc) clearArcHover();
      return;
    }
    if (arc === state.hoveredArc) {
      showArcTooltip(arc, event.clientX, event.clientY);
      return;
    }
    state.hoveredArc = arc;
    paintPickedArc(arc);
    showArcTooltip(arc, event.clientX, event.clientY);
  });

  els.viewport.addEventListener('pointerleave', () => {
    if (!state.hoveredArc) return;
    clearArcHover();
  });

  els.viewport.addEventListener('click', (event) => {
    if (event.target.closest('.node')) return;
    const arc = arcAtPointer(event);
    if (!arc) return;
    event.stopPropagation();
    openRelationDialog(arc.relation);
    clearArcHover();
  }, true);

  /* ---- 线性模式：垂直滚轮转成横向浏览 ---- */
  els.viewport.addEventListener('wheel', (event) => {
    if (state.layoutMode !== 'linear') return;
    if (event.ctrlKey || event.metaKey) return;
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    const el = els.viewport;
    if (el.scrollWidth <= el.clientWidth) return;
    event.preventDefault();
    el.scrollLeft += event.deltaY;
  }, { passive: false });

  els.relationBody.addEventListener('click', async (event) => {
    const pathBtn = event.target.closest('[data-path-from]');
    if (pathBtn) {
      els.relationDialog.close();
      openPathDialog({ from: pathBtn.dataset.pathFrom, to: pathBtn.dataset.pathTo });
      runPathSearch();
      return;
    }
    const go = event.target.closest('[data-goto]');
    if (!go) return;
    els.relationDialog.close();
    await selectCharacter(go.dataset.goto);
    revealPanelOnMobile();
    focusPanelHeading();
  });

  els.relationClose?.addEventListener('click', () => els.relationDialog.close());
  els.relationDialog?.addEventListener('click', (event) => {
    if (event.target === els.relationDialog) els.relationDialog.close();
  });

  /* ---- 主题群像 ---- */
  els.themeTrigger.addEventListener('click', openThemeDialog);
  els.themeClear.addEventListener('click', async () => {
    await applyTheme(null);
    els.themeTrigger.focus();
  });
  els.themeDialogClose.addEventListener('click', () => els.themeDialog.close());
  els.themeDialog.addEventListener('click', (event) => {
    if (event.target === els.themeDialog) els.themeDialog.close();
  });
  els.themeGrid.addEventListener('click', (event) => {
    const card = event.target.closest('[data-theme]');
    if (!card) return;
    els.themeDialog.close();
    applyTheme(card.dataset.theme);
  });
  els.themeReset.addEventListener('click', () => {
    els.themeDialog.close();
    applyTheme(null, { resetAll: true });
  });

  /* ---- 关系链查询 ---- */
  els.pathTrigger.addEventListener('click', () => openPathDialog());
  els.pathDialogClose.addEventListener('click', () => els.pathDialog.close());
  els.pathDialog.addEventListener('click', (event) => {
    if (event.target === els.pathDialog) els.pathDialog.close();
  });
  els.pathDialog.addEventListener('close', () => {
    if (!state.path) return;
    // 关闭弹层后指针可能正好落在某个节点上并触发 mouseover；
    // 先让关系链高亮保持可见，指针重新移入节点时再按正常悬停处理。
    state.hovered = null;
    hideTooltip();
    requestAnimationFrame(() => {
      applyFocus();
      if (isMobileLayout()) els.viewport.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  });
  els.pathHint.addEventListener('click', (event) => {
    if (event.target.closest('[data-path-clear]')) {
      clearPath();
      return;
    }
    if (event.target.closest('[data-path-circular]')) {
      switchPathToCircular();
      return;
    }
    if (event.target.closest('[data-path-reopen]') && state.path) {
      openPathDialog({ from: state.path.from, to: state.path.to });
    }
  });
  els.pathSwap.addEventListener('click', () => {
    const { from, to } = state.pathPicks;
    state.pathPicks = { from: to, to: from };
    els.pathFromInput.value = to || '';
    els.pathToInput.value = from || '';
    hidePathSuggestions();
    if (state.pathPicks.from && state.pathPicks.to) runPathSearch();
    else renderPathResult(null);
  });
  els.pathClear.addEventListener('click', () => resetPathPicks());
  els.pathSearch.addEventListener('click', () => runPathSearch());
  els.pathResult.addEventListener('click', async (event) => {
    if (event.target.closest('[data-path-close]')) {
      els.pathDialog.close();
      return;
    }
    if (event.target.closest('[data-path-circular]')) {
      await switchPathToCircular();
      return;
    }
    if (event.target.closest('[data-path-reset]')) {
      resetPathPicks();
      return;
    }
    if (event.target.closest('[data-path-retry]')) {
      state.hidden = new Set(['mention']);
      updateLegend();
      updateUrlState();
      if (state.selected) renderPanel();
      await requestRender({ edgesOnly: true });
      renderPathRange();
      runPathSearch();
      return;
    }
    const edge = event.target.closest('[data-path-edge]');
    if (edge) {
      const relation = relations.find((r) => r.id === edge.dataset.pathEdge);
      els.pathDialog.close();
      if (relation) openRelationDialog(relation);
      return;
    }
    const go = event.target.closest('[data-path-goto]');
    if (go) {
      els.pathDialog.close();
      await selectCharacter(go.dataset.pathGoto);
      revealPanelOnMobile();
      focusPanelHeading();
    }
  });
  ['from', 'to'].forEach((side) => {
    const input = pathInput(side);
    const suggest = pathSuggestEl(side);
    input.addEventListener('input', () => {
      const value = input.value.trim();
      state.pathPicks[side] = charMap.has(value) ? value : null;
      renderPathSuggestions(side, input.value);
    });
    input.addEventListener('focus', () => {
      renderPathSuggestions(side, state.pathPicks[side] === input.value && input.value ? '' : input.value);
    });
    input.addEventListener('blur', () => {
      setTimeout(() => hidePathSuggest(side), 120);
    });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        if (suggest.hidden) renderPathSuggestions(side, '');
        else movePathSuggestion(side, 1);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        if (suggest.hidden) renderPathSuggestions(side, '');
        else movePathSuggestion(side, -1);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        const data = state.pathSuggest[side];
        if (!suggest.hidden && data?.names.length) choosePathPick(side, data.names[data.active]);
        else if (charMap.has(input.value.trim())) choosePathPick(side, input.value.trim());
        else if (state.pathPicks.from && state.pathPicks.to) runPathSearch();
        else renderPathMessage('请从候选里选择一位角色。');
      } else if (event.key === 'Escape' && !suggest.hidden) {
        event.preventDefault();
        event.stopPropagation();
        hidePathSuggest(side);
      }
    });
    suggest.addEventListener('pointerdown', (event) => event.preventDefault());
    suggest.addEventListener('click', (event) => {
      const option = event.target.closest('[data-name]');
      if (option) choosePathPick(side, option.dataset.name);
    });
  });

  $('#compare-hint')?.addEventListener('click', (event) => {
    if (!event.target.closest('[data-cancel-compare]')) return;
    cancelCompare();
  });

  els.backToChart?.addEventListener('click', () => {
    els.viewport.scrollIntoView({ behavior: 'smooth', block: 'center' });
    updateBackToChart();
  });

  window.addEventListener('scroll', () => updateBackToChart(), { passive: true });

  els.panelInner.addEventListener('click', (event) => {
    if (event.target.closest('[data-close-selection]')) {
      clearSelection();
      return;
    }
    if (event.target.closest('a')) return;
    const expand = event.target.closest('[data-expand-cat]');
    if (expand) {
      const catId = expand.dataset.expandCat;
      if (state.expandedCategories.has(catId)) state.expandedCategories.delete(catId);
      else state.expandedCategories.add(catId);
      renderPanel();
      return;
    }
    const compare = event.target.closest('[data-compare-with]');
    if (compare) {
      enterCompareMode(compare.dataset.compareWith);
      return;
    }
    const pathBtn = event.target.closest('[data-find-path]');
    if (pathBtn) {
      openPathDialog({ from: pathBtn.dataset.findPath, to: null });
      return;
    }
    const more = event.target.closest('[data-arc]');
    if (more) {
      const relation = relations.find(
        (r) => (r.id || `${r.source}__${r.target}`) === more.dataset.arc,
      );
      if (relation) openRelationDialog(relation);
      return;
    }
    const target = event.target.closest('[data-target]');
    if (target) {
      selectCharacter(target.dataset.target);
      return;
    }
    const mentionToggle = event.target.closest('[data-mention-toggle]');
    if (mentionToggle) {
      state.expandedMentions = !showMentionsNow();
      renderPanel();
    }
  });

  /* ---- 面板 → 图：悬停关系行时点亮对应节点与那一条弧 ---- */
  let panelHoverRow = null;
  els.panelInner.addEventListener('mouseover', (event) => {
    const row = event.target.closest('[data-target]');
    if (!row) return;
    if (panelHoverRow === row) return;
    panelHoverRow = row;
    const name = row.dataset.target;
    if (!state.nodeIndex.has(name)) return;
    state.hovered = name;
    applyFocus();
  });
  els.panelInner.addEventListener('mouseleave', () => {
    panelHoverRow = null;
    if (!state.hovered) return;
    state.hovered = null;
    applyFocus();
  });

  els.viewport.addEventListener('scroll', () => {
    updateMinimap();
    if (!els.tooltip.hidden) {
      if (document.activeElement?.closest?.('.node') && state.tooltipName) {
        showTooltip(state.tooltipName, state.tooltipAnchor);
      } else {
        hideTooltip();
      }
    }
    if (state.hoveredArc) clearArcHover();
    if (!state.scrollTouched) {
      state.scrollTouched = true;
      els.scrollHint.classList.add('is-hidden');
    }
  });

  let pan = null;
  let viewportMoved = false;
  els.viewport.addEventListener('pointerdown', (event) => {
    viewportMoved = false;
    if (state.layoutMode === 'circular') return;
    if (event.pointerType === 'touch') return;
    if (event.target.closest('.node')) return;
    pan = { x: event.clientX, left: els.viewport.scrollLeft, id: event.pointerId };
    els.viewport.setPointerCapture?.(event.pointerId);
    els.viewport.classList.add('is-panning');
  });
  els.viewport.addEventListener('pointermove', (event) => {
    if (!pan) return;
    if (Math.abs(event.clientX - pan.x) > 4) viewportMoved = true;
    els.viewport.scrollLeft = pan.left - (event.clientX - pan.x);
  });
  els.viewport.addEventListener('click', (event) => {
    if (event.target.closest('.node')) return;
    if (viewportMoved) {
      viewportMoved = false;
      return;
    }
    // 点在弧线上时是「打开关系档案」，不能顺手清掉当前选择。
    if (arcAtPointer(event)) return;
    if (state.selected) clearSelection();
  });
  const endPan = () => {
    pan = null;
    els.viewport.classList.remove('is-panning');
  };
  els.viewport.addEventListener('pointerup', endPan);
  els.viewport.addEventListener('pointercancel', endPan);

  els.minimap.addEventListener('pointerdown', (event) => {
    minimapDragging = true;
    els.minimap.setPointerCapture?.(event.pointerId);
    minimapScrollFromEvent(event);
  });
  els.minimap.addEventListener('pointermove', (event) => {
    if (minimapDragging) minimapScrollFromEvent(event);
  });
  els.minimap.addEventListener('pointerup', () => {
    minimapDragging = false;
  });
  els.minimap.addEventListener('pointercancel', () => {
    minimapDragging = false;
  });

  els.searchTrigger.addEventListener('click', openSearch);
  els.searchInput.addEventListener('input', () => renderSearch(els.searchInput.value));
  els.searchResults.addEventListener('click', (event) => {
    const row = event.target.closest('[data-id]');
    if (row) chooseSearchResult(row.dataset.id);
  });
  els.searchInput.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      moveSearch(1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      moveSearch(-1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const active = state.searchResults[state.searchIndex];
      if (active) chooseSearchResult(active.name);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeSearch({ restoreFocus: true });
    }
  });
  els.searchPopover.addEventListener('focusout', () => {
    setTimeout(() => {
      if (els.searchPopover.hidden) return;
      const active = document.activeElement;
      if (active !== els.searchTrigger && !els.searchPopover.contains(active)) closeSearch();
    }, 0);
  });

  document.addEventListener('keydown', (event) => {
    if (
      els.relationDialog?.open ||
      els.pathDialog?.open ||
      els.themeDialog?.open ||
      els.sourceDialog?.open
    ) {
      return;
    }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (els.searchPopover.hidden) openSearch();
      else closeSearch({ restoreFocus: true });
    }
    if (event.key === 'Escape') {
      if (!els.searchPopover.hidden) {
        closeSearch({ restoreFocus: true });
        return;
      }
      if (state.compareFrom) {
        cancelCompare();
        return;
      }
      if (state.selected) clearSelection();
    }
  });

  window.addEventListener('popstate', () => {
    restoreFromHistory();
  });

  document.addEventListener('pointerdown', (event) => {
    if (els.searchPopover.hidden) return;
    if (els.searchPopover.contains(event.target) || els.searchTrigger.contains(event.target)) return;
    closeSearch();
  });

  els.aboutTrigger.addEventListener('click', () => {
    els.sourceDialog.showModal();
  });
  els.dialogClose.addEventListener('click', () => els.sourceDialog.close());
  els.dialogOk.addEventListener('click', () => els.sourceDialog.close());
  $('#download-data').addEventListener('click', downloadData);
  els.retryRender?.addEventListener('click', retryRenderAfterFailure);
  els.sourceDialog.addEventListener('click', (event) => {
    if (event.target === els.sourceDialog) els.sourceDialog.close();
  });

  $('#chart-empty').addEventListener('click', (event) => {
    if (event.target.closest('[data-reset-filters]')) {
      state.hidden = new Set(['mention']);
      if (state.path) clearPath({ repaint: false, syncUrl: false });
      updateLegend();
      updateUrlState();
      requestRender({ edgesOnly: true });
    }
    if (event.target.closest('[data-show-all]')) {
      state.hidden = new Set(['mention']);
      state.theme = null;
      state.nation = '全部';
      if (state.path) clearPath({ repaint: false, syncUrl: false });
      updateThemeUI();
      updateNationTabs();
      refreshLegendCounts();
      updateStageTitle();
      updateLegend();
      updateUrlState({ push: true });
      requestRender({ preserveScroll: false, resetScroll: true });
    }
  });

  els.originBtn.addEventListener('click', () => {
    resetView();
  });

  els.layoutToggle.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-layout]');
    if (!btn || btn.dataset.layout === state.layoutMode) return;
    state.layoutMode = btn.dataset.layout;
    state.hovered = null;
    clearArcHover();
    updateLayoutToggle();
    renderPathHint();
    if (!state.selected) renderPanel();
    updateUrlState({ push: false });
    requestRender({ preserveScroll: false, resetScroll: true });
  });

  let resizeTimer = null;
  const onResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (!state.booted) return;
      const w = els.viewport.clientWidth;
      const h = els.viewport.clientHeight;
      if (Math.abs(w - state.lastSize.w) < 8 && Math.abs(h - state.lastSize.h) < 8) return;
      requestRender({ preserveScroll: true });
    }, 180);
  };
  window.addEventListener('resize', onResize);
  if ('ResizeObserver' in window) {
    new ResizeObserver(onResize).observe(els.viewport);
  }
}

function downloadData() {
  const payload = {
    generatedAt: meta.generatedAt,
    disclaimer: '非官方粉丝整理；角色与素材版权归原权利方所有。',
    sources: meta.sources,
    characters,
    relations,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'teyvat-relation-atlas.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */

async function boot() {
  buildHeroStats();
  buildNationTabs();
  buildAboutDialog();
  bindEvents();
  updateLayoutToggle();
  updateStageTitle();
  renderPanel();

  if (!new URLSearchParams(window.location.search).has('layout')) state.layoutMode = defaultLayoutMode();

  readStateFromUrl();
  const char = state.selected;

  updateThemeUI();
  renderPathHint();
  updateNationTabs();
  updateLayoutToggle();
  buildLegend();
  updateLegend();
  updateStageTitle();

  let bootRevealed = false;
  const revealBootUi = () => {
    if (bootRevealed) return;
    bootRevealed = true;
    state.booted = true;
    renderPanel();
    if (char) {
      requestAnimationFrame(() => {
        scrollToCharacter(char, 'auto');
        applyFocus();
      });
    }
    els.loading.classList.add('is-done');
  };
  const ok = await requestRender({ resetScroll: !char, onNodesReady: revealBootUi });
  if (ok) revealBootUi();
}

async function retryRenderAfterFailure() {
  if (!els.retryRender || els.retryRender.hidden) return;
  els.retryRender.hidden = true;
  els.loading.classList.remove('is-error');
  els.loading.querySelector('p').textContent = '正在重新绘制关系弧线…';
  const ok = await requestRender({ resetScroll: !state.selected });
  if (!ok) return;
  if (!state.booted) {
    state.booted = true;
    renderPanel();
  }
  els.loading.classList.add('is-done');
  if (state.selected) requestAnimationFrame(() => applyFocus());
}

boot();
