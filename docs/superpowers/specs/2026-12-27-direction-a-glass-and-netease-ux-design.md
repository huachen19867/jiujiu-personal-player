# 99新自用唱机 · 花音电台 — 方向 A 毛玻璃视觉重塑与网易云级舒适体验设计规范

> **定稿状态**：已由用户拍板选定 **方向 A（暗夜黑胶 × 琥珀流光 & 宣纸暖雾日间毛玻璃）**。
> **像素级交互视觉参考**：请务必先阅读并对照本仓库内已实机验证的交互原型 [docs/preview/redesign-showcase.html](../../preview/redesign-showcase.html)，严格沿用其毛玻璃光学参数、深浅双模式色彩关系、封面弥散投影、黑胶唱针动效与景深模糊歌词质感。

---

## 1. 核心目标与工程红线

### 1.1 目标
1. **视觉全面高级化**：告别现有实心色块与静态单调底色，落地三层光学毛玻璃体系（动态封面取色流光底景 + 磨砂玻璃容器与顶部高光内描边 + 悬浮磨砂播放舱与全屏沉浸页），兼顾暗夜与日间双模式。
2. **补齐网易云级高频舒适体验**：围绕「沉浸全屏播放页、内嵌封面与景深同步歌词、播放队列与下一首插播、本地红心喜欢与智能分组、全局睡眠定时、定位当前曲目、撤回式轻提示、桌面快捷键与听感淡入淡出」补齐日常听歌闭环。

### 1.2 硬性工程约束（不可违背）
- **零回归**：保持现有本地大歌库（含 4,000+ 首虚拟滚动）、Android MediaStore 扫描、APE 按需解码、Media3 后台服务、41 台花音电台与 23 档播客全部可用，既有 93 条单测全部维持通过并为新功能补测。
- **双端与离线兼容**：`npm run build` 产出的 `dist` 与根目录双击即用的 `portable`（`file://` 协议）必须零报错运行，禁止依赖外网字体 CDN 或自建后端服务。
- **性能与内存安全**：
  - 提供「毛玻璃质感 / 轻量省电」设置开关（`data-glass="on" | "off"`），中低端 Android WebView 可一键关闭 `backdrop-filter` 与流光动画以维持 60fps；遵循 `prefers-reduced-motion: reduce`。
  - 大歌库封面严格**按需懒解析 + LRU 缓存 + 释放 `blob:` URL**，严禁导入 4,000 首歌时一次性全量解析导致 WebView OOM。
- **编码规范**：所有新增/修改源码与文档严格 UTF-8 无乱码，交付前必须跑通 `npm run check:encoding`、`npm test -- --run`、`npm run build`。

---

## 2. 方向 A 视觉设计体系（对齐 `docs/preview/redesign-showcase.html`）

### 2.1 三层光学架构
- **Layer 0 · 动态流光底景（`.ambient-canvas` + `.grain`）**：
  - 3 枚超大半径高斯模糊光斑（`filter: blur(110px)`，低饱和度，缓慢漂移），颜色由当前正在播放的歌曲封面 / 电台封面 / 播客封面通过零依赖 Canvas 16×16 量化采样提取主辅色动态更新（`transition: background 1.1s ease`）。
  - 叠加 3% 不透明度极细微噪点层（内联 SVG `feTurbulence`）消除暗色渐变色带。
- **Layer 1 · 磨砂玻璃导航与内容容器**：
  - 顶栏 `.site-header` 升级为**吸顶圆角磨砂玻璃导航栏**（`position: sticky`，含胶囊态主导航、带 `Ctrl K` 提示的玻璃搜歌入口、全局睡眠定时、日夜切换、反馈面板）。
  - 保留现有「顶部 Hero 大卡（本地黑胶唱机 / 电台冬夜插画）」温润器物骨架，在 Hero 右侧增加带彩色弥散投影的悬浮封面入口（点击展开全屏沉浸页）；所有列表容器、弹窗（`SongSearchModal`、`PlaylistPicker`、`RotationSettings`、`ProfilePanel`）统一改为毛玻璃材质。
- **Layer 2 · 全局常驻磨砂玻璃播放舱（`.dock`）**：
  - 取代旧版仅滚过 Hero 才突然弹出的实心 `.mini-dock`，全站底部常驻半透明磨砂玻璃播放舱（`blur(36px) saturate(190%)`）。
  - 舱体顶部嵌 3px 实时进度光条，悬停平滑加粗至 6px 并显示**悬浮精确时间气泡（Seek Tooltip）**；左侧为带彩色弥散投影的封面 + 歌名/歌手（点击展开全屏页），中间为上下首与渐变主播放键，右侧为时间、睡眠定时徽章、队列抽屉按钮、全屏展开按钮与音量控制。

