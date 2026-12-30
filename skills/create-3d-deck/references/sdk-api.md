# SDK 0.3

以项目内 node_modules/@ca091/presentation-3d/dist 中的声明为准。保留 src/main.ts 暴露的 window.presentation，预览脚本依赖它。

- defineDeck({ title, scenes, slides, transitions?, handoffs?, audio? })。slide 必须有唯一 id、已注册 scene、非空 beats，可选 title、hold 秒数、notes 字符串或按 beat 名索引的讲稿。相同 scene 且 handoffs 声明一致时，实例可以跨页持续存在。
- defineScene({ setup(ctx) }) 接受同步或异步 setup。返回 render(frame) 和可选 enter(step)、draw(target)、dispose()。enter 在每次导航时恢复交互状态，render 负责根据绝对时间更新对象。默认引擎绘制场景，draw 可接管绘制，输出到给定目标或屏幕。
- ctx 提供 renderer、scene、camera、透明 HTML container、signal、onDispose、assets，以及纹理访问接口 `handoffs` 和离屏标志 `offscreen`。预加载时容器可能尚未挂载。将交互监听绑定在场景自己的元素上，监听选项传入 signal。HTML 交互元素设 pointer-events:auto 和 data-interactive。需要消费点击时调用 preventDefault。
- 允许拖动观察且保留单击翻页的区域使用 `data-interactive="drag"`，按下时捕获指针。只要拖动过程中有一次离开起点超过 5 个 CSS 像素，松手就不会翻页。普通 `data-interactive` 仍由场景独占交互。
- 使用 import url from './asset.glb?url'，再 await ctx.assets.glb(url) 取得 .scene。纹理用 assets.texture(url)，字体用 assets.font(family,url)。离场时自动释放场景树上的几何、材质和普通贴图。自行创建的着色器纹理、环境图和渲染目标用 assets.track，其他资源用 onDispose。通过 `ctx.handoffs.get(name)` 借用的纹理由播放器管理，不要自行释放。异步任务应响应 `ctx.signal`，销毁播放器时，正在重建的离屏场景也会收到取消信号。
- createPlayer({ container, deck, duration?, controls?, hash?, progress?, onStep?, onError?, onAudioError? })。父容器必须有高度。await start(0) 后可 next、back、goTo(零基索引)、preload(场景名)、play、pause、freeze(秒)、resume、dispose。等待 next 或 back 返回时可能仍在转场。检查 ready 和 step.index 确认落点，memory 提供几何与纹理计数。
- createLabel(ctx, text, className) 创建 DOM 标注，每次相机矩阵更新后调用 label.update(worldPosition, opacity)。player.element 为全屏根节点。设置 progress:false 可隐藏默认进度条，使用 onStep 更新自定义界面。

通过 [timelines](animation.md) 编排相邻步骤，通过 [handoffs](transitions.md) 把画面交给一个或多个后续章节。goTo 默认直接定位。goTo(i, { animate: true }) 仅相邻时播放。sampleTransition({ from, to, progress }) 可按实际行进方向采样相邻步骤，暂停环境时间且不写 URL。采样中途调用 freeze() 会跳到落点。审片后执行 `await player.goTo(i)` 和 `player.resume()`，如需自动翻页再调用 `player.play()`。修改旧项目先检查已安装版本，0.1 没有这些可选接口，保留已有可用实现。

0.3 起支持 `deck.audio.assets`、`slide.audio.tracks`、`slide.audio.beats` 和 `timeline.cues`。场景可使用 `ctx.audio.play` 与 `ctx.audio.onActive`。播放器默认静音，M 键开启。详见[音频接入](audio.md)和项目安装的 SDK README。
