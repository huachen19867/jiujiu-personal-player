# 99新自用唱机 · 花音电台

[下载完整 ZIP](https://github.com/huachen19867/jiujiu-personal-player/archive/refs/heads/main.zip) · [首次打开](docs/preview/glass-home.jpg) · [手机歌单](docs/preview/glass-mobile.jpg) · [花音电台](docs/preview/glass-radio.jpg) · [沉浸播放](docs/preview/glass-lyrics.jpg) · [节目目录](docs/podcasts.md)

解压整个文件夹，用 Edge 或 Chrome 双击根目录的 [index.html](index.html)。无需安装 Node.js，也无需启动服务器。请让 `portable` 和 `public` 留在同一目录下。网页支持导入本地音乐，电台和播客需要联网。打开页面不会自动播放。

一级导航为「本地｜花音｜设置」。进入花音后，「电台｜播客」紧跟花音，设置在最后。选择花音优先时，两个子页跟随花音一起移动。同一次打开期间，回到花音电台会恢复上次浏览的分区。浏览页面不打断当前声音，点播另一首歌、直播或单集才会切换音源。

打开[设置](docs/preview/hana-settings.jpg)，在「皮肤」右侧选择「本地」或「花音」，点预览图即可换肤。默认编辑当前页面，两个页面各自记住选择。第一套[经典](docs/preview/hana-classic.jpg)保留原版布局，也是两栏的默认选项。另有 [A 雪夜放映室](docs/preview/hana-cinema.jpg)和 [B 唱片手帖](docs/preview/hana-record.jpg)。A 的圆形台标可以横滑，点台标即可切台。

在设置的[主视觉颜色](docs/preview/hana-color.jpg)里，可选奶油黄（原色）、樱花粉、雾霾蓝、青瓷绿、藤萝紫、杏桃橙。点「更多」打开[调色盘](docs/preview/hana-palette.jpg)，拖动或输入六位十六进制色值即可预览并自动保存。颜色在本地、花音之间共用，日夜模式会调整明暗。选奶油黄即可恢复默认。

经典皮肤的播客页采用[纸上访谈](docs/preview/hana-paper.jpg)山水横幅。单集列表中点击期号或标题即可播放，当前集显示进度环。点爱心收藏单集，搜索栏旁的爱心可筛选本节目已收藏的单集。收藏仅存在当前浏览器。

「启动首页」决定导航顺序和下次直接打开时显示的页面。带有 `#local`、`#radio` 或 `#radio/podcasts` 的链接会直接打开指定页面。雪夜开屏可点击跳过，也可以在设置中关闭。系统启用减少动态效果时直接进入首页。

![本地音乐与歌单](docs/preview/glass-library.jpg)

花音播客的[三套单集样稿](docs/preview/episodes/README.md)可以看[三屏对照图](docs/preview/episodes/compare.jpg)。解压后打开 [docs/preview/episodes/index.html](docs/preview/episodes/index.html)，按 1、2、3 比较纸上访谈、深夜磁带和声音画廊。样稿仅模拟播放。

想回看最初的设计样稿，可以先看[手机三屏对照](docs/preview/studio/compare.jpg)，或看桌面版的[雪夜放映室](docs/preview/studio/a.jpg)、[唱片手帖](docs/preview/studio/b.jpg)和[蓝调频率](docs/preview/studio/c.jpg)。解压完整 ZIP 后，双击 [docs/preview/studio/index.html](docs/preview/studio/index.html) 体验交互，按 1、2、3 切换方案。[三屏对照页](docs/preview/studio/compare.html) 可同时操作三个独立样稿。样稿中的电台和播客为静音演示，可选择本地音频试听，刷新后不保留文件和收藏。根目录仍为正式播放器。

A「雪夜放映室」会随选中的电台、播客或本地音乐[渐变换封面](docs/preview/studio/covers.jpg)。首台保留雪夜女孩。试听本地歌曲时优先读取内嵌封面，读不到时用示例插画。开启系统的减少动态效果后直接换图。

在「本地音乐」点「选择文件夹」可一次导入多个子目录，也可以直接选文件。网页版在当前歌单内按相对路径（没有路径时用文件名）、大小和修改时间跳过重复文件，不比对音频内容。刷新网页后，浏览器可能要求重新选择文件或文件夹。

拖入音频和同名的 `.lrc` 文件，点「歌词」进入沉浸播放页。点带时间标记的歌词可以跳到对应位置。外部歌词只在本次打开时保留。歌单里的红心可收藏歌曲，旁边的插播按钮把它排到下一首。清空歌单的入口在「多选」中，需要再次确认。

桌面端按 `Ctrl + K` 搜索当前页面，按 `L` 切换沉浸播放，按 `Q` 打开本地队列，按 `M` 静音或恢复。在「设置」中可查看快捷键，关闭「毛玻璃质感」即可启用省电模式。睡眠定时适用于三种音源，直播只能按分钟定时。

## 从 Study DJ 迁移

两个项目已合并到本仓库。React、直接打开的 HTML 和 Android 使用同一套界面及[电台表](src/radio/stations.json)。旧版的可选落花保留在电台页右上角，默认关闭，人物与背景保持静止。已安装的旧 APK 不会随本次源码合并自动升级。

喜欢用本地服务器时，可运行 `npm ci` 后双击 `start-player.cmd`。Windows 上也可安装 Python 3.10+ 后双击 `增强播放.cmd`，通过 127.0.0.1:18724 使用本地增强播放。浏览器按来源保存收藏和进度，换浏览器、文件路径或端口后，已有记录可能无法直接读取。不要清理旧浏览器数据。

原版 Windows 命令行程序 `study_dj.py` 仍需 FFmpeg 或 imageio_ffmpeg，手动启动该脚本会立即播放。旧版 `停止听歌.cmd` 只控制命令行程序。网页请使用页面的暂停键。

开发时运行 `npm run build` 会同时构建 `dist` 和可直接打开的 `portable`。修改前端或频道后请一起提交生成的 JS、CSS 和许可说明。开发服务器和安卓构建直接从 TypeScript 编译。

[本地音乐](docs/preview/jiujiu-local-390.jpg) · [花音电台](docs/preview/jiujiu-radio-390.jpg) · [切台设置](docs/preview/jiujiu-interval-390.jpg) · [电脑本地页](docs/preview/jiujiu-local-1400.jpg) · [电脑电台页](docs/preview/jiujiu-radio-1400.jpg)

## 日间模式与电台收藏

首次打开默认为日间模式。右上角的太阳和月亮按钮切换日间、夜间模式。本地音乐、电台和播客共用同一份设置，下次打开会恢复。旧版已保存的夜间模式也会保留。

电台提供曲名时，点歌名旁的星标即可保存曲名、电台和收听时间。迷你播放条与最近收听里也能收藏。未提供曲名的直播可以点「记下此刻」保存台名和时间，方便日后对照节目单。

在「花音 → 电台 → 全部电台」展开「电台收藏」，点「找本地」可搜索已导入的歌曲，试听后选择要关联的版本。也可以在直播标题旁点「本地」直接打开。文件还没进歌单时，点「导入并关联音频」选择一个已有文件。导入默认使用当前可编辑歌单，正在浏览自动扫描列表时使用第一个普通歌单。取消星标不会移除本地歌曲。只有「本地音乐」页接受拖放导入。

星标和时间标记只保存信息，不会录制直播或下载电台歌曲。文件旁的另存按钮只复制你已导入的本地音频。安卓通过系统文件选择器另存，网页使用浏览器下载。浏览器重载后可能需要重新选择音频，安卓关联依赖文件继续存在且可读。

[日间本地页](docs/preview/jiujiu-day-local.jpg) · [日间电台页](docs/preview/jiujiu-day-radio.jpg) · [桌面效果](docs/preview/jiujiu-day-desktop.jpg) · [关联示例](docs/preview/jiujiu-day-library.jpg) · [收藏示例](docs/preview/jiujiu-day-shelf.jpg)

## 花音电台 · 播客

[手机夜间界面](docs/preview/jiujiu-podcasts-390.png) · [桌面日间界面](docs/preview/jiujiu-podcasts-day.png)

发现页精选 [23 档中文节目](docs/podcasts.md)，按科技、商业、科学、人文和成长筛选。进入「花音电台 → 播客」或打开 `/#radio/podcasts`。可按节目名、主播名搜索 Apple 播客中国区目录。选中节目后点「订阅」，即可在「我的订阅」中找到它。进入播客页或点刷新时检查更新，其他已订阅节目有新一期时显示圆点。没有系统后台推送。

每档显示最近最多 100 期。「搜索本节目单集」只在已加载的标题里查找，可以切换「最新优先」和「最早优先」。点单集播放，可拖动进度、设置 0.75 至 2 倍速。进度、订阅和最近播放的单集保存在本机，重新打开后可手动续播。浏览其他页面不打断收听，音乐切台倒计时不作用于播客。

查找节目时，搜索词和目录查询会发往 Apple。封面和单集需联网，未缓存音频。播客由原始托管方提供，若无法播放，点错误提示或单集右侧箭头访问 Apple 播客单集页。

## 花音电台 · 电台

打开「花音 → 电台」后，点选电台开始收听。也可从网页的 `/#radio` 进入。首次进入不会自动连接直播。41 个内置频道支持中外筛选、按台名或风格搜索。Radio Paradise 的 Main Mix 和 Mellow Mix 可分别选择。「自习」含 NTS Slow Focus 等 9 台，「雅」精选 20 台，从巴萨诺瓦、爵士到室内乐、国风和世界音乐。各分组可独立随机或顺序轮播。频道提供曲名时，点星标可以收藏曲目。收听记录中的播放按钮接回该台当前直播。

点右上角的[搜索电台](docs/preview/hana-directory.jpg)，输入时只筛选本机电台。选择「台名」或「风格」后点「搜网络」或按回车，才会发送关键词到 [Radio Browser](https://www.radio-browser.info/)。同时按需加载 [AirwaveDB](https://github.com/AirwaveDB/api) 的本地目录快照，实时查询失败时也可查找和添加电台。快照仅含公开目录信息，直播仍需联网，个别地址可能失效。

在「花音 → 电台」点分组旁的加号新建分组。选中「自习」「雅」或自建分组，点名称旁的铅笔就能[改名、换图标、增减电台或删除分组](docs/preview/hana-groups.jpg)。也可以长按、右键点组名，或聚焦后按 F2。图标有 12 种可选。右侧「分组」保留完整的管理和恢复入口。添加的网络电台也能入组。删除分组会保留电台和收藏。偏好和自建分组保存在当前浏览器。

长按电台封面或名称约半秒，点「确认删除」。电脑端也可以右键点击，或聚焦电台后按 Delete。内置台和自己添加的网络台都能删除，列表至少保留一台。删除当前台会停止播放，删除其他台不打断收听。电台会退出轮播和分组，「喜欢」和「最近收听」里的该台记录会被清除，已收藏的曲目和关联的本地文件保留。要找回电台，请打开「分组 → 已删除电台」点「恢复」。

连接电台时点方形按钮可以取消，进入直播后显示暂停。普通音频线路首次等待 8 秒仍未开播时，会自动尝试备用线路或重连。Radio Meuh 有两条 HTTPS 线路。HLS 和 Zeno 预留了更长的加载时间。手动模式下连接失败可点「重试」或下一台。若几个不同电台同时超时，可检查它们是否经过同一条失效的网络线路。

点「手动切台」打开切台设置。选择随机播放或顺序轮换后，可以按分、秒输入间隔，默认 18 分钟。倒计时从实际开播算起，点倒计时也能修改。保存新间隔后会从当前电台重新计时。睡眠定时控制当前音源，与音乐电台的切台倒计时分开设置。跟随时段使用预设的时段表。

电台由原 [Study DJ](https://github.com/huachen19867/study-dj) 扩展而来，[HLS 播放库许可](public/radio/hls-LICENSE.txt)随应用分发。直播需要联网，曲名取决于电台和网络条件。歌曲、播放偏好和电台历史不会上传到自建服务。安卓本地音乐使用 Media3 后台播放，电台通过 WebView 收听，后台播放和切台计时可能受系统省电策略影响。

## 主要功能

- 本地音乐播放：支持从手机本地选择音频文件，也支持选择一个文件夹并递归导入其中的音频。
- 多歌单管理：可以把歌曲放进不同歌单，切换查看和播放范围。
- 本地快捷搜歌：点击顶部搜索图标即可弹出搜索框，默认搜索全部歌单（也可切换仅搜当前歌单），结果标注所属歌单，点一下直接播放，也可点右侧加号直接收进指定歌单。
- 自动读取本地：用于读取手机媒体库里的本地音频，适合几千首歌的大歌库。
- APE 按需播放：Android 端可在首次播放时解码 `.ape`，不会在导入时批量转码或修改源文件。
- 基础播放控制：播放、暂停、上一首、下一首、进度、音量、顺序播放和随机播放。
- 后台播放能力：Android 端接入原生播放、媒体通知和前台播放服务。
- 问题反馈：应用内提供微信公众号和 GitHub 链接。

## 第一次使用

1. 安装 APK 后打开 App。
2. 点「导入音乐」或「添加歌曲」选择歌曲。安卓也可以点歌单名旁的加号选择文件夹。曲库较大时，建议进入「自动读取本地」读取媒体库。
3. 点歌曲左侧播放按钮开始播放。
4. 需要分组时，切换到下一个歌单再添加歌曲。
5. 在“当前播放”区域可以选择参与连续播放的歌单范围。

## 大歌库说明

手动文件选择器不适合一次选择几千首歌。Android 系统文件选择器会把大量 URI 一次性交给 App，容易造成 WebView 卡顿甚至黑屏。

现在手动多选超过保护上限时，App 会直接提示使用“自动读取本地”。“自动读取本地”走 Android MediaStore 查询，适合 4000 首这类大歌库。

如果歌曲已经整理在某个文件夹里，可以用歌单加号里的“选文件夹”。App 会递归扫描这个文件夹和它下面的小文件夹，把找到的音频全部加入当前歌单；子文件夹不会自动拆成新歌单，避免导入结果和用户当前选中的歌单目标冲突。

## 本地开发

在项目目录里启动网页调试：

```bash
npm install
npm run dev
```

也可以在 `C:\AI\设计\自用99新唱机` 里双击 `start-player.cmd`，它会启动本地开发服务并打开 `http://127.0.0.1:5173/`。

## Android App

当前项目已接入 Capacitor Android。网页端仍是主工程，Android 原生工程在 `android/` 目录。每次修改播放器后，先构建网页产物，再同步到 Android：

```bash
npm run android:sync
```

如果本机装有 Android Studio，可以打开原生工程：

```bash
npm run android:open
```

如果本机装有 JDK 和 Android SDK，可以生成 debug APK：

```bash
npm run android:bootstrap-ape
npm run android:apk
```

首次在新电脑上打 Android 包时，先运行 `android:bootstrap-ape`。它会从项目的 GitHub Release 下载固定的 FFmpegKitNext Android 依赖到忽略目录；之后再运行 `android:apk`。如果要自行复建这份依赖，见 `docs/third-party/ffmpeg-kit.md`。

调试 APK 会复制到：

- `C:\AI\Android\jiujiu-personal-player-debug.apk`
- `C:\AI\Android\jiujiu-personal-player-v1.0.28-debug.apk`

合并前的历史测试包可从 [GitHub Release v1.0.28](https://github.com/huachen19867/jiujiu-personal-player/releases/tag/v1.0.28) 下载。

## 编码和提交

本仓库中文文档和源码统一使用 UTF-8。推送前建议跑：

```bash
npm run check:encoding
npm test -- --run
npm run build
```

`npm run check:encoding` 会扫描 Git 跟踪的文本文件，提前拦住 README 这类中文乱码文件，避免推到 GitHub 后才发现。

## 项目记录

- 发布和分发说明：`docs/release-and-distribution.md`
- APE 原生依赖复建说明：`docs/third-party/ffmpeg-kit.md`
- 技术日志：`docs/tech-log/tech-log.md`

## 仓库

GitHub 地址：<https://github.com/huachen19867/jiujiu-personal-player>
