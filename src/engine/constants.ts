import type {
  BayConfig,
  CertLevel,
  CimLevel,
  DefectFocus,
  DispatchPolicy,
  InfraLevel,
  KaizenId,
  MaterialId,
  NodeConfig,
  NodeId,
  PmPolicy,
  QaInspectionLevel,
  SalaryTier,
  ShiftPolicy,
  StaffRoleId,
  SupplierTier
} from './types';

export const FX_RATE = 7.2;
export const TARGET_WPM = 20000;
export const CLEANROOM_STEP_WPM = 5000;
export const CLEANROOM_STEP_COST = 8.0;
export const CLEANROOM_BUILD_MONTHS = 3;
export const MAX_CLEANROOM_WPM = 25000;

export const BAYS: BayConfig[] = [
  { id: 'litho', short: '光刻区', name: '光刻区 (KrF/ArF Dry)', capPerUnit: 2500, maxSlots: 10, newCost: 5.2, altCost: 3.1, lead: 4, newVendor: 'ASML / Nikon (全新)', altVendor: '二手翻新 Nikon/Canon + 国产生态', altLabel: '二手翻新光刻', side: 'top', col: 0 },
  { id: 'etch', short: '刻蚀区', name: '刻蚀区 (Etch)', capPerUnit: 2500, maxSlots: 10, newCost: 4.2, altCost: 2.6, lead: 3, newVendor: 'Lam Research 泛林 / TEL', altVendor: '中微 AMEC / 北方华创 NAURA', altLabel: '国产刻蚀机', side: 'top', col: 1 },
  { id: 'dep', short: '薄膜区', name: '薄膜沉积 (CVD/ALD)', capPerUnit: 2500, maxSlots: 10, newCost: 4.0, altCost: 2.5, lead: 3, newVendor: 'Applied Materials 应用材料', altVendor: '拓荆科技 Piotech / 北方华创', altLabel: '国产薄膜机', side: 'top', col: 2 },
  { id: 'metro', short: '量测区', name: '量测与检测', capPerUnit: 2500, maxSlots: 10, newCost: 2.6, altCost: 1.7, lead: 2, newVendor: 'KLA 科磊 / Hitachi', altVendor: '中科飞测 / 精测电子', altLabel: '国产量测机', side: 'bottom', col: 0 },
  { id: 'wet', short: '湿法CMP', name: '清洗 / CMP / 炉管', capPerUnit: 2500, maxSlots: 10, newCost: 3.5, altCost: 2.1, lead: 2, newVendor: 'SCREEN 迪恩士 / Ebara', altVendor: '盛美上海 ACM / 华海清科', altLabel: '国产湿法/CMP', side: 'bottom', col: 1 },
  { id: 'immersion', short: '20nm浸润', name: '浸润式光刻 (ArF-i)', capPerUnit: 5000, maxSlots: 4, newCost: 9.5, altCost: 6.2, lead: 5, newVendor: 'ASML NXT 浸润式 (全新)', altVendor: '二手翻新 NXT / 国产双工件台', altLabel: '翻新 ArF-i', side: 'bottom', col: 2, special20nm: true }
];

export const NODES: Record<NodeId, NodeConfig> = {
  n55: {
    id: 'n55', name: '55nm NOR Flash', tag: '工控/IoT 现金牛',
    aspUsd: 1350, matCostPerW: 0.000016, rdCost: 0, rdMonths: 0, cycleBeta: 0.6,
    initialYield: 62.0, yieldDifficulty: 1.0
  },
  n28: {
    id: 'n28', name: '28nm SLC NAND', tag: '车规/模组主力',
    aspUsd: 1880, matCostPerW: 0.000022, rdCost: 3.0, rdMonths: 4, cycleBeta: 0.9,
    initialYield: 48.0, yieldDifficulty: 1.25
  },
  n20: {
    id: 'n20', name: '20nm 利基 DRAM', tag: '高毛利 · 爬坡最陡',
    aspUsd: 2620, matCostPerW: 0.000030, rdCost: 6.0, rdMonths: 6, cycleBeta: 1.35,
    initialYield: 38.0, yieldDifficulty: 1.55
  }
};

