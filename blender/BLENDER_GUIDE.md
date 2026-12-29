# Blender 建模与游戏 3D 资产热替换工作流

本项目已打通完整的 **Blender 4.x → glTF 2.0 (`.glb`) → Three.js PBR 实时渲染** 管线。

## 1. 现有 7 个默认 `.glb` 模型（位于 `public/models/`）

游戏启动时会自动加载以下 7 个 `.glb` 资产：
- `litho.glb`：KrF/ArF 干式光刻机（占地约 `1.55m × 1.65m`）
- `immersion.glb`：20nm 浸润式 ArF-i 双工件台光刻机（占地约 `2.45m × 1.65m`）
- `etch.glb`：六角集束多腔体刻蚀机（Cluster Tool，4 反应腔 + RF 匹配箱）
- `dep.glb`：六角集束多腔体薄膜沉积机（CVD/PVD/ALD）
- `metro.glb`：电子束/光学量测检测机
- `wet.glb`：多槽湿法清洗 / CMP 抛光机 + 排风罩
- `foup_oht.glb`：高架 AMHS 天车滑车 + 300mm FOUP 晶圆盒

## 2. 在 Blender 中建模与精修的两种方式

### 方式 A：运行程序化脚本作为白模起点（推荐）
在你的电脑安装 Blender 4.x 后，在项目根目录执行：
```bash
blender --background --python blender/generate_fab_assets.py
```
或在 Blender GUI 的 **Scripting** 标签页打开 `blender/generate_fab_assets.py` 并运行，即可在视口里直接添加精细倒角、贴图、线缆与金属材质。

### 方式 B：直接导入现有 `.glb` 进行精修
在 Blender 中点击 `File -> Import -> glTF 2.0 (.glb)` 打开 `public/models/litho.glb` 等任意文件，修改完后再 `File -> Export -> glTF 2.0 (.glb)` 覆盖原文件即可。

## 3. 游戏中零重启实时预览（Hot-Swap）
在游戏界面切换到 **3D (Blender GLB)** 模式：
1. 在右上角下拉框选择要替换的设备槽位（例如 `光刻机 (litho.glb)`）。
2. 点击 **「导入 Blender .glb 预览」** 或直接把桌面导出的 `.glb` 文件 **拖进 3D 洁净室视口**。
3. 整座晶圆厂内所有该工段的机台会立刻切换为你刚从 Blender 导出的模型，并自动匹配黄光区灯光、实时阴影与防微振底座尺寸！
