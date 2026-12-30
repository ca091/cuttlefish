# 音频制作与接入

## 素材和本地资源

尊重用户提供的素材及授权范围。新增音乐、环境声、音效和语音默认使用 Sound 插件（`audiogen:generate-audio`），按其指引操作。仅在用户明确指定时采用其他允许的生成方式。不要用代码作曲。插件不可用时可使用用户提供的可用素材，其余留白。用户要求的声音无法制作时说明缺口和所需插件。

保留原始素材，记录来源和授权。私有续作数据和凭证不得进入播放包。可以在播放时根据距离、运动和遮挡调整已有素材的音量、声像与滤波。

运行时只依赖本地资源。使用 `src/audio/` 下的 MP3 或短 WAV，通过 `?url` 引用。优先短而自然的可循环素材，控制解码后内存。播放器在当前章和相邻两章中优先预加载靠近当前步骤的声音，按 URL 去重并缓存最多 48 个 URL。新版模板中可用 `pnpm audio:check source.wav src/audio/bed.mp3` 检查并转码到新文件，需 FFmpeg 与 ffprobe，事先创建目录。脚本不改变原件。单 HTML 会内嵌素材，检查最终大小。

## 接入 SDK 0.3

先检查独立项目的 SDK 版本。升级前保存旧包和锁文件，参考 SDK README。下例中资源均来自本地 import。

```ts
import score from './audio/score.mp3?url'
import snap from './audio/snap.wav?url'

// defineDeck 中
const audio = { assets: { score, snap }, buses: { music: 0.45 } }

// 使用这个 slide 时，在 scenes 注册 world
const slide = {
  id: 'unfold', scene: 'world', beats: ['still', 'lock'],
  audio: { tracks: [{ asset: 'score' }], fade: 1.2 },
  timelines: {
    lock: defineTimeline({
      duration: 1.5, segments: { close: [0.2, 1.1] },
      cues: [{ at: { segment: 'close', edge: 'end' }, asset: 'snap', gain: 0.42, pan: 0.3 }],
    }),
  },
}
```

- 持续声默认循环，默认总线 music，环境声指定 `bus: 'ambience'`。同一标识、资源、总线与循环模式可延续。省略 tracks 继承上一章，显式空数组切到静默。`audio.beats` 只替换指定步骤的全部持续轨。
- 相邻动画归正向目标步骤，`at` 为正向秒数或命名段边界。默认正向，回退可另写 `direction: 'reverse'`，双向用 `'both'`。反向沿同一时间坐标经过触发点，音频自身正常播放。直达和采样不会补播事件。
- 实时交互用 `ctx.audio.play({asset:'snap', gain:0.2})`。长效节点在 `ctx.audio.onActive((context, output) => { /* 创建并接到 output，返回清理函数 */ }, 'ambience')` 中建立。不可直接连接扬声器。避免在 setup、enter 或逐帧 render 里无条件播音。预加载和纹理恢复可能多次执行这些函数。
- 作品通过扬声器按钮或 M 开声。不要抢占用户首次翻页手势。需要自主控件时在手势内调用 `player.audio.enable()`。
