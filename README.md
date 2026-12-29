# 晶圆纪元：存储代工 (Fab Tycoon · 20nm–55nm / 20k WPM)

一款专为 **OPC（一人公司）** 打造的硬核 12 英寸半导体存储芯片 Foundry 模拟经营游戏工程，基于 **React 19 + TypeScript + Vite + Three.js (GLTF/GLB PBR) + PixiJS v8 + Tailwind CSS v4 + Vitest**。

## 核心玩法与工程特性

- **真实级 12 英寸存储晶圆厂数值底座**（`src/engine/` 与 UI 彻底解耦）：
  - 模拟 20nm–55nm（55nm NOR Flash / 28nm SLC NAND / 20nm 利基 DRAM）建厂扩产、6 年设备直线折旧悬崖、全新一线 vs 国产/二手设备博弈、30 个月半导体硅周期波动、Fabless 客户询盘与 LTA 锁价长约谈判。
  - **3 套开局剧本**：产业基金护航（标准）、草根二手起家（困难）、极限国产替代（专家，海外光刻禁运）。
  - **30 个真实行业危机与机遇事件**：覆盖供应链耗材、厂务良率事故、市场周期、人才组织、资本政策与工艺奇遇。
  - **300 局 Monte Carlo 自动平衡测试**（`npm run balance`）：确保各剧本难度梯度合理且可稳定通关。
- **3D (Blender GLB) + 2.5D (PixiJS) 双模式洁净室**：
  - **Three.js PBR 真 3D 洁净室**（`src/components/Cleanroom3DCanvas.tsx`）：真实黄光区（Yellow Room）琥珀光照、**Interbay 主环轨 + Intrabay 深入机台 Load Port 闭合环轨**、**OHT 天车垂直放绳取放 FOUP（SEMI E84 光环）动画**、多视角预设与 **Blender `.glb` 拖拽实时热替换预览**。
  - **Web Audio 合成工业音效**（`src/engine/sfx.ts`）：零外部音频文件依赖。

## 快速开始

```bash
npm install
npm run dev      # 启动本地开发服务器
npm test         # 运行单元测试 + 300 局 Monte Carlo 平衡测试
npm run balance  # 单独运行 300 局数值平衡压测
npm run build    # TypeScript 严格校验 + 生产构建
npm run gen:glb  # 重新生成 public/models/*.glb 默认 3D 模型
```

## Blender 建模与热替换工作流

详见 [blender/BLENDER_GUIDE.md](blender/BLENDER_GUIDE.md)：
1. 本机运行 `blender --background --python blender/generate_fab_assets.py` 批量生成可编辑的 7 类半导体设备 `.glb` 模型，或直接将 `public/models/*.glb` 导入 Blender 精修。
2. 在游戏 3D 视口中直接**拖入导出后的 `.glb` 文件**即可实时热替换预览整厂光照与天车效果。
