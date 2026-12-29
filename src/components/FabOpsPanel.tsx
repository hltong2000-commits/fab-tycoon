import {
  BAYS,
  CIM_LEVELS,
  DEFECT_FOCUSES,
  DISPATCH_POLICIES,
  MATERIAL_CONFIGS,
  PM_POLICIES,
  POWER_INFRA,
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
  MaterialId,
  PmPolicy,
  ShiftPolicy,
  SupplierTier
} from '../engine/types';

interface Props {
  state: FabState;
  onSetDispatch: (p: DispatchPolicy) => void;
  onSetPm: (p: PmPolicy) => void;
  onSetShift: (p: ShiftPolicy) => void;
  onSetDefectFocus: (f: DefectFocus) => void;
  onToggleAutoReplenish: (enabled: boolean) => void;
  onSetMaterialSupplier: (matId: MaterialId, tier: SupplierTier) => void;
  onStockpile: (matId: MaterialId) => void;
  onOverhaulAll: () => void;
  onUpgradeCim: () => void;
  onUpgradeInfra: (kind: 'power' | 'water' | 'vibration') => void;
}

export function FabOpsPanel({
  state,
  onSetDispatch,
  onSetPm,
  onSetShift,
  onSetDefectFocus,
  onToggleAutoReplenish,
  onSetMaterialSupplier,
  onStockpile,
  onOverhaulAll,
  onUpgradeCim,
  onUpgradeInfra
}: Props) {
  const { ops } = state;
  const { infra, pareto } = ops;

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
  const nextCim = ops.cimLevel < 3 ? CIM_LEVELS[(ops.cimLevel + 1) as CimLevel] : null;

  return (
    <div className="space-y-4">
      {/* 1. 工厂物理学与厂务水电防微振实时遥测 */}
      <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
          <div className="text-slate-400">流片周期 (Cycle Time)</div>
          <div className={`text-lg font-bold font-mono ${ops.cycleTimeDays > 55 ? 'text-amber-400' : 'text-slate-100'}`}>
            {ops.cycleTimeDays} 天
          </div>
          <div className="text-slate-400">WIP {ops.wipWafers.toLocaleString()} 片</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
          <div className="text-slate-400">月度工艺步数</div>
          <div className="text-lg font-bold font-mono">{ops.monthlyKMoves.toLocaleString()}k</div>
          <div className="text-slate-400">Moves / 月 (重入流)</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
          <div className="text-slate-400">全厂 OEE / 健康度</div>
          <div className="text-lg font-bold font-mono">{ops.avgOeePct}% / {ops.avgHealthPct}%</div>
          <div className="text-slate-400">员工疲劳度 {ops.fatiguePct}%</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
          <div className="text-slate-400">峰值用电负荷</div>
          <div className="text-lg font-bold font-mono text-amber-300">{infra.peakPowerMw} MW</div>
          <div className="text-slate-400">供电 L{infra.powerLevel} · 晃电率 {POWER_INFRA[infra.powerLevel].dipRiskPct}%</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
          <div className="text-slate-400">超纯水 UPW 耗量</div>
          <div className="text-lg font-bold font-mono text-sky-300">{infra.upwTonsPerDay.toLocaleString()} 吨/天</div>
          <div className="text-slate-400">中水回用率 {infra.waterRecyclePct}%</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
          <div className="text-slate-400">地基防微振 (VC曲线)</div>
          <div className="text-lg font-bold font-mono text-emerald-300">{infra.vibrationUmPerSec} μm/s</div>
          <div className="text-slate-400">{VIBRATION_INFRA[infra.vibrationLevel].vcGrade.split(' ')[0]} · CIM L{ops.cimLevel}</div>
        </div>
      </section>

      {/* 2. 建厂基建升级：供电、超纯水、地基防微振 & CIM 智能制造 */}
      <section className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
        <div>
          <h2 className="text-sm font-bold text-slate-100">建厂厂务基建（水电 / 防微振 VC 曲线）与 CIM 自动化升级</h2>
          <p className="text-xs text-slate-400">
            20nm–28nm 产线对供电稳定性、超纯水纳米微粒和地基防微振极为敏感；基建投入按 20 年直线折旧，长期显著压低电费/水费并抬高良率上限。
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {/* 供电 */}
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between space-y-2.5">
            <div className="space-y-1">
              <div className="flex justify-between items-center">
                <span className="font-bold text-amber-300">电力保障系统</span>
                <span className="font-mono text-slate-400">L{infra.powerLevel}/3</span>
              </div>
              <div className="font-semibold text-slate-100">{POWER_INFRA[infra.powerLevel].name}</div>
              <p className="text-slate-400 leading-snug">{POWER_INFRA[infra.powerLevel].desc}</p>
            </div>
            {nextPower ? (
              <button
                onClick={() => onUpgradeInfra('power')}
                className="w-full py-1.5 px-2.5 rounded-lg font-semibold bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
              >
                升级 L{infra.powerLevel + 1} ({nextPower.upgradeCost}亿)
              </button>
            ) : (
              <div className="text-center py-1 text-emerald-400 font-semibold">已达顶配 220kV + 绿电</div>
            )}
          </div>

          {/* 超纯水 */}
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between space-y-2.5">
            <div className="space-y-1">
              <div className="flex justify-between items-center">
                <span className="font-bold text-sky-300">超纯水与中水回用</span>
                <span className="font-mono text-slate-400">L{infra.waterLevel}/3</span>
              </div>
              <div className="font-semibold text-slate-100">{WATER_INFRA[infra.waterLevel].name}</div>
              <p className="text-slate-400 leading-snug">{WATER_INFRA[infra.waterLevel].desc}</p>
            </div>
            {nextWater ? (
              <button
                onClick={() => onUpgradeInfra('water')}
                className="w-full py-1.5 px-2.5 rounded-lg font-semibold bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
              >
                升级 L{infra.waterLevel + 1} ({nextWater.upgradeCost}亿)
              </button>
            ) : (
              <div className="text-center py-1 text-emerald-400 font-semibold">已达零排放闭环水系统</div>
            )}
          </div>

          {/* 防微振 */}
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between space-y-2.5">
            <div className="space-y-1">
              <div className="flex justify-between items-center">
                <span className="font-bold text-emerald-300">地基防微振标准</span>
                <span className="font-mono text-slate-400">{VIBRATION_INFRA[infra.vibrationLevel].vcGrade.split(' ')[0]}</span>
              </div>
              <div className="font-semibold text-slate-100">{VIBRATION_INFRA[infra.vibrationLevel].name}</div>
              <p className="text-slate-400 leading-snug">{VIBRATION_INFRA[infra.vibrationLevel].desc}</p>
            </div>
            {nextVib ? (
              <button
                onClick={() => onUpgradeInfra('vibration')}
                className="w-full py-1.5 px-2.5 rounded-lg font-semibold bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
              >
                升级至 {nextVib.vcGrade.split(' ')[0]} ({nextVib.upgradeCost}亿)
              </button>
            ) : (
              <div className="text-center py-1 text-emerald-400 font-semibold">已达顶配 VC-E 空气弹簧</div>
            )}
          </div>

          {/* CIM */}
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between space-y-2.5">
            <div className="space-y-1">
              <div className="flex justify-between items-center">
                <span className="font-bold text-purple-300">CIM / 智能制造</span>
                <span className="font-mono text-slate-400">L{ops.cimLevel}/3</span>
              </div>
              <div className="font-semibold text-slate-100">{CIM_LEVELS[ops.cimLevel].name}</div>
              <p className="text-slate-400 leading-snug">{CIM_LEVELS[ops.cimLevel].desc}</p>
            </div>
            {nextCim ? (
              <button
                onClick={onUpgradeCim}
                className="w-full py-1.5 px-2.5 rounded-lg font-semibold bg-purple-600 hover:bg-purple-500 text-white cursor-pointer"
              >
                升级 CIM L{ops.cimLevel + 1} ({nextCim.upgradeCost}亿)
              </button>
            ) : (
              <div className="text-center py-1 text-emerald-400 font-semibold">已达全自动 RTD + AI 质检</div>
            )}
          </div>
        </div>
      </section>

      {/* 3. 产线精细调控（派工 / PM维护 / 班制疲劳）+ 良率帕累托 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-100">产线调度（RTD 派工 · PM 保养 · 班制排班）</h2>
            <button
              onClick={onOverhaulAll}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
            >
              一键大修老化机台 (&lt;78% · 0.22亿/台)
            </button>
          </div>

          {/* 派工规则 */}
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

          {/* PM 与 班制 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-300">PM 预防性维护策略</div>
              {(Object.keys(PM_POLICIES) as PmPolicy[]).map(k => {
                const pm = PM_POLICIES[k];
                const active = ops.pmPolicy === k;
                return (
                  <button
                    key={k}
                    onClick={() => onSetPm(k)}
                    className={`w-full p-2 rounded-lg border text-left text-xs cursor-pointer transition ${
                      active ? 'bg-emerald-700 border-emerald-500 text-white' : 'bg-slate-950 border-slate-800 text-slate-200 hover:border-slate-600'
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
                <span>制造部班制排班</span>
                <span className={`font-mono ${ops.fatiguePct > 55 ? 'text-red-400' : 'text-slate-400'}`}>
                  疲劳度 {ops.fatiguePct}%
                </span>
              </div>
              {(Object.keys(SHIFT_POLICIES) as ShiftPolicy[]).map(k => {
                const sh = SHIFT_POLICIES[k];
                const active = ops.shiftPolicy === k;
                return (
                  <button
                    key={k}
                    onClick={() => onSetShift(k)}
                    className={`w-full p-2 rounded-lg border text-left text-xs cursor-pointer transition ${
                      active ? 'bg-amber-600 border-amber-500 text-white' : 'bg-slate-950 border-slate-800 text-slate-200 hover:border-slate-600'
                    }`}
                  >
                    <div className="font-bold">{sh.name}</div>
                    <div className="opacity-80">{sh.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 6 大工段 OEE / 健康度 / WIP 明细 */}
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-300">各工段实时 OEE · 机台健康度 · 在制排队 WIP</div>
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
                        <td className={`py-1.5 px-2 ${m.avgHealth < 78 ? 'text-amber-400' : 'text-emerald-400'}`}>
                          {m.avgHealth}%
                        </td>
                        <td className="py-1.5 px-2 text-slate-400">
                          {m.pmDowntimePct}% / {m.unplannedDownPct}%
                        </td>
                        <td className="py-1.5 pl-2 text-right text-slate-200">{m.wipWafers.toLocaleString()} 片</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* 右侧：良率帕累托 + 原材料库存与供应商切换 */}
        <div className="lg:col-span-5 space-y-4">
          {/* 4 维良率帕累托 */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-100">YE 良率拆解与缺陷帕累托</h2>
              <span className="text-xs font-mono text-emerald-400">
                线良率 {pareto.lineYieldPct}% × 晶粒 {pareto.dieYieldPct}%
              </span>
            </div>
            <p className="text-xs text-slate-400">
              点击选中<strong>当前占比最大的良率损失源</strong>进行定向攻关，每月良率爬坡速度额外 <strong>+20%</strong>！
            </p>
            <div className="space-y-2">
              {paretoItems.map(item => {
                const cfg = DEFECT_FOCUSES[item.id];
                const isFocus = ops.defectFocus === item.id;
                const isTop = item.loss === maxLoss;
                return (
                  <button
                    key={item.id}
                    onClick={() => onSetDefectFocus(item.id)}
                    className={`w-full p-2.5 rounded-lg border text-left text-xs cursor-pointer transition space-y-1.5 ${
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
                    <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div className={`h-full rounded-full ${item.color}`} style={{ width: `${Math.min(100, (item.loss / maxLoss) * 100)}%` }} />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3 大核心耗材库存与供应商管理 */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-100">耗材库存与海内外供应商</h2>
              <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ops.autoReplenish}
                  onChange={e => onToggleAutoReplenish(e.target.checked)}
                  className="accent-blue-500"
                />
                开启自动安全补货
              </label>
            </div>

            <div className="space-y-2.5">
              {(Object.keys(MATERIAL_CONFIGS) as MaterialId[]).map(mId => {
                const cfg = MATERIAL_CONFIGS[mId];
                const st = ops.materials[mId];
                const estMonthBill = estimateMonthlyMaterialBill(state, mId);
                const buy2mCost = Number((estMonthBill * 2).toFixed(2));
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
                      <span>当前库存：<strong className={`font-mono ${st.monthsCover < 1 ? 'text-red-400' : 'text-slate-100'}`}>{st.monthsCover.toFixed(1)} 个月</strong></span>
                      <button
                        onClick={() => onStockpile(mId)}
                        className="px-2.5 py-1 rounded bg-slate-800 border border-slate-700 hover:border-blue-500 text-slate-100 cursor-pointer"
                      >
                        囤货 +2月 ({buy2mCost}亿)
                      </button>
                    </div>
                    {/* 供应商切换 */}
                    <div className="grid grid-cols-2 gap-1.5 pt-1">
                      {(['global', 'domestic'] as SupplierTier[]).map(tier => {
                        const v = cfg.vendors[tier];
                        const active = st.supplier === tier;
                        return (
                          <button
                            key={tier}
                            onClick={() => onSetMaterialSupplier(mId, tier)}
                            className={`p-1.5 rounded-lg border text-left cursor-pointer transition ${
                              active ? 'bg-blue-950 border-blue-500 text-blue-100' : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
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
        </div>
      </div>

      {/* 4. 6 大工艺设备海内外供应商名录参考 */}
      <section className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2.5">
        <h2 className="text-sm font-bold text-slate-100">12 英寸存储晶圆厂核心设备供应商对照目录</h2>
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
      </section>
    </div>
  );
}
