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
export type QaInspectionLevel = 'sample' | 'standard' | 'full_burnin';
export type CertLevel = 'consumer' | 'industrial' | 'automotive';
export type SalaryTier = 'frugal' | 'market' | 'generous';
export type KaizenId =
  | 'litho_recipe'
  | 'acid_reclaim'
  | 'chamber_season'
  | 'oht_routing'
  | 'edge_die'
  | 'ffu_smart';

export interface FacilityInfraState {
  powerLevel: InfraLevel;      // 1=单回路市电, 2=双回路+飞轮UPS, 3=220kV专变+绿电储能
  waterLevel: InfraLevel;      // 1=基础UPW(55%回用), 2=20nm精抛UPW(75%), 3=零排放闭环(88%)
  vibrationLevel: InfraLevel;  // 1=VC-C常规基础, 2=VC-D深桩华夫板, 3=VC-E主动空气弹簧隔振
  gasEhsLevel: InfraLevel;     // 1=槽车外购特气+基础排放, 2=现场制气站N2/Ar, 3=全厂Scrubber+EHS联锁
  peakPowerMw: number;         // 实时峰值用电负荷 (MW)
  upwTonsPerDay: number;       // 实时日均超纯水用量 (吨/天)
  waterRecyclePct: number;     // 中水回用率 (%)
  vibrationUmPerSec: number;   // 实测洁净室微振速度 (μm/s)
  safeDaysStreak: number;      // 连续零事故安全生产天数
  ehsScore: number;            // EHS 环安卫合规分 (0-100)
}

export interface QaState {
  certLevel: CertLevel;
  inspectionLevel: QaInspectionLevel;
  dppm: number;                // 每百万颗缺陷数（车规要求 < 50）
  lastRmaCost: number;         // 上月客诉退货索赔 (亿元)
  mpwEnabled: boolean;         // 是否开放 MPW 多项目晶圆拼片班车
  lastMpwRevenue: number;      // 上月 MPW 拼片 NRE 收入 (亿元)
}

export interface CompetitorSnapshot {
  id: string;
  name: string;
  region: string;
  focus: string;
  wpm: number;
  yieldPct: number;
  aspUsd: number;
  sharePct: number;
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
  health: number;
  ageMonths: number;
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
  overlayLoss: number;
  particleLoss: number;
  driftLoss: number;
  scrapLoss: number;
  lineYieldPct: number;
  dieYieldPct: number;
}

export interface MaterialStock {
  monthsCover: number;
  priceIndex: number;
  supplier: SupplierTier;
  shortageLastMonth: boolean;
}

export interface FabOpsState {
  dispatchPolicy: DispatchPolicy;
  pmPolicy: PmPolicy;
  shiftPolicy: ShiftPolicy;
  defectFocus: DefectFocus;
  salaryTier: SalaryTier;
  cimLevel: CimLevel;
  autoReplenish: boolean;
  fatiguePct: number;
  turnoverPct: number;         // 月度工程师流失率 (%)
  wipWafers: number;
  cycleTimeDays: number;
  monthlyKMoves: number;
  avgHealthPct: number;
  avgOeePct: number;
  myMarketSharePct: number;    // 利基存储代工市场份额 (%)
  infra: FacilityInfraState;
  qa: QaState;
  kaizenCompleted: Record<KaizenId, boolean>;
  materials: Record<MaterialId, MaterialStock>;
  pareto: YieldPareto;
  bayMetrics: Record<BayId, BayOpsMetric>;
  competitors: CompetitorSnapshot[];
}

export interface PipelineTask {
  type: 'cleanroom' | 'node' | 'kaizen';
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
  mpwRev: number;
  penalty: number;
  rmaCost: number;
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
