### 仅分析，不修改文件

$sharp-image-optimizer

分析 public/images/landing 下的图片体积和尺寸，找出优化空间。
按预计节省体积排序，并给出推荐格式、质量和最大尺寸。

### 批量转换为 WebP

$sharp-image-optimizer

将 assets/images/library/subject-empty 下的 PNG 转换为 WebP：
- 最大宽度 1000px，禁止放大
- quality 80
- 保留原图
- 输出到 assets/images/library/subject-empty
- 先 dry-run，确认预计结果后再执行
- 完成后抽样检查画质并汇总体积变化

### 压缩单张图片

$sharp-image-optimizer

优化 public/images/home/hero.jpg：
- 保持 JPEG 格式
- 最大宽度 1920px
- quality 80
- 不覆盖源文件
- 输出到 .optimized-images
- 对比优化前后的尺寸、体积和画质

### 处理透明 PNG

$sharp-image-optimizer

优化 assets/images/dialog-background.png。
必须保留透明通道，检查是否适合转换为 WebP；先比较 PNG 和 WebP 的体积与视觉效果，不要覆盖源文件。

### 原位压缩并备份

这类操作需要明确授权：

$sharp-image-optimizer

压缩 public/images/icons 下的 PNG，保持原格式。
允许覆盖源文件，请先备份到 .sharp-originals，再执行原位替换。
不要保留体积变大的结果，完成后抽样检查透明度和清晰度。

### 转换格式并更新代码引用

$sharp-image-optimizer

将 components/home 中实际引用的图片转换成 WebP：
- 先定位图片引用和页面实际展示尺寸
- 原图保留
- 输出到 public/images/home/webp
- 转换完成后更新对应 Vue 文件中的资源路径
- 检查是否仍存在未更新的旧扩展名
- 运行相关 lint 或构建检查

### 生成响应式图片

$sharp-image-optimizer

为 public/images/home/banner.jpg 生成 640px、1280px、1920px 三种宽度的 WebP 版本，quality 78，不放大图片。保留原图，并
给出适用于 Vue picture/srcset 的引用代码。

### 推荐的通用模板

$sharp-image-optimizer

处理范围：<明确的文件或目录>
目标：<压缩、缩放或格式转换>
输出格式：<保持原格式/WebP/AVIF>
最大尺寸：<宽度和高度>
质量：<数值或让 Skill 推荐>
源文件：<保留/明确允许覆盖并备份>
其他要求：<透明度、动画、元数据、代码引用>
先执行 dry-run，报告预计结果，经确认后再写入文件。
