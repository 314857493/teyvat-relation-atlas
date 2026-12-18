# 提瓦特关系图谱 · Teyvat Relation Atlas

以《原神》全部可玩角色为节点的关系图谱。默认是一张**圆心三人组 + 三层同心圆环**的弧长连接图：空、荧、派蒙在圆心，旧地区在内、新地区在外，关系弧线穿过圆环；也可以一键切换为线性弧长连接图。

> 非官方粉丝整理，含剧情剧透。角色、名称与素材版权归 HoYoverse / miHoYo 及原权利方所有。

仓库：<https://github.com/314857493/teyvat-relation-atlas>

![提瓦特关系图谱预览](docs/preview.png)

## 功能

- **129 位角色**：全部可玩角色，加上旅行者兄妹「空 / 荧」、派蒙与千星奇域人偶；不含 NPC。
- **804 条关系**：315 条人工整理的核心关系 + 489 条角色语音「关于…」提及；可分别开关。
- **7 类关系**：家人、师徒、伙伴、对手、同僚、羁绊、语音提及，按颜色区分，可逐类过滤；图例计数随地区筛选联动。
- **地区聚焦**：全部、旅行者、蒙德、璃月、稻妻、须弥、枫丹、纳塔、挪德卡莱、至冬、其他。
- **头像节点**：176px 圆形头像，元素色描边；悬停高亮邻接关系，点击打开关系档案。
- **弧线可直接操作**：悬停任意一条弧线即高亮该关系并显示「谁 ↔ 谁 · 关系 · 出处」，点击打开关系档案，完整阅读双向语音原文。
- **关系档案弹窗**：三种打开方式 —— 点图上的弧线、点面板里每条关系右侧的「详情」、或用任意角色面板里的「查看与另一位角色的关系」再点第二个人。弹窗并列双方的语音原文；两人之间没有收录关系时会明确说明，而不是静默无反应。
- **关系链查询**：任选两位角色，在当前开启的关系类型上找出最短关系链；弹窗逐跳列出人物与关系标签（点关系可打开关系档案看原文与出处），关闭后在图上高亮整条路径并显示顶部横幅；无路可走时可一键恢复核心关系重查。分享链接会用 `path` 参数还原同一条关系链，线性模式下可一键切到环形图看全链。
- **主题群像**：尘世七执政、愚人众执行官、西风骑士团、璃月仙家、壁炉之家、魔女与猎人、社奉行七个主题；选中后只保留主题成员与成员间的关系，环形模式下使用单环放大布局。主题可叠加环形 / 线性与关系类型筛选，`theme` 会写入 URL。
- **双向联动**：左侧悬停关系行会同时点亮图上对应节点与那一条弧线；顶部「语音提及」开关与角色面板的展开状态保持一致。
- **语音证据**：每条关系保留语音原文/整理说明与来源链接，档案中完整展示、不再截断；角色面板提供 Biligame 与 Project Amber 直达链接。
- **横向探索**：全图约 7,800px 宽，支持滚轮横向浏览、拖拽平移、迷你地图跳转、搜索定位；线性模式下列表跟随滚动。
- **可分享的状态**：`char` / `nation` / `theme` / `layout` / `show` / `path` 均写入 URL，刷新、复制链接、浏览器前进后退都能还原同一张图。
- **移动端**：窄屏默认使用可横向滚动的线性图，避免把 129 人挤进小圆环；选中角色后一跳邻居常驻显示名字，并提供固定的「回到图谱」按钮，无需手动上滑返回。
- **JSON 下载**：在「数据与来源」中可下载完整角色与关系数据。

### 头像体积

头像统一以 **WebP q82 / 176px** 提供：PNG 版共 5.94MB，WebP 只有 1.09MB（**18%**），
4G 下全部 129 张头像就绪时间从 33s 降到约 3s。图上的节点实际只渲染 14–59px，
面板头像 78px，176px 已有充足余量。重新抓数据时 `fetch-data.mjs` 会把 PNG 源图写到 `data/avatar-src/`（不入库），把 WebP 写到 `public/avatars/`，
也可以单独执行：

```bash
node scripts/optimize-avatars.mjs   # 由 data/avatar-src 的 PNG 批量生成 WebP（幂等）
```

## 运行

```bash
pnpm install
pnpm dev        # http://127.0.0.1:5178
pnpm build      # 生产构建到 dist/
pnpm preview    # 预览生产构建
pnpm test       # 数据口径、主题成员与关系完整性检查
```

