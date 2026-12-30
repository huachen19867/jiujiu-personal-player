# 2026-06-14 技术日志

## 本地音乐播放器首版决策

工作区：`C:\AI\设计\陈话音乐`

初始状态：目录为空，不是 git 仓库。由于没有仓库，设计文档和实现计划暂时只能落盘，不能提交。后续如果要维护版本，需要先 `git init` 再补首次提交。

首版选择 Vite + React + TypeScript 做手机端 PWA，不直接做 Android APK。判断原因是本地多选音频和播放主线可以直接用浏览器能力验证，封装 App 会提前引入权限、构建链和真机安装成本。

本地导入采用双入口：手动多选文件作为稳定主路径，导入文件夹作为能力增强。文件夹导入依赖 `showDirectoryPicker` 和 File System Access API，移动端兼容性不稳定，所以必须有多选文件兜底。

持久化只保存歌单元数据和偏好，不保存音频文件本体，也不假设刷新后还能直接播放。原因是 `File` 对象和 object URL 只适合当前会话，移动浏览器对持久文件句柄、存储额度和隐私授权差异很大。

测试边界：纯函数优先覆盖音频过滤、队列规则和存储恢复；Hook 覆盖播放状态和列表变更；组件测试覆盖空列表、导入入口、模式切换和移除歌曲；最后用移动视口浏览器检查控件是否重叠。

# 2026-06-15 技术日志

## CC 可用性与播放器收尾验证

`cc -p --permission-mode dontAsk` 已能正常返回，最小探针输出 `CC_OK`。本机 `cc` 依赖 `C:\AI\设计\CC switch\app\cc-switch.exe` 提供的 `127.0.0.1:15721` 代理；代理运行时请求可完成，代理未运行时会反复连接 `/v1/messages`，表现为长时间卡住。PowerShell 5 里给 `cc` 传中文前需要设置 UTF-8 输出编码，否则中文会变成问号。

本轮让 `cc` 对播放器做了只读审查，实际采纳两项：多批导入同名歌曲会生成重复 `id`，以及 `@rollup/rollup-win32-x64-msvc` 不应作为项目直接依赖。`useMusicPlayer` 里 `isPlaying` 未加入切歌 effect 依赖这一条没有直接按建议改，因为把它加入依赖会在播放状态变化时重跑 effect，可能导致当前音频被重置；后续如果要整理这块，应该改为显式的 autoplay ref 或拆分 effect，并用回归测试保护。

重复 `id` 的根因是 `createSongsFromFiles` 每次调用都从数组下标 0 生成 `local-0-name`。修复方式是在 `src/lib/musicFiles.ts` 里优先使用 `crypto.randomUUID()`，不可用时使用时间戳加递增序列兜底，同时保留文件名 slug 方便调试。新增回归测试覆盖“分两次导入相同文件名时 id 不相同”。

验证结果：

- `npm test -- --run`：6 个测试文件、25 条用例通过。
- `npm run build`：TypeScript 和 Vite 8.0.16 生产构建通过，PWA service worker 正常生成。
- `npm audit`：0 vulnerabilities。
- Browser 移动视口 `390x844` 检查：页面无横向溢出，导入按钮和播放控件可见，文件夹导入失败时能显示回退提示。

已知边界：文件夹导入依赖浏览器的 File System Access API。部分手机浏览器没有该能力，或者自动化环境能看到 API 但调用失败，所以手动多选文件仍然是稳定主路径。

## 本地启动入口

新增 `start-player.cmd` 作为 Windows 双击入口。它在项目根目录执行，先检查 `127.0.0.1:5173` 是否已有监听；如果没有，就用 `npm run dev -- --host 127.0.0.1 --port 5173 --strictPort` 启动 Vite；随后打开 `http://127.0.0.1:5173/`。适用边界是本机已安装 Node.js/npm，且项目依赖已经通过 `npm install` 安装过。

## 播放器全链路改名

播放器名称定为“99新自用唱机”。用户可见品牌名集中到 `src/config/brand.ts` 的 `APP_BRAND.displayName`，PWA 短名使用“99新唱机”，npm 包名和浏览器存储 key 使用 ASCII 标识 `jiujiu-personal-player` / `jiujiu-personal-player-library-v1`，避免中文包名或 key 在工具链中带来兼容风险。

改名覆盖入口包括 `index.html` 标题和描述、`vite.config.ts` PWA manifest 与 `zh-CN` 语言标记、`src/components/NowPlaying.tsx` 顶部品牌、`src/lib/storage.ts` 本地存储 key、`public/manifest-icon.svg` 可访问名称、`package.json` 与 `package-lock.json` 包名、`README.md` 和 `start-player.cmd` 错误提示。新增回归点：`src/App.test.tsx` 锁定界面品牌名，`src/lib/storage.test.ts` 锁定新的 storage key。

本轮尝试让 `cc` 做只读优化建议审查时 30 秒超时，符合此前“代理未稳时会卡住”的边界；后续涉及较长审查可以先用 `cc -p` 最小探针确认代理可用，再交给它做辅助判断。

## 项目优化体检

本轮目标是回答“项目还有哪些地方可以优化”，未修改源码，只做只读审查、验证和日志沉淀。当前项目仍不是 git 仓库，根目录也没有 `.gitignore`，因此如果后续进入持续迭代，第一优先级应是初始化版本管理，并明确忽略 `node_modules/`、`dist/`、本地 Vite 日志等生成或运行产物。

验证结果：`npm test -- --run` 通过，6 个测试文件、25 条用例全绿；`npm run build` 通过，Vite 生产构建和 PWA service worker 正常生成；`npm audit --audit-level=moderate` 返回 0 vulnerabilities。`cc -p --permission-mode dontAsk` 只读优化审查请求 60 秒超时，仍符合此前记录的代理不稳边界，后续长审查前应先做 `CC_OK` 最小探针。

代码层面最值得优先看的点是持久化恢复体验：`useMusicPlayer` 读取了 `loadLibraryState()`，但当前只恢复音量和播放模式，`songs` 初始仍为空；同时保存 effect 会在挂载后把空歌单写回 localStorage，可能覆盖之前保存的元数据。由于音频 `File` 不能跨会话长期持有，合理目标不是自动恢复播放，而是在刷新后展示“上次歌单记录，需要重新授权文件”的状态，或者明确只保存偏好、不保存歌单，并同步调整 README、设计说明和测试。

产品体验层面可继续补：真实手机导入大批文件时的加载状态、目录递归导入失败时的更细原因提示、长歌单搜索/定位、当前播放歌曲滚动到可见区域、以及媒体会话能力（锁屏/通知栏标题与播放控制）。这些都不影响首版可用性，但会明显提升自用播放器的长期顺手程度。

工程维护层面可补 lint/format/typecheck 脚本拆分和 CI 思路。当前 `build` 已包含 `tsc -b`，但没有单独 `typecheck`、`lint`、`format` 命令；当项目继续加歌词、封面、媒体会话或安装包阶段时，单靠测试和手动浏览器检查会越来越吃力。适用边界是：首版小项目可以先不引入复杂规范，但进入第二阶段前应补最小工程护栏。

### Claude 入口补测

老板提示 `claude` 入口也能调 CC 后，补测发现：`claude --help` 正常返回，`claude -p --permission-mode dontAsk "只输出 CLAUDE_OK"` 约 6 秒返回 `CLAUDE_OK`，说明 `claude` 命令本身可用。使用 `claude -p --permission-mode dontAsk` 让它自行做完整只读项目审查时 120 秒超时，和 `cc` 的长审查卡住表现类似；但用 `claude -p --permission-mode dontAsk --tools=` 并在 prompt 中直接提供项目摘要时，约 14 秒可返回优化建议。

后续适用边界：需要 Claude/CC 参与时，先跑最小探针；如果长审查超时，可改为由当前助手先收集文件摘要，再用 `claude --tools=` 做无工具辅助判断。对它关于“刷新后无缝继续播放”的建议要谨慎采纳，因为浏览器本地 `File` 授权和 object URL 不能可靠跨会话持久化，合理方案应是“恢复元数据并提示重新授权”或“明确只保存偏好”。

# 2026-06-16 技术日志

## 优化复查与工具入口验证

本轮目标是重新找一遍“99新自用唱机”的优化点。当前工作区为 `C:\AI\设计\自用99新唱机`，仍不是 git 仓库；README 的快速进入路径已从旧目录 `C:\AI\设计\陈话音乐` 修正为当前目录，避免后续启动指引误导。

验证命令与结果：`npm test -- --run` 通过，6 个测试文件、25 条用例全绿；`npm run build` 通过，产物约 `205.22 KiB` 预缓存；`npm audit --audit-level=moderate` 返回 0 vulnerabilities；Browser 后台移动视口 `390x844` 检查无横向溢出，首屏按钮和播放控件可见，控制台未见 warn/error。

`claude --help` 能正常返回，说明 claudecode 入口存在；但 `claude -p --permission-mode dontAsk --tools= "只输出 CLAUDE_OK"` 与 `cc -p --permission-mode dontAsk --tools= "只输出 CC_OK"` 本轮分别在 30 秒和 60 秒内超时，判断仍是模型请求链路/代理不稳，不适合作为本轮审查主依据。ZCode 入口位于 `C:\AI\Zai\ZCode\ZCode.exe`，开始菜单快捷方式存在；用隐藏窗口探针调用 `--version` 时会启动桌面主程序而不是 CLI 快速返回，5 秒后已停止探针进程。日志显示当前 ZCode 为 `3.0.1`，本机已有 `3.1.0` 更新包待安装；这属于工具环境优化，不能在项目任务中自动安装。

优先优化判断：第一优先级仍是持久化恢复语义。`useMusicPlayer` 读取了 `loadLibraryState()`，但只使用音量和播放模式；`songs` 初始为空，挂载后的保存 effect 会把空歌单写回 localStorage，可能覆盖上次保存的歌曲元数据。合理方案不是恢复 object URL 自动播放，而是二选一：要么恢复元数据并显示“需要重新授权文件”的待恢复列表，要么明确改成只保存偏好，并删除“歌单元数据可保存”的产品承诺。实施时应补测试：已有 localStorage 时首次挂载不得误清空保存记录。

第二优先级是歌单点击语义。`Playlist` 的按钮可访问名称是“播放 某歌”，但 `playSong` 当前只设置 `currentIndex`，在暂停状态下点击歌曲不会真正调用 `audio.play()`。后续修复可以把动作拆成“选择歌曲”和“选择并播放”，或引入显式 autoplay ref，避免把 `isPlaying` 直接塞进切歌 effect 依赖造成音频重置。需要补回归测试：暂停状态点击歌单播放按钮应启动播放；播放中切歌仍能继续播放且不重复重置。

工程护栏方面，项目已有测试、构建和审计，但缺少 `.gitignore`、git 初始提交、单独的 `typecheck`/`lint`/`format` 脚本。进入第二阶段（歌词、封面、媒体会话、安装包）前，应先补最小版本管理和格式检查；否则 `node_modules/`、`dist/`、本地 Vite/ZCode 探针日志这类生成物容易混入人工整理。

依赖方面，`npm outdated --json` 显示可评估的升级包括 `@vitejs/plugin-react` 6、`jsdom` 29、`lucide-react` 1、`typescript` 6，以及 `vitest` 4.1.9 patch。大版本升级可能改变编译、测试环境或图标导出，不建议混在产品优化里顺手做；比较稳的切法是先补 git，再单独开一次“依赖升级体检”，每升一组跑 `npm test -- --run` 和 `npm run build`。

体验增强可排在持久化和点歌语义之后：大批量目录导入时增加 loading/数量反馈和可取消状态；长歌单增加搜索或当前歌曲定位；播放中把当前歌曲滚入可见区域；补 Media Session API，让锁屏/通知栏显示标题并支持系统播放控制。CSS 里标题字号使用 `clamp(1.55rem, 8vw, 2.45rem)`，空列表移动视口实测无溢出，但后续处理极长歌名时建议改成更稳定的行数和容器约束。

## 持久化与点歌体验优化

本轮修复两个高优先级体验问题。第一，`useMusicPlayer` 首次挂载时不再把空的当前会话歌单直接覆盖到 localStorage；如果上次保存过歌单元数据，刷新后会保留记录，并在导入区提示“上次歌单有 N 首，重新选歌授权后才能播放”。这个设计继续遵守浏览器限制：不尝试持久化 `File` 或 object URL，只保留可序列化元数据和偏好。

第二，歌单行里的“播放某歌”按钮现在符合语义：暂停状态点击另一首歌会切换到该歌并调用 `audio.play()`；点击当前歌且未播放时也会启动播放。实现上使用 `playSelectedSongRef` 标记“下一次切歌后播放”，避免把 `isPlaying` 加进切歌 effect 依赖后造成音频源重复重置。

回归测试按 TDD 先红后绿补了 3 条：已有 localStorage 时首次挂载不得清空旧歌单元数据；刷新后界面显示重新授权提示；暂停状态从歌单点歌会真正播放。验证结果：`npm test -- src/hooks/useMusicPlayer.test.tsx --run` 8 条通过；`npm test -- src/App.test.tsx --run` 6 条通过；`npm test -- --run` 6 个测试文件、28 条用例全绿；`npm run build` 通过；`npm audit --audit-level=moderate` 返回 0 vulnerabilities。Browser 后台移动视口 `390x844` 冒烟检查无横向溢出、首屏控件可见、控制台未见 warn/error。Browser 的只读页面脚本环境无法写入 `localStorage`，所以“恢复提示带存储数据”的浏览器分支以组件测试覆盖为准。

工具辅助记录：本轮按要求调用了 claudecode 和 ZCode。`cc -p --permission-mode dontAsk --tools=` 在 180 秒预算内有响应，但输出停在其内部工具调用文本，不适合直接采纳；ZCode 位于 `C:\AI\Zai\ZCode\ZCode.exe`，隐藏窗口探针会启动桌面主程序而非 CLI 快速返回，5 秒后已停止探针进程。后续如果要让侧边栏 Claude Code 长时间审查，最好在 UI 里直接发任务并等待，不要依赖 `cc -p` 返回完整审查。

## 典雅黑胶视觉回调：去老年机感

本轮目标来自视觉反馈：上一版虽然保留了复古黑胶感，但黄铜色、窄手机壳、层层边框叠在一起后更像老年机/旧收音机，不如早期橙色元素有活力。因此本轮不再继续加重“怀旧”，而是把方向修正为黑漆唱机底色 + 暖橙交互点亮 + 桌面横向控制台。

主要修改集中在 `src/styles.css`，不改播放逻辑。关键判断是把颜色语义拆开：`--brass` 只保留给唱臂、唱片标签等装饰细节，新增 `--amber`/`--amber-hot` 承担播放按钮、导入按钮、进度条、当前播放行和可点击图标的交互语义。这样能留住黑胶的典雅，但避免所有东西都变成暗金铭牌。

布局上，移动端继续单列，但桌面端从固定约 430px 的手机壳改为约 980px 的双栏控制台：左侧是当前播放、导入和播放控制，右侧是歌单。这个改动解决了宽屏截图里“中间一台小设备”的问题，也更符合桌面本地播放器的使用场景。标题字体从偏老派的衬线回到更利落的无衬线，并移除了 `vw` 字号缩放，避免长标题和不同视口下出现不可控比例。

工具辅助记录：本轮 `claude -p` 局部只读审查在约 64 秒内返回，建议集中在恢复暖橙交互色、唱片中心暖色面积、当前曲目左侧橙色指示等点，已采纳其中适合当前方向的部分。ZCode `--version` 探针仍会启动 GUI 主程序而非 CLI 快速返回，5 秒后停止，不能作为自动审查结果来源。

验证结果：`npm test -- --run` 通过，6 个测试文件、28 条用例全绿；`npm run build` 通过，Vite/PWA 产物正常生成；`npm audit --audit-level=moderate` 返回 0 vulnerabilities。Browser 后台验证桌面 `1365x768` 与移动 `390x844` 两个视口均无横向溢出，控制台无 warn/error；桌面布局实际命中 `"player playlist" "import playlist" "transport playlist"` 双栏网格，移动端保持单列。

