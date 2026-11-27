# 结构光实拍样例

Man 序列来自 Douglas Lanman 的《Build Your Own 3D Scanner》课程软件资料。该课程由 Douglas Lanman 和 Gabriel Taubin 编写并在 SIGGRAPH 2009 发布。本项目使用公开仓库中的实拍序列及配套标定。

- [Man · v1 原始相机图像](https://github.com/Vincent-2017/mlStructuredLight/tree/master/data/Gray/man/v1)
- [原始标定 calib_cam_proj.mat](https://github.com/Vincent-2017/mlStructuredLight/blob/master/calib/calib_results/calib_cam_proj.mat)
- [课程资料](https://mesh.brown.edu/byo3d/)
- [课程代码和资料的 MIT 许可](./LICENSE-dataset.txt)

原始 1600 × 1200 BMP 图像缩小到 360 × 270，转为八位灰度 PNG。01 是全白参照，02 是全黑参照，03–22 是列编码的正反图案，23–42 是行编码的正反图案。原始投影仪分辨率为 1024 × 768，行格雷码采用 128 的偏移。

标定文件 calibration.json 包含相机原点、1024 个投影列平面和 768 个投影行平面。camera-rays.bin 按行优先保存小端 float32 XYZ，从原始 MATLAB 标定的相机光线中取对应缩小像素的中心采样。页面根据格雷码对应执行光线和平面的相交，再用行、列两次测量的一致性筛除异常点，输出相机坐标系下的毫米值。
