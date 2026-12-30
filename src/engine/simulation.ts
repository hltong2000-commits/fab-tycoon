import {
  BAYS,
  CIM_LEVELS,
  CLEANROOM_BUILD_MONTHS,
  CLEANROOM_STEP_COST,
  CLEANROOM_STEP_WPM,
  DISPATCH_POLICIES,
  FABLESS_CLIENTS,
  FX_RATE,
  GAS_EHS_INFRA,
  KAIZEN_PROJECTS,
  MATERIAL_CONFIGS,
  MAX_CLEANROOM_WPM,
  NODES,
  PM_POLICIES,
  POWER_INFRA,
  QA_CERTIFICATIONS,
  QA_INSPECTIONS,
  RD_LEVELS,
  SALARY_TIERS,
  SHIFT_POLICIES,
  STAFF_ROLES,
  TARGET_WPM,
  VIBRATION_INFRA,
  WATER_INFRA
} from './constants';
import { pickNextEvent, SEMICONDUCTOR_EVENTS } from './events';
import { SCENARIOS, SUBSIDIES } from './scenarios';
import type {
  ActionResult,
  BalanceSheetSnapshot,
  BayId,
  BayOpsMetric,
  CertLevel,
  CimLevel,
  CompetitorSnapshot,
  CorporateFinanceState,
  CovenantStatus,
  CreditRating,
  DefectFocus,
  DispatchPolicy,
  FabCapMetrics,
  FabEvent,
  FabOpsState,
  FabState,
  InfraLevel,
  KaizenId,
  MaterialId,
  NodeEconomics,
  NodeId,
  PmPolicy,
  QaInspectionLevel,
  QuarterlyReport,
  RfqAction,
  SalaryTier,
  ScenarioId,
  ShiftPolicy,
  StaffRoleId,
  SupplierTier,
  ToolSlot,
  YieldPareto
} from './types';

export function cloneState(state: FabState): FabState {
  return structuredClone(state);
}

export function appendLog(state: FabState, msg: string): void {
  const y = Math.floor((state.month - 1) / 12) + 1;
  const m = ((state.month - 1) % 12) + 1;
  state.logs.unshift(`[Y${y} M${m}] ${msg}`);
  if (state.logs.length > 90) state.logs.pop();
}

export function getScenario(state: FabState) {
  return SCENARIOS[state.scenarioId] ?? SCENARIOS.fund;
}

export function getToolEffectiveCost(state: FabState, bayId: BayId, isAlt: boolean): number {
  const bay = BAYS.find(b => b.id === bayId)!;
  if (!isAlt) return bay.newCost;
  const sc = getScenario(state);
  return Number((bay.altCost * sc.altCostMult).toFixed(2));
}

export function isNewToolBanned(state: FabState, bayId: BayId): boolean {
  const sc = getScenario(state);
  return sc.banNewLitho && (bayId === 'litho' || bayId === 'immersion');
}

function buildCompetitors(month: number, cycle: number, myEffectiveWpm: number): {
  competitors: CompetitorSnapshot[];
  mySharePct: number;
} {
  const raw = [
    {
      id: 'tw_giant',
      name: '新竹成熟存储厂 (台系)',
      region: '中国台湾',
      focus: '40–55nm NOR / 利基 DRAM',
      wpm: Math.round(48000 + Math.sin(month * 0.15) * 3500),
      yieldPct: 91.5,
      aspUsd: Math.round(1680 * (1 + cycle * 0.75))
    },
    {
      id: 'kr_niche',
      name: '京畿利基存储代工 (韩系)',
      region: '韩国',
      focus: '20–28nm 利基 DRAM / SLC',
      wpm: Math.round(36000 + Math.cos(month * 0.18) * 3000),
      yieldPct: 89.2,
      aspUsd: Math.round(2240 * (1 + cycle * 1.15))
    },
    {
      id: 'cn_rising',
      name: '长三角新锐 12 寸厂 (本土)',
      region: '中国大陆',
      focus: '28–55nm 激进低价抢单',
      wpm: Math.round(Math.min(34000, 14000 + month * 350)),
      yieldPct: Number(Math.min(87.5, 76 + month * 0.25).toFixed(1)),
      aspUsd: Math.round(1450 * (1 + cycle * 0.85))
    }
  ];

  const totalWpm = Math.max(1, myEffectiveWpm + raw.reduce((s, c) => s + c.wpm, 0));
  const competitors: CompetitorSnapshot[] = raw.map(c => ({
    ...c,
    sharePct: Number(((c.wpm / totalWpm) * 100).toFixed(1))
  }));
  const mySharePct = Number(((myEffectiveWpm / totalWpm) * 100).toFixed(1));
  return { competitors, mySharePct };
}

function createInitialOps(allAlt: boolean): FabOpsState {
  const bayMetrics = {} as Record<BayId, BayOpsMetric>;
  for (const b of BAYS) {
    bayMetrics[b.id] = {
      bayId: b.id,
      oeePct: b.special20nm ? 0 : 84,
      avgHealth: b.special20nm ? 100 : 96,
      wipWafers: b.special20nm ? 0 : 520,
      pmDowntimePct: 5.0,
      unplannedDownPct: 1.5
    };
  }
  const defaultSupplier: SupplierTier = allAlt ? 'domestic' : 'global';
  const { competitors, mySharePct } = buildCompetitors(1, 0, 1500);

  return {
    dispatchPolicy: 'fifo',
    pmPolicy: 'standard',
    shiftPolicy: 'standard',
    defectFocus: 'particle',
    salaryTier: 'market',
    cimLevel: 1,
    autoReplenish: true,
    fatiguePct: 12,
    turnoverPct: 1.2,
    wipWafers: 3100,
    cycleTimeDays: 42.0,
    monthlyKMoves: 680,
    avgHealthPct: 96,
    avgOeePct: 84,
    myMarketSharePct: mySharePct,
    infra: {
      powerLevel: 1,
      waterLevel: 1,
      vibrationLevel: 1,
      gasEhsLevel: 1,
      peakPowerMw: 10.5,
      upwTonsPerDay: 1650,
      waterRecyclePct: 55,
      vibrationUmPerSec: 12.5,
      safeDaysStreak: 30,
      ehsScore: 74
    },
    qa: {
      certLevel: 'consumer',
      inspectionLevel: 'standard',
      dppm: 145,
      lastRmaCost: 0,
      mpwEnabled: false,
      lastMpwRevenue: 0
    },
    kaizenCompleted: {
      litho_recipe: false,
      acid_reclaim: false,
      chamber_season: false,
      oht_routing: false,
      edge_die: false,
      ffu_smart: false
    },
    materials: {
      wafer: { monthsCover: 2.5, priceIndex: 1.0, supplier: defaultSupplier, shortageLastMonth: false },
      resist: { monthsCover: 2.2, priceIndex: 1.0, supplier: defaultSupplier, shortageLastMonth: false },
      slurry: { monthsCover: 2.4, priceIndex: 1.0, supplier: 'domestic', shortageLastMonth: false }
    },
    pareto: {
      overlayLoss: 11.2,
      particleLoss: 12.8,
      driftLoss: 10.4,
      scrapLoss: 5.6,
      lineYieldPct: 94.4,
      dieYieldPct: 63.6
    },
    bayMetrics,
    competitors
  };
}

function createInitialNodeEconomics(): Record<NodeId, NodeEconomics> {
  return {
    n55: {
      nodeId: 'n55',
      yieldPct: NODES.n55.initialYield,
      wafersStarted: 0,
      goodWafers: 0,
      aspUsd: NODES.n55.aspUsd,
      unitCostUsd: 1180,
      grossMarginPct: 12.6
    },
    n28: {
      nodeId: 'n28',
      yieldPct: NODES.n28.initialYield,
      wafersStarted: 0,
      goodWafers: 0,
      aspUsd: NODES.n28.aspUsd,
      unitCostUsd: 2150,
      grossMarginPct: -14.4
    },
    n20: {
      nodeId: 'n20',
      yieldPct: NODES.n20.initialYield,
      wafersStarted: 0,
      goodWafers: 0,
      aspUsd: NODES.n20.aspUsd,
      unitCostUsd: 3420,
      grossMarginPct: -30.5
    }
  };
}

function computeBalanceSheet(state: FabState): BalanceSheetSnapshot {
  const f = state.finance;
  const ar = Number((f.arBucket30 + f.arBucket60 + f.arBucket90).toFixed(2));
  const netFixedAssets = Number(
    Math.max(1.0, state.fabAssetCost + state.equipAssetCost - f.accumulatedDepreciation).toFixed(2)
  );
  const committedCapex = Number(
    f.capexSchedule.reduce((sum, item) => sum + item.amount, 0).toFixed(2)
  );
  const totalAssets = Number((state.cash + ar + f.inventoryValue + netFixedAssets).toFixed(2));
  const totalLiabilities = Number((f.accountsPayable + state.debt).toFixed(2));
  const equity = Number((totalAssets - totalLiabilities).toFixed(2));
  const debtToAssetPct =
    totalAssets > 0 ? Number(Math.min(150, Math.max(0, (totalLiabilities / totalAssets) * 100)).toFixed(1)) : 100;

  return {
    cash: Number(state.cash.toFixed(2)),
    accountsReceivable: ar,
    inventoryValue: Number(f.inventoryValue.toFixed(2)),
    netFixedAssets,
    totalAssets,
    accountsPayable: Number(f.accountsPayable.toFixed(2)),
    debt: Number(state.debt.toFixed(2)),
    committedCapex,
    totalLiabilities,
    equity,
    debtToAssetPct
  };
}

function refreshFinancialSnapshotInPlace(state: FabState): void {
  const f = state.finance;
  f.accountsReceivable = Number((f.arBucket30 + f.arBucket60 + f.arBucket90).toFixed(2));
  f.balanceSheet = computeBalanceSheet(state);
  const bs = f.balanceSheet;
  const debtRatioBreach = state.debt > 0 && bs.debtToAssetPct > 70;
  const cashFloorBreach = state.cash < 5.0;
  const dscrBreach = f.covenants.dscrBreach && state.debt > 0;
  const breachCount = Number(debtRatioBreach) + Number(dscrBreach) + Number(cashFloorBreach);
  f.covenants = {
    ...f.covenants,
    debtRatioBreach,
    dscrBreach,
    cashFloorBreach,
    anyBreach: breachCount > 0,
    effectiveInterestRate: breachCount > 0 ? 0.068 : 0.045,
    creditLineFrozen: breachCount >= 2 || (bs.debtToAssetPct > 78 && state.debt > 0)
  };
}

function createInitialFinance(
  initialCash: number,
  fabAssetCost: number,
  equipAssetCost: number
): CorporateFinanceState {
  const inventoryValue = 0.85;
  const netFixedAssets = Number((fabAssetCost + equipAssetCost).toFixed(2));
  const totalAssets = Number((initialCash + inventoryValue + netFixedAssets).toFixed(2));
  const balanceSheet: BalanceSheetSnapshot = {
    cash: initialCash,
    accountsReceivable: 0,
    inventoryValue,
    netFixedAssets,
    totalAssets,
    accountsPayable: 0,
    debt: 0,
    committedCapex: 0,
    totalLiabilities: 0,
    equity: totalAssets,
    debtToAssetPct: 0
  };
  const covenants: CovenantStatus = {
    debtRatioBreach: false,
    dscrBreach: false,
    cashFloorBreach: false,
    anyBreach: false,
    effectiveInterestRate: 0.045,
    creditLineFrozen: false,
    ebitdaInterestCoverage: 99,
    cashRunwayMonths: 99
  };

  return {
    fxRate: FX_RATE,
    fxHedged: false,
    accountsReceivable: 0,
    arBucket30: 0,
    arBucket60: 0,
    arBucket90: 0,
    arDays: 45,
    accountsPayable: 0,
    inventoryValue,
    accumulatedDepreciation: 0,
    paidInCapital: totalAssets,
    capexSchedule: [],
    creditRating: 'A',
    boardConfidence: 76,
    concentrationPct: 0,
    corporateStage: '一期试产与良率摸索期',
    covenants,
    balanceSheet,
    nodeEconomics: createInitialNodeEconomics(),
    quarterlyReports: [],
    qRevAcc: 0,
    qGrossProfitAcc: 0,
    qEbitdaAcc: 0,
    qNetProfitAcc: 0,
    qOcfAcc: 0,
    qWpmAcc: 0,
    qMonthsAcc: 0
  };
}

