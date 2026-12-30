# 跨章节渲染与纹理交接

## 可用的底层能力

- 共享 scene 时可跨 slide 延续对象和运镜，用 position 或 motion 驱动真实几何。需要保持实例时保持 handoffs 声明一致。
- 切换 scene 或改变 handoffs 声明时，播放器会切换实例。在后一章写 transition。cut 立即切换，fade 淡入淡出。也可在 deck.transitions 注册 defineTransition({ duration, shader })，实现 GLSL 函数 `vec4 transition(vec2 uv, float t)`，用 texture2D 采样 before 和 after。t 为缓动进度。保证两端吻合。目标 beat 时间线优先于转场时长。后一个场景在正放和倒放期间都可用 frame.motion 编排运动，前一个画面固定。若新场景首帧已经完整承接旧画面，着色器可直接返回 after，避免重影。
- HTML 不在 WebGL 合成和快照内。需要参与形变的文字可先绘制到纹理或制作空间文字。自定义 draw(target) 要支持离屏输出。可在作品中构建自己的渲染流程。

## 把一幕变成后续世界的素材（SDK 0.2）

下面的例子可放入新项目的 `src/deck.ts`。第一章拍下一只圆环，后两章把画面贴到平面上，先正视再转向侧面。

```ts
import { defineDeck, defineScene } from '@ca091/presentation-3d'
import { Color, Mesh, MeshBasicMaterial, PlaneGeometry, TorusGeometry } from 'three'

const studio = defineScene({
  setup({ scene, camera }) {
    scene.background = new Color(0x112238)
    camera.position.z = 5
    const ring = new TorusGeometry(0.65, 0.15, 16, 64)
    scene.add(new Mesh(ring, new MeshBasicMaterial({ color: 0xffbd60 })))
    return { render() {} }
  },
})

const room = defineScene({
  async setup({ scene, camera, handoffs }) {
    const map = await handoffs.get('print')
    const sheet = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map }))
    sheet.scale.set(map.image.width / map.image.height, 1, 1)
    camera.position.z = 2
    scene.add(sheet)
    return {
      render({ position }) {
        sheet.rotation.y = position * 0.9
      },
    }
  },
})

export const deck = defineDeck({
  title: '画面交接',
  scenes: { studio, room },
  handoffs: { print: { source: { slide: 'origin', beat: 'expose' }, maxSize: 1536 } },
  slides: [
    { id: 'origin', scene: 'studio', beats: ['expose'] },
    { id: 'archive', scene: 'room', beats: ['enter'], handoffs: ['print'] },
    { id: 'detail', scene: 'room', beats: ['inspect'], handoffs: ['print'] },
  ],
})
```

离开来源步骤时捕获 WebGL 画面，按画布宽高比缩放，默认最长边 2048。按章声明需要的纹理，多个场景可共享。共用 setup 时先检查 ctx.handoffs.has(name)。引擎负责释放，勿自行 dispose 或修改共享纹理。声明之间不能循环依赖。

冷启动或释放后直达时，优先使用声明的 fallback 本地图片 URL，其次调用 rebuild(source, signal) 返回一张新 Texture。已配置的图片加载失败会报错。两者都省略时引擎用独立场景、time=0 离屏重建，ctx.offscreen 为 true，此时避免音频、全局监听和页面副作用。与实时交互密切相关的画面需设计可独立成立的替代画面。实测顺播、刷新深链和反向播放。上例可刷新 `#detail-1`，检查侧视平面上是否仍有圆环。