### 2.2 核心 CSS Token 规范

```css
:root {
  --ease-spring: cubic-bezier(0.22, 1, 0.36, 1);
  --bg-page: #0c0f16;
  --glass-1: rgba(24, 28, 40, 0.56);
  --glass-2: rgba(30, 35, 50, 0.68);
  --glass-strong: rgba(20, 24, 34, 0.78);
  --glass-hover: rgba(255, 255, 255, 0.08);
  --border: rgba(255, 255, 255, 0.11);
  --border-strong: rgba(255, 255, 255, 0.18);
  --specular: inset 0 1px 0 rgba(255, 255, 255, 0.16);
  --accent: #ffc494;
  --accent-2: #ff9c6e;
  --accent-ink: #2b180e;
  --accent-soft: rgba(255, 196, 148, 0.15);
  --heart: #ff5e7e;
  --blur-sm: blur(18px) saturate(165%);
  --blur-md: blur(26px) saturate(185%);
  --blur-lg: blur(42px) saturate(200%);
}

:root[data-theme="day"] {
  --bg-page: #f6efe7;
  --glass-1: rgba(255, 252, 247, 0.62);
  --glass-2: rgba(255, 253, 249, 0.76);
  --glass-strong: rgba(255, 252, 248, 0.84);
  --glass-hover: rgba(120, 62, 28, 0.06);
  --border: rgba(110, 58, 28, 0.11);
  --border-strong: rgba(110, 58, 28, 0.20);
  --specular: inset 0 1px 0 rgba(255, 255, 255, 0.85);
  --accent: #b54d2a;
  --accent-2: #d6683c;
  --accent-ink: #fffaf5;
  --accent-soft: rgba(181, 77, 42, 0.12);
  --heart: #e23e60;
}
```

### 2.3 微交互与视觉打磨细节
- **封面弥散投影（Cover Glow）**：在封面下方叠加同图 `filter: blur(24px) saturate(180%); opacity: 0.45~0.58`，取代脏灰阴影。
- **正在播放动态指示**：歌曲列表当前播放行序号位显示 3 柱跳动音波（`.eq`，暂停时平滑静止）。
- **按钮与弹窗触感**：按钮按下 `transform: scale(0.96)`，弹层/抽屉统一使用 `var(--ease-spring)` 阻尼过渡。
- **消灭浏览器原生 `window.confirm`**：`Playlist.tsx` 中删除单曲改为毛玻璃 **Undo Toast（5 秒内一键撤销）**；清空歌单与批量删除改为统一毛玻璃确认 Modal。

---

## 3. 网易云级舒适功能清单与代码落点

### 3.1 沉浸式全屏播放页（新增 `src/components/ImmersivePlayer.tsx`）
- **触发**：点击底部播放舱封面/歌曲区、Hero 悬浮封面，或按快捷键 `L` 丝滑滑出；桌面端左右分栏，移动端支持下拉手势或顶部按钮收起，封面支持左右滑动切歌。
- **双舞台模式切换**：
  1. **黑胶唱针模式（默认）**：带细微锥形反光与纹理的黑胶唱片随播放缓速旋转（暂停停转），顶部金属唱针（SVG）随播放/暂停平滑落盘与抬起（`rotate(-3deg)` ↔ `rotate(-28deg)`）。
  2. **极简流光封面模式**：Apple Music 风格大尺寸圆角封面 + 呼吸彩色光晕。
- **三音源适配**：本地音乐显示封面 + 歌词/音频格式信息；花音电台显示电台封面 + 实时曲名 + 收藏星标；播客显示节目封面 + 单集简介 + 倍速/快进退 15s 控制。

### 3.2 内嵌封面提取与景深同步歌词（新增 `src/lib/audioMetadata.ts`、`src/lib/lrcParser.ts`）
- **标签与封面解析**：引入纯前端轻量包（如 `music-metadata` 或手写轻量 ID3v2/FLAC picture 解析器，注意检查 `portable` 打包体积），对当前播放歌曲与可视区歌曲懒解析专辑封面、歌手、专辑与内嵌 `USLT`/`LYRICS` 歌词；同步支持用户导入同名 `.lrc` 文件并自动按歌名匹配关联。
- **景深模糊滚动歌词**：当前句放大高亮（`scale(1.08)` + 微光投影），相邻句柔和淡化，远行施加 `filter: blur(1.4px)` 营造景深；自动居中平滑滚动，**点击任意一句歌词直接 `seek` 到对应时间戳**；无歌词时优雅显示「纯音乐 / 暂无歌词」并提供「导入 .lrc」快捷按钮。