export function computeBlendedYield(state: FabState): number {
  const mix = getNormalizedMix(state);
  const blended =
    mix.n55 * state.nodes.n55.yieldPct +
    mix.n28 * state.nodes.n28.yieldPct +
    mix.n20 * state.nodes.n20.yieldPct;
  return Number(Math.min(97.5, Math.max(30.0, blended)).toFixed(1));
}

export function createInitialState(
  scenarioId: ScenarioId = 'fund',
  rng: () => number = Math.random
): FabState {
  const sc = SCENARIOS[scenarioId];
  const slots = {} as Record<BayId, (ToolSlot | null)[]>;
  for (const b of BAYS) {
    slots[b.id] = Array(b.maxSlots).fill(null);
  }
  const allAlt = sc.initialAllAlt;
  slots.litho[0] = { status: 'active', isAlt: allAlt, monthsLeft: 0, health: 96, ageMonths: 2 };
  slots.etch[0] = { status: 'active', isAlt: true, monthsLeft: 0, health: 95, ageMonths: 2 };
  slots.dep[0] = { status: 'active', isAlt: allAlt, monthsLeft: 0, health: 96, ageMonths: 2 };
  slots.metro[0] = { status: 'active', isAlt: true, monthsLeft: 0, health: 96, ageMonths: 2 };
  slots.wet[0] = { status: 'active', isAlt: allAlt, monthsLeft: 0, health: 95, ageMonths: 2 };

  const fabAssetCost = 8.0;
  const equipAssetCost = allAlt ? 12.0 : 16.0;

  const state: FabState = {
    scenarioId,
    month: 1,
    cash: sc.initialCash,
    debt: 0.0,
    reputation: sc.initialReputation,
    equityRoundsLeft: sc.equityRounds,
    cleanroomCap: 5000,
    fabAssetCost,
    equipAssetCost,
    slots,
    stats: allAlt ? { newCount: 0, altCount: 5 } : { newCount: 3, altCount: 2 },
    nodes: {
      n55: { unlocked: true, researching: 0, yieldPct: NODES.n55.initialYield },
      n28: { unlocked: false, researching: 0, yieldPct: NODES.n28.initialYield },
      n20: { unlocked: false, researching: 0, yieldPct: NODES.n20.initialYield }
    },
    mix: { n55: 100, n28: 0, n20: 0 },
    yieldPct: NODES.n55.initialYield,
    rdLevel: 1,
    staff: { pe: 85, mfg: 45, pie: 35, fac: 35 },
    ops: createInitialOps(allAlt),
    finance: createInitialFinance(sc.initialCash, fabAssetCost, equipAssetCost),
    pipeline: [],
    rfqs: [],
    contracts: [],
    claimedSubsidies: {},
    seenEventIds: [],
    pendingEventId: null,
    matCostMult: 1.0,
    tempCapDebuffMonths: 0,
    cycleBoostMonths: 0,
    cycleBoostVal: 0,
    profitStreak: 0,
    won: false,
    lost: false,
    endless: true,
    nextOrderId: 1,
    history: [],
    logs: [
      `[Y1 M1] 启动企业经营剧本【${sc.name}（${sc.difficulty}）】！已启用真实晶圆厂三表核算、AR 账期管理、30/50/20 设备分期付款、银团财务红线与分节点独立良率爬坡。`
    ],
    lastPnl: {
      revenue: 0,
      contractRev: 0,
      spotRev: 0,
      mpwRev: 0,
      penalty: 0,
      rmaCost: 0,
      inventoryWriteDown: 0,
      fxImpact: 0,
      matCost: 0,
      powerMaint: 0,
      laborCost: 0,
      depreciation: 0,
      rdCost: 0,
      interest: 0,
      cogs: 0,
      grossProfit: 0,
      grossMarginPct: 0,
      ebitda: 0,
      totalCost: 0,
      netProfit: 0,
      operatingCashflow: 0,
      capexPaidThisMonth: 0,
      cashflow: 0,
      effectiveWpm: 0,
      rawCap: 2500,
      utilPct: 0
    }
  };
  spawnRfqsInPlace(state, 2, rng);
  return state;
}

export function getCycleFactor(state: FabState): number {
  let base =
    Math.sin((state.month - 2) * ((2 * Math.PI) / 30)) * 0.2 +
    Math.cos(state.month * 0.45) * 0.04;
  if (state.cycleBoostMonths > 0) base += state.cycleBoostVal;
  return base;
}

export function countBayActive(state: FabState, bayId: BayId): number {
  return state.slots[bayId].filter(s => s && s.status === 'active').length;
}

export function getFabCapMetrics(state: FabState): FabCapMetrics {
  const bayCaps = {} as Record<BayId, number>;
  let minBayCap = Infinity;
  let bottleneckId: BayId = 'litho';

  for (const b of BAYS) {
    const cap = countBayActive(state, b.id) * b.capPerUnit;
    bayCaps[b.id] = cap;
    if (!b.special20nm && cap < minBayCap) {
      minBayCap = cap;
      bottleneckId = b.id;
    }
  }
  let installedCap = Math.min(state.cleanroomCap, minBayCap);
  if (state.tempCapDebuffMonths > 0) installedCap = Math.round(installedCap * 0.8);
  return {
    bayCaps,
    rawEquipCap: minBayCap,
    installedCap,
    bottleneckId,
    immersionCap: bayCaps.immersion || 0
  };
}

export function getRecommendedStaff(targetCap: number): Record<StaffRoleId, number> {
  const scale = Math.max(0.25, targetCap / TARGET_WPM);
  const rec = {} as Record<StaffRoleId, number>;
  for (const r of STAFF_ROLES) {
    rec[r.id] = Math.round(r.ratioOf20k * scale);
  }
  return rec;
}

export function getStaffEfficiency(state: FabState, installedCap: number) {
  const rec = getRecommendedStaff(installedCap);
  const ratios = STAFF_ROLES.map(r => Math.min(1.05, state.staff[r.id] / Math.max(1, rec[r.id])));
  const avg = ratios.reduce((a, b) => a + b, 0) / ratios.length;
  return {
    oeeEff: Math.min(1.0, Math.max(0.45, avg)),
    pieRatio: Math.min(1.15, state.staff.pie / Math.max(1, rec.pie)),
    rec
  };
}

export function getYieldCeiling(state: FabState): number {
  const sc = getScenario(state);
  const total = Math.max(1, state.stats.newCount + state.stats.altCount);
  const altRatio = state.stats.altCount / total;
  const cimBonus = CIM_LEVELS[state.ops.cimLevel].yieldCeilingBonus;
  const pmBonus = PM_POLICIES[state.ops.pmPolicy].yieldBonus;
  const waterBonus = WATER_INFRA[state.ops.infra.waterLevel].yieldBonus;
  const vibBonus = VIBRATION_INFRA[state.ops.infra.vibrationLevel].yieldBonus;
  const edgeDieBonus = state.ops.kaizenCompleted.edge_die ? 1.8 : 0;

  const matBonus = (Object.keys(MATERIAL_CONFIGS) as MaterialId[]).reduce(
    (sum, mId) => sum + MATERIAL_CONFIGS[mId].vendors[state.ops.materials[mId].supplier].yieldMod,
    0
  );

  const fatiguePenalty = state.ops.fatiguePct > 55 ? (state.ops.fatiguePct - 55) * 0.12 : 0;
  const healthPenalty = state.ops.avgHealthPct < 78 ? (78 - state.ops.avgHealthPct) * 0.18 : 0;

  const raw =
    93.0 -
    altRatio * 4.5 +
    altRatio * sc.altYieldBonus +
    cimBonus +
    pmBonus +
    waterBonus +
    vibBonus +
    edgeDieBonus +
    matBonus -
    fatiguePenalty -
    healthPenalty;
  return Number(Math.min(97.5, Math.max(70.0, raw)).toFixed(1));
}

export function getNormalizedMix(state: FabState): Record<NodeId, number> {
  const n55 = state.mix.n55;
  const n28 = state.nodes.n28.unlocked ? state.mix.n28 : 0;
  const n20 = state.nodes.n20.unlocked && countBayActive(state, 'immersion') > 0 ? state.mix.n20 : 0;
  const sum = n55 + n28 + n20;
  if (sum <= 0) return { n55: 1, n28: 0, n20: 0 };
  return { n55: n55 / sum, n28: n28 / sum, n20: n20 / sum };
}

export function getLoanLimit(state: FabState): number {
  return Math.round(40 + (state.fabAssetCost + state.equipAssetCost) * 0.6);
}

export function getRaiseSuccessChance(state: FabState): number {
  const cycle = getCycleFactor(state);
  return Math.min(0.92, Math.max(0.18, 0.45 + cycle * 1.1 + (state.reputation - 60) * 0.008));
}

export function getPendingEvent(state: FabState): FabEvent | null {
  if (!state.pendingEventId) return null;
  return SEMICONDUCTOR_EVENTS.find(e => e.id === state.pendingEventId) ?? null;
}

export function getSubsidyReward(state: FabState, baseReward: number): number {
  return Number((baseReward * getScenario(state).subsidyMult).toFixed(1));
}

// ============== CFO 资本运作、汇率套保、保理贴现与银团重组接口 ==============

export function toggleFxHedging(prev: FabState): FabState {
  const next = cloneState(prev);
  next.finance.fxHedged = !next.finance.fxHedged;
  appendLog(
    next,
    next.finance.fxHedged
      ? '【外汇套保开启】签约银行远期结汇锁汇于 7.20（月套保成本 0.15%），隔离汇率波动风险。'
      : '【外汇套保解除】恢复 USD/RMB 即期市场浮动结算，承受汇兑波动敞口。'
  );
  return next;
}

export function factorAccountsReceivable(prev: FabState): { state: FabState; result: ActionResult } {
  const longAr = prev.finance.arBucket60 + prev.finance.arBucket90;
  const totalAr = prev.finance.arBucket30 + longAr;
  if (totalAr < 0.35) {
    return { state: prev, result: { ok: false, message: '当前应收账款余额不足 0.35 亿元，无需保理贴现' } };
  }
  const next = cloneState(prev);
  const f = next.finance;
  // 优先贴现 80% 的 60/90 天长账期应收；若长账期不足 0.4 亿则补充贴现部分 30 天应收
  const targetFactor = Number((longAr >= 0.4 ? longAr * 0.8 : totalAr * 0.75).toFixed(2));
  let rem = targetFactor;
  const take90 = Math.min(f.arBucket90, rem);
  f.arBucket90 = Number((f.arBucket90 - take90).toFixed(2));
  rem = Number((rem - take90).toFixed(2));

  const take60 = Math.min(f.arBucket60, rem);
  f.arBucket60 = Number((f.arBucket60 - take60).toFixed(2));
  rem = Number((rem - take60).toFixed(2));

  const take30 = Math.min(f.arBucket30, rem);
  f.arBucket30 = Number((f.arBucket30 - take30).toFixed(2));

  const actualFactored = Number((take90 + take60 + take30).toFixed(2));
  const fee = Number((actualFactored * 0.022).toFixed(2));
  const cashIn = Number((actualFactored - fee).toFixed(2));

  next.cash = Number((next.cash + cashIn).toFixed(2));
  refreshFinancialSnapshotInPlace(next);
  appendLog(
    next,
    `【AR 保理贴现】将 ${actualFactored.toFixed(2)} 亿应收账款向商业银行无追索权贴现，扣除 2.2% 贴息（-${fee.toFixed(2)}亿）后立刻到账现金 +${cashIn.toFixed(2)} 亿！`
  );
  return { state: next, result: { ok: true, message: `应收保理到账 +${cashIn.toFixed(2)} 亿元` } };
}

export function borrowBankLoan(prev: FabState, amount = 15): { state: FabState; result: ActionResult } {
  if (prev.finance.covenants.creditLineFrozen) {
    return {
      state: prev,
      result: {
        ok: false,
        message: '已触发多条银团财务红线，新增贷款授信被冻结！请优先使用 AR 应收保理、LTA 预收款或股权融资降杠杆。'
      }
    };
  }
  const limit = getLoanLimit(prev);
  if (prev.debt + amount > limit) {
    return { state: prev, result: { ok: false, message: `超出银团抵押授信上限（${limit} 亿元）` } };
  }
  const next = cloneState(prev);
  next.debt = Number((next.debt + amount).toFixed(2));
  next.cash = Number((next.cash + amount).toFixed(2));
  refreshFinancialSnapshotInPlace(next);
  const ratePct = (next.finance.covenants.effectiveInterestRate * 100).toFixed(1);
  appendLog(next, `【银团提款】新增设备抵押贷款 +${amount} 亿元（当前年利率 ${ratePct}%）。`);
  return { state: next, result: { ok: true, message: `提款 +${amount} 亿元` } };
}

