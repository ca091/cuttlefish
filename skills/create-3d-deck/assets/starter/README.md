# 独立 3D 演示

新项目只有一个空白步骤，启动后画面为空是正常现象。编辑 `src/deck.ts` 和 `src/scenes/blank.ts` 添加内容，更新 `index.html` 中的页面标题。

使用 Node.js 22.12+ 和 pnpm 10。保留 vendor 中的 SDK 版本包和锁文件。

- `pnpm install --ignore-workspace --frozen-lockfile` 安装依赖，首次安装通常需要网络。
- `pnpm dev` 启动本地开发，打开终端给出的地址。
- 作品基本成型后，运行 `pnpm thumbnails` 生成总览缩略图。先执行 `pnpm exec playwright install chromium`，或使用 `PW_CHANNEL=chrome pnpm thumbnails` 调用本机 Chrome。还可设置 `PW_EXECUTABLE_PATH` 指定 Chromium 可执行文件的绝对路径，优先于 `PW_CHANNEL`。
- `pnpm build` 检查类型并构建网站到 `dist/`。修改源码或素材后，先按需刷新缩略图，再重新构建，成功后才用 Skill 采集截图和转场。离线复测前需重新导出。
- `pnpm export:html` 手动生成 export/index.html，使用支持 WebGL2 的浏览器离线打开。

左右键或鼠标左、右击前进和后退。O 总览，A 自动播放，N 讲稿，F 全屏，Esc 退出当前模式。
地址会记录当前章节与步号。复制包含 `#章节ID-步号` 的地址可直接定位，步号从 1 开始。没有哈希时可用 `?step=0&freeze=1` 定位到全局第一步的第 1 秒。总览中蓝框标出当前章节，方向键选择、Enter 跳转。

编辑 src/deck.ts 组织讲稿和步骤。场景放在 src/scenes。所有资产通过本地 import 引用。
外部 API、动态拼接的 URL 和第三方运行时加载器可能依赖网络，分享前请断网走完全部步骤。

## 可选的模型工具

以下命令在项目根目录运行。建模需要 Blender 程序或独立的 Python 模块 `bpy`。浏览器演示只使用导出的 GLB。

- `pnpm model:doctor` 检测 Blender 和 GLB 导出能力。支持 `BLENDER_BIN` 或 `BPY_PYTHON` 指定可执行文件。已有 uv 时，可用 `pnpm model:doctor --allow-download` 联网准备 Python 3.11 与 bpy 4.3.0 的缓存。
- `pnpm model:build pavilion --part Roof` 执行自己编写并检查过的 `modeling/pavilion.py`，输出同名 .blend 和 `src/assets/pavilion.glb`。Python 只负责创建场景，保存和导出由工具完成。
- `pnpm model:build pavilion --from-blend --replace` 从已有的 .blend 重新导出。默认禁止覆盖，`--replace` 会在检查通过后将旧输出备份到 `modeling/backups/`。
- `pnpm model:check pavilion --part Roof` 直接检查已有 GLB，不运行 Blender。检查、构建都会借助 Playwright 和 Three.js 生成 `preview/models/pavilion/` 下的四视图和报告。可重复指定 `--part`。

将 `pavilion` 换成自己的模型名，在场景中通过 `import url from '../assets/pavilion.glb?url'` 和 `(await ctx.assets.glb(url)).scene` 加载。修改后的演示仍需逐步预览。

## 调整运动

在 `slide.timelines` 中以正向目标 beat 名为键设置时长和命名段。过渡时用 `frame.motion` 计算动作，稳定时按步骤还原姿态。使用 `handoffs` 可以把上一幕的 WebGL 画面贴到新的三维物体上。接口见本项目 `node_modules/@ca091/presentation-3d/README.md`。

单步作品无需检查转场。多步作品构建后，若保留了 Skill 目录，将 SKILL 设为该目录的绝对路径，在本项目执行 `node "$SKILL/scripts/capture-transition.mjs" "$PWD"` 查看 preview/transitions 下的正反向关键帧。默认检查相邻章节的边界。单章多步作品可加 `--from 0` 检查前两步，也可加 `--viewport 390x844` 检查窄屏。

## 声音

带声音的作品默认静音。点击扬声器或按 M 开启，重复操作静音。用本地音频 `?url` 注册到 deck.audio.assets，持续声音写在 slide.audio.tracks，动作音效写在 timeline.cues。接口和示例见已安装 SDK 的 README。

`pnpm audio:check 原件.wav` 使用本机 FFmpeg 与 ffprobe 查看时长、体积与电平，追加一个新的 MP3 路径即可转码，不覆盖已有文件。构建与播放无需 FFmpeg。

作品成型后，若保留了 Skill 目录，可运行 `node "$SKILL/scripts/validate-project.mjs" "$PWD"`，单 HTML 导出后加 `--offline` 复查。两种模式都只在预期顺播有声时追加 `--audio`，否则无信号会中断逐步检查。纯交互音效和无声作品省略此参数。交互音效另在实播中开声并触发，检查加载错误，再静音重试。离线交付时在断网环境复验。