## 恢复橙色初版方向

老板继续反馈“完全不如最初一版”后，判断上一轮“典雅黑胶”方向本身就跑偏了：问题不只是颜色轻重，而是把“黑胶”从品牌隐喻误当成了界面主体，导致唱臂、实体唱机、横向控制台这些拟物元素不断覆盖掉最初橙色播放器的直接感。后续再做视觉优化时，除非明确要求，不应继续往实体唱机拟物上加码。

当前项目没有 git 仓库，也没有可直接恢复的旧 CSS 备份；`rg` 检查只找到当前 `src/styles.css` 和 manifest 图标里的橙色线索。因此本轮按现有 React 结构重建接近初版的橙黑移动播放器：`src/components/NowPlaying.tsx` 恢复使用 `lucide-react` 的 `Disc3` 图标，删除唱臂、唱片标签、唱针等 DOM；`src/styles.css` 整体回到橙色主视觉、深色面板、单列手机播放器布局。

视觉边界记录：橙色可以大面积出现在当前播放卡片和主播放按钮上，这是初版气质的核心；黑胶只保留为轻量唱片图标和纹理，不再做真实唱机。桌面端也恢复为居中的移动播放器形态，不再改成横向双栏控制台。这个选择牺牲一点桌面信息密度，但更贴近用户明确认可的版本。

工具辅助记录：`claude -p` 最小判断可正常返回，并确认应停止黑胶拟物、恢复早期橙色移动播放器方向；ZCode `--version` 探针仍会启动 GUI，5 秒后停止，不能作为 CLI 审查来源。

验证结果：`npm test -- --run` 通过，6 个测试文件、28 条用例全绿；`npm run build` 通过，CSS 产物约 `7.05 KiB`；`npm audit --audit-level=moderate` 返回 0 vulnerabilities；`rg "turntable|tonearm|record|vw|clamp\\(" src` 无命中，确认唱机拟物样式和视口字号缩放已撤掉。Browser 后台验证移动 `390x844` 和桌面 `1365x768` 均无横向溢出、控制台无 warn/error；DOM 中 `.turntable-deck`、`.tonearm`、`.record` 均不存在。

## Git 仓库初始化

本轮把项目从普通目录初始化为 Git 仓库，主分支使用 `main`。初始化前确认当前目录不是 Git 仓库，并检查了根目录生成物：`node_modules/`、`dist/`、`.vite-dev.log`、`.vite-dev.err.log` 都存在但不应纳入版本管理。

新增 `.gitignore`，忽略依赖、生产构建、Vite 本地日志、覆盖率、环境文件、编辑器目录和系统杂项；用 `git check-ignore -v node_modules dist .vite-dev.log .vite-dev.err.log` 验证规则命中。新增 `.gitattributes`，源码和文档默认固定 LF，`*.cmd` 使用 CRLF，避免 Windows 上后续出现大面积无意义行尾变更。

提交前验证：`npm test -- --run` 通过，6 个测试文件、28 条用例全绿；`npm run build` 通过，Vite/PWA 产物正常生成但由 `.gitignore` 排除；`npm audit --audit-level=moderate` 返回 0 vulnerabilities。首次提交应只包含源码、配置、文档、测试与启动脚本，不包含 `node_modules/`、`dist/` 和本地运行日志。

# 2026-06-18 技术日志

## 降低橙色饱和度与覆盖面积

本轮目标来自视觉反馈：“颜色太重，太夕阳红”。判断问题不在于保留橙色识别，而是上一版把高饱和红橙同时用于页面背景、当前播放大卡、主按钮、导入按钮、当前行和焦点态，导致暖色覆盖面积过大且偏红。

修改集中在 `src/styles.css`，不改组件结构和播放逻辑。色板从 `#ff6a3d/#ff8a3d/#c43d24` 调整为低饱和杏橙 `#d98d58/#efb273/#8e5740`，并把正文背景的橙色光从 `0.22` 降到 `0.08`。当前播放卡不再整块红橙铺底，改为深灰蓝主底，只在左上保留 `rgba(217, 141, 88, 0.28)` 的轻微暖光。

交互色也同步收敛：导入按钮边框和背景透明度降低，主播放按钮保留杏橙渐变但阴影从红橙光改成更轻的暖色阴影，当前播放行高亮从 `0.16` 降到 `0.11`。这个边界适用于后续视觉迭代：橙色只做识别和交互，不再大面积当背景主色。

工具辅助记录：本轮按要求调用 claudecode 和 ZCode。`claude -p` 局部审查在 120 秒预算内超时，仍符合此前“长审查不稳定”的边界；ZCode `--version` 探针仍会启动 GUI，5 秒后停止，不能作为 CLI 审查来源。

验证结果：`npm test -- --run` 通过，6 个测试文件、28 条用例全绿；`npm run build` 通过，Vite/PWA 产物正常生成；`npm audit --audit-level=moderate` 返回 0 vulnerabilities；`rg` 检查确认旧高饱和红橙硬编码已清掉。Browser 后台验证移动与桌面视口均无横向溢出，控制台无 warn/error；本轮 Browser 截图捕获连续超时，因此视觉验收以 DOM 计算样式和页面指标为准，未声称完成截图验收。

## 页面外层改为白底

本轮根据反馈把页面背景改为白色。修改范围仍集中在 `src/styles.css`：`:root` 和 `body` 的背景改为 `#fff`，并关闭 `body::before` 的暗色纹理层；播放器本体的深色卡片、当前播放卡片和杏橙交互色保持不变，避免整套控件被白底洗平。

工具辅助记录：本轮 `claude -p` 最小建议 60 秒超时，ZCode `--version` 探针仍启动 GUI 并在 5 秒后停止；两者均未作为实现依据。

验证结果：`npm test -- --run` 通过，6 个测试文件、28 条用例全绿；`npm run build` 通过；`npm audit --audit-level=moderate` 返回 0 vulnerabilities。Browser 后台移动视口验证 `body.backgroundColor` 与根背景均为 `rgb(255, 255, 255)`，`body.backgroundImage` 为 `none`，`body::before` 为 `display: none`，页面无横向溢出，控制台无 warn/error。

## 参考 luoxiaoshan.cn 重做播放器 UI

本轮根据反馈“项目砍掉，重新做播放器”，不删除项目和播放逻辑，而是砍掉上一轮黑胶/老年机/重橙色视觉方向。参考站点为 `https://luoxiaoshan.cn/#articles`，提炼出的可复用设计语法是：浅灰白页面背景、白色内容卡片、细边框、中文衬线标题、内容型分区标题、小面积蓝色交互色、轻阴影和克制留白。不要复刻站点内容，只复用它的页面秩序和审美比例。

实现范围集中在 `src/App.tsx`、`src/components/NowPlaying.tsx` 和 `src/styles.css`。`App.tsx` 从固定手机壳 `.phone-stage` 改为站点式 `.player-page` + `.site-header` + `.player-layout`；桌面端为左侧当前播放/导入/控制、右侧歌单的双栏内容布局，移动端回到单列。`NowPlaying` 去掉品牌行拟物中心，改为分区标题、抽象小唱片和当前歌曲文案；黑胶只作为轻量符号，不再支配界面。

CSS 色板回到 `#f9fafb` 页面、`#ffffff` 卡片、`#111827/#4b5563/#9ca3af` 文本层级、`#2563eb` 交互色，卡片统一 8px 圆角和 `#e5e7eb` 细线。移动端首次检查发现当前播放卡过高，播放三键贴近首屏底部；后续把唱片符号和标题改为并排，卡片高度从约 318px 压到约 259px，让播放器操作区更早出现。

工具辅助记录：本轮延续使用 claudecode/ZCode 的边界判断。`claude -p` 已作为审美参考辅助但不能依赖侧边栏会话；ZCode `--version` 仍是启动 GUI 后停止，不能提供 CLI 审查输出。参考站外部页面的真实浏览器脚本一度超时，因此设计提炼以已抓取 HTML/CSS 和可访问页面视觉特征为依据。

验证结果：`npm test -- --run` 通过，6 个测试文件、28 条用例全绿；`npm run build` 通过，PWA 产物正常生成；`npm audit --audit-level=moderate` 返回 0 vulnerabilities。Vite 本轮因 5173 被占用自动使用 `http://127.0.0.1:5174/`；Browser 验证桌面 `1365x768` 命中双栏 `496.8px 583.2px`、移动 `390x844` 命中单栏 `351.2px`，两个视口均无横向溢出。控制台只有 `/favicon.ico` 404，不是应用运行错误。

## 手机端优先与唱片图标方向

本轮确认一个必须长期遵守的产品边界：`99新自用唱机` 最终使用场景是手机端，桌面端只作为调试、展示和补充适配。后续视觉修改、控件密度、首屏高度、按钮触控面积、图标尺寸，都应以 390px 和 320px 等窄屏视口为主要验收对象；桌面双栏不能反过来定义产品形态。

当前抽象唱片图标仍显笨重，后续替换时不要继续做传统黑胶拟物。更合适的方向是：轻量、白底、细线、适合手机端小尺寸识别；可以用“唱片/声波/圆形节奏/本地音乐”做隐喻，但避免金属唱臂、真实唱机、厚重暗色材质和大面积纹理。

飞书提示词库尝试记录：入口 `https://my.feishu.cn/wiki/XurXwatJPi7BQlkQSoZcENgonUd?fromScene=spaceOverview` 可通过 bot 解析到标题“提示词”、类型 `docx`、真实 token `ESgcdlJOJoOuHtxiTy1cUuYBnIg`；正文只有 `<sub-page-list ...>`，进一步搜索子页面需要 user 授权，当前未继续阻塞任务。后续若要系统引用库内样式，需要先完成 `docs +search` 或 wiki 子页面读取授权。

后续补充：子页 `https://my.feishu.cn/wiki/BjwmwSFAai5lZ0k0GFacZKrxnlf` 解析结果为多维表格 Base，标题“绘图提示词”，真实 `base-token` 为 `BeEcb6zT2aqLCdso82KcNLvZnlc`。用户完成 OAuth 后，`lark-cli auth check --scope "wiki:node:read base:app:read base:table:read base:field:read base:record:read search:docs:read"` 全部 granted；`插画` 表 `tbl3lrbGogbGr0BK` 可读，字段为“效果 / 小技巧 / 提示词 / 标签”。后续生成图标或视觉提示词时，可优先从 `插画` 表取“提示词”和“标签”字段做风格参考。

同轮环境判断：GitHub CLI 当前不可用不是登录问题，而是本机 PATH 中没有 `gh`。`where.exe gh` 返回未找到，`gh --version` 在 PowerShell 报“无法将 gh 项识别为 cmdlet、函数、脚本文件或可运行程序”。本机有 `winget`，如需启用 GitHub CLI，可安装 `GitHub.cli` 后再执行 `gh auth login`。

## 接入 pic 图标资源

本轮用户确认 `pic/` 里的三张图方向可用：`3.png` 更适合做 app 图标，`1.png` 和 `2.png` 更适合做播放器里的唱片/当前播放视觉。实现时保留 `pic/` 作为源素材目录，生成运行期资源到 `public/`，避免应用直接依赖临时素材路径。

当前落地选择：`pic/3.png` 生成 `public/icons/app-icon-192.png`、`public/icons/app-icon-512.png` 和 `public/favicon.png`；`pic/2.png` 经过内容边界裁切后生成 `public/player-disc.png`，用于 `NowPlaying` 当前播放卡片。`pic/1.png` 暂未接入，作为后续 app splash、封面变体或更大尺寸唱片图备用。

代码层面，`src/components/NowPlaying.tsx` 移除 `lucide-react` 的 `Disc3` 临时图标，改用 `/player-disc.png`；`src/styles.css` 取消整图旋转，改为轻微浮动，避免播放三角和声波一起旋转产生违和感。PWA 配置改为 png 图标，并把 `favicon.png`、`player-disc.png`、两个 app icon 加入 `includeAssets`，保证安装和离线缓存时资源完整。

后续根据动效反馈调整：静态 `player-disc.png` 无法让“大圆小圆中间两条曲线”独立旋转变色，也无法让左右音波动态跳动，因此当前播放图改为内联 SVG 组件 `PlayerDiscMark`。中间两条弧线使用 `disc-rotate` 旋转和 `arc-glow` 颜色/线宽呼吸，左右音波使用 `wave-pulse` 分段延迟跳动。`public/player-disc.png` 已从运行期资源中移除，`pic/2.png` 继续作为视觉参考源保留。

色彩也从蓝色体系改为接近 ColaOS 图标的浅橙：`--accent` 为 `#f4772a`，`--accent-strong` 为 `#e85f1b`，`--accent-soft` 为 `#fff3e8`，`--accent-muted` 为 `#f8b17a`。按钮、进度条、导入图标、播放模式、歌单当前行、焦点态和分区 kicker 统一走这套橙色。`pic/3.png` 生成的 PWA 图标和 favicon 也做了蓝色像素到浅橙的替换，避免安装图标仍残留蓝点。

再次修正动效边界：唱机动效必须绑定真实播放状态，而不是有歌就动。`App.tsx` 将 `player.isPlaying` 传给 `NowPlaying`，只有 `song && isPlaying` 时才给 `.album-orb` 加 `is-active`；暂停或未播放时，唱机、弧线和音波全部静止，文案显示“已暂停”或“还没有开始”。CSS 中 `disc-rotate`、`arc-glow`、`wave-pulse` 都收敛到 `.album-orb.is-active` 后代选择器下，避免静态状态误动。

视觉细化：上一版橙色线条太粗，容易像 PS 涂鸦。当前将主圆环线宽从 2.6px 降到 1.9px，内外弧线降到 1.45px，橙色运动弧线降到 2.35px，播放三角降到 2.6px，音波降到 2.2px 并降低默认透明度。适用边界是：手机端 108px 左右显示时，橙色只做轻节奏，不应压过黑色圆环结构和文字层级。

## 播放态中心符号与动效回归

本轮修复播放时唱片中心符号没有随状态变化的问题。根因是上一轮虽然把外层动效收敛到了 `song && isPlaying`，但中心 SVG 符号本身没有完整绑定到播放语义，且 CSS 只覆盖了 `.disc-center path`，新画的暂停双竖线如果使用 `line` 元素会缺少统一描边样式。

实现上，`src/components/NowPlaying.tsx` 继续以 `isDiscActive = Boolean(song && isPlaying)` 作为唯一状态源：未播放、暂停、空歌单都渲染 `.disc-play-mark` 播放三角；真正播放时才渲染 `.disc-pause-mark` 两条竖线。`src/styles.css` 将中心符号样式改为同时覆盖 `.disc-play-mark` 和 `.disc-pause-mark line`，保证状态变了以后视觉也真的可见。

回归测试补在 `src/App.test.tsx`：空歌单是播放三角，导入歌曲但未播放仍是播放三角，点击主播放按钮后切到暂停双竖线，再次暂停后回到播放三角。为确认测试不是摆设，临时把 `PlayerDiscMark` 的 `isPlaying` 固定为 `false` 时，目标测试按预期在“播放时找不到 `.disc-pause-mark`”处失败；恢复绑定后通过。

验证结果：`npm test -- src/App.test.tsx --run -t "album center mark"` 通过；`npm test -- --run` 6 个测试文件、29 条用例通过；`npm run build` 通过；`npm audit --audit-level=moderate` 返回 0 vulnerabilities。浏览器验证使用本机 Chrome 通道和移动视口 `390x844`，真实上传有效 WAV 后确认：initial/uploaded/paused 三种状态均无动画且显示播放三角，playing 状态显示暂停双竖线并启用 `album-breathe`、`disc-rotate`、`arc-glow`、`wave-pulse`，页面无横向溢出。

## 手机 App 打包路线判断

当前项目已经具备 PWA 基础：`vite-plugin-pwa` 已配置 manifest、standalone 显示模式、portrait 方向、png 图标和 service worker 预缓存。因此最快的手机使用方式不是重写，而是先部署到 HTTPS，再通过手机浏览器“添加到主屏幕”。这个路线成本最低，适合先验证手机触控、首屏高度、本地选歌和播放体验，但它不是 APK/IPA，系统权限和应用商店分发能力有限。

