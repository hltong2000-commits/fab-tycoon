import { useEffect, useState } from 'react';
import { Cleanroom3DCanvas } from './components/Cleanroom3DCanvas';
import { CleanroomPixiCanvas, type SelectedSlot } from './components/CleanroomPixiCanvas';
import { FabOpsPanel } from './components/FabOpsPanel';
import { FinancePanel } from './components/FinancePanel';
import { EndingModal, EventModal, ScenarioModal } from './components/GameModals';
import { OrdersPanel } from './components/OrdersPanel';
import { ProcessPanel } from './components/ProcessPanel';
import { BAYS } from './engine/constants';
import { fabSfx } from './engine/sfx';
import {
  appendLog,
  applyDebtRestructuring,
  borrowBankLoan,
  buyIntoSlot,
  claimSubsidy,
  cloneState,
  createInitialState,
  expandCleanroom,
  factorAccountsReceivable,
  getCycleFactor,
  getFabCapMetrics,
  getRecommendedStaff,
  getScenario,
  getToolEffectiveCost,
  isNewToolBanned,
  negotiateRfq,
  overhaulAgingTools,
  overhaulSlot,
  raiseEquityRound,
  repayBankLoan,
  resolvePendingEvent,
  setAutoReplenish,
  setDefectFocus,
  setDispatchPolicy,
  setMaterialSupplier,
  setMpwEnabled,
  setPmPolicy,
  setQaInspection,
  setSalaryTier,
  setShiftPolicy,
  spawnRfqsInPlace,
  startKaizenProject,
  startNodeResearch,
  stepMonth,
  stockpileMaterial,
  toggleFxHedging,
  upgradeCim,
  upgradeFacilityInfra,
  upgradeQaCertification
} from './engine/simulation';
import type { CreditRating, FabState, MaterialId, NodeId, RfqAction, ScenarioId, StaffRoleId } from './engine/types';

type TabKey = 'cleanroom' | 'ops' | 'orders' | 'process' | 'finance';
type CleanroomViewMode = '3d' | '25d';
const SAVE_KEY = 'fab_tycoon_formal_save_v4';

