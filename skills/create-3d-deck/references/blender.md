# 按需使用 Blender

Blender 桌面应用和 Python 脚本可以处理同一份模型。脚本适合批量、精确或反复调整的结构，桌面界面适合手工雕刻和局部精修。程序化几何已经满足要求时无需调用 Blender。脚本和模型属于项目，演示播放不依赖 Blender。

## 1. 检测建模环境

在项目目录安装依赖后运行下面的命令。只检查已有 GLB 时直接跳到第 3 节。

```sh
pnpm model:doctor
```

- 默认依次检查 Blender 命令行、常见安装路径、Python 环境中的 bpy、uv 本地缓存。每个候选环境都会实际检查 glTF 导出能力。可用 `BLENDER_BIN` 或 `BPY_PYTHON` 显式指定一个可执行文件。
- 若没有可用环境且允许联网，已安装 uv 的机器可运行 `pnpm model:doctor --allow-download`。它会准备 Python 3.11、bpy 4.3.0 和 NumPy 1.x。常规探测不下载依赖。
- 检查和构建还需要浏览器。可设置 `PW_CHANNEL=chrome` 或在项目中运行 `pnpm exec playwright install chromium`。若已设置 `PW_EXECUTABLE_PATH`，模型检查、缩略图和审片脚本优先使用该路径指定的浏览器。
- 旧项目如果没有这些命令，先检查是否使用同一 SDK、Vite、Three.js 和 Playwright。若兼容，只合并当前模板内的 model:* 命令和对应脚本（包括共享的 `frame.mjs`），保留已有业务代码。

## 2. 创建或导出模型

每个模型使用一个简短英文名，可含数字、下划线和连字符。先确定部件名称、父子关系、真实尺寸、局部旋转轴和拆解方向。请在副本上处理用户素材。只执行经过检查、来源可信的 Python，建模进程具有本机文件访问权限。

**从脚本建模**。参考 [木亭模型](pavilion.py)，按需求编写 `modeling/pavilion.py`。脚本在干净场景中创建几何体、分组、材质等，保存和导出由工具统一负责。使用背景模式兼容的 bpy 接口，避免依赖鼠标、窗口或选区的操作。若修改器需烘焙，请在脚本中明确应用。保留纹理源文件，注意相对路径。

```sh
pnpm model:build pavilion --part Base --part Frame --part Roof
```

成功后得到 `modeling/pavilion.blend` 和 `src/assets/pavilion.glb`。如果用户已经在桌面版精修过工程，使用下面的路径防止脚本重新建模覆盖手工修改。

**从已有工程导出**。把可信的工程副本放在 `modeling/pavilion.blend`，无需提供 Python 脚本。

```sh
pnpm model:build pavilion --from-blend --part Roof
```

默认拒绝覆盖已有输出。用新名称保存不同方案。明确需要更新当前版本时追加 `--replace`，验证通过后原输出移到 `modeling/backups/`。从工程导出时只更新 GLB，保留输入工程。

## 3. 检查目标 GLB

构建命令自动执行此步。用户已提供 GLB 时，将副本放到 `src/assets/pavilion.glb` 并直接运行以下命令，无需 Blender。

```sh
pnpm model:check pavilion --part Frame --part Roof
```

检查使用 Three.js 加载自包含的二进制 GLB，检查可见网格、三角形、顶点、包围盒和每个 `--part` 对应的唯一可见节点与网格。推荐使用稳定的英文节点名。查看 `preview/models/pavilion/report.json` 的节点名、尺寸、三角形数和警告。当前流程不配置 Draco、KTX2 等外部解码器。

逐一查看同目录的 front.png、side.png、top.png 和 angle.png。前方对应 glTF 的 +Z，顶部对应 +Y。检查轮廓、比例、朝向、材质和遮挡。四张图是预览灯光下的静态视图，无法自动确认设计偏好、装配公差或运动穿插。按需修正模型后重新检查。

## 4. 在作品中实际使用

参考 [木亭场景](pavilion-scene.ts)。把加载代码写入 `src/scenes/`，再在 `src/deck.ts` 注册场景并安排步骤。

```ts
import url from '../assets/pavilion.glb?url'
// 在 defineScene 的 async setup(ctx) 中
const model = (await ctx.assets.glb(url)).scene
ctx.scene.add(model)
const roof = model.getObjectByName('Roof')
if (!roof) throw Error('Missing Roof')
```

根据 `frame.position` 和记录的初始位置计算变换，检查拆解、复位、直接跳转。局部预览时确认模型位置正确、拖动不误翻页。整场验证留到作品基本成型后。

若模型参与跨章变化，试拍过渡中最接近镜头的角度。检查背面、薄边、铰链轴心、UV 和光照衔接。可以直接在已命名的网格材质上使用[上一章的画面](transitions.md)，也可以为局部动作创建新的几何。根据实际可见范围决定建模精度。
