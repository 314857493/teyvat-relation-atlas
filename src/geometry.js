export const CATEGORIES = [
  { id: 'family', label: '家人', color: '#ff8fa3', desc: '血缘、收养与家人般的羁绊' },
  { id: 'mentor', label: '师徒', color: '#f6c177', desc: '师父、学生与传承' },
  { id: 'friend', label: '伙伴', color: '#5ee0c8', desc: '朋友、同伴与旅伴' },
  { id: 'rival', label: '对手', color: '#ff6b6b', desc: '竞争、敌对与宿命对决' },
  { id: 'colleague', label: '同僚', color: '#7aa2ff', desc: '组织、上下级与合作' },
  { id: 'bond', label: '羁绊', color: '#e7c27d', desc: '重要但难以归类的联系' },
  { id: 'mention', label: '语音提及', color: '#7f89a8', desc: '角色语音「关于…」中提及对方' },
];

export const CATEGORY_MAP = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));

export function buildLayout(characters, { nation, viewportWidth, viewportHeight }) {
  const all = nation === '全部';
  const spacing = all ? 58 : 78;
  const gap = all ? 42 : 24;
  const size = all ? 44 : 52;
  const minSide = all ? 62 : 46;

  const items = [];
  const groups = [];
  let cursor = 0;
  let current = null;

  for (const char of characters) {
    if (!current || current.nation !== char.nation) {
      if (current) cursor += gap;
      current = { nation: char.nation, order: groups.length, start: cursor, end: cursor, items: [] };
      groups.push(current);
    }
    const item = { ...char, x: cursor + spacing / 2, slot: spacing, size };
    items.push(item);
    current.items.push(item);
    current.end = cursor + spacing;
    cursor += spacing;
  }

  const contentWidth = cursor;
  const width = Math.max(Math.ceil(viewportWidth || 1200), Math.ceil(contentWidth + minSide * 2));
  const offset = Math.round((width - contentWidth) / 2);
  for (const item of items) item.x += offset;
  for (const group of groups) {
    group.start += offset;
    group.end += offset;
  }

  const height = Math.max(460, Math.round(viewportHeight || 660));
  const baseline = Math.max(124, Math.min(154, Math.round(height * 0.2)));
  const maxArc = Math.max(250, height - baseline - 26);

  return { mode: 'linear', width, height, baseline, maxArc, items, groups, contentWidth, offset, spacing, size, all };
}

/**
 * 把采样点折线拟合成二次贝塞尔段。
 *
 * 每段取控制点 C = 2·M − (P0 + P1)/2，使贝塞尔精确穿过该段中点 M。
 * 对本来就是二次贝塞尔的环形弧，groups = 1 时是**数学上无损**的。
 *
 * 中点必须按浮点索引线性插值求得，不能四舍五入到最近采样点：
 * 采样步长与分段数不能整除时，取整会让控制点偏半个采样，
 * 反而把误差放大到几个像素（实测 span≈464 时从 0.6px 劣化到 2.6px）。
 *
 * 存储为数学坐标（y 向上），由 arcToPath 统一翻转成屏幕坐标。
 */
function sampleAt(points, t) {
  const i = Math.min(points.length - 2, Math.max(0, Math.floor(t)));
  const f = Math.min(1, Math.max(0, t - i));
  const a = points[i];
  const b = points[i + 1];
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
}

function fitQuadSegments(points, groups) {
  const last = points.length - 1;
  const n = Math.max(1, Math.min(groups, last));
  const step = last / n;
  const segs = [];
  for (let g = 0; g < n; g++) {
    const t0 = g * step;
    const t1 = g === n - 1 ? last : (g + 1) * step;
    if (t1 - t0 < 1e-9) continue;
    const p0 = sampleAt(points, t0);
    const p1 = sampleAt(points, t1);
    const pm = sampleAt(points, (t0 + t1) / 2);
    segs.push({
      x0: p0.x,
      y0: p0.y,
      cx: 2 * pm.x - (p0.x + p1.x) / 2,
      cy: 2 * pm.y - (p0.y + p1.y) / 2,
      x1: p1.x,
      y1: p1.y,
    });
  }
  return segs;
}

