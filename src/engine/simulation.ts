import {
  BAYS,
  CIM_LEVELS,
  CLEANROOM_BUILD_MONTHS,
  CLEANROOM_STEP_COST,
  CLEANROOM_STEP_WPM,
  DISPATCH_POLICIES,
  FABLESS_CLIENTS,
  FX_RATE,
  MATERIAL_CONFIGS,
  MAX_CLEANROOM_WPM,
  NODES,
  PM_POLICIES,
  POWER_INFRA,
  RD_LEVELS,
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
  BayId,
  BayOpsMetric,
  CimLevel,
  DefectFocus,
  DispatchPolicy,
  FabCapMetrics,
  FabEvent,
  FabOpsState,
  FabState,
  InfraLevel,
  MaterialId,
  NodeId,
  PmPolicy,
  RfqAction,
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
  if (state.logs.length > 60) state.logs.pop();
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
  return {
    dispatchPolicy: 'fifo',
    pmPolicy: 'standard',
    shiftPolicy: 'standard',
    defectFocus: 'particle',
    cimLevel: 1,
    autoReplenish: true,
    fatiguePct: 12,
    wipWafers: 3100,
    cycleTimeDays: 42.0,
    monthlyKMoves: 680,
    avgHealthPct: 96,
    avgOeePct: 84,
    infra: {
      powerLevel: 1,
      waterLevel: 1,
      vibrationLevel: 1,
      peakPowerMw: 10.5,
      upwTonsPerDay: 1650,
      waterRecyclePct: 55,
      vibrationUmPerSec: 12.5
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
    bayMetrics
  };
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

  const state: FabState = {
    scenarioId,
    month: 1,
    cash: sc.initialCash,
    debt: 0.0,
    reputation: sc.initialReputation,
    equityRoundsLeft: sc.equityRounds,
    cleanroomCap: 5000,
    fabAssetCost: 8.0,
    equipAssetCost: allAlt ? 12.0 : 16.0,
    slots,
    stats: allAlt ? { newCount: 0, altCount: 5 } : { newCount: 3, altCount: 2 },
    nodes: {
      n55: { unlocked: true, researching: 0 },
      n28: { unlocked: false, researching: 0 },
      n20: { unlocked: false, researching: 0 }
    },
    mix: { n55: 100, n28: 0, n20: 0 },
    yieldPct: 60.0,
    rdLevel: 1,
    staff: { pe: 85, mfg: 45, pie: 35, fac: 35 },
    ops: createInitialOps(allAlt),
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
    endless: false,
    nextOrderId: 1,
    history: [],
    logs: [
      `[Y1 M1] 启动剧本【${sc.name}（${sc.difficulty}）】！可进入「产线运营与厂务」调配派工、PM 保养、水电/防微振基建与耗材供应商。`
    ],
    lastPnl: {
      revenue: 0, contractRev: 0, spotRev: 0, penalty: 0,
      matCost: 0, powerMaint: 0, laborCost: 0, depreciation: 0,
      rdCost: 0, interest: 0, totalCost: 0, netProfit: 0,
      cashflow: 0, effectiveWpm: 0, rawCap: 2500, utilPct: 0
    }
  };
  spawnRfqsInPlace(state, 2, rng);
  return state;
}

export function getCycleFactor(state: FabState): number {
  let base = Math.sin((state.month - 2) * (2 * Math.PI / 30)) * 0.20 + Math.cos(state.month * 0.45) * 0.04;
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

  // 耗材供应商对良率上限的细微加成
  const matBonus = (Object.keys(MATERIAL_CONFIGS) as MaterialId[]).reduce(
    (sum, mId) => sum + MATERIAL_CONFIGS[mId].vendors[state.ops.materials[mId].supplier].yieldMod,
    0
  );

  // 疲劳度过高或平均机台健康度过低都会压低实际可达到的良率上限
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
    matBonus -
    fatiguePenalty -
    healthPenalty;
  return Number(Math.min(96.8, Math.max(70.0, raw)).toFixed(1));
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

// ============== 精细化运营与厂务/供应商操作接口 ==============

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
  return Math.max(0.05, Number((installedCap * avgMatPerW * cfg.unitShare * stock.priceIndex * vendorMult * state.matCostMult).toFixed(2)));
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
  appendLog(next, `【低价囤货】采购 ${MATERIAL_CONFIGS[matId].name} +${actualAdd} 月库存（-${totalCost}亿，价指 ${stock.priceIndex.toFixed(2)}）。`);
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
  appendLog(next, `【CIM 升级】全厂上线 ${CIM_LEVELS[nextLevel].name}（-${cost}亿）！`);
  return { state: next, result: { ok: true, message: `已升级至 ${CIM_LEVELS[nextLevel].name}` } };
}

export function upgradeFacilityInfra(
  prev: FabState,
  kind: 'power' | 'water' | 'vibration'
): { state: FabState; result: ActionResult } {
  const curLevel =
    kind === 'power'
      ? prev.ops.infra.powerLevel
      : kind === 'water'
        ? prev.ops.infra.waterLevel
        : prev.ops.infra.vibrationLevel;

  if (curLevel >= 3) {
    return { state: prev, result: { ok: false, message: '该项厂务基建已达顶级 L3' } };
  }
  const nextLevel = (curLevel + 1) as InfraLevel;
  const table = kind === 'power' ? POWER_INFRA : kind === 'water' ? WATER_INFRA : VIBRATION_INFRA;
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
  } else {
    next.ops.infra.vibrationLevel = nextLevel;
    next.ops.infra.vibrationUmPerSec = VIBRATION_INFRA[nextLevel].umPerSec;
  }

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
  opt.apply(state);
  state.pendingEventId = null;
  return { state, result: { ok: true } };
}