重新抓取/整理数据：

```bash
pnpm data
```

`pnpm data` 会复用 `data/cache/` 中已有的本地缓存，只补齐新增角色；需要强制重拉全部角色资料时执行 `pnpm data:fresh`，它会用缓存击穿参数绕开 Yatta 可能返回的旧 CDN 名单。

> 数据脚本会访问 Project Amber / Yatta 的公开 API，并把 WebP 头像写入 `public/avatars/`、PNG 源图保留在 `data/avatar-src/`。请遵守来源站点的使用条款，仅用于非商业的学习与研究。

## 数据与来源

| 来源 | 用途 | 链接 |
| --- | --- | --- |
| 原神 Biligame WIKI | 角色条目、角色故事与设定核对 | <https://wiki.biligame.com/ys/> |
| Project Amber / Yatta | 角色基础资料、头像、角色语音（额外收录） | <https://gi.yatta.moe/> |
| 米游社 · 观测枢 | 官方设定与剧情参考 | <https://baike.mihoyo.com/ys/obc/> |
| GraphLink 原神人物关系图 | 人物关系参考与交叉核对（额外收录） | <https://github.com/Houraiji/genshin-lore-graph> |
| 《原神》游戏内文本 | 主线、角色故事、活动剧情、角色语音 | <https://ys.mihoyo.com/> |

### 关系如何整理

1. **角色范围**：从 Project Amber 的 `avatar` 列表取得 126 个非旅行者条目，加上旅行者兄妹「空 / 荧」与派蒙，共 129 个节点。
2. **核心关系**：人工整理 315 条，参考角色故事、主线剧情、活动剧情与角色语音；每条关系带 `label`、`note`、`provenance` 与 `provenanceUrl`。
3. **语音提及**：抓取每个角色的 `avatarFetter` 数据，从「关于…」语音中匹配可玩角色名（含「公子」「散兵」「仆人」等别名），双向提及合并为一条边。
4. **分类**：核心关系按家人 / 师徒 / 伙伴 / 对手 / 同僚 / 羁绊归类；未归类的语音提及单独作为灰色「语音提及」层，默认关闭。
5. **排序**：按地区顺序与实装时间排列；默认圆心为旅行者三人组（空 / 荧 / 派蒙），内环为蒙德，中环为璃月 / 稻妻，外环为须弥 — 至冬。线性模式下按地区与实装时间排成一条轴。

### 数据字段

`src/data/characters.json`

```json
{
  "id": "10000030",
  "name": "钟离",
  "en": "Zhongli",
  "avatar": "avatars/UI_AvatarIcon_Zhongli.png",
  "nation": "璃月",
  "element": "岩",
  "rarity": 5,
  "degree": 25,
  "sources": [{ "label": "Biligame WIKI", "url": "..." }]
}
```

`src/data/relations.json`

```json
{
  "source": "钟离",
  "target": "胡桃",
  "category": "colleague",
  "label": "往生堂",
  "note": "客卿与堂主。",
  "provenance": "角色语音",
  "provenanceUrl": "https://gi.yatta.moe/chs/archive/avatar/10000030",
  "curated": true,
  "evidence": "关于胡桃…",
  "quotes": [{ "from": "钟离", "title": "关于胡桃…", "text": "..." }]
}
```

## 技术实现

