/**
 * 使用 Three.js GLTFExporter 在无 Blender 环境下预生成 7 个标准二进制 .glb 半导体设备模型
 * 输出目录：public/models/*.glb
 * 你可直接将生成的 .glb 导入 Blender 精修，或运行 blender/generate_fab_assets.py 覆盖同名文件！
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

// Node 环境下为 GLTFExporter 补一个极简 FileReader（仅处理 Blob -> ArrayBuffer）
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then(buf => {
        this.result = buf;
        if (this.onloadend) this.onloadend();
        if (this.onload) this.onload({ target: this });
      });
    }
  };
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '..', 'public', 'models');
fs.mkdirSync(OUT_DIR, { recursive: true });

function makeMats() {
  return {
    shellWhite: new THREE.MeshStandardMaterial({ color: 0xdbe4ee, metalness: 0.2, roughness: 0.28 }),
    shellDark: new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.65, roughness: 0.36 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.88, roughness: 0.22 }),
    accentBlue: new THREE.MeshStandardMaterial({ color: 0x0ea5e9, metalness: 0.35, roughness: 0.28 }),
    accentGold: new THREE.MeshStandardMaterial({
      color: 0xf59e0b, metalness: 0.3, roughness: 0.22,
      emissive: 0xd97706, emissiveIntensity: 0.85
    }),
    uvGlass: new THREE.MeshStandardMaterial({
      color: 0xd97706, metalness: 0.15, roughness: 0.12,
      emissive: 0x92400e, emissiveIntensity: 0.35
    }),
    foup: new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.35, roughness: 0.35 }),
    ledGreen: new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.8 }),
    ledAmber: new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.2 }),
    ledRed: new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.8 }),
    ledCyan: new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x22d3ee, emissiveIntensity: 1.6 })
  };
}

function addBox(group, name, pos, size, mat) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), mat);
  mesh.name = name;
  mesh.position.set(pos[0], pos[1], pos[2]);
  group.add(mesh);
  return mesh;
}

function addCyl(group, name, pos, r, h, mat, segs = 24) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, segs), mat);
  mesh.name = name;
  mesh.position.set(pos[0], pos[1], pos[2]);
  group.add(mesh);
  return mesh;
}

function addLoadPorts(group, zFront, count, m) {
  const spacing = 0.36;
  const startX = -((count - 1) * spacing) / 2;
  for (let i = 0; i < count; i++) {
    const x = startX + i * spacing;
    addBox(group, `LoadPort_${i}`, [x, 0.44, zFront], [0.28, 0.88, 0.30], m.shellWhite);
    addBox(group, `FOUP_${i}`, [x, 1.00, zFront + 0.03], [0.22, 0.24, 0.22], m.foup);
    addBox(group, `LPLed_${i}`, [x, 0.80, zFront + 0.16], [0.14, 0.03, 0.02], m.ledGreen);
  }
}

function addSignalTower(group, x, baseY, z, m) {
  addCyl(group, 'TowerPole', [x, baseY + 0.18, z], 0.025, 0.36, m.steel, 12);
  addCyl(group, 'TowerGreen', [x, baseY + 0.40, z], 0.048, 0.08, m.ledGreen, 14);
  addCyl(group, 'TowerAmber', [x, baseY + 0.49, z], 0.048, 0.08, m.ledAmber, 14);
  addCyl(group, 'TowerRed', [x, baseY + 0.58, z], 0.048, 0.08, m.ledRed, 14);
}

function buildLitho(isImmersion) {
  const g = new THREE.Group();
  const m = makeMats();
  const w = isImmersion ? 2.45 : 1.55;
  const h = isImmersion ? 2.25 : 1.85;

  addBox(g, 'BasePlinth', [0, 0.12, 0], [w, 0.24, 1.65], m.shellDark);
  addBox(g, 'MainEnclosure', [0, 0.24 + h / 2, -0.10], [w * 0.94, h, 1.28], m.shellWhite);
  addBox(g, 'TopTrim', [0, 0.24 + h + 0.05, -0.10], [w * 0.96, 0.10, 1.32], m.accentBlue);
  addCyl(g, 'OpticsColumn', [0, 0.24 + h * 0.55, -0.05], isImmersion ? 0.36 : 0.25, h * 0.72, m.steel, 24);
  addBox(g, 'AmberViewport', [0, 0.24 + h * 0.58, 0.55], [w * 0.46, 0.56, 0.05], m.uvGlass);

  if (isImmersion) {
    addBox(g, 'ImmersionWaterCabinet', [-w * 0.36, 0.95, -0.62], [0.50, 1.60, 0.44], m.shellDark);
    addBox(g, 'LaserSourceUnit', [w * 0.36, 0.95, -0.62], [0.50, 1.60, 0.44], m.shellDark);
    addBox(g, 'LaserAccent', [0, 0.24 + h - 0.12, 0.56], [w * 0.86, 0.06, 0.04], m.accentGold);
  }
  addLoadPorts(g, 0.74, isImmersion ? 4 : 3, m);
  addSignalTower(g, w * 0.42, 0.24 + h + 0.10, 0.42, m);
  return g;
}

function buildClusterTool(accentKey) {
  const g = new THREE.Group();
  const m = makeMats();
  addBox(g, 'ClusterBase', [0, 0.10, 0], [1.56, 0.20, 1.70], m.shellDark);
  // 六角真空传输腔
  addCyl(g, 'TransferChamber', [0, 0.76, -0.14], 0.44, 0.50, m.steel, 6);
  addCyl(g, 'TransferLid', [0, 1.05, -0.14], 0.36, 0.10, m[accentKey], 6);

  // 4 个圆形工艺反应腔 + 射频匹配箱
  const angles = [38, 142, 218, 322].map(a => (a * Math.PI) / 180);
  angles.forEach((ang, idx) => {
    const cx = Math.cos(ang) * 0.54;
    const cz = -0.14 - Math.sin(ang) * 0.50;
    addCyl(g, `ChamberBase_${idx}`, [cx, 0.50, cz], 0.23, 0.62, m.shellDark, 20);
    addCyl(g, `ChamberBody_${idx}`, [cx, 0.98, cz], 0.24, 0.36, m.shellWhite, 20);
    addCyl(g, `RFMatch_${idx}`, [cx, 1.28, cz], 0.10, 0.24, m.steel, 16);
  });

  addBox(g, 'EFEM_Box', [0, 0.84, 0.56], [1.26, 1.48, 0.36], m.shellWhite);
  addBox(g, 'EFEM_Trim', [0, 1.46, 0.75], [1.18, 0.06, 0.03], m[accentKey]);
  addLoadPorts(g, 0.82, 3, m);
  addSignalTower(g, 0.54, 1.58, 0.54, m);
  return g;
}

function buildMetrology() {
  const g = new THREE.Group();
  const m = makeMats();
  addBox(g, 'IsoTable', [0, 0.15, 0], [1.42, 0.30, 1.50], m.shellDark);
  addBox(g, 'OpticsHood', [0, 0.96, -0.08], [1.26, 1.32, 1.12], m.shellWhite);
  addCyl(g, 'EBeamColumn', [0, 1.80, -0.10], 0.18, 0.52, m.steel, 24);
  addBox(g, 'MonitorScreen', [0.56, 1.22, 0.56], [0.34, 0.22, 0.04], m.ledCyan);
  addLoadPorts(g, 0.68, 2, m);
  addSignalTower(g, -0.52, 1.62, 0.38, m);
  return g;
}

function buildWetCmp() {
  const g = new THREE.Group();
  const m = makeMats();
  addBox(g, 'WetBase', [0, 0.12, 0], [1.52, 0.24, 1.68], m.shellDark);
  addBox(g, 'MainBench', [0, 0.84, -0.06], [1.42, 1.22, 1.40], m.shellWhite);
  [-0.44, -0.06, 0.32].forEach((dz, i) => {
    addCyl(g, `Platen_${i}`, [0, 1.48, dz], 0.24, 0.08, m.steel, 20);
  });
  addBox(g, 'ExhaustPlenum', [0, 1.74, -0.08], [1.34, 0.26, 1.26], m.shellDark);
  addCyl(g, 'ExhaustDuct', [0, 2.04, -0.42], 0.14, 0.36, m.steel, 16);
  addLoadPorts(g, 0.74, 3, m);
  addSignalTower(g, 0.56, 1.88, 0.48, m);
  return g;
}

function buildFoupOht() {
  const g = new THREE.Group();
  const m = makeMats();
  addBox(g, 'OHT_Bogie', [0, 0.34, 0], [0.34, 0.14, 0.44], m.shellWhite);
  addBox(g, 'OHT_Band', [0, 0.34, 0], [0.36, 0.06, 0.18], m.accentBlue);
  addBox(g, 'OHT_Gripper', [0, 0.20, 0], [0.28, 0.12, 0.28], m.shellDark);
  addBox(g, 'FOUP_Body', [0, 0.0, 0], [0.26, 0.26, 0.26], m.foup);
  addBox(g, 'FOUP_Led', [0, 0.02, 0.135], [0.14, 0.04, 0.02], m.ledCyan);
  return g;
}

const exporter = new GLTFExporter();
const assets = [
  ['litho.glb', buildLitho(false)],
  ['immersion.glb', buildLitho(true)],
  ['etch.glb', buildClusterTool('accentBlue')],
  ['dep.glb', buildClusterTool('ledCyan')],
  ['metro.glb', buildMetrology()],
  ['wet.glb', buildWetCmp()],
  ['foup_oht.glb', buildFoupOht()]
];

for (const [filename, group] of assets) {
  const arrayBuffer = await exporter.parseAsync(group, { binary: true });
  const outPath = path.join(OUT_DIR, filename);
  fs.writeFileSync(outPath, Buffer.from(arrayBuffer));
  console.log(`Generated ${outPath} (${(arrayBuffer.byteLength / 1024).toFixed(1)} KB)`);
}