export function spawnRfqsInPlace(state: FabState, count = 1, rng: () => number = Math.random): void {
  const unlockedNodes = (Object.keys(state.nodes) as NodeId[]).filter(k => state.nodes[k].unlocked);
  const { installedCap } = getFabCapMetrics(state);
  const cycle = getCycleFactor(state);

  for (let i = 0; i < count; i++) {
    if (state.rfqs.length >= 5) break;
    const client = FABLESS_CLIENTS[Math.floor(rng() * FABLESS_CLIENTS.length)];
    const validNodes = client.preferred.filter(n => unlockedNodes.includes(n));
    const pool = validNodes.length > 0 ? validNodes : unlockedNodes;
    const nodeKey = pool[Math.floor(rng() * pool.length)];
    const nd = NODES[nodeKey];

    const scale = Math.max(1, Math.round(installedCap / 3000));
    const wpm = Math.min(8000, (Math.floor(rng() * 3) + 1) * 1000 + Math.min(3000, scale * 500));
    const marketPrice = nd.aspUsd * (1 + cycle * nd.cycleBeta);
    const offerUsd = Math.round(marketPrice * client.priceBias * (0.97 + rng() * 0.08));
    const months = [4, 6, 8][Math.floor(rng() * 3)];

    state.rfqs.push({
      id: state.nextOrderId++,
      clientName: client.name,
      clientTier: client.tier,
      nodeKey,
      wpm,
      offerUsd,
      minYield: Math.min(85, Math.max(62, client.minYield)),
      months,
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

  const cost = getToolEffectiveCost(state, bayId, isAlt);
  if (state.cash < cost) {
    return { state: prev, result: { ok: false, message: `现金不足 ${cost} 亿元` } };
  }

  state.cash = Number((state.cash - cost).toFixed(2));
  state.equipAssetCost = Number((state.equipAssetCost + cost).toFixed(2));
  if (isAlt) state.stats.altCount += 1;
  else state.stats.newCount += 1;

  state.slots[bayId][slotIndex] = {
    status: 'building',
    isAlt,
    monthsLeft: bay.lead,
    health: isAlt ? 94 : 100,
    ageMonths: 0
  };
  const vendor = isAlt ? bay.altVendor : bay.newVendor;
  appendLog(state, `在【${bay.short} #${slotIndex + 1}】采购 ${vendor}（-${cost}亿，交期 ${bay.lead} 月）。`);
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
  appendLog(state, `启动 +${CLEANROOM_STEP_WPM} WPM 洁净室扩建（-${CLEANROOM_STEP_COST}亿，${CLEANROOM_BUILD_MONTHS}月完工）。`);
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
  appendLog(state, `立项研发 ${nd.name} 工艺平台（-${nd.rdCost}亿，${nd.rdMonths}个月完成）。`);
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
      id: rfq.id, clientName: rfq.clientName, nodeKey: rfq.nodeKey,
      wpm: rfq.wpm, priceUsd: rfq.offerUsd, minYield: rfq.minYield,
      monthsLeft: rfq.months, isLta: false
    });
    state.rfqs.splice(idx, 1);
    appendLog(state, `【签约】${rfq.clientName} · ${rfq.wpm.toLocaleString()} WPM · $${rfq.offerUsd}/片。`);
    return { state, result: { ok: true } };
  }

  if (action === 'lta') {
    const ltaPrice = Math.round(rfq.offerUsd * 0.94);
    state.contracts.push({
      id: rfq.id, clientName: rfq.clientName, nodeKey: rfq.nodeKey,
      wpm: rfq.wpm, priceUsd: ltaPrice, minYield: rfq.minYield,
      monthsLeft: 12, isLta: true
    });
    state.rfqs.splice(idx, 1);
    state.reputation = Math.min(100, state.reputation + 2);
    appendLog(state, `【签下 12 月 LTA】${rfq.clientName} 锁价 $${ltaPrice}/片，口碑 +2。`);
    return { state, result: { ok: true } };
  }

  const chance = getRaiseSuccessChance(state);
  if (rng() < chance) {
    const newPrice = Math.round(rfq.offerUsd * 1.10);
    state.contracts.push({
      id: rfq.id, clientName: rfq.clientName, nodeKey: rfq.nodeKey,
      wpm: rfq.wpm, priceUsd: newPrice, minYield: rfq.minYield,
      monthsLeft: rfq.months, isLta: false
    });
    state.rfqs.splice(idx, 1);
    appendLog(state, `【谈判大胜】涨价 +10% 成功，与 ${rfq.clientName} 以 $${newPrice}/片签约！`);
    return { state, result: { ok: true, message: '涨价成功' } };
  } else {
    state.rfqs.splice(idx, 1);
    state.reputation = Math.max(15, state.reputation - 2);
    appendLog(state, `【谈判破裂】${rfq.clientName} 拒绝涨价转单（口碑 -2）。`);
    return { state, result: { ok: true, message: '谈判破裂' } };
  }
}

