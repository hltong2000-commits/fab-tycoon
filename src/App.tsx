import { useEffect, useState } from 'react';
import { Cleanroom3DCanvas } from './components/Cleanroom3DCanvas';
import { CleanroomPixiCanvas, type SelectedSlot } from './components/CleanroomPixiCanvas';
import { FinancePanel } from './components/FinancePanel';
import { EndingModal, EventModal, ScenarioModal } from './components/GameModals';
import { OrdersPanel } from './components/OrdersPanel';
import { ProcessPanel } from './components/ProcessPanel';
import { BAYS, TARGET_WPM } from './engine/constants';
import {
  appendLog,
  buyIntoSlot,
  claimSubsidy,
  cloneState,
  createInitialState,
  expandCleanroom,
  getCycleFactor,
  getFabCapMetrics,
  getLoanLimit,
  getRecommendedStaff,
  getScenario,
  getToolEffectiveCost,
  getYieldCeiling,
  isNewToolBanned,
  negotiateRfq,
  resolvePendingEvent,
  spawnRfqsInPlace,
  startNodeResearch,
  stepMonth
} from './engine/simulation';
import { fabSfx } from './engine/sfx';
import type { FabState, NodeId, RfqAction, ScenarioId, StaffRoleId } from './engine/types';

type TabKey = 'cleanroom' | 'orders' | 'process' | 'finance';
type CleanroomViewMode = '3d' | '25d';
const SAVE_KEY = 'fab_tycoon_formal_save_v1';

