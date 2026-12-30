import { STAFF_ROLES } from '../engine/constants';
import { SUBSIDIES } from '../engine/scenarios';
import { getFabCapMetrics, getLoanLimit, getStaffEfficiency, getSubsidyReward } from '../engine/simulation';
import type { CreditRating, FabState, StaffRoleId } from '../engine/types';

interface Props {
  state: FabState;
  onChangeStaff: (role: StaffRoleId, val: number) => void;
  onAutoStaff: () => void;
  onBorrow: () => void;
  onRepay: () => void;
  onRaiseEquity: () => void;
  onFactorAr: () => void;
  onToggleFxHedge: () => void;
  onClaimSubsidy: (subsidyId: string) => void;
}

function ratingBadgeClass(rating: CreditRating): string {
  if (rating === 'AA' || rating === 'A') return 'bg-emerald-950 border-emerald-600 text-emerald-300';
  if (rating === 'BBB') return 'bg-sky-950 border-sky-600 text-sky-300';
  if (rating === 'BB') return 'bg-amber-950 border-amber-600 text-amber-300';
  return 'bg-red-950 border-red-600 text-red-300';
}

export function FinancePanel({
  state,
  onChangeStaff,
  onAutoStaff,
  onBorrow,
  onRepay,
  onRaiseEquity,
  onFactorAr,
  onToggleFxHedge,
  onClaimSubsidy
}: Props) {
  const { installedCap } = getFabCapMetrics(state);
  const { rec } = getStaffEfficiency(state, installedCap);
  const monthlyLabor = STAFF_ROLES.reduce((sum, r) => sum + state.staff[r.id] * r.salaryPerMonth, 0);
  const pnl = state.lastPnl;
  const fin = state.finance;
  const bs = fin.balanceSheet;
  const cov = fin.covenants;

  const sortedSchedule = [...fin.capexSchedule].sort((a, b) => a.monthsUntilDue - b.monthsUntilDue);
  const profitVsCashDivergence = pnl.netProfit > 0.15 && pnl.operatingCashflow < pnl.netProfit * 0.4;

  return (
    <div className="space-y-4">
      {/* 1. 银团财务红线（Bank Covenants）与公司信用总览 */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-100">CFO 资本结构、银团财务红线（Covenants）与信用评级</h2>
            <p className="text-xs text-slate-400">
              发展阶段：<span className="text-sky-300 font-semibold">{fin.corporateStage}</span> · 董事会信心{' '}
              <span className="font-mono text-slate-100">{fin.boardConfidence}/100</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className={`px-2.5 py-1 rounded-full border font-mono font-bold ${ratingBadgeClass(fin.creditRating)}`}>
              主体信用评级：{fin.creditRating}
            </span>
            <span
              className={`px-2.5 py-1 rounded-full border font-mono ${
                cov.anyBreach ? 'bg-red-950/70 border-red-600 text-red-300' : 'bg-slate-950 border-slate-700 text-slate-300'
              }`}
            >
              银团年利率 {(cov.effectiveInterestRate * 100).toFixed(1)}%
              {cov.anyBreach ? '（触发罚息）' : ''}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-slate-950 border border-slate-700 font-mono text-slate-300">
              现金跑道：{cov.cashRunwayMonths >= 99 ? '正经营现金流' : `${cov.cashRunwayMonths} 个月`}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
          <div
            className={`p-3 rounded-lg border ${
              cov.debtRatioBreach ? 'bg-red-950/35 border-red-700' : 'bg-slate-950 border-slate-800'
            }`}
          >
            <div className="flex justify-between font-semibold">
              <span>红线 1：资产负债率 ≤ 70%</span>
              <span className={`font-mono ${cov.debtRatioBreach ? 'text-red-400' : 'text-emerald-400'}`}>
                {bs.debtToAssetPct.toFixed(1)}% · {cov.debtRatioBreach ? '违约' : '合标'}
              </span>
            </div>
            <div className="text-slate-400 mt-1">
              总负债 {bs.totalLiabilities.toFixed(1)}亿 / 总资产 {bs.totalAssets.toFixed(1)}亿
            </div>
          </div>

          <div
            className={`p-3 rounded-lg border ${
              cov.dscrBreach ? 'bg-red-950/35 border-red-700' : 'bg-slate-950 border-slate-800'
            }`}
          >
            <div className="flex justify-between font-semibold">
              <span>红线 2：EBITDA 利息倍数 ≥ 1.5x</span>
              <span className={`font-mono ${cov.dscrBreach ? 'text-red-400' : 'text-emerald-400'}`}>
                {cov.ebitdaInterestCoverage >= 99 ? '无息/充裕' : `${cov.ebitdaInterestCoverage.toFixed(1)}x`} ·{' '}
                {cov.dscrBreach ? '违约' : '合标'}
              </span>
            </div>
            <div className="text-slate-400 mt-1">第 2 年起银团按季考核偿息覆盖能力</div>
          </div>

          <div
            className={`p-3 rounded-lg border ${
              cov.cashFloorBreach ? 'bg-red-950/35 border-red-700' : 'bg-slate-950 border-slate-800'
            }`}
          >
            <div className="flex justify-between font-semibold">
              <span>红线 3：最低安全现金 ≥ 5.0 亿</span>
              <span className={`font-mono ${cov.cashFloorBreach ? 'text-red-400' : 'text-emerald-400'}`}>
                {state.cash.toFixed(1)} 亿 · {cov.cashFloorBreach ? '警戒' : '充裕'}
              </span>
            </div>
            <div className="text-slate-400 mt-1">
              {cov.creditLineFrozen
                ? '警告：触发 ≥2 条红线，银团已冻结新增贷款授信！'
                : '触发任意红线利率升至 6.8%，触发 ≥2 条冻结新增贷款'}
            </div>
          </div>
        </div>
      </div>

      {/* 2. CFO 营运资金（AR 保理）、汇率套保 与 融资/设备分期负债台 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-100">应收账款（AR）与保理贴现</h3>
            <span className="text-xs font-mono text-amber-300">DSO {fin.arDays} 天</span>
          </div>
          <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400">应收账款总额</span>
              <strong className="font-mono text-slate-100">{fin.accountsReceivable.toFixed(2)} 亿元</strong>
            </div>
            <div className="grid grid-cols-3 gap-1.5 pt-1 text-[11px] font-mono">
              <div className="p-1.5 rounded bg-slate-900 border border-slate-800 text-center">
                <div className="text-slate-400">30天到期</div>
                <div className="text-emerald-300 font-bold">{fin.arBucket30.toFixed(2)}</div>
              </div>
              <div className="p-1.5 rounded bg-slate-900 border border-slate-800 text-center">
                <div className="text-slate-400">60天到期</div>
                <div className="text-sky-300 font-bold">{fin.arBucket60.toFixed(2)}</div>
              </div>
              <div className="p-1.5 rounded bg-slate-900 border border-slate-800 text-center">
                <div className="text-slate-400">90天到期</div>
                <div className="text-amber-300 font-bold">{fin.arBucket90.toFixed(2)}</div>
              </div>
            </div>
          </div>
          <button
            disabled={fin.accountsReceivable < 0.35}
            onClick={onFactorAr}
            className="w-full py-2 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white cursor-pointer"
          >
            AR 应收账款保理贴现（2.2% 贴息立刻变现）
          </button>

          <div className="pt-2 border-t border-slate-800 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-100">USD/RMB 外汇敞口管理</span>
              <span className="font-mono text-sky-300">即期 {fin.fxRate.toFixed(3)}</span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>上月汇兑损益</span>
              <span className={`font-mono ${pnl.fxImpact >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                {pnl.fxImpact >= 0 ? '+' : ''}{pnl.fxImpact.toFixed(3)} 亿
              </span>
            </div>
            <button
              onClick={onToggleFxHedge}
              className={`w-full py-1.5 rounded-lg font-semibold border cursor-pointer ${
                fin.fxHedged
                  ? 'bg-emerald-950 border-emerald-600 text-emerald-300 hover:bg-emerald-900'
                  : 'bg-slate-950 border-slate-700 text-slate-200 hover:border-blue-500'
              }`}
            >
              {fin.fxHedged ? '已开启远期结汇套保（锁 7.20 · 点此解除）' : '开启银行远期锁汇套保（锁 7.20 · 月费 0.15%）'}
            </button>
          </div>
        </div>

        <div className="lg:col-span-4 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
          <h3 className="text-sm font-bold text-slate-100">银团贷款与股权融资</h3>
          <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-2 text-xs">
            <div className="flex justify-between font-semibold">
              <span>银团设备抵押贷款</span>
              <span className="font-mono text-slate-300">
                {state.debt.toFixed(1)} / {getLoanLimit(state)} 亿
              </span>
            </div>
            <div className="text-slate-400">
              当前执行年利率 {(cov.effectiveInterestRate * 100).toFixed(1)}% · 月息约{' '}
              <span className="font-mono text-slate-200">{((state.debt * cov.effectiveInterestRate) / 12).toFixed(2)} 亿</span>
            </div>
            <div className="flex gap-2">
              <button
                disabled={cov.creditLineFrozen}
                onClick={onBorrow}
                className="flex-1 py-1.5 rounded bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white font-semibold cursor-pointer"
              >
                {cov.creditLineFrozen ? '授信已冻结' : '提款 15 亿'}
              </button>
              <button
                onClick={onRepay}
                className="flex-1 py-1.5 rounded bg-slate-800 border border-slate-700 hover:border-blue-500 cursor-pointer"
              >
                还本 15 亿
              </button>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-2 text-xs">
            <div className="flex justify-between font-semibold">
              <span>产业基金战略增资（无息权益）</span>
              <span className="font-mono text-emerald-300">剩 {state.equityRoundsLeft} 轮</span>
            </div>
            <div className="text-slate-400">稀释部分股权换取 25 亿永久资本金，直接压降资产负债率。</div>
            <button
              disabled={state.equityRoundsLeft <= 0}
              onClick={onRaiseEquity}
              className="w-full py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-semibold cursor-pointer"
            >
              发起股权增资 (+25.0 亿元)
            </button>
          </div>
        </div>

        <div className="lg:col-span-4 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-100">待付设备分期款（CapEx Schedule）</h3>
            <span className="text-xs font-mono text-amber-300">合计 {bs.committedCapex.toFixed(2)} 亿</span>
          </div>
          <p className="text-[11px] text-slate-400">
            设备采购实行 30% 下单 / 50% Move-in / 20% FAC 验收分期，务必提前预留现金应对兑付波峰！
          </p>
          {sortedSchedule.length === 0 ? (
            <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-400">
              当前无已签约未支付的设备分期款项。
            </div>
          ) : (
            <div className="space-y-1.5 max-h-44 overflow-y-auto text-xs">
              {sortedSchedule.map(item => (
                <div
                  key={item.id}
                  className="p-2 rounded bg-slate-950 border border-slate-800 flex items-center justify-between gap-2"
                >
                  <span className="truncate text-slate-200">{item.label}</span>
                  <span className="font-mono shrink-0">
                    <span className="text-amber-300 font-bold">-{item.amount.toFixed(2)}亿</span>
                    <span className="text-slate-400 ml-1.5">T+{item.monthsUntilDue}月</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 3. 标准三张财务报表（损益表 P&L / 资产负债表 BS / 现金流量表 CF） */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* 损益表 P&L */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-100">月度损益表（P&amp;L · 亿）</h3>
            <span
              className={`text-xs font-mono font-bold ${
                pnl.grossMarginPct >= 25 ? 'text-emerald-400' : pnl.grossMarginPct >= 0 ? 'text-amber-300' : 'text-red-400'
              }`}
            >
              毛利率 {pnl.grossMarginPct.toFixed(1)}%
            </span>
          </div>
          <div className="space-y-1 text-xs">
            {[
              { k: '晶圆代工 + MPW 净营收', v: pnl.revenue },
              { k: '其中：违约/RMA 扣款', v: -(pnl.penalty + pnl.rmaCost), sub: true },
              { k: '直接材料成本', v: -pnl.matCost },
              { k: '水电厂务 + 维保 + 测试', v: -pnl.powerMaint },
              { k: '晶圆厂人工薪资', v: -pnl.laborCost },
              { k: '设备与厂房折旧 (D&A)', v: -pnl.depreciation },
              { k: '存货跌价准备（周期计提）', v: -pnl.inventoryWriteDown },
              { k: '营业毛利 (Gross Profit)', v: pnl.grossProfit, bold: true },
              { k: '良率工程研发 (R&D)', v: -pnl.rdCost },
              { k: '财务利息支出', v: -pnl.interest },
              { k: 'EBITDA', v: pnl.ebitda, bold: true },
              { k: '月度净利润 (Net Profit)', v: pnl.netProfit, bold: true }
            ].map(row => (
              <div
                key={row.k}
                className={`flex justify-between py-1 px-2 rounded ${
                  row.bold ? 'bg-slate-950 font-bold text-slate-100' : 'text-slate-300'
                }`}
              >
                <span className={row.sub ? 'text-slate-500 pl-2' : ''}>{row.k}</span>
                <span className={`font-mono ${row.v > 0 ? 'text-emerald-400' : row.v < 0 ? 'text-red-400' : 'text-slate-400'}`}>
                  {row.v >= 0 ? '+' : ''}{row.v.toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* 资产负债表 BS */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-100">资产负债表（BS · 亿）</h3>
            <span className="text-xs font-mono text-slate-400">负债率 {bs.debtToAssetPct.toFixed(1)}%</span>
          </div>
          <div className="space-y-1 text-xs">
            <div className="text-[11px] font-semibold text-sky-400 px-2 pt-0.5">资产端 (Assets)</div>
            {[
              { k: '货币资金（现金）', v: bs.cash },
              { k: '应收账款净额 (AR)', v: bs.accountsReceivable },
              { k: '在制 WIP 与耗材存货', v: bs.inventoryValue },
              { k: '固定资产净值（扣累计折旧）', v: bs.netFixedAssets },
              { k: '总资产 (Total Assets)', v: bs.totalAssets, bold: true }
            ].map(row => (
              <div
                key={row.k}
                className={`flex justify-between py-1 px-2 rounded ${row.bold ? 'bg-slate-950 font-bold text-slate-100' : 'text-slate-300'}`}
              >
                <span>{row.k}</span>
                <span className="font-mono">{row.v.toFixed(2)}</span>
              </div>
            ))}
            <div className="text-[11px] font-semibold text-amber-400 px-2 pt-2">负债与所有者权益</div>
            {[
              { k: '应付材料/电费账款 (AP)', v: bs.accountsPayable },
              { k: '银团长期有息负债', v: bs.debt },
              { k: '所有者权益 (Equity)', v: bs.equity, bold: true },
              { k: '表外：已签待付设备分期款', v: bs.committedCapex, warn: bs.committedCapex > state.cash }
            ].map(row => (
              <div
                key={row.k}
                className={`flex justify-between py-1 px-2 rounded ${row.bold ? 'bg-slate-950 font-bold text-slate-100' : 'text-slate-300'}`}
              >
                <span>{row.k}</span>
                <span className={`font-mono ${row.warn ? 'text-amber-400 font-bold' : ''}`}>{row.v.toFixed(2)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* 现金流量表 CF */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-100">现金流量勾稽（CF · 亿）</h3>
            <span className={`text-xs font-mono font-bold ${pnl.operatingCashflow >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
              OCF {pnl.operatingCashflow >= 0 ? '+' : ''}{pnl.operatingCashflow.toFixed(2)}
            </span>
          </div>
          <div className="space-y-1 text-xs">
            {[
              { k: '月度账面净利润', v: pnl.netProfit },
              { k: '加：非现金折旧与跌价加回', v: pnl.depreciation + pnl.inventoryWriteDown },
              { k: '营运资金变动（-ΔAR + ΔAP）', v: pnl.operatingCashflow - (pnl.netProfit + pnl.depreciation + pnl.inventoryWriteDown) },
              { k: '经营活动现金流净额 (OCF)', v: pnl.operatingCashflow, bold: true },
              { k: '减：本月兑付设备分期款 (CapEx)', v: -pnl.capexPaidThisMonth },
              { k: '月度自由净现金变动', v: pnl.cashflow, bold: true }
            ].map(row => (
              <div
                key={row.k}
                className={`flex justify-between py-1.5 px-2 rounded ${row.bold ? 'bg-slate-950 font-bold text-slate-100' : 'text-slate-300'}`}
              >
                <span>{row.k}</span>
                <span className={`font-mono ${row.v > 0 ? 'text-emerald-400' : row.v < 0 ? 'text-red-400' : 'text-slate-400'}`}>
                  {row.v >= 0 ? '+' : ''}{row.v.toFixed(2)}
                </span>
              </div>
            ))}
          </div>
          {profitVsCashDivergence && (
            <div className="p-2.5 rounded-lg bg-amber-950/50 border border-amber-700/70 text-[11px] text-amber-200 leading-relaxed">
              <strong>纸面富贵预警：</strong>当前账面盈利但经营现金流明显偏弱！大客户 Net 60/90 账期占用了营运资金，可点击左侧「AR 保理贴现」加速回款。
            </div>
          )}
          <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-400 leading-relaxed">
            累计已计提折旧：<span className="font-mono text-slate-200">{fin.accumulatedDepreciation.toFixed(2)} 亿</span> · 实收资本金：
            <span className="font-mono text-slate-200">{fin.paidInCapital.toFixed(1)} 亿</span>
          </div>
        </div>
      </div>

      {/* 4. 季度董事会经营复盘报告（Quarterly Board Reviews） */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-100">季度董事会经营评审报告（Quarterly Board Reviews）</h3>
          <span className="text-xs text-slate-400">每满 3 个月自动出具审计季报与风险点评</span>
        </div>
        {fin.quarterlyReports.length === 0 ? (
          <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-400">
            推进至第 3 个月末（Y1 Q1）将自动生成首份季度董事会经营复盘报告。
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-72 overflow-y-auto">
            {fin.quarterlyReports.slice(0, 6).map(q => (
              <div key={q.quarterLabel} className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-100 font-mono">{q.quarterLabel} 经营季报</span>
                  <span className={`px-2 py-0.5 rounded-full border font-mono text-[11px] font-bold ${ratingBadgeClass(q.creditRating)}`}>
                    评级 {q.creditRating}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 font-mono text-[11px]">
                  <div>营收 <strong className="text-slate-100">{q.revenue}亿</strong></div>
                  <div>毛利 <strong className={q.grossMarginPct >= 20 ? 'text-emerald-400' : 'text-amber-300'}>{q.grossMarginPct}%</strong></div>
                  <div>净利 <strong className={q.netProfit >= 0 ? 'text-emerald-400' : 'text-red-400'}>{q.netProfit >= 0 ? '+' : ''}{q.netProfit}亿</strong></div>
                  <div>OCF <strong className={q.operatingCashflow >= 0 ? 'text-emerald-400' : 'text-red-400'}>{q.operatingCashflow >= 0 ? '+' : ''}{q.operatingCashflow}亿</strong></div>
                  <div>月均 <strong className="text-sky-300">{q.avgWpm.toLocaleString()}</strong></div>
                  <div>负债 <strong className="text-slate-200">{q.debtToAssetPct}%</strong></div>
                </div>
                <div className="text-[11px] text-slate-300 border-t border-slate-800 pt-1.5 leading-relaxed">
                  {q.boardNote}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 5. 晶圆厂人员编制与产业政策补贴 */}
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
            <span className="text-slate-400">基准月人工总薪资</span>
            <span className="font-mono font-semibold">{monthlyLabor.toFixed(2)} 亿元 / 月</span>
          </div>
        </div>

        <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2.5">
          <h2 className="text-sm font-bold text-slate-100">地方产投专项奖补兑现</h2>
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
                  <span className="text-emerald-400 font-semibold shrink-0">已兑现</span>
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
                    {eligible ? '申报兑现' : '未达标'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