export function buildArcs(relations, layout, hiddenCategories, itemIndex) {
  const arcs = [];
  for (const relation of relations) {
    if (hiddenCategories.has(relation.category)) continue;
    const a = itemIndex.get(relation.source);
    const b = itemIndex.get(relation.target);
    if (!a || !b) continue;
    const span = Math.abs(a.x - b.x);
    if (span < 1) continue;
    const cat = CATEGORY_MAP[relation.category] || CATEGORY_MAP.mention;
    const height = Math.min(layout.maxArc * 0.97, 36 + Math.sqrt(span) * 13.4);
    const steps = span > 1200 ? 56 : span > 500 ? 40 : 26;
    const points = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      points.push({
        x: a.x + (b.x - a.x) * t,
        y: layout.baseline + height * Math.sin(Math.PI * t),
      });
    }
    arcs.push({
      id: relation.id,
      relation,
      category: relation.category,
      a,
      b,
      span,
      points,
      segments: fitQuadSegments(points, span > 2000 ? 6 : span > 600 ? 5 : 4),
      color: cat.color,
      width:
        relation.category === 'mention'
          ? 0.62
          : relation.category === 'family' || relation.category === 'mentor'
            ? 1.45
            : 1.12,
      opacity: relation.category === 'mention' ? 0.11 : relation.category === 'bond' ? 0.34 : 0.4,
      height,
    });
  }
  // Long arcs first; shorter, more specific arcs sit on top.
  arcs.sort((x, y) => y.span - x.span);
  return arcs;
}

/**
 * 弧线采样点在画布坐标系中的位置。
 *
 * `buildArcs` / `buildCircularArcs` 存的是「数学坐标」（y 向上），
 * 而 `arcToPath` 输出时再翻回屏幕坐标，两次翻转正好抵消。
 * 命中检测必须使用同一套屏幕坐标，否则会整体上下镜像。
 */
export function arcScreenPoints(arc, height) {
  const src = arc.points;
  const out = new Array(src.length);
  for (let i = 0; i < src.length; i++) {
    out[i] = { x: src[i].x, y: height - src[i].y };
  }
  return out;
}

function pointSegmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  let t = lenSq === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / lenSq;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/**
 * 预计算每条弧线的屏幕采样点与包围盒，供 pointermove 做最近点命中。
 * 780 条弧线若每次都全量求距离会很慢，包围盒预筛后通常只剩个位数候选。
 */
export function buildArcHitIndex(arcs, height) {
  const index = [];
  for (const arc of arcs) {
    const pts = arcScreenPoints(arc, height);
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    index.push({ arc, pts, minX, minY, maxX, maxY });
  }
  return index;
}

/**
 * 找出距离 (x, y) 最近的弧线；超出 threshold 返回 null。
 * 距离相同时后者胜出：arcs 按跨度降序排列，短弧更具体，应当优先命中。
 */
