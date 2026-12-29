import { useEffect, useRef, useState } from 'react';
import { Application, Container, Graphics, Text } from 'pixi.js';
import { BAYS } from '../engine/constants';
import { countBayActive, getFabCapMetrics } from '../engine/simulation';
import type { BayConfig, BayId, FabState } from '../engine/types';

export interface SelectedSlot {
  bayId: BayId;
  index: number;
}

interface Props {
  state: FabState;
  selectedSlot: SelectedSlot | null;
  onSelectSlot: (slot: SelectedSlot) => void;
}

interface IsoPoint {
  x: number;
  y: number;
}

interface FoupCarrier {
  graphic: Graphics;
  progress: number;
  speed: number;
  mode: 'spine' | 'branch';
  dir: 1 | -1;
  laneOffset: number;
  branchBayCol: number;
  branchSide: 'top' | 'bottom';
}

interface HoverInfo {
  bayName: string;
  slotIndex: number;
  statusText: string;
  x: number;
  y: number;
}

const CANVAS_W = 860;
const CANVAS_H = 440;

// 等距投影参数：将逻辑洁净室网格 (u, v) 映射到 2.5D 屏幕坐标
const ORIGIN_X = CANVAS_W * 0.5;
const ORIGIN_Y = 58;
const TILE_W = 24;
const TILE_H = 12.2;

function iso(u: number, v: number, z = 0): IsoPoint {
  return {
    x: ORIGIN_X + (u - v) * TILE_W,
    y: ORIGIN_Y + (u + v) * TILE_H - z
  };
}

/** 绘制等距 3D 立方体 / 机台棱柱 */
function drawIsoBox(
  g: Graphics,
  u: number,
  v: number,
  du: number,
  dv: number,
  height: number,
  topCol: number,
  leftCol: number,
  rightCol: number,
  alpha = 1,
  strokeCol?: number,
  strokeWidth = 1
): void {
  const p0 = iso(u, v, height);
  const p1 = iso(u + du, v, height);
  const p2 = iso(u + du, v + dv, height);
  const p3 = iso(u, v + dv, height);

  const b1 = iso(u + du, v, 0);
  const b2 = iso(u + du, v + dv, 0);
  const b3 = iso(u, v + dv, 0);

  // 左侧面 (v + dv 朝左下)
  g.poly([p3.x, p3.y, p2.x, p2.y, b2.x, b2.y, b3.x, b3.y]).fill({ color: leftCol, alpha });
  // 右侧面 (u + du 朝右下)
  g.poly([p2.x, p2.y, p1.x, p1.y, b1.x, b1.y, b2.x, b2.y]).fill({ color: rightCol, alpha });
  // 顶面
  g.poly([p0.x, p0.y, p1.x, p1.y, p2.x, p2.y, p3.x, p3.y]).fill({ color: topCol, alpha });

  if (strokeCol !== undefined) {
    g.poly([p0.x, p0.y, p1.x, p1.y, p2.x, p2.y, p3.x, p3.y]).stroke({ color: strokeCol, width: strokeWidth, alpha });
  }
}

/** 计算每个工段在等距网格中的起止范围 (u: 0..17, v: 0..13) */
function getBayBounds(bay: BayConfig) {
  const uStart = 0.6 + bay.col * 5.6;
  const uLen = 5.1;
  const vStart = bay.side === 'top' ? 0.6 : 7.8;
  const vLen = 4.6;
  return { uStart, uLen, vStart, vLen };
}

