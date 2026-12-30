# 作品基本成型后集中验证

检查本次交付范围内的内容。修复工程问题后复测。若遇到环境限制，说明哪些检查尚未完成。

在项目中安装依赖和 Chromium（pnpm exec playwright install chromium），也可设置 PW_CHANNEL=chrome 使用已有 Chrome。若本机 Chrome 在长时间审片后退出超时，可将 `PW_EXECUTABLE_PATH` 设为可用的 Chromium 或 Headless Shell 绝对路径后重试。该路径优先于 `PW_CHANNEL`。执行以下命令，APP 和 SKILL 均为绝对路径。

常规验证和离线验证都按预期的发声方式选择参数。

| 发声方式 | `validate-project.mjs` 参数与检查 |
| --- | --- |
| 正常顺播时有声音 | 加 `--audio`，检查信号、削波与静音。另有交互音效时也要实际触发 |
| 只有点击、拖动等交互才发声 | 省略 `--audio`，完成逐步检查后在实际播放中单独验证交互音效 |
| 无声作品 | 省略 `--audio`，执行常规逐步检查 |

以下命令以无声作品为例。

```sh
pnpm --dir "$APP" thumbnails
node "$SKILL/scripts/validate-project.mjs" "$APP"
node "$SKILL/scripts/capture-preview.mjs" "$APP"
```

以上命令依次更新缩略图、构建并逐步检查、生成 `preview/000.png` 等图片。检查资源加载、文字溢出、模型缺失和意外遮挡。在 1440×900 与 390×844 下检查连击、反向回退和拖动后不误翻页。打开 O 总览确认图片与当前章节高亮，刷新带哈希的地址验证步骤恢复。比较固定时刻时可用 ?step=1&freeze=1，去掉原有哈希。

只有用户已手动导出或要求导出，才使用 `node "$SKILL/scripts/validate-project.mjs" "$APP" --offline` 断网打开 export/index.html。按上表决定是否追加 `--audio`。此命令不会构建或导出。

## 审查运动

单步作品跳过本节。多章作品构建后用下列命令实播每个章节边界并采集双向 0%、25%、50%、75%、100% 画面。不同视口的图片与 report.json 位于 preview/transitions/ 下。默认只检查各章末步与下一章首步，单章多步演示需在两条命令后追加 `--from 0` 检查前两步，按需更换索引。索引从 0 开始，始终指定较小的索引。例如 `--from 2 --direction backward` 检查 3 → 2。方向还可选 `forward` 或 `both`（默认）。可加 `--video` 录下整个检查过程，需有 Playwright 的 FFmpeg。

```sh
node "$SKILL/scripts/capture-transition.mjs" "$APP"
node "$SKILL/scripts/capture-transition.mjs" "$APP" --viewport 390x844
```

同一视口重复执行会重写 `report.json`。按本次报告的 `runs[].frames` 查找相对路径，避免误读旧图。实播耗时 `durationMs` 包含导航和等待落点的时间。

查看关键边界的连续图像，检查焦点交接、意外黑帧、物体穿插、文字叠影和突跳。硬切观察落点。脚本实播时计时，分帧时固定 SDK 时间，无法冻结独立的 CSS、视频或外部时钟。旧版只做近似采样。亲自连贯播放最复杂的段落，观察实际速度和中途反向。

## 声音检查

`--audio` 会在逐步检查前开声、顺播、测量总线峰值并静音。全程无信号会直接中断验证。若顺播本应有声，排查原因后带原参数复测。

交互音效需要在未冻结的页面中验证。按 M 开声，执行实际触发动作，确认发声和同步，检查控制台加载错误。再按 M 静音，重复动作确认没有输出。交付单 HTML 时，在断网打开的最新导出文件中重复操作。

截图与转场视频不含声音。实际试听关键段落，检查长停、循环接缝、同步、回退、直接跳转、静音与后台恢复。无法试听时如实说明。

## 修改后复测

`capture-preview.mjs` 和 `capture-transition.mjs` 读取 `dist/`。源码或素材修改后，按以下顺序复测。

1. 画面或章节变化时更新讲稿，运行 `pnpm --dir "$APP" thumbnails` 刷新总览。这一步只更新源码目录下的图片。
2. 运行 `pnpm --dir "$APP" build`。若已针对最新修改成功运行非离线的 `validate-project.mjs`，它已完成构建，可直接进入下一步。构建失败时先修复，避免采集旧版。
3. 重新采集受影响的画面和转场，按新索引复查相关直达链接、操作和双向运动。涉及全局播放逻辑或整体结构时重新做整体验证。
4. 若本次需要交付单 HTML，重新运行 `pnpm --dir "$APP" export:html` 后再做离线验证。
