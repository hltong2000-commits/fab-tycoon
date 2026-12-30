import { describe, expect, it } from 'vitest';
import { runMonteCarloBalance } from './balance';
import type { ScenarioId } from './types';

describe('Monte Carlo Corporate Operations Stress Test (300 Multi-Year Simulations)', () => {
  it('validates all 3 corporate scenarios achieve 20k sustainable profitability within 84 months', () => {
    const scenarios: ScenarioId[] = ['fund', 'grassroots', 'embargo'];
    const reports = scenarios.map(id => runMonteCarloBalance(id, 100, 84));

    console.table(
      reports.map(r => ({
        初始资本背景: r.scenarioName,
        模拟样本: r.runs,
        达标率: `${r.winRatePct}%`,
        流动性危机: r.bankruptcies,
        未达20k: r.timeouts,
        平均达标月数: r.avgWinMonth,
        平均毛利率: `${r.avgGrossMarginPct}%`,
        平均终局现金亿: r.avgFinalCash,
        平均峰值负债亿: r.avgPeakDebt,
        平均终局产出WPM: r.avgFinalWpm
      }))
    );

    for (const r of reports) {
      expect(r.winRatePct).toBeGreaterThanOrEqual(50);
    }
  }, 60000);
});
