import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BAYS } from '../engine/constants';
import { countBayActive, getFabCapMetrics } from '../engine/simulation';
import type { BayConfig, BayId, FabState } from '../engine/types';
import type { SelectedSlot } from './CleanroomPixiCanvas';

type ModelAssetKey = BayId | 'foup_oht';
type CameraPreset = 'overview' | 'yellow' | 'cluster' | 'aisle';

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
  // SEMI E84 垂直升降取放状态机
  phase: 'moving' | 'lowering' | 'docked' | 'lifting';
  phaseTimer: number;
  cooldown: number;
}

const ASSET_KEYS: ModelAssetKey[] = ['litho', 'immersion', 'etch', 'dep', 'metro', 'wet', 'foup_oht'];

const ASSET_LABELS: Record<ModelAssetKey, string> = {
  litho: '光刻机 (litho.glb)',
  immersion: '20nm 浸润光刻 (immersion.glb)',
  etch: '多腔刻蚀机 (etch.glb)',
  dep: '多腔薄膜机 (dep.glb)',
  metro: '量测检测机 (metro.glb)',
  wet: '湿法/CMP 机 (wet.glb)',
  foup_oht: 'AMHS 天车 (foup_oht.glb)'
};

const CAMERA_PRESETS: Record<CameraPreset, { label: string; pos: [number, number, number]; target: [number, number, number] }> = {
  overview: { label: '全厂 3D 鸟瞰', pos: [16, 17, 19], target: [0, 0.8, 0] },
  yellow: { label: '黄光区特写', pos: [-7.2, 6.2, 1.2], target: [-10.6, 1.6, -6.6] },
  cluster: { label: '多腔刻蚀/薄膜', pos: [5.5, 6.4, 0.8], target: [0.5, 1.6, -6.6] },
  aisle: { label: '天车与吊篮视角', pos: [-17.5, 4.6, 1.4], target: [3, 2.5, -2.0] }
};

const RAIL_Y = 3.95;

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
  // 机台 Load Port 面向对应工段内部天车通道
  const rotY = bay.side === 'top' ? 0 : Math.PI;
  const loadPortOffset = bay.side === 'top' ? 0.78 : -0.78;
  return { x, z, rotY, loadPortZ: z + loadPortOffset };
}

/**
 * 构建每个工段深入机台内部的闭合 Intrabay OHT 环轨路径：
 * 从中央主环轨分支进入 -> 贴着第 1 排机台 Load Port 贯穿全工段 -> 折返贴着第 2 排机台 Load Port 回到主环轨！
 */
