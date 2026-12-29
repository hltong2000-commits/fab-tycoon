import { describe, expect, it } from 'vitest';
import { SEMICONDUCTOR_EVENTS } from './events';
import { SCENARIOS } from './scenarios';
import {
  buyIntoSlot,
  claimSubsidy,
  createInitialState,
  expandCleanroom,
  getFabCapMetrics,
  getPendingEvent,
  getYieldCeiling,
  negotiateRfq,
  overhaulSlot,
  resolvePendingEvent,
  setMaterialSupplier,
  setPmPolicy,
  startNodeResearch,
  stepMonth,
  stockpileMaterial,
  upgradeCim,
  upgradeFacilityInfra
} from './simulation';

const fixedRng = () => 0.35;

describe('Fab Tycoon Simulation Core (Scenarios + 30 Events + Granular Fab Ops)', () => {
  it('provides exactly 3 distinct starter scenarios and 30 unique semiconductor events', () => {
    expect(Object.keys(SCENARIOS)).toEqual(['fund', 'grassroots', 'embargo']);
    expect(SEMICONDUCTOR_EVENTS.length).toBe(30);
    const ids = new Set(SEMICONDUCTOR_EVENTS.map(e => e.id));
    expect(ids.size).toBe(30);
  });

  it('enforces embargo scenario ban on new lithography and grants domestic yield bonus', () => {
    const s = createInitialState('embargo', fixedRng);
    expect(s.cash).toBe(34.0);
    expect(buyIntoSlot(s, 'litho', 1, false).result.ok).toBe(false);
    expect(buyIntoSlot(s, 'litho', 1, true).result.ok).toBe(true);
    expect(getYieldCeiling(s)).toBeGreaterThanOrEqual(89.5);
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

    // 单机大修恢复 100% 健康度
    const ov = overhaulSlot(s, 'litho', 0);
    expect(ov.result.ok).toBe(true);
    s = ov.state;
    expect(s.slots.litho[0]!.health).toBe(100);

    // 升级电力、超纯水、VC-D 防微振与 CIM L2
    const yBefore = getYieldCeiling(s);
    s = upgradeFacilityInfra(s, 'power').state;
    s = upgradeFacilityInfra(s, 'water').state;
    s = upgradeFacilityInfra(s, 'vibration').state;
    s = upgradeCim(s).state;
    expect(s.ops.infra.powerLevel).toBe(2);
    expect(s.ops.infra.waterRecyclePct).toBe(75);
    expect(s.ops.infra.vibrationUmPerSec).toBe(6.2);
    expect(s.ops.cimLevel).toBe(2);
    expect(getYieldCeiling(s)).toBeGreaterThan(yBefore);

    // 切换耗材供应商 & 囤货
    s = setMaterialSupplier(s, 'wafer', 'domestic');
    expect(s.ops.materials.wafer.supplier).toBe('domestic');
    const stockBefore = s.ops.materials.wafer.monthsCover;
    const sp = stockpileMaterial(s, 'wafer', 2.0);
    expect(sp.result.ok).toBe(true);
    expect(sp.state.ops.materials.wafer.monthsCover).toBeGreaterThan(stockBefore);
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

  it('supports cleanroom expansion, LTA negotiation, 28nm research, and subsidies', () => {
    let s = createInitialState('fund', fixedRng);
    const exp = expandCleanroom(s);
    expect(exp.result.ok).toBe(true);
    s = exp.state;
    for (let i = 0; i < 3; i++) s = stepMonth(s, fixedRng, false);
    expect(s.cleanroomCap).toBe(10000);

    const rfqId = s.rfqs[0].id;
    s = negotiateRfq(s, rfqId, 'lta', fixedRng).state;
    expect(s.contracts[0].isLta).toBe(true);

    s = startNodeResearch(s, 'n28').state;
    for (let i = 0; i < 4; i++) s = stepMonth(s, fixedRng, false);
    expect(s.nodes.n28.unlocked).toBe(true);
    expect(claimSubsidy(s, 'sub_10k').result.ok).toBe(false);
  });
});
