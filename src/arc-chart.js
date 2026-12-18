import { CATEGORIES, arcToPath } from './geometry.js';

/**
 * G2 与 SVG renderer 采用动态引入。
 *
 * 这两个包合计约 385KB gzip，占整个 bundle 的 62%，而首屏真正必需的是
 * 129 个头像节点；弧线可以晚一步出现。静态 import 会把它们塞进主 chunk，
 * 下载解析完之前页面一片空白（3G 下实测 3.2s）。改为按需加载后，
 * 主 chunk 先跑起来画节点，弧线在后台补上。
 */
let g2Promise = null;
function loadG2() {
  if (!g2Promise) {
    g2Promise = Promise.all([import('@antv/g2'), import('@antv/g-svg')])
      .then(([g2, gsvg]) => ({ Chart: g2.Chart, Renderer: gsvg.Renderer }))
      .catch((error) => {
        // 网络抖动 / 部署切换时，不能让一次 rejected Promise 永久占位。
        g2Promise = null;
        throw error;
      });
  }
  return g2Promise;
}

/**
 * 预热 G2。首屏节点渲染完成后调用，让弧线尽早补上，
 * 避免用户第一次切换筛选时才等库加载。
 */
export function preloadArcChart() {
  loadG2().catch(() => {});
}

/*
 * 弧线视觉权重。
 *
 * 129 个头像 + 315 条核心弧线时，弧线一旦偏亮就会盖过头像、整张图显得“毛”。
 * 这里统一收细约 20%、降低不透明度，让头像回到视觉主体，弧线退为关系底纹；
 * 悬停时再由高亮层把单条弧线提起来，对比反而更清楚。
 */
const STYLES = {
  family: { width: 1.8, opacity: 0.5 },
  mentor: { width: 1.7, opacity: 0.46 },
  friend: { width: 1.6, opacity: 0.42 },
  rival: { width: 1.75, opacity: 0.48 },
  colleague: { width: 1.4, opacity: 0.34 },
  bond: { width: 1.6, opacity: 0.4 },
  mention: { width: 0.8, opacity: 0.11 },
};

/**
 * AntV G2 弧长连接图渲染器。
 *
 * 节点、头像与地区分段由 DOM 叠层绘制，G2 负责最核心的弧线与基线。
 * 这样既保留了 G2 的弧长连接图语法，也能让头像在任意缩放下保持清晰。
 */
export async function renderArcChart(container, { width, height, baseline, arcs, existing }) {
  const { Chart, Renderer } = await loadG2();
  if (existing) existing.destroy();

  const children = [];

  if (baseline != null) {
    children.push({
      type: 'line',
      data: [
        { x: 34, y: baseline },
        { x: width - 34, y: baseline },
      ],
      encode: { x: 'x', y: 'y' },
      tooltip: false,
      animate: false,
      style: {
        stroke: 'rgba(231,194,125,0.6)',
        lineWidth: 1.2,
      },
    });
  }

  for (const cat of CATEGORIES) {
    const group = arcs.filter((arc) => arc.category === cat.id);
    if (!group.length) continue;
    const style = STYLES[cat.id] || STYLES.mention;
    // One SVG path per category: G2's path mark accepts an SVG path string
    // containing multiple subpaths, so hundreds of arcs become 7 paths
    // instead of hundreds of DOM nodes.
    const d = group.map((arc) => arcToPath(arc, height)).join(' ');
    children.push({
      type: 'path',
      data: [{ d }],
      encode: { d: 'd' },
      tooltip: false,
      animate: false,
      style: {
        stroke: cat.color,
        fill: 'none',
        lineWidth: style.width,
        opacity: style.opacity,
        lineCap: 'round',
        lineJoin: 'round',
      },
    });
  }

  const chart = new Chart({
    container,
    width,
    height,
    autoFit: false,
    padding: 0,
    margin: 0,
    renderer: new Renderer(),
    devicePixelRatio: Math.min(2, window.devicePixelRatio || 1),
  });

  chart.options({
    type: 'view',
    width,
    height,
    autoFit: false,
    padding: 0,
    margin: 0,
    axis: false,
    legend: false,
    tooltip: false,
    animate: false,
    interaction: { tooltip: false },
    scale: {
      x: { domain: [0, width], nice: false, zero: false },
      y: { domain: [0, height], nice: false, zero: false },
    },
    children,
  });

  await chart.render();
  return chart;
}
