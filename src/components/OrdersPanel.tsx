import { NODES } from '../engine/constants';
import { getFabCapMetrics, getRaiseSuccessChance } from '../engine/simulation';
import type { FabState, RfqAction } from '../engine/types';

interface Props {
  state: FabState;
  onNegotiate: (rfqId: number, action: RfqAction) => void;
  onFindRfq: () => void;
}

export function OrdersPanel({ state, onNegotiate, onFindRfq }: Props) {
  const { installedCap } = getFabCapMetrics(state);
  const raiseChancePct = Math.round(getRaiseSuccessChance(state) * 100);
  const totalContractWpm = state.contracts.reduce((sum, c) => sum + c.wpm, 0);
  const estGoodCap = Math.round(installedCap * (state.yieldPct / 100));
  const overloaded = totalContractWpm > estGoodCap;
  const concPct = state.finance.concentrationPct;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-100">Fabless 客户询盘与商业条款谈判台（RFQ）</h2>
            <p className="text-xs text-slate-400">
              重点评估报价、结算账期（Net 60/90 对现金流的影响）、导入验证期及节点独立良率门槛。
            </p>
          </div>
          <button
            onClick={onFindRfq}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 border border-slate-700 hover:border-blue-500 cursor-pointer"
          >
            BD 主动拓客 (-0.3亿)
          </button>
        </div>

        {state.rfqs.length === 0 ? (
          <div className="p-4 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-400">
            本月暂无新询盘，可推进月份或点击「BD 主动拓客」。
          </div>
        ) : (
          <div className="space-y-3">
            {state.rfqs.map(r => {
              const nd = NODES[r.nodeKey];
              const ltaPrice = Math.round(r.offerUsd * 0.94);
              const ltaDeposit = Number(
                Math.min(2.8, (r.wpm * ltaPrice * 12 * 0.08 * state.finance.fxRate) / 1e8).toFixed(2)
              );
              const curNodeYield = state.nodes[r.nodeKey].yieldPct;
              const yieldGap = curNodeYield < r.minYield;

              return (
                <div key={r.id} className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-100">{r.clientName}</span>
                      <span className="text-[11px] px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-400">
                        {r.clientTier}
                      </span>
                      <span
                        className={`text-[11px] px-2 py-0.5 rounded border font-mono ${
                          r.paymentDays === 90
                            ? 'bg-amber-950/60 border-amber-700 text-amber-300'
                            : 'bg-sky-950/60 border-sky-700 text-sky-300'
                        }`}
                      >
                        账期 Net {r.paymentDays}
                      </span>
                      {r.qualMonths > 0 && (
                        <span className="text-[11px] px-2 py-0.5 rounded bg-purple-950/60 border border-purple-700 text-purple-300">
                          导入验证 {r.qualMonths} 月 (50%工程批)
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-mono text-amber-400">剩 {r.expiresIn} 月过期</span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div>
                      <span className="text-slate-400">工艺：</span>
                      <strong>{nd.name}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400">月需：</span>
                      <strong className="font-mono">{r.wpm.toLocaleString()}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400">报价：</span>
                      <strong className="font-mono text-emerald-400">${r.offerUsd}/片</strong>
                    </div>
                    <div>
                      <span className="text-slate-400">良率要求：</span>
                      <strong className={`font-mono ${yieldGap ? 'text-amber-400' : 'text-emerald-400'}`}>
                        ≥{r.minYield}% (现 {curNodeYield.toFixed(0)}%)
                      </strong>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      onClick={() => onNegotiate(r.id, 'accept')}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
                    >
                      直接签约 ({r.months}月)
                    </button>
                    <button
                      onClick={() => onNegotiate(r.id, 'raise')}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 hover:border-blue-500 cursor-pointer"
                    >
                      强势涨价 +10% (胜率 {raiseChancePct}%)
                    </button>
                    <button
                      onClick={() => onNegotiate(r.id, 'lta')}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-950 border border-emerald-700 text-emerald-300 hover:bg-emerald-900 cursor-pointer"
                    >
                      签 12 月 LTA (${ltaPrice} · 定金 +{ltaDeposit}亿)
                    </button>
                    <button
                      onClick={() => onNegotiate(r.id, 'reject')}
                      className="px-2.5 py-1.5 rounded-lg text-xs text-slate-400 hover:text-red-400 cursor-pointer"
                    >
                      婉拒
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
        <h2 className="text-sm font-bold text-slate-100">生效中合约簿与客户集中度风控</h2>
        <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs space-y-1.5">
          <div className="flex justify-between">
            <span className="text-slate-400">已签月交付总量</span>
            <strong className={`font-mono ${overloaded ? 'text-red-400' : 'text-slate-100'}`}>
              {totalContractWpm.toLocaleString()} 片/月
            </strong>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">预计有效良品上限</span>
            <strong className="font-mono text-slate-100">{estGoodCap.toLocaleString()} 片/月</strong>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">第一大客户集中度</span>
            <strong className={`font-mono ${concPct > 50 ? 'text-amber-400' : 'text-emerald-400'}`}>
              {concPct}% {concPct > 50 ? '（偏高，需分散）' : '（健康）'}
            </strong>
          </div>
          <div className={overloaded ? 'text-red-400' : 'text-emerald-400'}>
            {overloaded ? '警告：合约超卖，易触发违约罚金与口碑下滑！' : '产能健康，富余产能将按现货排产结构消化。'}
          </div>
        </div>

        <div className="space-y-2 max-h-96 overflow-y-auto">
          {state.contracts.length === 0 ? (
            <div className="text-xs text-slate-400">暂无生效合约（当前全部产能走现货）。</div>
          ) : (
            state.contracts.map(c => (
              <div key={c.id} className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs flex justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="font-semibold text-slate-100 flex flex-wrap items-center gap-1.5">
                    <span>{c.clientName}</span>
                    {c.isLta && <span className="px-1.5 py-0.5 rounded bg-blue-600 text-white text-[10px]">LTA</span>}
                    <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300 font-mono text-[10px]">
                      Net {c.paymentDays}
                    </span>
                    {c.qualMonthsLeft > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-purple-950 border border-purple-700 text-purple-300 text-[10px]">
                        验证期剩{c.qualMonthsLeft}月
                      </span>
                    )}
                  </div>
                  <div className="text-slate-400">
                    {NODES[c.nodeKey].name} · {c.wpm.toLocaleString()} WPM · 良率≥{c.minYield}%
                  </div>
                </div>
                <div className="text-right font-mono shrink-0">
                  <div className="text-emerald-400 font-semibold">${c.priceUsd}/片</div>
                  <div className="text-slate-400">剩 {c.monthsLeft} 月</div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
