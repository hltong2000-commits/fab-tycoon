import { useState } from 'react';
import {
  BAYS,
  CIM_LEVELS,
  DEFECT_FOCUSES,
  DISPATCH_POLICIES,
  GAS_EHS_INFRA,
  KAIZEN_PROJECTS,
  MATERIAL_CONFIGS,
  PM_POLICIES,
  POWER_INFRA,
  QA_CERTIFICATIONS,
  QA_INSPECTIONS,
  SALARY_TIERS,
  SHIFT_POLICIES,
  VIBRATION_INFRA,
  WATER_INFRA
} from '../engine/constants';
import { estimateMonthlyMaterialBill } from '../engine/simulation';
import type {
  CimLevel,
  DefectFocus,
  DispatchPolicy,
  FabState,
  InfraLevel,
  KaizenId,
  MaterialId,
  PmPolicy,
  QaInspectionLevel,
  SalaryTier,
  ShiftPolicy,
  SupplierTier
} from '../engine/types';

interface Props {
  state: FabState;
  onSetDispatch: (p: DispatchPolicy) => void;
  onSetPm: (p: PmPolicy) => void;
  onSetShift: (p: ShiftPolicy) => void;
  onSetSalaryTier: (t: SalaryTier) => void;
  onSetDefectFocus: (f: DefectFocus) => void;
  onToggleAutoReplenish: (enabled: boolean) => void;
  onSetMaterialSupplier: (matId: MaterialId, tier: SupplierTier) => void;
  onStockpile: (matId: MaterialId) => void;
  onOverhaulAll: () => void;
  onUpgradeCim: () => void;
  onUpgradeInfra: (kind: 'power' | 'water' | 'vibration' | 'gas_ehs') => void;
  onToggleMpw: (enabled: boolean) => void;
  onSetQaInspection: (lv: QaInspectionLevel) => void;
  onUpgradeQaCert: () => void;
  onStartKaizen: (id: KaizenId) => void;
}

type OpsSubTab = 'production' | 'facility' | 'quality_kaizen' | 'supply_market';