export function repayBankLoan(prev: FabState, amount = 15): { state: FabState; result: ActionResult } {
  const repay = Number(Math.min(amount, prev.debt).toFixed(2));
  if (repay <= 0) {
    return { state: prev, result: { ok: false, message: '当前无银团负债需要偿还' } };
  }
  if (prev.cash < repay) {
    return { state: prev, result: { ok: false, message: `现金不足 ${repay} 亿元` } };
  }
  const next = cloneState(prev);
  next.debt = Number((next.debt - repay).toFixed(2));
  next.cash = Number((next.cash - repay).toFixed(2));
  next.finance.boardConfidence = Math.min(100, next.finance.boardConfidence + 2);
  refreshFinancialSnapshotInPlace(next);
  appendLog(next, `【提前还贷】归还银团贷款本金 ${repay} 亿元，降低资产负债率与利息支出。`);
  return { state: next, result: { ok: true, message: `已还贷 ${repay} 亿元` } };
}

export function raiseEquityRound(prev: FabState): { state: FabState; result: ActionResult } {
  if (prev.equityRoundsLeft <= 0) {
    return { state: prev, result: { ok: false, message: '产业基金股权增资额度已用尽' } };
  }
  const next = cloneState(prev);
  next.equityRoundsLeft -= 1;
  next.cash = Number((next.cash + 25).toFixed(2));
  next.finance.paidInCapital = Number((next.finance.paidInCapital + 25).toFixed(2));
  next.finance.boardConfidence = Math.min(100, next.finance.boardConfidence + 6);
  refreshFinancialSnapshotInPlace(next);
  appendLog(next, '【产业基金增资】完成新一轮 25.0 亿元战略股权融资，资本充足率大幅改善！');
  return { state: next, result: { ok: true, message: '股权融资 +25.0 亿元' } };
}

export function applyDebtRestructuring(prev: FabState): { state: FabState; result: ActionResult } {
  if (!prev.lost && prev.cash >= -3.0) {
    return { state: prev, result: { ok: false, message: '当前尚未触发破产重整危机线' } };
  }
  const next = cloneState(prev);
  const bridge = Number(Math.max(16, 12 - next.cash).toFixed(2));
  next.cash = Number((next.cash + bridge).toFixed(2));
  next.debt = Number((next.debt + bridge * 1.15).toFixed(2));
  next.lost = false;
  next.reputation = Math.max(20, next.reputation - 10);
  next.finance.boardConfidence = 32;
  // 推迟最近到期的部分设备分期款 2 个月
  next.finance.capexSchedule.forEach(item => {
    item.monthsUntilDue += 2;
  });
  refreshFinancialSnapshotInPlace(next);
  appendLog(
    next,
    `【银团债务重组落地】牵头行与地方产投签署展期纾困协议，注入过桥流动资金 +${bridge} 亿元（计提重组附加债，设备尾款展期 2 月），公司继续留场整改经营！`
  );
  return { state: next, result: { ok: true, message: '债务重组完成，已恢复经营' } };
}

// ============== 精细化运营、厂务、品保与 Kaizen 专案操作接口 ==============

export function setDispatchPolicy(prev: FabState, policy: DispatchPolicy): FabState {
  const next = cloneState(prev);
  next.ops.dispatchPolicy = policy;
  appendLog(next, `切换产线派工策略为【${DISPATCH_POLICIES[policy].name}】。`);
  return next;
}

export function setPmPolicy(prev: FabState, policy: PmPolicy): FabState {
  const next = cloneState(prev);
  next.ops.pmPolicy = policy;
  appendLog(next, `调整机台维护策略为【${PM_POLICIES[policy].name}】。`);
  return next;
}

export function setShiftPolicy(prev: FabState, policy: ShiftPolicy): FabState {
  const next = cloneState(prev);
  next.ops.shiftPolicy = policy;
  appendLog(next, `调整制造部排班为【${SHIFT_POLICIES[policy].name}】。`);
  return next;
}

export function setSalaryTier(prev: FabState, tier: SalaryTier): FabState {
  const next = cloneState(prev);
  next.ops.salaryTier = tier;
  appendLog(next, `调整工程师薪酬体系为【${SALARY_TIERS[tier].name}】。`);
  return next;
}

export function setDefectFocus(prev: FabState, focus: DefectFocus): FabState {
  const next = cloneState(prev);
  next.ops.defectFocus = focus;
  return next;
}

export function setAutoReplenish(prev: FabState, enabled: boolean): FabState {
  const next = cloneState(prev);
  next.ops.autoReplenish = enabled;
  return next;
}

export function setMpwEnabled(prev: FabState, enabled: boolean): FabState {
  const next = cloneState(prev);
  next.ops.qa.mpwEnabled = enabled;
  appendLog(
    next,
    enabled
      ? '【MPW 班车开放】每月面向中小 Fabless 开放拼片流片（现结 NRE，不占 AR 账期）并孵化客户。'
      : '暂停 MPW 多项目拼片班车，释放全部光刻机时给量产单。'
  );
  return next;
}

export function setQaInspection(prev: FabState, level: QaInspectionLevel): FabState {
  const next = cloneState(prev);
  next.ops.qa.inspectionLevel = level;
  appendLog(next, `调整品保测试力度为【${QA_INSPECTIONS[level].name}】。`);
  return next;
}

export function upgradeQaCertification(prev: FabState): { state: FabState; result: ActionResult } {
  const cur = prev.ops.qa.certLevel;
  if (cur === 'automotive') {
    return { state: prev, result: { ok: false, message: '已获得最高级车规 IATF 16949 认证' } };
  }
  const nextCert: CertLevel = cur === 'consumer' ? 'industrial' : 'automotive';
  const cfg = QA_CERTIFICATIONS[nextCert];
  if (prev.yieldPct < cfg.minYieldReq) {
    return { state: prev, result: { ok: false, message: `通过「${cfg.name}」审核要求综合良率 ≥ ${cfg.minYieldReq}%` } };
  }
  if (prev.cash < cfg.cost) {
    return { state: prev, result: { ok: false, message: `认证审核与可靠性试验需要 ${cfg.cost} 亿元` } };
  }
  const next = cloneState(prev);
  next.cash = Number((next.cash - cfg.cost).toFixed(2));
  next.ops.qa.certLevel = nextCert;
  next.reputation = Math.min(100, next.reputation + cfg.repReward);
  refreshFinancialSnapshotInPlace(next);
  appendLog(
    next,
    `【体系认证通过】成功获颁「${cfg.name}」（-${cfg.cost}亿，口碑 +${cfg.repReward}，溢价 +${Math.round((cfg.aspBonusMult - 1) * 100)}%）！`
  );
  return { state: next, result: { ok: true, message: `通过 ${cfg.name}` } };
}

export function startKaizenProject(prev: FabState, kaizenId: KaizenId): { state: FabState; result: ActionResult } {
  const proj = KAIZEN_PROJECTS.find(k => k.id === kaizenId);
  if (!proj) return { state: prev, result: { ok: false, message: '专案不存在' } };
  if (prev.ops.kaizenCompleted[kaizenId]) {
    return { state: prev, result: { ok: false, message: '该改善专案已完工生效' } };
  }
  if (prev.pipeline.some(p => p.type === 'kaizen' && p.key === kaizenId)) {
    return { state: prev, result: { ok: false, message: '该专案正在实施中' } };
  }
  if (prev.cash < proj.cost) {
    return { state: prev, result: { ok: false, message: `立项资金不足 ${proj.cost} 亿元` } };
  }
  const next = cloneState(prev);
  next.cash = Number((next.cash - proj.cost).toFixed(2));
  next.pipeline.push({ type: 'kaizen', key: kaizenId, name: proj.name, monthsLeft: proj.months });
  refreshFinancialSnapshotInPlace(next);
  appendLog(next, `【Kaizen 立项】启动持续改善专案「${proj.name}」（-${proj.cost}亿，${proj.months}个月生效）。`);
  return { state: next, result: { ok: true, message: `已立项：${proj.name}` } };
}

export function setMaterialSupplier(prev: FabState, matId: MaterialId, tier: SupplierTier): FabState {
  const next = cloneState(prev);
  next.ops.materials[matId].supplier = tier;
  const cfg = MATERIAL_CONFIGS[matId];
  appendLog(next, `【供应商切换】${cfg.name} 切换至 ${cfg.vendors[tier].label}（${cfg.vendors[tier].companies}）。`);
  return next;
}

export function estimateMonthlyMaterialBill(state: FabState, matId: MaterialId): number {
  const { installedCap } = getFabCapMetrics(state);
  const mix = getNormalizedMix(state);
  const avgMatPerW =
    mix.n55 * NODES.n55.matCostPerW + mix.n28 * NODES.n28.matCostPerW + mix.n20 * NODES.n20.matCostPerW;
  const cfg = MATERIAL_CONFIGS[matId];
  const stock = state.ops.materials[matId];
  const vendorMult = cfg.vendors[stock.supplier].priceMult;
  return Math.max(
    0.05,
    Number((installedCap * avgMatPerW * cfg.unitShare * stock.priceIndex * vendorMult * state.matCostMult).toFixed(2))
  );
}

export function stockpileMaterial(
  prev: FabState,
  matId: MaterialId,
  addMonths = 2.0
): { state: FabState; result: ActionResult } {
  const stock = prev.ops.materials[matId];
  if (stock.monthsCover >= 5.8) {
    return { state: prev, result: { ok: false, message: '仓库已达 6 个月上限' } };
  }
  const actualAdd = Number(Math.min(addMonths, 6.0 - stock.monthsCover).toFixed(2));
  const unitMonthCost = estimateMonthlyMaterialBill(prev, matId);
  const totalCost = Number((unitMonthCost * actualAdd).toFixed(2));
  if (prev.cash < totalCost) {
    return { state: prev, result: { ok: false, message: `囤货需要现金 ${totalCost} 亿元` } };
  }
  const next = cloneState(prev);
  next.cash = Number((next.cash - totalCost).toFixed(2));
  next.ops.materials[matId].monthsCover = Number((next.ops.materials[matId].monthsCover + actualAdd).toFixed(2));
  next.finance.inventoryValue = Number((next.finance.inventoryValue + totalCost * 0.85).toFixed(2));
  refreshFinancialSnapshotInPlace(next);
  appendLog(
    next,
    `【战略备料】采购 ${MATERIAL_CONFIGS[matId].name} +${actualAdd} 月库存（-${totalCost}亿，价指 ${stock.priceIndex.toFixed(2)}）。`
  );
  return { state: next, result: { ok: true, message: `已入库 +${actualAdd} 个月` } };
}

export function overhaulSlot(
  prev: FabState,
  bayId: BayId,
  slotIndex: number
): { state: FabState; result: ActionResult } {
  const slot = prev.slots[bayId][slotIndex];
  if (!slot || slot.status !== 'active') {
    return { state: prev, result: { ok: false, message: '仅运行中机台可执行大修' } };
  }
  if (slot.health >= 95) {
    return { state: prev, result: { ok: false, message: '该机台健康度极佳，无需大修' } };
  }
  const cost = 0.22;
  if (prev.cash < cost) {
    return { state: prev, result: { ok: false, message: `大修需要 ${cost} 亿元备件费` } };
  }
  const next = cloneState(prev);
  next.cash = Number((next.cash - cost).toFixed(2));
  next.slots[bayId][slotIndex]!.health = 100;
  refreshFinancialSnapshotInPlace(next);
  const bay = BAYS.find(b => b.id === bayId)!;
  appendLog(next, `【机台大修】${bay.short} #${slotIndex + 1} 完成翻新校准（-${cost}亿），健康度恢复 100%。`);
  return { state: next, result: { ok: true, message: '健康度已恢复 100%' } };
}