- **Vite 8** + 原生 JavaScript，无前端框架。
- **@antv/g2 5.4** 负责弧线与基线；采用 G2 的 `path` mark，把同类弧线合并为一条 SVG path，基线使用 `line` mark。
- G2 使用 **SVG renderer** 输出弧线，避免部分环境 Canvas 不可见或字体/缩放导致弧线消失；核心关系线宽约 1.4–1.8px（语音提及 0.8px），短跨度使用更明显的半圆弧顶。
- 筛选关系类型时只重绘弧线层，不重建 129 个头像 DOM；同时关闭 G2 动画，单次分类切换约 50–70ms。
- 节点、头像、地区分段与交互层由 DOM/SVG 叠加，保证头像清晰、命中区域稳定，并让 G2 专注绘制弧长连接图。
- **弧线命中**：G2 把同类弧线合并为 7 条 path 之后，单条关系失去了自己的 DOM 命中区域。因此命中检测不依赖 SVG 事件，而是在 `geometry.js` 里预计算每条弧线的屏幕采样点与包围盒（`buildArcHitIndex`），指针移动时先按包围盒预筛，再做点到线段的最近距离判断（`pickArc`）。804 条弧线的求交稳定在亚毫秒级，且短弧优先命中。
- **状态与历史**：`updateUrlState({ push })` 统一维护 `char` / `nation` / `theme` / `layout` / `show` / `path` 六个参数。切换角色、地区、主题与关系链写入历史记录，`popstate` 时由 `restoreFromHistory()` 还原（包括筛选层变化时的弧线重绘与连续后退排队），因此浏览器后退回到上一个视图而不是离开站点。
- **弧线 path 压缩**：早期把 26–56 个采样点全写成 `L`，整图 path 字符串约 190KB。改为二次贝塞尔（`fitQuadSegments`）：环形每条只需 1 段，数学上无损；线性每条 4–6 段，最大偏差 0.84px。整图降到约 11–37KB，端点始终精确落在节点圆心上。
- **悬停性能**：弧线命中会一次性切换 129 个节点的 class。实测只要保留节点的 `transform / box-shadow` 过渡，每帧就要重新 rasterize 整图，p95 从 17ms 劣化到 128ms；高亮弧用 `drop-shadow` 更会到 258ms。最终方案是「悬停期间禁用节点过渡 + 高亮改用双层描边 ✕ 不用 filter」，p95 稳定在 18ms。
- **键盘可达性**：129 个节点采用 roving tabindex，只有当前焦点节点是 `tabindex=0`，Tab 一次即可离开图谱；节点间用方向键移动（线性按 x 轴，环形按极角环绕）。
- **按需加载 G2**：`@antv/g2` + `@antv/g-svg` 合计约 400KB gzip，但首屏真正必需的是 129 个头像节点。改为动态 `import()` 后主 chunk 约 **252KB gzip**；节点 DOM 一就绪就撤掉 loading 遮罩并可交互，底部显示「正在绘制关系弧线…」，弧线就绪即自动隐藏。G2 chunk 加载失败时会保留可见的错误提示和重试按钮，不会把失败 Promise 永久缓存。
- 布局与弧线采样在 `src/geometry.js`；G2 封装在 `src/arc-chart.js`；UI 与交互在 `src/main.js`。

## 项目结构

```text
.
├── data/                     # 原始抓取数据与人工整理关系
│   ├── characters.raw.json   # fetch-data 的抓取结果（含语音原文）
│   ├── relations.curated.json# 人工整理的 315 条核心关系
│   ├── avatar-src/           # PNG 头像源图（本地生成，不入库）
│   └── raw/                  # GraphLink 参考快照，仅作交叉核对，不被构建读取
├── public/avatars/           # 圆形角色头像（WebP，PNG 源文件不入库）
├── scripts/
│   ├── fetch-data.mjs        # 抓取角色、语音与头像
│   ├── build-app-data.mjs    # 合并人工关系并产出 src/data
│   ├── optimize-avatars.mjs  # PNG → WebP 批量转换
│   └── preview.mjs           # 生成 docs/preview.png
├── src/
│   ├── arc-chart.js        # G2 SVG 弧线
│   ├── geometry.js         # 线性 / 环形布局与弧线采样
│   ├── themes.js           # 主题群像的成员表与说明
│   ├── main.js
│   ├── style.css
│   └── data/
├── index.html
└── README.md
```

## 已知局限

- 语音「提及」不等于亲密关系，只表示该角色在语音中谈到对方；默认关闭这一层。
- 部分关系（尤其跨地区、新角色）为整理者根据语音与剧情推断，已在 `note` 中说明；如发现错误欢迎修正 `data/relations.curated.json` 后重新执行 `pnpm data`。
- 数据截至 **2026-12-18**，不保证与后续游戏版本同步。
- 本图谱不包含 NPC、组织、地点与事件节点；这些适合用另一张知识图谱呈现。

## 在线部署（可选）

仓库不包含任何线上服务器地址或登录凭据。部署脚本通过环境变量连接目标主机，目标机需要可用的 SSH 免密登录与 Docker：

```bash
pnpm build
HOST=your-server.example SSH_USER=ubuntu PORT=31486 bash deploy/deploy.sh
```

脚本会通过 SSH/rsync 上传 `dist/`，重建 `teyvat-relation-atlas` 的 Caddy 容器，并做一次 HTTP 校验。也可以按需在自己的反向代理后启用 HTTPS。
