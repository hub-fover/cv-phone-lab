# 手机计算机视觉实验

[打开课堂网页](https://hub-fover.github.io/cv-phone-lab/)

适合手机操作的计算机视觉实验。照片在当前浏览器内处理。网页包含手机拍摄说明、带测量参考值的真实照片示例和 CSV 导出。

## 实验

- **离焦测深**。固定手机和同一个镜头，对较近位置锁定对焦，把同一张边缘卡放在焦平面后不同的尺量距离。用已知距离标定边缘过渡宽度，在标定区间内估计待测距离。
- **投影阴影测高**。在阳光下把两根竖杆放在同一平坦地面，手机近垂直俯拍。标记两根杆在地面上的底点和各自的影尖，按影长比例与已知参照高度估高。

## 实拍素材与许可

- `assets/mdff-scene11-ft0.png` 来自 Hazırbaş、Soyer、Staab、Leal-Taixé 和 Cremers 的 mDFF 数据集，采用 CC BY 4.0。将原始 HDF5 测试集第 12 个场景的第一帧 `stack_test[11,0]` 保存为 PNG，保持归档的 RGB 像素。区域的参考距离为配准深度 `disp_test[11]` 中有效值的中位数，从米换算为厘米。前三个区用于标定，第四个区用于验算。 [数据与署名](https://github.com/MaximilianStaab/mDFF#dataset) · [原始 HDF5 归档](https://cvg.cit.tum.de/webarchive/hazirbas/mDFF/mDFF-dataset_cropped_clipped.h5) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- `assets/objects-and-shadows.jpg` 来自 Illustrative Mathematics 与 Open Up Resources 的「Objects and Shadows」课例，采用 CC BY 4.0。从原图裁切并重新编码为 JPEG。用教材中成人的身高 72 英寸作参照，对照男孩的现场记录 51 英寸。原始实测数据四舍五入到英寸。 [原课例及现场测量](https://im.kendallhunt.com/MS/teachers/3/2/13/index.html) · [原始照片](https://cms-assets.illustrativemathematics.org/jMFCcfQXzV7HHnohx2rdPfsE) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

## 本地运行和发布

```sh
python -m http.server 8765
```

打开 `http://localhost:8765/`。网页使用原生浏览器模块，运行时无需安装依赖。GitHub Pages 发布源为 `main` 分支的根目录。使用相对路径加载静态资源，以便在项目网址的子路径中运行。
