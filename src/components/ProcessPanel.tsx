import { NODES, RD_LEVELS } from '../engine/constants';
import { countBayActive, getFabCapMetrics, getNormalizedMix, getStaffEfficiency, getYieldCeiling } from '../engine/simulation';
import type { FabState, NodeId } from '../engine/types';

interface Props {
  state: FabState;
  onStartResearch: (nodeId: NodeId) => void;
  onChangeRdLevel: (lv: 0 | 1 | 2) => void;
  onChangeMix: (nodeId: NodeId, value: number) => void;
}

export function ProcessPanel({ state, onStartResearch, onChangeRdLevel, onChangeMix }: Props) {
  const { installedCap } = getFabCapMetrics(state);
  const { pieRatio } = getStaffEfficiency(state, installedCap);
  const normMix = getNormalizedMix(state);
  const hasImmersion = countBayActive(state, 'immersion') > 0;
  const yCeil = getYieldCeiling(state);

  return (
    <div className="space-y-4">
      {/* 1. 各工艺节点独立良率爬坡与单片完全成本（Unit Economics） */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-100">分节点独立良率曲线与单片完全成本（Unit Economics）</h2>
            <p className="text-xs text-slate-400">
              每个新工艺节点须经历独立的 Wright&apos;s Law 爬坡阵痛期（28nm 起步 48%、20nm 起步 38%）；良率跨越盈亏线前切忌盲目放量吞噬毛利。
            </p>
          </div>
          <span className="text-xs font-mono text-slate-400">全厂良率理论上限：{yCeil}%</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {(Object.keys(NODES) as NodeId[]).map(nk => {
            const nd = NODES[nk];
            const st = state.nodes[nk];
            const econ = state.finance.nodeEconomics[nk];
            const pipeItem = state.pipeline.find(p => p.type === 'node' && p.key === nk);
            const marginColor =
              econ.grossMarginPct >= 25
                ? 'text-emerald-400'
                : econ.grossMarginPct >= 0
                  ? 'text-amber-300'
                  : 'text-red-400';

            return (
              <div key={nk} className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-bold text-slate-100">{nd.name}</span>
                  <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-400">
                    {nd.tag}
                  </span>
                </div>

                {/* 独立良率条 */}
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between font-mono">
                    <span className="text-slate-400">节点独立良率</span>
                    <span className={st.unlocked ? 'font-bold text-sky-300' : 'text-slate-500'}>
                      {st.unlocked ? `${st.yieldPct.toFixed(1)}%` : `未解锁（初始 ${nd.initialYield}%）`}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        st.yieldPct >= 80 ? 'bg-emerald-500' : st.yieldPct >= 62 ? 'bg-sky-500' : 'bg-amber-500'
                      }`}
                      style={{ width: `${st.unlocked ? Math.min(100, st.yieldPct) : nd.initialYield}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-slate-500">
                    爬坡难度 {nd.yieldDifficulty.toFixed(2)}x · 上月投片 {econ.wafersStarted.toLocaleString()} 片（良品{' '}
                    {econ.goodWafers.toLocaleString()}）
                  </div>
                </div>

                {/* 单片完全成本 vs ASP 经济性拆解 */}
                <div className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-800 grid grid-cols-3 gap-1.5 text-[11px] font-mono">
                  <div>
                    <div className="text-slate-400">现行 ASP</div>
                    <div className="text-slate-100 font-bold">${econ.aspUsd}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">单片全成本</div>
                    <div className="text-slate-200 font-bold">${econ.unitCostUsd}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">节点毛利率</div>
                    <div className={`font-bold ${marginColor}`}>
                      {econ.grossMarginPct >= 0 ? '+' : ''}{econ.grossMarginPct.toFixed(1)}%
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-0.5">
                  {st.unlocked ? (
                    <span className="text-xs font-semibold text-emerald-400">
                      {econ.grossMarginPct < 0 ? '已解锁 · 爬坡亏损期（建议小批试产）' : '已量产 · 贡献正毛利'}
                    </span>
                  ) : st.researching > 0 ? (
                    <span className="text-xs font-mono text-amber-400">
                      流片验证中 · 剩 {pipeItem?.monthsLeft ?? st.researching} 月
                    </span>
                  ) : (
                    <button
                      onClick={() => onStartResearch(nk)}
                      className="px-3 py-1 rounded-md text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
                    >
                      立项研发 ({nd.rdCost}亿 / {nd.rdMonths}月)
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. 良率工程投入 & 排产结构 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
          <h2 className="text-sm font-bold text-slate-100">良率工程（YE）研发投入档位</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {RD_LEVELS.map(lv => (
              <button
                key={lv.id}
                onClick={() => onChangeRdLevel(lv.id)}
                className={`p-2.5 rounded-lg border text-left text-xs cursor-pointer transition ${
                  state.rdLevel === lv.id
                    ? 'border-blue-500 bg-blue-600 text-white'
                    : 'border-slate-700 bg-slate-950 text-slate-200 hover:border-slate-500'
                }`}
              >
                <div className="font-bold">{lv.name}</div>
                <div className="font-mono mt-0.5">{lv.cost} 亿/月</div>
                <div className="mt-1 opacity-80">{lv.desc}</div>
              </button>
            ))}
          </div>
          <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-400">当前理论良率上限（55nm / 20nm）</span>
              <span className="font-mono font-semibold">
                {yCeil}% / {Math.max(68, yCeil - 2.4).toFixed(1)}%
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">基准月爬坡速率（未计节点难度）</span>
              <span className="font-mono font-semibold text-emerald-400">
                +{(RD_LEVELS[state.rdLevel].speed * pieRatio).toFixed(1)}% / 月
              </span>
            </div>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-100">富余现货产能排产结构（Wafer Mix）</h2>
            <span className="text-xs text-slate-400">低良率新节点建议先配 10%–25% 练兵</span>
          </div>
          {(Object.keys(NODES) as NodeId[]).map(nk => {
            const nd = NODES[nk];
            const usable = state.nodes[nk].unlocked && (nk !== 'n20' || hasImmersion);
            const ny = state.nodes[nk].yieldPct;
            return (
              <div key={nk} className={`space-y-1 ${usable ? '' : 'opacity-45'}`}>
                <div className="flex justify-between text-xs">
                  <span>
                    {nd.name}{' '}
                    {stLabel(state, nk, hasImmersion, ny)}
                  </span>
                  <span className="font-mono font-semibold">{Math.round(normMix[nk] * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  disabled={!usable}
                  value={state.mix[nk]}
                  onChange={e => onChangeMix(nk, Number(e.target.value))}
                  className="w-full accent-blue-500"
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function stLabel(state: FabState, nk: NodeId, hasImmersion: boolean, ny: number): string {
  if (!state.nodes[nk].unlocked) return '(未解锁)';
  if (nk === 'n20' && !hasImmersion) return '(需先投产 ArF-i 浸润式光刻机)';
  return `(独立良率 ${ny.toFixed(1)}%)`;
}
