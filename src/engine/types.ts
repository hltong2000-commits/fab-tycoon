export type BayId = 'litho' | 'etch' | 'dep' | 'metro' | 'wet' | 'immersion';
export type NodeId = 'n55' | 'n28' | 'n20';
export type StaffRoleId = 'pe' | 'mfg' | 'pie' | 'fac';
export type RfqAction = 'accept' | 'raise' | 'lta' | 'reject';
export type ScenarioId = 'fund' | 'grassroots' | 'embargo';
export type EventCategory = 'supply' | 'facility' | 'market' | 'hr' | 'policy' | 'tech';

export type DispatchPolicy = 'fifo' | 'cr' | 'bottleneck' | 'hotlot';
export type PmPolicy = 'minimal' | 'standard' | 'strict';
export type ShiftPolicy = 'lean' | 'standard' | 'overtime';
export type DefectFocus = 'overlay' | 'particle' | 'drift' | 'scrap';
export type MaterialId = 'wafer' | 'resist' | 'slurry';
export type CimLevel = 1 | 2 | 3;
export type InfraLevel = 1 | 2 | 3;
export type SupplierTier = 'global' | 'domestic';

export interface FacilityInfraState {
  powerLevel: InfraLevel;      // 1=单回路市电, 2=双回路+飞轮UPS, 3=220kV专变+绿电储能
  waterLevel: InfraLevel;      // 1=基础UPW(55%回用), 2=20nm精抛UPW(75%), 3=零排放闭环(88%)
  vibrationLevel: InfraLevel;  // 1=VC-C常规基础, 2=VC-D深桩华夫板, 3=VC-E主动空气弹簧隔振
  peakPowerMw: number;         // 实时峰值用电负荷 (MW)
  upwTonsPerDay: number;       // 实时日均超纯水用量 (吨/天)
  waterRecyclePct: number;     // 中水回用率 (%)
  vibrationUmPerSec: number;   // 实测洁净室微振速度 (μm/s)
}

export interface ScenarioConfig {
  id: ScenarioId;
  name: string;
  difficulty: string;
  tagline: string;
  description: string;
  initialCash: number;
  initialReputation: number;
  equityRounds: number;
  altCostMult: number;
  subsidyMult: number;
  altYieldBonus: number;
  banNewLitho: boolean;
  initialAllAlt: boolean;
}

export interface EventOption {
  label: string;
  hint: string;
  apply: (state: FabState) => void;
}

export interface FabEvent {
  id: string;
  category: EventCategory;
  title: string;
  desc: string;
  options: EventOption[];
}

export interface BayConfig {
  id: BayId;
  short: string;
  name: string;
  capPerUnit: number;
  maxSlots: number;
  newCost: number;
  altCost: number;
  lead: number;
  newVendor: string;
  altVendor: string;
  altLabel: string;
  side: 'top' | 'bottom';
  col: number;
  special20nm?: boolean;
}

export interface NodeConfig {
  id: NodeId;
  name: string;
  tag: string;
  aspUsd: number;
  matCostPerW: number;
  rdCost: number;
  rdMonths: number;
  cycleBeta: number;
}

export interface ToolSlot {
  status: 'active' | 'building';
  isAlt: boolean;
  monthsLeft: number;
  health: number;    // 0 - 100 机台健康度
  ageMonths: number; // 运行机龄（月）
}

export interface BayOpsMetric {
  bayId: BayId;
  oeePct: number;
  avgHealth: number;
  wipWafers: number;
  pmDowntimePct: number;
  unplannedDownPct: number;
}

export interface YieldPareto {
  overlayLoss: number;   // 光刻套刻偏差损失 (%)
  particleLoss: number;  // 微粒污染损失 (%)
  driftLoss: number;     // 工艺漂移损失 (%)
  scrapLoss: number;     // 人为误操作/碎片损失 (%)
  lineYieldPct: number;  // 线良率 (%)
  dieYieldPct: number;   // 晶粒良率 (%)
}

