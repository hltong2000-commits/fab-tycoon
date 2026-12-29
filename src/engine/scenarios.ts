import type { FabState, ScenarioConfig, ScenarioId } from './types';

export const SCENARIOS: Record<ScenarioId, ScenarioConfig> = {
  fund: {
    id: 'fund',
    name: '产业基金护航',
    difficulty: '标准',
    tagline: '资金与政策均衡，从 55nm 稳步迈向 20nm 利基存储龙头',
    description:
      '由地方产投联合产业基金发起，初始资金充裕、供应链正常，适合体验 12 英寸存储厂完整的建厂、爬坡、跨周期盈利闭环。',
    initialCash: 55.0,
    initialReputation: 70,
    equityRounds: 3,
    altCostMult: 1.0,
    subsidyMult: 1.0,
    altYieldBonus: 0,
    banNewLitho: false,
    initialAllAlt: false
  },
  grassroots: {
    id: 'grassroots',
    name: '草根二手起家',
    difficulty: '困难',
    tagline: '仅 28 亿启动资金，靠淘二手翻新机台与极限现金流杀出血路',
    description:
      '民营存储老兵带队创业，钱少融资难，但团队极度擅长淘换二手与国产设备（国产/二手采购成本额外享 92 折）。稍有不慎便会折旧断链。',
    initialCash: 28.0,
    initialReputation: 56,
    equityRounds: 1,
    altCostMult: 0.92,
    subsidyMult: 1.0,
    altYieldBonus: 0.5,
    banNewLitho: false,
    initialAllAlt: true
  },
  embargo: {
    id: 'embargo',
    name: '极限国产替代',
    difficulty: '专家',
    tagline: '海外全新光刻断供！资金偏紧下全靠国产/翻新设备与政策奖补破局 20nm',
    description:
      '遭遇海外一线光刻机禁运（无法采购全新一线光刻与 ArF-i），初始资金与融资受限，但享有 1.4 倍政策补贴与国产工艺联合攻关良率加成（+1.5%）。',
    initialCash: 34.0,
    initialReputation: 60,
    equityRounds: 1,
    altCostMult: 1.0,
    subsidyMult: 1.4,
    altYieldBonus: 1.5,
    banNewLitho: true,
    initialAllAlt: true
  }
};

export interface SubsidyConfig {
  id: string;
  title: string;
  reqText: string;
  baseReward: number;
  check: (s: FabState) => boolean;
}

export const SUBSIDIES: SubsidyConfig[] = [
  {
    id: 'sub_10k',
    title: '一期 10k WPM 达产奖补',
    reqText: '有效月产出 ≥ 10,000 片',
    baseReward: 8.0,
    check: s => s.lastPnl.effectiveWpm >= 10000
  },
  {
    id: 'sub_dom',
    title: '设备国产化示范专项补贴',
    reqText: '累计机台 ≥ 12 套且国产/二手占比 ≥ 50%',
    baseReward: 10.0,
    check: s =>
      s.stats.newCount + s.stats.altCount >= 12 &&
      s.stats.altCount / Math.max(1, s.stats.newCount + s.stats.altCount) >= 0.5
  },
  {
    id: 'sub_20nm',
    title: '20nm 存储芯片量产突破奖',
    reqText: '解锁 20nm DRAM 且综合良率 ≥ 82%',
    baseReward: 12.0,
    check: s => s.nodes.n20.unlocked && s.yieldPct >= 82
  },
  {
    id: 'sub_auto',
    title: '车规高可靠长约示范基地',
    reqText: '厂口碑 ≥ 82 且生效 LTA 长约 ≥ 2 份',
    baseReward: 7.0,
    check: s => s.reputation >= 82 && s.contracts.filter(c => c.isLta).length >= 2
  }
];