如果要做成可安装包，推荐在现有 Vite + React 项目上加 Capacitor，而不是改成 React Native。Capacitor 的优势是复用当前 UI 和播放逻辑，新增 `android/`、`ios/` 原生工程作为外壳；后续每次改网页端先 `npm run build`，再 `npx cap sync` 同步到原生工程。Android 路线可在当前 Windows 机器继续推进；iOS 路线需要 macOS + Xcode 才能本地构建和真机调试。

本播放器的关键边界是手机本地音乐访问。当前多选文件入口适合继续保留为主路；文件夹导入依赖浏览器/WebView 能力，在手机端不能当稳定主链路。如果后续要像真正音乐 App 那样扫描系统音乐库，Android 需要走 MediaStore 或原生文件/权限插件，iOS 则更受系统沙盒限制，通常应优先走 Files 选择器或显式导入，而不是承诺自动扫全机音乐。

## Capacitor Android 试接入

本轮按“先试试做成手机 App”的目标，在现有 Vite + React 项目上接入 Capacitor Android，而不是重写播放逻辑。新增依赖 `@capacitor/core`、`@capacitor/android`、`@capacitor/cli`，生成 `capacitor.config.ts`，配置 `appId` 为 `cn.jiujiu.personalplayer`、`appName` 为 `99新自用唱机`、`webDir` 为 `dist`。

执行 `npx cap add android` 成功生成 `android/` 原生工程，并用 `npm run android:sync` 跑通完整链路：`npm run build` 构建 Vite/PWA 产物，再由 Capacitor 将 `dist` 复制到 `android/app/src/main/assets/public`。同时把 Android launcher icon 各密度资源替换为 `public/icons/app-icon-512.png` 缩放版本，并将 adaptive icon 背景改为白底，避免默认 Capacitor 模板图标进入手机桌面。

新增 npm 脚本：`android:sync` 用于日常同步；`android:open` 用于打开 Android Studio；`android:apk` 用于尝试生成 debug APK。当前本机 Capacitor 平台检查通过：`npx cap doctor android` 显示 core/cli/android 均为 `8.4.0`，Android 平台状态正常。

实际 APK 打包在本机环境处阻塞：`npm run android:apk` 已完成构建和同步，但 Gradle 阶段报 `JAVA_HOME is not set and no 'java' command could be found in your PATH`；`npm run android:open` 报 `Unable to launch Android Studio. Is it installed?`。结论是项目 App 壳已生成且同步链路可用，但这台 Windows 机器还缺 JDK、Android SDK/Android Studio，暂不能直接产出 APK 或真机安装包。

验证结果：`npm run android:sync` 通过；`npx cap doctor android` 通过；`npm test -- --run` 6 个测试文件、29 条用例通过；`npm audit --audit-level=moderate` 返回 0 vulnerabilities。后续若继续推进 APK，先安装 JDK 与 Android Studio/SDK，再重新执行 `npm run android:apk` 或用 Android Studio 打开 `android/` 工程运行真机。

## 产出可安装 Android APK

本轮继续把 Android 包做完到可发手机安装的状态。由于本机没有 Android Studio，也没有现成 Java/SDK，采用命令行工具链：通过 `winget` 安装 Eclipse Temurin JDK 21 到 `C:\Program Files\Eclipse Adoptium\jdk-21.0.11.10-hotspot`；Android SDK command-line tools 安装到 `C:\AI\Android\sdk`，并安装 `platforms;android-36`、`build-tools;36.0.0`、`platform-tools`。SDK 许可证已通过 `sdkmanager --licenses` 接受。

构建中遇到两个环境坑：第一，项目路径 `C:\AI\设计\自用99新唱机` 含中文，Android Gradle Plugin 在 Windows 上默认拦截非 ASCII 路径；处理方式是在 `android/gradle.properties` 加 `android.overridePathCheck=true`。第二，Capacitor Android 8.4.0 的 Java 编译使用 source release 21，JDK 17 会报“无效的源发行版：21”；处理方式是改用 JDK 21，并在 `android:apk` 脚本里显式设置 `JAVA_HOME`、`ANDROID_HOME` 和 PATH，避免当前终端环境未刷新。

最终 APK 产物为 `C:\AI\Android\jiujiu-personal-player-debug.apk`，由 `npm run android:apk` 自动构建并复制。该包是 debug 签名包，适合直接发到 Android 手机手动安装和测试；不是应用商店发布用的 release/aab。安装时手机需要允许“安装未知来源应用”。当前 ADB 设备列表为空，因此没有执行 USB 直装。

验证结果：`npm run android:apk` 通过，Gradle `assembleDebug` 显示 `BUILD SUCCESSFUL`；`apksigner verify --verbose C:\AI\Android\jiujiu-personal-player-debug.apk` 通过，APK Signature Scheme v2 为 `true`，signer 数量为 1；`aapt dump badging` 显示包名 `cn.jiujiu.personalplayer`、应用名 `99新自用唱机`、`minSdkVersion=24`、`targetSdkVersion=36`；`zipalign -c -p 4` 无错误输出；SHA256 为 `5D4B4F2D2A40DC6F0176970B821A412C54CBF07B03D52D0166EE9CF59187E1E7`。

## 手机 App 分发、导入边界与批量删除体验

本轮目标来自手机端真实使用前的产品复查：明确后续更新方式、解释文件夹导入在手机上不可用的原因、优化开屏图标一致性，并补齐播放列表删除确认和批量删除。

架构判断已经沉淀到 `docs/release-and-distribution.md`：当前项目是 Vite + React 前端播放器，加 Capacitor Android 原生壳；没有独立后端，也没有热更新。每次改播放器代码后应重新 `npm run android:apk` 产出 APK。只要包名与签名保持一致，Android 会把新包视为同一个应用的升级；当前 debug APK 适合自测和朋友试用，正式上架前必须改为 release 签名并长期保存签名文件。第一版不建议做远程热更新，避免为一个本地播放器引入额外服务端、审核风险和维护成本。

分发判断：GitHub Releases 适合技术用户和版本归档，手机可直接下载 release asset；给普通朋友用时更适合做一个独立下载页，下载按钮可以仍然指向 GitHub Release。若后续正式分发，需要准备 release/AAB、隐私政策、截图、图标和基础资料，应用表述应强调“播放用户已经合法保存到本地的音频文件”，避免暗示获取侵权音乐。

手机端“导入文件夹”不可用的根因是网页目录选择依赖 File System Access API（例如 `showDirectoryPicker`），该能力在 Android WebView 和多数手机浏览器里不可用。实现上给 `ImportActions` 增加 `directoryImportSupported`，不支持时禁用文件夹按钮并显示“文件夹导入暂不可用”；稳定主入口保持普通文件选择器，并明确标注“选歌，可多选”。

播放列表体验补了两个安全边界：单首删除、清空、批量删除都先走 `window.confirm`，避免误触；`Playlist` 增加多选模式、选中计数和“删除所选 N 首”。底层 `useMusicPlayer` 新增 `removeSongs(songIds)`，会统一撤销 object URL、删除歌曲，并在删掉当前歌曲时选择下一首可用歌曲；如果歌单被删空则暂停并清空当前索引。

视觉和上架准备方面，使用 `pic/3.png` 重新生成了纯白底 app icon、favicon 与 Android launcher/splash 资源，并将蓝色声波替换为 ColaOS 风格浅橙色。开屏图标背景已与外层纯白融合，避免原先图标与背景不和谐。同时新增 `ProfilePanel` 作为“个人导航”模块，最初暂用 ASCII 草图和“公众号：待填写”占位，后续应替换为正式反馈入口。

本轮新增/更新的测试覆盖点包括：手机端文件导入入口应为多选；不支持文件夹导入时按钮禁用；个人导航模块存在；单首删除取消确认时不删除；批量删除确认后删除所选歌曲；批量删除取消确认时保留歌曲；hook 层批量删除当前歌曲时保持后继歌曲可用。

打包复查时发现一个 Windows cmd 脚本坑：旧的 `android:apk` 末尾写成 `if not exist C:\AI\Android mkdir C:\AI\Android && copy ...`，当 `C:\AI\Android` 已经存在时，`copy` 会跟着被跳过，导致 Gradle 生成了新 `app-debug.apk`，但外发路径 `C:\AI\Android\jiujiu-personal-player-debug.apk` 仍可能是旧包。处理方式是新增 `android:copy-apk`，用 PowerShell 的 `New-Item -Force` 和 `Copy-Item -Force` 独立完成复制；`android:apk` 构建完成后调用该脚本。

本轮 APK 重新产出后，外发包路径为 `C:\AI\Android\jiujiu-personal-player-debug.apk`，SHA256 为 `13E0AD6FECF40FFFF3814F5E1DB0B81C5305F539E841BBF61DEE6354B4FD2231`。已用 `apksigner` 验证 v2 签名通过，`aapt dump badging` 确认包名仍为 `cn.jiujiu.personalplayer`、应用名仍为 `99新自用唱机`，`zipalign -c -p 4` 通过；解包探针确认 APK 内网页产物包含“文件夹导入暂不可用”“删除所选”和“个人导航”等新版字符串。

## 真机反馈后的 Android 原生化修正

本轮来自真机截图反馈：文件选择器显示“已选择 1/1”，新 APK 安装时没有稳定覆盖旧包，切后台音乐停止，`audio/ffmpeg` 类型歌曲播放失败，系统确认框按钮仍是青绿色，Android 开屏背景和图标不融合。

根因拆分如下：网页 `<input type="file" multiple>` 虽然在代码里写了 `multiple`，Capacitor 的 WebView 也会把 `MODE_OPEN_MULTIPLE` 转成 `EXTRA_ALLOW_MULTIPLE`，但最终 UI 取决于手机文件管理器，不能保证每台手机都给多选体验。处理方式是新增 Android 原生 `LocalMusicPickerPlugin`，使用 `ACTION_OPEN_DOCUMENT`、`CATEGORY_OPENABLE`、`EXTRA_ALLOW_MULTIPLE` 和音频 MIME 列表作为手机端主入口；网页/桌面环境才回退到原来的 input。

播放失败截图里的 MIME 是 `audio/ffmpeg`，这不是标准 MP3 MIME。部分 Android 文件管理器会把 `.mp3` 报成该类型，WebView `<audio>` 根据 Blob type 解码时可能失败。处理方式有两层：Web 文件导入时按扩展名把 `.mp3` 纠正为 `audio/mpeg`；Android 原生选择器导入的 `content://` 歌曲不再交给 WebView audio，而是交给新增 `NativeAudioPlayerPlugin`，用 Android `MediaPlayer` 播放。

后台播放问题本质上不是 CSS 或普通网页逻辑能解决的。`1.0.1` 版开始，Android 原生选择器导入的歌曲由 `MediaPlayer` 持有和播放，切出应用界面后不再依赖 WebView `<audio>`。当前实现还不是完整音乐 App 后台架构：没有 MediaSession、通知栏/锁屏控制和 foreground service；如果从任务列表划掉应用或系统回收进程，仍可能停止。后续要做正式播放器，应继续补媒体会话和前台服务。

覆盖安装问题来自 Android `versionCode` 一直停在 1，部分手机对同版本 debug APK 覆盖安装体验不稳定，也容易被浏览器下载缓存干扰。本轮把 `versionCode` 升到 2、`versionName` 升到 `1.0.1`，并让 `android:copy-apk` 同时产出 `C:\AI\Android\jiujiu-personal-player-v1.0.1-debug.apk`，方便用户明确下载新版。

系统确认框按钮色来自 Android AlertDialog，不受网页 CSS 控制。项目 `styles.xml` 引用了 `colorAccent`，但此前没有自定义 `colors.xml`，因此按钮落到系统/依赖默认青绿色。本轮新增 `colors.xml`，将 `colorPrimary`、`colorPrimaryDark`、`colorAccent` 统一为橙色系。Android 开屏也从只设置 `android:background` 改为 Theme.SplashScreen 的 `windowSplashScreenBackground`、`windowSplashScreenAnimatedIcon` 和 `postSplashScreenTheme`，背景固定纯白，并新增 `splash_icon.png` 供系统开屏使用。

新增测试覆盖：`audio/ffmpeg + .mp3` 会纠正为 `audio/mpeg`；Android 原生 picker 返回的歌曲能进入歌单；native content URI 歌曲播放时调用 `NativeAudioPlayer.load/play` 而不是 Web Audio。验证结果：`npm test -- --run` 6 个测试文件、35 条用例通过；`npm run build` 通过；`npm audit --audit-level=moderate` 返回 0 vulnerabilities；`npm run android:apk` 成功产出 `1.0.1` debug APK。

## 问题反馈入口与公众号二维码

本轮把底部 `ProfilePanel` 的占位 ASCII 模块改成正式两层入口：第一层只显示“问题反馈”，保持底部信息轻，不把公众号和二维码直接铺在主界面；点开后第二层显示“微信公众号：陈化AI札记”和二维码。二维码源文件来自用户提供的微信图片，复制为 `public/feedback-qr.jpg`，由 Vite/Capacitor 打包进 APK，避免运行时依赖外部链接。

实现上让 `ProfilePanel` 自己维护展开状态，按钮使用 `aria-label="问题反馈"` 和 `aria-expanded`，可被测试和读屏识别；视觉上用普通产品化按钮和 8px 细边框卡片保证手机端触控面积，避免再把 ASCII 草图留在正式界面。新增回归测试覆盖初始不展示公众号、点击“问题反馈”后展示公众号名和二维码图片，避免以后又退回“待填写”占位。

由于本轮会重新产出手机安装包，同时将 Android `versionCode` 从 2 递增到 3、`versionName` 从 `1.0.1` 递增到 `1.0.2`，并把 `android:copy-apk` 的版本化输出改为 `C:\AI\Android\jiujiu-personal-player-v1.0.2-debug.apk`。后续每次给手机下载的新包都应重复这个动作，否则真机容易继续遇到“下载了新包但不像覆盖升级”的混乱体验。

## 歌单持久化与分组修正

本轮修复真机反馈里的两个产品硬伤。刷新后丢歌的根因是 `useMusicPlayer` 虽然把 Android 原生选择器返回的 `content://` URI 写进本地存储，但启动时仍把 `songs` 初始化为空，只用保存的数量显示“重新授权”提示。现在 `LibraryState` 改为 `playlists + activePlaylistId`，启动时会把带 `nativeUri` 的 Android 歌曲恢复成可播放的 `Song`，旧版扁平歌单会迁移到“歌单一”。没有 `nativeUri` 的旧网页文件记录仍无法跨会话恢复播放，只保留数量提示，边界是浏览器 `File` 授权本身不能长期保存。

手机端“文件夹导入”入口已从界面和代码中移除。它依赖 `showDirectoryPicker`/File System Access API，在 Android WebView 里不可靠；既然用户最终在手机上使用，就不应该继续放一个多数情况下不可用的按钮。稳定主路径保持“选歌，可多选”，Android App 内继续优先走原生 `ACTION_OPEN_DOCUMENT` 多选。

歌单分离按手机端使用方式落地：播放列表标题显示“歌单一：x 首歌”；当前播放区显示“正在播放 歌单一 / 歌名”，并去掉“来自当前本地歌单”的小字。当前播放区可点开切换歌单，列表显示“歌单一：N 首歌”“歌单二：N 首歌”等；当当前歌单选入歌曲后，系统会自动露出下一个空歌单，形成“歌单一有歌后出现歌单二、歌单二有歌后出现歌单三”的轻量分组逻辑。

本轮还把反馈模块从“个人导航”改为正式“问题反馈”，移除 ASCII 草图，只保留产品化入口；点开后显示“微信公众号：陈化AI札记”和 `public/feedback-qr.jpg`。测试覆盖刷新恢复 Android native 歌曲、移除文件夹入口、反馈模块文案、歌单自动追加、歌单选择器和旧存储迁移。发布版本递增到 `versionCode=4`、`versionName=1.0.3`，外发包路径为 `C:\AI\Android\jiujiu-personal-player-v1.0.3-debug.apk`。

