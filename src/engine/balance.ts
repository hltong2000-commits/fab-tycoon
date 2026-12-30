import { SCENARIOS, SUBSIDIES } from './scenarios';
import {
  borrowBankLoan,
  buyIntoSlot,
  claimSubsidy,
  cloneState,
  createInitialState,
  expandCleanroom,
  factorAccountsReceivable,
  getFabCapMetrics,
  getLoanLimit,
  getPendingEvent,
  getRecommendedStaff,
  getToolEffectiveCost,
  negotiateRfq,
  overhaulAgingTools,
  raiseEquityRound,
  repayBankLoan,
  resolvePendingEvent,
  setDefectFocus,
  setDispatchPolicy,
  setMaterialSupplier,
  setMpwEnabled,
  startKaizenProject,
  startNodeResearch,
  stepMonth,
  toggleFxHedging,
  upgradeCim,
  upgradeFacilityInfra,
  upgradeQaCertification
} from './simulation';
import type { BayId, DefectFocus, FabState, MaterialId, ScenarioId } from './types';

export interface BalanceReport {
  scenarioId: ScenarioId;
  scenarioName: string;
  runs: number;
  wins: number;
  bankruptcies: number;
  timeouts: number;
  winRatePct: number;
  avgWinMonth: number;
  avgFinalCash: number;
  avgPeakDebt: number;
  avgFinalWpm: number;
  avgGrossMarginPct: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CORE_BAYS: BayId[] = ['litho', 'etch', 'dep', 'metro', 'wet'];

function runSmartCeoDecisions(prev: FabState, rng: () => number): FabState {
  let s = cloneState(prev);

  // 1. 突发经营事件决策
  const ev = getPendingEvent(s);
  if (ev) {
    const choiceIdx = s.cash > 16 ? 0 : Math.min(ev.options.length - 1, 1);
    s = resolvePendingEvent(s, choiceIdx).state;
  }

  // 2. 申领达标产业政策补贴
  for (const sub of SUBSIDIES) {
    if (!s.claimedSubsidies[sub.id] && sub.check(s)) {
      s = claimSubsidy(s, sub.id).state;
    }
  }

  // 3. CFO 现金流与营运资金管理（AR 保理 + 套保 + 股权增资 + 银团借还）
  if (!s.finance.fxHedged && s.finance.fxRate < 7.12) {
    s = toggleFxHedging(s);
  }
  if (s.cash < 14 && s.finance.accountsReceivable >= 1.2) {
    const fac = factorAccountsReceivable(s);
    if (fac.result.ok) s = fac.state;
  }
  const upcomingCapex = s.finance.balanceSheet.committedCapex;
  if (s.cash - upcomingCapex * 0.5 < 16 && s.equityRoundsLeft > 0) {
    const eq = raiseEquityRound(s);
    if (eq.result.ok) s = eq.state;
  }
  while (
    s.cash - upcomingCapex * 0.5 < 13 &&
    !s.finance.covenants.creditLineFrozen &&
    s.debt + 15 <= getLoanLimit(s)
  ) {
    const br = borrowBankLoan(s, 15);
    if (br.result.ok) s = br.state;
    else break;
  }
  const repayThreshold = s.cleanroomCap >= 25000 ? 22 + upcomingCapex * 0.6 : 40 + upcomingCapex * 0.6;
  while (s.cash > repayThreshold && s.debt >= 15) {
    const rp = repayBankLoan(s, 15);
    if (rp.result.ok) s = rp.state;
    else break;
  }

  // 4. 精细化运营：帕累托定向攻关 + MPW 拼片 + QA 认证 + Kaizen + 厂务基建
  const p = s.ops.pareto;
  const pairs: Array<[DefectFocus, number]> = [
    ['overlay', p.overlayLoss],
    ['particle', p.particleLoss],
    ['drift', p.driftLoss],
    ['scrap', p.scrapLoss]
  ];
  pairs.sort((a, b) => b[1] - a[1]);
  if (s.ops.defectFocus !== pairs[0][0]) {
    s = setDefectFocus(s, pairs[0][0]);
  }
  if (s.month === 1) {
    for (const mId of ['wafer', 'resist', 'slurry'] as MaterialId[]) {
      s = setMaterialSupplier(s, mId, 'domestic');
    }
    s = setDispatchPolicy(s, 'bottleneck');
    s = setMpwEnabled(s, true);
  }
  if (s.ops.qa.certLevel === 'consumer' && s.yieldPct >= 70 && s.cash > 16) {
    s = upgradeQaCertification(s).state;
  } else if (s.ops.qa.certLevel === 'industrial' && s.yieldPct >= 78 && s.cash > 20) {
    s = upgradeQaCertification(s).state;
  }
  if (!s.ops.kaizenCompleted.litho_recipe && s.cash > 20) {
    s = startKaizenProject(s, 'litho_recipe').state;
  }
  if (!s.ops.kaizenCompleted.edge_die && s.cash > 22) {
    s = startKaizenProject(s, 'edge_die').state;
  }
  if (s.ops.avgHealthPct < 80 && s.cash > 12) {
    s = overhaulAgingTools(s, 80).state;
  }
  if (s.ops.infra.powerLevel === 1 && s.cash > 24) {
    s = upgradeFacilityInfra(s, 'power').state;
  }
  if (s.ops.infra.vibrationLevel === 1 && s.nodes.n20.unlocked && s.cash > 24) {
    s = upgradeFacilityInfra(s, 'vibration').state;
  }
  if (s.ops.cimLevel === 1 && s.cash > 26) {
    s = upgradeCim(s).state;
  }

  // 5. 工艺研发与按独立良率渐进调整产品结构（避免低良率先进节点盲目放量吞噬现金流！）
  if (!s.nodes.n28.unlocked && s.nodes.n28.researching === 0 && s.cash > 14) {
    s = startNodeResearch(s, 'n28').state;
  }
  if (s.nodes.n28.unlocked && !s.nodes.n20.unlocked && s.nodes.n20.researching === 0 && s.cash > 18) {
    s = startNodeResearch(s, 'n20').state;
  }

  const hasImm = s.slots.immersion.filter(x => x?.status === 'active').length > 0;
  let mix20 = 0;
  let mix28 = 0;
  if (s.nodes.n20.unlocked && hasImm) {
    mix20 = s.nodes.n20.yieldPct >= 72 ? 55 : s.nodes.n20.yieldPct >= 58 ? 25 : 10;
  }
  if (s.nodes.n28.unlocked) {
    const cap28 = 100 - mix20;
    mix28 = s.nodes.n28.yieldPct >= 72 ? Math.min(cap28, mix20 >= 50 ? 35 : 75) : Math.min(cap28, 25);
  }
  const mix55 = Math.max(0, 100 - mix20 - mix28);
  s.mix = { n55: mix55, n28: mix28, n20: mix20 };

  const minUnlockedYield = Math.min(
    s.nodes.n55.yieldPct,
    s.nodes.n28.unlocked ? s.nodes.n28.yieldPct : 100,
    s.nodes.n20.unlocked ? s.nodes.n20.yieldPct : 100
  );
  s.rdLevel = minUnlockedYield < 84 ? 2 : 1;

  // 6. 洁净室扩建至 25k（预留设备分期流动性安全垫）
  const unlockedSlots = Math.min(10, Math.floor(s.cleanroomCap / 2500));
  const minPlannedSlots = Math.min(
    ...CORE_BAYS.map(b => s.slots[b].filter(x => x !== null).length)
  );
  const freeLiquidity = s.cash - s.finance.balanceSheet.committedCapex * 0.65;
  if (
    s.cleanroomCap < 25000 &&
    !s.pipeline.some(x => x.type === 'cleanroom') &&
    minPlannedSlots >= unlockedSlots - 1 &&
    freeLiquidity >= 14
  ) {
    s = expandCleanroom(s).state;
  }

  // 7. 补齐短板机台（考虑 30/50/20 分期付款未来的现金流占用！）
  for (let round = 0; round < 3; round++) {
    let minBay: BayId = 'litho';
    let minCount = Infinity;
    for (const b of CORE_BAYS) {
      const cnt = s.slots[b].filter(x => x !== null).length;
      if (cnt < minCount) {
        minCount = cnt;
        minBay = b;
      }
    }
    if (minCount < unlockedSlots) {
      const fullCost = getToolEffectiveCost(s, minBay, true);
      const liq = s.cash - s.finance.balanceSheet.committedCapex * 0.65;
      if (liq >= fullCost * 0.75 + 7) {
        const res = buyIntoSlot(s, minBay, minCount, true);
        if (res.result.ok) s = res.state;
        else break;
      } else {
        break;
      }
    } else {
      break;
    }
  }

  // 8. 采购浸润式光刻机
  const immPlanned = s.slots.immersion.filter(x => x !== null).length;
  if ((s.nodes.n20.unlocked || s.nodes.n20.researching > 0) && immPlanned < 3) {
    const immCost = getToolEffectiveCost(s, 'immersion', true);
    const liq = s.cash - s.finance.balanceSheet.committedCapex * 0.65;
    if (liq >= immCost * 0.8 + 8) {
      const res = buyIntoSlot(s, 'immersion', immPlanned, true);
      if (res.result.ok) s = res.state;
    }
  }

  // 9. 人员配齐与合约签约（核对对应节点独立良率！）
  const { installedCap } = getFabCapMetrics(s);
  s.staff = getRecommendedStaff(installedCap);

  const estGoodCap = Math.round(installedCap * (s.yieldPct / 100));
  let contracted = s.contracts.reduce((sum, c) => sum + c.wpm, 0);
  for (const r of [...s.rfqs]) {
    const nodeYield = s.nodes[r.nodeKey].yieldPct;
    if (r.minYield <= nodeYield + 5 && contracted + r.wpm <= estGoodCap * 0.92) {
      if (r.nodeKey === 'n20' && s.slots.immersion.filter(x => x?.status === 'active').length === 0) {
        continue;
      }
      s = negotiateRfq(s, r.id, 'lta', rng).state;
      contracted += r.wpm;
    }
  }

  return s;
}

export function runMonteCarloBalance(
  scenarioId: ScenarioId,
  runs = 100,
  maxMonths = 84
): BalanceReport {
  let wins = 0;
  let bankruptcies = 0;
  let timeouts = 0;
  let sumWinMonth = 0;
  let sumFinalCash = 0;
  let sumPeakDebt = 0;
  let sumFinalWpm = 0;
  let sumGrossMargin = 0;

  for (let i = 0; i < runs; i++) {
    const rng = mulberry32(202601 + i * 7919 + scenarioId.length * 131);
    let s = createInitialState(scenarioId, rng);
    let peakDebt = 0;
    let firstMilestoneMonth = 0;

    for (let m = 0; m < maxMonths; m++) {
      s = runSmartCeoDecisions(s, rng);
      s = stepMonth(s, rng, true);
      if (s.debt > peakDebt) peakDebt = s.debt;
      if (s.won && firstMilestoneMonth === 0) {
        firstMilestoneMonth = s.month - 1;
        break;
      }
      if (s.lost) break;
    }

    if (s.won) {
      wins += 1;
      sumWinMonth += firstMilestoneMonth;
    } else if (s.lost) {
      bankruptcies += 1;
    } else {
      timeouts += 1;
    }
    sumFinalCash += s.cash;
    sumPeakDebt += peakDebt;
    sumFinalWpm += s.lastPnl.effectiveWpm;
    sumGrossMargin += s.lastPnl.grossMarginPct;
  }

  return {
    scenarioId,
    scenarioName: SCENARIOS[scenarioId].name,
    runs,
    wins,
    bankruptcies,
    timeouts,
    winRatePct: Number(((wins / runs) * 100).toFixed(1)),
    avgWinMonth: wins > 0 ? Number((sumWinMonth / wins).toFixed(1)) : 0,
    avgFinalCash: Number((sumFinalCash / runs).toFixed(1)),
    avgPeakDebt: Number((sumPeakDebt / runs).toFixed(1)),
    avgFinalWpm: Math.round(sumFinalWpm / runs),
    avgGrossMarginPct: Number((sumGrossMargin / runs).toFixed(1))
  };
}
