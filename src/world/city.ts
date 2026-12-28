import * as THREE from 'three';
import { mulberry32, riverZ, RIVER_HALF_WIDTH, TOWER_POS, BRIDGE_X } from '../config';
import { canvasTex } from './helpers';
import { FlightPath } from '../flight/path';

export function buildCity(path: FlightPath) {
  const g = new THREE.Group();
  const rnd = mulberry32(20240);

  // --- 窓テクスチャ（昼用 map / 夜用 emissiveMap）: 4x4セル/タイル ---
  const cell = 64, tiles = 4, S = cell * tiles;
  const seeds = mulberry32(7); const lit: boolean[] = []; const tone: number[] = [];
  for (let i = 0; i < tiles * tiles; i++) { lit.push(seeds() < 0.5); tone.push(seeds()); }
  const mapTex = canvasTex(S, S, (c) => {
    c.fillStyle = '#d3d6dc'; c.fillRect(0, 0, S, S);
    for (let y = 0; y < tiles; y++) for (let x = 0; x < tiles; x++) {
      const gr = c.createLinearGradient(0, y * cell, 0, (y + 1) * cell);
      gr.addColorStop(0, '#5f86ad'); gr.addColorStop(1, '#2f4f73');
      c.fillStyle = gr; c.fillRect(x * cell + 10, y * cell + 10, cell - 20, cell - 20);
    }
  });
  const emTex = canvasTex(S, S, (c) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, S, S);
    for (let y = 0; y < tiles; y++) for (let x = 0; x < tiles; x++) {
      const i = y * tiles + x; if (!lit[i]) continue;
      c.fillStyle = tone[i] < 0.6 ? '#ffd27a' : tone[i] < 0.85 ? '#fff0c8' : '#a8d4ff';
      c.fillRect(x * cell + 10, y * cell + 10, cell - 20, cell - 20);
    }
  });
  const mat = new THREE.MeshStandardMaterial({
    map: mapTex, emissiveMap: emTex, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0, roughness: 0.55, metalness: 0.15,
  });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aSize;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
      { vec3 sp = position * aSize.xyz; vec2 t;
        if (abs(normal.y) > 0.5) t = vec2(0.012);
        else if (abs(normal.x) > 0.5) t = vec2(sp.z + aSize.w*16.0, sp.y + 8.0) / 16.0;
        else t = vec2(sp.x + aSize.w*16.0, sp.y + 8.0) / 16.0;
        vMapUv = t; vEmissiveMapUv = t; }`);
  };

  // --- ビル配置（パス周辺は谷として空ける） ---
  const samples: THREE.Vector3[] = [];
  for (let i = 0; i <= 500; i++) samples.push(path.curve.getPointAt(i / 500));
  const nearPath = (x: number, z: number, r: number) => {
    for (const s of samples) { const dx = s.x - x, dz = s.z - z; if (dx * dx + dz * dz < r * r) return true; }
    return false;
  };
  type B = { x: number; z: number; w: number; d: number; h: number };
  const list: B[] = [];
  const tryAdd = (x: number, z: number, w: number, d: number, h: number) => {
    if (Math.abs(x) < 85 && Math.abs(z) < 85) return;
    if (Math.abs(z - riverZ(x)) < RIVER_HALF_WIDTH + 22) return;
    if (Math.hypot(x - TOWER_POS.x, z - TOWER_POS.z) < 80) return;
    if (BRIDGE_X.some(b => Math.abs(x - b) < 24 && Math.abs(z - riverZ(b)) < 120)) return;
    if (nearPath(x, z, 36 + Math.hypot(w, d) / 2)) return;
    list.push({ x, z, w, d, h });
  };
  for (let x = -320; x <= 320; x += 32) for (let z = 40; z <= 1800; z += 32) {
    const w = 14 + rnd() * 14, d = 14 + rnd() * 14;
    const core = z > 470 && z < 1280;
    let h = core ? 70 + Math.pow(rnd(), 1.4) * 190 : 14 + rnd() * 50;
    if (z > 1280) h = 14 + rnd() * 45;
    tryAdd(x + (rnd() - 0.5) * 6, z + (rnd() - 0.5) * 6, w, d, h);
  }
  for (const sgn of [-1, 1]) for (let ax = 352; ax <= 760; ax += 56) for (let z = 0; z <= 1900; z += 56) {
    const w = 20 + rnd() * 24, d = 20 + rnd() * 24, h = 20 + rnd() * (z > 450 && z < 1300 ? 160 : 50);
    tryAdd(sgn * (ax + rnd() * 10), z + rnd() * 10, w, d, h);
  }
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mesh = new THREE.InstancedMesh(geo, mat, list.length);
  const aSize = new Float32Array(list.length * 4);
  const m = new THREE.Matrix4(), col = new THREE.Color();
  list.forEach((b, i) => {
    m.compose(new THREE.Vector3(b.x, b.h / 2, b.z), new THREE.Quaternion(), new THREE.Vector3(b.w, b.h, b.d));
    mesh.setMatrixAt(i, m);
    aSize.set([b.w, b.h, b.d, rnd()], i * 4);
    col.setHSL(0.55 + rnd() * 0.12, 0.08 + rnd() * 0.18, 0.62 + rnd() * 0.3);
    mesh.setColorAt(i, col);
  });
  geo.setAttribute('aSize', new THREE.InstancedBufferAttribute(aSize, 4));
  mesh.frustumCulled = false;
  g.add(mesh);

  // --- 街灯（川岸＋橋） ---
  const lampPos: [number, number, number][] = [];
  for (let x = -480; x <= 480; x += 30) for (const s of [-1, 1]) lampPos.push([x, 0, riverZ(x) + s * (RIVER_HALF_WIDTH + 4)]);
  for (const bx of BRIDGE_X) { const c = riverZ(bx); for (let dz = -70; dz <= 70; dz += 10) for (const s of [-1, 1]) lampPos.push([bx + s * 9.5, 15.2, c + dz]); }
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x555a63, roughness: 0.6 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff2cf, emissive: 0xffc870, emissiveIntensity: 0 });
  const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.25, 8, 5), poleMat, lampPos.length);
  const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.9, 8, 6), headMat, lampPos.length);
  lampPos.forEach((p, i) => {
    m.makeTranslation(p[0], p[1] + 4, p[2]); poles.setMatrixAt(i, m);
    m.makeTranslation(p[0], p[1] + 8.3, p[2]); heads.setMatrixAt(i, m);
  });
  poles.frustumCulled = heads.frustumCulled = false;
  g.add(poles, heads);
  return { group: g, buildingMat: mat, lampMat: headMat, count: list.length };
}
