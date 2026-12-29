import { describe, expect, it } from 'vitest';
import { runMonteCarloBalance } from './balance';
import type { ScenarioId } from './types';

describe('Monte Carlo Numerical Balance (300 Simulated Games)', () => {
  it('validates all 3 scenarios are realistically winnable within 84 months', () => {
    const scenarios: ScenarioId[] = ['fund', 'grassroots', 'embargo'];
    const reports = scenarios.map(id => runMonteCarloBalance(id, 100, 84));

    console.table(
      reports.map(r => ({
        剧本: r.scenarioName,
        局数: r.runs,
        胜率: `${r.winRatePct}%`,
        破产: r.bankruptcies,
        超时: r.timeouts,
        平均通关月数: r.avgWinMonth,
        平均终局现金亿: r.avgFinalCash,
        平均峰值负债亿: r.avgPeakDebt,
        平均终局产出WPM: r.avgFinalWpm
      }))
    );

    for (const r of reports) {
      expect(r.winRatePct).toBeGreaterThanOrEqual(50);
    }
  }, 30000);
});
