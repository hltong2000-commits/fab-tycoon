import { STAFF_ROLES } from '../engine/constants';
import { SUBSIDIES } from '../engine/scenarios';
import { getFabCapMetrics, getLoanLimit, getStaffEfficiency, getSubsidyReward } from '../engine/simulation';
import type { FabState, StaffRoleId } from '../engine/types';

interface Props {
  state: FabState;
  onChangeStaff: (role: StaffRoleId, val: number) => void;
  onAutoStaff: () => void;
  onBorrow: () => void;
  onRepay: () => void;
  onRaiseEquity: () => void;
  onClaimSubsidy: (subsidyId: string) => void;
}

export function FinancePanel({
  state,
  onChangeStaff,
  onAutoStaff,
  onBorrow,
  onRepay,
  onRaiseEquity,
  onClaimSubsidy
}: Props) {
  const { installedCap } = getFabCapMetrics(state);
  const { rec } = getStaffEfficiency(state, installedCap);
  const monthlyLabor = STAFF_ROLES.reduce((sum, r) => sum + state.staff[r.id] * r.salaryPerMonth, 0);
  const pnl = state.lastPnl;

  const pnlRows = [
    { k: '合约 + 现货晶圆营收', v: pnl.contractRev + pnl.spotRev },
    { k: 'MPW 拼片 NRE 收入', v: pnl.mpwRev },
    { k: '违约罚金 + RMA 退货索赔', v: -(pnl.penalty + pnl.rmaCost) },
    { k: '设备与厂房折旧', v: -pnl.depreciation },
    { k: '直接材料成本', v: -pnl.matCost },
    { k: '团队人工薪资', v: -pnl.laborCost },
    { k: '水电维保 + 测试 + 研发 + 利息', v: -(pnl.powerMaint + pnl.rdCost + pnl.interest) },
    { k: '上月净利润（含折旧）', v: pnl.netProfit, bold: true }
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-100">晶圆厂人员编制管理</h2>
            <button
              onClick={onAutoStaff}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
            >
              一键配齐编制
            </button>
          </div>
          {STAFF_ROLES.map(r => (
            <div key={r.id} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span>{r.name}</span>
                <span className="font-mono">
                  {state.staff[r.id]} 人 <span className="text-slate-400">(推荐 {rec[r.id]})</span>
                </span>
              </div>
              <input
                type="range"
                min={15}
                max={Math.round(r.ratioOf20k * 1.25)}
                value={state.staff[r.id]}
                onChange={e => onChangeStaff(r.id, Number(e.target.value))}
                className="w-full accent-blue-500"
              />
            </div>
          ))}
          <div className="pt-2 border-t border-slate-800 flex justify-between text-xs">
            <span className="text-slate-400">月度人工总薪资</span>
            <span className="font-mono font-semibold">{monthlyLabor.toFixed(2)} 亿元 / 月</span>
          </div>
        </div>

        <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
          <h2 className="text-sm font-bold text-slate-100">融资与地方产投里程碑补贴</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-2 text-xs">
              <div className="font-semibold">银团设备抵押贷款 (年化 4.5%)</div>
              <div className="text-slate-400">负债 {state.debt.toFixed(0)} 亿 / 上限 {getLoanLimit(state)} 亿</div>
              <div className="flex gap-2">
                <button onClick={onBorrow} className="flex-1 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white cursor-pointer">借 15 亿</button>
                <button onClick={onRepay} className="flex-1 py-1.5 rounded bg-slate-800 border border-slate-700 cursor-pointer">还 15 亿</button>
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-2 text-xs">
              <div className="font-semibold">产业大基金股权增资 (无息)</div>
              <div className="text-slate-400">剩余轮次：{state.equityRoundsLeft} 次</div>
              <button
                disabled={state.equityRoundsLeft <= 0}
                onClick={onRaiseEquity}
                className="w-full py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white cursor-pointer"
              >
                发起融资 (+25 亿)
              </button>
            </div>
          </div>

          <div className="space-y-2 pt-1">
            {SUBSIDIES.map(sub => {
              const claimed = !!state.claimedSubsidies[sub.id];
              const eligible = sub.check(state);
              const reward = getSubsidyReward(state, sub.baseReward);
              return (
                <div key={sub.id} className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-slate-100">{sub.title} (+{reward}亿)</div>
                    <div className="text-slate-400">{sub.reqText}</div>
                  </div>
                  {claimed ? (
                    <span className="text-emerald-400 font-semibold shrink-0">已领取</span>
                  ) : (
                    <button
                      disabled={!eligible}
                      onClick={() => onClaimSubsidy(sub.id)}
                      className={`px-2.5 py-1 rounded-md font-semibold shrink-0 ${
                        eligible
                          ? 'bg-blue-600 hover:bg-blue-500 text-white cursor-pointer'
                          : 'bg-slate-900 border border-slate-800 text-slate-500'
                      }`}
                    >
                      {eligible ? '申领' : '未达标'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
        <h2 className="text-sm font-bold text-slate-100 mb-3">上月晶圆厂完整损益表（P&amp;L · 亿元 RMB）</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          {pnlRows.map(row => (
            <div key={row.k} className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 flex justify-between">
              <span className={row.bold ? 'font-bold text-slate-100' : 'text-slate-400'}>{row.k}</span>
              <span className={`font-mono ${row.bold ? 'font-bold' : ''} ${row.v > 0 ? 'text-emerald-400' : row.v < 0 ? 'text-red-400' : ''}`}>
                {row.v >= 0 ? '+' : ''}{row.v.toFixed(2)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