验证结果：`npm test -- --run` 6 个测试文件、37 条用例通过；`npm run build` 通过；`npm audit --audit-level=moderate` 返回 0 vulnerabilities；`npm run android:apk` 成功产出 APK。APK 复查显示包名 `cn.jiujiu.personalplayer`、`versionCode=4`、`versionName=1.0.3`、应用名 `99新自用唱机`，`apksigner` v2 签名验证通过，`zipalign -c -p 4` 通过。包内资源探针确认包含 `feedback-qr.jpg` 和新版“歌单一/问题反馈”字符串，不再包含“个人导航”“文件夹导入暂不可用”或“来自当前本地歌单”。本次 APK SHA256 为 `41679E57DFBD2DF5108C57791DC4E767515949D04D25C9B055EF00588CAD7C93`。

## 后台续播与歌单选择器修正

本轮真机反馈显示：Android 后台播完一首后自动停在下一首开头。根因不是按钮图标，而是原生播放结束路径的状态顺序有问题：`NativeAudioPlayerPlugin` 的 `MediaPlayer` 完成播放时只把 `ended=true` 存起来，前端靠轮询发现后又先 `setIsPlaying(false)` 再 `next()`，导致下一首即使被选中也按暂停状态加载。现在原生层在 `setOnCompletionListener` 里主动 `notifyListeners("ended")`，前端收到事件或轮询兜底时都走同一个 `advanceAfterTrackEnd()`，先标记下一首需要继续播放，再切歌，避免自动续播被暂停状态吃掉。

歌单状态也做了拆分：`activePlaylistId` 表示当前正在查看/导入的歌单，`currentPlaylistId` 表示当前正在播放的歌单。这样在播放歌单一时打开菜单查看歌单二、给歌单二导入歌曲，或者勾选歌单二进入播放范围，都不会打断正在播放的歌。下一首/自动续播会基于被勾选的歌单生成轻量播放队列；如果用户没有额外勾选，则退回当前播放歌单。

界面上，反馈模块将“微信公众号是：”和“陈化AI札记”拆成两行，避免手机窄屏挤在二维码左侧；播放列表标题区新增“折叠/展开”按钮，方便长歌单时先收起列表；当前播放区的歌单菜单改为窄宽度、右对齐、可滚动的“复选框 + 查看歌单”行，避免上版菜单跑出截图边界。移动视口 `390x844` 冒烟检查显示页面 `scrollWidth=clientWidth=375`，歌单菜单宽约 224px，未出现横向溢出。

新增/更新测试覆盖：原生 `ended` 事件后自动切到下一首并保持播放；反馈公众号换行；歌单折叠不删除歌曲；歌单菜单出现“纳入播放 歌单x”复选框和“查看 歌单x”按钮；勾选另一个歌单不会中断当前播放。验证结果：`npm test -- --run` 6 个测试文件、40 条用例通过；`npm run build` 通过；`npm audit --audit-level=moderate` 返回 0 vulnerabilities。本轮准备重新产出 `versionCode=5`、`versionName=1.0.4` 的 APK，外发路径为 `C:\AI\Android\jiujiu-personal-player-v1.0.4-debug.apk`。

## 歌单导入目标与播放范围拆分

本轮针对真机反馈里的“选歌到底选进哪个歌单”做了产品结构修正。原先把“纳入播放”和“查看歌单”塞在当前播放区下拉菜单里，短期能用，但语义混杂：正在播放歌单一时，如果想给歌单二加歌，就容易误以为切换菜单会打断播放，也容易让导入按钮默认继续指向歌单一。现在新增独立 `PlaylistSwitcher`，它只表示“当前正在查看/导入的歌单”；`NowPlaying` 里的下拉只保留“播放范围”复选框，用于决定下一首/自动续播可从哪些歌单取歌。

实现边界是：`activePlaylistId` 继续负责视图和导入目标，`currentPlaylistId` 继续负责实际正在播放的歌单。切换 `PlaylistSwitcher` 不会暂停、换歌或重置进度；导入按钮文案改为“添加到：歌单x / 选歌，可多选”，让手机端用户在点击前就能知道文件会进哪个分组。当歌单一有歌后，歌单二会直接出现在切换条；歌单二有歌后再露出歌单三，由 `ensureTrailingEmptyPlaylist` 维持这个尾部空歌单模型。

新增测试覆盖：初始渲染存在“歌单切换”区域；导入按钮显示并暴露“添加到：歌单一，选歌，可多选”；歌单一导入后出现可查看的歌单二；切到歌单二后导入目标变成歌单二；歌单二导入后出现歌单三；播放范围菜单只显示“纳入播放 歌单x”复选框，不再承担查看歌单职责；播放中切换查看歌单二并导入歌曲，不会中断正在播放的歌单一。

验证结果：`npm test -- --run src/App.test.tsx` 13 条用例通过；`npm test -- --run` 6 个测试文件、40 条用例通过；`npm run build` 通过；`npm audit --audit-level=moderate` 返回 0 vulnerabilities。移动视口 `390x844` 用本机 Chrome + Playwright 冒烟检查，`clientWidth=390`、`scrollWidth=390`，新切换条可见，导入按钮显示“添加到：歌单一”，没有横向溢出。

发布版本递增到 `versionCode=6`、`versionName=1.0.5`，外发包路径为 `C:\AI\Android\jiujiu-personal-player-v1.0.5-debug.apk`。APK 复查结果：`apksigner verify --verbose` 通过，v2 签名为 `true`；`aapt dump badging` 显示包名 `cn.jiujiu.personalplayer`、应用名 `99新自用唱机`、`minSdkVersion=24`、`targetSdkVersion=36`；`zipalign -c -p 4` 通过。同步进 Android 的资源中已确认包含“歌单切换”“添加到：歌单一”“选择播放范围”，没有旧的“选择播放歌单”。本次 APK SHA256 为 `F1B6E71BB5A281851AD0B74019295E57F95428A8AEF60E81D782F5CD28D5A335`。

## 手机端歌单浮层与横向溢出修正

本轮来自真机截图反馈：播放范围浮层打开后点屏幕其它区域不会收起；歌单切换条的高亮 tab 顶部被裁；歌单数量增多后页面整体被横向撑开，用户能把整个播放器拖到屏幕外。根因分别是：`NowPlaying` 只在触发按钮上切换 `playlistMenuOpen`，没有外部点击监听；`.playlist-tab.is-active` 使用 `translateY(-1px)`，而横向滚动容器会裁剪纵向溢出；`.playlist-switcher-track` 缺少外层宽度封顶和页面级横向溢出保护，部分 WebView 会把内部滚动宽度算进整页宽度。

处理方式：`NowPlaying` 增加 `playlistPickerRef`，菜单打开时监听 `document.pointerdown` 和 `Escape`，点击浮层外部或按 Esc 即关闭，点击复选框和按钮内部不受影响。歌单切换条去掉高亮态的垂直位移，改为边框和 inset shadow 表示选中；外层 `.playlist-switcher` 设定 `width/max-width/min-width` 与 `overflow: hidden`，内层 `.playlist-switcher-track` 固定为自身横向滚动，启用 `overscroll-behavior-x: contain` 和 `-webkit-overflow-scrolling: touch`，并给 tab 使用固定响应式 flex 宽度，确保新增歌单只增加内部横滑距离，不改变页面布局。

新增回归测试覆盖：打开“选择播放范围”后点击页面标题，`播放歌单` 浮层应从 DOM 中消失。验证结果：该测试先红后绿；`npm test -- --run` 6 个测试文件、41 条用例通过；`npm run build` 通过；`npm audit --audit-level=moderate` 返回 0 vulnerabilities。移动视口 `390x844` 用本机 Chrome + Playwright 构造 5 个歌单验证，整页 `clientWidth=390`、`scrollWidth=390`、`bodyScrollWidth=390`、`windowScrollX=0`；歌单条自身 `clientWidth=338`、`scrollWidth=636`、设置 `scrollLeft` 后能内部滑动；active tab 顶部在容器内可见，导入按钮显示“添加到：歌单三”。

发布版本递增到 `versionCode=7`、`versionName=1.0.6`，外发包路径为 `C:\AI\Android\jiujiu-personal-player-v1.0.6-debug.apk`。APK 复查结果：`apksigner verify --verbose` 通过，v2 签名为 `true`；`aapt dump badging` 显示包名 `cn.jiujiu.personalplayer`、应用名 `99新自用唱机`、`minSdkVersion=24`、`targetSdkVersion=36`；`zipalign -c -p 4` 通过。同步进 Android 的资源中已确认包含 `overscroll-behavior-x`、`playlist-tab-spacer`、`pointerdown` 和“选择播放范围”。本次 APK SHA256 为 `C99A8C8791F9C0CAAFE4B2E7ECD531642C6D32C785738E386331333660BCC8D0`。

## 公开仓库文案收敛

本轮复盘到一个边界问题：此前整理过的公开文案草稿不应跟随项目代码出现在 public GitHub 仓库。处理方式是从当前仓库版本删除该草稿文件，移除 README 中对该草稿的引用，并把 README 首页开头从产品宣传口径改回工程说明口径。GitHub 仓库 About 描述同步收敛为“自用 Android 本地音乐播放器项目”。

## README 项目动机补充

用户截图反馈看不到项目动机文案，原因是上一轮只更新了 GitHub About description，README 顶部仍是工程说明。当前处理为：按用户指定原文，把“众所周知的平台不一定能下载或方便播放”“现成播放器山寨、粗糙、广告多、权限重”“想做干净、好看、手机端能用、本地歌曲播放器”的动机放到 README 标题下方；工程说明保留在动机之后。

## 歌单播放范围、重命名与锁屏通知

本轮真机反馈集中在四件事：歌单切换条和控制区在手机上显得割裂；“播放范围”复选框像摆设，取消当前歌单后播完当前曲目没有进入仍勾选的歌单；锁屏/状态栏缺少播放器通知；点歌单名应支持重命名。

播放逻辑的关键修正是把勾选的歌单真正当作队列。`moveByDirection()` 现在会先按 `selectedPlaybackPlaylistIds` 生成跨歌单队列；如果当前正在播放的歌已经不在勾选范围里，例如用户取消歌单一、只保留歌单二，那么当前歌播完后会直接进入歌单二的第一首，而不是回落到歌单一并停住。新增 hook 测试覆盖“取消当前歌单后进入另一首选中歌单”和“歌单一播完进入歌单二”。

歌单名称现在由 `renamePlaylist()` 持久更新，`ensureTrailingEmptyPlaylist()` 不再每轮强制把名称改回“歌单一/二/三”，因此自定义名称不会被尾部空歌单归一化逻辑覆盖。UI 上 `PlaylistSwitcher` 保持“点卡片切换查看/导入目标”，额外提供一个小编辑按钮触发 `window.prompt('重命名歌单')`；App 测试覆盖重命名后切换条、歌单标题和导入按钮都同步显示新名称。

Android 原生层新增基础 `MediaSession` 和媒体通知。`NativeAudioPlayerPlugin` 在加载歌曲时接收 `title` 与 `playlist`，播放/暂停/完成时更新 `PlaybackState` 和 `MediaMetadata`，通知栏提供上一首、播放/暂停、下一首三个动作，并通过插件事件把通知栏操作回传给 React。`AndroidManifest.xml` 补充 `POST_NOTIFICATIONS` 权限声明；当前仍不是完整 foreground service，如果用户从任务列表划掉应用或系统回收进程，仍可能停止，但锁屏和状态栏已经有基础媒体入口。

移动端布局本轮只做收敛，不改整体视觉：控制卡片内边距、播放按钮尺寸和模块间距下调，歌单 tab 改成主按钮 + 重命名按钮的内部结构，避免新增编辑入口撑开横向布局。移动视口 `390x844` 冒烟检查结果：`bodyScrollWidth=375`、`clientWidth=375`，无横向溢出；检查图保存为 `C:\AI\Android\jiujiu-player-v1.0.7-mobile-check.png`。桌面浏览器模拟 `content://` 歌曲会报 `ERR_UNKNOWN_URL_SCHEME`，这是非原生环境读不了 Android URI 的预期限制，不影响 APK 内原生播放路径。

验证结果：`npm test -- --run src/hooks/useMusicPlayer.test.tsx` 15 条通过；`npm test -- --run src/App.test.tsx` 15 条通过；`npm test -- --run` 6 个测试文件、45 条用例通过；`npm run build` 通过；`npm audit --audit-level=moderate` 返回 0 vulnerabilities；`npm run android:apk` 成功产出 APK。发布版本递增到 `versionCode=8`、`versionName=1.0.7`，外发包路径为 `C:\AI\Android\jiujiu-personal-player-v1.0.7-debug.apk`。APK 复查结果：`apksigner verify --verbose` 通过，v2 签名为 `true`；`aapt dump badging` 显示包名 `cn.jiujiu.personalplayer`、应用名 `99新自用唱机`、`minSdkVersion=24`、`targetSdkVersion=36`；`zipalign -c -p 4` 通过。本次 APK SHA256 为 `7320750C718A3BC131F2248C471744D0DC71289FBA18EAEA9A3FBA1936F69BA1`。

## 原生播放队列与反馈链接修正

本轮继续处理真机反馈。第一处前端 bug 的根因是 `playSong()` 只比较歌曲在当前视图歌单里的 index，没有同时比较实际正在播放的 `currentPlaylistId`。当歌单二第 1 首正在播放，用户切到歌单一点击歌单一第 1 首时，旧逻辑把“同索引”误判成“同一首”，直接 return，表现为播放键失灵。现在短路条件改为“同歌单且同 index”，并新增回归测试覆盖“当前播放歌单二、取消歌单一播放范围、切回歌单一点击同索引歌曲”。

后台播完仍停住的根因是架构边界：`1.0.7` 的 Android 通知栏只把 ended/next 事件回传给 React，但锁屏和后台时 WebView 事件循环不可靠，原生 `MediaPlayer` 不能等网页来决定下一首。`1.0.8` 起，前端会把播放范围内可原生播放的 `content://` 队列、当前队列 index 和播放模式同步给 `NativeAudioPlayerPlugin`；原生层在 `MediaPlayer.setOnCompletionListener`、通知栏下一首/上一首、MediaSession skip 回调里直接计算目标曲目、加载并继续播放，同时用 `trackChanged` 事件把实际播放状态回写给前端。这样即使 WebView 在后台不及时响应，原生层也有足够信息续播。

UI 上把播放控制卡片提到歌单切换条之前，顺序变成“当前播放 -> 播放控制 -> 歌单切换 -> 添加歌曲”，减少播放操作时反复跨过歌单条。反馈模块展开后新增“GitHub链接”行，显示 `https://github.com/huachen19867/jiujiu-personal-player`，并提供复制按钮；复制失败时保留可点击链接，避免依赖剪贴板权限。

新增/更新测试覆盖：原生播放范围队列会随勾选变化同步给 `setQueue`；原生 `trackChanged` 能让前端 UI 同步到锁屏/通知栏实际切到的歌曲；同索引不同歌单点歌不再失灵；反馈区 GitHub 链接可复制；播放控制区域排在歌单切换之前。验证结果：`npm test -- --run src/hooks/useMusicPlayer.test.tsx` 18 条通过；`npm test -- --run src/App.test.tsx` 15 条通过；`npm test -- --run` 6 个测试文件、48 条用例通过；`npm run build` 通过；`npm audit --audit-level=moderate` 返回 0 vulnerabilities；`npm run android:apk` 成功产出 APK。