export function overhaulAgingTools(prev: FabState, threshold = 78): { state: FabState; result: ActionResult } {
  const next = cloneState(prev);
  let count = 0;
  let totalCost = 0;
  for (const b of BAYS) {
    for (const slot of next.slots[b.id]) {
      if (slot && slot.status === 'active' && slot.health < threshold) {
        if (next.cash - totalCost >= 0.22) {
          slot.health = 100;
          totalCost = Number((totalCost + 0.22).toFixed(2));
          count += 1;
        }
      }
    }
  }
  if (count === 0) {
    return { state: prev, result: { ok: false, message: `当前无健康度低于 ${threshold}% 的机台（或现金不足）` } };
  }
  next.cash = Number((next.cash - totalCost).toFixed(2));
  refreshFinancialSnapshotInPlace(next);
  appendLog(next, `【批量大修】完成 ${count} 台老化机台翻新（-${totalCost}亿），健康度恢复至 100%。`);
  return { state: next, result: { ok: true, message: `已大修 ${count} 台机台 (-${totalCost}亿)` } };
}

export function upgradeCim(prev: FabState): { state: FabState; result: ActionResult } {
  if (prev.ops.cimLevel >= 3) {
    return { state: prev, result: { ok: false, message: 'CIM 系统已达最高级 L3' } };
  }
  const nextLevel = (prev.ops.cimLevel + 1) as CimLevel;
  const cost = CIM_LEVELS[nextLevel].upgradeCost;
  if (prev.cash < cost) {
    return { state: prev, result: { ok: false, message: `升级需要 ${cost} 亿元` } };
  }
  const next = cloneState(prev);
  next.cash = Number((next.cash - cost).toFixed(2));
  next.equipAssetCost = Number((next.equipAssetCost + cost).toFixed(2));
  next.ops.cimLevel = nextLevel;
  refreshFinancialSnapshotInPlace(next);
  appendLog(next, `【CIM 升级】全厂上线 ${CIM_LEVELS[nextLevel].name}（-${cost}亿）！`);
  return { state: next, result: { ok: true, message: `已升级至 ${CIM_LEVELS[nextLevel].name}` } };
}

export function upgradeFacilityInfra(
  prev: FabState,
  kind: 'power' | 'water' | 'vibration' | 'gas_ehs'
): { state: FabState; result: ActionResult } {
  const curLevel =
    kind === 'power'
      ? prev.ops.infra.powerLevel
      : kind === 'water'
        ? prev.ops.infra.waterLevel
        : kind === 'vibration'
          ? prev.ops.infra.vibrationLevel
          : prev.ops.infra.gasEhsLevel;

  if (curLevel >= 3) {
    return { state: prev, result: { ok: false, message: '该项厂务基建已达顶级 L3' } };
  }
  const nextLevel = (curLevel + 1) as InfraLevel;
  const table =
    kind === 'power'
      ? POWER_INFRA
      : kind === 'water'
        ? WATER_INFRA
        : kind === 'vibration'
          ? VIBRATION_INFRA
          : GAS_EHS_INFRA;
  const cfg = table[nextLevel];
  if (prev.cash < cfg.upgradeCost) {
    return { state: prev, result: { ok: false, message: `基建升级需要 ${cfg.upgradeCost} 亿元` } };
  }

  const next = cloneState(prev);
  next.cash = Number((next.cash - cfg.upgradeCost).toFixed(2));
  next.fabAssetCost = Number((next.fabAssetCost + cfg.upgradeCost).toFixed(2));

  if (kind === 'power') {
    next.ops.infra.powerLevel = nextLevel;
    if (nextLevel === 3) next.reputation = Math.min(100, next.reputation + 5);
  } else if (kind === 'water') {
    next.ops.infra.waterLevel = nextLevel;
    next.ops.infra.waterRecyclePct = WATER_INFRA[nextLevel].recyclePct;
    if (nextLevel === 3) next.reputation = Math.min(100, next.reputation + 5);
  } else if (kind === 'vibration') {
    next.ops.infra.vibrationLevel = nextLevel;
    next.ops.infra.vibrationUmPerSec = VIBRATION_INFRA[nextLevel].umPerSec;
  } else {
    next.ops.infra.gasEhsLevel = nextLevel;
    next.ops.infra.ehsScore = GAS_EHS_INFRA[nextLevel].ehsBonus;
    if (nextLevel === 3) next.reputation = Math.min(100, next.reputation + 6);
  }

  refreshFinancialSnapshotInPlace(next);
  appendLog(next, `【厂务基建升级】投建「${cfg.name}」（-${cfg.upgradeCost}亿）！`);
  return { state: next, result: { ok: true, message: `已升级：${cfg.name}` } };
}

export function claimSubsidy(prev: FabState, subsidyId: string): { state: FabState; result: ActionResult } {
  const sub = SUBSIDIES.find(s => s.id === subsidyId);
  if (!sub) return { state: prev, result: { ok: false, message: '补贴项不存在' } };
  if (prev.claimedSubsidies[subsidyId]) return { state: prev, result: { ok: false, message: '已申领过该补贴' } };
  if (!sub.check(prev)) return { state: prev, result: { ok: false, message: '尚未满足申领条件' } };

  const state = cloneState(prev);
  const reward = getSubsidyReward(state, sub.baseReward);
  state.claimedSubsidies[subsidyId] = true;
  state.cash = Number((state.cash + reward).toFixed(2));
  refreshFinancialSnapshotInPlace(state);
  appendLog(state, `【补贴到账】申领「${sub.title}」，现金 +${reward} 亿元！`);
  return { state, result: { ok: true, message: `补贴到账 +${reward} 亿元` } };
}

export function resolvePendingEvent(
  prev: FabState,
  optionIndex: number
): { state: FabState; result: ActionResult } {
  const ev = getPendingEvent(prev);
  if (!ev) return { state: prev, result: { ok: false, message: '当前无待处理事件' } };
  const opt = ev.options[optionIndex];
  if (!opt) return { state: prev, result: { ok: false, message: '无效决策选项' } };

  const state = cloneState(prev);
  const beforeYield = state.yieldPct;
  const beforeNodes = {
    n55: state.nodes.n55.yieldPct,
    n28: state.nodes.n28.yieldPct,
    n20: state.nodes.n20.yieldPct
  };

  opt.apply(state);

  // 兼容直接改写 state.yieldPct 的事件：将良率增量同步至已解锁各工艺节点
  const nodesTouched =
    state.nodes.n55.yieldPct !== beforeNodes.n55 ||
    state.nodes.n28.yieldPct !== beforeNodes.n28 ||
    state.nodes.n20.yieldPct !== beforeNodes.n20;
  if (!nodesTouched && state.yieldPct !== beforeYield) {
    const delta = state.yieldPct - beforeYield;
    for (const nk of ['n55', 'n28', 'n20'] as NodeId[]) {
      if (state.nodes[nk].unlocked) {
        state.nodes[nk].yieldPct = Number(Math.min(97.5, Math.max(30, state.nodes[nk].yieldPct + delta)).toFixed(1));
      }
    }
  }
  state.yieldPct = computeBlendedYield(state);
  refreshFinancialSnapshotInPlace(state);
  state.pendingEventId = null;
  return { state, result: { ok: true } };
}

export function spawnRfqsInPlace(state: FabState, count = 1, rng: () => number = Math.random): void {
  const unlockedNodes = (Object.keys(state.nodes) as NodeId[]).filter(k => state.nodes[k].unlocked);
  const { installedCap } = getFabCapMetrics(state);
  const cycle = getCycleFactor(state);
  const certBonus = QA_CERTIFICATIONS[state.ops.qa.certLevel].aspBonusMult;

  for (let i = 0; i < count; i++) {
    if (state.rfqs.length >= 5) break;
    const client = FABLESS_CLIENTS[Math.floor(rng() * FABLESS_CLIENTS.length)];
    const validNodes = client.preferred.filter(n => unlockedNodes.includes(n));
    const pool = validNodes.length > 0 ? validNodes : unlockedNodes;
    const nodeKey = pool[Math.floor(rng() * pool.length)];
    const nd = NODES[nodeKey];

    const scale = Math.max(1, Math.round(installedCap / 3000));
    const wpm = Math.min(8000, (Math.floor(rng() * 3) + 1) * 1000 + Math.min(3000, scale * 500));
    const marketPrice = nd.aspUsd * (1 + cycle * nd.cycleBeta) * certBonus;
    const offerUsd = Math.round(marketPrice * client.priceBias * (0.97 + rng() * 0.08));
    const months = [4, 6, 8][Math.floor(rng() * 3)];

    // 真实客户结算账期（头部/车规/大单多为 Net 90，中小/消费级为 Net 60）
    const isTier1 = client.tier.includes('车规') || client.tier.includes('头部') || wpm >= 4500;
    const paymentDays: 60 | 90 = isTier1 ? 90 : 60;

    // 客户产线导入验证期（NPI Qualification）
    const alreadyQualified = state.contracts.some(c => c.clientName === client.name && c.nodeKey === nodeKey);
    const qualMonths = alreadyQualified
      ? 0
      : nodeKey === 'n20' || client.tier.includes('车规')
        ? 2
        : nodeKey === 'n28'
          ? 1
          : 0;

    state.rfqs.push({
      id: state.nextOrderId++,
      clientName: client.name,
      clientTier: client.tier,
      nodeKey,
      wpm,
      offerUsd,
      minYield: Math.min(85, Math.max(58, nodeKey === 'n20' ? client.minYield - 4 : client.minYield)),
      months,
      paymentDays,
      qualMonths,
      expiresIn: 2
    });
  }
}

export function buyIntoSlot(
  prev: FabState,
  bayId: BayId,
  slotIndex: number,
  isAlt: boolean
): { state: FabState; result: ActionResult } {
  const state = cloneState(prev);
  const bay = BAYS.find(b => b.id === bayId);
  if (!bay) return { state: prev, result: { ok: false, message: '无效工段' } };
  if (slotIndex < 0 || slotIndex >= bay.maxSlots) return { state: prev, result: { ok: false, message: '槽位越界' } };

  if (!isAlt && isNewToolBanned(state, bayId)) {
    return { state: prev, result: { ok: false, message: '受出口管制限制，本剧本禁止采购全新一线光刻机！请改用国产/翻新方案。' } };
  }

  const unlockedLimit = Math.min(10, Math.floor(state.cleanroomCap / 2500));
  if (!bay.special20nm && slotIndex >= unlockedLimit) {
    return { state: prev, result: { ok: false, message: '请先扩建洁净室以解锁该区域槽位' } };
  }
  if (state.slots[bayId][slotIndex] !== null) {
    return { state: prev, result: { ok: false, message: '该槽位已有设备' } };
  }

  // 真实半导体设备 30% 下单首付 / 50% Move-in 搬入 / 20% FAC 验收分期付款
  const totalCost = getToolEffectiveCost(state, bayId, isAlt);
  const upfront = Number((totalCost * 0.30).toFixed(2));
  const moveInAmt = Number((totalCost * 0.50).toFixed(2));
  const facAmt = Number((totalCost - upfront - moveInAmt).toFixed(2));

  if (state.cash < upfront) {
    return {
      state: prev,
      result: { ok: false, message: `签约 30% 首付需现金 ${upfront} 亿元（设备总价 ${totalCost} 亿）` }
    };
  }

  state.cash = Number((state.cash - upfront).toFixed(2));
  state.equipAssetCost = Number((state.equipAssetCost + upfront).toFixed(2));
  if (isAlt) state.stats.altCount += 1;
  else state.stats.newCount += 1;

  state.finance.capexSchedule.push(
    {
      id: state.nextOrderId++,
      label: `${bay.short} #${slotIndex + 1} Move-in (50%)`,
      amount: moveInAmt,
      monthsUntilDue: Math.max(1, bay.lead - 1),
      stage: 'move_in'
    },
    {
      id: state.nextOrderId++,
      label: `${bay.short} #${slotIndex + 1} FAC 验收尾款 (20%)`,
      amount: facAmt,
      monthsUntilDue: bay.lead,
      stage: 'fac'
    }
  );

  state.slots[bayId][slotIndex] = {
    status: 'building',
    isAlt,
    monthsLeft: bay.lead,
    health: isAlt ? 94 : 100,
    ageMonths: 0
  };
  refreshFinancialSnapshotInPlace(state);
  const vendor = isAlt ? bay.altVendor : bay.newVendor;
  appendLog(
    state,
    `【设备签约】${bay.short} #${slotIndex + 1}（${vendor}，总价 ${totalCost}亿）：首付 30%(-${upfront}亿)，Move-in 50%(${moveInAmt}亿)/FAC 20%(${facAmt}亿) 分期支付，交期 ${bay.lead} 月。`
  );
  return { state, result: { ok: true } };
}

