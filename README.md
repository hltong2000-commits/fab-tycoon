# 晶圆纪元：12 英寸存储 Foundry 模拟经营系统 (Fab Tycoon · 20nm–55nm)

一款专为 **OPC（一人公司）** 打造的硬核 12 英寸半导体存储芯片 Foundry **全要素模拟经营仿真系统**，基于 **React 19 + TypeScript + Vite + Three.js (Blender 4.0.2 GLB PBR) + PixiJS v8 + Tailwind CSS v4 + Vitest**。

## 核心模拟经营架构

- **永续企业仿真主线（无街机通关中断）**：
  - **完整财务三表（P&L 损益表 / Balance Sheet 资产负债表 / Cash Flow 经营现金流）**：区分账面净利润与真实经营现金流（OCF），支持下行周期 **IFRS 存货跌价准备** 计提与 **USD/RMB 汇率波动/远期结汇套保**。
  - **营运资金与资本开支管理**：真实 **AR 应收账款账期（Net 60 / Net 90）** 与 **商业银行保理贴现**；真实设备 **30% 下单 / 50% Move-in / 20% FAC 验收分期付款** 与表外待付分期款监控；客户 LTA 预付产能定金与导入验证期（NPI Qual Ramp）。
  - **银团财务红线（Bank Covenants）与信用评级**：资产负债率 ≤ 70%、EBITDA 利息保障倍数 ≥ 1.5x、最低安全现金 ≥ 5 亿；违约触发 6.8% 罚息与授信冻结，极端流动性危机可触发**银团债务重组**扭亏。
  - **季度董事会经营评审报告（Quarterly Board Reviews）**：每 3 个月自动出具季报与董事会经营诊断。
  - **分工艺节点独立良率曲线与单片完全成本（Unit Economics）**：55nm（62%起步）、28nm（48%起步）、20nm（38%起步）各自独立爬坡，实时测算含折旧单片完全成本与节点毛利率。
  - **40 项真实行业经营挑战事件**：覆盖供应链耗材、厂务良率事故、市场硅周期、人才流失、产投对赌、大客户年降（APR -8%）、账期拉长、汇率急跌、原厂维保涨价与价格战等。
- **精细化晶圆厂运营与厂务基建（4 大运营模块）**：
  - RTD 派工、PM 机台保养、倒班疲劳与薪酬流失率、4D 良率帕累托定向攻关；
  - 110kV 变电站、UPW 超纯水回收、VC-C/VC-E 防微振、特气 EHS、CIM 自动化等级；
  - IATF 16949 车规认证、DPPM/RMA 客诉退货、MPW 拼片班车、6 项 Kaizen 持续改善专案与全球/本土供应链博弈。
- **真 Blender 4.0.2 建模的 3D 洁净室与厂务园区（12 套 `.glb` 资产）**：
  - **Three.js PBR 3D 洁净室**（`src/components/Cleanroom3DCanvas.tsx`）：黄光区琥珀光、**Interbay + Intrabay 深入机台 Load Port 的闭合 OHT 天车环轨 + 垂直放绳取放 FOUP 动画**、北侧 **CUB 动力水电气厂务区**、下层 **Sub-Fab 华夫格立柱与真空泵群**、Move-in 包装箱施工演化、6 大机位预设与 **Blender `.glb` 拖拽热替换**。

## 快速开始

```bash
npm install
npm run dev      # 启动本地开发服务器
npm test         # 运行 11 项核心单元测试 + 300 局多年期蒙特卡洛经营压测
npm run balance  # 单独运行 300 局蒙特卡洛数值压测
npm run build    # TypeScript 严格校验 + 生产构建
```

## Blender 4.0.2 建模与热替换工作流

详见 [blender/BLENDER_GUIDE.md](blender/BLENDER_GUIDE.md)：
1. 运行 `blender --background --python blender/generate_fab_assets.py` 批量生成 12 套精细半导体设备与厂务 `.glb` 模型及总装配源工程 `blender/fab_master_assets.blend`。
2. 在 3D 视口中直接**拖入导出后的 `.glb` 文件**即可实时热替换预览整厂光照与天车运行效果。