### 3.3 「接下来播放」毛玻璃队列抽屉 & 「下一首播放」插队（扩展 `src/lib/playbackQueue.ts`、`src/hooks/useMusicPlayer.ts`、新增 `src/components/QueueDrawer.tsx`）
- 在播放状态中维护显式 `upNextIds`（插队列表）与可预览的当前播放序列，确保随机/多歌单混播时用户能随时看到“下一首到底是谁”。
- 每首歌曲（主歌单与搜索弹窗结果）均支持一键「下一首播放」插入当前曲之后；队列抽屉支持点播、移出队列、拖拽调序（或上移/下移）与清空插队。

### 3.4 本地红心喜欢 & 智能视图（扩展 `src/types/music.ts`、`src/lib/storage.ts`）
- 在 `Song` / `StoredSong` 新增可选 `liked?: boolean`、`addedAt?: number`、`lastPlayedAt?: number`（向后兼容旧版存储 JSON，缺省安全回退）。
- 列表行与播放舱均配备弹性红心按钮，自动汇聚为虚拟/置顶视图「我喜欢的音乐」；同时在本地音乐区提供轻量视图切换：「歌单 / 最近播放 / 歌手与专辑（封面墙）」。

### 3.5 列表顺手细节与克制操作栏（改造 `src/components/Playlist.tsx`、`src/components/Toast.tsx`）
- 歌曲行收起裸露删除按钮，改为：**红心 + 下一首插播 + `···` 更多菜单**（加入其他歌单、查看格式/大小/时长信息、移出歌单）。
- 列表工具条新增：**「定位当前播放」**（滚动到正在播放歌曲并触发 1.2s 高亮脉冲，虚拟列表同步计算 `scrollTop = index * ROW_HEIGHT`）、**「排序」**（默认 / 歌名 / 歌手 / 时长 / 最近导入）。
- 桌面端支持将音频文件或 `.lrc` 直接拖放进窗口导入。

### 3.6 全局睡眠定时 + 听感平滑 + 快捷键与 Media Session
- **全局睡眠定时**：将原电台专属定时提升至顶层（`src/hooks/useSleepTimer.ts`），统一覆盖本地音乐、电台与播客，支持预设（15 / 30 / 45 / 60 分钟）、自定义分钟以及 **「播完当前曲目 / 单集后停止」**。
- **切歌与暂停淡入淡出**：Web Audio / `HTMLAudioElement` 暂停与切歌增加 200~250ms 音量斜坡淡出/淡入，消除生硬截断；网页端提供可选轻量 Web Audio EQ 预设（原声 / 温暖人声 / 深夜低音 / 轻柔现场，默认原声直通，避免跨域电台流因 CORS 静音）。
- **快捷键 & Media Session API**：
  - 非输入焦点下绑定：`Space`（播放/暂停）、`←/→`（快退/快进 5s）、`Ctrl+←/→`（上下首）、`↑/↓`（音量 ±5%）、`M`（静音）、`L`（全屏歌词页）、`Q`（播放队列抽屉）、`Ctrl+K`（全局搜索）、`Esc`（关闭浮层）。
  - 接入 `navigator.mediaSession` 同步当前歌曲/电台/播客标题、作者、封面与硬件媒体键控制。

---

## 4. 推荐分步实施与验收清单（供执行阶段逐项核对）

### Step 1：视觉毛玻璃基座与全局播放舱
- 落地方向 A 双模式毛玻璃 Token、`AmbientBackground`（含封面 Canvas 取色与 `data-glass` 开关）、吸顶玻璃顶栏、全局常驻磨砂播放舱（含悬停时间气泡进度条）、Undo Toast 与毛玻璃弹窗替换全部 `window.confirm`。

### Step 2：网易云核心三件套
- 落地 `ImmersivePlayer`（黑胶唱针 / 流光封面双态）、内嵌封面与 `.lrc` 景深滚动歌词（点词跳转）、`QueueDrawer` 播放队列抽屉与「下一首播放」插队。

### Step 3：日常舒适度收尾
- 落地本地红心与「我喜欢的音乐 / 最近播放 / 歌手与专辑」、定位当前播放、歌单排序、拖放导入、全局睡眠定时（含播完当前曲停止）、切歌淡入淡出、快捷键与 Media Session。

### 验收门槛（缺一不可）
1. `npm run check:encoding` 通过（0 乱码）。
2. `npm test -- --run` 全部既有与新增单测通过。
3. `npm run build` 成功生成 `dist` 与可双击打开的 `portable`（无控制台报错）。
4. 实机浏览器截图目视验收：`1440×900` 与 `390×844` 下的暗夜玻璃、宣纸日间玻璃、全屏黑胶歌词页、队列抽屉以及 `data-glass="off"` 轻量回退态均无溢出、遮挡或对比度失效。
5. 同步更新 `docs/tech-log/tech-log.md` 记录改动、验证结果与遗留边界。