export const FABLESS_CLIENTS: Array<{
  name: string;
  tier: string;
  minYield: number;
  priceBias: number;
  preferred: NodeId[];
}> = [
  { name: '兆易系·华东存储', tier: '头部 NOR 设计', minYield: 72, priceBias: 1.03, preferred: ['n55', 'n28'] },
  { name: '星辰微电子', tier: '消费电子模组', minYield: 65, priceBias: 0.96, preferred: ['n55', 'n28'] },
  { name: '智驾芯科 (车规 Tier-1)', tier: '新能源车规', minYield: 80, priceBias: 1.12, preferred: ['n55', 'n28', 'n20'] },
  { name: '昆仑边缘存储', tier: 'AIoT / 利基 DRAM', minYield: 78, priceBias: 1.08, preferred: ['n28', 'n20'] },
  { name: '北极星工控半导体', tier: '工业长约客户', minYield: 75, priceBias: 1.04, preferred: ['n55', 'n28', 'n20'] },
  { name: '深蓝内存模组厂', tier: '现货大单渠道', minYield: 68, priceBias: 0.99, preferred: ['n28', 'n20'] }
];

export const RD_LEVELS = [
  { id: 0 as const, name: '保守维护', cost: 0.06, speed: 0.8, desc: '省钱优先，良率缓慢提升' },
  { id: 1 as const, name: '标准良率攻关', cost: 0.14, speed: 1.9, desc: '均衡推进良率爬坡' },
  { id: 2 as const, name: '极限良率冲刺', cost: 0.28, speed: 3.4, desc: '重金砸良率，快速过门槛' }
];

export const STAFF_ROLES: Array<{
  id: StaffRoleId;
  name: string;
  ratioOf20k: number;
  salaryPerMonth: number;
}> = [
  { id: 'pe', name: '工艺与设备工程 (PE/EE)', ratioOf20k: 330, salaryPerMonth: 0.00038 },
  { id: 'mfg', name: '制造生产部 (MFG 产线)', ratioOf20k: 170, salaryPerMonth: 0.00020 },
  { id: 'pie', name: '工艺整合与良率 (PIE/YE)', ratioOf20k: 130, salaryPerMonth: 0.00046 },
  { id: 'fac', name: '厂务 / CIM / 职能', ratioOf20k: 130, salaryPerMonth: 0.00030 }
];

export const DISPATCH_POLICIES: Record<DispatchPolicy, {
  name: string;
  tag: string;
  capMult: number;
  cycleTimeMult: number;
  yieldSpeedMult: number;
  penaltyMult: number;
  desc: string;
}> = {
  fifo: {
    name: 'FIFO 先进先出',
    tag: '均衡稳定',
    capMult: 1.0,
    cycleTimeMult: 1.0,
    yieldSpeedMult: 1.0,
    penaltyMult: 1.0,
    desc: '标准顺序排产，WIP 与周期最平稳'
  },
  cr: {
    name: 'CR 关键比率急单优先',
    tag: '保交付防违约',
    capMult: 0.985,
    cycleTimeMult: 0.94,
    yieldSpeedMult: 1.0,
    penaltyMult: 0.55,
    desc: '优先保障临期合约交付，违约罚金减免 45%，轻微增加换线损耗'
  },
  bottleneck: {
    name: 'TOC 瓶颈护航（喂饱光刻）',
    tag: '产能最大化',
    capMult: 1.045,
    cycleTimeMult: 1.12,
    yieldSpeedMult: 0.95,
    penaltyMult: 1.05,
    desc: '减少瓶颈机台饥饿空转，有效产能 +4.5%，但 WIP 积压略升'
  },
  hotlot: {
    name: 'Hot Lot 超级急件插队',
    tag: '研发良率冲刺',
    capMult: 0.94,
    cycleTimeMult: 1.18,
    yieldSpeedMult: 1.25,
    penaltyMult: 1.1,
    desc: '工程片最高优先级插队，良率爬坡速度 +25%，牺牲 6% 常规产能'
  }
};

