# FFmpegKitNext APE decoder

Android 端只用本地构建的 `FFmpegKitNext` 来把正在打开的 `.ape` 解码为应用私有缓存中的 WAV。Media3 仍是唯一的播放、队列、通知和锁屏控制核心；导入 4000 首歌时不会批量转码。

旧的 `com.arthenica:ffmpeg-kit-*` Maven 包已经下线，不能继续写入 Gradle。上游延续项目 `FFmpegKitNext` 也不提供预编译 Maven 依赖，必须从源码生成本地仓库。

## 固定版本与许可证

- 源码版本：上游 `v8.1.0`。
- 构建配置：官方 `android-r27d` Nix profile，不传 `--enable-gpl`。
- 许可证边界：该默认 bundle 为 LGPL v3；启用 GPL 库会转为 GPL v3，发布前必须重新做许可证审查。

## 新电脑快速接手

新电脑首次打 Android 包时，在 Windows PowerShell 的项目目录运行：

```bash
npm run android:bootstrap-ape
npm run android:apk
```

前一条命令会从 [v1.0.25 Release](https://github.com/huachen19867/jiujiu-personal-player/releases/tag/v1.0.25) 下载固定的 `ffmpeg-kit-next-8.1.0-maven.zip`，解压到被 Git 忽略的 `android/.ffmpeg-kit-next-maven/`。脚本会检查其中是否存在预期的 AAR；它不下载或上传用户音乐文件。

## 从源码复建

准备好 WSL、Nix 和 Android SDK/NDK 后，在 WSL 的 Linux 家目录执行。源码不要放在 `/mnt/c`，避免 Nix/文件权限把构建拖慢：

```bash
export PLAYER_REPO=/mnt/c/AI/设计/自用99新唱机
git clone --branch v8.1.0 --depth 1 https://github.com/arthenica/ffmpeg-kit-next.git "$HOME/src/ffmpeg-kit-next"
cd "$HOME/src/ffmpeg-kit-next"
git apply "$PLAYER_REPO/docs/third-party/patches/ffmpeg-kit-next-disable-cpu-feature-tests.patch"
./nix-android.sh -p android-r27d
```

`cpu-features` 的上游测试会额外拉取 GoogleTest；在当前 Windows/WSL 网络环境下这一步会因 DNS 失败中断。补丁只关闭这套 CPU 特性单测，不影响 FFmpeg 编译或 APK 内的运行时库。

构建成功后，仍在 WSL 中把生成的本地 Maven 仓库复制到项目的忽略目录：

```bash
rm -rf "$PLAYER_REPO/android/.ffmpeg-kit-next-maven"
cp -a prebuilt/bundle-android-aar-24-maven "$PLAYER_REPO/android/.ffmpeg-kit-next-maven"
```

回到 Windows PowerShell 的项目目录，再运行：

```bash
npm run android:apk
```

`android/.ffmpeg-kit-next-maven/` 和其中的 AAR 必须保持未提交；它们由上面的固定源码版本重新生成。Gradle 会在根项目仓库列表中优先读取该目录，缺失时构建应直接失败，而不是悄悄产出不含 APE 能力的安装包。
