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
  resolvePendingEvent,
  startNodeResearch,
  stepMonth
} from './simulation';

const fixedRng = () => 0.35;

describe('Fab Tycoon Simulation Core (Scenarios + 30 Events)', () => {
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
    expect(getYieldCeiling(s)).toBeGreaterThanOrEqual(91.0);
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
    // 推进至触发事件（month 6 -> %3===0且rng=0.35<0.72）
    for (let i = 0; i < 6; i++) {
      if (s.pendingEventId) break;
      s = stepMonth(s, fixedRng, true);
    }
    const ev = getPendingEvent(s);
    expect(ev).not.toBeNull();
    // 验证状态完全可 JSON 序列化存档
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

    // 未达标不可申领补贴
    expect(claimSubsidy(s, 'sub_10k').result.ok).toBe(false);
  });
});