function buildIntrabayLoopWaypoints(bay: BayConfig): Waypoint[] {
  const { cx, w } = getBayCenterWorld(bay);
  const leftX = cx - w * 0.44;
  const rightX = cx + w * 0.44;
  const spineZ = bay.side === 'top' ? -0.75 : 0.75;

  // 两排机台的 Load Port 精确 Z 坐标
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
    { x: -15.4, z: -0.75 },
    { x: 15.4, z: -0.75 },
    { x: 15.4, z: 0.75 },
    { x: -15.4, z: 0.75 },
    { x: -15.4, z: -0.75 }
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

function fitModelToFootprint(src: THREE.Object3D, maxW: number, maxD: number): THREE.Group {
  const wrapper = new THREE.Group();
  const clone = src.clone(true);
  clone.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(clone);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const scale = Math.min(maxW / Math.max(0.01, size.x), maxD / Math.max(0.01, size.z), 1.05);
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
      const maxW = bay.special20nm ? 3.5 : 1.55;
      const maxD = bay.special20nm ? 2.6 : 2.2;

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
            roughness: 0.55,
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

        // 记录运行中机台的 EFEM Load Port 坐标，供工段内天车精准停靠放绳上料！
        if (slot.status === 'active') {
          dropsByBay[bay.id]!.push({ x, z: loadPortZ });
        }

        const tpl = templatesRef.current[bay.id];
        let toolObj: THREE.Object3D;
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
                emissiveIntensity: 0.55,
                transparent: true,
                opacity: 0.45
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

  /** 构建 OHT 天车实体（上部轨道滑车 + 下部可垂直升降的吊篮/FOUP + 双钢带 + E84 红外握手光环） */
  const createOhtEntity = (isIntrabay: boolean): {
    root: THREE.Group;
    hoistRig: THREE.Group;
    cableLeft: THREE.Mesh;
    cableRight: THREE.Mesh;
    e84Ring: THREE.Mesh;
  } => {
    const root = new THREE.Group();

    // 上部轨道驱动小车（贴紧高架轨底部）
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

    // 双钢带垂直升降缆绳（默认收起，降落时动态拉长）
    const cableMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8 });
    const cableGeo = new THREE.BoxGeometry(0.018, 1.0, 0.018);
    const cableLeft = new THREE.Mesh(cableGeo, cableMat);
    const cableRight = new THREE.Mesh(cableGeo, cableMat);
    cableLeft.visible = false;
    cableRight.visible = false;
    root.add(cableLeft, cableRight);

    // 下部吊篮 + FOUP 晶圆盒（优先采用 Blender foup_oht.glb）
    const hoistRig = new THREE.Group();
    const tpl = templatesRef.current.foup_oht;
    if (tpl) {
      const fitted = fitModelToFootprint(tpl, 0.48, 0.48);
      fitted.position.y = -0.42;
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

    // SEMI E84 红外光学交接信号环（停靠上料时在 Load Port 上方亮起青色光圈）
    const e84Ring = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 0.36, 20),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    e84Ring.rotation.x = -Math.PI / 2;
    e84Ring.position.y = -2.55;
    e84Ring.visible = false;
    root.add(e84Ring);

    return { root, hoistRig, cableLeft, cableRight, e84Ring };
  };

  const rebuildCarriers = () => {
    const cg = carriersGroupRef.current;
    if (!cg) return;
    while (cg.children.length > 0) cg.remove(cg.children[0]);

    const list: Carrier3D[] = [];

    // 1. 8 台跨工段 Interbay 主环轨天车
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

    // 2. 每个工段配置 2 台深入机台内部的 Intrabay 环轨天车（共 12 台），自动在运行机台 Load Port 上方停靠放绳取放 FOUP！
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
      () => {
        URL.revokeObjectURL(url);
      }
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
    const height = 460;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060b16);
    scene.fog = new THREE.FogExp2(0x060b16, 0.013);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 140);
    camera.position.set(...CAMERA_PRESETS.overview.pos);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 5;
    controls.maxDistance = 42;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.target.set(...CAMERA_PRESETS.overview.target);
    controls.addEventListener('start', () => {
      cameraLerpRef.current.active = false;
    });
    controlsRef.current = controls;

    // 灯光系统
    scene.add(new THREE.HemisphereLight(0xcbd5e1, 0x0f172a, 0.9));

    const keyLight = new THREE.DirectionalLight(0xe0f2fe, 1.45);
    keyLight.position.set(16, 26, 14);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.left = -22;
    keyLight.shadow.camera.right = 22;
    keyLight.shadow.camera.top = 18;
    keyLight.shadow.camera.bottom = -18;
    scene.add(keyLight);

    // 黄光区琥珀光
    const yellowLight1 = new THREE.PointLight(0xf59e0b, 18, 16, 1.6);
    yellowLight1.position.set(-10.6, 5.2, -6.6);
    scene.add(yellowLight1);

    const yellowLight2 = new THREE.PointLight(0xf59e0b, 18, 16, 1.6);
    yellowLight2.position.set(10.6, 5.2, 6.6);
    scene.add(yellowLight2);

    for (const [lx, lz] of [[0, -6.6], [10.6, -6.6], [-10.6, 6.6], [0, 6.6]]) {
      const coolLight = new THREE.PointLight(0x38bdf8, 8, 14, 1.7);
      coolLight.position.set(lx, 5.5, lz);
      scene.add(coolLight);
    }

    // 地板与网格
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(34, 0.6, 24),
      new THREE.MeshStandardMaterial({ color: 0x0b1324, metalness: 0.45, roughness: 0.42 })
    );
    floor.position.set(0, -0.3, 0);
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(34, 34, 0x334155, 0x1e293b);
    grid.position.y = 0.01;
    scene.add(grid);

    // 中央过道地坪
    const aisleFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(33, 3.6),
      new THREE.MeshStandardMaterial({ color: 0x162238, metalness: 0.5, roughness: 0.35 })
    );
    aisleFloor.rotation.x = -Math.PI / 2;
    aisleFloor.position.set(0, 0.02, 0);
    aisleFloor.receiveShadow = true;
    scene.add(aisleFloor);

    // 高架 AMHS 轨道系统（Interbay 紫色主环轨 + Intrabay 深入各工段机台上方的青蓝色闭合环轨！）
    const mainRailMat = new THREE.MeshStandardMaterial({
      color: 0xa855f7,
      metalness: 0.75,
      roughness: 0.25,
      emissive: 0x6b21a8,
      emissiveIntensity: 0.55
    });
    const intrabayRailMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      metalness: 0.75,
      roughness: 0.25,
      emissive: 0x0369a1,
      emissiveIntensity: 0.55
    });
    const yellowRailMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      metalness: 0.75,
      roughness: 0.25,
      emissive: 0xb45309,
      emissiveIntensity: 0.55
    });
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.8, roughness: 0.3 });
    const ohbMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.35 });

    // 1. Interbay 中央闭合主环轨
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

    // 2. 6 大工段地坪 + 深入机台内部双排 Load Port 上方的 Intrabay 闭合环轨 + 顶部吊杆 + OHB 空中晶圆缓存架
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
          emissiveIntensity: isYellow ? 0.35 : 0.16
        })
      );
      zoneMesh.rotation.x = -Math.PI / 2;
      zoneMesh.position.set(cx, 0.015, cz);
      zoneMesh.receiveShadow = true;
      scene.add(zoneMesh);

      // 洁净室顶棚灯带
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.72, 0.08, 0.22),
        new THREE.MeshStandardMaterial({
          color: isYellow ? 0xfbbf24 : 0xbae6fd,
          emissive: isYellow ? 0xf59e0b : 0x38bdf8,
          emissiveIntensity: 1.8
        })
      );
      strip.position.set(cx, 5.15, cz);
      scene.add(strip);

      // Intrabay 内部闭合环轨（直接贯穿两排机台 Load Port 正上方！）
      const loopPts = buildIntrabayLoopWaypoints(bay);
      const bayRailMat = isYellow ? yellowRailMat : intrabayRailMat;
      for (let i = 0; i < loopPts.length - 1; i++) {
        addRailSegmentMesh(scene, loopPts[i], loopPts[i + 1], RAIL_Y, bayRailMat, 0.095);
      }
      // 主环轨 -> 工段入口道岔节点（Diverge / Merge Switch）
      const entryNode = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.16, 12), mainRailMat);
      entryNode.position.set(loopPts[0].x, RAIL_Y, loopPts[0].z);
      scene.add(entryNode);

      // 工段内部天车吊杆（连接天花板，避免遮挡地面机台）+ OHB 空中缓存架（Overhead Hoist Buffer）
      for (const corner of [loopPts[1], loopPts[2], loopPts[3], loopPts[4]]) {
        const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.2, 8), pillarMat);
        hanger.position.set(corner.x, RAIL_Y + 0.6, corner.z);
        scene.add(hanger);
      }
      const ohbShelf = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.42), ohbMat);
      ohbShelf.position.set(cx, RAIL_Y - 0.55, (loopPts[1].z + loopPts[3].z) / 2);
      scene.add(ohbShelf);
    }

    // 瓶颈脉冲边框
    const pulseRing = new THREE.Mesh(
      new THREE.RingGeometry(4.8, 5.15, 4),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
    );
    pulseRing.rotation.x = -Math.PI / 2;
    pulseRing.rotation.z = Math.PI / 4;
    pulseRing.scale.set(1.42, 1.24, 1);
    scene.add(pulseRing);
    pulseRingRef.current = pulseRing;

    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);
    dynamicGroupRef.current = dynamicGroup;

    const carriersGroup = new THREE.Group();
    scene.add(carriersGroup);
    carriersGroupRef.current = carriersGroup;

    // 加载 7 个 .glb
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
          rebuildDynamicTools();
        },
        undefined,
        () => rebuildDynamicTools()
      );
    }
    rebuildCarriers();
    rebuildDynamicTools();

    // 3D Raycast 选槽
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

    // 动画循环：主环轨巡航 + 工段内环轨巡航 + 机台 Load Port 垂直吊篮取放 FOUP！
    let rafId = 0;
    let clockT = 0;
    const DROP_DEPTH = 2.25; // 从高架轨 (3.95m) 垂直下降到机台 Load Port (~1.25m)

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
          // 仅在有运行机台的工段显示完整双车，空工段保留 1 台巡检车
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
              // 检测是否经过某台运行中机台的 Load Port 正上方！
              const hitTarget = activeDrops.find(t => Math.hypot(t.x - pose.x, t.z - pose.z) < 0.32);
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
            if (p >= 1) {
              c.phase = 'docked';
              c.phaseTimer = 0;
            }
          } else if (c.phase === 'docked') {
            c.phaseTimer += 0.025;
            c.e84Ring.visible = true;
            const scalePulse = 0.85 + 0.25 * Math.sin(clockT * 8);
            c.e84Ring.scale.setScalar(scalePulse);
            if (c.phaseTimer >= 1) {
              c.phase = 'lifting';
              c.phaseTimer = 0;
            }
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
          // 中央 Interbay 主环轨巡航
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
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    rebuildDynamicTools();
    rebuildCarriers();
  }, [state, selectedSlot, modelRev]);

  const { installedCap } = getFabCapMetrics(state);
  const baySummary = BAYS.map(b => `${b.short} ${(countBayActive(state, b.id) * b.capPerUnit) / 1000}k`).join(' · ');

  return (
    <div className="space-y-2.5">
      {/* 视角预设 & Blender .glb 实时热替换工具条 */}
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
            导入 Blender .glb 预览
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
        <div ref={mountRef} className="w-full h-[460px] bg-slate-950" />

        <div className="pointer-events-none absolute top-2.5 left-2.5 px-2.5 py-1.5 rounded-lg bg-slate-950/80 border border-slate-700/80 text-[11px] font-mono text-slate-300 space-y-0.5">
          <div>
            THREE.JS PBR 3D · GLB {loadedModelsCount}/{ASSET_KEYS.length} · Interbay+Intrabay 天车吊篮 · 装机 {installedCap.toLocaleString()} WPM
          </div>
          <div className="text-slate-400">紫轨=跨工段主环 · 蓝/黄轨=工段内机台 Load Port 环轨（自动停靠放绳取放 FOUP）</div>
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