export const PM_POLICIES: Record<PmPolicy, {
  name: string;
  pmDowntimePct: number;
  wearPerMonth: number;
  maintCostMult: number;
  yieldBonus: number;
  desc: string;
}> = {
  minimal: {
    name: '事后抢修 (Run-to-Fail)',
    pmDowntimePct: 2.0,
    wearPerMonth: 4.8,
    maintCostMult: 0.82,
    yieldBonus: -1.2,
    desc: '少做保养省维保费，但机台磨损极快且易微粒污染掉良率'
  },
  standard: {
    name: '标准周期 PM 保养',
    pmDowntimePct: 5.0,
    wearPerMonth: 2.1,
    maintCostMult: 1.0,
    yieldBonus: 0,
    desc: '按 MTBF 标准停机校准，兼顾稼动率与设备寿命'
  },
  strict: {
    name: '严苛预防性 PM + 快换',
    pmDowntimePct: 7.5,
    wearPerMonth: 0.8,
    maintCostMult: 1.26,
    yieldBonus: 1.5,
    desc: '维保费 +26%，但机台长期维持高健康度并获 +1.5% 良率红利'
  }
};

export const SHIFT_POLICIES: Record<ShiftPolicy, {
  name: string;
  capMult: number;
  laborMult: number;
  powerMult: number;
  fatigueDelta: number;
  desc: string;
}> = {
  lean: {
    name: '寒冬缩班控本',
    capMult: 0.84,
    laborMult: 0.82,
    powerMult: 0.86,
    fatigueDelta: -10,
    desc: '缩减夜班省 18% 人工与 14% 水电，行业寒冬保现金流神器'
  },
  standard: {
    name: '四班两倒标准制',
    capMult: 1.0,
    laborMult: 1.0,
    powerMult: 1.0,
    fatigueDelta: -4,
    desc: '12 英寸厂黄金班制，疲劳度低、质量稳定'
  },
  overtime: {
    name: '三班加班赶单模式',
    capMult: 1.08,
    laborMult: 1.24,
    powerMult: 1.08,
    fatigueDelta: 9,
    desc: '旺季抢产 +8%，人工费 +24%；疲劳度超 55% 会显著增加人为碎片！'
  }
};

export const SALARY_TIERS: Record<SalaryTier, {
  name: string;
  costMult: number;
  turnoverMod: number;
  yieldSpeedMult: number;
  desc: string;
}> = {
  frugal: {
    name: '节俭控薪 (90%)',
    costMult: 0.90,
    turnoverMod: 1.6,
    yieldSpeedMult: 0.90,
    desc: '省 10% 人工成本，但骨干流失偏高、攻关意愿略低'
  },
  market: {
    name: '行业中位 (100%)',
    costMult: 1.0,
    turnoverMod: 1.0,
    yieldSpeedMult: 1.0,
    desc: '对标主流晶圆厂薪酬，团队稳定'
  },
  generous: {
    name: '高薪+期权激励 (116%)',
    costMult: 1.16,
    turnoverMod: 0.45,
    yieldSpeedMult: 1.14,
    desc: '人工 +16%，但工程师极难被挖角，良率攻关速度 +14%'
  }
};

export const DEFECT_FOCUSES: Record<DefectFocus, {
  name: string;
  short: string;
  desc: string;
}> = {
  overlay: { name: '光刻套刻偏差 (Overlay/CD)', short: '套刻偏差', desc: '优化黄光区对准与多重曝光套刻精度' },
  particle: { name: '洁净度微粒污染 (Particle)', short: '微粒污染', desc: '压制老化机台腔室与超纯水纳米微粒缺陷' },
  drift: { name: '工艺参数漂移 (Process Drift)', short: '工艺漂移', desc: '结合 SPC/APC 闭环抑制刻蚀与薄膜均匀性漂移' },
  scrap: { name: '人为操作与碎片 (Handling Scrap)', short: '人为碎片', desc: '强化防呆与天车交接稳定，减少机械手碎片' }
};