export function pickArc(index, x, y, threshold = 8) {
  let best = null;
  let bestDist = threshold;
  for (const entry of index) {
    if (x < entry.minX - threshold || x > entry.maxX + threshold) continue;
    if (y < entry.minY - threshold || y > entry.maxY + threshold) continue;
    const pts = entry.pts;
    for (let i = 1; i < pts.length; i++) {
      const d = pointSegmentDistance(x, y, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
      if (d <= bestDist) {
        bestDist = d;
        best = entry.arc;
      }
    }
  }
  return best;
}

/**
 * 弧线 → SVG path 字符串。
 *
 * 早期实现把 26–56 个采样点全部写成 `L`，单条弧 200+ 字符、整图 190KB。
 * 改为二次贝塞尔后：环形每条 1 段（数学上无损），线性每条 4–6 段（误差 < 0.6px），
 * 整图 path 体积降到约 1/5。
 */
export function arcToPath(arc, height) {
  const segs = arc.segments;
  if (!segs?.length) {
    // 兜底：没有预计算分段时退回折线，保证任何调用路径都不会渲染空白。
    let d = '';
    arc.points.forEach((p, i) => {
      d += `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${(height - p.y).toFixed(1)} `;
    });
    return d.trim();
  }
  const first = segs[0];
  let d = `M${first.x0.toFixed(1)},${(height - first.y0).toFixed(1)}`;
  for (const s of segs) {
    d += `Q${s.cx.toFixed(1)},${(height - s.cy).toFixed(1)} ${s.x1.toFixed(1)},${(height - s.y1).toFixed(1)}`;
  }
  return d;
}
export function stripTags(text = '') {
  return text
    .replace(/<color=[^>]+>/gi, '')
    .replace(/<\/color>/gi, '')
    .replace(/\\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export const NATION_COLORS = {
  旅行者: '#f3d28a',
  蒙德: '#7ec8e3',
  璃月: '#e7c27d',
  稻妻: '#b48ce0',
  须弥: '#9fc94a',
  枫丹: '#4cc3f2',
  纳塔: '#ef7d57',
  挪德卡莱: '#c8a7ff',
  至冬: '#9fd8ea',
  其他: '#b8bed0',
};

const CIRCULAR_RINGS = [
  ['蒙德'],
  ['璃月', '稻妻'],
  ['须弥', '枫丹', '纳塔', '挪德卡莱', '至冬', '其他'],
];

const CENTER_TRIO = ['空', '荧', '派蒙'];

function polarPoint(cx, cy, radius, angle) {
  return { x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius };
}

/**
 * 环形弧长连接图布局。
 *
 * 全部角色按「旧地区在内、新地区在外」分成三个同心圆环，避免 129 个头像
 * 挤在同一个圆周上；单独查看某个地区时自动退化为单环。
 */
export function buildCircularLayout(
  characters,
  { nation, viewportWidth, viewportHeight, singleRing = false },
) {
  const width = Math.max(320, Math.round(viewportWidth || 900));
  const height = Math.max(320, Math.round(viewportHeight || 700));
  const center = { x: width / 2, y: height / 2 };
  // 主题群像人数少、且不按国土分区，强制单环可获得更大的头像与常驻标签。
  const single = singleRing || nation !== '全部';
  const maxR = Math.max(118, Math.min(width, height) / 2 - (single ? 62 : 24));

  const centerChars = single
    ? nation === '旅行者'
      ? characters.filter((c) => CENTER_TRIO.includes(c.name))
      : []
    : characters.filter((c) => CENTER_TRIO.includes(c.name));
  const ringCharacters = characters.filter((c) => !centerChars.includes(c));

  let specs;
  if (single) {
    specs = nation === '旅行者' ? [] : [{ nations: [nation], chars: ringCharacters }];
  } else {
    specs = CIRCULAR_RINGS.map((nations) => ({
      nations,
      chars: ringCharacters.filter((c) => nations.includes(c.nation)),
    })).filter((s) => s.chars.length);
  }

  const fractions = single
    ? [
        singleRing
          ? 0.92
          : characters.length < 8
            ? 0.56
            : characters.length < 16
              ? 0.7
              : 0.84,
      ]
    : [0.6, 0.8, 1];

  const rings = [];
  const items = [];
  const centerItems = [];

  specs.forEach((spec, ringIndex) => {
    const chars = spec.chars;
    if (!chars.length) return;
    const radius = maxR * (fractions[ringIndex] ?? 1);
    const nationCount = new Set(chars.map((c) => c.nation)).size;
    const gap = nationCount > 1 ? 0.032 : 0;
    const step = (Math.PI * 2 - gap * (nationCount - 1)) / chars.length;
    const ring = { index: rings.length, radius, items: [], groups: [] };
    const offset = ring.index === 0 ? 0.1 : ring.index === 1 ? 0.05 : 0;
    let theta = -Math.PI / 2 + offset;
    let prevNation = null;
    let group = null;

    for (const char of chars) {
      if (prevNation && char.nation !== prevNation) {
        if (group) {
          group.end = theta - gap / 2;
          ring.groups.push(group);
          group = null;
        }
        theta += gap;
      }
      if (!group) {
        group = { nation: char.nation, ring: ring.index, radius, start: theta, end: theta, items: [] };
      }
      const p = polarPoint(center.x, center.y, radius, theta);
      const scale = singleRing
        ? Math.max(0.7, Math.min(1, maxR / 325))
        : Math.min(1, maxR / 325);
      const base = single
        ? chars.length < 8
          ? 46
          : chars.length < 16
            ? 40
            : 34
        : ring.index === 0
          ? 23
          : ring.index === 1
            ? 26
            : 24;
      const boost = Math.min(5, Math.sqrt(char.degree || 1) * 0.7) * scale;
      const size = Math.max(14, Math.round(base * scale + boost));
      const item = {
        ...char,
        x: p.x,
        y: p.y,
        angle: theta,
        angleDeg: (theta * 180) / Math.PI,
        radius,
        ring: ring.index,
        size,
        labelDist: radius + size / 2 + 9,
      };
      items.push(item);
      ring.items.push(item);
      group.items.push(item);
      group.end = theta;
      prevNation = char.nation;
      theta += step;
    }
    if (group) {
      group.end += step / 2;
      ring.groups.push(group);
    }
    for (const g of ring.groups) {
      g.start -= step / 2;
      g.end = Math.min(g.end, g.start + Math.PI * 2);
    }
    rings.push(ring);
  });

  const onlyTrio = centerChars.length === characters.length;
  const centerRadius = Math.max(38, Math.min(110, maxR * (onlyTrio ? 0.34 : 0.22)));
  const centerScale = Math.min(1, maxR / 325) * (onlyTrio ? 1.35 : 1);
  const triad = [
    { name: '空', angle: -Math.PI / 2, base: 54 },
    { name: '荧', angle: (Math.PI * 5) / 6, base: 40 },
    { name: '派蒙', angle: Math.PI / 6, base: 42 },
  ];
  for (const def of triad) {
    const char = centerChars.find((c) => c.name === def.name);
    if (!char) continue;
    const boost = Math.min(6, Math.sqrt(char.degree || 1) * 0.8) * centerScale;
    const size = Math.min(88, Math.max(24, Math.round(def.base * centerScale + boost)));
    const p = polarPoint(center.x, center.y, centerRadius, def.angle);
    const isTop = def.name === '空';
    const labelDx = isTop ? 0 : def.name === '荧' ? -(size / 2 + 9) : size / 2 + 9;
    const labelDy = isTop ? -(size / 2 + 11) : size / 2 + 11;
    const item = {
      ...char,
      x: p.x,
      y: p.y,
      angle: def.angle,
      angleDeg: (def.angle * 180) / Math.PI,
      radius: centerRadius,
      ring: -1,
      center: true,
      size,
      labelDist: centerRadius + size / 2 + 9,
      labelDx,
      labelDy,
    };
    centerItems.push(item);
    items.push(item);
  }

  return {
    mode: 'circular',
    width,
    height,
    center,
    maxR,
    items,
    rings,
    groups: rings.flatMap((r) => r.groups),
    centerItems,
    centerRadius,
    single,
  };
}

export function buildCircularArcs(relations, layout, hiddenCategories, itemIndex) {
  const arcs = [];
  for (const relation of relations) {
    if (hiddenCategories.has(relation.category)) continue;
    const a = itemIndex.get(relation.source);
    const b = itemIndex.get(relation.target);
    if (!a || !b) continue;
    const sameRing = a.ring === b.ring && a.ring >= 0;
    if (sameRing && Math.abs(a.angle - b.angle) < 1e-5) continue;
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const pull = sameRing ? 0.14 : 0.38;
    const cx = mx + (layout.center.x - mx) * pull;
    const cy = my + (layout.center.y - my) * pull;
    const steps = 40;
    const points = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const u = 1 - t;
      const sx = u * u * a.x + 2 * u * t * cx + t * t * b.x;
      const sy = u * u * a.y + 2 * u * t * cy + t * t * b.y;
      points.push({ x: sx, y: layout.height - sy });
    }
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    const span = Math.hypot(dx, dy) + Math.abs(a.radius - b.radius) * 1.4;
    arcs.push({
      id: relation.id,
      relation,
      category: relation.category,
      a,
      b,
      span,
      points,
      // 采样本身就是二次贝塞尔，1 段即可无损还原。
      segments: fitQuadSegments(points, 1),
      width: relation.category === 'mention' ? 0.7 : 1.5,
      opacity: relation.category === 'mention' ? 0.13 : 0.42,
    });
  }
  arcs.sort((x, y) => y.span - x.span);
  return arcs;
}

export function ringArcPath(cx, cy, radius, start, end) {
  const p0 = polarPoint(cx, cy, radius, start);
  const p1 = polarPoint(cx, cy, radius, end);
  const large = end - start > Math.PI ? 1 : 0;
  return `M${p0.x.toFixed(2)},${p0.y.toFixed(2)} A${radius.toFixed(2)},${radius.toFixed(2)} 0 ${large} 1 ${p1.x.toFixed(2)},${p1.y.toFixed(2)}`;
}