function loadSavedState(): FabState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FabState;
    if (parsed && parsed.slots && parsed.scenarioId) return parsed;
  } catch {
    // ignore storage errors
  }
  return null;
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
    setTimeout(() => setToast(null), 2600);
  };

  const advance = (months: number) => {
    let triggeredAlert = false;
    let lastProfitable = false;
    setState(prev => {
      let next = prev;
      for (let i = 0; i < months; i++) {
        next = stepMonth(next);
        lastProfitable = next.lastPnl.netProfit >= 0;
        if (next.pendingEventId) {
          triggeredAlert = true;
          break;
        }
        if (next.won || next.lost) break;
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
    appendLog(next, 'BD 主动拜访客户（-0.3亿），带回新询盘！');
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
  const totalContractWpm = state.contracts.reduce((s, c) => s + c.wpm, 0);
  const bnBay = BAYS.find(b => b.id === bottleneckId)!;

  const selBay = selectedSlot ? BAYS.find(b => b.id === selectedSlot.bayId) : null;
  const selData = selectedSlot && selBay ? state.slots[selBay.id][selectedSlot.index] : null;
  const unlockedLimit = Math.min(10, Math.floor(state.cleanroomCap / 2500));
  const selLocked = !!(selectedSlot && selBay && !selBay.special20nm && selectedSlot.index >= unlockedLimit);
  const selNewBanned = selBay ? isNewToolBanned(state, selBay.id) : false;

  return (
    <div className="max-w-7xl mx-auto px-4 py-4 space-y-4">
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold shadow-lg">
          {toast}
        </div>
      )}

      {/* 顶部栏 */}
      <header className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-bold">晶圆纪元：存储代工</h1>
            <span className="text-xs px-2 py-0.5 rounded-full bg-blue-950 border border-blue-700 text-blue-200 font-semibold">
              {sc.name} · {sc.difficulty}
            </span>
            <span className={`text-xs px-2 py-0.5 rounded-full border font-mono ${cycle >= 0 ? 'border-emerald-500 text-emerald-400' : 'border-amber-500 text-amber-400'}`}>
              硅周期 {cycle >= 0 ? '+' : ''}{(cycle * 100).toFixed(0)}%
            </span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-slate-950 border border-slate-700 font-mono">口碑 {state.reputation}/100</span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            通关目标：有效月产出 ≥ {TARGET_WPM.toLocaleString()} 片 · 综合良率 ≥ 85% · 连续 3 月盈利（2.5D 等距洁净室 + 30 行业事件）
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs font-mono">
            Y{year} M{monthInYear} · 连盈 {state.profitStreak}/3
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
            切换剧本
          </button>
        </div>
      </header>

      {/* KPI 行 */}
      <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
          <div className="text-xs text-slate-400">现金余额</div>
          <div className={`text-lg font-bold font-mono ${state.cash < 10 ? 'text-red-400' : ''}`}>{state.cash.toFixed(1)} 亿</div>
          <div className="text-xs font-mono text-slate-400">现金流 {state.lastPnl.cashflow >= 0 ? '+' : ''}{state.lastPnl.cashflow.toFixed(2)}亿</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
          <div className="text-xs text-slate-400">有效月产出</div>
          <div className="text-lg font-bold font-mono">{state.lastPnl.effectiveWpm.toLocaleString()} 片</div>
          <div className="text-xs text-slate-400">装机 {installedCap.toLocaleString()} · 瓶颈 {bnBay.short}</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
          <div className="text-xs text-slate-400">已签合约</div>
          <div className="text-lg font-bold font-mono">{totalContractWpm.toLocaleString()} 片</div>
          <div className="text-xs text-slate-400">{state.contracts.length} 合约 · {state.rfqs.length} 待谈</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
          <div className="text-xs text-slate-400">综合良率</div>
          <div className="text-lg font-bold font-mono">{state.yieldPct.toFixed(1)}%</div>
          <div className="text-xs text-slate-400">上限 {getYieldCeiling(state)}%</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
          <div className="text-xs text-slate-400">上月净利润</div>
          <div className={`text-lg font-bold font-mono ${state.lastPnl.netProfit >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
            {state.month === 1 ? '--' : `${state.lastPnl.netProfit >= 0 ? '+' : ''}${state.lastPnl.netProfit.toFixed(2)} 亿`}
          </div>
          <div className="text-xs font-mono text-slate-400">月折旧 {(state.equipAssetCost / 72 + state.fabAssetCost / 240).toFixed(2)}亿</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
          <div className="text-xs text-slate-400">人员 / 负债</div>
          <div className="text-lg font-bold font-mono">
            {Object.values(state.staff).reduce((a, b) => a + b, 0)}人 / {state.debt.toFixed(0)}亿
          </div>
          <div className="text-xs text-slate-400">洁净室上限 {state.cleanroomCap.toLocaleString()}</div>
        </div>
      </section>

      {/* 导航 */}
      <nav className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { k: 'cleanroom' as const, label: '1. PixiJS 2D 洁净室' },
          { k: 'orders' as const, label: `2. Fabless 客户订单 (${state.rfqs.length})` },
          { k: 'process' as const, label: '3. 工艺研发与良率' },
          { k: 'finance' as const, label: '4. 人员、补贴与报表' }
        ].map(item => (
          <button
            key={item.k}
            onClick={() => setTab(item.k)}
            className={`px-3.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
              tab === item.k ? 'bg-blue-600 border-blue-500 text-white' : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {/* 主区域 */}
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
                    ? '支持左键 360° 旋转、滚轮缩放、点击底座摆放机台，并可直接拖入你的 Blender .glb 模型热替换！'
                    : '悬停机台查看详情，点击「+」地坪空位直接摆放设备，闪烁琥珀光环表示瓶颈工段。'}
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

            {/* 选中槽位操作条 */}
            <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
              {!selectedSlot || !selBay ? (
                <div className="text-slate-400">点击上方 3D / 2.5D 洁净室中的任意槽位即可采购摆机台或查看设备状态。</div>
              ) : selLocked ? (
                <div className="text-amber-400">{selBay.name} #{selectedSlot.index + 1} 尚未覆盖洁净室，请先点击「扩建洁净室」。</div>
              ) : selData ? (
                <div>
                  <span className="font-bold">{selBay.name} #{selectedSlot.index + 1}</span> ·{' '}
                  {selData.isAlt ? selBay.altLabel : '全新一线设备'} ·{' '}
                  {selData.status === 'building' ? `施工中（剩 ${selData.monthsLeft} 月）` : `运行中 (+${selBay.capPerUnit} WPM)`}
                </div>
              ) : (
                <>
                  <div>
                    <div className="font-bold">摆放机台：{selBay.name} #{selectedSlot.index + 1}（+{selBay.capPerUnit} WPM · 交期 {selBay.lead} 月）</div>
                    <div className="text-slate-400">
                      {selNewBanned ? '本剧本受出口管制限制，该工段仅允许采购国产/翻新设备。' : '全新一线良率上限高；国产/二手大幅降折旧。'}
                    </div>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      disabled={selNewBanned}
                      onClick={() => handleBuySlot(false)}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 hover:border-blue-500 disabled:opacity-40 cursor-pointer"
                    >
                      {selNewBanned ? '出口管制禁购' : `全新一线 (${getToolEffectiveCost(state, selBay.id, false)}亿)`}
                    </button>
                    <button onClick={() => handleBuySlot(true)} className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer">
                      {selBay.altLabel} ({getToolEffectiveCost(state, selBay.id, true)}亿)
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="lg:col-span-4 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">运营日志</h2>
              <span className="text-xs text-slate-400 font-mono">事件已遇 {state.seenEventIds.length}/30</span>
            </div>
            <div className="space-y-1.5 max-h-96 overflow-y-auto text-xs text-slate-300">
              {state.logs.map((l, i) => (
                <div key={i} className="p-2 rounded bg-slate-950 border border-slate-800/80 leading-snug">{l}</div>
              ))}
            </div>
          </div>
        </div>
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
            if (state.debt + 15 > getLoanLimit(state)) {
              showToast('超出银团抵押额度上限');
              return;
            }
            setState(prev => {
              const next = cloneState(prev);
              next.debt += 15;
              next.cash = Number((next.cash + 15).toFixed(2));
              appendLog(next, '提款银团设备抵押贷款 +15 亿元。');
              return next;
            });
          }}
          onRepay={() => {
            const amt = Math.min(15, state.debt);
            if (amt <= 0 || state.cash < amt) {
              showToast('无需还款或现金不足');
              return;
            }
            setState(prev => {
              const next = cloneState(prev);
              next.debt -= amt;
              next.cash = Number((next.cash - amt).toFixed(2));
              appendLog(next, `偿还银团贷款 ${amt} 亿元。`);
              return next;
            });
          }}
          onRaiseEquity={() => {
            if (state.equityRoundsLeft <= 0) return;
            setState(prev => {
              const next = cloneState(prev);
              next.equityRoundsLeft -= 1;
              next.cash = Number((next.cash + 25).toFixed(2));
              appendLog(next, '完成产业大基金股权融资，到账 +25 亿元！');
              return next;
            });
          }}
          onClaimSubsidy={handleClaimSubsidy}
        />
      )}

      {/* 弹窗层 */}
      <ScenarioModal
        open={scenarioModalOpen}
        currentScenario={state.scenarioId}
        onSelect={handleSelectScenario}
        onClose={() => setScenarioModalOpen(false)}
      />
      <EventModal state={state} onResolve={handleResolveEvent} />
      <EndingModal
        state={state}
        onContinueEndless={() => setState(prev => ({ ...prev, endless: true }))}
        onOpenScenarios={() => setScenarioModalOpen(true)}
      />
    </div>
  );
}