export const CIM_LEVELS: Record<CimLevel, {
  name: string;
  upgradeCost: number;
  yieldCeilingBonus: number;
  cycleTimeMult: number;
  scrapMult: number;
  desc: string;
}> = {
  1: { name: 'L1 基础 MES 追溯', upgradeCost: 0, yieldCeilingBonus: 0, cycleTimeMult: 1.0, scrapMult: 1.0, desc: '基础批次追踪与手工表格派工' },
  2: { name: 'L2 全厂 APC/SPC 自动控片', upgradeCost: 3.5, yieldCeilingBonus: 1.2, cycleTimeMult: 0.92, scrapMult: 0.72, desc: '自动工艺反馈控制：周期 -8%、人为碎片 -28%、良率上限 +1.2%' },
  3: { name: 'L3 智能 RTD + AI 晶圆缺陷分类', upgradeCost: 6.5, yieldCeilingBonus: 2.4, cycleTimeMult: 0.84, scrapMult: 0.45, desc: '全自动天车联调与 AI ADC 质检：周期 -16%、碎片 -55%、良率上限 +2.4%' }
};

export const POWER_INFRA: Record<InfraLevel, {
  name: string;
  upgradeCost: number;
  powerCostMult: number;
  oeeBonus: number;
  dipRiskPct: number;
  desc: string;
}> = {
  1: { name: 'L1 单回路 110kV 市电 + 基础 UPS', upgradeCost: 0, powerCostMult: 1.0, oeeBonus: 0, dipRiskPct: 6, desc: '满足 5k–10k 起步，满产 40MW 时抗晃电能力偏弱' },
  2: { name: 'L2 双变电站独立双回路 + 动态飞轮 UPS', upgradeCost: 2.8, powerCostMult: 0.94, oeeBonus: 0.015, dipRiskPct: 1, desc: '12 英寸厂标配！免疫 0.2s 瞬时晃电，OEE +1.5%、电费 -6%' },
  3: { name: 'L3 220kV 专用变电站 + 绿电微网储能', upgradeCost: 4.5, powerCostMult: 0.85, oeeBonus: 0.028, dipRiskPct: 0, desc: '顶级供电保障！电费 -15%、OEE +2.8%，彻底免疫电压骤降' }
};

export const WATER_INFRA: Record<InfraLevel, {
  name: string;
  upgradeCost: number;
  recyclePct: number;
  waterCostMult: number;
  particleMult: number;
  yieldBonus: number;
  desc: string;
}> = {
  1: { name: 'L1 标准 RO+EDI 超纯水站 (55% 回用)', upgradeCost: 0, recyclePct: 55, waterCostMult: 1.0, particleMult: 1.0, yieldBonus: 0, desc: '常规 40nm–55nm 水质，20k 满产日耗纯水约 7,500 吨' },
  2: { name: 'L2 20nm 级超纯水精抛 + 75% 中水回用', upgradeCost: 2.4, recyclePct: 75, waterCostMult: 0.86, particleMult: 0.72, yieldBonus: 0.8, desc: '压降 20nm 纳米微粒缺陷 -28%，水务能耗 -14%，良率上限 +0.8%' },
  3: { name: 'L3 零排放闭环水处理系统 (88% 回用)', upgradeCost: 3.8, recyclePct: 88, waterCostMult: 0.74, particleMult: 0.55, yieldBonus: 1.5, desc: '行业标杆水效！微粒缺陷 -45%、水费 -26%、环保 ESG 口碑 +5' }
};

export const VIBRATION_INFRA: Record<InfraLevel, {
  name: string;
  vcGrade: string;
  umPerSec: number;
  upgradeCost: number;
  overlayMult: number;
  yieldBonus: number;
  desc: string;
}> = {
  1: { name: 'VC-C 标准桩基洁净室', vcGrade: 'VC-C (12.5 μm/s)', umPerSec: 12.5, upgradeCost: 0, overlayMult: 1.15, yieldBonus: 0, desc: '勉强跑 55nm，周边重卡/地铁易诱发 20nm 光刻套刻偏差' },
  2: { name: 'VC-D 深桩华夫板 + 防振沟', vcGrade: 'VC-D (6.2 μm/s)', umPerSec: 6.2, upgradeCost: 3.2, overlayMult: 0.72, yieldBonus: 1.0, desc: '12 英寸 28nm–20nm 主流地基！套刻偏差损失 -35%，良率上限 +1.0%' },
  3: { name: 'VC-E 主动空气弹簧隔振台 (黄光独立基座)', vcGrade: 'VC-E (3.1 μm/s)', umPerSec: 3.1, upgradeCost: 5.0, overlayMult: 0.45, yieldBonus: 1.8, desc: '顶配纳米防微振！套刻偏差 -60%，20nm 良率上限 +1.8%' }
};