export function CleanroomPixiCanvas({ state, selectedSlot, onSelectSlot }: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const appRef = useRef<Application | null>(null);
  const sceneLayerRef = useRef<Container | null>(null);
  const pulseLayerRef = useRef<Graphics | null>(null);
  const foupLayerRef = useRef<Container | null>(null);
  const carriersRef = useRef<FoupCarrier[]>([]);
  const stateRef = useRef(state);
  const selectedRef = useRef(selectedSlot);
  const onSelectRef = useRef(onSelectSlot);
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);

  stateRef.current = state;
  selectedRef.current = selectedSlot;
  onSelectRef.current = onSelectSlot;

  const rebuildScene = () => {
    const layer = sceneLayerRef.current;
    if (!layer) return;
    layer.removeChildren();

    const s = stateRef.current;
    const sel = selectedRef.current;
    const { bottleneckId, installedCap } = getFabCapMetrics(s);

    // 1. 洁净室防微振华夫地坪基座（带 2.5D 厚度）
    const baseG = new Graphics();
    drawIsoBox(baseG, 0, 0, 17.5, 13.0, 10, 0x0f172a, 0x090f1d, 0x162033, 1, 0x334155, 1.4);

    // 地坪微网格线
    for (let u = 1; u < 17.5; u += 1) {
      const a = iso(u, 0, 10);
      const b = iso(u, 13.0, 10);
      baseG.moveTo(a.x, a.y).lineTo(b.x, b.y);
    }
    for (let v = 1; v < 13.0; v += 1) {
      const a = iso(0, v, 10);
      const b = iso(17.5, v, 10);
      baseG.moveTo(a.x, a.y).lineTo(b.x, b.y);
    }
    baseG.stroke({ color: 0x334155, width: 0.7, alpha: 0.28 });

    // 中央 AMHS 干道地板 (v: 5.5 .. 7.5)
    const spine0 = iso(0.3, 5.5, 10);
    const spine1 = iso(17.2, 5.5, 10);
    const spine2 = iso(17.2, 7.5, 10);
    const spine3 = iso(0.3, 7.5, 10);
    baseG
      .poly([spine0.x, spine0.y, spine1.x, spine1.y, spine2.x, spine2.y, spine3.x, spine3.y])
      .fill({ color: 0x1e293b, alpha: 0.92 })
      .stroke({ color: 0x6366f1, width: 1, alpha: 0.45 });

    // 高架天车双轨（z = 26 悬浮空中！）
    for (const laneV of [6.15, 6.85]) {
      const r0 = iso(0.5, laneV, 26);
      const r1 = iso(17.0, laneV, 26);
      baseG.moveTo(r0.x, r0.y).lineTo(r1.x, r1.y).stroke({ color: 0xa855f7, width: 1.6, alpha: 0.6 });
    }

    // 天车立柱支架
    for (let pu = 1.5; pu <= 16.5; pu += 3.0) {
      for (const pv of [5.6, 7.4]) {
        const bot = iso(pu, pv, 10);
        const top = iso(pu, pv, 26);
        baseG.moveTo(bot.x, bot.y).lineTo(top.x, top.y).stroke({ color: 0x475569, width: 1.2, alpha: 0.5 });
      }
    }

    layer.addChild(baseG);

    // 2. 渲染 6 大工段（光刻区使用真实晶圆厂 Yellow Room 黄光照明！）
    const unlockedLimit = Math.min(10, Math.floor(s.cleanroomCap / 2500));

    for (const bay of BAYS) {
      const { uStart, uLen, vStart, vLen } = getBayBounds(bay);
      const isYellowRoom = bay.id === 'litho' || bay.id === 'immersion';
      const isBn = !bay.special20nm && bay.id === bottleneckId;
      const bayCap = countBayActive(s, bay.id) * bay.capPerUnit;

      const bayG = new Graphics();
      const floorTint = isYellowRoom ? 0x422006 : 0x172554;
      const floorBorder = isBn ? 0xf59e0b : isYellowRoom ? 0xd97706 : 0x3b82f6;

      // 工段洁净室分区地坪（微微抬升 z = 10）
      const q0 = iso(uStart, vStart, 10);
      const q1 = iso(uStart + uLen, vStart, 10);
      const q2 = iso(uStart + uLen, vStart + vLen, 10);
      const q3 = iso(uStart, vStart + vLen, 10);
      bayG
        .poly([q0.x, q0.y, q1.x, q1.y, q2.x, q2.y, q3.x, q3.y])
        .fill({ color: floorTint, alpha: isYellowRoom ? 0.52 : 0.42 })
        .stroke({ color: floorBorder, width: isBn ? 2.2 : 1.2, alpha: isBn ? 0.95 : 0.65 });

      // 支线天车导轨（从中央主干道连入本工段中央！）
      const midU = uStart + uLen / 2;
      const railMain = iso(midU, bay.side === 'top' ? 6.15 : 6.85, 26);
      const railBay = iso(midU, bay.side === 'top' ? vStart + vLen - 0.6 : vStart + 0.6, 26);
      bayG.moveTo(railMain.x, railMain.y).lineTo(railBay.x, railBay.y).stroke({
        color: isYellowRoom ? 0xfbbf24 : 0x818cf8,
        width: 1.4,
        alpha: 0.55
      });

      layer.addChild(bayG);

      // 工段铭牌标签
      const labelPos = iso(uStart + uLen * 0.5, bay.side === 'top' ? vStart - 0.25 : vStart + vLen + 0.35, 12);
      const labelText = new Text({
        text: `${bay.short} ${bayCap / 1000}k${isBn ? ' [瓶颈]' : isYellowRoom ? ' · 黄光区' : ''}`,
        style: {
          fill: isBn ? 0xfbbf24 : isYellowRoom ? 0xfde68a : 0xcbd5e1,
          fontSize: 11,
          fontWeight: 'bold',
          fontFamily: 'monospace'
        }
      });
      labelText.anchor.set(0.5);
      labelText.position.set(labelPos.x, labelPos.y);
      layer.addChild(labelText);

      // 3. 槽位与 3D 立体机台（按 u+v 从远到近画家算法排序，确保遮挡关系完美！）
      const cols = bay.maxSlots === 4 ? 2 : 5;
      const rows = 2;
      const slotItems: Array<{ i: number; u: number; v: number; du: number; dv: number }> = [];
      const padInner = 0.25;
      const usableU = uLen - padInner * 2;
      const usableV = vLen - padInner * 2;
      const stepU = usableU / cols;
      const stepV = usableV / rows;

      for (let i = 0; i < bay.maxSlots; i++) {
        const r = Math.floor(i / cols);
        const c = i % cols;
        slotItems.push({
          i,
          u: uStart + padInner + c * stepU + 0.08,
          v: vStart + padInner + r * stepV + 0.14,
          du: stepU - 0.18,
          dv: stepV - 0.28
        });
      }
      slotItems.sort((a, b) => a.u + a.v - (b.u + b.v));

      for (const item of slotItems) {
        const slot = s.slots[bay.id][item.i];
        const locked = !bay.special20nm && item.i >= unlockedLimit;
        const isSel = sel?.bayId === bay.id && sel.index === item.i;

        const slotContainer = new Container();
        slotContainer.eventMode = 'static';
        slotContainer.cursor = 'pointer';

        const sg = new Graphics();

        if (slot) {
          const isBuild = slot.status === 'building';
          // 不同工段与机台来源呈现差异化 3D 工业高度与配色
          const toolHeight = bay.special20nm ? 26 : bay.id === 'litho' ? 22 : bay.id === 'etch' ? 18 : 15;
          const topCol = isBuild ? 0xd97706 : slot.isAlt ? 0x10b981 : 0x38bdf8;
          const leftCol = isBuild ? 0x92400e : slot.isAlt ? 0x047857 : 0x0284c7;
          const rightCol = isBuild ? 0xb45309 : slot.isAlt ? 0x059669 : 0x0369a1;

          // 机台底座（抬升在地板 z=10 上方）
          const baseOffset = 10;
          const p0 = iso(item.u, item.v, baseOffset + toolHeight);
          const p1 = iso(item.u + item.du, item.v, baseOffset + toolHeight);
          const p2 = iso(item.u + item.du, item.v + item.dv, baseOffset + toolHeight);
          const p3 = iso(item.u, item.v + item.dv, baseOffset + toolHeight);
          const b1 = iso(item.u + item.du, item.v, baseOffset);
          const b2 = iso(item.u + item.du, item.v + item.dv, baseOffset);
          const b3 = iso(item.u, item.v + item.dv, baseOffset);

          const alpha = isBuild ? 0.55 : 0.96;
          sg.poly([p3.x, p3.y, p2.x, p2.y, b2.x, b2.y, b3.x, b3.y]).fill({ color: leftCol, alpha });
          sg.poly([p2.x, p2.y, p1.x, p1.y, b1.x, b1.y, b2.x, b2.y]).fill({ color: rightCol, alpha });
          sg.poly([p0.x, p0.y, p1.x, p1.y, p2.x, p2.y, p3.x, p3.y])
            .fill({ color: topCol, alpha })
            .stroke({ color: isSel ? 0xffffff : 0x0f172a, width: isSel ? 2.2 : 0.9 });

          // 机台顶部 FOUP Load Port 细节点缀
          const topMid = iso(item.u + item.du * 0.5, item.v + item.dv * 0.5, baseOffset + toolHeight + 1);
          const ledColor = isBuild ? 0xfbbf24 : isBn ? 0xef4444 : 0x4ade80;
          sg.circle(topMid.x, topMid.y, isSel ? 3.5 : 2.6).fill({ color: ledColor });

          if (isBuild) {
            const cd = new Text({
              text: `${slot.monthsLeft}M`,
              style: { fill: 0xfef3c7, fontSize: 10, fontWeight: 'bold', fontFamily: 'monospace' }
            });
            cd.anchor.set(0.5);
            cd.position.set(topMid.x, topMid.y - 9);
            slotContainer.addChild(cd);
          }
        } else if (locked) {
          // 洁净室未扩建区域（暗灰锁定位）
          const a0 = iso(item.u, item.v, 10.5);
          const a1 = iso(item.u + item.du, item.v, 10.5);
          const a2 = iso(item.u + item.du, item.v + item.dv, 10.5);
          const a3 = iso(item.u, item.v + item.dv, 10.5);
          sg.poly([a0.x, a0.y, a1.x, a1.y, a2.x, a2.y, a3.x, a3.y])
            .fill({ color: 0x020617, alpha: 0.45 })
            .stroke({ color: 0x334155, width: 0.8, alpha: 0.5 });
        } else {
          // 可摆放空槽位（带发光描边与 + 标记）
          const a0 = iso(item.u, item.v, 10.5);
          const a1 = iso(item.u + item.du, item.v, 10.5);
          const a2 = iso(item.u + item.du, item.v + item.dv, 10.5);
          const a3 = iso(item.u, item.v + item.dv, 10.5);
          sg.poly([a0.x, a0.y, a1.x, a1.y, a2.x, a2.y, a3.x, a3.y])
            .fill({ color: isSel ? 0x2563eb : 0x0f172a, alpha: isSel ? 0.55 : 0.7 })
            .stroke({ color: isSel ? 0x93c5fd : 0x64748b, width: isSel ? 2 : 1 });

          const center = iso(item.u + item.du * 0.5, item.v + item.dv * 0.5, 11);
          const plus = new Text({
            text: '+',
            style: { fill: isSel ? 0xffffff : 0x94a3b8, fontSize: 11, fontWeight: 'bold', fontFamily: 'monospace' }
          });
          plus.anchor.set(0.5);
          plus.position.set(center.x, center.y);
          slotContainer.addChild(plus);
        }

        slotContainer.addChildAt(sg, 0);

        const tipAnchor = iso(item.u + item.du * 0.5, item.v + item.dv * 0.5, 28);
        const statusStr = locked
          ? '未扩建洁净室（需先扩建）'
          : !slot
            ? '空机台位 · 点击摆放设备'
            : slot.status === 'building'
              ? `${slot.isAlt ? bay.altLabel : '全新一线'} · Hook-up 剩 ${slot.monthsLeft} 月`
              : `${slot.isAlt ? bay.altLabel : '全新一线'} · 运行中 (+${bay.capPerUnit} WPM)`;

        slotContainer.on('pointerdown', () => onSelectRef.current({ bayId: bay.id, index: item.i }));
        slotContainer.on('pointerover', () => {
          setHoverInfo({
            bayName: bay.name,
            slotIndex: item.i + 1,
            statusText: statusStr,
            x: tipAnchor.x,
            y: tipAnchor.y
          });
        });
        slotContainer.on('pointerout', () => setHoverInfo(null));

        layer.addChild(slotContainer);
      }
    }

    // 右上角等距坐标角标
    const hud = new Text({
      text: `ISOMETRIC 2.5D FAB · 装机 ${installedCap.toLocaleString()} / 洁净室 ${s.cleanroomCap.toLocaleString()} WPM`,
      style: { fill: 0x94a3b8, fontSize: 11, fontFamily: 'monospace' }
    });
    hud.position.set(14, 12);
    layer.addChild(hud);
  };

  useEffect(() => {
    let destroyed = false;
    const app = new Application();
    appRef.current = app;

    void app
      .init({
        width: CANVAS_W,
        height: CANVAS_H,
        backgroundColor: 0x060b16,
        antialias: true,
        resolution: window.devicePixelRatio || 1,
        autoDensity: true
      })
      .then(() => {
        if (destroyed || !hostRef.current) {
          app.destroy(true);
          return;
        }
        hostRef.current.innerHTML = '';
        app.canvas.style.width = '100%';
        app.canvas.style.height = 'auto';
        app.canvas.style.display = 'block';
        hostRef.current.appendChild(app.canvas);

        const sceneLayer = new Container();
        const pulseLayer = new Graphics();
        const foupLayer = new Container();
        app.stage.addChild(sceneLayer, pulseLayer, foupLayer);
        sceneLayerRef.current = sceneLayer;
        pulseLayerRef.current = pulseLayer;
        foupLayerRef.current = foupLayer;

        // 创建 18 台悬浮 AMHS 天车（12 台干道巡航 + 6 台进出工段支线！）
        const carriers: FoupCarrier[] = [];
        for (let i = 0; i < 18; i++) {
          const g = new Graphics();
          // 天车底盘 + 发光晶圆盒 FOUP
          g.roundRect(-6, -4, 12, 7, 2.5).fill({ color: i < 12 ? 0xa855f7 : 0x38bdf8 });
          g.rect(-2.5, -2, 5, 3).fill({ color: 0xffffff });
          foupLayer.addChild(g);

          const isBranch = i >= 12;
          carriers.push({
            graphic: g,
            progress: Math.random(),
            speed: isBranch ? 0.004 + Math.random() * 0.002 : 0.0018 + Math.random() * 0.0014,
            mode: isBranch ? 'branch' : 'spine',
            dir: i % 2 === 0 ? 1 : -1,
            laneOffset: i % 2 === 0 ? 6.15 : 6.85,
            branchBayCol: (i - 12) % 3,
            branchSide: i < 15 ? 'top' : 'bottom'
          });
        }
        carriersRef.current = carriers;

        rebuildScene();

        let elapsed = 0;
        app.ticker.add(ticker => {
          elapsed += ticker.deltaTime * 0.05;
          const s = stateRef.current;
          const { installedCap, bottleneckId } = getFabCapMetrics(s);

          // 1. 瓶颈工段脉冲警报光环动画
          if (pulseLayerRef.current) {
            pulseLayerRef.current.clear();
            const bnBay = BAYS.find(b => b.id === bottleneckId);
            if (bnBay) {
              const { uStart, uLen, vStart, vLen } = getBayBounds(bnBay);
              const pulseAlpha = 0.25 + 0.5 * (0.5 + 0.5 * Math.sin(elapsed * 2.4));
              const q0 = iso(uStart - 0.1, vStart - 0.1, 10.5);
              const q1 = iso(uStart + uLen + 0.1, vStart - 0.1, 10.5);
              const q2 = iso(uStart + uLen + 0.1, vStart + vLen + 0.1, 10.5);
              const q3 = iso(uStart - 0.1, vStart + vLen + 0.1, 10.5);
              pulseLayerRef.current
                .poly([q0.x, q0.y, q1.x, q1.y, q2.x, q2.y, q3.x, q3.y])
                .stroke({ color: 0xf59e0b, width: 2.6, alpha: pulseAlpha });
            }
          }

          // 2. AMHS 天车沿等距主干道与支线穿梭
          const speedMult = Math.max(0.45, Math.min(2.3, installedCap / 8000));
          const activeTotal = Math.max(5, Math.min(carriers.length, Math.round(installedCap / 1200) + 4));

          carriers.forEach((c, idx) => {
            c.graphic.visible = idx < activeTotal;
            if (!c.graphic.visible) return;
            c.progress = (c.progress + c.speed * speedMult * c.dir * ticker.deltaTime + 1) % 1;

            if (c.mode === 'spine') {
              const u = 0.6 + c.progress * 16.3;
              const pos = iso(u, c.laneOffset, 27);
              c.graphic.position.set(pos.x, pos.y);
            } else {
              // 支线往复运送 FOUP 进出工段
              const u = 0.6 + c.branchBayCol * 5.6 + 2.55;
              const pingPong = 1 - Math.abs(c.progress * 2 - 1);
              const vFrom = c.branchSide === 'top' ? 6.15 : 6.85;
              const vTo = c.branchSide === 'top' ? 4.4 : 8.6;
              const v = vFrom + (vTo - vFrom) * pingPong;
              const pos = iso(u, v, 27);
              c.graphic.position.set(pos.x, pos.y);
            }
          });
        });
      });

    return () => {
      destroyed = true;
      sceneLayerRef.current = null;
      pulseLayerRef.current = null;
      foupLayerRef.current = null;
      carriersRef.current = [];
      if (appRef.current?.renderer) {
        appRef.current.destroy(true);
      }
      appRef.current = null;
    };
  }, []);

  useEffect(() => {
    rebuildScene();
  }, [state, selectedSlot]);

  return (
    <div className="relative w-full overflow-x-auto rounded-xl border border-slate-800 bg-slate-950">
      <div ref={hostRef} className="min-w-[580px]" />
      {hoverInfo && (
        <div
          className="pointer-events-none absolute z-20 px-2.5 py-1.5 rounded-lg bg-slate-900/95 border border-blue-500/60 text-xs shadow-xl"
          style={{
            left: `min(calc(100% - 210px), max(8px, ${(hoverInfo.x / CANVAS_W) * 100}%))`,
            top: `max(8px, ${(hoverInfo.y / CANVAS_H) * 100 - 12}%)`
          }}
        >
          <div className="font-bold text-slate-100">
            {hoverInfo.bayName} #{hoverInfo.slotIndex}
          </div>
          <div className="text-slate-300">{hoverInfo.statusText}</div>
        </div>
      )}
    </div>
  );
}