发布版本递增到 `versionCode=9`、`versionName=1.0.8`，外发包路径为 `C:\AI\Android\jiujiu-personal-player-v1.0.8-debug.apk`。APK 复查结果：`apksigner verify --verbose` 通过，v2 签名为 `true`；`aapt dump badging` 显示包名 `cn.jiujiu.personalplayer`、应用名 `99新自用唱机`、`minSdkVersion=24`、`targetSdkVersion=36`；`zipalign -c -p 4` 通过。移动视口 `390x844` 冒烟检查显示 `bodyScrollWidth=375`、`clientWidth=375`，控制区在歌单条之前，GitHub 链接没有撑出横向溢出；检查图保存为 `C:\AI\Android\jiujiu-player-v1.0.8-mobile-check.png`。本次 APK SHA256 为 `3B4D96FA6821110F3C8A918B5AE54D7709708E28DE3012C67A5241D234F2FED6`。

## 当前歌单导入入口、反馈复制与前台播放服务

本轮真机反馈集中在三处：歌单切换条上已经有加号，下面再放“添加到：歌单x”会重复且占空间；反馈区的“复制失败”对用户没有帮助；后台播放一段时间后仍会停，且回到 App 时偶发“界面显示暂停、实际还在播放”。处理前先按 TDD 补了红灯：`App` 断言不再渲染“本地导入/添加到”区域、只有当前歌单显示“给歌单x添加歌曲”和重命名入口；反馈区新增“复制公众号名”和剪贴板失败时的“长按复制 GitHub 链接”；`useMusicPlayer` 新增原生播放器仍在播放时前端应重新同步为播放态的测试。

UI 结构上，`PlaylistSwitcher` 现在同时承担“查看/导入目标歌单”的职责：当前歌单卡片右侧才显示加号和笔，其他歌单只作为切换按钮，底部独立 `ImportActions` 从 `App` 中移除。这样用户点到歌单三时，只有歌单三露出添加和重命名操作，导入目标不会和正在播放的歌单混在一起。反馈区改成更产品化的交互：公众号名可一键复制，二维码可点开放大；GitHub 链接复制失败时不再显示“复制失败”，而是保留可长按复制的实际链接和提示。

后台播放的根因分两层：`1.0.8` 已经把队列和锁屏下一首交给原生层，但还没有前台服务，Android 仍可能在锁屏/后台一段时间后降低进程优先级；前端同步逻辑又只在 `isPlaying=true` 时轮询 `NativeAudioPlayer.getState()`，所以一旦 React 状态误以为暂停，就不会再从原生播放器纠正回来。现在 Android 侧新增 `PlaybackForegroundService`，声明 `FOREGROUND_SERVICE` 和 `FOREGROUND_SERVICE_MEDIA_PLAYBACK` 权限，并在原生播放开始时启动 `mediaPlayback` 前台服务、暂停/结束/释放时停止；前端则只要当前曲目是 `nativeUri` 就持续同步原生状态，避免“显示暂停，实则播放”。

发布版本递增到 `versionCode=10`、`versionName=1.0.9`，外发包路径为 `C:\AI\Android\jiujiu-personal-player-v1.0.9-debug.apk`。验证结果：先红后绿的定向测试通过；`npm test -- --run` 6 个测试文件、50 条用例通过；`npm run build` 通过；`npm run android:apk` 通过并完成 Capacitor sync 与 Gradle `assembleDebug`；`apksigner verify --verbose` 通过，v2 签名为 `true`；`aapt dump badging` 显示包名 `cn.jiujiu.personalplayer`、`versionCode=10`、`versionName=1.0.9`、`minSdkVersion=24`、`targetSdkVersion=36`；`zipalign -c -p 4` 通过；`aapt dump permissions` 确认 APK 包含 `WAKE_LOCK`、`FOREGROUND_SERVICE`、`FOREGROUND_SERVICE_MEDIA_PLAYBACK` 和 `POST_NOTIFICATIONS`。移动视口 `390x844` Playwright 冒烟检查显示 `bodyScrollWidth=390`、`clientWidth=390`，无横向溢出；检查图保存为 `C:\AI\Android\jiujiu-player-v1.0.9-mobile-check.png` 和 `C:\AI\Android\jiujiu-player-v1.0.9-feedback-check.png`。本次 APK SHA256 为 `40AD6D550F80D006F783CE4608A93A4F992EF291CFA1139EF0BA92D583E98044`。

## 歌单操作态收起与轻毛玻璃质感

本轮真机截图暴露出一个 UI 语义问题：`PlaylistSwitcher` 把“当前查看的歌单”和“正在操作的歌单”混成同一个状态，所以当前歌单卡片会永久显示加号和重命名笔。手机宽度下三个字的“歌单一”也会被这两个操作入口挤到省略号。处理方式是拆出 `actionPlaylistId`：`activePlaylistId` 仍表示当前查看/导入目标，`actionPlaylistId` 只表示临时操作态。点击歌单卡片会显示该歌单的加号和笔；点击页面外部或按 Escape 会收起；收起后歌单仍保持选中，只是不再把操作按钮常驻在卡片里。

测试先补红灯再改实现：`App.test.tsx` 现在断言空状态下不会默认渲染“给歌单一添加歌曲”和“重命名 歌单一”，点击“查看 歌单一”后才出现；新增“点击歌单切换条外部后隐藏歌单操作按钮”的回归用例。由于导入入口从常驻变为临时操作态，测试里的文件上传 helper 也统一先触发歌单操作态，避免以后误以为隐藏的 input 仍可直接使用。

视觉上只做轻量高级化，不改回重色系。卡片和歌单切换条改为半透明白底、细边和 `backdrop-filter`，歌单 tab 常态保持完整文字宽度，操作态才在横向滚动条内部适度变宽，避免撑开整页。这个边界很重要：毛玻璃只服务层次和触感，不能变成大面积装饰，也不能让移动端布局重新横向溢出。

验证结果：`npm test -- --run src/App.test.tsx -t "hides playlist actions"` 先失败后通过；`npm test -- --run src/App.test.tsx` 17 条通过；`npm test -- --run` 6 个测试文件、51 条用例通过；`npm run build` 通过；`npm audit --audit-level=moderate` 返回 0 vulnerabilities。移动视口 `390x844` 浏览器验证显示常态 `addVisible=false`、`renameVisible=false`，点击歌单后 `addVisible=true`、`renameVisible=true`，点页面标题后两者恢复为 `false`；`bodyScrollWidth=375`、`docClientWidth=375`，无横向溢出，歌单切换条计算出的 `backdrop-filter` 为 `blur(18px) saturate(1.12)`。

发布版本递增到 `versionCode=11`、`versionName=1.0.10`，外发包路径为 `C:\AI\Android\jiujiu-personal-player-v1.0.10-debug.apk`。APK 复查结果：`apksigner verify --verbose` 通过，v2 签名为 `true`；`aapt dump badging` 显示包名 `cn.jiujiu.personalplayer`、应用名 `99新自用唱机`、`versionCode=11`、`versionName=1.0.10`、`minSdkVersion=24`、`targetSdkVersion=36`；`zipalign -c -p 4` 通过。本次 APK SHA256 为 `F7D5C6A14FC7FF11C433F3F68735EC1937258A747BB3473772B8EEE8113CB660`。
# 2026-06-23 技术日志

## v1.0.13：自动本地媒体扫描、虚拟滚动与随机播放重构

本轮新增自动本地扫描能力：Android 侧在 `LocalMusicPickerPlugin` 中实现 `scanAudioFiles()`，通过 `MediaStore.Audio.Media.EXTERNAL_CONTENT_URI` 一次查询获取全部本地音频，Java 层组装 `JSArray` 后批量回传前端。与手动选歌不同，MediaStore 查询已包含文件名、MIME 类型和文件大小，无需逐文件调 `ContentResolver`，4000 首也秒级完成。

前端新增导入模式选择：自动读取 vs 手动选择 vs 文件夹导入三者并列，自动读取为首选。导入流程完成后直接返回 `Song[]`，由调用方自行决定写入哪个歌单。

虚拟滚动首次实装：歌单长度超过 `VIRTUALIZE_THRESHOLD=120` 时触发虚拟化，只渲染可视区附近的歌曲行。核心思路：根据 `scrollTop` 和 `ROW_HEIGHT` 计算可见范围 `startIndex`/`endIndex`，用 `paddingTop`/`paddingBottom` 撑高滚动条高度。随机播放 `shuffleQueue` 从全局 `songs` 变为导出函数，支持虚拟列表场景下的按需生成。

测试覆盖：新增自动扫描返回 `Song[]`、虚拟列表空状态与触发条件、随机队列生成器等回归用例。验证结果：`npm test -- --run` 49 条通过，`npm run build` 通过，`npm audit` 0 vulnerabilities。

## v1.0.14 – v1.0.16：虚拟滚动修复（三轮）

首版虚拟滚动在 Android WebView 真机上翻几十首后卡死，排查与修复分三轮推进。

**第一轮 (v1.0.14)**：将 `setListScrollTop` state 方案改为 ref + rAF 持续读取，但 rAF 闭包里的 `ul` DOM 引用在 React re-render 后变为 stale，scrollTop 无法正确更新。替换为 `ul.addEventListener('scroll')` 原生监听 + rAF 节流 `forceUpdate`，CSS 补 `overscroll-behavior: contain`。

**第二轮 (v1.0.15)**：滚到 100 首左右仍卡死。根因进一步判断为 Android WebView 中内联 `paddingTop`/`paddingBottom` 被 React 重绘修改后 scrollTop 被动跳动——WebView 为保持内容视觉位置不变而去修正滚动位置，导致用户手势无法突破当前可视窗口。删掉 rAF 轮询，scroll handler 内从 `listRef.current` 实时读 scrollTop，rAF 仅用于节流 `forceUpdate`，CSS 增加 `overscroll-behavior: contain` 和 `-webkit-overflow-scrolling: touch`。

**第三轮 (v1.0.16)**：前两轮均未消除根本矛盾——padding 方案在 Android WebView 上的 scrollTop 跳变不可靠。改为提升阈值方案：`VIRTUALIZE_THRESHOLD` 从 120 提到 2500，用户 1000 首歌的常规场景直接全渲染，Android WebView 1000 个 DOM 节点完全承受。等真遇到数千甚至上万首的极端场景，再启用 `content-visibility: auto`（CSS 原生能力，不靠 JS padding 操控滚动位置）做真正的虚拟化。

## v1.0.17：手动选歌大容量优化（ContentResolver 旁路）

**问题**：用户手动选择 4000+ 首歌导入歌单时 WebView 黑屏无响应（自动读取本地正常，因为 MediaStore 一次查询即可）。
**根因**：`toSongObject()` 对每个文件调 3 次 ContentResolver（`queryDisplayName` / `queryMimeType` / `querySize`），4000 文件 = 12000 次阻塞主线程 IO 操作。
**方案**：重写 `toSongObject` 方法体为快速通道——从 `uri.getLastPathSegment()` 提取文件名，从扩展名通过 `MimeTypeMap.getSingleton()` 推断 MIME 类型，不碰 ContentResolver 游标。用 Node.js Buffer 级别字节搜索 + 替换方法体，全程不经过字符串编码转换，避免损坏 Java 源文件中的中文字节。时间从分钟级降到秒级。

## 验证总结