export const GAS_EHS_INFRA: Record<InfraLevel, {
  name: string;
  upgradeCost: number;
  gasCostMult: number;
  ehsBonus: number;
  desc: string;
}> = {
  1: { name: 'L1 外购槽车特气 + 基础废气排放', upgradeCost: 0, gasCostMult: 1.0, ehsBonus: 72, desc: '槽车配送 N2/Ar 气体成本高，环保合规处于及格线' },
  2: { name: 'L2 厂区现场制气站 (On-Site N2/Ar)', upgradeCost: 2.6, gasCostMult: 0.90, ehsBonus: 86, desc: '大宗气体自产管道直供，光刻胶与特气综合成本 -10%，EHS 升至 86' },
  3: { name: 'L3 全厂 Local Scrubber + 智能泄漏联锁', upgradeCost: 4.2, gasCostMult: 0.82, ehsBonus: 98, desc: '废气近零排放！特气降本 18%，杜绝环保罚单且 ESG 口碑 +6' }
};

// ============== 品保认证（QA & IATF 16949）与抽检档位 ==============

export const QA_CERTIFICATIONS: Record<CertLevel, {
  name: string;
  cost: number;
  minYieldReq: number;
  aspBonusMult: number;
  rmaMult: number;
  repReward: number;
  desc: string;
}> = {
  consumer: {
    name: '消费电子级 (默认)',
    cost: 0,
    minYieldReq: 0,
    aspBonusMult: 1.0,
    rmaMult: 1.0,
    repReward: 0,
    desc: '可接消费电子与通用模组订单，单价随行就市'
  },
  industrial: {
    name: '工业级可靠认证 (ISO 9001 宽温)',
    cost: 1.8,
    minYieldReq: 70,
    aspBonusMult: 1.06,
    rmaMult: 0.65,
    repReward: 4,
    desc: '全厂新签与现货均价 +6%，RMA 客诉退货率 -35%（需良率 ≥ 70%）'
  },
  automotive: {
    name: '车规级 IATF 16949 + AEC-Q100',
    cost: 3.5,
    minYieldReq: 78,
    aspBonusMult: 1.13,
    rmaMult: 0.35,
    repReward: 8,
    desc: '进入新能源车规供应链！全厂代工溢价 +13%，RMA 退货率 -65%（需良率 ≥ 78%）'
  }
};

export const QA_INSPECTIONS: Record<QaInspectionLevel, {
  name: string;
  costPer10kWpm: number;
  dppmMult: number;
  rmaMult: number;
  repDelta: number;
  desc: string;
}> = {
  sample: {
    name: '快速抽检 (省测试费)',
    costPer10kWpm: 0.02,
    dppmMult: 1.65,
    rmaMult: 1.9,
    repDelta: -0.4,
    desc: '几乎不花测试费，但易漏放不良片引发高额 RMA 退货索赔'
  },
  standard: {
    name: '标准 CP 晶圆针测',
    costPer10kWpm: 0.05,
    dppmMult: 1.0,
    rmaMult: 1.0,
    repDelta: 0.1,
    desc: '行业标准 WAT + CP 晶圆级电性测试，平衡成本与品质'
  },
  full_burnin: {
    name: '车规全检 (CP + Burn-in 老化筛查)',
    costPer10kWpm: 0.10,
    dppmMult: 0.42,
    rmaMult: 0.25,
    repDelta: 0.6,
    desc: '近乎零客诉！DPPM 降至 50 以下，持续推升车规客户口碑'
  }
};

