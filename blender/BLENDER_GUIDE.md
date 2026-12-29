# Blender 4.0+ 建模、资产库与实时热替换指南

本项目已使用 **真实 Blender 4.0.2** 完成全部 **12 类半导体晶圆厂核心设备与动力厂务设施** 的高精度建模与导出，并附带一站式可编辑 `.blend` 源文件。

## 1. 已由 Blender 4.0.2 生成的 12 个 `.glb` 资产（`public/models/`）与 `.blend` 源文件

- **核心工艺机台（6 类）**：
  - `litho.glb`：KrF/ArF 干式光刻机（空气弹簧支腿、防紫外视窗内窥 300mm 晶圆台、投影物镜筒、后置激光源与导光管、3 Load Ports、HMI 摇臂、信号塔）
  - `immersion.glb`：20nm ArF-i 浸润式双工件台光刻机（Twinscan 双晶圆卡盘、液浸超纯水柜 + 激光柜、4 Load Ports）
  - `etch.glb`：六角集束四腔刻蚀机（中央真空传输腔、4 反应腔 + 狭缝阀 + 分子泵 + 顶部 RF 匹配箱、双 Load Lock、EFEM）
  - `dep.glb`：六角集束四腔薄膜沉积机（CVD/ALD 加热喷淋腔、侧挂前驱体钢瓶与铜气管）
  - `metro.glb`：电子束/光学缺陷量测机（4 角空气弹簧隔振花岗岩台、磁透镜电子束柱、离子泵、双屏工作站）
  - `wet.glb`：湿法清洗 / CMP 抛光机（3 旋转抛光盘 + 摆臂研磨头、透明耐酸罩、双排风立管）
- **AMHS 物流与施工资产（3 类）**：
  - `foup_oht.glb`：高架 OHT 天车滑车（防撞 LiDAR 护杠 + 抓手 + 300mm FOUP 蘑菇头法兰）
  - `stocker.glb`：洁净室自动晶圆盒立库（4×4 内部货架 16 个 FOUP、堆垛机立柱、玻璃幕墙、高位 OHT 接驳口）
  - `hookup_crate.glb`：洁净室机台搬入防尘箱/气垫滑橇 + 二次配 Hook-up 水电气管桩 + 施工围栏
- **园区动力厂务 CUB 模块（3 类）**：
  - `power_cub.glb`：220kV 油浸主变压器（高压陶瓷套管 + 散热翅片）+ 动态飞轮 UPS 储能圆柱 + 开关柜
  - `water_cub.glb`：3 座不锈钢超纯水 UPW 储罐 + 液位计 + 6 管 RO 反渗透膜压力容器组
  - `gas_cub.glb`：2 座低温液氮/液氩储罐 + 5 组翅片环境汽化器 + 2 座 Local Scrubber 尾气洗涤塔
- **一站式可编辑源工程**：`blender/fab_master_assets.blend`（全部 12 资产按 4×3 陈列，带灯光与相机）

## 2. 二次建模与重新导出命令

```bash
# 重新运行程序化脚本批量生成全部 12 个 .glb + fab_master_assets.blend
npm run gen:blender

# 或离线用 Cycles 渲染 12 资产工作室陈列图
blender --background blender/fab_master_assets.blend --python blender/render_showcase.py -- ./gallery.png
```

## 3. 游戏中实时热替换（Hot-Swap）
在 Blender 修改完任一设备并 `Export -> glTF 2.0 (.glb)` 后，直接在游戏 3D 视口中选择目标槽位并将 `.glb` **拖进画面**，即可零重启在黄光区光照与高架天车场景中实时预览。
