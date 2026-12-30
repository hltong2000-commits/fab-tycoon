import { describe, expect, it } from 'vitest';
import { SEMICONDUCTOR_EVENTS } from './events';
import { SCENARIOS } from './scenarios';
import {
  applyDebtRestructuring,
  borrowBankLoan,
  buyIntoSlot,
  claimSubsidy,
  createInitialState,
  expandCleanroom,
  factorAccountsReceivable,
  getFabCapMetrics,
  getPendingEvent,
  getYieldCeiling,
  negotiateRfq,
  overhaulSlot,
  resolvePendingEvent,
  setMaterialSupplier,
  setMpwEnabled,
  setPmPolicy,
  setQaInspection,
  setSalaryTier,
  startKaizenProject,
  startNodeResearch,
  stepMonth,
  stockpileMaterial,
  toggleFxHedging,
  upgradeCim,
  upgradeFacilityInfra,
  upgradeQaCertification
} from './simulation';

const fixedRng = () => 0.35;

describe('Fab Tycoon Simulation Core (Realistic Corporate Foundry Operations + 40 Events)', () => {
  it('provides exactly 3 distinct starter scenarios and 40 unique business/industry events', () => {
    expect(Object.keys(SCENARIOS)).toEqual(['fund', 'grassroots', 'embargo']);
    expect(SEMICONDUCTOR_EVENTS.length).toBe(40);
    const ids = new Set(SEMICONDUCTOR_EVENTS.map(e => e.id));
    expect(ids.size).toBe(40);
  });

  it('enforces embargo scenario ban on new lithography and grants domestic yield bonus', () => {
    const s = createInitialState('embargo', fixedRng);
    expect(s.cash).toBe(34.0);
    expect(buyIntoSlot(s, 'litho', 1, false).result.ok).toBe(false);
    expect(buyIntoSlot(s, 'litho', 1, true).result.ok).toBe(true);
    expect(getYieldCeiling(s)).toBeGreaterThanOrEqual(89.5);
  });

  it('implements 30/50/20 CapEx milestone installments and pays them on Move-in and FAC', () => {
    let s = createInitialState('fund', fixedRng);
    const startCash = s.cash;
    const res = buyIntoSlot(s, 'litho', 1, true); // altCost = 3.1 亿
    expect(res.result.ok).toBe(true);
    s = res.state;

    // 30% upfront = 0.93 亿
    expect(s.cash).toBeCloseTo(startCash - 0.93, 1);
    expect(s.finance.capexSchedule.length).toBe(2);
    expect(s.finance.balanceSheet.committedCapex).toBeCloseTo(2.17, 1);

    // 推进 4 个月（litho lead=4），两笔分期款全部兑付且机台上线
    let totalInstallmentPaid = 0;
    for (let i = 0; i < 4; i++) {
      s = stepMonth(s, fixedRng, false);
      totalInstallmentPaid += s.lastPnl.capexPaidThisMonth;
    }
    expect(totalInstallmentPaid).toBeCloseTo(2.17, 1);
    expect(s.finance.capexSchedule.length).toBe(0);
    expect(s.slots.litho[1]?.status).toBe('active');
  });

  it('tracks AR working capital aging, AR factoring, FX hedging, balance sheet, and quarterly board reports', () => {
    let s = createInitialState('fund', fixedRng);
    s = toggleFxHedging(s);
    expect(s.finance.fxHedged).toBe(true);

    // 推进 3 个月生成首份季报与应收账款
    for (let i = 0; i < 3; i++) {
      s = stepMonth(s, fixedRng, false);
    }
    expect(s.finance.quarterlyReports.length).toBe(1);
    expect(s.finance.quarterlyReports[0].quarterLabel).toBe('Y1 Q1');
    expect(s.finance.accountsReceivable).toBeGreaterThan(0);

    // 验证资产负债表恒等式 Assets = Liabilities + Equity
    const bs = s.finance.balanceSheet;
    expect(bs.totalAssets).toBeCloseTo(bs.totalLiabilities + bs.equity, 1);

    // 执行 AR 保理贴现立刻增加现金
    const cashBeforeFactor = s.cash;
    const arBeforeFactor = s.finance.accountsReceivable;
    const fac = factorAccountsReceivable(s);
    if (arBeforeFactor >= 0.35) {
      expect(fac.result.ok).toBe(true);
      expect(fac.state.cash).toBeGreaterThan(cashBeforeFactor);
      expect(fac.state.finance.accountsReceivable).toBeLessThan(arBeforeFactor);
    }
  });

  it('maintains independent per-node yield learning curves and node unit economics', () => {
    let s = createInitialState('fund', fixedRng);
    s = startNodeResearch(s, 'n28').state;
    for (let i = 0; i < 5; i++) {
      s = stepMonth(s, fixedRng, false);
    }
    expect(s.nodes.n28.unlocked).toBe(true);
    // 55nm 已经爬坡到较高良率，而刚解锁的 28nm 独立良率仍处于低位爬坡期
    expect(s.nodes.n55.yieldPct).toBeGreaterThan(s.nodes.n28.yieldPct + 10);
    expect(s.finance.nodeEconomics.n55.unitCostUsd).toBeGreaterThan(0);
    expect(s.finance.nodeEconomics.n28.unitCostUsd).toBeGreaterThan(0);
  });

  it('enforces bank covenants freeze and supports syndicate debt restructuring instead of forced arcade game-over', () => {
    let s = createInitialState('grassroots', fixedRng);
    // 模拟高杠杆与现金危机
    s.debt = 52;
    s.cash = -9.0;
    s.lost = true;
    const res = applyDebtRestructuring(s);
    expect(res.result.ok).toBe(true);
    expect(res.state.lost).toBe(false);
    expect(res.state.cash).toBeGreaterThan(10);

    // 若触发授信冻结则禁止新增银行贷款
    const frozenState = res.state;
    frozenState.finance.covenants.creditLineFrozen = true;
    expect(borrowBankLoan(frozenState, 15).result.ok).toBe(false);
  });

  it('tracks equipment wear, overhaul, utilities, vibration VC upgrades, and material suppliers', () => {
    let s = createInitialState('fund', fixedRng);
    s = setPmPolicy(s, 'minimal');
    for (let i = 0; i < 4; i++) {
      s = stepMonth(s, fixedRng, false);
    }
    const litho0 = s.slots.litho[0]!;
    expect(litho0.health).toBeLessThan(90);
    expect(s.ops.wipWafers).toBeGreaterThan(0);
    expect(s.ops.cycleTimeDays).toBeGreaterThan(30);
    expect(s.ops.infra.peakPowerMw).toBeGreaterThan(6);
    expect(s.ops.infra.upwTonsPerDay).toBeGreaterThan(800);

    const ov = overhaulSlot(s, 'litho', 0);
    expect(ov.result.ok).toBe(true);
    s = ov.state;
    expect(s.slots.litho[0]!.health).toBe(100);

    const yBefore = getYieldCeiling(s);
    s = upgradeFacilityInfra(s, 'power').state;
    s = upgradeFacilityInfra(s, 'water').state;
    s = upgradeFacilityInfra(s, 'vibration').state;
    s = upgradeFacilityInfra(s, 'gas_ehs').state;
    s = upgradeCim(s).state;
    expect(s.ops.infra.powerLevel).toBe(2);
    expect(s.ops.infra.waterRecyclePct).toBe(75);
    expect(s.ops.infra.vibrationUmPerSec).toBe(6.2);
    expect(s.ops.infra.gasEhsLevel).toBe(2);
    expect(s.ops.cimLevel).toBe(2);
    expect(getYieldCeiling(s)).toBeGreaterThan(yBefore);

    s = setMaterialSupplier(s, 'wafer', 'domestic');
    expect(s.ops.materials.wafer.supplier).toBe('domestic');
    const stockBefore = s.ops.materials.wafer.monthsCover;
    const sp = stockpileMaterial(s, 'wafer', 2.0);
    expect(sp.result.ok).toBe(true);
    expect(sp.state.ops.materials.wafer.monthsCover).toBeGreaterThan(stockBefore);
  });

  it('supports MPW shuttle, QA certifications, Kaizen projects, salary tiers, and competitor tracking', () => {
    let s = createInitialState('fund', fixedRng);
    s = setMpwEnabled(s, true);
    s = setQaInspection(s, 'full_burnin');
    s = setSalaryTier(s, 'generous');

    const kz = startKaizenProject(s, 'edge_die');
    expect(kz.result.ok).toBe(true);
    s = kz.state;

    for (let i = 0; i < 3; i++) {
      s = stepMonth(s, fixedRng, false);
    }
    expect(s.ops.kaizenCompleted.edge_die).toBe(true);
    expect(s.ops.qa.lastMpwRevenue).toBeGreaterThan(0);
    expect(s.ops.competitors.length).toBe(3);
    expect(s.ops.infra.safeDaysStreak).toBeGreaterThanOrEqual(120);

    s.yieldPct = 72;
    const cert = upgradeQaCertification(s);
    expect(cert.result.ok).toBe(true);
    expect(cert.state.ops.qa.certLevel).toBe('industrial');
  });

  it('places tools into cleanroom slots and brings them online after lead time', () => {
    let s = createInitialState('fund', fixedRng);
    const bays = ['litho', 'etch', 'dep', 'metro', 'wet'] as const;
    for (const b of bays) {
      const res = buyIntoSlot(s, b, 1, true);
      expect(res.result.ok).toBe(true);
      s = res.state;
    }
    for (let i = 0; i < 4; i++) {
      s = stepMonth(s, fixedRng, false);
    }
    expect(getFabCapMetrics(s).installedCap).toBe(5000);
  });

  it('triggers and resolves semiconductor events without breaking serialization', () => {
    let s = createInitialState('grassroots', fixedRng);
    for (let i = 0; i < 6; i++) {
      if (s.pendingEventId) break;
      s = stepMonth(s, fixedRng, true);
    }
    const ev = getPendingEvent(s);
    expect(ev).not.toBeNull();
    expect(() => JSON.stringify(s)).not.toThrow();

    const resolved = resolvePendingEvent(s, 0);
    expect(resolved.result.ok).toBe(true);
    expect(resolved.state.pendingEventId).toBeNull();
  });

  it('supports cleanroom expansion, LTA prepayment negotiation, and subsidies', () => {
    let s = createInitialState('fund', fixedRng);
    const exp = expandCleanroom(s);
    expect(exp.result.ok).toBe(true);
    s = exp.state;
    for (let i = 0; i < 3; i++) s = stepMonth(s, fixedRng, false);
    expect(s.cleanroomCap).toBe(10000);

    const cashBeforeLta = s.cash;
    const rfqId = s.rfqs[0].id;
    s = negotiateRfq(s, rfqId, 'lta', fixedRng).state;
    expect(s.contracts[0].isLta).toBe(true);
    expect(s.cash).toBeGreaterThan(cashBeforeLta); // 客户 LTA 预付定金到账
    expect(claimSubsidy(s, 'sub_10k').result.ok).toBe(false);
  });
});
