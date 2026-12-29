import type { BayConfig, NodeConfig, NodeId, StaffRoleId } from './types';

export const FX_RATE = 7.2;
export const TARGET_WPM = 20000;
export const CLEANROOM_STEP_WPM = 5000;
export const CLEANROOM_STEP_COST = 8.0;
export const CLEANROOM_BUILD_MONTHS = 3;
export const MAX_CLEANROOM_WPM = 25000;

export const BAYS: BayConfig[] = [
  { id: 'litho', short: '光刻区', name: '光刻区 (KrF/ArF Dry)', capPerUnit: 2500, maxSlots: 10, newCost: 5.2, altCost: 3.1, lead: 4, altLabel: '二手翻新光刻', side: 'top', col: 0 },
  { id: 'etch', short: '刻蚀区', name: '刻蚀区 (Etch)', capPerUnit: 2500, maxSlots: 10, newCost: 4.2, altCost: 2.6, lead: 3, altLabel: '国产刻蚀机', side: 'top', col: 1 },
  { id: 'dep', short: '薄膜区', name: '薄膜沉积 (CVD/ALD)', capPerUnit: 2500, maxSlots: 10, newCost: 4.0, altCost: 2.5, lead: 3, altLabel: '国产薄膜机', side: 'top', col: 2 },
  { id: 'metro', short: '量测区', name: '量测与检测', capPerUnit: 2500, maxSlots: 10, newCost: 2.6, altCost: 1.7, lead: 2, altLabel: '国产量测机', side: 'bottom', col: 0 },
  { id: 'wet', short: '湿法CMP', name: '清洗 / CMP / 炉管', capPerUnit: 2500, maxSlots: 10, newCost: 3.5, altCost: 2.1, lead: 2, altLabel: '国产湿法/CMP', side: 'bottom', col: 1 },
  { id: 'immersion', short: '20nm浸润', name: '浸润式光刻 (ArF-i)', capPerUnit: 5000, maxSlots: 4, newCost: 9.5, altCost: 6.2, lead: 5, altLabel: '翻新 ArF-i', side: 'bottom', col: 2, special20nm: true }
];

export const NODES: Record<NodeId, NodeConfig> = {
  n55: { id: 'n55', name: '55nm NOR Flash', tag: '工控/IoT', aspUsd: 1350, matCostPerW: 0.000016, rdCost: 0, rdMonths: 0, cycleBeta: 0.6 },
  n28: { id: 'n28', name: '28nm SLC NAND', tag: '车规/模组', aspUsd: 1880, matCostPerW: 0.000022, rdCost: 3.0, rdMonths: 4, cycleBeta: 0.9 },
  n20: { id: 'n20', name: '20nm 利基 DRAM', tag: '高毛利 · 需ArF-i', aspUsd: 2620, matCostPerW: 0.000030, rdCost: 6.0, rdMonths: 6, cycleBeta: 1.35 }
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
  { id: 2 as const, name: '极限良率冲刺', cost: 0.28, speed: 3.4, desc: '重金砸良率，快速跨过门槛' }
];

export const STAFF_ROLES: Array<{
  id: StaffRoleId;
  name: string;
  ratioOf20k: number;
  salaryPerMonth: number;
}> = [
  { id: 'pe', name: '工艺与设备工程 (PE/EE)', ratioOf20k: 330, salaryPerMonth: 0.00038 },
  { id: 'mfg', name: '制造生产部 (MFG 四班倒)', ratioOf20k: 170, salaryPerMonth: 0.00020 },
  { id: 'pie', name: '工艺整合与良率 (PIE/YE)', ratioOf20k: 130, salaryPerMonth: 0.00046 },
  { id: 'fac', name: '厂务 / CIM / 职能', ratioOf20k: 130, salaryPerMonth: 0.00030 }
];
