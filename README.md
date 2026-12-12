# SprayLab

## [Open the simulator · 打开在线演示](https://lyzbn.github.io/SprayLab-Web/)

Explore how five spray settings change the shape of a temperature or speed response surface. The demo runs in the browser without sign-in or installation. **All values come from illustrative formulas.** They are unsuitable for equipment setup or scientific inference.

1. Choose a preset or adjust the five inputs. Select **Set current values as reference** to compare settings.
2. Select **Particle temperature** or **Particle speed**. Drag the 3D surface to rotate it or switch to 2D for contour lines.
3. Select a point to update current and stand-off. Each plot rescales its colour legend to the displayed range. Use the labelled values for comparisons.
4. Export the reference and current settings as a CSV marked `synthetic_demo`.

## 中文

打开链接即可试用，无需登录、下载或安装。**所有数值均由演示公式生成**，不可用于设置设备或得出实验结论。

1. 选择预设或调节五个参数，点击「将当前值设为对照」后再改变参数，查看温度与速度的变化。
2. 点击温度或速度读数切换图表。拖动 3D 曲面旋转视角，或切换到 2D 查看等值线。
3. 在图上选点会同时更新电流和喷距。色标随当前曲面自动缩放，跨图比较时请以数值为准。
4. 导出 CSV，可获得标有 `synthetic_demo` 的对照组和当前组。

## How it works

The two formulas in [demo.js](demo.js) use dimensionless inputs, quadratic terms and interactions chosen for visual exploration. [plot.js](plot.js) samples each surface on a 61 × 61 grid and draws either a contour map or an orthographic projection. The entire site consists of static files. It contains no experimental records, fitted parameters or microscopy images.