export function getEndingGrade(state: FabState): { grade: 'S' | 'A' | 'B' | 'F'; title: string } {
  if (state.lost) return { grade: 'F', title: '资金链断裂 · 破产重整' };
  const score =
    (state.month <= 42 ? 35 : state.month <= 54 ? 25 : 15) +
    (state.cash >= 25 ? 25 : state.cash >= 10 ? 18 : 10) +
    (state.debt <= 40 ? 20 : state.debt <= 75 ? 12 : 5) +
    Math.round(state.reputation * 0.2);

  if (score >= 78) return { grade: 'S', title: '存储代工霸主 · 科创板百亿 IPO' };
  if (score >= 60) return { grade: 'A', title: '硬核制造标杆 · 跨越折旧悬崖' };
  return { grade: 'B', title: '险象环生 · 勉强站稳 20k 阵营' };
}

function computeYieldPareto(state: FabState, oeeEff: number): YieldPareto {
  const totalLoss = Math.max(2.0, 100 - state.yieldPct);
  const cim = CIM_LEVELS[state.ops.cimLevel];
  const water = WATER_INFRA[state.ops.infra.waterLevel];
  const vib = VIBRATION_INFRA[state.ops.infra.vibrationLevel];

  // 各缺陷权重随真实厂务基建、老化程度、疲劳度与 CIM 等级动态变化
  let wOverlay = 1.0 * vib.overlayMult * (state.nodes.n20.unlocked ? 1.25 : 0.9);
  let wParticle = 1.0 * water.particleMult * (1 + Math.max(0, 90 - state.ops.avgHealthPct) * 0.035);
  let wDrift = 0.95 * (state.ops.cimLevel === 1 ? 1.15 : state.ops.cimLevel === 2 ? 0.82 : 0.6);
  let wScrap = 0.55 * cim.scrapMult * (1 + Math.max(0, state.ops.fatiguePct - 35) * 0.025 + Math.max(0, 1 - oeeEff) * 1.4);

  // 定向良率攻关可抑制所选帕累托短板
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
  const cim = CIM_LEVELS[state.ops.cimLevel];
  const power = POWER_INFRA[state.ops.infra.powerLevel];
  const water = WATER_INFRA[state.ops.infra.waterLevel];
  const vib = VIBRATION_INFRA[state.ops.infra.vibrationLevel];

  // 1. 推进在建机台 & 更新运行机台的磨损/老化/健康度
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
          appendLog(state, `【机台通线】${b.short} #${idx + 1} 完成 Hook-up 投产！`);
        }
      } else {
        slot.ageMonths += 1;
        const wear = pm.wearPerMonth * (slot.isAlt ? 1.12 : 0.88) * (shift.capMult > 1 ? 1.15 : 1.0);
        // 标准或严苛 PM 下若健康度滑到 75 左右，日常维护会稳住底部；事后抢修则持续恶化
        const floor = state.ops.pmPolicy === 'strict' ? 86 : state.ops.pmPolicy === 'standard' ? 74 : 42;
        slot.health = Number(Math.max(floor, slot.health - wear).toFixed(1));
        healthSum += slot.health;
        activeToolCount += 1;
      }
    });
  }
  state.ops.avgHealthPct = activeToolCount > 0 ? Number((healthSum / activeToolCount).toFixed(1)) : 100;

  // 2. 推进洁净室与工艺研发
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
        appendLog(state, `【工艺解锁】${p.name} 量产验证通过！`);
        spawnRfqsInPlace(state, 1, rng);
      }
    } else {
      remPipe.push(p);
    }
  }
  state.pipeline = remPipe;

  // 3. 更新班制疲劳度
  state.ops.fatiguePct = Math.round(Math.min(100, Math.max(0, state.ops.fatiguePct + shift.fatigueDelta)));

  // 4. 产能、良率帕累托与工段 OEE 计算
  const { installedCap, immersionCap, bottleneckId } = getFabCapMetrics(state);
  const { oeeEff, pieRatio } = getStaffEfficiency(state, installedCap);
  const cycle = getCycleFactor(state);

  // 检测帕累托最大短板，如果 YE 焦点命中最大短板则良率增速 +20%
  const prevPareto = state.ops.pareto;
  const maxLossVal = Math.max(prevPareto.overlayLoss, prevPareto.particleLoss, prevPareto.driftLoss, prevPareto.scrapLoss);
  const focusHitTop =
    (state.ops.defectFocus === 'overlay' && prevPareto.overlayLoss === maxLossVal) ||
    (state.ops.defectFocus === 'particle' && prevPareto.particleLoss === maxLossVal) ||
    (state.ops.defectFocus === 'drift' && prevPareto.driftLoss === maxLossVal) ||
    (state.ops.defectFocus === 'scrap' && prevPareto.scrapLoss === maxLossVal);

  const rdObj = RD_LEVELS[state.rdLevel];
  const yCap = getYieldCeiling(state);
  if (state.yieldPct > yCap) {
    state.yieldPct = Number(Math.max(yCap, state.yieldPct - 0.8).toFixed(1));
  } else {
    const gap = Math.max(0, yCap - state.yieldPct);
    const speedMult = dispatch.yieldSpeedMult * (focusHitTop ? 1.2 : 1.0);
    const gain = Math.min(gap, rdObj.speed * speedMult * pieRatio * (0.45 + 0.55 * (gap / 30)));
    state.yieldPct = Number(Math.min(yCap, state.yieldPct + gain).toFixed(1));
  }
  const yieldFrac = state.yieldPct / 100;

  // 健康度与电力等级共同决定整厂有效 OEE 倍率
  const healthOeeMult = Math.min(1.02, Math.max(0.74, 0.72 + (state.ops.avgHealthPct / 100) * 0.30));
  const effectiveOee = Math.min(0.98, 0.94 * oeeEff * healthOeeMult * (1 + power.oeeBonus));

  // 5. 3 大核心耗材价格波动与库存消耗
  let anyShortage = false;
  let emergencyMatSurcharge = 0;
  let weightedMatPriceMult = 0;

  for (const matId of Object.keys(MATERIAL_CONFIGS) as MaterialId[]) {
    const cfg = MATERIAL_CONFIGS[matId];
    const st = state.ops.materials[matId];
    st.shortageLastMonth = false;
    // 市场价格指数随硅周期与独立供需波波动 (0.80 ~ 1.28)
    const rawWave = 1.0 + cycle * 0.45 + Math.sin(state.month * 0.42 + cfg.basePriceWavePhase) * 0.12;
    st.priceIndex = Number(Math.min(1.32, Math.max(0.78, rawWave)).toFixed(2));
    const vendorMult = cfg.vendors[st.supplier].priceMult;
    weightedMatPriceMult += cfg.unitShare * st.priceIndex * vendorMult;

    const monthlyBurn = Number(Math.max(0.35, effectiveOee * shift.capMult).toFixed(2));
    st.monthsCover = Number(Math.max(0, st.monthsCover - monthlyBurn).toFixed(2));

    if (st.monthsCover < 0.8) {
      if (state.ops.autoReplenish) {
        // 自动安全补货 1.2 个月库存（按当月单价计入月度直接材料，不额外扣囤货现金）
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
  const maxStartCap = Math.round(installedCap * effectiveOee * dispatch.capMult * shift.capMult * shortageCapMult);
  const max20StartCap = Math.round(immersionCap * effectiveOee * dispatch.capMult * shift.capMult * shortageCapMult);

  // 6. 合约交付
  let remStart = maxStartCap;
  let rem20Start = max20StartCap;
  let contractRev = 0;
  let penalty = 0;
  let usedW55 = 0;
  let usedW28 = 0;
  let usedW20 = 0;

  const nextContracts = [];
  for (const c of state.contracts) {
    const neededStart = Math.round(c.wpm / Math.max(0.4, yieldFrac));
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

    const deliveredGood = Math.round(allocStart * yieldFrac);
    const rev = (deliveredGood * c.priceUsd * FX_RATE) / 1e8;
    contractRev += rev;

    if (deliveredGood < c.wpm * 0.85) {
      penalty += ((c.wpm - deliveredGood) * c.priceUsd * 0.25 * FX_RATE * dispatch.penaltyMult) / 1e8;
      state.reputation = Math.max(15, state.reputation - 2);
    } else if (state.yieldPct < c.minYield) {
      penalty += rev * 0.12 * dispatch.penaltyMult;
      state.reputation = Math.max(15, state.reputation - 1);
    } else {
      state.reputation = Math.min(100, state.reputation + 0.5);
    }

    c.monthsLeft -= 1;
    if (c.monthsLeft > 0) nextContracts.push(c);
  }
  state.contracts = nextContracts;

  // 7. 现货消化
  const spotDemandRatio = Math.min(0.96, Math.max(0.55, 0.80 + cycle * 0.6));
  const spotStart = Math.round(remStart * spotDemandRatio);
  const mix = getNormalizedMix(state);
  const s20 = Math.min(Math.round(spotStart * mix.n20), rem20Start);
  const sRem = spotStart - s20;
  const wRem = mix.n55 + mix.n28;
  const s28 = wRem > 0 ? Math.round(sRem * (mix.n28 / wRem)) : 0;
  const s55 = Math.max(0, sRem - s28);

  usedW55 += s55;
  usedW28 += s28;
  usedW20 += s20;
  const totalStart = usedW55 + usedW28 + usedW20;
  const utilPct = installedCap > 0 ? Math.min(1.08, totalStart / installedCap) : 0;
  const effectiveWpm = Math.round(totalStart * yieldFrac);

  // 8. 工厂物理学 KPI（Little's Law: WIP = Throughput * CycleTime）& 厂务水电微振遥测
  const avgSteps =
    totalStart > 0 ? (usedW55 * 280 + usedW28 * 360 + usedW20 * 440) / totalStart : 300;
  const congestionFactor = utilPct > 0.88 ? 1 + (utilPct - 0.88) * 2.2 : 1.0;
  const baseCtDays = 36 + (avgSteps - 280) * 0.06;
  state.ops.cycleTimeDays = Number((baseCtDays * congestionFactor * dispatch.cycleTimeMult * cim.cycleTimeMult).toFixed(1));
  state.ops.wipWafers = Math.round((totalStart / 30) * state.ops.cycleTimeDays);
  state.ops.monthlyKMoves = Math.round((totalStart * avgSteps) / 1000);

  // 厂务遥测：峰值电力 (MW) 与超纯水用量 (吨/天)
  state.ops.infra.peakPowerMw = Number(
    (6.2 + (installedCap / 20000) * 35.5 * (0.42 + 0.58 * Math.min(1, utilPct)) * power.powerCostMult).toFixed(1)
  );
  state.ops.infra.upwTonsPerDay = Math.round(
    (880 + (installedCap / 20000) * 6900 * (0.35 + 0.65 * Math.min(1, utilPct))) *
      (1 - (water.recyclePct - 55) * 0.008)
  );
  state.ops.infra.waterRecyclePct = water.recyclePct;
  state.ops.infra.vibrationUmPerSec = vib.umPerSec;

  // 各工段独立 OEE 与 WIP 分布
  let oeeSum = 0;
  let oeeCount = 0;
  for (const b of BAYS) {
    const activeSlots = state.slots[b.id].filter((x): x is ToolSlot => !!x && x.status === 'active');
    const avgH = activeSlots.length > 0
      ? Number((activeSlots.reduce((acc, x) => acc + x.health, 0) / activeSlots.length).toFixed(1))
      : 100;
    const unplan = Number(
      Math.max(0.4, (100 - avgH) * 0.18 + (state.ops.infra.powerLevel === 1 ? 1.4 : 0.2)).toFixed(1)
    );
    const bayOee = activeSlots.length > 0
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

  // 9. 财务损益表核算
  const spotP55 = (NODES.n55.aspUsd * (1 + cycle * NODES.n55.cycleBeta) * 0.90 * FX_RATE) / 1e8;
  const spotP28 = (NODES.n28.aspUsd * (1 + cycle * NODES.n28.cycleBeta) * 0.90 * FX_RATE) / 1e8;
  const spotP20 = (NODES.n20.aspUsd * (1 + cycle * NODES.n20.cycleBeta) * 0.90 * FX_RATE) / 1e8;
  const spotRev = (s55 * spotP55 + s28 * spotP28 + s20 * spotP20) * yieldFrac;

  const revenue = Math.max(0, contractRev + spotRev - penalty);
  const rawMatCost =
    (usedW55 * NODES.n55.matCostPerW + usedW28 * NODES.n28.matCostPerW + usedW20 * NODES.n20.matCostPerW) *
    state.matCostMult;
  const matCost = rawMatCost * (weightedMatPriceMult + emergencyMatSurcharge);

  const altRatio = state.stats.altCount / Math.max(1, state.stats.newCount + state.stats.altCount);
  const utilityMult = (power.powerCostMult * 0.65 + water.waterCostMult * 0.35) * shift.powerMult;
  const powerMaint =
    (installedCap / 20000) *
    (0.14 * utilityMult + 0.10 * utilPct * pm.maintCostMult) *
    (1 + altRatio * 0.15);
  const laborCost =
    STAFF_ROLES.reduce((sum, r) => sum + state.staff[r.id] * r.salaryPerMonth, 0) * shift.laborMult;
  const depreciation = state.equipAssetCost / 72 + state.fabAssetCost / 240;
  const rdCost = rdObj.cost;
  const interest = (state.debt * 0.045) / 12;

  const totalCost = matCost + powerMaint + laborCost + depreciation + rdCost + interest;
  const netProfit = revenue - totalCost;
  const cashflow = netProfit + depreciation;

  state.cash = Number((state.cash + cashflow).toFixed(2));
  state.reputation = Math.round(state.reputation);

  state.lastPnl = {
    revenue, contractRev, spotRev, penalty, matCost, powerMaint, laborCost,
    depreciation, rdCost, interest, totalCost, netProfit, cashflow,
    effectiveWpm, rawCap: installedCap, utilPct
  };

  state.history.push({
    label: `Y${Math.floor((state.month - 1) / 12) + 1}M${((state.month - 1) % 12) + 1}`,
    revenue: Number(revenue.toFixed(2)),
    totalCost: Number(totalCost.toFixed(2)),
    effK: Number((effectiveWpm / 1000).toFixed(2)),
    netProfit: Number(netProfit.toFixed(2))
  });
  if (state.history.length > 18) state.history.shift();

  state.rfqs = state.rfqs.filter(r => {
    r.expiresIn -= 1;
    return r.expiresIn > 0;
  });
  if (state.rfqs.length < 3) spawnRfqsInPlace(state, rng() < 0.7 ? 2 : 1, rng);

  if (state.tempCapDebuffMonths > 0) state.tempCapDebuffMonths -= 1;
  if (state.cycleBoostMonths > 0) state.cycleBoostMonths -= 1;

  if (effectiveWpm >= TARGET_WPM && state.yieldPct >= 85 && netProfit > 0) {
    state.profitStreak += 1;
  } else {
    state.profitStreak = 0;
  }

  state.month += 1;

  if (!state.endless && !state.won && state.profitStreak >= 3) {
    state.won = true;
    return state;
  }
  if (!state.lost && state.cash < -5.0) {
    state.lost = true;
    return state;
  }

  if (enableEvents && state.month > 3 && state.month % 3 === 0 && rng() < 0.72) {
    const ev = pickNextEvent(state, rng);
    state.pendingEventId = ev.id;
    if (!state.seenEventIds.includes(ev.id)) {
      state.seenEventIds.push(ev.id);
    }
  }

  return state;
}
