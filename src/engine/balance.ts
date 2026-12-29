import { SCENARIOS, SUBSIDIES } from './scenarios';
import {
  buyIntoSlot,
  claimSubsidy,
  cloneState,
  createInitialState,
  expandCleanroom,
  getFabCapMetrics,
  getLoanLimit,
  getPendingEvent,
  getRecommendedStaff,
  getToolEffectiveCost,
  negotiateRfq,
  overhaulAgingTools,
  resolvePendingEvent,
  setDefectFocus,
  setDispatchPolicy,
  setMaterialSupplier,
  setMpwEnabled,
  startKaizenProject,
  startNodeResearch,
  stepMonth,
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

  // 1. 突发事件决策
  const ev = getPendingEvent(s);
  if (ev) {
    const choiceIdx = s.cash > 16 ? 0 : Math.min(ev.options.length - 1, 1);
    s = resolvePendingEvent(s, choiceIdx).state;
  }

  // 2. 申领达标补贴
  for (const sub of SUBSIDIES) {
    if (!s.claimedSubsidies[sub.id] && sub.check(s)) {
      s = claimSubsidy(s, sub.id).state;
    }
  }

  // 3. 融资与还债（满产后积极还贷压降月息）
  if (s.cash < 18 && s.equityRoundsLeft > 0) {
    s.equityRoundsLeft -= 1;
    s.cash = Number((s.cash + 25).toFixed(2));
  }
  while (s.cash < 14 && s.debt + 15 <= getLoanLimit(s)) {
    s.debt += 15;
    s.cash = Number((s.cash + 15).toFixed(2));
  }
  const repayThreshold = s.cleanroomCap >= 25000 ? 24 : 42;
  while (s.cash > repayThreshold && s.debt >= 15) {
    s.debt -= 15;
    s.cash = Number((s.cash - 15).toFixed(2));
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
  // 良率达标且资金允许时考取工业/车规认证拿高溢价
  if (s.ops.qa.certLevel === 'consumer' && s.yieldPct >= 70 && s.cash > 16) {
    s = upgradeQaCertification(s).state;
  } else if (s.ops.qa.certLevel === 'industrial' && s.yieldPct >= 78 && s.cash > 20) {
    s = upgradeQaCertification(s).state;
  }
  // 立项高回报 Kaizen（光刻吞吐 +6%、边缘良率 +1.8%）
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

  // 5. 工艺研发与产品结构
  if (!s.nodes.n28.unlocked && s.nodes.n28.researching === 0 && s.cash > 12) {
    s = startNodeResearch(s, 'n28').state;
  }
  if (s.nodes.n28.unlocked && !s.nodes.n20.unlocked && s.nodes.n20.researching === 0 && s.cash > 16) {
    s = startNodeResearch(s, 'n20').state;
  }
  s.mix = {
    n55: s.nodes.n20.unlocked ? 10 : s.nodes.n28.unlocked ? 25 : 100,
    n28: s.nodes.n28.unlocked ? (s.nodes.n20.unlocked ? 30 : 75) : 0,
    n20: s.nodes.n20.unlocked ? 60 : 0
  };
  s.rdLevel = s.yieldPct < 86 ? 2 : 1;

  // 6. 洁净室扩建至 25k
  const unlockedSlots = Math.min(10, Math.floor(s.cleanroomCap / 2500));
  const minPlannedSlots = Math.min(
    ...CORE_BAYS.map(b => s.slots[b].filter(x => x !== null).length)
  );
  if (
    s.cleanroomCap < 25000 &&
    !s.pipeline.some(x => x.type === 'cleanroom') &&
    minPlannedSlots >= unlockedSlots - 1 &&
    s.cash >= 16
  ) {
    s = expandCleanroom(s).state;
  }

  // 7. 补齐短板机台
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
      const cost = getToolEffectiveCost(s, minBay, true);
      if (s.cash >= cost + 8) {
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
    if (s.cash >= immCost + 10) {
      const res = buyIntoSlot(s, 'immersion', immPlanned, true);
      if (res.result.ok) s = res.state;
    }
  }

  // 9. 人员配齐与合约签约
  const { installedCap } = getFabCapMetrics(s);
  s.staff = getRecommendedStaff(installedCap);

  const estGoodCap = Math.round(installedCap * (s.yieldPct / 100));
  let contracted = s.contracts.reduce((sum, c) => sum + c.wpm, 0);
  for (const r of [...s.rfqs]) {
    if (r.minYield <= s.yieldPct + 4 && contracted + r.wpm <= estGoodCap * 0.95) {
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

  for (let i = 0; i < runs; i++) {
    const rng = mulberry32(202601 + i * 7919 + scenarioId.length * 131);
    let s = createInitialState(scenarioId, rng);
    let peakDebt = 0;

    for (let m = 0; m < maxMonths; m++) {
      s = runSmartCeoDecisions(s, rng);
      s = stepMonth(s, rng, true);
      if (s.debt > peakDebt) peakDebt = s.debt;
      if (s.won || s.lost) break;
    }

    if (s.won) {
      wins += 1;
      sumWinMonth += s.month - 1;
    } else if (s.lost) {
      bankruptcies += 1;
    } else {
      timeouts += 1;
    }
    sumFinalCash += s.cash;
    sumPeakDebt += peakDebt;
    sumFinalWpm += s.lastPnl.effectiveWpm;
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
    avgFinalWpm: Math.round(sumFinalWpm / runs)
  };
}
