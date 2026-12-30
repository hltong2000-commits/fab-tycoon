import { EVENT_CATEGORY_LABELS } from '../engine/events';
import { SCENARIOS } from '../engine/scenarios';
import { getPendingEvent } from '../engine/simulation';
import type { FabState, ScenarioId } from '../engine/types';

interface ScenarioModalProps {
  open: boolean;
  currentScenario: ScenarioId;
  onSelect: (id: ScenarioId) => void;
  onClose?: () => void;
}

export function ScenarioModal({ open, currentScenario, onSelect, onClose }: ScenarioModalProps) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-3xl w-full p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-100">选择建厂资本背景（12 英寸 · 20nm–55nm 存储 Foundry 模拟经营）</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              永续经营仿真：内置真实三表财务、AR 账期与保理、30/50/20 设备分期、银团红线契约、分节点独立良率爬坡与 40 项行业真实挑战。
            </p>
          </div>
          {onClose && (
            <button onClick={onClose} className="px-2.5 py-1 rounded-lg text-xs text-slate-400 hover:text-white border border-slate-700 cursor-pointer">
              关闭
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {(Object.keys(SCENARIOS) as ScenarioId[]).map(id => {
            const sc = SCENARIOS[id];
            const active = id === currentScenario;
            return (
              <div
                key={id}
                className={`p-4 rounded-xl border flex flex-col justify-between space-y-3 ${
                  active ? 'bg-slate-950 border-blue-500' : 'bg-slate-950/80 border-slate-800'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-100">{sc.name}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                      sc.id === 'fund' ? 'bg-emerald-950 text-emerald-300' :
                      sc.id === 'grassroots' ? 'bg-amber-950 text-amber-300' :
                      'bg-red-950 text-red-300'
                    }`}>
                      {sc.difficulty}
                    </span>
                  </div>
                  <p className="text-xs text-blue-300 font-medium leading-snug">{sc.tagline}</p>
                  <p className="text-xs text-slate-400 leading-relaxed">{sc.description}</p>
                  <ul className="text-xs text-slate-300 space-y-1 pt-1 border-t border-slate-800 font-mono">
                    <li>初始资本金：{sc.initialCash.toFixed(0)} 亿元</li>
                    <li>股权增资轮次：{sc.equityRounds} 轮 (+25亿/轮)</li>
                    <li>产投补贴倍率：{sc.subsidyMult.toFixed(1)}x</li>
                    <li>国产/二手折扣：{Math.round(sc.altCostMult * 100)}%</li>
                    {sc.banNewLitho && <li className="text-red-400">出口管制：禁购全新一线光刻机</li>}
                  </ul>
                </div>
                <button
                  onClick={() => onSelect(id)}
                  className="w-full py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white cursor-pointer transition"
                >
                  以此资本背景启动建厂
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface EventModalProps {
  state: FabState;
  onResolve: (optionIndex: number) => void;
}

export function EventModal({ state, onResolve }: EventModalProps) {
  const ev = getPendingEvent(state);
  if (!ev) return null;
  const y = Math.floor((state.month - 1) / 12) + 1;
  const m = ((state.month - 1) % 12) + 1;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
      <div className="bg-slate-900 border border-amber-500/60 rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500 text-slate-950 font-bold">
            {EVENT_CATEGORY_LABELS[ev.category]} · 经营决策
          </span>
          <span className="text-xs font-mono text-slate-400">Y{y} M{m}</span>
        </div>
        <h3 className="text-base font-bold text-slate-100">{ev.title}</h3>
        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{ev.desc}</p>
        <div className="space-y-2 pt-1">
          {ev.options.map((opt, idx) => (
            <button
              key={idx}
              onClick={() => onResolve(idx)}
              className="w-full text-left p-3 rounded-xl bg-slate-950 border border-slate-700 hover:border-blue-500 transition cursor-pointer space-y-0.5"
            >
              <div className="text-xs font-bold text-slate-100">{opt.label}</div>
              <div className="text-xs text-slate-400">{opt.hint}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

interface CrisisModalProps {
  state: FabState;
  onRestructure: () => void;
  onOpenScenarios: () => void;
}

export function EndingModal({ state, onRestructure, onOpenScenarios }: CrisisModalProps) {
  // 永续经营模式：仅在严重流动性危机 (state.lost) 时弹出银团债务重组预案，永不因达成 20k 强行中断模拟！
  if (!state.lost) return null;
  const bs = state.finance.balanceSheet;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
      <div className="bg-slate-900 border border-red-700/80 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <span className="text-xs px-3 py-1 rounded-full font-bold bg-red-600 text-white">
            流动性危机 · 银团接管与重组评估
          </span>
          <span className="text-xs font-mono text-slate-400">已运营 {state.month - 1} 个月</span>
        </div>
        <h3 className="text-lg font-bold text-slate-100">账面现金跌破 -8.0 亿红线，触发债务违约预警</h3>
        <p className="text-xs text-slate-300 leading-relaxed">
          在重资产半导体晶圆厂经营中，设备分期付款高峰、大客户长账期与下行周期叠加常引发流动性危机。
          你可以选择与牵头银团及地方产投签署<strong>展期纾困重组协议</strong>继续留场扭亏，或重新制定建厂规划。
        </p>
        <div className="grid grid-cols-2 gap-2.5 text-xs font-mono">
          <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
            <div className="text-slate-400">账面现金 / 应收 AR</div>
            <div className="text-sm font-bold mt-0.5 text-red-400">
              {state.cash.toFixed(1)}亿 / AR {bs.accountsReceivable.toFixed(1)}亿
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
            <div className="text-slate-400">资产负债率 / 有息债</div>
            <div className="text-sm font-bold mt-0.5">
              {bs.debtToAssetPct.toFixed(1)}% · {state.debt.toFixed(0)}亿
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
            <div className="text-slate-400">固定资产净值</div>
            <div className="text-sm font-bold mt-0.5">{bs.netFixedAssets.toFixed(1)} 亿元</div>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
            <div className="text-slate-400">有效月产出 / 综合良率</div>
            <div className="text-sm font-bold mt-0.5">
              {state.lastPnl.effectiveWpm.toLocaleString()} · {state.yieldPct}%
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-2 pt-2">
          <button
            onClick={onRestructure}
            className="w-full py-2.5 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white cursor-pointer"
          >
            签署银团债务重组协议继续经营（注入过桥流动性 + 设备尾款展期 2 月）
          </button>
          <button
            onClick={onOpenScenarios}
            className="w-full py-2.5 rounded-lg text-xs font-semibold bg-slate-800 border border-slate-700 hover:border-blue-500 text-slate-100 cursor-pointer"
          >
            结束本次仿真 · 切换建厂背景重新规划
          </button>
        </div>
      </div>
    </div>
  );
}
