# 用时间编排动作

frame.index 是全局步序，local 是同一场景内跨章节的整数步序，position 是缓动后的局部位置，time 为环境秒数，delta 为本帧间隔。用 segment(position, a, b) 插值，moveCamera(camera, poses, position) 接受含 eye、look 三元组和可选 fov 的镜头序列。randomSource(seed) 生成可复现布局。

SDK 0.2 支持给**前进方向的目标 beat**声明时间线。时间以秒计，命名段须满足 `0 ≤ start < end ≤ duration`，区间可以重叠或留白。以下动作仅用于说明接口。

```ts
import { defineTimeline, type Frame } from '@ca091/presentation-3d'

const reveal = defineTimeline({
  duration: 2.2,
  segments: { open: [0, 1.4, t => t * t], focus: [0.8, 2.2] },
})
// 在 id 为 case 的章节中配置 beats: ['closed', 'opened'], timelines: { opened: reveal }
// 在 render(frame) 中调用 lidAngle(frame) 设置盖子的旋转角度。
function lidAngle({ slide, beat, motion }: Frame) {
  if (motion) {
    const target = motion.direction === 1 ? motion.to : motion.from
    if (target.slide.id === 'case' && target.beat === 'opened') {
      return motion.sample('open') * 1.6
    }
  }
  return slide.id === 'case' && beat === 'opened' ? 1.6 : 0
}
```

motion 仅在相邻步骤的运动中存在。from/to 是实际出发和到达的 Step，direction 为 1 或 -1。progress 与 elapsed 沿正向时间轴，回退会自动递减。sample(name, easing?) 返回区间内的局部进度，区间外钳在 0 或 1，可覆盖缓动。未声明的段会抛错。即使当前章只有两步，从其他章入场时也可能有另一条时间线。先检查正向目标的章节和 beat，再读取对应段。

从绝对进度计算姿态、焦点、光照和字幕，稳定帧由步骤本身还原。需要物理模拟时可烘焙或缓存可重建的状态。检查从任意锚点进入、回退一半再前进是否连续。旧项目缺少 motion 时可继续用 position 编排。