各版本验证链：`npm test -- --run` 从 49 条增长至 56 条全通过；`npm run build` 所有版本正常；`npm audit --audit-level=moderate` 返回 0 vulnerabilities；APK 均通过 `apksigner verify --verbose`（v2 签名）、`aapt dump badging`（包名/版本校验）、`zipalign -c -p 4`（4 字节对齐）。发布版本从 v1.0.13 (versionCode 14) 迭代至 v1.0.17 (versionCode 18)，APK 存放在 `C:\AI\Android\` 下对应版本号路径。

## 工具体验记录

本轮在编码修复过程中多次暴露工具链边界：
- PowerShell `Add-Content -Encoding UTF8` 会改变文件 BOM 状态和换行符，导致 UTF-8 无 BOM 文件在 Windows 编辑器中显示为乱码。操作 Markdown/代码文件时应避免使用 `Add-Content`，改用 Node.js Buffer 级读写。
- `cc -p` 和 `claude -p` 的只读项目审查在代理不稳定时容易超时（30–120 秒），适合做辅助判断但不宜作为自动化流程的唯一依据。长审查前先跑 `CC_OK`/`CLAUDE_OK` 最小探针确认代理可用。
- `ZCode.exe --version` 无法在命令行静默执行，会启动 GUI 主程序。需要版本号时改查文件属性或注册表。
- Node.js REPL 模式下 `Buffer.from(str, 'utf8')` + `fs.writeFileSync(path, result)` 是当前工具体系中最可靠的字节级写文件方式，特别是在 Windows 中文环境下操作包含中文的纯 UTF-8 文件时。

# 2026-06-24 技术日志

## v1.0.20：4000 首手动导入保护与 GitHub README 编码修复

本轮先把两个长期缠绕的问题拆开处理。GitHub README 乱码不是 GitHub 页面或浏览器缓存问题，而是仓库里的 `README.md` 文件本身已经变成 mojibake；用 UTF-8 读取时能直接看到大量 `闁/鐎/閻/鈧` 等字符。处理方式是重写 README 为干净 UTF-8，并新增 `scripts/check-encoding.mjs`，通过 `git ls-files` 扫描仓库内文本文件，检测 `\uFFFD` 和高密度 mojibake 字符。以后推送前跑 `npm run check:encoding`，可以在本地提前拦住中文文档损坏。

4000 首手动多选黑屏的根因不只在 React 列表渲染。此前已经绕开了逐文件 `ContentResolver` 查询，但 Android 文件选择器仍会把几千个 URI 一次性交给 App，原生层再一次性组装几千个 JS 对象回传 WebView，这条链路对低内存手机仍然危险。当前策略改为防御式处理：`LocalMusicPickerPlugin` 对手动 `ACTION_OPEN_DOCUMENT` 多选增加 `MANUAL_PICK_LIMIT=1200`，超过后不再继续组装歌曲对象，而是返回空 `songs`、`tooMany=true`、`count` 和明确提示“请用自动读取本地”。真正的大歌库导入边界交给“自动读取本地”，它走 Android MediaStore，一次查询媒体库，更适合 4000 首以上场景。

前端同步补了提示透传：`NativeMusicPickerResult` 新增 `message/tooMany/count` 字段，`App.importNativeAudio()` 会先显示原生层返回的提示，再判断是否有歌曲。新增回归测试覆盖“原生手动多选返回超量保护消息时，App 显示提示且歌单仍为空”。这个测试先红后绿，避免以后又把空 songs 直接静默 return。

版本递增到 `versionCode=21`、`versionName=1.0.20`，外发包路径为 `C:\AI\Android\jiujiu-personal-player-v1.0.20-debug.apk`。验证结果：`npm run check:encoding` 通过，扫描 62 个文本文件；`npm test -- --run` 6 个测试文件、57 条用例通过；`npm run build` 通过；`npm run android:apk` 通过并完成 Capacitor sync 与 Gradle `assembleDebug`；`apksigner verify --verbose` 通过，v2 签名为 `true`；`aapt dump badging` 显示包名 `cn.jiujiu.personalplayer`、应用名 `99新自用唱机`、`versionCode=21`、`versionName=1.0.20`、`minSdkVersion=24`、`targetSdkVersion=36`；`zipalign -c -p 4` 通过。本次 APK SHA256 为 `98377F5A8A82177D33E285F422EEC44E7738DD542994D12E9798241832392F63`。

## v1.0.21：播放范围与播放模式重启还原

本轮处理两个播放偏好类问题：退出重进后“当前播放”里勾选的歌单范围会被自动叉掉，以及乱序/循环等播放模式容易回到顺序。根因确认后拆成两层：播放模式字段 `playbackMode` 早已存在于 storage，但缺少覆盖“重启还原”的新回归测试；播放范围 `selectedPlaybackPlaylistIds` 则完全没有进入 `LibraryState`，所以重开后 `useMusicPlayer` 初始化只能退回 `[currentPlaylistId]`，表现为用户之前勾选的其他歌单被取消。

修复方式：`LibraryState` 新增 `selectedPlaybackPlaylistIds` 字段；`saveLibraryState()` 写入该字段，`loadLibraryState()` 对旧版本数据兼容，缺字段时回退到当前/默认歌单，并过滤不存在的歌单 id。`useMusicPlayer` 初始化时用保存的播放范围恢复 `selectedPlaybackPlaylistIds` 和 ref，后续保存 effect 也把播放范围和 `playbackMode` 一起落盘。这样退出前如果勾选了“歌单一 + 歌单二”，并切到乱序，重开后仍会保留这两个状态。

测试先红后绿：新增 storage 测试覆盖保存/读取 `selectedPlaybackPlaylistIds`；新增 hook 测试覆盖保存了两个歌单和 `shuffle` 后重启还原。验证结果：定向测试先失败于只还原 `['playlist-2']`，修复后通过；`npm test -- --run` 6 个测试文件、58 条用例通过；`npm run check:encoding` 通过，扫描 63 个文本文件；`npm run build` 通过；`npm run android:apk` 通过并完成 Capacitor sync 与 Gradle `assembleDebug`。

发布版本递增到 `versionCode=22`、`versionName=1.0.21`，外发包路径为 `C:\AI\Android\jiujiu-personal-player-v1.0.21-debug.apk`。APK 复查结果：`apksigner verify --verbose` 通过，v2 签名为 `true`；`aapt dump badging` 显示包名 `cn.jiujiu.personalplayer`、应用名 `99新自用唱机`、`versionCode=22`、`versionName=1.0.21`、`minSdkVersion=24`、`targetSdkVersion=36`；`zipalign -c -p 4` 通过。本次 APK SHA256 为 `B6B969275D30CE6B0A4BA3EBF798BBDF8C03EC066190FEA2910781CEB766C1B1`。

# 2026-06-25 技术日志

## v1.0.22：Android 文件夹递归导入

本轮处理“多选太费事，能不能直接添加某个完整文件夹”的需求。产品边界定为：用户在当前歌单点加号后选择“选文件夹”，Android 原生层打开系统文件夹选择器；选中大文件夹后递归扫描其所有子文件夹，把识别到的音频统一加入当前歌单，不按子文件夹自动拆歌单。这样导入目标保持单一，避免“当前选的是歌单三，结果子文件夹被拆到歌单四/五”的隐性混乱。

前端把原来的原生加号改成轻量导入菜单：`选歌曲` 继续走手动单选/多选，`选文件夹` 走新的 `pickAudioFolder()`。网页环境仍保留普通 `<input type="file" multiple>`，不再伪装成支持文件夹导入；文件夹能力只在 Android APK 内出现。新增回归测试覆盖：文件夹导入的歌曲进入当前歌单、不会自动创建拆分歌单、原生多选旧流程仍可用。

Android 侧在 `LocalMusicPickerPlugin` 增加 `ACTION_OPEN_DOCUMENT_TREE`，拿到 tree URI 后用 `DocumentsContract.buildChildDocumentsUriUsingTree()` 递归查询子节点，支持 `mp3/flac/wav/m4a/aac/ogg/opus` 等常见扩展和 `audio/*` MIME；扫描上限设为 8000 首，超过后会提示“已导入前 N 首”。文件名保留相对路径，例如子文件夹中的歌会显示为 `子文件夹/歌名`，方便用户知道来源。

验证结果：`npm test -- --run src/App.test.tsx -t "Android folder"` 通过；`npm test -- --run` 6 个测试文件、59 条用例通过；`npm run check:encoding` 通过，扫描 63 个文本文件；`npm run build` 通过；`npm run android:apk` 成功产出 APK。发布版本递增到 `versionCode=23`、`versionName=1.0.22`，外发包路径为 `C:\AI\Android\jiujiu-personal-player-v1.0.22-debug.apk`。APK 复查结果：`apksigner verify --verbose` 通过，v2 签名为 `true`；`aapt dump badging` 显示包名 `cn.jiujiu.personalplayer`、应用名 `99新自用唱机`、`versionCode=23`、`versionName=1.0.22`、`minSdkVersion=24`、`targetSdkVersion=36`；`zipalign -c -p 4` 通过。本次 APK SHA256 为 `B8B94812170F9F504A4DC2DF24AC2753D68C12895FDDC1BD32BAF23340611DCC`。

# 2026-06-26 技术日志

## v1.0.23：文件夹导入扫描不卡主线程

本轮针对真机反馈“导入文件夹会黑屏几秒”做根因修正。v1.0.22 的功能路径是可用的，但 `pickAudioFolderResult()` 在 Android Activity 回调里直接递归 `DocumentsContract` 查询子目录，并同步组装完整 `JSArray` 后再 resolve 给前端。目录层级深或音频数量多时，这段 I/O 和对象组装会占住界面线程，表现为短暂黑屏或 WebView 假死。

前端先补了可感知状态：用户点“选文件夹”后，在等待原生扫描 Promise 返回期间显示“正在扫描文件夹，请稍等。”；如果用户取消文件夹选择且没有原生提示，提示会自动清空，避免残留。对应 `App.test.tsx` 的文件夹导入用例改为 deferred promise，先验证扫描中提示出现，再 resolve 两首模拟歌曲，最后验证仍然进入当前歌单且不拆分歌单。这个测试先红后绿。

Android 侧把文件夹扫描从回调线程挪到 `ExecutorService` 单线程后台任务里，回调只负责拿到 tree URI、持久化读权限并投递扫描任务。`handleOnDestroy()` 会关闭 executor，跟 Capacitor 内置 HTTP 插件的线程池生命周期保持一致。这样目录递归扫描阶段不再阻塞主界面；仍需注意，扫描结束后一次性把大量歌曲对象传回 WebView 时仍可能有轻微停顿，后续如果真机仍卡，应继续做分批回传/分批入库。

验证结果：文件夹导入测试先红后绿；`npm test -- --run src/App.test.tsx -t "Android folder"` 通过；`npm test -- --run src/App.test.tsx` 22 条通过；`npm test -- --run` 6 个测试文件、59 条用例通过；`npm run check:encoding` 通过，扫描 63 个文本文件；`npm run build` 通过；`npm run android:apk` 成功产出 APK。发布版本递增到 `versionCode=24`、`versionName=1.0.23`，外发包路径为 `C:\AI\Android\jiujiu-personal-player-v1.0.23-debug.apk`。APK 复查结果：`apksigner verify --verbose` 通过，v2 签名为 `true`；`aapt dump badging` 显示包名 `cn.jiujiu.personalplayer`、应用名 `99新自用唱机`、`versionCode=24`、`versionName=1.0.23`、`minSdkVersion=24`、`targetSdkVersion=36`；`zipalign -c -p 4` 通过。本次 APK SHA256 为 `5EE43DA30A200DF5C1A15B621CE18C237C3F803D67B3B922661B3D31B928A7FA`。

# 2026-07-15 技术日志

## v1.0.24：Media3 原生后台播放核心

本轮处理后台播放、锁屏切歌与应用界面状态长期互相打架的结构性问题。旧实现由 Capacitor 插件持有 `MediaPlayer`，另起一个只显示通知的前台服务；React 卸载和插件销毁都会释放播放器，而原生层与 React 又各自维护一套队列、随机和自动切歌逻辑。结果是 WebView 退到后台后可能停播、锁屏下一首与实际曲目不一致、恢复应用时页面状态覆盖后台状态。修复后改用 Media3 `ExoPlayer + MediaSessionService`：`PlaybackService` 独占播放器、媒体会话、音频焦点、耳机拔出处理和队列；`NativeAudioPlayerPlugin` 只通过 `MediaController` 下发命令与回传状态，不再创建、释放或停止播放器服务。

前端同步收敛为单一真相源。Android 原生歌曲的上一首/下一首直接交给服务；服务负责自动续播与播放模式，React 不再收到 `ended` 后自行切第二遍。应用恢复时先调用 `getState()` 水合正在播放的曲目，再决定是否加载本地保存的选中项；进度改由原生 `progress` 事件推送，删除每秒 `getState()` 轮询，并在 App 退到后台时停止进度事件定时器；React 树卸载时只移除监听，不调用原生 `release()`。乱序模式改为前端每次进入时显式生成一份新顺序，再作为 `repeat-all` 队列交给 Media3，避免复用原生旧 shuffle order。新增回归测试覆盖“恢复不重载歌曲”“原生下一首由服务处理”“不轮询”“卸载不停止服务”“每次进入乱序重排原生队列”，Web 测试由 59 条增至 62 条。

Android JVM 单测首次暴露了 Windows 中文路径边界：测试类已经编译，但 Gradle 8.14.3 写入 worker classpath 响应文件时把 `C:\AI\设计\自用99新唱机` 编成乱码，最终报 `ClassNotFoundException`。业务代码无关，解决方法是把隔离 worktree 放到纯英文路径 `C:\AI\worktrees\jiujiu-native-playback-core`；同一测试随即通过。以后在中文主仓库下做 Android JVM 单测，应继续使用英文 worktree，APK 构建本身不受该问题影响。

验证结果：`npm run check:encoding` 通过，扫描 67 个文本文件；`npm test -- --run` 6 个测试文件、62 条用例通过；`npm run build` 通过；`npm audit --audit-level=moderate` 为 0 vulnerabilities；Gradle `testDebugUnitTest` 和 `assembleDebug` 通过。发布版本递增到 `versionCode=25`、`versionName=1.0.24`，外发包为 `C:\AI\Android\jiujiu-personal-player-v1.0.24-debug.apk`；APK v2 签名、`zipalign`、包名、版本和 `FOREGROUND_SERVICE_MEDIA_PLAYBACK` 权限检查通过，SHA256 为 `BF40D9D51E62557EF9EA7A450F95E5DF1D1FEDFE816C33C4BADFAF9381987E1D`。本机没有连接 Android 设备，因此“锁屏后连续播完多首、通知栏控制与界面一致”仍需在真机安装此包后验收。

# 2026-07-18 技术日志

## v1.0.25：APE 按需解码、视频混音与自动读取入口

本轮先定位了 `青花瓷.ape` 无法播放的两层原因：前端和 Android 文件选择器的后缀白名单都没有 `ape`，而 Media3 标准解码器也不支持 Monkey's Audio。只放开后缀会让文件进歌单但依旧无法播放，因此 Android 端接入本地构建的 `FFmpegKitNext 8.1.0`。实现没有在导入时转码：`ApeSourceRegistry` 在原生队列建立时登记 APE 源，`ApeDecodingDataSource` 只在 Media3 真正打开那一首时，用 FFmpeg 解到 `cacheDir/ape-playback/<sha256>.wav`，成功后复用缓存，失败会删除半成品并把错误映射为“此 APE 文件无法解码或已损坏”。这样 4000 首导入和文件夹扫描不会被 APE 转码放大成黑屏风险。

依赖方面，已验证旧 `com.arthenica:ffmpeg-kit-*` Maven 工件不可解析，不能再用。改为从上游 `FFmpegKitNext v8.1.0` 用官方 `android-r27d` profile 构建，并把生成的 `bundle-android-aar-24-maven` 放到忽略目录 `android/.ffmpeg-kit-next-maven/`。WSL 环境的 `cpu-features` GoogleTest 下载会被 DNS 卡住，因此新增补丁关闭那套非运行时单测；FFmpeg 和 AAR 构建仍完成。默认 bundle 不带 GPL 选项，许可证边界是 LGPL v3；新电脑复建路径、补丁和复制命令已记录在 `docs/third-party/ffmpeg-kit.md`。

视频启动导致音乐暂停的根因是 `PlaybackService` 为 ExoPlayer 开启了自动音频焦点处理。`PlaybackServicePolicy` 现在关闭这个自动让渡，但保留耳机拔出暂停；普通有声视频不再主动让音乐停止，来电、语音助手和系统级独占音频仍以 Android 系统行为为准。自动读取歌单也不再复用普通歌单导入菜单，而是直接执行 MediaStore“读取本机音乐/重新扫描本机音乐”；普通歌单仍有明确的“选歌、可多选”和“选文件夹”。

本轮按先红后绿增加了 APE 后缀、缓存命名/失败清理、APE 源登记、后台播放策略、自动读取入口和原生 APE 错误提示的回归测试。最终 `npm run check:encoding` 通过，扫描 69 个文本文件；`npm test -- --run` 6 个测试文件、64 条用例通过；`gradlew.bat :app:testDebugUnitTest` 通过；`npm run android:apk` 成功。外发包为 `C:\AI\Android\jiujiu-personal-player-v1.0.25-debug.apk`，包名 `cn.jiuju.personalplayer`，`versionCode=26`，`versionName=1.0.25`，大小 `89,640,270` bytes，SHA256 为 `FCF5D0AC62A244E5D9DE2A37C48288A07D0068319483BC4BABED0D5F5A82848E`；APK v2 签名、`zipalign -c -p 4` 和前台媒体服务权限检查均通过，包内包含四种 ABI 的 `libffmpegkit.so`、`libavcodec.so` 和 `libavformat.so`。

本机 `adb devices` 没有连接设备，所以仍需真机验收三件事：导入并播放真实 `青花瓷.ape`、后台播放时打开带声音的视频是否保持音乐、锁屏状态连续播放与下一首是否仍和界面一致。当前包体比 v1.0.24 明显变大，原因是带入四 ABI 的 FFmpeg native 库；发布前若要减小下载体积，可在稳定后改为按 ABI 分包。

合并到主仓库后的复验还发现一个接手边界：本地 Maven 仓库按设计被 `.gitignore` 排除，新的 checkout 若没有先放入该目录，Gradle 会明确报找不到 `com.arthenica:ffmpeg-kit-next:8.1.0`。这不是允许忽略的构建前提，因此将经验证的 Maven 仓库压缩为 Release 附件，并新增 `npm run android:bootstrap-ape`：它从固定 Release 下载、解压并校验 AAR 后才允许 Android 构建继续。二进制依赖仍不进 Git 历史；需要独立重建时保留上节 WSL/Nix 路径。

第一次公开下载验证还暴露 Windows PowerShell 的默认 TLS 协商会被 GitHub 主动断开。下载脚本现在显式锁定 TLS 1.2，并在模拟全新 checkout 时成功从 Release 恢复 AAR；解压产物与构建缓存的 AAR 均为 `39,254,968` bytes、SHA256 `02D504FC4802368E2AE34CAA4752128DDA5CAF3E8352DBBC1FA7B1573A7DA642`。以后若 Release 下载地址或依赖版本变更，必须同时更新脚本、Release 附件和本节记录，不能只改其中一处。

# 2026-12-08 技术日志

## v1.0.26：跨歌单快捷搜歌与 GitHub Actions 自动出包

本轮针对“想听哪首歌直接搜歌名”的高频使用场景，新增本地歌曲搜索功能。入口保持首屏简洁，仅在顶部栏右侧新增搜索图标按钮，点击后弹出搜索层并自动聚焦输入框；支持按歌名、歌手、专辑名大小写不敏感匹配以及空格多关键词分词，并按精确匹配/前缀匹配/包含匹配排序。默认搜索全部歌单（每条结果标注所属歌单名称），同时支持一键切换到“仅当前歌单”，在当前歌单搜不到时提供一键改搜全部歌单的兜底按钮。

播放联动方面，在 `useMusicPlayer` 中抽出 `playSongInPlaylist(playlistId, songId)`，`playSong(songId)` 复用同一实现，确保在搜索弹窗中点击其他歌单的歌曲时能直接切歌并立即播放，同时不打乱原有 Media3 原生队列与播放范围逻辑。为兼容数千首歌的大歌库，搜索层使用 `useDeferredValue` 避免输入卡顿，并将单次渲染上限控制在 150 条且提示总命中数。

构建与发布方面，本机未安装原脚本指向的 JDK 21 与 Android SDK，因此在 `.github/workflows/android-release.yml` 补充云端 Android 构建与 Release 发布工作流：推送 `v*` 标签后自动下载 `v1.0.25` Release 托管的 `ffmpeg-kit-next-8.1.0-maven.zip`、执行编码与单测校验、运行 `npm run android:sync` 与 `./gradlew assembleDebug`，并将 `jiujiu-personal-player-<tag>-debug.apk` 上传至对应 GitHub Release。版本号递增至 `versionCode=27`、`versionName=1.0.26`。

踩坑记录：Windows 环境下开启本机 HTTP 代理（`127.0.0.1:7897`）时，Git 默认 `http.sslbackend=schannel` 访问 GitHub 可能触发 TLS 握手失败，临时加上 `-c http.sslBackend=openssl -c http.version=HTTP/1.1` 即可稳定拉取与推送。另外在 PowerShell 执行策略受限环境下，调用 npm 需显式使用 `npm.cmd`。GitHub Actions Ubuntu runner 侧排查并修复了三处跨平台坑点：直接复用 runner 预装的 `sdkmanager`（绕过旧 action 请求废弃 `tools` 包）、用 Python `zipfile` 将 `v1.0.25` 中 Windows 打包的 `ffmpeg-kit-next` zip 反斜杠路径规范为 POSIX 路径解压，以及在 `./gradlew assembleDebug` 中通过 `-Dorg.gradle.java.home="${JAVA_HOME}"` 覆盖 `android/gradle.properties` 里的 Windows 路径。

验证结果：`npm.cmd run check:encoding` 通过；`npm.cmd test -- --run` 7 个测试文件、71 条用例全绿（新增 `src/lib/songSearch.test.ts` 5 条与 `src/App.test.tsx` 2 条）；`npm.cmd run build` 通过。真机上首次从本地 debug 包切换至云端 debug 包时，由于 debug 签名密钥不同，需先卸载旧版再安装新版。

## v1.0.27：搜索结果一键加入歌单与 arm64-v8a 包体瘦身

本轮针对大歌库场景补齐“搜到歌后顺手收进歌单”的闭环：在 `useMusicPlayer` 中新增 `addSongToPlaylist(targetPlaylistId, song)`，与搜索模块共用 `isSameSong` 判重规则（原生歌曲优先按 `nativeUri` 判重，网页歌曲按 `id`/`url`/元信息判重），加入目标歌单时为副本分配独立 `id` 并自动排除“自动读取本地”歌单；同时在 `removeSongs` 和 `clearPlaylist` 释放网页 `blob:` URL 时检查跨歌单共享引用，避免删除副本误伤原歌单播放。搜索结果卡片右侧新增轻量加号按钮，点击展开普通歌单选择区，已在该歌单的歌曲置灰提示“已在”，点击任意目标歌单即可直接收录并给出状态反馈。

包体优化方面，`v1.0.25`/`v1.0.26` 因包含四套 CPU 架构的 `FFmpegKitNext` 原生库导致 APK 达到约 85.5 MB。本次在 `android/app/build.gradle` 的 `defaultConfig` 中配置 `ndk { abiFilters 'arm64-v8a' }`，仅保留主流 64 位安卓手机架构，在保留完整 `.ape` 按需解码能力的前提下大幅缩减安装包体积；版本号递增至 `versionCode=28`、`versionName=1.0.27`。

验证结果：`npm.cmd run check:encoding` 通过；`npm.cmd test -- --run` 7 个测试文件、72 条用例全绿（新增“搜到后添加到歌单且防重复”交互回归测试）；`npm.cmd run build` 通过。

## v1.0.28（2026-12-13）首次点击播放

Android 恢复状态与装载队列时，界面可能已显示曲目，直接调用 play 会遇到空队列并误报编码不支持。现在按歌曲 ID 暂存播放意图，恢复已有曲目或加载完成后执行一次，暂停、切歌或加载失效时避免旧请求抢播。加载失败后可重新装载。版本码 29。

延迟 getState 和 load 的两条回归测试在修复前均失败，修复后 7 个文件共 74 条测试通过，前端构建通过。尚未用手机上的 4121 首歌库验证。

## 2026-12-26 · 花音电台与雪夜界面预览

本次在 v1.0.28 基础上开发。[本地页](../preview/jiujiu-local-390.jpg)、[电台页](../preview/jiujiu-radio-390.jpg)和[切台设置](../preview/jiujiu-interval-390.jpg)均为实际网页截图。桌面预览见 [README](../../README.md)。

复用同工作区 study-dj 的 24 台站表、8 台自习队列、封面与曲名逻辑，HLS 组件及许可证位于 public/radio。电台沿用用户选定的雪夜回眸图，本地页用 imagegen 生成配套唱片机插画，两幅插画保持静止。WebP 素材进入 PWA 缓存，直播流不做离线曲库。

App 通过 #local 和 #radio 导航，两套播放状态始终挂载。只有主动播放才切换音源，切换前同步撤销对方的播放请求，防止 Android 异步装载或电台重试在切走后突然恢复。空歌单仍可能有其他参与播放的歌单，因此只在整个媒体库为空时隐藏控制条。安卓 Media3 服务继续管理本地音乐，电台走 WebView，未承诺熄屏下的持续播放。

随机和顺序模式读取 hanane.rotationSeconds，默认 1080 秒。开始收到 playing 事件才计时，用时间戳计算剩余秒数，修改间隔只重置当前倒计时，不重连、不清空随机历史。定时关闭和跟随时段独立。用模拟流验证延迟连接、修改为 3 秒后切台、刷新恢复和改回默认值。用本地静音 WAV 验证导航、迷你播放条和暂停进度。Edge 检查了 320、360、390 和 1400 像素布局。Vitest 共 9 个文件 87 条测试通过。

本机 debug 证书与原 GitHub 安装包不同。为保护原歌单，预览包使用独立的 cn.jiujiu.personalplayer.preview 和桌面名「99新唱机·预览」。本机从项目目录运行 npm.cmd run android:sync 后执行 pwsh.exe -NoProfile -ExecutionPolicy Bypass -File .worktrees\android-local\Build.ps1。该本机脚本、SDK、Gradle 缓存均在忽略目录下，使用已有 JDK 21、Android API 36 与 FFmpegKitNext。将生成的调试包另存到 artifacts/jiujiu-huayin-preview-arm64.apk。已验签、核对包名与架构、核对 21 个网页构建文件和 APK 归档 CRC。没有在真机安装、收听外部直播或发布到 GitHub。

## 2026-12-26 · 日间模式和电台收藏

[日间主题](../preview/jiujiu-day-radio.jpg)沿用原插画，使用暖白、陶褐色，夜间仍为初始外观。主题选择写入 jiujiu.appearance，ThemeSwitch 同步网页主题色和 Capacitor SystemBars。两个入口和迷你栏切换主题时不重新装载播放器。

[关联本地歌曲](../preview/jiujiu-day-library.jpg)复用 hanane.songs 星标和 songSearch 搜索，本地页只读出同一份收藏。自动拆分常见的歌手和歌名分隔符，保留版本信息，由用户选择文件并保存 localSongId。移除原歌曲后回到「找本地」状态。未提供曲名的直播可保存带 timeOnly 的时间标记。音频仍由本地歌单管理，星标不复制直播。用户可用单文件选择器导入已有音频并关联。浏览器只导出用户选择的 File，安卓限定 content URI 并用 ACTION_CREATE_DOCUMENT 选择副本位置。未引入音乐下载站、网络转存或录音功能。

Edge 使用模拟曲名和静音 WAV 走通跨页星标、切换主题与刷新、导入关联、回到本地播放、另存并逐字节比较，预览中“冬日来信”为测试名称。9 个文件 88 条测试通过，追加无曲名标记后定向 4 条也通过。新版 artifacts/jiujiu-huayin-day-preview-arm64.apk 和旧预览签名及包名一致。已核实签名、归档 CRC、21 个前端文件一致、DEX 的 saveAudioCopy 和前端的「记下此刻」。未真机安装或联网试听，未实际在安卓存储提供程序上另存。网页重新加载可能要重新选择文件。未发布。


## 2026-12-27 · 花音电台「雅」

[站表](../../src/radio/stations.json)从 24 台扩到 36 台，复用 [SomaFM](https://somafm.com/channels.json)、[YourClassical](https://www.yourclassical.org/streams)、[FIP](https://www.radiofrance.fr/fip) 和 [France Musique](https://www.radiofrance.fr/francemusique) 的官方目录。新增 12 张 SVG 封面。「雅」独立轮播 20 台，首台 Bossa Beyond，另含爵士、室内乐、钢琴、古典吉他、合唱、国风、世界音乐和灵魂乐。FIP Hip-Hop 放在全部电台的「外」。自习仍为 8 台。hanane.queue 优先于旧的 hanane.studyMode，切回全部恢复中外筛选。

[切台](../../src/radio/useRadio.ts)时随机历史不再混入上个分区的台。[备用线路](../../src/radio/stream.ts)只换 SomaFM 主机名，保留 256 kbps 或 128 kbps 的原始路径。无跨域响应头的 YourClassical 新台走原生音频标签。12 条新主线路的 HEAD 检查均返回 HTTP 200 和 audio/mpeg。三个 YourClassical 新台未接曲名，Piano Zen 与 FIP Hip-Hop 的曲名接口本次没有返回有效 JSON，仍可用「记下此刻」。

电台定向 10 条测试通过。沿用上文的 android:sync 与独立预览构建脚本生成 artifacts/jiujiu-huayin-ya-preview-arm64.apk，已验证签名、包名、arm64、CRC、33 个网页文件一致、36 条地址和新增 SVG。未联网试听、未真机安装、未发布。


## 2026-12-27 · 花音电台扩至 41 台

[频道表](../../src/radio/stations.json)新增 [Radio Paradise Main Mix](https://radioparadise.com/listen/main-mix)、[Radio Meuh](https://www.radiomeuh.com/)、[KEXP](https://www.kexp.org/streaming-urls/) 和 [NTS 官方目录](https://www.nts.live/api/v2/mixtapes)的 Poolside、Slow Focus，均归「外」。Slow Focus 同时进入「自习」，现有 9 台。「雅」维持 20 台。每个新台配一张独立 SVG。

NTS 的主线路是 MP3，备用是 HLS，按当前线路选择播放方式。KEXP 原生 AAC 160/64，使用公开 plays 接口取曲名。Radio Paradise Main Mix 使用 MP3 192/128。它与 Radio Meuh 暂用「记下此刻」。五主四备 HEAD 均为 200，未下载音乐或试听。11 条定向测试、前端构建与安卓预览构建通过，已核对独立包名、签名、归档 CRC、前端资源及 41 条主线路。产物 artifacts/jiujiu-huayin-41-preview-arm64.apk，未真机安装或发布。

[灯下白](https://podcasts.apple.com/cn/podcast/id1883429226)属于分集点播。Apple 中国区目录返回 61 集，喜马拉雅 RSS 本次返回空正文，最近三期音频的单字节范围请求均返回 403。仅核查可用性，未将播客写入直播队列。


## 2026-12-27 · 花音电台下分音乐和播客

[播客界面](../../src/podcasts/PodcastView.tsx) · [目录查询](../../src/podcasts/catalog.ts) · [播放与进度](../../src/podcasts/usePodcast.ts) · [手机](../preview/jiujiu-podcasts-390.png) · [桌面](../preview/jiujiu-podcasts-day.png)

一级导航仍为本地音乐和花音电台。音乐入口 #radio 保留 41 台，播客 #radio/podcasts。复用 Apple 公开 Search 和 Lookup 接口查询中国区节目及最近 100 期，支持搜索节目或主播。精选节目的 ID、封面地址与作者来自官方元数据。订阅使用 hanane.podcasts.* 本机存储，打开页面批量查更新并在未浏览节目标圆点。刷新或改选时取消旧查询。没有新增后台服务或 RSS 文本输入。

切换页面仅浏览，点播才互斥切换音源。播客用独立 HTMLAudioElement，关闭时移除事件处理器，保存进度和倍速。断点在 loadedmetadata 时恢复。避免把长访谈送进 18 分钟轮播。音频不可用时提供 Apple 单集页，不代理、不下载音频。《灯下白》61 期目录可见，原站最近三期在本机返回 403。其余四档最新一期 HEAD 返回 200，未做真人声音试听。

使用构建产物配合本地静态服务器在 Edge 检查了目录、真实搜索、订阅切换、日夜主题，320、390、670、760、1280 宽度无页面横向溢出。30 秒本地静音 WAV 拖到 12 秒并改为 1.5 倍，暂停并刷新后续播到 13 秒。电台与播客相关的 13 条定向测试通过。沿用独立预览签名与包名，生成 artifacts/jiujiu-huayin-podcasts-preview-arm64.apk，已验证 CRC、前端文件与构建一致、5 档节目和 41 个音乐地址。安卓真机及熄屏未测，未发布。


## 2026-12-27 · Study DJ 合并与播客扩展

主仓库保留唱机和 Study DJ 两条提交历史。旧 HTML、图集及动画的历史版本可通过提交 06644048 查看。统一入口为根目录 index.html，双击时加载 portable，Vite 构建时替换为 TSX 源码入口。构建脚本从同一份 dist 生成可在 file 协议执行的经典脚本、相对路径样式及第三方许可。Python 增强入口沿用回环端口和静态文件白名单。两个 Python 入口共用 src/radio/stations.json，不再单独维护 stations.js。旧控制与状态文件不纳入仓库。

播客目录新增 18 档，共 23 档。节目和来源见[选听说明](../podcasts.md)。逐档查 Apple 中国区目录，新增节目的最新单集 HEAD 均为 HTTP 200 且 Content-Type 为音频，未逐集试听。原有《灯下白》音频源的访问限制仍存在。初次双击 HTML 时部分目录未给空来源返回跨域头，改用 Apple 公开回调接口，脚本只在隔离的无同源权限 iframe 中执行。普通网页与安卓仍走 JSON 请求。Edge 已从本地 HTML 打开 41 台和 23 档节目，检查了主题筛选、单集列表及 320 至 1200 像素页面宽度。9 个测试文件共 93 条测试通过。预览包沿用独立应用 ID，未在安卓真机试听。


## 2026-12-27 · 方向 A 毛玻璃视觉重塑与网易云级体验升级设计定稿

[设计规范](../superpowers/specs/2026-12-27-direction-a-glass-and-netease-ux-design.md) · [可交互视觉原型](../preview/redesign-showcase.html)

完成当前前端视觉与体验缺口诊断，并交付零依赖可交互原型 [redesign-showcase.html](../preview/redesign-showcase.html)（复用 `public/radio/` 真实黑胶唱机、冬夜人物与电台封面素材），在无头 Edge `1440×900` 下完成方向 A（暗夜黑胶流光 / 宣纸暖雾日间）、方向 B（磨砂侧栏客户端）与全屏黑胶歌词页实机目视核验。用户最终拍板选定 **方向 A**，已将包含双模式毛玻璃 CSS Token、三层光学架构、沉浸全屏播放页、内嵌封面与 `.lrc` 景深歌词、队列抽屉与插播、本地红心、全局睡眠定时、Undo Toast、快捷键及验收红线的完整实施规范沉淀至 [2026-12-27-direction-a-glass-and-netease-ux-design.md](../superpowers/specs/2026-12-27-direction-a-glass-and-netease-ux-design.md)，待后续交由实现阶段落地。本轮未改动 `src/` 业务源码，未重新构建 APK。

## 2026-12-27 · 方向 A 本地实现与日间首页收尾

[双击入口](../../index.html) · [首次打开](../preview/glass-home.jpg) · [手机歌单](../preview/glass-mobile.jpg) · [花音电台](../preview/glass-radio.jpg) · [黑胶歌词](../preview/glass-lyrics.jpg)

接续 Astra 的本地实现。首次打开、无法读取存储时使用日间主题。HTML 首屏、React 和 PWA 启动色同步，保留 jiujiu.appearance 已有的 night 设置。空库首页收起不可用的播放栏，精选电台横排，导入后恢复双栏。无内嵌图片时隐藏右侧重复封面，使用轻量黑胶缩略图。清空入口移入多选。雪夜图右上角分离全屏和落花入口，歌词相邻行保持清晰。

Ctrl + K 按页面搜索，播放栏与 M 键共享静音操作，直播复用原来的静音状态。本地音频缓冲期间用户可能静音，淡入时通过回调获取最新音量。拖放支持音频和同名 LRC，外部歌词仅在当前会话保留。根目录 HTML 引用 portable，更新 TSX 或 CSS 后需运行 npm run build。

10 个文件共 107 项自动化测试通过。最后一次仅调整样式和 README 后重建并复核编码。Edge 直接打开本地 HTML，核对日夜切换与刷新、静音和恢复、手机队列、轻量模式、全屏与点词跳转。使用静音 WAV 和示例歌词，检查宽度 320 至 1440，未见页面横向溢出。本轮没有试听网络直播、安装安卓真机、打包或推送。

## 2026-12-27 · 恢复两级导航，分开本地曲库、音乐电台和播客

[双击入口](../../index.html) · [本地音乐](../preview/glass-home.jpg) · [手机歌单](../preview/glass-mobile.jpg) · [电台分区](../preview/glass-radio.jpg)

主导航只留本地音乐和花音电台。复用原有 #local、#radio、#radio/podcasts 路由与 radio-kind 样式，花音电台内切换音乐和播客，本次会话记住最后浏览的子页。本地去掉电台精选和电台收藏，改用全宽歌单与桌面拖放区域。既有星标和本地关联由花音电台的音乐页管理，不迁移或重写数据。在线页不响应本地拖放和队列快捷键。切页时清除弹窗及临时搜索状态，正在播放的音源继续使用底部控制栏。没有选中单集的空闲播客页不启用本地媒体键。

npm run build 已更新 portable。并行运行时有两条不同的交互用例先后超过 5 秒。将查询限定到对应导航和控件，保持原超时限制，npm test -- --run --maxWorkers=1 通过 10 个文件共 108 项测试。Edge 从 file 协议打开 HTML，用静音 WAV 和模拟的在线目录响应核对 320、390、1280 宽度下的导航、分区记忆、跨页面暂停与继续及搜索焦点。未连接直播或试听真实播客，未打包或发布。

## 2026-12-27 · 唱机界面、文件夹导入与播客单集搜索

[本地播放](../preview/glass-library.jpg) · [手机歌单](../preview/glass-mobile.jpg) · [音乐电台](../preview/glass-radio.jpg) · [直接打开](../../index.html)

保留黑胶唱机与雪夜人物原图。主导航与电台子页共用顶栏，缩短手机端的歌单工具区，歌曲大小移入详情。在「外观与快捷键」统一管理毛玻璃和省电模式。歌单改名使用页内对话框。播客可按标题筛选已加载的单集并切换时间顺序。

网页版可直接从本地打开。选择文件夹时保留 webkitRelativePath，避免同名文件及同名歌词跨子目录混淆。歌单内按相对路径或文件名、大小和最后修改时间去重，不读取音频内容来判重。浏览器刷新后可能要重新选文件，外部 LRC 只在当前会话可用。

npm run build 更新 dist 与 portable。npm test -- --run --maxWorkers=1 通过 10 个文件、110 项测试。用 Edge 双击入口检查 320 至 1440 像素的 9 个视口，未发现页面横向溢出。用静音 WAV 和同名 LRC 检查目录导入、重复选择、歌词、改名及跨页控制。在线目录使用模拟响应，未实听外部直播或播客，未打包或进行 Android 真机验证。

## 2026-12-27 · 花音三套独立交互稿

[三屏对照](../preview/studio/compare.html) · [完整预览](../preview/studio/index.html) · [手机截图](../preview/studio/compare.jpg)

三套布局复用原有插画和图集。A 由雪夜场景与左侧标题组成，手机端改在人物下方显示曲目信息。B 将封套、唱片与目录并排，触屏版将目录放在下方。C 的旋钮按指针相对圆心的角度调整音量，刻度只映射示例列表的索引，不代表真实广播频率。比较页并排嵌入三个独立视口，点标题可转到单个方案。

样稿仅使用本地文件，入口在 docs/preview/studio。单页用哈希切换方案，音频对象独立于视图。只有主动选择的音频会被浏览器播放，电台和播客采用静音示例，样稿不读写正式播放器的存储。原入口、portable、源码和原图不变。字体用 Google Fonts 的 Mrs Saint Delafield 与 Noto Serif SC 字形子集，图标取自项目已使用的 Lucide，许可文件在样稿同目录。

Edge 从 file 协议检查 320、390、768、1366、1440 和 1920 像素宽度，默认页均未出现横向溢出。已用静音 WAV 观察本地音频计时及更换外观后的续播，检查筛选、调台、旋钮和三屏对照。手机画面为浏览器模拟，未在 Android 真机验证。

## 2026-12-27 · A 样稿按选中内容交叉淡化封面

[打开 A](../preview/studio/index.html#A) · [封面效果](../preview/studio/covers.jpg)

旧版用固定伪元素铺图，重建播放控件时无法保留上一张封面。现在把背景放在界面外的独立容器内，保留 LISTEN.moe 的雪夜插画，其余项目按缩略图取图，背景边缘以同图模糊延伸。新图解码后用 760 毫秒交叉淡化，序号阻止旧请求覆盖新画面。快速切台最多叠三层，动画结束释放旧层。减少动态效果时直接替换。

使用 node scripts/build-studio-metadata.mjs 从 src/lib/audioMetadata.ts 生成样稿专用的普通脚本，更新解析器后同步运行。仅对选中的本地音频按需读取封面，保留最近 12 个内嵌图片地址。读不到封面时回退到示例图。原图、正式入口和 B、C 的外观不变。

Edge 直接打开 HTML，核对手机和桌面布局、切台中间帧、快速连切、收藏、静音及减少动态效果。用带 PNG 封面的静音 MP3 核对播放计时与大小图同步。播客和电台仍为样稿数据，未接入真实直播或安装 APK。

## 2026-12-28 · 经典默认皮肤、首页顺序和花音目录

[正式入口](../../index.html) · [皮肤与设置](../preview/hana-settings.jpg) · [网络搜台](../preview/hana-directory.jpg) · [分组编辑](../preview/hana-groups.jpg)

本地和花音分别记录皮肤，首次使用均选第一套「经典」。A 放映室沿用封面淡化并采用圆形快捷台标，B 唱片采用黑胶封套。设置只更新界面偏好，避免重新创建音频实例。无明确页面链接时使用启动顺序，旧增强入口首次使用仍进入花音。开屏复用 1448 × 1086 的雪夜插画，人物保持静止，用户可跳过或关闭。字体及 OFL 文件移至 public/fonts，样稿和正式版共用。

分组按电台 ID 维护成员，首次加载复用自习和雅，删除当前分组回到全部电台。新增台通过 ID 和 URL 去重。输入只筛选本机内容，提交才请求 Radio Browser，同时按需读取 [AirwaveDB 公开目录](https://github.com/AirwaveDB/api)（CC0 1.0）。快照生成于 2026-12-27，保留 44,912 条记录。下载同一批次 v1 中的 index.json、stations.ndjson、streams.ndjson 后运行 `node scripts/build-directory.mjs <v1目录>` 即可更新。仅保存目录数据，台名和节目相关权利归相应权利人。

双击 HTML 时浏览器限制 file 协议的 fetch，因此将压缩索引单独作为普通脚本加载。文件大于 Workbox 的默认预缓存上限，已排除出预缓存。网页托管时首次载入目录仍需要连到托管服务。增强播放只放行所需资源，新增字体后需同步维护 radio_web.py。

构建与 112 项测试通过。Edge 直接打开 HTML，检查 320 至 1440 像素宽度、默认经典、分区换肤、首页顺序、分组及重载。用静音样本核对换肤时播放计时继续。现场 Radio Browser 三个镜像均超时，备用目录能搜索并添加 Jazz Sakura，重载后可在分组中选中。实时成功响应使用模拟数据验证，未试播外部直播，未在 Android 真机验证。

## 2026-12-28 · 电台连接等待与 Radio Meuh 备用线路

[连接逻辑](../../src/radio/stream.ts) · [电台表](../../src/radio/stations.json) · [定向回归](../../src/radio/useRadio.test.ts)

旧版在重复收到 waiting 时重置超时时钟，单地址还会重复连接三次。现在首次等待和每次直播卡顿各有独立期限，同一轮 waiting 不延期。普通直播初次等待每次 8 秒，HLS 和 Zeno 分别为 23 秒和 18 秒。保留 Edge 跨域读取失败时的原生播放回退。连接时主面板和播放栏显示可取消的方形按钮，失败后显示重试入口。取消连接不写收听历史。

AirwaveDB 的 Radio Meuh 条目提供了第二个主机名，沿用 HTTPS 复查，两条线路的 HEAD 都返回 200、audio/mpeg 和相同的 icy-name。两者属于同一家服务商，共同网络故障仍可能同时影响两条线路。排查时可按不同服务商选台，用 HEAD 分辨握手超时和 HTTP 响应。个别电台不接受 HEAD，响应成功也不能证明能够持续播放。

构建与 22 项电台和页面测试通过。Edge 从根目录 HTML 启动，以模拟挂起、主源 503 和持续的静音 MP3 响应确认取消、备用源开播和暂停。有限文件到达 EOF 会触发直播中断，模拟时应保持流打开。未下载或试听真实直播。

## 2026-12-29 · 花音首屏、分区与沉浸播放

[本地入口](../../index.html#radio) · [电台视图](../../src/components/RadioView.tsx) · [沉浸播放](../../src/components/ImmersivePlayer.tsx) · [交互回归](../../src/App.radio.test.tsx)

分区下划线收回容器内，分区仅横向滚动，选中项越界时自动移入视野。三套皮肤按主面板 35% 可见比例交接播放栏，搜索或其他音源播放时保留底栏。关闭开屏后逐帧检查发现，挂载后再收起仍会触发淡出；改为首帧按滚动位置预判，随后交给观察器。无观察器时保留底栏。

音乐与播客改用分段导航，区分存曲目和喜欢电台。唱片窄屏用网格为工具留位，避免压住曲名。沉浸页复用音量、静音、切台倒计时和无曲名直播标记。旧交互测试限定查询范围，不改变超时或播放逻辑。

编码、119 项测试与构建通过，更新 dist 和 portable。Edge 直接打开根目录 HTML，在 390、750、768、1100、1440 像素下检查三套皮肤和日夜主题，30 组均无页面横溢、分区纵溢、首帧底栏闪现或末排遮挡。另查 12 个自定义分组、搜索及减少动态效果。复用本地 Playwright，检查脚本与截图保存在未跟踪的 artifacts/qa/。音频和曲名使用模拟数据，未试听外部直播或验证 Android 真机。

## 2026-12-29 · 长按删除电台与花音导航顺序

[电台操作](../../src/components/StationRemoval.tsx) · [本机电台列表](../../src/radio/useRadio.ts) · [导航与手势测试](../../src/App.radio.test.tsx)

花音打开时将「电台｜播客」放在花音旁边，切换启动顺序时一起移动。设置保持最后一项。沿用现有链接和皮肤，搜索结果中的本机电台、分组、喜欢、快捷选台和最近收听可长按删除。删除需要确认，可从分组面板恢复电台。曲目收藏独立保留。删除当前电台时停止播放，轮播和时段表跳过已删除电台，空分组留在管理面板。

参考 [React Aria 长按处理](https://github.com/adobe/react-spectrum/blob/main/packages/react-aria/src/interactions/useLongPress.ts)，复用现有弹窗。按住 550 毫秒触发，移动超过 10 像素、滚动、失焦或取消指针时放弃。触屏松手可能将点击重定向到弹窗，需拦截这次点击，等待用户重新按下确认。键盘 Delete 和鼠标右键也可打开确认框。

独立构建后在 Edge 下检查 320 至 1440 像素的六种宽度，验证鼠标长按取消、模拟触屏确认、重载和恢复，未请求直播。电台与页面相关 25 项用例通过，其中 3 项旧交互用例在默认 5 秒内未完成，单独使用 15 秒运行参数复查通过，未修改项目超时设置。未验证 Android 真机。

## 2026-12-30 · 设置里的换肤预览和电台分组快捷操作

[设置预览](../preview/hana-settings.jpg) · [编辑分组](../preview/hana-groups.jpg)

启动首页和皮肤作用范围分别使用分段按钮，打开设置时默认编辑当前页面。点预览图即刻生效，沿用原来的皮肤偏好，开屏和毛玻璃改为滑动开关。选择本地或花音皮肤不会改变启动顺序。

选中的分组旁显示铅笔，分组末尾显示加号。长按、右键或 F2 可直接编辑组名、图标和成员。快捷编辑和管理面板共用原来的分组表单，删除仍需确认。长按复用已有手势处理，避免松手误触。移动和滚动会取消长按。

基于 5534e3a 单独构建发布版，更新便携 HTML 引用的 JS 和 CSS。五项定向交互测试通过。Edge 检查日夜设置、选择皮肤、直接编辑和模拟触屏长按。默认分组在 320、375、390 和 1440 像素宽度下均能显示完整。未在安卓真机上测试。

## 2026-12-30 · 主视觉颜色与纸上访谈

[六色预设](../preview/hana-color.jpg) · [自定义颜色](../preview/hana-palette.jpg) · [经典皮肤播客页](../preview/hana-paper.jpg)

主视觉颜色跟随 jiujiu.design 持久化，本地和花音共用。奶油黄沿用原样式。其他颜色通过 OKLCH 分别生成明暗底色和交互色，旧浏览器使用混色回退。雪夜放映室持续使用深色基底。调色盘复用 [react-colorful](https://github.com/omgovich/react-colorful) 5.6.1，许可写入便携版 NOTICE。选择即保存，不读写媒体或播放列表。

经典播客横幅使用 A 样稿 Canvas 原画导出的 WebP 和 Noto Serif SC 访谈字形子集。唱片封套已有 paper-cover 类，播客改用 pod-landscape，避免横幅脱离布局。保留各皮肤的节目入口，单集序号来自原标题，缺少序号时不补编。续播进度来自原播放器，爱心在 hanane.podcasts.favorites 中保存单集 ID。

以 86bd9eb 为基础独立构建公开版。六项设置与播客相关测试通过。Edge 用公开目录的 62 期缓存和模拟进度核对双击 HTML、日夜配色、调色盘、刷新保留、重置、收藏筛选与 320/390 像素宽度。未实机试听。

## 2026-12-30 · 播客动态标题字体

原访谈字体只覆盖样稿的 180 个字符。Edge 在第 50 期标题中交替使用了 Noto Serif SC SemiBold、华文宋体和 Georgia。现在节目名和单集标题优先使用系统完整的 Noto Serif SC，其他系统按宋体族回退，子集仅用于固定印章。用同一份《灯下白》62 期目录缓存，在 Edge 以 150% 缩放逐条核对实际字形来源，混用字体的标题从 62 条降至 0 条。便携版只更新字体相关 CSS，播放脚本未变。


## 2026-12-30 · 播客主题分类自由编辑

[播客视图](../../src/podcasts/PodcastView.tsx) · [分类编辑](../../src/podcasts/TopicEditor.tsx) · [回归测试](../../src/App.radio.test.tsx)

将花音播客「发现节目」下原本写死的 5 个主题标签升级为可自由编辑的持久化分类（`hanane.podcasts.groups`），默认沿用「科技、商业、科学、人文、成长」预设。选中分类旁显示编辑铅笔并支持右键直开编辑，分类栏末尾提供 `+` 快速新建与右侧「分类」管理入口，弹窗支持新建、改名、上下调整顺序、按节目名/主播搜索并自由勾选内置 23 档精选与已订阅播客、二次确认删除及一键恢复默认；分类栏改为纯横向无滚动条滑动并自动将选中项移入视野。

验证结果：`npm.cmd run check:encoding` 通过（159 文件）；10 个测试文件共 124 项单元测试全部通过（其中 `App.test.tsx` 一条本地歌单旧用例在总串行跑中超 25ms 后单独复跑以 1.88s 通过）；`npm.cmd run build` 同步更新 `dist/` 与 `portable/player.js` / `portable/player.css`。无头 Chrome 直接打开 `index.html#radio/podcasts` 实拍验证桌面与 390px 竖屏分类栏、管理列表与成员编辑弹窗，横溢均为 0。未提交 Git，未实听外网播客及验证 Android 真机。
