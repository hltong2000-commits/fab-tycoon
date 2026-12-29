import {
  BAYS,
  CLEANROOM_BUILD_MONTHS,
  CLEANROOM_STEP_COST,
  CLEANROOM_STEP_WPM,
  FABLESS_CLIENTS,
  FX_RATE,
  MAX_CLEANROOM_WPM,
  NODES,
  RD_LEVELS,
  STAFF_ROLES,
  TARGET_WPM
} from './constants';
import { pickNextEvent, SEMICONDUCTOR_EVENTS } from './events';
import { SCENARIOS, SUBSIDIES } from './scenarios';
import type {
  ActionResult,
  BayId,
  FabCapMetrics,
  FabEvent,
  FabState,
  NodeId,
  RfqAction,
  ScenarioId,
  StaffRoleId,
  ToolSlot
} from './types';

export function cloneState(state: FabState): FabState {
  return structuredClone(state);
}

export function appendLog(state: FabState, msg: string): void {
  const y = Math.floor((state.month - 1) / 12) + 1;
  const m = ((state.month - 1) % 12) + 1;
  state.logs.unshift(`[Y${y} M${m}] ${msg}`);
  if (state.logs.length > 50) state.logs.pop();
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
  slots.litho[0] = { status: 'active', isAlt: allAlt, monthsLeft: 0 };
  slots.etch[0] = { status: 'active', isAlt: true, monthsLeft: 0 };
  slots.dep[0] = { status: 'active', isAlt: allAlt, monthsLeft: 0 };
  slots.metro[0] = { status: 'active', isAlt: true, monthsLeft: 0 };
  slots.wet[0] = { status: 'active', isAlt: allAlt, monthsLeft: 0 };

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
      `[Y1 M1] 启动剧本【${sc.name}（${sc.difficulty}）】！初始现金 ${sc.initialCash.toFixed(1)} 亿元，目标 20,000 WPM 连续盈利。`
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
  const raw = 94.0 - altRatio * 4.5 + altRatio * sc.altYieldBonus;
  return Number(Math.min(95.0, raw).toFixed(1));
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

  state.slots[bayId][slotIndex] = { status: 'building', isAlt, monthsLeft: bay.lead };
  appendLog(state, `在【${bay.short} #${slotIndex + 1}】摆放${isAlt ? bay.altLabel : '全新一线机台'}（-${cost}亿，${bay.lead}月通线）。`);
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

export function stepMonth(
  prev: FabState,
  rng: () => number = Math.random,
  enableEvents = true
): FabState {
  if (prev.lost || prev.pendingEventId) return prev;
  const state = cloneState(prev);

  // 1. 推进在建机台
  for (const b of BAYS) {
    state.slots[b.id].forEach((slot, idx) => {
      if (slot && slot.status === 'building') {
        slot.monthsLeft -= 1;
        if (slot.monthsLeft <= 0) {
          slot.status = 'active';
          slot.monthsLeft = 0;
          appendLog(state, `【机台通线】${b.short} #${idx + 1} 号位完成 Hook-up 投产！`);
        }
      }
    });
  }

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

  // 3. 产能、良率与人效
  const { installedCap, immersionCap } = getFabCapMetrics(state);
  const { oeeEff, pieRatio } = getStaffEfficiency(state, installedCap);
  const cycle = getCycleFactor(state);

  const rdObj = RD_LEVELS[state.rdLevel];
  const yCap = getYieldCeiling(state);
  const gap = Math.max(0, yCap - state.yieldPct);
  const gain = Math.min(gap, rdObj.speed * pieRatio * (0.45 + 0.55 * (gap / 30)));
  state.yieldPct = Number(Math.min(yCap, state.yieldPct + gain).toFixed(1));
  const yieldFrac = state.yieldPct / 100;

  const maxStartCap = Math.round(installedCap * Math.min(0.97, 0.94 * oeeEff));
  const max20StartCap = Math.round(immersionCap * Math.min(0.97, 0.94 * oeeEff));

  // 4. 合约交付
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
      penalty += ((c.wpm - deliveredGood) * c.priceUsd * 0.25 * FX_RATE) / 1e8;
      state.reputation = Math.max(15, state.reputation - 2);
    } else if (state.yieldPct < c.minYield) {
      penalty += rev * 0.12;
      state.reputation = Math.max(15, state.reputation - 1);
    } else {
      state.reputation = Math.min(100, state.reputation + 0.5);
    }

    c.monthsLeft -= 1;
    if (c.monthsLeft > 0) nextContracts.push(c);
  }
  state.contracts = nextContracts;

  // 5. 富余现货消化
  const spotDemandRatio = Math.min(0.95, Math.max(0.55, 0.80 + cycle * 0.6));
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
  const utilPct = installedCap > 0 ? totalStart / installedCap : 0;
  const effectiveWpm = Math.round(totalStart * yieldFrac);

  const spotP55 = (NODES.n55.aspUsd * (1 + cycle * NODES.n55.cycleBeta) * 0.90 * FX_RATE) / 1e8;
  const spotP28 = (NODES.n28.aspUsd * (1 + cycle * NODES.n28.cycleBeta) * 0.90 * FX_RATE) / 1e8;
  const spotP20 = (NODES.n20.aspUsd * (1 + cycle * NODES.n20.cycleBeta) * 0.90 * FX_RATE) / 1e8;
  const spotRev = (s55 * spotP55 + s28 * spotP28 + s20 * spotP20) * yieldFrac;

  const revenue = Math.max(0, contractRev + spotRev - penalty);
  const matCost =
    (usedW55 * NODES.n55.matCostPerW + usedW28 * NODES.n28.matCostPerW + usedW20 * NODES.n20.matCostPerW) *
    state.matCostMult;

  const altRatio = state.stats.altCount / Math.max(1, state.stats.newCount + state.stats.altCount);
  const powerMaint = (installedCap / 20000) * (0.14 + 0.10 * utilPct) * (1 + altRatio * 0.15);
  const laborCost = STAFF_ROLES.reduce((sum, r) => sum + state.staff[r.id] * r.salaryPerMonth, 0);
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

  // 每 3 个月触发一次随机行业事件（不重复优先）
  if (enableEvents && state.month > 3 && state.month % 3 === 0 && rng() < 0.72) {
    const ev = pickNextEvent(state, rng);
    state.pendingEventId = ev.id;
    if (!state.seenEventIds.includes(ev.id)) {
      state.seenEventIds.push(ev.id);
    }
  }

  return state;
}
