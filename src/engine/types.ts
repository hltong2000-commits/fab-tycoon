export type BayId = 'litho' | 'etch' | 'dep' | 'metro' | 'wet' | 'immersion';
export type NodeId = 'n55' | 'n28' | 'n20';
export type StaffRoleId = 'pe' | 'mfg' | 'pie' | 'fac';
export type RfqAction = 'accept' | 'raise' | 'lta' | 'reject';
export type ScenarioId = 'fund' | 'grassroots' | 'embargo';
export type EventCategory = 'supply' | 'facility' | 'market' | 'hr' | 'policy' | 'tech' | 'finance';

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
export type CreditRating = 'AA' | 'A' | 'BBB' | 'BB' | 'B' | 'CCC';
export type KaizenId =
  | 'litho_recipe'
  | 'acid_reclaim'
  | 'chamber_season'
  | 'oht_routing'
  | 'edge_die'
  | 'ffu_smart';

export interface CapexInstallment {
  id: number;
  label: string;
  amount: number;      // 待支付金额（亿元 RMB）
  monthsUntilDue: number;
  stage: 'move_in' | 'fac';
}

export interface NodeEconomics {
  nodeId: NodeId;
  yieldPct: number;
  wafersStarted: number;
  goodWafers: number;
  aspUsd: number;
  unitCostUsd: number;     // 含折旧分摊的单晶圆完全成本 (USD/片)
  grossMarginPct: number;
}

export interface BalanceSheetSnapshot {
  cash: number;
  accountsReceivable: number;  // 应收账款 (AR)
  inventoryValue: number;      // WIP + 耗材存货账面价值
  netFixedAssets: number;      // 固定资产净值 (原值 - 累计折旧)
  totalAssets: number;
  accountsPayable: number;     // 应付账款 (AP)
  debt: number;                // 银团有息负债
  committedCapex: number;      // 表外已签约未付设备分期款
  totalLiabilities: number;
  equity: number;              // 所有者权益
  debtToAssetPct: number;      // 资产负债率 (%)
}

export interface CovenantStatus {
  debtRatioBreach: boolean;       // 资产负债率 > 70%
  dscrBreach: boolean;            // EBITDA 利息保障倍数 < 1.5x (Y2起)
  cashFloorBreach: boolean;       // 现金低于 5 亿元安全线
  anyBreach: boolean;
  effectiveInterestRate: number;  // 正常 4.5%，违约罚息上浮至 6.8%
  creditLineFrozen: boolean;      // 严重违约时银团冻结新增贷款
  ebitdaInterestCoverage: number; // EBITDA / 月息
  cashRunwayMonths: number;       // 按当前净流出可维持月数 (99=正现金流)
}

export interface QuarterlyReport {
  quarterLabel: string;           // 如 "Y1 Q1"
  revenue: number;
  grossMarginPct: number;
  ebitda: number;
  ebitdaMarginPct: number;
  netProfit: number;
  operatingCashflow: number;
  avgWpm: number;
  blendedYieldPct: number;
  debtToAssetPct: number;
  creditRating: CreditRating;
  boardNote: string;
}

export interface CorporateFinanceState {
  fxRate: number;                 // 实时 USD/RMB 汇率 (6.85 - 7.45)
  fxHedged: boolean;              // 是否开启远期结汇套保 (锁在 7.20，月费 0.15%)
  accountsReceivable: number;     // 应收账款总额 (亿元)
  arBucket30: number;             // 30 天内到期应收
  arBucket60: number;             // 60 天内到期应收
  arBucket90: number;             // 90 天内到期应收
  arDays: number;                 // 当前平均回款账期 DSO (天)
  accountsPayable: number;        // 应付材料/电费账款 (亿元)
  inventoryValue: number;         // 在制品 + 耗材存货账面价值 (亿元)
  accumulatedDepreciation: number;// 累计折旧 (亿元)
  paidInCapital: number;          // 实收资本 (初始注资 + 股权融资)
  capexSchedule: CapexInstallment[]; // 已签约待支付的设备分期款 (Move-in 50% / FAC 20%)
  creditRating: CreditRating;
  boardConfidence: number;        // 董事会与银团信心指数 (0 - 100)
  concentrationPct: number;       // 第一大客户签约占比 (%)
  corporateStage: string;         // 当前企业经营发展阶段
  covenants: CovenantStatus;
  balanceSheet: BalanceSheetSnapshot;
  nodeEconomics: Record<NodeId, NodeEconomics>;
  quarterlyReports: QuarterlyReport[];
  // 季度累计器（每 3 个月结转生成一份季报）
  qRevAcc: number;
  qGrossProfitAcc: number;
  qEbitdaAcc: number;
  qNetProfitAcc: number;
  qOcfAcc: number;
  qWpmAcc: number;
  qMonthsAcc: number;
}

export interface FacilityInfraState {
  powerLevel: InfraLevel;
  waterLevel: InfraLevel;
  vibrationLevel: InfraLevel;
  gasEhsLevel: InfraLevel;
  peakPowerMw: number;
  upwTonsPerDay: number;
  waterRecyclePct: number;
  vibrationUmPerSec: number;
  safeDaysStreak: number;
  ehsScore: number;
}

export interface QaState {
  certLevel: CertLevel;
  inspectionLevel: QaInspectionLevel;
  dppm: number;
  lastRmaCost: number;
  mpwEnabled: boolean;
  lastMpwRevenue: number;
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
  initialYield: number;       // 该节点刚解锁流片时的初始良率 (%)
  yieldDifficulty: number;    // 爬坡难度系数 (越大越慢)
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
  turnoverPct: number;
  wipWafers: number;
  cycleTimeDays: number;
  monthlyKMoves: number;
  avgHealthPct: number;
  avgOeePct: number;
  myMarketSharePct: number;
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
  paymentDays: 60 | 90;       // 客户结算账期（Net 60 / Net 90）
  qualMonths: number;         // 新客户导入验证期（月）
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
  qualMonthsLeft: number;     // 剩余验证期（>0 时仅按 50% 验证批交付）
  paymentDays: 60 | 90;
  isLta: boolean;
}

export interface MonthlyPnl {
  revenue: number;
  contractRev: number;
  spotRev: number;
  mpwRev: number;
  penalty: number;
  rmaCost: number;
  inventoryWriteDown: number; // 存货跌价准备（下行周期计提）
  fxImpact: number;           // 汇兑损益（正为汇兑收益，负为损失）
  matCost: number;
  powerMaint: number;
  laborCost: number;
  depreciation: number;
  rdCost: number;
  interest: number;
  cogs: number;               // 营业成本（材料+制造人工+水电维保+折旧+跌价）
  grossProfit: number;        // 毛利
  grossMarginPct: number;     // 毛利率 (%)
  ebitda: number;             // 息税折旧摊销前利润
  totalCost: number;
  netProfit: number;
  operatingCashflow: number;  // 真实经营现金流（受 AR 账期/回款影响！）
  capexPaidThisMonth: number; // 本月支付的设备分期款
  cashflow: number;           // 净现金变动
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
  grossMarginPct: number;
  cash: number;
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
  nodes: Record<NodeId, { unlocked: boolean; researching: number; yieldPct: number }>;
  mix: Record<NodeId, number>;
  yieldPct: number;           // 全厂投片加权综合良率 (%)
  rdLevel: 0 | 1 | 2;
  staff: Record<StaffRoleId, number>;
  ops: FabOpsState;
  finance: CorporateFinanceState;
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
  won: boolean;               // 达成 20k 连续盈利标杆（不强行中止仿真！）
  lost: boolean;              // 资不抵债或严重资金链断裂进入重组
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