export function expandCleanroom(prev: FabState): { state: FabState; result: ActionResult } {
  const state = cloneState(prev);
  if (state.cleanroomCap >= MAX_CLEANROOM_WPM) {
    return { state: prev, result: { ok: false, message: '洁净室已达 25k 上限' } };
  }
  if (state.pipeline.some(p => p.type === 'cleanroom')) {
    return { state: prev, result: { ok: false, message: '洁净室正在施工中' } };
  }
  if (state.cash < CLEANROOM_STEP_COST) {
    return { state: prev, result: { ok: false, message: `现金不足 ${CLEANROOM_STEP_COST} 亿元` } };
  }
  state.cash = Number((state.cash - CLEANROOM_STEP_COST).toFixed(2));
  state.fabAssetCost += CLEANROOM_STEP_COST;
  state.pipeline.push({
    type: 'cleanroom',
    key: 'cr',
    name: `洁净室扩建 (+${CLEANROOM_STEP_WPM} WPM)`,
    monthsLeft: CLEANROOM_BUILD_MONTHS
  });
  refreshFinancialSnapshotInPlace(state);
  appendLog(state, `启动 +${CLEANROOM_STEP_WPM} WPM 洁净室土建与 MEP 扩建（-${CLEANROOM_STEP_COST}亿，${CLEANROOM_BUILD_MONTHS}月完工）。`);
  return { state, result: { ok: true } };
}

export function startNodeResearch(prev: FabState, nodeId: NodeId): { state: FabState; result: ActionResult } {
  const state = cloneState(prev);
  const nd = NODES[nodeId];
  if (state.nodes[nodeId].unlocked || state.nodes[nodeId].researching > 0) {
    return { state: prev, result: { ok: false, message: '节点已解锁或研发中' } };
  }
  if (state.cash < nd.rdCost) {
    return { state: prev, result: { ok: false, message: `研发资金不足 ${nd.rdCost} 亿元` } };
  }
  state.cash = Number((state.cash - nd.rdCost).toFixed(2));
  state.nodes[nodeId].researching = nd.rdMonths;
  state.pipeline.push({ type: 'node', key: nodeId, name: nd.name, monthsLeft: nd.rdMonths });
  refreshFinancialSnapshotInPlace(state);
  appendLog(
    state,
    `立项研发 ${nd.name} 工艺平台（-${nd.rdCost}亿，${nd.rdMonths}个月流片验证；初始工程良率 ${nd.initialYield}%）。`
  );
  return { state, result: { ok: true } };
}

export function negotiateRfq(
  prev: FabState,
  rfqId: number,
  action: RfqAction,
  rng: () => number = Math.random
): { state: FabState; result: ActionResult } {
  const state = cloneState(prev);
  const idx = state.rfqs.findIndex(r => r.id === rfqId);
  if (idx === -1) return { state: prev, result: { ok: false, message: '询盘不存在或已过期' } };
  const rfq = state.rfqs[idx];

  if (action === 'reject') {
    state.rfqs.splice(idx, 1);
    appendLog(state, `婉拒了 ${rfq.clientName} 的询盘。`);
    return { state, result: { ok: true } };
  }

  if (action === 'accept') {
    state.contracts.push({
      id: rfq.id,
      clientName: rfq.clientName,
      nodeKey: rfq.nodeKey,
      wpm: rfq.wpm,
      priceUsd: rfq.offerUsd,
      minYield: rfq.minYield,
      monthsLeft: rfq.months,
      qualMonthsLeft: rfq.qualMonths,
      paymentDays: rfq.paymentDays,
      isLta: false
    });
    state.rfqs.splice(idx, 1);
    appendLog(
      state,
      `【签约】${rfq.clientName} · ${rfq.wpm.toLocaleString()} WPM · $${rfq.offerUsd}/片（Net ${rfq.paymentDays}${rfq.qualMonths > 0 ? `，导入验证 ${rfq.qualMonths} 月` : ''}）。`
    );
    return { state, result: { ok: true } };
  }

  if (action === 'lta') {
    const ltaPrice = Math.round(rfq.offerUsd * 0.94);
    const deposit = Number(
      Math.min(2.8, (rfq.wpm * ltaPrice * 12 * 0.08 * state.finance.fxRate) / 1e8).toFixed(2)
    );
    state.cash = Number((state.cash + deposit).toFixed(2));
    state.contracts.push({
      id: rfq.id,
      clientName: rfq.clientName,
      nodeKey: rfq.nodeKey,
      wpm: rfq.wpm,
      priceUsd: ltaPrice,
      minYield: rfq.minYield,
      monthsLeft: 12,
      qualMonthsLeft: rfq.qualMonths,
      paymentDays: rfq.paymentDays,
      isLta: true
    });
    state.rfqs.splice(idx, 1);
    state.reputation = Math.min(100, state.reputation + 2);
    refreshFinancialSnapshotInPlace(state);
    appendLog(
      state,
      `【签下 12 月 LTA】${rfq.clientName} 锁价 $${ltaPrice}/片（Net ${rfq.paymentDays}），客户预付产能定金 +${deposit} 亿，口碑 +2。`
    );
    return { state, result: { ok: true, message: `LTA 签约并到账产能定金 +${deposit} 亿` } };
  }

  const chance = getRaiseSuccessChance(state);
  if (rng() < chance) {
    const newPrice = Math.round(rfq.offerUsd * 1.1);
    state.contracts.push({
      id: rfq.id,
      clientName: rfq.clientName,
      nodeKey: rfq.nodeKey,
      wpm: rfq.wpm,
      priceUsd: newPrice,
      minYield: rfq.minYield,
      monthsLeft: rfq.months,
      qualMonthsLeft: rfq.qualMonths,
      paymentDays: rfq.paymentDays,
      isLta: false
    });
    state.rfqs.splice(idx, 1);
    appendLog(state, `【谈判大胜】涨价 +10% 成功，与 ${rfq.clientName} 以 $${newPrice}/片签约（Net ${rfq.paymentDays}）！`);
    return { state, result: { ok: true, message: '涨价成功' } };
  } else {
    state.rfqs.splice(idx, 1);
    state.reputation = Math.max(15, state.reputation - 2);
    appendLog(state, `【谈判破裂】${rfq.clientName} 拒绝涨价转单（口碑 -2）。`);
    return { state, result: { ok: true, message: '谈判破裂' } };
  }
}

export function getEndingGrade(state: FabState): { grade: 'S' | 'A' | 'B' | 'F'; title: string } {
  if (state.lost) return { grade: 'F', title: '流动性危机 · 进入银团重组评估' };
  const bs = state.finance.balanceSheet;
  const score =
    (state.finance.creditRating === 'AA' ? 35 : state.finance.creditRating === 'A' ? 28 : 18) +
    (state.cash >= 25 ? 25 : state.cash >= 10 ? 18 : 10) +
    (bs.debtToAssetPct <= 45 ? 20 : bs.debtToAssetPct <= 65 ? 12 : 5) +
    Math.round(state.reputation * 0.2);

  if (score >= 78) return { grade: 'S', title: '世界级存储代工标杆 · 现金牛梯队' };
  if (score >= 60) return { grade: 'A', title: '稳健经营标杆 · 跨越折旧悬崖' };
  return { grade: 'B', title: '韧性成长 · 持续优化资本结构' };
}

function computeYieldPareto(state: FabState, oeeEff: number): YieldPareto {
  const totalLoss = Math.max(2.0, 100 - state.yieldPct);
  const cim = CIM_LEVELS[state.ops.cimLevel];
  const water = WATER_INFRA[state.ops.infra.waterLevel];
  const vib = VIBRATION_INFRA[state.ops.infra.vibrationLevel];

  let wOverlay = 1.0 * vib.overlayMult * (state.nodes.n20.unlocked ? 1.25 : 0.9);
  let wParticle = 1.0 * water.particleMult * (1 + Math.max(0, 90 - state.ops.avgHealthPct) * 0.035);
  let wDrift = 0.95 * (state.ops.cimLevel === 1 ? 1.15 : state.ops.cimLevel === 2 ? 0.82 : 0.6);
  let wScrap = 0.55 * cim.scrapMult * (1 + Math.max(0, state.ops.fatiguePct - 35) * 0.025 + Math.max(0, 1 - oeeEff) * 1.4);

  if (state.ops.defectFocus === 'overlay') wOverlay *= 0.82;
  else if (state.ops.defectFocus === 'particle') wParticle *= 0.82;
  else if (state.ops.defectFocus === 'drift') wDrift *= 0.82;
  else if (state.ops.defectFocus === 'scrap') wScrap *= 0.82;

  const sumW = wOverlay + wParticle + wDrift + wScrap;
  const overlayLoss = Number(((totalLoss * wOverlay) / sumW).toFixed(1));
  const particleLoss = Number(((totalLoss * wParticle) / sumW).toFixed(1));
  const driftLoss = Number(((totalLoss * wDrift) / sumW).toFixed(1));
  const scrapLoss = Number(Math.max(0.5, totalLoss - overlayLoss - particleLoss - driftLoss).toFixed(1));
  const lineYieldPct = Number(Math.max(70, 100 - scrapLoss).toFixed(1));
  const dieYieldPct = Number(Math.min(99.5, (state.yieldPct / lineYieldPct) * 100).toFixed(1));

  return { overlayLoss, particleLoss, driftLoss, scrapLoss, lineYieldPct, dieYieldPct };
}

function determineCorporateStage(state: FabState, effectiveWpm: number): string {
  if (state.lost) return '银团重整与流动性纾困期';
  if (effectiveWpm >= TARGET_WPM && state.lastPnl.netProfit > 0 && state.finance.creditRating !== 'BB' && state.finance.creditRating !== 'B' && state.finance.creditRating !== 'CCC') {
    return '20k 规模稳态盈利与二期筹划期';
  }
  if (state.nodes.n20.unlocked && state.nodes.n20.yieldPct < 72) {
    return '20nm 先进节点良率爬坡阵痛期';
  }
  if (effectiveWpm >= 10000) {
    return '中大型产能爬坡与折旧攻坚期';
  }
  if (state.cleanroomCap >= 10000) {
    return '一期扩产与客户导入验证期';
  }
  return '一期试产与良率摸索期';
}

function generateBoardNote(
  qGrossMargin: number,
  qNetProfit: number,
  qOcf: number,
  state: FabState,
  cycle: number
): string {
  if (state.finance.covenants.creditLineFrozen) {
    return '【红色警报】触发多条银团财务红线，新增授信已冻结！董事会要求立即暂停扩产、通过 AR 保理贴现或增资修复资产负债率。';
  }
  if (state.finance.covenants.anyBreach) {
    return '【风控预警】本季触发银团契约罚息条款（利率上浮至 6.8%），建议严控设备分期节奏并加速高毛利产品回款。';
  }
  if (qNetProfit > 0 && qOcf < qNetProfit * 0.55) {
    return '【营运资金提示】账面盈利但经营现金流偏弱，AR 应收账款积压明显；建议利用保理贴现或争取 LTA 预付定金缩短 DSO。';
  }
  if (state.nodes.n20.unlocked && state.nodes.n20.yieldPct < 68) {
    return `【技术攻坚提示】20nm 独立良率（${state.nodes.n20.yieldPct}%）仍处于亏损爬坡段，需控制 20nm 投片占比避免过度侵蚀 55/28nm 毛利。`;
  }
  if (cycle < -0.10) {
    return '【下行周期应对】存储周期进入谷底并引发存货跌价计提，董事会建议保住 LTA 稼动率、严控资本开支静待反转。';
  }
  if (state.finance.concentrationPct > 50) {
    return `【客户集中度风险】第一大客户占比高达 ${state.finance.concentrationPct}%，建议开放 MPW 班车并开拓新客户分散砍单风险。`;
  }
  if (qGrossMargin >= 32 && qOcf > 1.5) {
    return '【董事会嘉许】本季毛利率与经营现金流双优，折旧摊销覆盖充裕，具备降低有息负债或筹建新节点的资本实力。';
  }
  return '【稳态运行】本季产线稼动、良率与现金流整体可控，建议继续盯紧未来 3 个月设备分期付款高峰。';
}

