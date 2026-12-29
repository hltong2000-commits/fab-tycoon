import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BAYS } from '../engine/constants';
import { countBayActive, getFabCapMetrics } from '../engine/simulation';
import type { BayConfig, BayId, FabState } from '../engine/types';
import type { SelectedSlot } from './CleanroomPixiCanvas';

type ModelAssetKey =
  | BayId
  | 'foup_oht'
  | 'stocker'
  | 'power_cub'
  | 'water_cub'
  | 'gas_cub'
  | 'hookup_crate';

type CameraPreset = 'overview' | 'yellow' | 'cluster' | 'aisle' | 'cub_yard' | 'subfab';

interface Props {
  state: FabState;
  selectedSlot: SelectedSlot | null;
  onSelectSlot: (slot: SelectedSlot) => void;
}

interface Waypoint {
  x: number;
  z: number;
}

interface ActiveDropTarget {
  x: number;
  z: number;
}

interface Carrier3D {
  root: THREE.Group;
  hoistRig: THREE.Group;
  cableLeft: THREE.Mesh;
  cableRight: THREE.Mesh;
  e84Ring: THREE.Mesh;
  mode: 'spine' | 'intrabay';
  bayId?: BayId;
  path: Waypoint[];
  segLengths: number[];
  totalLen: number;
  dist: number;
  speed: number;
  phase: 'moving' | 'lowering' | 'docked' | 'lifting';
  phaseTimer: number;
  cooldown: number;
}

const ASSET_KEYS: ModelAssetKey[] = [
  'litho',
  'immersion',
  'etch',
  'dep',
  'metro',
  'wet',
  'foup_oht',
  'stocker',
  'power_cub',
  'water_cub',
  'gas_cub',
  'hookup_crate'
];

const ASSET_LABELS: Record<ModelAssetKey, string> = {
  litho: '干式光刻机 (litho.glb)',
  immersion: '20nm 浸润光刻 (immersion.glb)',
  etch: '四腔刻蚀机 (etch.glb)',
  dep: '四腔薄膜机 (dep.glb)',
  metro: '电子束量测机 (metro.glb)',
  wet: '湿法/CMP 机 (wet.glb)',
  foup_oht: 'AMHS 天车 (foup_oht.glb)',
  stocker: '自动 FOUP 立库 (stocker.glb)',
  power_cub: '220kV 变电+飞轮 UPS (power_cub.glb)',
  water_cub: '超纯水 UPW 罐群 (water_cub.glb)',
  gas_cub: '特气罐+尾气洗涤塔 (gas_cub.glb)',
  hookup_crate: 'Move-in 施工箱 (hookup_crate.glb)'
};

const CAMERA_PRESETS: Record<CameraPreset, { label: string; pos: [number, number, number]; target: [number, number, number] }> = {
  overview: { label: '全厂园区鸟瞰', pos: [20, 20, 24], target: [0, 0.8, -1.5] },
  yellow: { label: '黄光区特写', pos: [-6.5, 5.6, 1.5], target: [-10.6, 1.4, -6.4] },
  cluster: { label: '多腔刻蚀/薄膜', pos: [5.5, 5.8, 1.2], target: [0.4, 1.3, -6.4] },
  aisle: { label: '立库与天车通道', pos: [-19.5, 4.8, 2.2], target: [4, 2.3, -0.5] },
  cub_yard: { label: '动力厂务区 (CUB)', pos: [6, 11.5, -24.5], target: [0, 1.6, -15.8] },
  subfab: { label: '下层 Sub-Fab 华夫地基', pos: [22.5, 0.6, 17.5], target: [0, -1.6, 0] }
};

const RAIL_Y = 4.05;

function getBayCenterWorld(bay: BayConfig): { cx: number; cz: number; w: number; d: number } {
  const cx = (bay.col - 1) * 10.6;
  const cz = bay.side === 'top' ? -6.6 : 6.6;
  return { cx, cz, w: 9.6, d: 8.2 };
}

function getSlotWorldPos(bay: BayConfig, index: number): { x: number; z: number; rotY: number; loadPortZ: number } {
  const { cx, cz, w, d } = getBayCenterWorld(bay);
  const cols = bay.maxSlots === 4 ? 2 : 5;
  const rows = 2;
  const r = Math.floor(index / cols);
  const c = index % cols;
  const stepX = (w - 0.8) / cols;
  const stepZ = (d - 1.2) / rows;
  const x = cx - (w - 0.8) / 2 + stepX * (c + 0.5);
  const z = cz - (d - 1.2) / 2 + stepZ * (r + 0.5);
  const rotY = bay.side === 'top' ? 0 : Math.PI;
  const loadPortOffset = bay.side === 'top' ? 0.78 : -0.78;
  return { x, z, rotY, loadPortZ: z + loadPortOffset };
}

function buildIntrabayLoopWaypoints(bay: BayConfig): Waypoint[] {
  const { cx, w } = getBayCenterWorld(bay);
  const leftX = cx - w * 0.44;
  const rightX = cx + w * 0.44;
  const spineZ = bay.side === 'top' ? -0.75 : 0.75;

  const row0 = getSlotWorldPos(bay, 0);
  const row1 = getSlotWorldPos(bay, bay.maxSlots === 4 ? 2 : 5);
  const innerNearZ = bay.side === 'top' ? row1.loadPortZ : row0.loadPortZ;
  const innerFarZ = bay.side === 'top' ? row0.loadPortZ : row1.loadPortZ;

  return [
    { x: leftX, z: spineZ },
    { x: leftX, z: innerFarZ },
    { x: rightX, z: innerFarZ },
    { x: rightX, z: innerNearZ },
    { x: leftX, z: innerNearZ },
    { x: leftX, z: spineZ }
  ];
}

