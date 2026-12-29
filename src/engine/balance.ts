import { BAYS } from './constants';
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
  resolvePendingEvent,
  startNodeResearch,
  stepMonth
} from './simulation';
import type { BayId, FabState, ScenarioId } from './types';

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

/** 确定性伪随机数（Mulberry32），确保平衡测试可复现 */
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

/** 模拟一位理性 CEO 的月度经营决策策略 */
function runSmartCeoDecisions(prev: FabState, rng: () => number): FabState {
  let s = cloneState(prev);

  // 1. 处理突发事件：现金充裕时选最优/第一方案，现金偏紧时优先选低成本或拿补贴方案
  const ev = getPendingEvent(s);
  if (ev) {
    const choiceIdx = s.cash > 16 ? 0 : Math.min(ev.options.length - 1, 1);
    s = resolvePendingEvent(s, choiceIdx).state;
  }

  // 2. 自动申领所有已达标的里程碑补贴
  for (const sub of SUBSIDIES) {
    if (!s.claimedSubsidies[sub.id] && sub.check(s)) {
      s = claimSubsidy(s, sub.id).state;
    }
  }

  // 3. 融资与还债管理（守住现金安全垫）
  if (s.cash < 18 && s.equityRoundsLeft > 0) {
    s.equityRoundsLeft -= 1;
    s.cash = Number((s.cash + 25).toFixed(2));
  }
  while (s.cash < 14 && s.debt + 15 <= getLoanLimit(s)) {
    s.debt += 15;
    s.cash = Number((s.cash + 15).toFixed(2));
  }
  if (s.cash > 42 && s.debt >= 15) {
    s.debt -= 15;
    s.cash = Number((s.cash - 15).toFixed(2));
  }

  // 4. 工艺研发与产品结构升级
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

  // 5. 洁净室扩建（预判至 25,000 WPM，确保有效良品能突破 20,000）
  const unlockedSlots = Math.min(10, Math.floor(s.cleanroomCap / 2500));
  const minPlannedSlots = Math.min(
    ...CORE_BAYS.map(b => s.slots[b].filter(x => x !== null).length)
  );
  if (
    s.cleanroomCap < 25000 &&
    !s.pipeline.some(p => p.type === 'cleanroom') &&
    minPlannedSlots >= unlockedSlots - 1 &&
    s.cash >= 16
  ) {
    s = expandCleanroom(s).state;
  }

  // 6. 优先补齐短板工段机台（采取国产/二手为主的稳健控折旧路线）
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

  // 7. 20nm 解锁或即将解锁时，采购 3 套浸润式光刻机（15k 20nm 产能）
  const immPlanned = s.slots.immersion.filter(x => x !== null).length;
  if ((s.nodes.n20.unlocked || s.nodes.n20.researching > 0) && immPlanned < 3) {
    const immCost = getToolEffectiveCost(s, 'immersion', true);
    if (s.cash >= immCost + 10) {
      const res = buyIntoSlot(s, 'immersion', immPlanned, true);
      if (res.result.ok) s = res.state;
    }
  }

  // 8. 人员编制自动跟随装机容量配齐
  const { installedCap } = getFabCapMetrics(s);
  s.staff = getRecommendedStaff(installedCap);

  // 9. 客户 RFQ 谈判：不超卖前提下优先签 LTA 长约抗周期
  const estGoodCap = Math.round(installedCap * (s.yieldPct / 100));
  let contracted = s.contracts.reduce((sum, c) => sum + c.wpm, 0);
  const rfqCopy = [...s.rfqs];
  for (const r of rfqCopy) {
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