export function stepMonth(
  prev: FabState,
  rng: () => number = Math.random,
  enableEvents = true
): FabState {
  if (prev.lost || prev.pendingEventId) return prev;
  const state = cloneState(prev);

  const dispatch = DISPATCH_POLICIES[state.ops.dispatchPolicy];
  const pm = PM_POLICIES[state.ops.pmPolicy];
  const shift = SHIFT_POLICIES[state.ops.shiftPolicy];
  const salary = SALARY_TIERS[state.ops.salaryTier];
  const cim = CIM_LEVELS[state.ops.cimLevel];
  const power = POWER_INFRA[state.ops.infra.powerLevel];
  const water = WATER_INFRA[state.ops.infra.waterLevel];
  const vib = VIBRATION_INFRA[state.ops.infra.vibrationLevel];
  const gasEhs = GAS_EHS_INFRA[state.ops.infra.gasEhsLevel];
  const qaCert = QA_CERTIFICATIONS[state.ops.qa.certLevel];
  const qaInsp = QA_INSPECTIONS[state.ops.qa.inspectionLevel];
  const kz = state.ops.kaizenCompleted;

  // 0. 推进已签约设备分期付款（50% Move-in / 20% FAC）
  let capexPaidThisMonth = 0;
  const remInstallments = [];
  let dueLabels: string[] = [];
  for (const inst of state.finance.capexSchedule) {
    inst.monthsUntilDue -= 1;
    if (inst.monthsUntilDue <= 0) {
      capexPaidThisMonth = Number((capexPaidThisMonth + inst.amount).toFixed(2));
      state.equipAssetCost = Number((state.equipAssetCost + inst.amount).toFixed(2));
      dueLabels.push(inst.label);
    } else {
      remInstallments.push(inst);
    }
  }
  state.finance.capexSchedule = remInstallments;
  if (capexPaidThisMonth > 0) {
    appendLog(
      state,
      `【设备分期兑付】本月支付 ${dueLabels.length} 笔到期设备款（合计 -${capexPaidThisMonth.toFixed(2)} 亿，含 ${dueLabels[0]} 等）。`
    );
  }

  // 1. 机台投产与磨损更新
  const wearKaizenMult = kz.chamber_season ? 0.75 : 1.0;
  let healthSum = 0;
  let activeToolCount = 0;
  for (const b of BAYS) {
    state.slots[b.id].forEach((slot, idx) => {
      if (!slot) return;
      if (slot.status === 'building') {
        slot.monthsLeft -= 1;
        if (slot.monthsLeft <= 0) {
          slot.status = 'active';
          slot.monthsLeft = 0;
          appendLog(state, `【机台通线】${b.short} #${idx + 1} 完成 Hook-up 与 FAC 验收正式投产！`);
        }
      } else {
        slot.ageMonths += 1;
        const wear = pm.wearPerMonth * (slot.isAlt ? 1.12 : 0.88) * (shift.capMult > 1 ? 1.15 : 1.0) * wearKaizenMult;
        const floor = state.ops.pmPolicy === 'strict' ? 86 : state.ops.pmPolicy === 'standard' ? 74 : 42;
        slot.health = Number(Math.max(floor, slot.health - wear).toFixed(1));
        healthSum += slot.health;
        activeToolCount += 1;
      }
    });
  }
  state.ops.avgHealthPct = activeToolCount > 0 ? Number((healthSum / activeToolCount).toFixed(1)) : 100;

  // 2. 推进在途洁净室、工艺研发与 Kaizen 持续改善专案
  const remPipe = [];
  for (const p of state.pipeline) {
    p.monthsLeft -= 1;
    if (p.monthsLeft <= 0) {
      if (p.type === 'cleanroom') {
        state.cleanroomCap += CLEANROOM_STEP_WPM;
        appendLog(state, `洁净室扩建完工！物理上限升至 ${state.cleanroomCap.toLocaleString()} WPM。`);
      } else if (p.type === 'node') {
        const nk = p.key as NodeId;
        state.nodes[nk].unlocked = true;
        state.nodes[nk].researching = 0;
        state.nodes[nk].yieldPct = NODES[nk].initialYield;
        appendLog(
          state,
          `【工艺解锁】${p.name} 流片通过！初始独立良率 ${NODES[nk].initialYield}%，建议小批量试产爬坡后再放量。`
        );
        spawnRfqsInPlace(state, 1, rng);
      } else if (p.type === 'kaizen') {
        const kid = p.key as KaizenId;
        state.ops.kaizenCompleted[kid] = true;
        appendLog(state, `【Kaizen 完工！】持续改善专案「${p.name}」正式验收并永久生效！`);
      }
    } else {
      remPipe.push(p);
    }
  }
  state.pipeline = remPipe;

  // 3. 疲劳度、工程师流失率（Turnover）与安全生产天数
  state.ops.fatiguePct = Math.round(Math.min(100, Math.max(0, state.ops.fatiguePct + shift.fatigueDelta)));
  const rawTurnover = (0.8 + Math.max(0, state.ops.fatiguePct - 35) * 0.06) * salary.turnoverMod;
  state.ops.turnoverPct = Number(Math.min(9.5, Math.max(0.3, rawTurnover)).toFixed(1));
  if (state.ops.turnoverPct > 2.8) {
    const lostPe = Math.min(4, Math.floor((state.ops.turnoverPct - 2.0) * 1.1));
    const lostPie = Math.min(2, Math.floor((state.ops.turnoverPct - 2.2) * 0.6));
    state.staff.pe = Math.max(20, state.staff.pe - lostPe);
    state.staff.pie = Math.max(15, state.staff.pie - lostPie);
  }
  state.ops.infra.safeDaysStreak += 30;
  state.ops.infra.ehsScore = Math.min(100, Math.round(gasEhs.ehsBonus + (state.ops.fatiguePct < 45 ? 2 : -4)));

  // 4. 实时汇率、行业周期与各工艺节点独立良率爬坡（Wright's Law 学习曲线）
  const { installedCap, immersionCap, bottleneckId } = getFabCapMetrics(state);
  const { oeeEff, pieRatio } = getStaffEfficiency(state, installedCap);
  const cycle = getCycleFactor(state);

  // USD/RMB 宏观汇率自然波动 (6.90 - 7.42)
  const fxTarget = 7.18 + Math.sin(state.month * 0.27) * 0.17 + Math.cos(state.month * 0.61) * 0.06;
  state.finance.fxRate = Number((state.finance.fxRate * 0.65 + fxTarget * 0.35).toFixed(3));
  const effFx = state.finance.fxHedged ? FX_RATE : state.finance.fxRate;

  const prevPareto = state.ops.pareto;
  const maxLossVal = Math.max(prevPareto.overlayLoss, prevPareto.particleLoss, prevPareto.driftLoss, prevPareto.scrapLoss);
  const focusHitTop =
    (state.ops.defectFocus === 'overlay' && prevPareto.overlayLoss === maxLossVal) ||
    (state.ops.defectFocus === 'particle' && prevPareto.particleLoss === maxLossVal) ||
    (state.ops.defectFocus === 'drift' && prevPareto.driftLoss === maxLossVal) ||
    (state.ops.defectFocus === 'scrap' && prevPareto.scrapLoss === maxLossVal);

  const rdObj = RD_LEVELS[state.rdLevel];
  const yCap = getYieldCeiling(state);
  const speedMult = dispatch.yieldSpeedMult * salary.yieldSpeedMult * (focusHitTop ? 1.2 : 1.0);

  for (const nk of ['n55', 'n28', 'n20'] as NodeId[]) {
    const nodeState = state.nodes[nk];
    if (!nodeState.unlocked) continue;
    const nd = NODES[nk];
    const nodeCeil = nk === 'n55' ? yCap : nk === 'n28' ? Math.max(70, yCap - 1.2) : Math.max(68, yCap - 2.4);
    const isProducing = state.mix[nk] > 0 || state.contracts.some(c => c.nodeKey === nk);
    const learningMult = isProducing ? 1.0 : 0.48;

    if (nodeState.yieldPct > nodeCeil) {
      nodeState.yieldPct = Number(Math.max(nodeCeil, nodeState.yieldPct - 0.8).toFixed(1));
    } else {
      const gap = Math.max(0, nodeCeil - nodeState.yieldPct);
      const gain = Math.min(
        gap,
        ((rdObj.speed * speedMult * pieRatio * (0.45 + 0.55 * (gap / 30))) / nd.yieldDifficulty) * learningMult
      );
      nodeState.yieldPct = Number(Math.min(nodeCeil, nodeState.yieldPct + gain).toFixed(1));
    }
  }

  const y55 = state.nodes.n55.yieldPct / 100;
  const y28 = state.nodes.n28.yieldPct / 100;
  const y20 = state.nodes.n20.yieldPct / 100;
  const nodeYieldMap: Record<NodeId, number> = { n55: y55, n28: y28, n20: y20 };

  const healthOeeMult = Math.min(1.02, Math.max(0.74, 0.72 + (state.ops.avgHealthPct / 100) * 0.3));
  const effectiveOee = Math.min(0.98, 0.94 * oeeEff * healthOeeMult * (1 + power.oeeBonus));

  // 5. 3 大耗材波动与库存消耗
  let anyShortage = false;
  let emergencyMatSurcharge = 0;
  let weightedMatPriceMult = 0;

  for (const matId of Object.keys(MATERIAL_CONFIGS) as MaterialId[]) {
    const cfg = MATERIAL_CONFIGS[matId];
    const st = state.ops.materials[matId];
    st.shortageLastMonth = false;
    const rawWave = 1.0 + cycle * 0.45 + Math.sin(state.month * 0.42 + cfg.basePriceWavePhase) * 0.12;
    st.priceIndex = Number(Math.min(1.32, Math.max(0.78, rawWave)).toFixed(2));
    const vendorMult = cfg.vendors[st.supplier].priceMult;
    const gasDiscount = matId === 'resist' ? gasEhs.gasCostMult : 1.0;
    weightedMatPriceMult += cfg.unitShare * st.priceIndex * vendorMult * gasDiscount;

    const monthlyBurn = Number(Math.max(0.35, effectiveOee * shift.capMult).toFixed(2));
    st.monthsCover = Number(Math.max(0, st.monthsCover - monthlyBurn).toFixed(2));

    if (st.monthsCover < 0.8) {
      if (state.ops.autoReplenish) {
        st.monthsCover = Number((st.monthsCover + 1.2).toFixed(2));
      } else if (st.monthsCover <= 0.05) {
        anyShortage = true;
        st.shortageLastMonth = true;
        emergencyMatSurcharge += 0.35 * cfg.unitShare;
        st.monthsCover = 0.5;
        appendLog(state, `【缺料预警】${cfg.name} 库存见底！被迫加价 35% 紧急调货且产能受限！`);
      }
    }
  }

  const shortageCapMult = anyShortage ? 0.88 : 1.0;
  const lithoKaizenMult = kz.litho_recipe ? 1.06 : 1.0;
  const mpwCapMult = state.ops.qa.mpwEnabled ? 0.97 : 1.0;
  const totalCapMult = effectiveOee * dispatch.capMult * shift.capMult * shortageCapMult * lithoKaizenMult * mpwCapMult;

  const maxStartCap = Math.round(installedCap * totalCapMult);
  const max20StartCap = Math.round(immersionCap * totalCapMult);

  // 6. 合约交付（引入客户验证期 Qual Ramp 与各节点独立良率结算）
  let remStart = maxStartCap;
  let rem20Start = max20StartCap;
  let contractRev = 0;
  let contractRevBaseFx = 0;
  let contractRev60 = 0;
  let contractRev90 = 0;
  let penalty = 0;
  let usedW55 = 0;
  let usedW28 = 0;
  let usedW20 = 0;
  let good55 = 0;
  let good28 = 0;
  let good20 = 0;

  const clientWpmMap: Record<string, number> = {};
  let totalContractedWpm = 0;

  const nextContracts = [];
  for (const c of state.contracts) {
    clientWpmMap[c.clientName] = (clientWpmMap[c.clientName] ?? 0) + c.wpm;
    totalContractedWpm += c.wpm;

    const inQual = c.qualMonthsLeft > 0;
    const targetGood = inQual ? Math.round(c.wpm * 0.5) : c.wpm;
    const nYield = nodeYieldMap[c.nodeKey];
    const neededStart = Math.round(targetGood / Math.max(0.35, nYield));
    let allocStart = 0;
    if (c.nodeKey === 'n20') {
      allocStart = Math.min(neededStart, remStart, rem20Start);
      rem20Start -= allocStart;
      usedW20 += allocStart;
    } else {
      allocStart = Math.min(neededStart, remStart);
      if (c.nodeKey === 'n28') usedW28 += allocStart;
      else usedW55 += allocStart;
    }
    remStart -= allocStart;

    const deliveredGood = Math.round(allocStart * nYield);
    if (c.nodeKey === 'n55') good55 += deliveredGood;
    else if (c.nodeKey === 'n28') good28 += deliveredGood;
    else good20 += deliveredGood;

    const revAtEff = (deliveredGood * c.priceUsd * effFx) / 1e8;
    const revAtBase = (deliveredGood * c.priceUsd * FX_RATE) / 1e8;
    contractRev += revAtEff;
    contractRevBaseFx += revAtBase;
    if (c.paymentDays === 90) contractRev90 += revAtEff;
    else contractRev60 += revAtEff;

    if (inQual) {
      c.qualMonthsLeft -= 1;
      if (c.qualMonthsLeft === 0) {
        appendLog(state, `【导入验证通过】${c.clientName}（${NODES[c.nodeKey].name}）工程批验收合格，下月转入全量量产交付！`);
      }
    } else if (deliveredGood < c.wpm * 0.85) {
      penalty += ((c.wpm - deliveredGood) * c.priceUsd * 0.25 * effFx * dispatch.penaltyMult) / 1e8;
      state.reputation = Math.max(15, state.reputation - 2);
    } else if (state.nodes[c.nodeKey].yieldPct < c.minYield) {
      penalty += revAtEff * 0.12 * dispatch.penaltyMult;
      state.reputation = Math.max(15, state.reputation - 1);
    } else {
      state.reputation = Math.min(100, state.reputation + 0.5);
    }

    c.monthsLeft -= 1;
    if (c.monthsLeft > 0) nextContracts.push(c);
  }
  state.contracts = nextContracts;

  // 第一大客户集中度计算
  const topClientWpm = Object.values(clientWpmMap).reduce((m, v) => Math.max(m, v), 0);
  state.finance.concentrationPct =
    totalContractedWpm > 0 ? Math.round((topClientWpm / totalContractedWpm) * 100) : 0;

  // 7. 现货消化（使用各节点独立良率）
  const spotDemandRatio = Math.min(0.96, Math.max(0.55, 0.8 + cycle * 0.6));
  const spotStart = Math.round(remStart * spotDemandRatio);
  const mix = getNormalizedMix(state);
  const s20 = Math.min(Math.round(spotStart * mix.n20), rem20Start);
  const sRem = spotStart - s20;
  const wRem = mix.n55 + mix.n28;
  const s28 = wRem > 0 ? Math.round(sRem * (mix.n28 / wRem)) : 0;
  const s55 = Math.max(0, sRem - s28);

  const sg55 = Math.round(s55 * y55);
  const sg28 = Math.round(s28 * y28);
  const sg20 = Math.round(s20 * y20);

  usedW55 += s55;
  usedW28 += s28;
  usedW20 += s20;
  good55 += sg55;
  good28 += sg28;
  good20 += sg20;

  const totalStart = usedW55 + usedW28 + usedW20;
  const utilPct = installedCap > 0 ? Math.min(1.08, totalStart / installedCap) : 0;
  const effectiveWpm = good55 + good28 + good20;

  // 加权综合良率（基于实际投片产出）
  state.yieldPct =
    totalStart > 0
      ? Number(Math.min(97.5, Math.max(30, (effectiveWpm / totalStart) * 100)).toFixed(1))
      : computeBlendedYield(state);

  // 8. 工厂物理学、厂务遥测、品保 DPPM/RMA、MPW 拼片与竞品份额
  const avgSteps = totalStart > 0 ? (usedW55 * 280 + usedW28 * 360 + usedW20 * 440) / totalStart : 300;
  const congestionFactor = utilPct > 0.88 ? 1 + (utilPct - 0.88) * 2.2 : 1.0;
  const baseCtDays = 36 + (avgSteps - 280) * 0.06;
  const ohtKaizenMult = kz.oht_routing ? 0.9 : 1.0;
  state.ops.cycleTimeDays = Number(
    (baseCtDays * congestionFactor * dispatch.cycleTimeMult * cim.cycleTimeMult * ohtKaizenMult).toFixed(1)
  );
  state.ops.wipWafers = Math.round((totalStart / 30) * state.ops.cycleTimeDays);
  state.ops.monthlyKMoves = Math.round((totalStart * avgSteps) / 1000);

  const ffuMult = kz.ffu_smart ? 0.86 : 1.0;
  state.ops.infra.peakPowerMw = Number(
    (6.2 + (installedCap / 20000) * 35.5 * (0.42 + 0.58 * Math.min(1, utilPct)) * power.powerCostMult * ffuMult).toFixed(1)
  );
  state.ops.infra.upwTonsPerDay = Math.round(
    (880 + (installedCap / 20000) * 6900 * (0.35 + 0.65 * Math.min(1, utilPct))) *
      (1 - (water.recyclePct - 55) * 0.008)
  );
  state.ops.infra.waterRecyclePct = water.recyclePct;
  state.ops.infra.vibrationUmPerSec = vib.umPerSec;

  const rawDppm = Math.max(15, (100 - state.yieldPct) * 6.5 * qaInsp.dppmMult * qaCert.rmaMult);
  state.ops.qa.dppm = Math.round(rawDppm);

  let mpwRev = 0;
  if (state.ops.qa.mpwEnabled) {
    const nodeMult = state.nodes.n20.unlocked ? 1.55 : state.nodes.n28.unlocked ? 1.25 : 1.0;
    mpwRev = Number(((0.18 + (state.reputation / 100) * 0.14) * nodeMult).toFixed(2));
    state.reputation = Math.min(100, state.reputation + 0.4);
    if (state.month % 3 === 0) spawnRfqsInPlace(state, 1, rng);
  }
  state.ops.qa.lastMpwRevenue = mpwRev;

  const compInfo = buildCompetitors(state.month, cycle, effectiveWpm);
  state.ops.competitors = compInfo.competitors;
  state.ops.myMarketSharePct = compInfo.mySharePct;

  let oeeSum = 0;
  let oeeCount = 0;
  for (const b of BAYS) {
    const activeSlots = state.slots[b.id].filter((x): x is ToolSlot => !!x && x.status === 'active');
    const avgH =
      activeSlots.length > 0
        ? Number((activeSlots.reduce((acc, x) => acc + x.health, 0) / activeSlots.length).toFixed(1))
        : 100;
    const unplan = Number(Math.max(0.4, (100 - avgH) * 0.18 + (state.ops.infra.powerLevel === 1 ? 1.4 : 0.2)).toFixed(1));
    const bayOee =
      activeSlots.length > 0
        ? Number(Math.max(45, Math.min(96, (100 - pm.pmDowntimePct - unplan) * oeeEff + power.oeeBonus * 100)).toFixed(1))
        : 0;
    const wipShare = b.id === bottleneckId ? 0.28 : b.special20nm ? 0.08 : 0.16;
    state.ops.bayMetrics[b.id] = {
      bayId: b.id,
      oeePct: bayOee,
      avgHealth: avgH,
      wipWafers: activeSlots.length > 0 ? Math.round(state.ops.wipWafers * wipShare) : 0,
      pmDowntimePct: pm.pmDowntimePct,
      unplannedDownPct: unplan
    };
    if (activeSlots.length > 0) {
      oeeSum += bayOee;
      oeeCount += 1;
    }
  }
  state.ops.avgOeePct = oeeCount > 0 ? Number((oeeSum / oeeCount).toFixed(1)) : 0;
  state.ops.pareto = computeYieldPareto(state, oeeEff);

  // 9. 标准企业三表财务核算（损益表 P&L + 资产负债表 BS + 经营现金流 OCF）
  const asp55 = NODES.n55.aspUsd * (1 + cycle * NODES.n55.cycleBeta) * qaCert.aspBonusMult;
  const asp28 = NODES.n28.aspUsd * (1 + cycle * NODES.n28.cycleBeta) * qaCert.aspBonusMult;
  const asp20 = NODES.n20.aspUsd * (1 + cycle * NODES.n20.cycleBeta) * qaCert.aspBonusMult;

  const spotRev = ((sg55 * asp55 + sg28 * asp28 + sg20 * asp20) * 0.90 * effFx) / 1e8;
  const spotRevBaseFx = ((sg55 * asp55 + sg28 * asp28 + sg20 * asp20) * 0.90 * FX_RATE) / 1e8;

  const rawFxDiff = contractRev + spotRev - (contractRevBaseFx + spotRevBaseFx);
  const hedgeFee = state.finance.fxHedged ? (contractRev + spotRev) * 0.0015 : 0;
  const fxImpact = Number((rawFxDiff - hedgeFee).toFixed(3));

  const grossRev = contractRev + spotRev + mpwRev - hedgeFee;
  const rmaRate = Math.max(0.001, (state.ops.qa.dppm / 10000) * 1.15);
  const rmaCost = Number((grossRev * rmaRate).toFixed(3));
  state.ops.qa.lastRmaCost = rmaCost;
  state.reputation = Math.min(100, Math.max(15, state.reputation + qaInsp.repDelta));

  const revenue = Math.max(0, grossRev - penalty - rmaCost);

  const acidKaizenMult = kz.acid_reclaim ? 0.92 : 1.0;
  const matMultAll = state.matCostMult * acidKaizenMult * (weightedMatPriceMult + emergencyMatSurcharge);
  const mat55 = usedW55 * NODES.n55.matCostPerW * matMultAll;
  const mat28 = usedW28 * NODES.n28.matCostPerW * matMultAll;
  const mat20 = usedW20 * NODES.n20.matCostPerW * matMultAll;
  const matCost = mat55 + mat28 + mat20;

  const qaTestCost = (installedCap / 10000) * qaInsp.costPer10kWpm;
  const altRatio = state.stats.altCount / Math.max(1, state.stats.newCount + state.stats.altCount);
  const utilityMult = (power.powerCostMult * 0.65 + water.waterCostMult * 0.35) * shift.powerMult * ffuMult;
  const powerMaint =
    (installedCap / 20000) *
      (0.14 * utilityMult + 0.1 * utilPct * pm.maintCostMult) *
      (1 + altRatio * 0.15) +
    qaTestCost;
  const laborCost =
    STAFF_ROLES.reduce((sum, r) => sum + state.staff[r.id] * r.salaryPerMonth, 0) *
    shift.laborMult *
    salary.costMult;
  const depreciation = state.equipAssetCost / 72 + state.fabAssetCost / 240;
  state.finance.accumulatedDepreciation = Number((state.finance.accumulatedDepreciation + depreciation).toFixed(2));

  // 在制 WIP + 耗材存货价值与下行周期存货跌价准备（IFRS/IAS 2 成本与可变现净值孰低）
  const avgMatPerW =
    totalStart > 0
      ? (usedW55 * NODES.n55.matCostPerW + usedW28 * NODES.n28.matCostPerW + usedW20 * NODES.n20.matCostPerW) / totalStart
      : NODES.n55.matCostPerW;
  const wipBookVal = state.ops.wipWafers * avgMatPerW * 1.45;
  const matWarehouseVal = (Object.keys(MATERIAL_CONFIGS) as MaterialId[]).reduce(
    (sum, mId) => sum + state.ops.materials[mId].monthsCover * estimateMonthlyMaterialBill(state, mId) * 0.55,
    0
  );
  state.finance.inventoryValue = Number(Math.max(0.4, Math.min(8.5, wipBookVal + matWarehouseVal)).toFixed(2));

  const inventoryWriteDown =
    cycle < -0.1
      ? Number((state.finance.inventoryValue * Math.min(0.12, Math.abs(cycle + 0.08) * 0.55)).toFixed(3))
      : 0;

  const rdCost = rdObj.cost;
  const annualRate = state.finance.covenants.anyBreach ? 0.068 : 0.045;
  const interest = (state.debt * annualRate) / 12;

  const cogs = matCost + powerMaint + laborCost + depreciation + inventoryWriteDown;
  const grossProfit = revenue - cogs;
  const grossMarginPct = revenue > 0.01 ? Number(((grossProfit / revenue) * 100).toFixed(1)) : 0;
  const totalCost = cogs + rdCost + interest;
  const netProfit = revenue - totalCost;
  const ebitda = netProfit + depreciation + interest;

  // 10. 真实营运资金（AR 账期回款瀑布 + AP 供应商账期）与经营现金流（OCF）
  const f = state.finance;
  const prevAr = f.arBucket30 + f.arBucket60 + f.arBucket90;
  const prevAp = f.accountsPayable;

  // 上月到期 30 天池本月回款；60->30，90->60
  const arCollected = f.arBucket30;
  f.arBucket30 = f.arBucket60;
  f.arBucket60 = f.arBucket90;
  f.arBucket90 = 0;

  // 本月净营收按比例折算新增应收（MPW 100% 现结；现货 45% 现结 / 55% Net30；合约 100% Net60/90）
  const netScale = grossRev > 0.005 ? Math.min(1, revenue / grossRev) : 0;
  const newAr30 = spotRev * 0.55 * netScale;
  const newAr60 = contractRev60 * netScale;
  const newAr90 = contractRev90 * netScale;

  f.arBucket30 = Number((f.arBucket30 + newAr30).toFixed(2));
  f.arBucket60 = Number((f.arBucket60 + newAr60).toFixed(2));
  f.arBucket90 = Number((f.arBucket90 + newAr90).toFixed(2));
  f.accountsReceivable = Number((f.arBucket30 + f.arBucket60 + f.arBucket90).toFixed(2));
  f.arDays = revenue > 0.05 ? Math.round((f.accountsReceivable / revenue) * 30) : 45;

  const deltaAr = f.accountsReceivable - prevAr;
  const targetAp = Number(((matCost + powerMaint) * 0.55).toFixed(2));
  const deltaAp = targetAp - prevAp;
  f.accountsPayable = targetAp;

  // 严格间接法经营现金流：OCF = 净利润 + 折旧 + 存货跌价 - ΔAR + ΔAP
  const operatingCashflow = Number((netProfit + depreciation + inventoryWriteDown - deltaAr + deltaAp).toFixed(2));
  const cashflow = Number((operatingCashflow - capexPaidThisMonth).toFixed(2));

  state.cash = Number((state.cash + cashflow).toFixed(2));
  state.reputation = Math.round(state.reputation);

  // 11. 分工艺节点单片完全成本与毛利拆解（Unit Economics per Node）
  const complexityWeights: Record<NodeId, number> = { n55: 1.0, n28: 1.28, n20: 1.62 };
  const fixedPool = depreciation + powerMaint + laborCost;
  const totalWeightedStarts =
    usedW55 * complexityWeights.n55 + usedW28 * complexityWeights.n28 + usedW20 * complexityWeights.n20;

  const startsMap: Record<NodeId, number> = { n55: usedW55, n28: usedW28, n20: usedW20 };
  const goodsMap: Record<NodeId, number> = { n55: good55, n28: good28, n20: good20 };
  const matMap: Record<NodeId, number> = { n55: mat55, n28: mat28, n20: mat20 };
  const aspMap: Record<NodeId, number> = { n55: asp55, n28: asp28, n20: asp20 };

  for (const nk of ['n55', 'n28', 'n20'] as NodeId[]) {
    const stW = startsMap[nk];
    const gdW = goodsMap[nk];
    const ny = state.nodes[nk].yieldPct;
    let unitCostUsd: number;
    if (stW > 0 && gdW > 0) {
      const allocFixed = totalWeightedStarts > 0 ? fixedPool * ((stW * complexityWeights[nk]) / totalWeightedStarts) : 0;
      const totalNodeRmb = matMap[nk] + allocFixed;
      unitCostUsd = Math.round((totalNodeRmb * 1e8) / gdW / effFx);
    } else {
      // 理论单片完全成本（基于当前工厂固定摊销率与该节点独立良率）
      const fixedPerStartRmb = fixedPool / Math.max(2500, installedCap * 0.85);
      const theoStartCostRmb = NODES[nk].matCostPerW * matMultAll + fixedPerStartRmb * complexityWeights[nk];
      unitCostUsd = Math.round((theoStartCostRmb * 1e8) / Math.max(0.3, ny / 100) / effFx);
    }
    const aspRound = Math.round(aspMap[nk]);
    const gmPct = aspRound > 0 ? Number((((aspRound - unitCostUsd) / aspRound) * 100).toFixed(1)) : 0;
    f.nodeEconomics[nk] = {
      nodeId: nk,
      yieldPct: ny,
      wafersStarted: stW,
      goodWafers: gdW,
      aspUsd: aspRound,
      unitCostUsd,
      grossMarginPct: gmPct
    };
  }

  // 12. 资产负债表、银团财务红线（Covenants）、信用评级与董事会信心
  const bs = computeBalanceSheet(state);
  f.balanceSheet = bs;
  const ebitdaInterestCoverage = interest > 0.005 ? Number((ebitda / interest).toFixed(2)) : 99;
  const debtRatioBreach = state.debt > 0 && bs.debtToAssetPct > 70;
  const dscrBreach = state.month > 12 && state.debt > 0 && ebitdaInterestCoverage < 1.5;
  const cashFloorBreach = state.cash < 5.0;
  const breachCount = Number(debtRatioBreach) + Number(dscrBreach) + Number(cashFloorBreach);
  const cashRunwayMonths =
    operatingCashflow >= 0 ? 99 : Math.max(0, Math.round(Math.max(0, state.cash) / Math.max(0.1, -operatingCashflow)));

  f.covenants = {
    debtRatioBreach,
    dscrBreach,
    cashFloorBreach,
    anyBreach: breachCount > 0,
    effectiveInterestRate: breachCount > 0 ? 0.068 : 0.045,
    creditLineFrozen: breachCount >= 2 || (bs.debtToAssetPct > 78 && state.debt > 0),
    ebitdaInterestCoverage,
    cashRunwayMonths
  };

  let creditRating: CreditRating = 'A';
  if (state.cash < 0 || breachCount >= 3) creditRating = 'CCC';
  else if (f.covenants.creditLineFrozen || breachCount === 2) creditRating = 'B';
  else if (breachCount === 1 || bs.debtToAssetPct > 62) creditRating = 'BB';
  else if (bs.debtToAssetPct > 45 || state.month <= 12) creditRating = 'BBB';
  else if (bs.debtToAssetPct > 25 || netProfit <= 0) creditRating = 'A';
  else creditRating = 'AA';
  f.creditRating = creditRating;

  const confDelta =
    (netProfit > 0 ? 1.5 : -1.2) +
    (operatingCashflow > 0 ? 1.0 : -0.8) -
    breachCount * 3.5 +
    (grossMarginPct >= 30 ? 1.0 : 0);
  f.boardConfidence = Math.round(Math.min(100, Math.max(10, f.boardConfidence + confDelta)));

  state.lastPnl = {
    revenue,
    contractRev,
    spotRev,
    mpwRev,
    penalty,
    rmaCost,
    inventoryWriteDown,
    fxImpact,
    matCost,
    powerMaint,
    laborCost,
    depreciation,
    rdCost,
    interest,
    cogs,
    grossProfit,
    grossMarginPct,
    ebitda,
    totalCost,
    netProfit,
    operatingCashflow,
    capexPaidThisMonth,
    cashflow,
    effectiveWpm,
    rawCap: installedCap,
    utilPct
  };

  f.corporateStage = determineCorporateStage(state, effectiveWpm);

  // 13. 季度董事会经营复盘报告（每 3 个月生成 1 份）
  f.qRevAcc += revenue;
  f.qGrossProfitAcc += grossProfit;
  f.qEbitdaAcc += ebitda;
  f.qNetProfitAcc += netProfit;
  f.qOcfAcc += operatingCashflow;
  f.qWpmAcc += effectiveWpm;
  f.qMonthsAcc += 1;

  if (f.qMonthsAcc >= 3) {
    const yearIdx = Math.floor((state.month - 1) / 12) + 1;
    const qIdx = Math.floor(((state.month - 1) % 12) / 3) + 1;
    const qRev = Number(f.qRevAcc.toFixed(2));
    const qGm = qRev > 0.05 ? Number(((f.qGrossProfitAcc / qRev) * 100).toFixed(1)) : 0;
    const qEbitda = Number(f.qEbitdaAcc.toFixed(2));
    const qEbitdaM = qRev > 0.05 ? Number(((qEbitda / qRev) * 100).toFixed(1)) : 0;
    const qNet = Number(f.qNetProfitAcc.toFixed(2));
    const qOcf = Number(f.qOcfAcc.toFixed(2));
    const avgWpm = Math.round(f.qWpmAcc / f.qMonthsAcc);

    const report: QuarterlyReport = {
      quarterLabel: `Y${yearIdx} Q${qIdx}`,
      revenue: qRev,
      grossMarginPct: qGm,
      ebitda: qEbitda,
      ebitdaMarginPct: qEbitdaM,
      netProfit: qNet,
      operatingCashflow: qOcf,
      avgWpm,
      blendedYieldPct: state.yieldPct,
      debtToAssetPct: bs.debtToAssetPct,
      creditRating,
      boardNote: generateBoardNote(qGm, qNet, qOcf, state, cycle)
    };
    f.quarterlyReports.unshift(report);
    if (f.quarterlyReports.length > 16) f.quarterlyReports.pop();
    appendLog(
      state,
      `【季度财报 ${report.quarterLabel}】营收 ${qRev}亿 · 毛利率 ${qGm}% · 净利 ${qNet >= 0 ? '+' : ''}${qNet}亿 · 经营现金流 ${qOcf >= 0 ? '+' : ''}${qOcf}亿 · 评级 ${creditRating}。`
    );

    f.qRevAcc = 0;
    f.qGrossProfitAcc = 0;
    f.qEbitdaAcc = 0;
    f.qNetProfitAcc = 0;
    f.qOcfAcc = 0;
    f.qWpmAcc = 0;
    f.qMonthsAcc = 0;
  }

  state.history.push({
    label: `Y${Math.floor((state.month - 1) / 12) + 1}M${((state.month - 1) % 12) + 1}`,
    revenue: Number(revenue.toFixed(2)),
    totalCost: Number(totalCost.toFixed(2)),
    effK: Number((effectiveWpm / 1000).toFixed(2)),
    netProfit: Number(netProfit.toFixed(2)),
    grossMarginPct,
    cash: Number(state.cash.toFixed(2))
  });
  if (state.history.length > 24) state.history.shift();

  state.rfqs = state.rfqs.filter(r => {
    r.expiresIn -= 1;
    return r.expiresIn > 0;
  });
  if (state.rfqs.length < 3) spawnRfqsInPlace(state, rng() < 0.7 ? 2 : 1, rng);

  if (state.tempCapDebuffMonths > 0) state.tempCapDebuffMonths -= 1;
  if (state.cycleBoostMonths > 0) state.cycleBoostMonths -= 1;

  // 20k 稳态盈利里程碑（记录企业经营成就，永不打断持续经营模拟！）
  if (effectiveWpm >= TARGET_WPM && state.yieldPct >= 84 && netProfit > 0) {
    state.profitStreak += 1;
    if (!state.won && state.profitStreak >= 3) {
      state.won = true;
      f.boardConfidence = Math.min(100, f.boardConfidence + 10);
      state.reputation = Math.min(100, state.reputation + 5);
      appendLog(
        state,
        '【企业里程碑达成】连续 3 个月站稳 20,000 WPM 良率达标且实现净利润盈利！企业已进入永续经营与规模扩张阶段。'
      );
    }
  } else {
    state.profitStreak = 0;
  }

  state.month += 1;

  // 仅当发生严重资金链断裂（现金 < -8.0 亿）时触发银团债务重组/接管警报
  if (!state.lost && state.cash < -8.0) {
    state.lost = true;
    appendLog(state, '【流动性危机】公司账面现金跌破 -8.0 亿元红线，牵头银团启动债务重组与接管评估！');
    return state;
  }

  if (enableEvents && state.month > 3 && state.month % 3 === 0 && rng() < 0.75) {
    const ev = pickNextEvent(state, rng);
    state.pendingEventId = ev.id;
    if (!state.seenEventIds.includes(ev.id)) {
      state.seenEventIds.push(ev.id);
    }
  }

  return state;
}