function buildSpineLoopWaypoints(): Waypoint[] {
  return [
    { x: -16.0, z: -0.75 },
    { x: 16.0, z: -0.75 },
    { x: 16.0, z: 0.75 },
    { x: -16.0, z: 0.75 },
    { x: -16.0, z: -0.75 }
  ];
}

function computePathMetrics(path: Waypoint[]) {
  const segLengths: number[] = [];
  let totalLen = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const len = Math.hypot(path[i + 1].x - path[i].x, path[i + 1].z - path[i].z);
    segLengths.push(len);
    totalLen += len;
  }
  return { segLengths, totalLen };
}

function samplePath(path: Waypoint[], segLengths: number[], totalLen: number, dist: number) {
  let d = ((dist % totalLen) + totalLen) % totalLen;
  for (let i = 0; i < segLengths.length; i++) {
    const seg = segLengths[i];
    if (d <= seg || i === segLengths.length - 1) {
      const t = seg > 0 ? d / seg : 0;
      const a = path[i];
      const b = path[i + 1];
      return {
        x: a.x + (b.x - a.x) * t,
        z: a.z + (b.z - a.z) * t,
        angle: Math.atan2(b.x - a.x, b.z - a.z)
      };
    }
    d -= seg;
  }
  return { x: path[0].x, z: path[0].z, angle: 0 };
}

function addRailSegmentMesh(parent: THREE.Object3D, a: Waypoint, b: Waypoint, y: number, mat: THREE.Material, thickness = 0.1) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz);
  if (len < 0.01) return;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(thickness, thickness, len + thickness * 0.5), mat);
  mesh.position.set((a.x + b.x) / 2, y, (a.z + b.z) / 2);
  mesh.rotation.y = Math.atan2(dx, dz);
  parent.add(mesh);
}