export interface MaterialStock {
  monthsCover: number;   // 当前库存可供满产运行月数 (0 - 6.0)
  priceIndex: number;    // 实时市场价格指数 (0.75 - 1.45)
  supplier: SupplierTier;// 选定供应商路线：global(海外一线) vs domestic(国产链)
  shortageLastMonth: boolean;
}

export interface FabOpsState {
  dispatchPolicy: DispatchPolicy;
  pmPolicy: PmPolicy;
  shiftPolicy: ShiftPolicy;
  defectFocus: DefectFocus;
  cimLevel: CimLevel;
  autoReplenish: boolean;
  fatiguePct: number;          // 产线员工疲劳度 (0 - 100%)
  wipWafers: number;           // 整厂在制品晶圆片数
  cycleTimeDays: number;       // 平均流片周期（天）
  monthlyKMoves: number;       // 月度等效工艺步数（千步）
  avgHealthPct: number;        // 全厂机台平均健康度 (%)
  avgOeePct: number;           // 全厂综合 OEE (%)
  infra: FacilityInfraState;
  materials: Record<MaterialId, MaterialStock>;
  pareto: YieldPareto;
  bayMetrics: Record<BayId, BayOpsMetric>;
}

export interface PipelineTask {
  type: 'cleanroom' | 'node';
  key: string;
  name: string;
  monthsLeft: number;
}

export interface RfqOffer {
  id: number;
  clientName: string;
  clientTier: string;
  nodeKey: NodeId;
  wpm: number;
  offerUsd: number;
  minYield: number;
  months: number;
  expiresIn: number;
}

export interface ActiveContract {
  id: number;
  clientName: string;
  nodeKey: NodeId;
  wpm: number;
  priceUsd: number;
  minYield: number;
  monthsLeft: number;
  isLta: boolean;
}

export interface MonthlyPnl {
  revenue: number;
  contractRev: number;
  spotRev: number;
  penalty: number;
  matCost: number;
  powerMaint: number;
  laborCost: number;
  depreciation: number;
  rdCost: number;
  interest: number;
  totalCost: number;
  netProfit: number;
  cashflow: number;
  effectiveWpm: number;
  rawCap: number;
  utilPct: number;
}

export interface HistoryPoint {
  label: string;
  revenue: number;
  totalCost: number;
  effK: number;
  netProfit: number;
}

export interface FabCapMetrics {
  bayCaps: Record<BayId, number>;
  rawEquipCap: number;
  installedCap: number;
  bottleneckId: BayId;
  immersionCap: number;
}

export interface FabState {
  scenarioId: ScenarioId;
  month: number;
  cash: number;
  debt: number;
  reputation: number;
  equityRoundsLeft: number;
  cleanroomCap: number;
  fabAssetCost: number;
  equipAssetCost: number;
  slots: Record<BayId, (ToolSlot | null)[]>;
  stats: { newCount: number; altCount: number };
  nodes: Record<NodeId, { unlocked: boolean; researching: number }>;
  mix: Record<NodeId, number>;
  yieldPct: number;
  rdLevel: 0 | 1 | 2;
  staff: Record<StaffRoleId, number>;
  ops: FabOpsState;
  pipeline: PipelineTask[];
  rfqs: RfqOffer[];
  contracts: ActiveContract[];
  claimedSubsidies: Record<string, boolean>;
  seenEventIds: string[];
  pendingEventId: string | null;
  matCostMult: number;
  tempCapDebuffMonths: number;
  cycleBoostMonths: number;
  cycleBoostVal: number;
  profitStreak: number;
  won: boolean;
  lost: boolean;
  endless: boolean;
  nextOrderId: number;
  history: HistoryPoint[];
  logs: string[];
  lastPnl: MonthlyPnl;
}

export interface ActionResult {
  ok: boolean;
  message?: string;
}