// ============== 6 项持续改善（Kaizen / Six Sigma）工程专案 ==============

export const KAIZEN_PROJECTS: Array<{
  id: KaizenId;
  name: string;
  cost: number;
  months: number;
  badge: string;
  effectText: string;
}> = [
  { id: 'litho_recipe', name: '光刻机 Recipe 吞吐调优', cost: 1.8, months: 2, badge: '产能 +6%', effectText: '优化曝光步进路径，整厂有效产能永久 +6%' },
  { id: 'acid_reclaim', name: '湿法酸液与溶剂回收再生', cost: 2.2, months: 3, badge: '材料 -8%', effectText: '闭环提纯硫酸/双氧水，直接材料费永久 -8%' },
  { id: 'chamber_season', name: '刻蚀腔室延长清腔周期', cost: 1.6, months: 2, badge: '磨损 -25%', effectText: '减少腔室副产物沉积，全厂机台磨损速度永久 -25%' },
  { id: 'oht_routing', name: 'AMHS 天车防死锁路径 v2', cost: 2.0, months: 2, badge: '周期 -10%', effectText: '优化 Intrabay 支线调度，流片周期 Cycle Time 永久 -10%' },
  { id: 'edge_die', name: '晶圆边缘良率挽救 (Edge Die)', cost: 2.5, months: 3, badge: '良率上限 +1.8%', effectText: '收窄晶圆最外圈边缘禁区，多救出有效晶粒，良率上限 +1.8%' },
  { id: 'ffu_smart', name: '洁净室 FFU 智能变频节能群控', cost: 1.9, months: 2, badge: '水电 -14%', effectText: '根据人流与 WIP 动态调节风淋风机，水电动力费永久 -14%' }
];

export const MATERIAL_CONFIGS: Record<MaterialId, {
  name: string;
  unitShare: number;
  basePriceWavePhase: number;
  desc: string;
  vendors: Record<SupplierTier, {
    label: string;
    companies: string;
    priceMult: number;
    yieldMod: number;
    note: string;
  }>;
}> = {
  wafer: {
    name: '12 英寸抛光硅片 (300mm)',
    unitShare: 0.45,
    basePriceWavePhase: 0.4,
    desc: '硅片主材，占直接材料成本 45%',
    vendors: {
      global: { label: '日系一线', companies: '信越 Shin-Etsu / 胜高 SUMCO', priceMult: 1.08, yieldMod: 0.6, note: '平坦度极佳，良率 +0.6%，单价 +8%' },
      domestic: { label: '国产大硅片', companies: '沪硅产业 NSIG / 奕斯伟', priceMult: 0.91, yieldMod: 0, note: '性价比高（-9%），本土直供交期稳' }
    }
  },
  resist: {
    name: 'ArF/KrF 光刻胶与大宗特气',
    unitShare: 0.32,
    basePriceWavePhase: 2.1,
    desc: '黄光与刻蚀核心特种化学品，受供应链波动大',
    vendors: {
      global: { label: '日欧美一线', companies: 'JSR / 东京应化 TOK / 林德特气', priceMult: 1.12, yieldMod: 0.7, note: '光刻线宽极稳（良率 +0.7%），单价 +12%' },
      domestic: { label: '国产化链', companies: '彤程新材 / 南大光电 / 金宏气体', priceMult: 0.88, yieldMod: -0.2, note: '成本直降 12%，免断供卡脖子风险' }
    }
  },
  slurry: {
    name: '高纯金属靶材与 CMP 研磨液',
    unitShare: 0.23,
    basePriceWavePhase: 4.0,
    desc: '薄膜沉积靶材与化学机械平坦化抛光液',
    vendors: {
      global: { label: '美日一线', companies: 'Cabot / 霍尼韦尔 / 富士胶片', priceMult: 1.08, yieldMod: 0.5, note: '划痕率极低（良率 +0.5%），单价 +8%' },
      domestic: { label: '国产龙头', companies: '安集科技 / 江丰电子 / 鼎龙股份', priceMult: 0.88, yieldMod: 0, note: '已广泛量产替代，直接降本 12%' }
    }
  }
};
