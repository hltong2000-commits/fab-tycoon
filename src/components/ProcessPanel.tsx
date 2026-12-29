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

  return (
    <div className="space-y-4">
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
        <h2 className="text-sm font-bold text-slate-100">存储工艺节点演进（55nm → 28nm → 20nm）</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {(Object.keys(NODES) as NodeId[]).map(nk => {
            const nd = NODES[nk];
            const st = state.nodes[nk];
            const pipeItem = state.pipeline.find(p => p.type === 'node' && p.key === nk);
            return (
              <div key={nk} className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-bold text-slate-100">{nd.name}</span>
                  <span className="text-slate-400">{nd.tag}</span>
                </div>
                <div className="text-xs text-slate-400">
                  基准代工价：<strong className="font-mono text-slate-100">${nd.aspUsd}/片</strong>
                </div>
                <div className="flex justify-end pt-1">
                  {st.unlocked ? (
                    <span className="text-xs font-semibold text-emerald-400">已量产解锁</span>
                  ) : st.researching > 0 ? (
                    <span className="text-xs font-mono text-amber-400">研发中 · 剩 {pipeItem?.monthsLeft ?? st.researching} 月</span>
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
          <h2 className="text-sm font-bold text-slate-100">良率工程（YE）投入档位</h2>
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
              <span className="text-slate-400">当前理论良率上限</span>
              <span className="font-mono font-semibold">{getYieldCeiling(state)}%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">预计每月良率爬坡</span>
              <span className="font-mono font-semibold text-emerald-400">
                +{(RD_LEVELS[state.rdLevel].speed * pieRatio).toFixed(1)}% / 月
              </span>
            </div>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
          <h2 className="text-sm font-bold text-slate-100">富余现货产能排产偏好</h2>
          {(Object.keys(NODES) as NodeId[]).map(nk => {
            const nd = NODES[nk];
            const usable = state.nodes[nk].unlocked && (nk !== 'n20' || hasImmersion);
            return (
              <div key={nk} className={`space-y-1 ${usable ? '' : 'opacity-45'}`}>
                <div className="flex justify-between text-xs">
                  <span>{nd.name} {nk === 'n20' && state.nodes.n20.unlocked && !hasImmersion ? '(需采购 ArF-i)' : ''}</span>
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
