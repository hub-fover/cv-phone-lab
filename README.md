# 手机计算机视觉实验

[打开课堂网页](https://hub-fover.github.io/cv-phone-lab/)

在手机浏览器运行三个计算机视觉实验。可先用公开实拍样本，再导入自己的照片。图像在当前浏览器处理。

## 实验

- **离焦测深**。公开焦栈按局部清晰度选出各位置最清晰的帧。点按分层图可再看该处所选原图。另有锁焦实验，学生用手机拍摄同一张边缘卡，以已知距离标定边缘过渡宽度，再在标定区间内估计新照片的距离。
- **光度立体**。用标定的 LED 方向与相对强度恢复同一物体的表面法线。可选取参与计算的照片，旋转虚拟光源并对照作者的法线估计。用手机自采时，固定相机与物体，从四个方向分别打光。
- **结构光三维重建**。从正反格雷码条纹识别投影坐标，用相机与投影仪的标定做三角测量。可调阈值、切换原始帧、旋转点云或下载 PLY。自己的手机配合投影仪可采集简化序列，查看解码对应关系。

## 实拍素材与许可

- **离焦**。Hazırbaş、Soyer、Staab、Leal-Taixé 和 Cremers 的 mDFF 数据集采用 CC BY 4.0。使用原始 HDF5 测试集第 12 个场景 `stack_test[11,0:10]` 的完整焦栈，第 0 帧为 PNG，其余为无损 WebP。公开焦栈的帧号表示归档索引。单帧测距区域的参考距离为配准深度 `disp_test[11]` 中有效值的中位数，从米换算为厘米。浏览器的多帧清晰度算子移植自 MIT 许可的 `focus-metrics`。 [数据与署名](https://github.com/MaximilianStaab/mDFF#dataset) · [原始 HDF5](https://cvg.cit.tum.de/webarchive/hazirbas/mDFF/mDFF-dataset_cropped_clipped.h5) · [LAPM 原始代码](https://github.com/hoogenboom-group/focus-metrics/blob/f45f4cead63fd11667843d0ad821e657e3eb354b/fmetrics/focus_metrics.py#L206) · [代码许可](assets/focus-metrics-MIT.txt)
- **光度立体**。Emma Le Francois（斯特拉斯克莱德大学）的三星手机实拍数据采用 CC BY 4.0。保留四张解调后的亮度图，统一裁切并缩为 512 × 384。使用论文的灯位和相对强度作平行光近似。对照图为作者根据照片估计的法线。浏览器最小二乘实现移植自 Yannick Hold-Geoffroy 的 `pms`，原文件存于 `upstream/pms/pms.py`。 [原始数据集](https://doi.org/10.15129/2c5ccc68-7c83-4913-bddd-e9d1585863da) · [采集论文](https://doi.org/10.1364/OE.408658) · [原图与转换清单](assets/photometric-monkey/manifest.json) · [代码许可](licenses/pms-MIT.txt)
- **结构光**。采用 Douglas Lanman 与 Gabriel Taubin 的 SIGGRAPH 2009 课程中 `Man` 场景的 42 张实拍帧及相机与投影仪标定。网页样本统一缩为 360 × 270 PNG。浏览器移植 OpenCV 的正反格雷码解码，按课程的光线与平面相交法恢复坐标。 [课程样本与标定](https://github.com/Vincent-2017/mlStructuredLight/tree/master/data/Gray/man/v1) · [课程许可](assets/structured/LICENSE-dataset.txt) · [OpenCV GrayCodePattern 源码](https://github.com/opencv/opencv_contrib/blob/3.4.20/modules/structured_light/src/graycodepattern.cpp)

## 本地运行和发布

```sh
python -m http.server 8765
```

打开 `http://localhost:8765/`。网页使用原生浏览器模块，运行时无需安装依赖。GitHub Pages 发布源为 `main` 分支的根目录。使用相对路径加载静态资源，以便在项目网址的子路径中运行。