/** 程序化生成洁净室高架穿孔防静电地板贴图 (Perforated Raised Floor Texture) */
function createPerforatedFloorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0e172a';
  ctx.fillRect(0, 0, 256, 256);

  // 金属格栅边界
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 252);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(128, 0); ctx.lineTo(128, 256);
  ctx.moveTo(0, 128); ctx.lineTo(256, 128);
  ctx.stroke();

  // 层流下排风穿孔阵列（模拟 Class 10/100 洁净室多孔地板）
  ctx.fillStyle = '#020617';
  for (let gx = 0; gx < 2; gx++) {
    for (let gy = 0; gy < 2; gy++) {
      for (let x = 18; x <= 110; x += 15) {
        for (let y = 18; y <= 110; y += 15) {
          ctx.beginPath();
          ctx.arc(gx * 128 + x, gy * 128 + y, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 12);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function fitModelToFootprint(src: THREE.Object3D, maxW: number, maxD: number, maxScale = 1.15): THREE.Group {
  const wrapper = new THREE.Group();
  const clone = src.clone(true);
  clone.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(clone);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const scale = Math.min(maxW / Math.max(0.01, size.x), maxD / Math.max(0.01, size.z), maxScale);
  clone.scale.setScalar(scale);
  clone.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  clone.traverse(node => {
    if (node instanceof THREE.Mesh) {
      node.castShadow = true;
      node.receiveShadow = true;
    }
  });
  wrapper.add(clone);
  return wrapper;
}

export function Cleanroom3DCanvas({ state, selectedSlot, onSelectSlot }: Props) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [loadedModelsCount, setLoadedModelsCount] = useState(0);
  const [customModels, setCustomModels] = useState<Partial<Record<ModelAssetKey, string>>>({});
  const [replaceTarget, setReplaceTarget] = useState<ModelAssetKey>('litho');
  const [activePreset, setActivePreset] = useState<CameraPreset>('overview');
  const [dragOver, setDragOver] = useState(false);

  const templatesRef = useRef<Partial<Record<ModelAssetKey, THREE.Group>>>({});
  const dynamicGroupRef = useRef<THREE.Group | null>(null);
  const facilityGroupRef = useRef<THREE.Group | null>(null);
  const pulseRingRef = useRef<THREE.Mesh | null>(null);
  const carriersGroupRef = useRef<THREE.Group | null>(null);
  const carriersRef = useRef<Carrier3D[]>([]);
  const activeDropsByBayRef = useRef<Partial<Record<BayId, ActiveDropTarget[]>>>({});
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraLerpRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3; active: boolean }>({
    pos: new THREE.Vector3(),
    target: new THREE.Vector3(),
    active: false
  });
  const interactablesRef = useRef<THREE.Object3D[]>([]);
  const stateRef = useRef(state);
  const selectedRef = useRef(selectedSlot);
  const onSelectRef = useRef(onSelectSlot);
  const [modelRev, setModelRev] = useState(0);

  stateRef.current = state;
  selectedRef.current = selectedSlot;
  onSelectRef.current = onSelectSlot;

  /** 重建洁净室外围的动力厂务区 (CUB: 电/水/特气)、自动 FOUP 立库与下层 Sub-Fab 设施 */
  const rebuildFacilityBuildings = () => {
    const fg = facilityGroupRef.current;
    if (!fg) return;
    while (fg.children.length > 0) fg.remove(fg.children[0]);

    const s = stateRef.current;
    const { infra } = s.ops;

    // 1. 中央 OHT 轨道两端放置 2 座 Blender 高精度自动 FOUP 立库 (Automated Stockers)
    const stockerTpl = templatesRef.current.stocker;
    for (const [sx, rotY] of [[-17.4, Math.PI / 2], [17.4, -Math.PI / 2]] as const) {
      if (stockerTpl) {
        const stk = fitModelToFootprint(stockerTpl, 2.3, 1.8, 1.05);
        stk.position.set(sx, 0.02, 0);
        stk.rotation.y = rotY;
        fg.add(stk);
      }
    }

    // 2. 北侧中央动力厂务区 (CUB Yard: z = -15.8) — 随电力/水务/特气等级真实增加机组数量！
    const cubSpecs: Array<{
      key: ModelAssetKey;
      level: number;
      baseX: number;
      color: number;
      pipeColor: number;
    }> = [
      { key: 'power_cub', level: infra.powerLevel, baseX: -10.6, color: 0xf59e0b, pipeColor: 0xf97316 },
      { key: 'water_cub', level: infra.waterLevel, baseX: 0, color: 0x0ea5e9, pipeColor: 0x38bdf8 },
      { key: 'gas_cub', level: infra.gasEhsLevel, baseX: 10.6, color: 0x10b981, pipeColor: 0xfacc15 }
    ];

    for (const spec of cubSpecs) {
      const tpl = templatesRef.current[spec.key];
      // 根据等级 L1/L2/L3 摆放 1 台主模块 + 扩容冗余机组，直观体现厂务扩建！
      const unitCount = spec.level === 1 ? 1 : 2;
      for (let u = 0; u < unitCount; u++) {
        const ux = unitCount === 1 ? spec.baseX : spec.baseX + (u === 0 ? -2.4 : 2.4);
        if (tpl) {
          const obj = fitModelToFootprint(tpl, unitCount === 1 ? 5.2 : 4.3, 3.6, 1.05);
          obj.position.set(ux, -0.1, -15.8);
          fg.add(obj);
        }
      }
      // 升级到 L3 时加装顶部亮色绿电/零排/EHS 标识廊桥
      if (spec.level === 3) {
        const bridge = new THREE.Mesh(
          new THREE.BoxGeometry(8.8, 0.16, 0.35),
          new THREE.MeshStandardMaterial({
            color: spec.color,
            emissive: spec.color,
            emissiveIntensity: 0.9,
            metalness: 0.5,
            roughness: 0.25
          })
        );
        bridge.position.set(spec.baseX, 3.45, -13.6);
        fg.add(bridge);
      }

      // 架空主厂务管廊（连接 CUB 厂务区直通洁净室 Sub-Fab 夹层）
      const pipeMat = new THREE.MeshStandardMaterial({
        color: spec.pipeColor,
        metalness: 0.72,
        roughness: 0.26
      });
      for (const ox of [-0.45, 0.45]) {
        const mainPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 5.2, 12), pipeMat);
        mainPipe.rotation.x = Math.PI / 2;
        mainPipe.position.set(spec.baseX + ox, 1.55, -13.2);
        fg.add(mainPipe);
      }
    }

    // 3. 下层 Sub-Fab 厂务夹层（y: -2.8 .. -0.3）：防微振华夫柱网 + 黄光区 VC-D/E 空气弹簧隔振墩 + 干式真空泵阵列
    const vibLevel = infra.vibrationLevel;
    const pillarCol = vibLevel === 3 ? 0x10b981 : vibLevel === 2 ? 0x38bdf8 : 0x475569;
    const subPillarMat = new THREE.MeshStandardMaterial({ color: pillarCol, metalness: 0.55, roughness: 0.42 });
    const pumpMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.65, roughness: 0.38 });
    const pumpAccent = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.45 });

    // Sub-Fab 混凝土底板
    const subFloor = new THREE.Mesh(
      new THREE.BoxGeometry(36.5, 0.35, 25.5),
      new THREE.MeshStandardMaterial({ color: 0x090e1a, metalness: 0.2, roughness: 0.85 })
    );
    subFloor.position.set(0, -2.95, 0);
    fg.add(subFloor);

    // 华夫柱网（防微振柱径随 VC-C / VC-D / VC-E 变粗并高亮）
    const pillarRadius = vibLevel === 3 ? 0.34 : vibLevel === 2 ? 0.26 : 0.20;
    for (let px = -15; px <= 15; px += 5) {
      for (let pz = -10; pz <= 10; pz += 5) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(pillarRadius, pillarRadius * 1.1, 2.5, 10), subPillarMat);
        col.position.set(px, -1.6, pz);
        fg.add(col);
      }
    }

    // Sub-Fab 下层干式真空泵 & 尾气洗涤机组（按全厂已装机台数量动态生成！）
    let activeIdx = 0;
    for (const bay of BAYS) {
      for (let i = 0; i < bay.maxSlots; i++) {
        const slot = s.slots[bay.id][i];
        if (!slot || slot.status !== 'active') continue;
        const { x, z } = getSlotWorldPos(bay, i);
        const pump = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.05, 1.1), pumpMat);
        pump.position.set(x, -2.2, z);
        fg.add(pump);

        const exhaustPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.5, 8), pumpAccent);
        exhaustPipe.position.set(x, -1.0, z);
        fg.add(exhaustPipe);
        activeIdx += 1;
        if (activeIdx > 48) break;
      }
    }
  };

  const rebuildDynamicTools = () => {
    const group = dynamicGroupRef.current;
    if (!group) return;
    while (group.children.length > 0) group.remove(group.children[0]);
    interactablesRef.current = [];
    const dropsByBay: Partial<Record<BayId, ActiveDropTarget[]>> = {};

    const s = stateRef.current;
    const sel = selectedRef.current;
    const { bottleneckId } = getFabCapMetrics(s);
    const unlockedLimit = Math.min(10, Math.floor(s.cleanroomCap / 2500));

    for (const bay of BAYS) {
      dropsByBay[bay.id] = [];
      const isBn = !bay.special20nm && bay.id === bottleneckId;
      const isYellow = bay.id === 'litho' || bay.id === 'immersion';
      const maxW = bay.special20nm ? 3.5 : 1.58;
      const maxD = bay.special20nm ? 2.65 : 2.25;

      for (let i = 0; i < bay.maxSlots; i++) {
        const slot = s.slots[bay.id][i];
        const locked = !bay.special20nm && i >= unlockedLimit;
        const isSel = sel?.bayId === bay.id && sel.index === i;
        const { x, z, rotY, loadPortZ } = getSlotWorldPos(bay, i);

        const padW = bay.special20nm ? 3.7 : 1.62;
        const padD = bay.special20nm ? 2.8 : 2.55;
        const padColor = isSel
          ? 0x3b82f6
          : locked
            ? 0x0f172a
            : slot
              ? slot.status === 'building'
                ? 0xd97706
                : slot.health < 78
                  ? 0xea580c
                  : slot.isAlt
                    ? 0x10b981
                    : 0x0ea5e9
              : isYellow
                ? 0x451a03
                : 0x1e293b;

        const pad = new THREE.Mesh(
          new THREE.BoxGeometry(padW, 0.12, padD),
          new THREE.MeshStandardMaterial({
            color: padColor,
            metalness: 0.35,
            roughness: 0.52,
            emissive: isSel ? 0x2563eb : isBn && slot ? 0x78350f : 0x000000,
            emissiveIntensity: isSel ? 0.65 : 0.35
          })
        );
        pad.position.set(x, 0.06, z);
        pad.receiveShadow = true;
        pad.userData.slotRef = { bayId: bay.id, index: i } satisfies SelectedSlot;
        group.add(pad);
        interactablesRef.current.push(pad);

        if (isSel) {
          const edges = new THREE.LineSegments(
            new THREE.EdgesGeometry(new THREE.BoxGeometry(padW + 0.14, 0.28, padD + 0.14)),
            new THREE.LineBasicMaterial({ color: 0x93c5fd })
          );
          edges.position.set(x, 0.18, z);
          group.add(edges);
        }

        if (!slot) {
          if (!locked) {
            const crossMat = new THREE.MeshBasicMaterial({ color: isSel ? 0xffffff : 0x64748b });
            const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, 0.08), crossMat);
            const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.42), crossMat);
            bar1.position.set(x, 0.135, z);
            bar2.position.set(x, 0.135, z);
            group.add(bar1, bar2);
          }
          continue;
        }

        if (slot.status === 'active') {
          dropsByBay[bay.id]!.push({ x, z: loadPortZ });
        }

        // 真实施工阶段区分：
        // monthsLeft >= 2: 渲染 Blender 建模的 Move-in 气垫防尘箱 + 二次配 Hook-up 水电气管桩与围栏！
        // monthsLeft === 1: 拆箱就位进入通线调机（半透明琥珀调试态）
        // status === 'active': 完整高精度 Blender 实机模型！
        let toolObj: THREE.Object3D;
        if (slot.status === 'building' && slot.monthsLeft >= 2 && templatesRef.current.hookup_crate) {
          toolObj = fitModelToFootprint(templatesRef.current.hookup_crate, maxW * 0.95, maxD * 0.9, 1.15);
        } else {
          const tpl = templatesRef.current[bay.id];
          if (tpl) {
            toolObj = fitModelToFootprint(tpl, maxW, maxD);
          } else {
            toolObj = new THREE.Mesh(
              new THREE.BoxGeometry(maxW * 0.85, 1.8, maxD * 0.8),
              new THREE.MeshStandardMaterial({ color: slot.isAlt ? 0x10b981 : 0x38bdf8, metalness: 0.4, roughness: 0.35 })
            );
            toolObj.position.y = 0.9;
          }

          if (slot.status === 'building') {
            toolObj.traverse(node => {
              if (node instanceof THREE.Mesh) {
                node.material = new THREE.MeshStandardMaterial({
                  color: 0xf59e0b,
                  emissive: 0xd97706,
                  emissiveIntensity: 0.5,
                  transparent: true,
                  opacity: 0.58
                });
              }
            });
          } else if (slot.isAlt) {
            const badge = new THREE.Mesh(
              new THREE.BoxGeometry(padW * 0.96, 0.05, padD * 0.96),
              new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.7 })
            );
            badge.position.set(0, 0.03, 0);
            toolObj.add(badge);
          }
        }

        toolObj.position.set(x, 0.12, z);
        toolObj.rotation.y = rotY;
        toolObj.traverse(node => {
          node.userData.slotRef = { bayId: bay.id, index: i } satisfies SelectedSlot;
          if (node instanceof THREE.Mesh) interactablesRef.current.push(node);
        });
        group.add(toolObj);
      }
    }

    activeDropsByBayRef.current = dropsByBay;

    if (pulseRingRef.current) {
      const bnBay = BAYS.find(b => b.id === bottleneckId);
      if (bnBay) {
        const { cx, cz } = getBayCenterWorld(bnBay);
        pulseRingRef.current.position.set(cx, 0.04, cz);
      }
    }
  };

  const createOhtEntity = (isIntrabay: boolean) => {
    const root = new THREE.Group();
    const bogie = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.18, 0.56),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.35, roughness: 0.3 })
    );
    bogie.position.y = -0.14;
    root.add(bogie);

    const band = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.07, 0.24),
      new THREE.MeshStandardMaterial({
        color: isIntrabay ? 0x38bdf8 : 0xa855f7,
        emissive: isIntrabay ? 0x0284c7 : 0x7e22ce,
        emissiveIntensity: 0.9
      })
    );
    band.position.y = -0.14;
    root.add(band);

    const cableMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8 });
    const cableGeo = new THREE.BoxGeometry(0.018, 1.0, 0.018);
    const cableLeft = new THREE.Mesh(cableGeo, cableMat);
    const cableRight = new THREE.Mesh(cableGeo, cableMat);
    cableLeft.visible = false;
    cableRight.visible = false;
    root.add(cableLeft, cableRight);

    const hoistRig = new THREE.Group();
    const tpl = templatesRef.current.foup_oht;
    if (tpl) {
      const fitted = fitModelToFootprint(tpl, 0.52, 0.52);
      fitted.position.y = -0.46;
      hoistRig.add(fitted);
    } else {
      const foup = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.30, 0.32),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.4, roughness: 0.3 })
      );
      foup.position.y = -0.32;
      hoistRig.add(foup);
    }
    hoistRig.position.y = -0.22;
    root.add(hoistRig);

    const e84Ring = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 0.36, 20),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    e84Ring.rotation.x = -Math.PI / 2;
    e84Ring.position.y = -2.6;
    e84Ring.visible = false;
    root.add(e84Ring);

    return { root, hoistRig, cableLeft, cableRight, e84Ring };
  };

  const rebuildCarriers = () => {
    const cg = carriersGroupRef.current;
    if (!cg) return;
    while (cg.children.length > 0) cg.remove(cg.children[0]);

    const list: Carrier3D[] = [];
    const spinePath = buildSpineLoopWaypoints();
    const spineMetrics = computePathMetrics(spinePath);
    for (let i = 0; i < 8; i++) {
      const ent = createOhtEntity(false);
      cg.add(ent.root);
      list.push({
        ...ent,
        mode: 'spine',
        path: spinePath,
        segLengths: spineMetrics.segLengths,
        totalLen: spineMetrics.totalLen,
        dist: (i / 8) * spineMetrics.totalLen,
        speed: 0.085 + (i % 3) * 0.014,
        phase: 'moving',
        phaseTimer: 0,
        cooldown: 0
      });
    }

    for (const bay of BAYS) {
      const bayPath = buildIntrabayLoopWaypoints(bay);
      const bayMetrics = computePathMetrics(bayPath);
      for (let k = 0; k < 2; k++) {
        const ent = createOhtEntity(true);
        cg.add(ent.root);
        list.push({
          ...ent,
          mode: 'intrabay',
          bayId: bay.id,
          path: bayPath,
          segLengths: bayMetrics.segLengths,
          totalLen: bayMetrics.totalLen,
          dist: ((k * 0.5 + Math.random() * 0.2) % 1) * bayMetrics.totalLen,
          speed: 0.065 + k * 0.012,
          phase: 'moving',
          phaseTimer: 0,
          cooldown: 30 + Math.floor(Math.random() * 60)
        });
      }
    }
    carriersRef.current = list;
  };

  const loadCustomGlbFile = (file: File, targetKey: ModelAssetKey) => {
    const url = URL.createObjectURL(file);
    const loader = new GLTFLoader();
    loader.load(
      url,
      gltf => {
        templatesRef.current[targetKey] = gltf.scene;
        setCustomModels(prev => ({ ...prev, [targetKey]: file.name }));
        setModelRev(r => r + 1);
        URL.revokeObjectURL(url);
      },
      undefined,
      () => URL.revokeObjectURL(url)
    );
  };

  const jumpToCamera = (preset: CameraPreset) => {
    setActivePreset(preset);
    const cfg = CAMERA_PRESETS[preset];
    cameraLerpRef.current = {
      pos: new THREE.Vector3(...cfg.pos),
      target: new THREE.Vector3(...cfg.target),
      active: true
    };
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 860;
    const height = 470;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050a14);
    scene.fog = new THREE.FogExp2(0x050a14, 0.0105);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 180);
    camera.position.set(...CAMERA_PRESETS.overview.pos);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 5;
    controls.maxDistance = 54;
    controls.maxPolarAngle = Math.PI * 0.56;
    controls.target.set(...CAMERA_PRESETS.overview.target);
    controls.addEventListener('start', () => {
      cameraLerpRef.current.active = false;
    });
    controlsRef.current = controls;

    // 灯光系统
    scene.add(new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 0.95));

    const keyLight = new THREE.DirectionalLight(0xe0f2fe, 1.55);
    keyLight.position.set(18, 28, 16);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.left = -26;
    keyLight.shadow.camera.right = 26;
    keyLight.shadow.camera.top = 24;
    keyLight.shadow.camera.bottom = -24;
    scene.add(keyLight);

    // 厂务 CUB 补光
    const cubLight = new THREE.DirectionalLight(0xbae6fd, 0.75);
    cubLight.position.set(-10, 14, -26);
    scene.add(cubLight);

    // 黄光区真实琥珀光
    const yellowLight1 = new THREE.PointLight(0xf59e0b, 20, 16, 1.6);
    yellowLight1.position.set(-10.6, 5.2, -6.6);
    scene.add(yellowLight1);

    const yellowLight2 = new THREE.PointLight(0xf59e0b, 20, 16, 1.6);
    yellowLight2.position.set(10.6, 5.2, 6.6);
    scene.add(yellowLight2);

    for (const [lx, lz] of [[0, -6.6], [10.6, -6.6], [-10.6, 6.6], [0, 6.6]]) {
      const coolLight = new THREE.PointLight(0x38bdf8, 8.5, 14, 1.7);
      coolLight.position.set(lx, 5.5, lz);
      scene.add(coolLight);
    }

    // 1. 洁净室高架穿孔防静电地板（带程序化 PBR 穿孔贴图 + 3D 华夫结构侧边）
    const floorTex = createPerforatedFloorTexture();
    const cleanFloor = new THREE.Mesh(
      new THREE.BoxGeometry(37.2, 0.45, 24.4),
      new THREE.MeshStandardMaterial({
        map: floorTex,
        metalness: 0.42,
        roughness: 0.36
      })
    );
    cleanFloor.position.set(0, -0.225, 0);
    cleanFloor.receiveShadow = true;
    scene.add(cleanFloor);

    // 园区外围工业混凝土地坪 + 北侧 CUB 厂务区场地
    const yardFloor = new THREE.Mesh(
      new THREE.BoxGeometry(42, 0.3, 10.5),
      new THREE.MeshStandardMaterial({ color: 0x0b1220, metalness: 0.15, roughness: 0.82 })
    );
    yardFloor.position.set(0, -0.25, -17.5);
    yardFloor.receiveShadow = true;
    scene.add(yardFloor);

    // 洁净室四周半透明钢化玻璃维护幕墙（保留前/右低矮视窗避免遮挡观察）
    const glassWallMat = new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.12,
      roughness: 0.1,
      metalness: 0.1
    });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(37.2, 5.2, 0.14), glassWallMat);
    backWall.position.set(0, 2.6, -12.15);
    scene.add(backWall);

    // 中央人行安全黄线与过道地坪
    const aisleFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(36.2, 3.6),
      new THREE.MeshStandardMaterial({ color: 0x162238, metalness: 0.5, roughness: 0.35 })
    );
    aisleFloor.rotation.x = -Math.PI / 2;
    aisleFloor.position.set(0, 0.02, 0);
    aisleFloor.receiveShadow = true;
    scene.add(aisleFloor);

    const yellowLineMat = new THREE.MeshBasicMaterial({ color: 0xeab308 });
    for (const lz of [-1.72, 1.72]) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(35.8, 0.08), yellowLineMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set(0, 0.025, lz);
      scene.add(line);
    }

    // 高架 AMHS 轨道系统（Interbay + Intrabay）
    const mainRailMat = new THREE.MeshStandardMaterial({
      color: 0xa855f7, metalness: 0.75, roughness: 0.25, emissive: 0x6b21a8, emissiveIntensity: 0.55
    });
    const intrabayRailMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8, metalness: 0.75, roughness: 0.25, emissive: 0x0369a1, emissiveIntensity: 0.55
    });
    const yellowRailMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24, metalness: 0.75, roughness: 0.25, emissive: 0xb45309, emissiveIntensity: 0.55
    });
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.8, roughness: 0.3 });
    const ohbMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.35 });

    const spinePts = buildSpineLoopWaypoints();
    for (let i = 0; i < spinePts.length - 1; i++) {
      addRailSegmentMesh(scene, spinePts[i], spinePts[i + 1], RAIL_Y, mainRailMat, 0.13);
    }
    for (let px = -14; px <= 14; px += 7) {
      for (const pz of [-1.6, 1.6]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, RAIL_Y, 10), pillarMat);
        col.position.set(px, RAIL_Y / 2, pz);
        scene.add(col);
      }
      const cross = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 3.4), pillarMat);
      cross.position.set(px, RAIL_Y, 0);
      scene.add(cross);
    }

    for (const bay of BAYS) {
      const { cx, cz, w, d } = getBayCenterWorld(bay);
      const isYellow = bay.id === 'litho' || bay.id === 'immersion';

      const zoneMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(w, d),
        new THREE.MeshStandardMaterial({
          color: isYellow ? 0x451a03 : 0x0f1f3d,
          metalness: 0.35,
          roughness: 0.38,
          emissive: isYellow ? 0x78350f : 0x0c4a6e,
          emissiveIntensity: isYellow ? 0.36 : 0.16,
          transparent: true,
          opacity: 0.84
        })
      );
      zoneMesh.rotation.x = -Math.PI / 2;
      zoneMesh.position.set(cx, 0.015, cz);
      zoneMesh.receiveShadow = true;
      scene.add(zoneMesh);

      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.72, 0.08, 0.22),
        new THREE.MeshStandardMaterial({
          color: isYellow ? 0xfbbf24 : 0xbae6fd,
          emissive: isYellow ? 0xf59e0b : 0x38bdf8,
          emissiveIntensity: 1.8
        })
      );
      strip.position.set(cx, 5.2, cz);
      scene.add(strip);

      const loopPts = buildIntrabayLoopWaypoints(bay);
      const bayRailMat = isYellow ? yellowRailMat : intrabayRailMat;
      for (let i = 0; i < loopPts.length - 1; i++) {
        addRailSegmentMesh(scene, loopPts[i], loopPts[i + 1], RAIL_Y, bayRailMat, 0.095);
      }
      const entryNode = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.16, 12), mainRailMat);
      entryNode.position.set(loopPts[0].x, RAIL_Y, loopPts[0].z);
      scene.add(entryNode);

      for (const corner of [loopPts[1], loopPts[2], loopPts[3], loopPts[4]]) {
        const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.2, 8), pillarMat);
        hanger.position.set(corner.x, RAIL_Y + 0.6, corner.z);
        scene.add(hanger);
      }
      const ohbShelf = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.42), ohbMat);
      ohbShelf.position.set(cx, RAIL_Y - 0.55, (loopPts[1].z + loopPts[3].z) / 2);
      scene.add(ohbShelf);
    }

    const pulseRing = new THREE.Mesh(
      new THREE.RingGeometry(4.8, 5.15, 4),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
    );
    pulseRing.rotation.x = -Math.PI / 2;
    pulseRing.rotation.z = Math.PI / 4;
    pulseRing.scale.set(1.42, 1.24, 1);
    scene.add(pulseRing);
    pulseRingRef.current = pulseRing;

    const facilityGroup = new THREE.Group();
    scene.add(facilityGroup);
    facilityGroupRef.current = facilityGroup;

    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);
    dynamicGroupRef.current = dynamicGroup;

    const carriersGroup = new THREE.Group();
    scene.add(carriersGroup);
    carriersGroupRef.current = carriersGroup;

    // 批量加载 12 个 Blender 4.0.2 导出的 .glb 资产
    const loader = new GLTFLoader();
    let loaded = 0;
    for (const key of ASSET_KEYS) {
      loader.load(
        `/models/${key}.glb`,
        gltf => {
          templatesRef.current[key] = gltf.scene;
          loaded += 1;
          setLoadedModelsCount(loaded);
          if (key === 'foup_oht') rebuildCarriers();
          else if (key === 'stocker' || key === 'power_cub' || key === 'water_cub' || key === 'gas_cub') {
            rebuildFacilityBuildings();
          } else {
            rebuildDynamicTools();
          }
        },
        undefined,
        () => rebuildDynamicTools()
      );
    }
    rebuildFacilityBuildings();
    rebuildCarriers();
    rebuildDynamicTools();

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactablesRef.current, false);
      if (hits.length > 0) {
        const ref = hits[0].object.userData.slotRef as SelectedSlot | undefined;
        if (ref) onSelectRef.current(ref);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 860;
      camera.aspect = w / height;
      camera.updateProjectionMatrix();
      renderer.setSize(w, height);
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    let clockT = 0;
    const DROP_DEPTH = 2.3;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      clockT += 0.03;

      if (cameraLerpRef.current.active) {
        camera.position.lerp(cameraLerpRef.current.pos, 0.09);
        controls.target.lerp(cameraLerpRef.current.target, 0.09);
        if (camera.position.distanceTo(cameraLerpRef.current.pos) < 0.08) {
          cameraLerpRef.current.active = false;
        }
      }
      controls.update();

      if (pulseRingRef.current) {
        const mat = pulseRingRef.current.material as THREE.MeshBasicMaterial;
        mat.opacity = 0.22 + 0.55 * (0.5 + 0.5 * Math.sin(clockT * 2.4));
      }

      const { installedCap } = getFabCapMetrics(stateRef.current);
      const speedMult = Math.max(0.65, Math.min(2.0, installedCap / 8000));

      for (const c of carriersRef.current) {
        if (c.mode === 'intrabay' && c.bayId) {
          const activeDrops = activeDropsByBayRef.current[c.bayId] ?? [];
          c.root.visible = activeDrops.length > 0 || c.speed < 0.07;
          if (!c.root.visible) continue;

          if (c.phase === 'moving') {
            c.dist = (c.dist + c.speed * speedMult) % c.totalLen;
            const pose = samplePath(c.path, c.segLengths, c.totalLen, c.dist);
            c.root.position.set(pose.x, RAIL_Y, pose.z);
            c.root.rotation.y = pose.angle;

            if (c.cooldown > 0) {
              c.cooldown -= 1;
            } else if (activeDrops.length > 0) {
              const hitTarget = activeDrops.find(t => Math.hypot(t.x - pose.x, t.z - pose.z) < 0.34);
              if (hitTarget) {
                c.root.position.set(hitTarget.x, RAIL_Y, hitTarget.z);
                c.phase = 'lowering';
                c.phaseTimer = 0;
              }
            }
          } else if (c.phase === 'lowering') {
            c.phaseTimer += 0.032;
            const p = Math.min(1, c.phaseTimer);
            const drop = p * DROP_DEPTH;
            c.hoistRig.position.y = -0.22 - drop;
            c.cableLeft.visible = true;
            c.cableRight.visible = true;
            c.cableLeft.scale.y = Math.max(0.05, drop);
            c.cableRight.scale.y = Math.max(0.05, drop);
            c.cableLeft.position.set(-0.12, -0.22 - drop / 2, 0);
            c.cableRight.position.set(0.12, -0.22 - drop / 2, 0);
            c.e84Ring.visible = p > 0.7;
            if (p >= 1) { c.phase = 'docked'; c.phaseTimer = 0; }
          } else if (c.phase === 'docked') {
            c.phaseTimer += 0.025;
            c.e84Ring.visible = true;
            c.e84Ring.scale.setScalar(0.85 + 0.25 * Math.sin(clockT * 8));
            if (c.phaseTimer >= 1) { c.phase = 'lifting'; c.phaseTimer = 0; }
          } else if (c.phase === 'lifting') {
            c.phaseTimer += 0.035;
            const p = Math.min(1, c.phaseTimer);
            const drop = (1 - p) * DROP_DEPTH;
            c.hoistRig.position.y = -0.22 - drop;
            c.cableLeft.scale.y = Math.max(0.05, drop);
            c.cableRight.scale.y = Math.max(0.05, drop);
            c.cableLeft.position.set(-0.12, -0.22 - drop / 2, 0);
            c.cableRight.position.set(0.12, -0.22 - drop / 2, 0);
            c.e84Ring.visible = false;
            if (p >= 1) {
              c.cableLeft.visible = false;
              c.cableRight.visible = false;
              c.hoistRig.position.y = -0.22;
              c.phase = 'moving';
              c.cooldown = 140 + Math.floor(Math.random() * 120);
            }
          }
        } else {
          c.root.visible = true;
          c.dist = (c.dist + c.speed * speedMult) % c.totalLen;
          const pose = samplePath(c.path, c.segLengths, c.totalLen, c.dist);
          c.root.position.set(pose.x, RAIL_Y, pose.z);
          c.root.rotation.y = pose.angle;
        }
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      floorTex.dispose();
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    rebuildFacilityBuildings();
    rebuildDynamicTools();
    rebuildCarriers();
  }, [state, selectedSlot, modelRev]);

  const { installedCap } = getFabCapMetrics(state);
  const baySummary = BAYS.map(b => `${b.short} ${(countBayActive(state, b.id) * b.capPerUnit) / 1000}k`).join(' · ');

  return (
    <div className="space-y-2.5">
      {/* 6 视角预设 & Blender .glb 实时热替换工具条 */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {(Object.keys(CAMERA_PRESETS) as CameraPreset[]).map(k => (
            <button
              key={k}
              onClick={() => jumpToCamera(k)}
              className={`px-2.5 py-1 rounded-md border cursor-pointer transition ${
                activePreset === k
                  ? 'bg-blue-600 border-blue-500 text-white font-semibold'
                  : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-blue-500'
              }`}
            >
              {CAMERA_PRESETS[k].label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={replaceTarget}
            onChange={e => setReplaceTarget(e.target.value as ModelAssetKey)}
            className="px-2 py-1 rounded-md bg-slate-950 border border-slate-700 text-slate-200"
          >
            {ASSET_KEYS.map(k => (
              <option key={k} value={k}>
                替换：{ASSET_LABELS[k]}
              </option>
            ))}
          </select>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-500 text-white font-semibold cursor-pointer"
          >
            导入 Blender .glb
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".glb,.gltf"
            className="hidden"
            onChange={e => {
              const f = e.target.files?.[0];
              if (f) loadCustomGlbFile(f, replaceTarget);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {/* Three.js WebGL 视口 */}
      <div
        className={`relative rounded-xl overflow-hidden border transition ${
          dragOver ? 'border-amber-400 ring-2 ring-amber-400/50' : 'border-slate-800'
        }`}
        onDragOver={e => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={e => {
          e.preventDefault();
          setDragOver(false);
          const f = e.dataTransfer.files?.[0];
          if (f && (f.name.endsWith('.glb') || f.name.endsWith('.gltf'))) {
            loadCustomGlbFile(f, replaceTarget);
          }
        }}
      >
        <div ref={mountRef} className="w-full h-[470px] bg-slate-950" />

        <div className="pointer-events-none absolute top-2.5 left-2.5 px-2.5 py-1.5 rounded-lg bg-slate-950/82 border border-slate-700/80 text-[11px] font-mono text-slate-300 space-y-0.5">
          <div>
            BLENDER 4.0 GLB {loadedModelsCount}/{ASSET_KEYS.length} · 装机 {installedCap.toLocaleString()} WPM · 动力厂务 CUB + 下层 Sub-Fab
          </div>
          <div className="text-slate-400">支持 6 视角漫游（含动力厂务与华夫地基）· 施工机台显示真实 Move-in 防尘箱与 Hook-up 管桩</div>
        </div>

        {Object.keys(customModels).length > 0 && (
          <div className="pointer-events-none absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-amber-950/90 border border-amber-500/70 text-[11px] text-amber-200 font-mono">
            已热替换 Blender 模型：{Object.entries(customModels).map(([k, v]) => `${k}=${v}`).join(', ')}
          </div>
        )}
      </div>

      <div className="text-[11px] font-mono text-slate-400 truncate">{baySummary}</div>
    </div>
  );
}