function loadSavedState(): FabState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FabState;
    if (
      parsed &&
      parsed.slots &&
      parsed.scenarioId &&
      parsed.ops?.qa &&
      parsed.ops?.kaizenCompleted &&
      parsed.finance?.balanceSheet &&
      parsed.finance?.covenants &&
      parsed.nodes?.n55?.yieldPct !== undefined
    ) {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function ratingBadgeStyle(rating: CreditRating): string {
  if (rating === 'AA' || rating === 'A') return 'border-emerald-600 bg-emerald-950/70 text-emerald-300';
  if (rating === 'BBB') return 'border-sky-600 bg-sky-950/70 text-sky-300';
  if (rating === 'BB') return 'border-amber-600 bg-amber-950/70 text-amber-300';
  return 'border-red-600 bg-red-950/70 text-red-300';
}

export default function App() {
  const [state, setState] = useState<FabState>(() => loadSavedState() ?? createInitialState('fund'));
  const [tab, setTab] = useState<TabKey>('cleanroom');
  const [viewMode, setViewMode] = useState<CleanroomViewMode>('3d');
  const [selectedSlot, setSelectedSlot] = useState<SelectedSlot | null>(null);
  const [scenarioModalOpen, setScenarioModalOpen] = useState<boolean>(() => loadSavedState() === null);
  const [muted, setMuted] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage errors
    }
  }, [state]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    fabSfx.setMuted(next);
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  const advance = (months: number) => {
    let triggeredAlert = false;
    let lastProfitable = false;
    setState(prev => {
      let next = prev;
      for (let i = 0; i < months; i++) {
        next = stepMonth(next);
        lastProfitable = next.lastPnl.netProfit >= 0;
        if (next.pendingEventId || next.lost) {
          triggeredAlert = true;
          break;
        }
      }
      if (triggeredAlert) fabSfx.playAlert();
      else fabSfx.playStepMonth(lastProfitable);
      return next;
    });
  };

  const handleSelectScenario = (id: ScenarioId) => {
    fabSfx.playBuildMajor();
    setState(createInitialState(id));
    setSelectedSlot(null);
    setScenarioModalOpen(false);
  };

  const handleSelectSlot = (slot: SelectedSlot) => {
    fabSfx.playSelect();
    setSelectedSlot(slot);
  };

  const handleBuySlot = (isAlt: boolean) => {
    if (!selectedSlot) return;
    const { state: next, result } = buyIntoSlot(state, selectedSlot.bayId, selectedSlot.index, isAlt);
    if (!result.ok && result.message) showToast(result.message);
    else {
      fabSfx.playPlaceTool();
      setState(next);
    }
  };

  const handleOverhaulSelected = () => {
    if (!selectedSlot) return;
    const { state: next, result } = overhaulSlot(state, selectedSlot.bayId, selectedSlot.index);
    if (result.message) showToast(result.message);
    if (result.ok) {
      fabSfx.playPlaceTool();
      setState(next);
    }
  };

  const handleExpandCleanroom = () => {
    const { state: next, result } = expandCleanroom(state);
    if (!result.ok && result.message) showToast(result.message);
    else {
      fabSfx.playBuildMajor();
      setState(next);
    }
  };

  const handleNegotiate = (rfqId: number, action: RfqAction) => {
    const { state: next, result } = negotiateRfq(state, rfqId, action);
    if (result.message) showToast(result.message);
    if (action !== 'reject' && result.message !== '谈判破裂') fabSfx.playDealSuccess();
    setState(next);
  };

  const handleFindRfq = () => {
    if (state.cash < 0.3) {
      showToast('现金不足 0.3 亿元');
      return;
    }
    const next = cloneState(state);
    next.cash = Number((next.cash - 0.3).toFixed(2));
    spawnRfqsInPlace(next, 2);
    appendLog(next, 'BD 主动拜访 Fabless 客户（-0.3亿），带回新商业询盘！');
    fabSfx.playSelect();
    setState(next);
  };

  const handleStartResearch = (nodeId: NodeId) => {
    const { state: next, result } = startNodeResearch(state, nodeId);
    if (!result.ok && result.message) showToast(result.message);
    else {
      fabSfx.playBuildMajor();
      setState(next);
    }
  };

  const handleClaimSubsidy = (subsidyId: string) => {
    const { state: next, result } = claimSubsidy(state, subsidyId);
    if (result.message) showToast(result.message);
    if (result.ok) {
      fabSfx.playDealSuccess();
      setState(next);
    }
  };

  const handleResolveEvent = (optionIndex: number) => {
    const { state: next, result } = resolvePendingEvent(state, optionIndex);
    if (result.ok) {
      fabSfx.playSelect();
      setState(next);
    }
  };

  const sc = getScenario(state);
  const { installedCap, bottleneckId } = getFabCapMetrics(state);
  const cycle = getCycleFactor(state);
  const year = Math.floor((state.month - 1) / 12) + 1;
  const monthInYear = ((state.month - 1) % 12) + 1;
  const quarter = Math.floor((monthInYear - 1) / 3) + 1;
  const bnBay = BAYS.find(b => b.id === bottleneckId)!;
  const fin = state.finance;
  const bs = fin.balanceSheet;
  const cov = fin.covenants;
  const pnl = state.lastPnl;

  const selBay = selectedSlot ? BAYS.find(b => b.id === selectedSlot.bayId) : null;
  const selData = selectedSlot && selBay ? state.slots[selBay.id][selectedSlot.index] : null;
  const unlockedLimit = Math.min(10, Math.floor(state.cleanroomCap / 2500));
  const selLocked = !!(selectedSlot && selBay && !selBay.special20nm && selectedSlot.index >= unlockedLimit);
  const selNewBanned = selBay ? isNewToolBanned(state, selBay.id) : false;

  const lowStockCount = (['wafer', 'resist', 'slurry'] as MaterialId[]).filter(
    k => state.ops.materials[k].monthsCover < 1.0
  ).length;

  const selNewCost = selBay ? getToolEffectiveCost(state, selBay.id, false) : 0;
  const selAltCost = selBay ? getToolEffectiveCost(state, selBay.id, true) : 0;

  return (
    <div className="max-w-7xl mx-auto px-4 py-4 space-y-4">
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold shadow-lg">
          {toast}
        </div>
      )}

      {/* 顶部企业经营驾驶舱 */}
      <header className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-bold">晶圆纪元：12 英寸存储 Foundry 模拟经营</h1>
            <span className="text-xs px-2 py-0.5 rounded-full bg-blue-950 border border-blue-700 text-blue-200 font-semibold">
              {sc.name}
            </span>
            <span className={`text-xs px-2 py-0.5 rounded-full border font-mono font-bold ${ratingBadgeStyle(fin.creditRating)}`}>
              评级 {fin.creditRating}
            </span>
            <span className={`text-xs px-2 py-0.5 rounded-full border font-mono ${cycle >= 0 ? 'border-emerald-500 text-emerald-400' : 'border-amber-500 text-amber-400'}`}>
              硅周期 {cycle >= 0 ? '+' : ''}{(cycle * 100).toFixed(0)}%
            </span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-slate-950 border border-slate-700 font-mono text-sky-300">
              USD/RMB {fin.fxRate.toFixed(2)}{fin.fxHedged ? ' 锁汇' : ''}
            </span>
            {state.won && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-950 border border-emerald-600 text-emerald-300 font-semibold">
                20k 盈利标杆 ✓
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 mt-1">
            当前阶段：<strong className="text-slate-200">{fin.corporateStage}</strong> · 董事会信心{' '}
            <span className="font-mono text-slate-200">{fin.boardConfidence}/100</span> · 厂口碑{' '}
            <span className="font-mono text-slate-200">{state.reputation}/100</span> · {state.ops.infra.peakPowerMw}MW ·{' '}
            {state.ops.infra.vibrationUmPerSec}μm/s
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs font-mono">
            Y{year} Q{quarter} · M{monthInYear}
          </div>
          <button onClick={() => advance(1)} className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white cursor-pointer">
            推进 1 月 ▶
          </button>
          <button onClick={() => advance(3)} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 border border-slate-700 hover:border-blue-500 cursor-pointer">
            推进 1 季 ⏩
          </button>
          <button
            onClick={toggleMute}
            className="px-2.5 py-1.5 rounded-lg text-xs text-slate-300 border border-slate-700 hover:border-blue-500 cursor-pointer"
          >
            {muted ? '音效：关' : '音效：开'}
          </button>
          <button
            onClick={() => setScenarioModalOpen(true)}
            className="px-3 py-1.5 rounded-lg text-xs text-slate-300 border border-slate-700 hover:border-blue-500 cursor-pointer"
          >
            建厂背景
          </button>
        </div>
      </header>

      {/* CEO / CFO 核心经营 KPI 行 */}
      <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
          <div className="text-xs text-slate-400">货币现金 / 经营现金流</div>
          <div className={`text-lg font-bold font-mono ${state.cash < 5 ? 'text-red-400' : ''}`}>{state.cash.toFixed(1)} 亿</div>
          <div className={`text-xs font-mono ${pnl.operatingCashflow >= 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
            OCF {pnl.operatingCashflow >= 0 ? '+' : ''}{pnl.operatingCashflow.toFixed(2)}亿 · 跑道{' '}
            {cov.cashRunwayMonths >= 99 ? '稳健' : `${cov.cashRunwayMonths}月`}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
          <div className="text-xs text-slate-400">应收 AR / 待付设备款</div>
          <div className="text-lg font-bold font-mono text-sky-300">{fin.accountsReceivable.toFixed(1)} 亿</div>
          <div className={`text-xs font-mono ${bs.committedCapex > state.cash ? 'text-amber-400' : 'text-slate-400'}`}>
            DSO {fin.arDays}天 · 分期 {bs.committedCapex.toFixed(1)}亿
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
          <div className="text-xs text-slate-400">有效月产出 / 瓶颈</div>
          <div className="text-lg font-bold font-mono">{pnl.effectiveWpm.toLocaleString()} 片</div>
          <div className="text-xs text-slate-400">
            装机 {installedCap.toLocaleString()} · 瓶颈 {bnBay.short}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
          <div className="text-xs text-slate-400">加权良率（分节点）</div>
          <div className="text-lg font-bold font-mono">{state.yieldPct.toFixed(1)}%</div>
          <div className="text-[11px] font-mono text-slate-400 truncate">
            55:{state.nodes.n55.yieldPct.toFixed(0)}% · 28:{state.nodes.n28.unlocked ? `${state.nodes.n28.yieldPct.toFixed(0)}%` : '-'} · 20:
            {state.nodes.n20.unlocked ? `${state.nodes.n20.yieldPct.toFixed(0)}%` : '-'}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
          <div className="text-xs text-slate-400">毛利率 / 月净利润</div>
          <div
            className={`text-lg font-bold font-mono ${
              state.month === 1
                ? 'text-slate-300'
                : pnl.grossMarginPct >= 20
                  ? 'text-emerald-400'
                  : pnl.grossMarginPct >= 0
                    ? 'text-amber-300'
                    : 'text-red-400'
            }`}
          >
            {state.month === 1 ? '--' : `${pnl.grossMarginPct.toFixed(1)}%`}
          </div>
          <div className={`text-xs font-mono ${pnl.netProfit >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
            净利 {state.month === 1 ? '--' : `${pnl.netProfit >= 0 ? '+' : ''}${pnl.netProfit.toFixed(2)}亿`} · 折旧{' '}
            {(state.equipAssetCost / 72 + state.fabAssetCost / 240).toFixed(2)}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
          <div className="text-xs text-slate-400">资产负债率 / 银团红线</div>
          <div className={`text-lg font-bold font-mono ${cov.debtRatioBreach ? 'text-red-400' : ''}`}>
            {bs.debtToAssetPct.toFixed(1)}%
          </div>
          <div className={`text-xs font-mono ${cov.creditLineFrozen ? 'text-red-400 font-bold' : cov.anyBreach ? 'text-amber-400' : 'text-slate-400'}`}>
            债 {state.debt.toFixed(0)}亿 · {cov.creditLineFrozen ? '授信冻结' : cov.anyBreach ? '罚息6.8%' : '契约正常'}
          </div>
        </div>
      </section>

      {/* 导航 */}
      <nav className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { k: 'cleanroom' as const, label: '1. 3D 洁净室与设备 CapEx' },
          { k: 'ops' as const, label: `2. 产线运营 · 厂务与供应商${lowStockCount > 0 ? ` (!缺料${lowStockCount})` : ''}` },
          { k: 'orders' as const, label: `3. 客户订单与账期 (${state.rfqs.length})` },
          { k: 'process' as const, label: '4. 工艺研发与单片成本' },
          { k: 'finance' as const, label: `5. CFO 三表、契约与季报${cov.anyBreach ? ' (!红线预警)' : ''}` }
        ].map(item => (
          <button
            key={item.k}
            onClick={() => setTab(item.k)}
            className={`px-3.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap ${
              tab === item.k ? 'bg-blue-600 border-blue-500 text-white' : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {/* TAB 1: 3D 洁净室与设备采购 */}
      {tab === 'cleanroom' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold">
                  {viewMode === '3d'
                    ? '12 英寸 3D 洁净室（Three.js PBR + Blender .glb 实时加载）'
                    : '12 英寸 2.5D 等距洁净室（PixiJS v8 轻量模式）'}
                </h2>
                <p className="text-xs text-slate-400">
                  {viewMode === '3d'
                    ? '左键 360° 旋转、滚轮缩放、点击底座按 30/50/20 分期签约机台或执行大修，支持拖入 Blender .glb 热替换。'
                    : '悬停机台查看详情，点击「+」地坪空位直接签约摆放设备。'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-slate-700 overflow-hidden text-xs">
                  <button
                    onClick={() => setViewMode('3d')}
                    className={`px-2.5 py-1.5 font-semibold cursor-pointer ${
                      viewMode === '3d' ? 'bg-blue-600 text-white' : 'bg-slate-950 text-slate-400 hover:text-white'
                    }`}
                  >
                    3D (Blender GLB)
                  </button>
                  <button
                    onClick={() => setViewMode('25d')}
                    className={`px-2.5 py-1.5 font-semibold cursor-pointer ${
                      viewMode === '25d' ? 'bg-blue-600 text-white' : 'bg-slate-950 text-slate-400 hover:text-white'
                    }`}
                  >
                    2.5D (PixiJS)
                  </button>
                </div>
                <button
                  onClick={handleExpandCleanroom}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
                >
                  扩建洁净室 (+5k / 8.0亿)
                </button>
              </div>
            </div>

            {viewMode === '3d' ? (
              <Cleanroom3DCanvas state={state} selectedSlot={selectedSlot} onSelectSlot={handleSelectSlot} />
            ) : (
              <CleanroomPixiCanvas state={state} selectedSlot={selectedSlot} onSelectSlot={handleSelectSlot} />
            )}

            {/* 选中槽位操作条（标明 30% 首付 + 50% Move-in + 20% FAC 分期付款条款） */}
            <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
              {!selectedSlot || !selBay ? (
                <div className="text-slate-400">
                  点击上方 3D / 2.5D 洁净室中的任意槽位即可签约采购设备（30% 下单 / 50% Move-in / 20% FAC 分期）、查看厂商或执行大修。
                </div>
              ) : selLocked ? (
                <div className="text-amber-400">{selBay.name} #{selectedSlot.index + 1} 尚未覆盖洁净室，请先点击「扩建洁净室」。</div>
              ) : selData ? (
                <>
                  <div>
                    <div className="font-bold">
                      {selBay.name} #{selectedSlot.index + 1} · {selData.isAlt ? selBay.altVendor : selBay.newVendor}
                    </div>
                    <div className="text-slate-400 mt-0.5 font-mono">
                      {selData.status === 'building'
                        ? `Move-in / Hook-up 施工中（剩 ${selData.monthsLeft} 月）`
                        : `运行中 (+${selBay.capPerUnit} WPM) · 健康度 ${selData.health}% · 机龄 ${selData.ageMonths} 月`}
                    </div>
                  </div>
                  {selData.status === 'active' && selData.health < 95 && (
                    <button
                      onClick={handleOverhaulSelected}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer shrink-0"
                    >
                      单机大修翻新 (0.22亿 → 100%)
                    </button>
                  )}
                </>
              ) : (
                <>
                  <div>
                    <div className="font-bold">
                      设备采购签约：{selBay.name} #{selectedSlot.index + 1}（+{selBay.capPerUnit} WPM · 交期 {selBay.lead} 月）
                    </div>
                    <div className="text-slate-400">
                      {selNewBanned
                        ? `出口管制：禁购 ${selBay.newVendor}，仅可采购 ${selBay.altVendor}`
                        : `分期条款：签约首付 30%，Move-in 付 50%，FAC 验收付 20%`}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <button
                      disabled={selNewBanned}
                      onClick={() => handleBuySlot(false)}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 hover:border-blue-500 disabled:opacity-40 cursor-pointer"
                    >
                      {selNewBanned
                        ? '出口管制禁购'
                        : `全新一线 总${selNewCost}亿 (首付${(selNewCost * 0.3).toFixed(2)}亿)`}
                    </button>
                    <button
                      onClick={() => handleBuySlot(true)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
                    >
                      {selBay.altLabel} 总{selAltCost}亿 (首付{(selAltCost * 0.3).toFixed(2)}亿)
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="lg:col-span-4 space-y-4">
            {/* 实时在途 Move-in / 二次配 Hook-up / 扩建工程与分期款监控 */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold">在途工程与待付设备分期款</h2>
                <span className="text-xs font-mono text-amber-300">待付 {bs.committedCapex.toFixed(1)}亿</span>
              </div>
              {(() => {
                const buildingSlots: Array<{ label: string; stage: string; left: number }> = [];
                for (const b of BAYS) {
                  state.slots[b.id].forEach((s, idx) => {
                    if (s && s.status === 'building') {
                      const stage = s.monthsLeft >= 3 ? '二次配定位' : s.monthsLeft === 2 ? 'Move-in 搬入/接管' : 'FAC 验收通线';
                      buildingSlots.push({ label: `${b.short} #${idx + 1}`, stage, left: s.monthsLeft });
                    }
                  });
                }
                const hasAny = buildingSlots.length > 0 || state.pipeline.length > 0;
                if (!hasAny) {
                  return (
                    <div className="text-xs text-slate-400 p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                      当前无在建施工项目。点击 3D 洁净室空位可按 30/50/20 分期签约设备，或在「CFO 三表」查看银团红线与季报。
                    </div>
                  );
                }
                return (
                  <div className="space-y-1.5 max-h-44 overflow-y-auto text-xs">
                    {state.pipeline.map((p, i) => (
                      <div key={`p-${i}`} className="flex justify-between items-center p-2 rounded bg-blue-950/40 border border-blue-800/60">
                        <span className="font-semibold text-blue-200">{p.name}</span>
                        <span className="font-mono text-amber-300">剩 {p.monthsLeft} 月</span>
                      </div>
                    ))}
                    {buildingSlots.map((bItem, i) => (
                      <div key={`b-${i}`} className="flex justify-between items-center p-2 rounded bg-slate-950 border border-slate-800">
                        <span><strong>{bItem.label}</strong> · <span className="text-amber-300">{bItem.stage}</span></span>
                        <span className="font-mono text-slate-400">剩 {bItem.left} 月</span>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold">企业经营日志</h2>
                <span className="text-xs text-slate-400 font-mono">经营挑战 {state.seenEventIds.length}/40</span>
              </div>
              <div className="space-y-1.5 max-h-[340px] overflow-y-auto text-xs text-slate-300">
                {state.logs.map((l, i) => (
                  <div key={i} className="p-2 rounded bg-slate-950 border border-slate-800/80 leading-snug">{l}</div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: 精细化产线运营 · 厂务水电气防微振 · 品保/Kaizen 与供应商 */}
      {tab === 'ops' && (
        <FabOpsPanel
          state={state}
          onSetDispatch={p => { fabSfx.playSelect(); setState(prev => setDispatchPolicy(prev, p)); }}
          onSetPm={p => { fabSfx.playSelect(); setState(prev => setPmPolicy(prev, p)); }}
          onSetShift={p => { fabSfx.playSelect(); setState(prev => setShiftPolicy(prev, p)); }}
          onSetSalaryTier={t => { fabSfx.playSelect(); setState(prev => setSalaryTier(prev, t)); }}
          onSetDefectFocus={f => { fabSfx.playSelect(); setState(prev => setDefectFocus(prev, f)); }}
          onToggleAutoReplenish={en => setState(prev => setAutoReplenish(prev, en))}
          onSetMaterialSupplier={(mId, tier) => { fabSfx.playSelect(); setState(prev => setMaterialSupplier(prev, mId, tier)); }}
          onStockpile={mId => {
            const { state: next, result } = stockpileMaterial(state, mId, 2.0);
            if (result.message) showToast(result.message);
            if (result.ok) { fabSfx.playDealSuccess(); setState(next); }
          }}
          onOverhaulAll={() => {
            const { state: next, result } = overhaulAgingTools(state, 78);
            if (result.message) showToast(result.message);
            if (result.ok) { fabSfx.playPlaceTool(); setState(next); }
          }}
          onUpgradeCim={() => {
            const { state: next, result } = upgradeCim(state);
            if (result.message) showToast(result.message);
            if (result.ok) { fabSfx.playBuildMajor(); setState(next); }
          }}
          onUpgradeInfra={kind => {
            const { state: next, result } = upgradeFacilityInfra(state, kind);
            if (result.message) showToast(result.message);
            if (result.ok) { fabSfx.playBuildMajor(); setState(next); }
          }}
          onToggleMpw={en => { fabSfx.playSelect(); setState(prev => setMpwEnabled(prev, en)); }}
          onSetQaInspection={lv => { fabSfx.playSelect(); setState(prev => setQaInspection(prev, lv)); }}
          onUpgradeQaCert={() => {
            const { state: next, result } = upgradeQaCertification(state);
            if (result.message) showToast(result.message);
            if (result.ok) { fabSfx.playDealSuccess(); setState(next); }
          }}
          onStartKaizen={kid => {
            const { state: next, result } = startKaizenProject(state, kid);
            if (result.message) showToast(result.message);
            if (result.ok) { fabSfx.playBuildMajor(); setState(next); }
          }}
        />
      )}

      {tab === 'orders' && (
        <OrdersPanel state={state} onNegotiate={handleNegotiate} onFindRfq={handleFindRfq} />
      )}

      {tab === 'process' && (
        <ProcessPanel
          state={state}
          onStartResearch={handleStartResearch}
          onChangeRdLevel={lv => setState(prev => ({ ...prev, rdLevel: lv }))}
          onChangeMix={(nk, val) => setState(prev => ({ ...prev, mix: { ...prev.mix, [nk]: val } }))}
        />
      )}

      {tab === 'finance' && (
        <FinancePanel
          state={state}
          onChangeStaff={(role: StaffRoleId, val: number) =>
            setState(prev => ({ ...prev, staff: { ...prev.staff, [role]: val } }))
          }
          onAutoStaff={() => {
            const target = Math.max(installedCap, state.cleanroomCap);
            const rec = getRecommendedStaff(target);
            setState(prev => {
              const next = cloneState(prev);
              next.staff = rec;
              appendLog(next, `一键配齐匹配 ${target.toLocaleString()} WPM 的标准编制。`);
              return next;
            });
          }}
          onBorrow={() => {
            const { state: next, result } = borrowBankLoan(state, 15);
            if (result.message) showToast(result.message);
            if (result.ok) { fabSfx.playDealSuccess(); setState(next); }
          }}
          onRepay={() => {
            const { state: next, result } = repayBankLoan(state, 15);
            if (result.message) showToast(result.message);
            if (result.ok) { fabSfx.playSelect(); setState(next); }
          }}
          onRaiseEquity={() => {
            const { state: next, result } = raiseEquityRound(state);
            if (result.message) showToast(result.message);
            if (result.ok) { fabSfx.playBuildMajor(); setState(next); }
          }}
          onFactorAr={() => {
            const { state: next, result } = factorAccountsReceivable(state);
            if (result.message) showToast(result.message);
            if (result.ok) { fabSfx.playDealSuccess(); setState(next); }
          }}
          onToggleFxHedge={() => {
            fabSfx.playSelect();
            setState(prev => toggleFxHedging(prev));
          }}
          onClaimSubsidy={handleClaimSubsidy}
        />
      )}

      {/* 企业决策与债务重组弹窗层 */}
      <ScenarioModal
        open={scenarioModalOpen}
        currentScenario={state.scenarioId}
        onSelect={handleSelectScenario}
        onClose={() => setScenarioModalOpen(false)}
      />
      <EventModal state={state} onResolve={handleResolveEvent} />
      <EndingModal
        state={state}
        onRestructure={() => {
          const { state: next, result } = applyDebtRestructuring(state);
          if (result.message) showToast(result.message);
          if (result.ok) { fabSfx.playAlert(); setState(next); }
        }}
        onOpenScenarios={() => setScenarioModalOpen(true)}
      />
    </div>
  );
}
