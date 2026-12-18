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
  雷电将军: ['雷神', '影', '巴尔', 'Raiden Shogun'],
  纳西妲: ['草神', '小吉祥草王', '布耶尔', 'Nahida'],
  芙宁娜: ['水神', '芙卡洛斯', 'Furina'],
  玛薇卡: ['火神', 'Mavuika'],
  达达利亚: ['公子', 'Tartaglia', 'Childe'],
  流浪者: ['散兵', '国崩', 'Wanderer', 'Scaramouche'],
  阿蕾奇诺: ['仆人', 'Arlecchino'],
  哥伦比娅: ['少女', 'Columbina'],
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
  chart: null,
  layout: null,
  nodeIndex: new Map(),
  arcs: [],
  arcHitIndex: [],
  hoveredArc: null,
  pendingArc: null,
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
  layoutNation: null,
  historyPushed: false,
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
};

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatCount(value) {
  return new Intl.NumberFormat('zh-CN').format(value);
}

function nationOf(name) {
  return charMap.get(name)?.nation || '其他';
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
      <button class="nation-tab${state.nation === nation ? ' is-active' : ''}" type="button"
        role="tab" aria-selected="${state.nation === nation}" data-nation="${escapeHtml(nation)}">
        ${escapeHtml(nation)}<span class="count">${count}</span>
      </button>`;
  }).join('');
}

/**
 * 当前地区筛选下，每个关系类型实际有多少条边。
 * 图例若始终展示全局计数，用户在「蒙德」视图里点击「伙伴 129」只会看到个位数，
 * 数字与结果对不上会直接误导筛选判断。
 */
function categoryCountsFor(nation) {
  const inScope = nation === '全部' ? null : new Set(
    characters.filter((c) => c.nation === nation).map((c) => c.name),
  );
  const counts = {};
  for (const relation of relations) {
    if (inScope && (!inScope.has(relation.source) || !inScope.has(relation.target))) continue;
    counts[relation.category] = (counts[relation.category] || 0) + 1;
  }
  return counts;
}

function buildLegend() {
  const counts = categoryCountsFor(state.nation);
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
  const counts = categoryCountsFor(state.nation);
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
    const active = tab.dataset.nation === state.nation;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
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
      这是一张以《原神》角色为节点的关系图谱。节点沿地区与实装时间排成一条轴，弧线表示关系；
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
    .then(() => doRender(options))
    .catch((error) => {
      console.error(error);
      els.loading.classList.remove('is-done');
      els.loading.querySelector('p').textContent = '图谱渲染失败，请刷新重试';
    });
  return renderQueue;
}

async function doRender({ preserveScroll = true, scrollTo = null, resetScroll = false, edgesOnly = false } = {}) {
  if (
    edgesOnly &&
    state.layout &&
    state.layoutNation === state.nation &&
    state.layout.mode === state.layoutMode &&
    state.chart
  ) {
    await updateEdgesOnly();
    return;
  }

  const prevScroll = els.viewport.scrollLeft;
  const chars = state.nation === '全部' ? characters : characters.filter((c) => c.nation === state.nation);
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
    ? buildCircularLayout(chars, { nation: state.nation, viewportWidth: width, viewportHeight: height })
    : buildLayout(chars, { nation: state.nation, viewportWidth: width, viewportHeight: height });
  const itemIndex = new Map(layout.items.map((c) => [c.name, c]));
  const arcs = circular
    ? buildCircularArcs(relations, layout, state.hidden, itemIndex)
    : buildArcs(relations, layout, state.hidden, itemIndex);

  state.layout = layout;
  state.layoutNation = state.nation;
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
  els.ringLegend.hidden = !circular || state.nation !== '全部';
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
  if (scrollTo && !circular) requestAnimationFrame(() => scrollToCharacter(scrollTo, 'auto'));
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
  // 若当前有选中的角色，恢复它的聚焦态；否则保持干净的全亮状态。
  if (state.hovered || state.selected) applyFocus();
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
    <p class="rd-empty">这两位角色之间没有收录直接关系。可以分别查看他们的档案，或打开「语音提及」层看看更松散的提及网络。</p>
    <div class="relation-dialog-actions">
      <button class="primary-btn" type="button" data-goto="${escapeHtml(ca.name)}">查看 ${escapeHtml(ca.name)}</button>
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
  } else if (evidence) {
    parts.push(`<h3>语音原文</h3><blockquote class="rd-quote"><p>${escapeHtml(evidence)}</p></blockquote>`);
  } else {
    parts.push('<h3>语音原文</h3><p class="rd-empty">这条关系来自人工整理，没有对应的语音条目。</p>');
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
/* Focus / highlight                                                   */
/* ------------------------------------------------------------------ */

function applyFocus() {
  const focusId = state.hovered || state.selected;
  const nodes = $$('.node', els.nodes);
  els.canvasWrap.classList.toggle('is-hovering', Boolean(state.hovered));
  if (!focusId) {
    els.canvasWrap.classList.remove('is-focusing');
    for (const node of nodes) node.classList.remove('is-dim', 'is-related', 'is-focused');
    els.highlight.innerHTML = '';
    return;
  }
  const item = state.nodeIndex.get(focusId);
  if (!item) return;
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
  state.compareFrom = from;
  els.canvasWrap.classList.add('is-compare');
  updateCompareHint();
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
      aria-label="查看 ${escapeHtml(currentName)} 与 ${escapeHtml(otherName)} 的关系详情"
      title="关系详情">
      <span aria-hidden="true">❝</span>
    </button>`
        : ''
    }
  </div>`;
}

function renderPanel() {
  if (!state.selected) {
    const hubs = characters
      .filter((c) => state.nation === '全部' || c.nation === state.nation)
      .sort((a, b) => b.degree - a.degree)
      .slice(0, 7);
    els.panelInner.innerHTML = `
      <div class="panel-empty">
        <div class="panel-eyebrow">RELATION DOSSIER<span class="line"></span></div>
        <div class="panel-illustration">
          <span class="sigil">✦</span>
          <span class="caption">THE STARS REMEMBER EVERY BOND</span>
        </div>
        <h2>从一位角色开始</h2>
        <p>${
          state.layoutMode === 'circular'
            ? '圆心是旅行者三人组（空 / 荧 / 派蒙），外圈依次是蒙德、璃月 / 稻妻、须弥—至冬。点击任意头像查看档案；悬停可以点亮与 Ta 相连的弧线。'
            : '当前为线性弧长连接图：横向滚动可沿地区与实装时间探索。点击任意头像查看档案；悬停可以点亮与 Ta 相连的弧线。'
        } 打开「语音提及」可以看到更完整的提及网络。</p>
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
  const visibleGroups = groups.filter((g) => g.cat.id !== 'mention');
  // 顶部开关已经打开「语音提及」时，面板默认就展开，不需要用户再点一次。
  const mentionOn = !state.hidden.has('mention');
  const showMentions = showMentionsNow();
  if (mentionGroup && showMentions) visibleGroups.push(mentionGroup);
  // 头部徽章必须反映「此刻真正列出的条数」，否则会出现「26 条关系」但只看到 9 条。
  const visibleCount = visibleGroups.reduce((n, g) => n + g.rows.length, 0);

  els.panelInner.innerHTML = `
    <div class="panel-profile" style="--el:${char.elementColor}">
      <button class="panel-close" type="button" data-close-selection aria-label="取消选择" title="取消选择">×</button>
      <div class="profile-avatar"><img src="${escapeHtml(char.avatar)}" alt="${escapeHtml(char.name)}" /></div>
      <div class="profile-copy">
        <p class="profile-title">${escapeHtml(char.title || '提瓦特角色')}</p>
        <h2>${escapeHtml(char.name)}</h2>
        <p class="profile-sub">${escapeHtml(char.en)} · ${escapeHtml(char.nation)}</p>
      </div>
    </div>
    <div class="profile-tags" style="--el:${char.elementColor}">
      <span class="tag element">${escapeHtml(char.element)}</span>
      ${char.rarity ? `<span class="tag rarity">${'★'.repeat(char.rarity)}</span>` : ''}
      <span class="tag">${escapeHtml(char.weapon)}</span>
      <span class="tag" title="${visibleCount === allRelations.length
        ? `共 ${allRelations.length} 条关系`
        : `共 ${allRelations.length} 条关系，当前显示 ${visibleCount} 条（其余为语音提及，可用上方开关展开）`}">${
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
    ${
      visibleGroups.length
        ? visibleGroups
            .map(
              ({ cat, rows }) => `
        <div class="relation-section">
          <div class="relation-head" style="--c:${cat.color}">
            <span class="dot"></span>${cat.label}<span class="n">${rows.length}</span><span class="rule"></span>
          </div>
          ${rows.map((r) => relationItemHtml(r, char.name)).join('')}
        </div>`,
            )
            .join('')
        : `<div class="empty-relations">当前筛选下没有可展示的关系。打开更多关系类型，或在「全部」视图中查看跨地区联系。</div>`
    }
    ${
      mentionGroup && !showMentions
        ? `<button class="mentions-toggle" type="button" data-mention-toggle aria-expanded="false">
            <span>还有 ${mentionGroup.rows.length} 条语音提及</span><span>展开 +</span>
          </button>`
        : ''
    }
    ${
      mentionGroup && showMentions
        ? `<button class="mentions-toggle" type="button" data-mention-toggle aria-expanded="true">
            <span>收起 ${mentionGroup.rows.length} 条语音提及</span><span>收起 −</span>
          </button>`
        : ''
    }
    ${
      mentionGroup && !mentionOn
        ? `<p class="mentions-hint">顶部「语音提及」开关可让全图同时显示这一层。</p>`
        : ''
    }
    <button class="panel-compare" type="button" data-compare-with="${escapeHtml(char.name)}">
      <span aria-hidden="true">⇄</span> 查看与另一位角色的关系
    </button>
    <button class="panel-clear" type="button" data-close-selection>
      <span>×</span> 取消选择
    </button>
  `;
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
    return;
  }
  els.searchResults.innerHTML = state.searchResults
    .map(
      (c, i) => `<button class="search-result${i === 0 ? ' is-active' : ''}" type="button"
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

function closeSearch() {
  els.searchPopover.hidden = true;
  els.searchInput.blur();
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
    state.compareFrom = null;
    els.canvasWrap.classList.remove('is-compare');
    updateCompareHint();
    if (from === name) return;
    const relation = relationBetween(from, name);
    if (relation) openRelationDialog(relation);
    else openNoRelationDialog(from, name);
    return;
  }

  const needNationSwitch = state.nation !== '全部' && char.nation !== state.nation;
  const changed = state.selected !== name;
  state.selected = name;
  state.expandedMentions = null;
  state.hovered = null;
  clearArcHover();
  renderPanel();
  // 面板重建后 scrollTop 会被夹到新内容的 max，
  // 用户从长面板跳到短面板时会落在「取消选择」附近，看不到新角色的头部。
  if (changed && resetPanelScroll) els.panel.scrollTop = 0;
  if (needNationSwitch) {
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
  state.selected = null;
  state.expandedMentions = null;
  state.hovered = null;
  hideTooltip();
  clearArcHover();
  renderPanel();
  applyFocus();
  if (history) updateUrlState();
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
  if (state.nation !== '全部') url.searchParams.set('nation', state.nation);
  else url.searchParams.delete('nation');
  if (state.layoutMode !== 'circular') url.searchParams.set('layout', state.layoutMode);
  else url.searchParams.delete('layout');
  // 默认隐藏「语音提及」。只有偏离该默认值时才写 show，
  // 这样「三个都关掉」和「七个全开」都能被准确还原。
  const shown = CATEGORIES.map((c) => c.id).filter((id) => !state.hidden.has(id));
  const isDefault = state.hidden.size === 1 && state.hidden.has('mention');
  if (isDefault) url.searchParams.delete('show');
  else url.searchParams.set('show', shown.join(','));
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
  const nation = params.get('nation');
  if (nation && NATION_ORDER.includes(nation)) state.nation = nation;

  const layout = params.get('layout');
  if (layout === 'linear' || layout === 'circular') state.layoutMode = layout;

  const show = params.get('show');
  if (show !== null) {
    const ids = show.split(',').map((s) => s.trim()).filter(Boolean);
    const known = new Set(CATEGORIES.map((c) => c.id));
    state.hidden = new Set([...known].filter((id) => !ids.includes(id)));
  }

  const char = params.get('char');
  if (char && charMap.has(char)) {
    state.selected = char;
    if (nation && charMap.get(char).nation !== nation) state.nation = '全部';
  }
}

/**
 * 浏览器前进/后退：把 URL 还原成界面状态，而不是直接离开站点。
 */
let historySyncing = false;
async function restoreFromHistory() {
  if (historySyncing) return;
  historySyncing = true;
  try {
    const prevNation = state.nation;
    const prevLayout = state.layoutMode;
    state.selected = null;
    state.expandedMentions = null;
    state.hovered = null;
    state.hidden = new Set(['mention']);
    state.nation = '全部';
    state.layoutMode = 'circular';

    const params = new URLSearchParams(window.location.search);
    const char = params.get('char');
    readStateFromUrl();

    updateNationTabs();
    updateLayoutToggle();
    updateLegend();
    refreshLegendCounts();
    updateStageTitle();
    renderPanel();
    hideTooltip();
    clearArcHover();

    if (state.nation !== prevNation || state.layoutMode !== prevLayout) {
      await requestRender({ preserveScroll: false, resetScroll: !char });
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

function bindEvents() {
  els.nationTabs.addEventListener('click', (event) => {
    const tab = event.target.closest('[data-nation]');
    if (!tab || tab.dataset.nation === state.nation) return;
    state.nation = tab.dataset.nation;
    state.hovered = null;
    state.expandedMentions = null;
    // 已选角色若不在新地区，选择本身也失去意义；在地区内则保留，避免来回切换时丢失上下文。
    if (state.selected && charMap.get(state.selected)?.nation !== state.nation) {
      state.selected = null;
    }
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

  els.relationBody.addEventListener('click', (event) => {
    const go = event.target.closest('[data-goto]');
    if (!go) return;
    els.relationDialog.close();
    selectCharacter(go.dataset.goto);
    revealPanelOnMobile();
  });

  els.relationClose?.addEventListener('click', () => els.relationDialog.close());
  els.relationDialog?.addEventListener('click', (event) => {
    if (event.target === els.relationDialog) els.relationDialog.close();
  });

  $('#compare-hint')?.addEventListener('click', (event) => {
    if (!event.target.closest('[data-cancel-compare]')) return;
    state.compareFrom = null;
    els.canvasWrap.classList.remove('is-compare');
    updateCompareHint();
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
    const compare = event.target.closest('[data-compare-with]');
    if (compare) {
      enterCompareMode(compare.dataset.compareWith);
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
      closeSearch();
    }
  });

  document.addEventListener('keydown', (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (els.searchPopover.hidden) openSearch();
      else closeSearch();
    }
    if (event.key === 'Escape') {
      if (state.compareFrom) {
        state.compareFrom = null;
        els.canvasWrap.classList.remove('is-compare');
        updateCompareHint();
        return;
      }
      if (els.relationDialog?.open) return;
      if (els.sourceDialog.open) return;
      if (!els.searchPopover.hidden) closeSearch();
      else if (state.selected) clearSelection();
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
  els.sourceDialog.addEventListener('click', (event) => {
    if (event.target === els.sourceDialog) els.sourceDialog.close();
  });

  $('#chart-empty').addEventListener('click', (event) => {
    if (event.target.closest('[data-reset-filters]')) {
      state.hidden = new Set(['mention']);
      updateLegend();
      updateUrlState();
      requestRender({ edgesOnly: true });
    }
    if (event.target.closest('[data-show-all]')) {
      state.hidden = new Set(['mention']);
      state.nation = '全部';
      updateNationTabs();
      refreshLegendCounts();
      updateStageTitle();
      updateLegend();
      updateUrlState({ push: true });
      requestRender({ preserveScroll: false, resetScroll: true });
    }
  });

  els.originBtn.addEventListener('click', () => {
    state.hovered = null;
    state.selected = null;
    clearArcHover();
    renderPanel();
    els.panel.scrollTop = 0;
    updateUrlState({ push: true });
    if (state.layoutMode === 'linear') els.viewport.scrollTo({ left: 0, behavior: 'smooth' });
    applyFocus();
    updateBackToChart();
  });

  els.layoutToggle.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-layout]');
    if (!btn || btn.dataset.layout === state.layoutMode) return;
    state.layoutMode = btn.dataset.layout;
    state.hovered = null;
    clearArcHover();
    updateLayoutToggle();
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

  readStateFromUrl();
  const char = state.selected;

  updateNationTabs();
  updateLayoutToggle();
  buildLegend();
  updateLegend();
  updateStageTitle();
  await requestRender({ resetScroll: !char });
  state.booted = true;
  renderPanel();
  if (char) {
    requestAnimationFrame(() => {
      scrollToCharacter(char, 'auto');
      applyFocus();
    });
  }
  setTimeout(() => {
    els.loading.classList.add('is-done');
    if (state.layoutMode === 'linear' && els.viewport.scrollWidth > els.viewport.clientWidth + 12) {
      els.minimap.classList.add('is-visible');
    }
  }, 350);
}

boot();