export function FabOpsPanel({
  state,
  onSetDispatch,
  onSetPm,
  onSetShift,
  onSetSalaryTier,
  onSetDefectFocus,
  onToggleAutoReplenish,
  onSetMaterialSupplier,
  onStockpile,
  onOverhaulAll,
  onUpgradeCim,
  onUpgradeInfra,
  onToggleMpw,
  onSetQaInspection,
  onUpgradeQaCert,
  onStartKaizen
}: Props) {
  const [subTab, setSubTab] = useState<OpsSubTab>('production');
  const { ops } = state;
  const { infra, pareto, qa } = ops;

  const paretoItems: Array<{ id: DefectFocus; loss: number; color: string }> = [
    { id: 'overlay', loss: pareto.overlayLoss, color: 'bg-amber-500' },
    { id: 'particle', loss: pareto.particleLoss, color: 'bg-sky-500' },
    { id: 'drift', loss: pareto.driftLoss, color: 'bg-purple-500' },
    { id: 'scrap', loss: pareto.scrapLoss, color: 'bg-red-500' }
  ];
  const maxLoss = Math.max(1, ...paretoItems.map(x => x.loss));

  const nextPower = infra.powerLevel < 3 ? POWER_INFRA[(infra.powerLevel + 1) as InfraLevel] : null;
  const nextWater = infra.waterLevel < 3 ? WATER_INFRA[(infra.waterLevel + 1) as InfraLevel] : null;
  const nextVib = infra.vibrationLevel < 3 ? VIBRATION_INFRA[(infra.vibrationLevel + 1) as InfraLevel] : null;
  const nextGas = infra.gasEhsLevel < 3 ? GAS_EHS_INFRA[(infra.gasEhsLevel + 1) as InfraLevel] : null;
  const nextCim = ops.cimLevel < 3 ? CIM_LEVELS[(ops.cimLevel + 1) as CimLevel] : null;

  const nextCertKey = qa.certLevel === 'consumer' ? 'industrial' : qa.certLevel === 'industrial' ? 'automotive' : null;
  const nextCert = nextCertKey ? QA_CERTIFICATIONS[nextCertKey] : null;
  const kaizenDoneCount = Object.values(ops.kaizenCompleted).filter(Boolean).length;

  return (
    <div className="space-y-4">
      {/* 顶部全局运营遥测 6 指标 */}
      <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
          <div className="text-slate-400">周期 / WIP / 步数</div>
          <div className={`text-base font-bold font-mono ${ops.cycleTimeDays > 55 ? 'text-amber-400' : 'text-slate-100'}`}>
            {ops.cycleTimeDays}天 · {ops.monthlyKMoves}k
          </div>
          <div className="text-slate-400">WIP {ops.wipWafers.toLocaleString()} 片</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
          <div className="text-slate-400">OEE / 健康度 / 流失</div>
          <div className="text-base font-bold font-mono">{ops.avgOeePct}% · {ops.avgHealthPct}%</div>
          <div className={`${ops.turnoverPct > 2.8 ? 'text-red-400' : 'text-slate-400'}`}>
            流失率 {ops.turnoverPct}% · 疲劳 {ops.fatiguePct}%
          </div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
          <div className="text-slate-400">水电 / 防微振</div>
          <div className="text-base font-bold font-mono text-amber-300">{infra.peakPowerMw}MW · {infra.vibrationUmPerSec}μm/s</div>
          <div className="text-slate-400">纯水 {infra.upwTonsPerDay.toLocaleString()}吨/天 ({infra.waterRecyclePct}%)</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
          <div className="text-slate-400">品保 DPPM / 认证</div>
          <div className={`text-base font-bold font-mono ${qa.dppm <= 50 ? 'text-emerald-400' : qa.dppm > 150 ? 'text-red-400' : 'text-sky-300'}`}>
            {qa.dppm} DPPM
          </div>
          <div className="text-slate-400">{QA_CERTIFICATIONS[qa.certLevel].name.split(' ')[0]} · RMA {qa.lastRmaCost.toFixed(2)}亿</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
          <div className="text-slate-400">EHS 安全生产 / MPW</div>
          <div className="text-base font-bold font-mono text-emerald-400">{infra.safeDaysStreak} 天</div>
          <div className="text-slate-400">EHS {infra.ehsScore}分 · MPW +{qa.lastMpwRevenue.toFixed(2)}亿</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
          <div className="text-slate-400">利基存储市占 / Kaizen</div>
          <div className="text-base font-bold font-mono text-blue-300">{ops.myMarketSharePct}%</div>
          <div className="text-slate-400">改善专案 {kaizenDoneCount}/6 · CIM L{ops.cimLevel}</div>
        </div>
      </section>

      {/* 子视图切换栏 */}
      <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
        {[
          { k: 'production' as const, label: '① 派工、PM 保养、薪酬与帕累托' },
          { k: 'facility' as const, label: '② 厂务基建（水/电/特气/防微振）与 CIM' },
          { k: 'quality_kaizen' as const, label: `③ 品保认证、MPW 拼片与 Kaizen (${kaizenDoneCount}/6)` },
          { k: 'supply_market' as const, label: '④ 耗材库存、海内外供应商与竞品情报' }
        ].map(t => (
          <button
            key={t.k}
            onClick={() => setSubTab(t.k)}
            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap transition ${
              subTab === t.k
                ? 'bg-slate-100 border-slate-100 text-slate-950'
                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 子视图 1：产线调度、PM 保养、班制薪酬与良率帕累托 */}
      {subTab === 'production' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-100">产线调度（RTD 派工 · PM 保养 · 班制与薪酬）</h2>
              <button
                onClick={onOverhaulAll}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
              >
                一键大修老化机台 (&lt;78% · 0.22亿/台)
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-300">RTD 实时派工策略（重入式晶圆流）</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(Object.keys(DISPATCH_POLICIES) as DispatchPolicy[]).map(k => {
                  const p = DISPATCH_POLICIES[k];
                  const active = ops.dispatchPolicy === k;
                  return (
                    <button
                      key={k}
                      onClick={() => onSetDispatch(k)}
                      className={`p-2.5 rounded-lg border text-left text-xs cursor-pointer transition ${
                        active ? 'bg-blue-600 border-blue-500 text-white' : 'bg-slate-950 border-slate-800 text-slate-200 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex justify-between font-bold">
                        <span>{p.name}</span>
                        <span className="opacity-80">{p.tag}</span>
                      </div>
                      <div className="mt-1 opacity-80 leading-snug">{p.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-300">PM 预防性维护</div>
                {(Object.keys(PM_POLICIES) as PmPolicy[]).map(k => {
                  const pm = PM_POLICIES[k];
                  return (
                    <button
                      key={k}
                      onClick={() => onSetPm(k)}
                      className={`w-full p-2 rounded-lg border text-left text-xs cursor-pointer transition ${
                        ops.pmPolicy === k ? 'bg-emerald-700 border-emerald-500 text-white' : 'bg-slate-950 border-slate-800 text-slate-200 hover:border-slate-600'
                      }`}
                    >
                      <div className="font-bold">{pm.name}</div>
                      <div className="opacity-80">{pm.desc}</div>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-semibold text-slate-300">
                  <span>班制排班</span>
                  <span className={`font-mono ${ops.fatiguePct > 55 ? 'text-red-400' : 'text-slate-400'}`}>疲劳 {ops.fatiguePct}%</span>
                </div>
                {(Object.keys(SHIFT_POLICIES) as ShiftPolicy[]).map(k => {
                  const sh = SHIFT_POLICIES[k];
                  return (
                    <button
                      key={k}
                      onClick={() => onSetShift(k)}
                      className={`w-full p-2 rounded-lg border text-left text-xs cursor-pointer transition ${
                        ops.shiftPolicy === k ? 'bg-amber-600 border-amber-500 text-white' : 'bg-slate-950 border-slate-800 text-slate-200 hover:border-slate-600'
                      }`}
                    >
                      <div className="font-bold">{sh.name}</div>
                      <div className="opacity-80">{sh.desc}</div>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-semibold text-slate-300">
                  <span>薪酬激励档位</span>
                  <span className={`font-mono ${ops.turnoverPct > 2.8 ? 'text-red-400' : 'text-slate-400'}`}>流失 {ops.turnoverPct}%</span>
                </div>
                {(Object.keys(SALARY_TIERS) as SalaryTier[]).map(k => {
                  const sl = SALARY_TIERS[k];
                  return (
                    <button
                      key={k}
                      onClick={() => onSetSalaryTier(k)}
                      className={`w-full p-2 rounded-lg border text-left text-xs cursor-pointer transition ${
                        ops.salaryTier === k ? 'bg-purple-700 border-purple-500 text-white' : 'bg-slate-950 border-slate-800 text-slate-200 hover:border-slate-600'
                      }`}
                    >
                      <div className="font-bold">{sl.name}</div>
                      <div className="opacity-80">{sl.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-300">6 大工段实时 OEE · 机台健康度 · 停机率 · 排队 WIP</div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="text-slate-400 border-b border-slate-800">
                      <th className="py-1.5 pr-2">工段</th>
                      <th className="py-1.5 px-2">OEE</th>
                      <th className="py-1.5 px-2">均健康度</th>
                      <th className="py-1.5 px-2">PM / 故障停机</th>
                      <th className="py-1.5 pl-2 text-right">排队 WIP</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono">
                    {BAYS.map(b => {
                      const m = ops.bayMetrics[b.id];
                      return (
                        <tr key={b.id} className="border-b border-slate-800/60">
                          <td className="py-1.5 pr-2 font-sans font-medium text-slate-200">{b.short}</td>
                          <td className="py-1.5 px-2 text-sky-300">{m.oeePct > 0 ? `${m.oeePct}%` : '--'}</td>
                          <td className={`py-1.5 px-2 ${m.avgHealth < 78 ? 'text-amber-400' : 'text-emerald-400'}`}>{m.avgHealth}%</td>
                          <td className="py-1.5 px-2 text-slate-400">{m.pmDowntimePct}% / {m.unplannedDownPct}%</td>
                          <td className="py-1.5 pl-2 text-right text-slate-200">{m.wipWafers.toLocaleString()} 片</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-100">YE 良率拆解与 4 维缺陷帕累托</h2>
              <span className="text-xs font-mono text-emerald-400">
                线良率 {pareto.lineYieldPct}% × 晶粒 {pareto.dieYieldPct}%
              </span>
            </div>
            <p className="text-xs text-slate-400">
              选中<strong>当前最大良率损失源</strong>进行定向攻关，每月良率爬坡速度额外 <strong>+20%</strong>！
            </p>
            <div className="space-y-2.5">
              {paretoItems.map(item => {
                const cfg = DEFECT_FOCUSES[item.id];
                const isFocus = ops.defectFocus === item.id;
                const isTop = item.loss === maxLoss;
                return (
                  <button
                    key={item.id}
                    onClick={() => onSetDefectFocus(item.id)}
                    className={`w-full p-3 rounded-lg border text-left text-xs cursor-pointer transition space-y-1.5 ${
                      isFocus ? 'bg-slate-950 border-blue-500 ring-1 ring-blue-500/40' : 'bg-slate-950 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-100">
                        {cfg.name}
                        {isTop && <span className="ml-1.5 px-1.5 py-0.5 rounded bg-red-950 text-red-300 text-[10px]">最大短板</span>}
                        {isFocus && <span className="ml-1.5 px-1.5 py-0.5 rounded bg-blue-600 text-white text-[10px]">攻关中</span>}
                      </span>
                      <span className="font-mono text-red-400">-{item.loss}%</span>
                    </div>
                    <div className="text-slate-400">{cfg.desc}</div>
                    <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div className={`h-full rounded-full ${item.color}`} style={{ width: `${Math.min(100, (item.loss / maxLoss) * 100)}%` }} />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 子视图 2：建厂工程量化指标 & 五大厂务基建（电 / 水 / 特气 / 防微振 / CIM） */}
      {subTab === 'facility' && (() => {
        const cleanroomAreaSqm = Math.round((state.cleanroomCap / 5000) * 3600);
        const activeTools = BAYS.reduce((acc, b) => acc + state.slots[b.id].filter(x => x && x.status === 'active').length, 0);
        const buildingTools = BAYS.reduce((acc, b) => acc + state.slots[b.id].filter(x => x && x.status === 'building').length, 0);
        const hookupPoints = (activeTools + buildingTools) * 14;
        const milestones = [
          { step: 'Phase 1', title: '土建封顶 & 防微振华夫板', done: infra.vibrationLevel >= 2, req: '升级至 VC-D 深桩华夫板' },
          { step: 'Phase 2', title: 'MEP 厂务双回路通电通水', done: infra.powerLevel >= 2 && infra.waterLevel >= 2, req: '电力 L2 + 超纯水 L2' },
          { step: 'Phase 3', title: '洁净室扩容至 15,000 WPM+', done: state.cleanroomCap >= 15000, req: '洁净室 ≥ 10,800 m²' },
          { step: 'Phase 4', title: '20nm 浸润光刻与工艺通线', done: state.nodes.n20.unlocked && state.slots.immersion.some(x => x?.status === 'active'), req: '解锁 20nm + ArF-i 投产' },
          { step: 'Phase 5', title: '20k 满产交付与盈利验收', done: state.lastPnl.effectiveWpm >= 20000, req: '有效良品 ≥ 20,000 片/月' }
        ];
        return (
          <div className="space-y-4">
            {/* 具体建厂工程量清单 */}
            <section className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-100">12 英寸存储晶圆厂建厂工程量实时台账</h2>
                  <p className="text-xs text-slate-400">所有数据与 3D 洁净室建筑（北侧 CUB 动力厂务区、两座自动立库、下层 Sub-Fab 夹层）实时联动。</p>
                </div>
                <span className="text-xs font-mono px-2.5 py-1 rounded-md bg-slate-950 border border-slate-700 text-sky-300">
                  洁净标准：黄光区 Class 10 · 其余 Class 100
                </span>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                  <div className="text-slate-400">洁净室建筑面积</div>
                  <div className="text-base font-bold font-mono text-slate-100">{cleanroomAreaSqm.toLocaleString()} m²</div>
                  <div className="text-slate-400">装机上限 {state.cleanroomCap.toLocaleString()} WPM</div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                  <div className="text-slate-400">二次配 Hook-up 点位</div>
                  <div className="text-base font-bold font-mono text-amber-300">{hookupPoints} 点</div>
                  <div className="text-slate-400">{activeTools} 已通线 · {buildingTools} 搬入施工</div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                  <div className="text-slate-400">下层 Sub-Fab 真空泵</div>
                  <div className="text-base font-bold font-mono text-sky-300">{activeTools * 2} 台</div>
                  <div className="text-slate-400">含 {Math.max(4, Math.ceil(activeTools * 0.6))} 套尾气洗涤单元</div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                  <div className="text-slate-400">AMHS 天车与立库</div>
                  <div className="text-base font-bold font-mono text-purple-300">20 车 · 2 立库</div>
                  <div className="text-slate-400">640 FOUP (16,000片缓存)</div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                  <div className="text-slate-400">CUB 动力总负荷</div>
                  <div className="text-base font-bold font-mono text-emerald-300">{infra.peakPowerMw} MW</div>
                  <div className="text-slate-400">UPW {infra.upwTonsPerDay.toLocaleString()} 吨/天</div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                  <div className="text-slate-400">累计资本开支 CapEx</div>
                  <div className="text-base font-bold font-mono text-slate-100">{(state.fabAssetCost + state.equipAssetCost).toFixed(1)} 亿</div>
                  <div className="text-slate-400">厂房 {state.fabAssetCost.toFixed(0)}亿 · 设备 {state.equipAssetCost.toFixed(0)}亿</div>
                </div>
              </div>

              {/* 建厂 5 阶段施工里程碑进度条 */}
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 pt-1 text-xs">
                {milestones.map(ms => (
                  <div
                    key={ms.step}
                    className={`p-2.5 rounded-lg border ${
                      ms.done ? 'bg-emerald-950/50 border-emerald-600/60 text-emerald-200' : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    <div className="flex justify-between font-mono font-bold">
                      <span>{ms.step}</span>
                      <span>{ms.done ? '✓ 已验收' : '待达标'}</span>
                    </div>
                    <div className="font-semibold text-slate-100 mt-0.5">{ms.title}</div>
                    <div className="text-[11px] opacity-80 mt-0.5">{ms.req}</div>
                  </div>
                ))}
              </div>
            </section>

            {/* 五大厂务基建升级卡片 */}
            <section className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-4">
              <div>
                <h2 className="text-sm font-bold text-slate-100">建厂五大核心厂务基建（电 / 水 / 气 / 防微振 VC 曲线 / CIM）</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  升级后 3D 园区北侧动力厂务区（CUB）与下层 Sub-Fab 防微振华夫立柱会同步扩容变装！
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                {[
                  {
                    title: '电力系统', badge: `L${infra.powerLevel}/3`, color: 'text-amber-300',
                    cur: POWER_INFRA[infra.powerLevel], next: nextPower,
                    btn: nextPower ? `升级 L${infra.powerLevel + 1} (${nextPower.upgradeCost}亿)` : '已达 220kV 绿电顶配',
                    onClick: () => onUpgradeInfra('power')
                  },
                  {
                    title: '超纯水与回用', badge: `回用 ${infra.waterRecyclePct}%`, color: 'text-sky-300',
                    cur: WATER_INFRA[infra.waterLevel], next: nextWater,
                    btn: nextWater ? `升级 L${infra.waterLevel + 1} (${nextWater.upgradeCost}亿)` : '已达零排放闭环',
                    onClick: () => onUpgradeInfra('water')
                  },
                  {
                    title: '地基防微振', badge: VIBRATION_INFRA[infra.vibrationLevel].vcGrade.split(' ')[0], color: 'text-emerald-300',
                    cur: VIBRATION_INFRA[infra.vibrationLevel], next: nextVib,
                    btn: nextVib ? `升至 ${nextVib.vcGrade.split(' ')[0]} (${nextVib.upgradeCost}亿)` : '已达 VC-E 空气弹簧',
                    onClick: () => onUpgradeInfra('vibration')
                  },
                  {
                    title: '大宗特气与 EHS', badge: `EHS ${infra.ehsScore}分`, color: 'text-teal-300',
                    cur: GAS_EHS_INFRA[infra.gasEhsLevel], next: nextGas,
                    btn: nextGas ? `升级 L${infra.gasEhsLevel + 1} (${nextGas.upgradeCost}亿)` : '已达全厂 Scrubber',
                    onClick: () => onUpgradeInfra('gas_ehs')
                  },
                  {
                    title: 'CIM 智能制造', badge: `L${ops.cimLevel}/3`, color: 'text-purple-300',
                    cur: CIM_LEVELS[ops.cimLevel], next: nextCim,
                    btn: nextCim ? `升级 CIM L${ops.cimLevel + 1} (${nextCim.upgradeCost}亿)` : '已达 RTD + AI 质检',
                    onClick: onUpgradeCim
                  }
                ].map(card => (
                  <div key={card.title} className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between space-y-3">
                    <div className="space-y-1">
                      <div className="flex justify-between items-center">
                        <span className={`font-bold ${card.color}`}>{card.title}</span>
                        <span className="font-mono text-slate-400">{card.badge}</span>
                      </div>
                      <div className="font-semibold text-slate-100">{card.cur.name}</div>
                      <p className="text-slate-400 leading-snug">{card.cur.desc}</p>
                    </div>
                    {card.next ? (
                      <button
                        onClick={card.onClick}
                        className="w-full py-1.5 px-2.5 rounded-lg font-semibold bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
                      >
                        {card.btn}
                      </button>
                    ) : (
                      <div className="text-center py-1 text-emerald-400 font-semibold">{card.btn}</div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </div>
        );
      })()}

      {/* 子视图 3：品保认证、MPW 拼片班车与 6 项 Kaizen 持续改善 */}
      {subTab === 'quality_kaizen' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* 品保认证 + 抽检 */}
            <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-100">品保体系认证（IATF 16949）与 CP 抽检防 RMA</h2>
                  <p className="text-xs text-slate-400">
                    当前等级：<strong>{QA_CERTIFICATIONS[qa.certLevel].name}</strong> ｜ 实测 DPPM：<strong className="font-mono text-sky-300">{qa.dppm}</strong> ｜ 上月 RMA 客诉扣款：<strong className="font-mono text-red-400">-{qa.lastRmaCost.toFixed(2)} 亿</strong>
                  </p>
                </div>
                {nextCert ? (
                  <button
                    onClick={onUpgradeQaCert}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
                  >
                    考取 {nextCert.name.split(' ')[0]} ({nextCert.cost}亿 · 需良率≥{nextCert.minYieldReq}%)
                  </button>
                ) : (
                  <span className="text-xs font-semibold text-emerald-400">已获车规 IATF 16949 顶配认证 (+13% 溢价)</span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                {(Object.keys(QA_INSPECTIONS) as QaInspectionLevel[]).map(lv => {
                  const cfg = QA_INSPECTIONS[lv];
                  const active = qa.inspectionLevel === lv;
                  return (
                    <button
                      key={lv}
                      onClick={() => onSetQaInspection(lv)}
                      className={`p-3 rounded-xl border text-left cursor-pointer transition space-y-1 ${
                        active ? 'bg-blue-600 border-blue-500 text-white' : 'bg-slate-950 border-slate-800 text-slate-200 hover:border-slate-600'
                      }`}
                    >
                      <div className="font-bold">{cfg.name}</div>
                      <div className="font-mono opacity-85">测试费 {cfg.costPer10kWpm} 亿 / 万片</div>
                      <div className="opacity-80 leading-snug">{cfg.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* MPW 多项目晶圆拼片班车 */}
            <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col justify-between space-y-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-100">MPW 多项目晶圆拼片班车</h2>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${qa.mpwEnabled ? 'bg-emerald-950 text-emerald-300' : 'bg-slate-800 text-slate-400'}`}>
                    {qa.mpwEnabled ? '运行中' : '已关闭'}
                  </span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  将多家中小型 Fabless 的工程芯片拼在同一片 12 英寸光罩上流片，仅占 <strong>3%</strong> 光刻机时，即可赚取高毛利 <strong>NRE 工程流片费</strong>（上月 +{qa.lastMpwRevenue.toFixed(2)} 亿），同时持续涨口碑并每季度自动孵化新客户询盘！
                </p>
              </div>
              <button
                onClick={() => onToggleMpw(!qa.mpwEnabled)}
                className={`w-full py-2 rounded-lg text-xs font-semibold cursor-pointer transition ${
                  qa.mpwEnabled
                    ? 'bg-slate-800 border border-slate-700 text-slate-200 hover:border-red-500'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                }`}
              >
                {qa.mpwEnabled ? '暂停 MPW 拼片班车（释放 3% 量产产能）' : '开放 MPW 拼片班车（赚 NRE + 孵化客户）'}
              </button>
            </div>
          </div>

          {/* 6 项 Kaizen 持续改善工程专案 */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
            <div>
              <h2 className="text-sm font-bold text-slate-100">Kaizen / 六西格玛持续改善专案板（永久生效）</h2>
              <p className="text-xs text-slate-400">真实晶圆厂通过持续工艺微创新把每一分钱从光刻吞吐、酸液回收和晶圆最外圈边缘良率里抠出来。</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {KAIZEN_PROJECTS.map(proj => {
                const done = ops.kaizenCompleted[proj.id];
                const pipe = state.pipeline.find(p => p.type === 'kaizen' && p.key === proj.id);
                return (
                  <div key={proj.id} className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between space-y-2.5">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-100">{proj.name}</span>
                        <span className="px-2 py-0.5 rounded bg-blue-950 text-blue-300 font-mono shrink-0">{proj.badge}</span>
                      </div>
                      <p className="text-slate-400 leading-snug">{proj.effectText}</p>
                    </div>
                    {done ? (
                      <div className="text-emerald-400 font-semibold">✓ 已验收并永久生效</div>
                    ) : pipe ? (
                      <div className="text-amber-400 font-mono">工程实施中 · 剩 {pipe.monthsLeft} 月</div>
                    ) : (
                      <button
                        onClick={() => onStartKaizen(proj.id)}
                        className="w-full py-1.5 rounded-lg font-semibold bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
                      >
                        立项实施 ({proj.cost}亿 / {proj.months}月)
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 子视图 4：耗材供应商、设备供应商名录与竞品情报 */}
      {subTab === 'supply_market' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* 3 大耗材 */}
            <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-100">3 大核心耗材库存与海内外供应商</h2>
                <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ops.autoReplenish}
                    onChange={e => onToggleAutoReplenish(e.target.checked)}
                    className="accent-blue-500"
                  />
                  自动安全补货
                </label>
              </div>
              <div className="space-y-2.5">
                {(Object.keys(MATERIAL_CONFIGS) as MaterialId[]).map(mId => {
                  const cfg = MATERIAL_CONFIGS[mId];
                  const st = ops.materials[mId];
                  const buy2mCost = Number((estimateMonthlyMaterialBill(state, mId) * 2).toFixed(2));
                  const cheap = st.priceIndex <= 0.94;
                  return (
                    <div key={mId} className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-100">{cfg.name}</span>
                        <span className={`font-mono px-1.5 py-0.5 rounded ${cheap ? 'bg-emerald-950 text-emerald-300' : st.priceIndex >= 1.1 ? 'bg-red-950 text-red-300' : 'bg-slate-900 text-slate-300'}`}>
                          价指 {st.priceIndex.toFixed(2)}x {cheap ? '· 低谷可囤' : ''}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-slate-400">
                        <span>库存：<strong className={`font-mono ${st.monthsCover < 1 ? 'text-red-400' : 'text-slate-100'}`}>{st.monthsCover.toFixed(1)} 个月</strong></span>
                        <button
                          onClick={() => onStockpile(mId)}
                          className="px-2.5 py-1 rounded bg-slate-800 border border-slate-700 hover:border-blue-500 text-slate-100 cursor-pointer"
                        >
                          囤货 +2月 ({buy2mCost}亿)
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(['global', 'domestic'] as SupplierTier[]).map(tier => {
                          const v = cfg.vendors[tier];
                          return (
                            <button
                              key={tier}
                              onClick={() => onSetMaterialSupplier(mId, tier)}
                              className={`p-1.5 rounded-lg border text-left cursor-pointer transition ${
                                st.supplier === tier ? 'bg-blue-950 border-blue-500 text-blue-100' : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              <div className="font-semibold">{v.label}</div>
                              <div className="text-[11px] opacity-85 truncate">{v.companies}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 竞品晶圆厂动态情报 */}
            <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-100">全球利基存储 Foundry 竞品情报</h2>
                <span className="text-xs font-mono text-blue-300">我厂市占率：{ops.myMarketSharePct}%</span>
              </div>
              <p className="text-xs text-slate-400">实时追踪 3 家核心竞争对手的产能扩张、良率与随硅周期浮动的代工报价。</p>
              <div className="space-y-2.5 text-xs">
                {/* 我厂基准行 */}
                <div className="p-3 rounded-xl bg-blue-950/50 border border-blue-600/60 space-y-1.5">
                  <div className="flex justify-between font-bold text-blue-200">
                    <span>我厂（12英寸 20nm–55nm 存储代工）</span>
                    <span className="font-mono">市占 {ops.myMarketSharePct}%</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 font-mono text-slate-200">
                    <div>有效产出 {state.lastPnl.effectiveWpm.toLocaleString()}</div>
                    <div>良率 {state.yieldPct}%</div>
                    <div>认证 {QA_CERTIFICATIONS[qa.certLevel].name.split(' ')[0]}</div>
                  </div>
                </div>
                {ops.competitors.map(c => (
                  <div key={c.id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                    <div className="flex justify-between items-center">
                      <div>
                        <span className="font-bold text-slate-100">{c.name}</span>
                        <span className="ml-2 text-slate-400">{c.focus}</span>
                      </div>
                      <span className="font-mono text-slate-300">市占 {c.sharePct}%</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 font-mono text-slate-400">
                      <div>月产 {c.wpm.toLocaleString()} 片</div>
                      <div>良率 {c.yieldPct}%</div>
                      <div>均价 ${c.aspUsd}/片</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 6 大工艺设备海内外厂商名录 */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2.5">
            <h2 className="text-sm font-bold text-slate-100">12 英寸核心工艺设备海内外供应商对照表</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              {BAYS.map(b => (
                <div key={b.id} className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
                  <div className="flex justify-between font-bold text-slate-100">
                    <span>{b.name}</span>
                    <span className="font-mono text-slate-400">交期 {b.lead} 月</span>
                  </div>
                  <div className="text-sky-300">一线：{b.newVendor} ({b.newCost}亿)</div>
                  <div className="text-emerald-300">替代：{b.altVendor} ({b.altCost}亿)</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
