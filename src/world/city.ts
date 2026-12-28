import * as THREE from 'three';
import { mulberry32, riverZ, RIVER_HALF_WIDTH, TOWER_POS, BRIDGE_X } from '../config';
import { createBuildingPBRMaps } from './textures';
import { FlightPath } from '../flight/path';

export function buildCity(path: FlightPath) {
  const g = new THREE.Group();
  const rnd = mulberry32(20240);

  // --- PBR 窓テクスチャセット（Color / Emissive / Normal / Roughness / Metalness） ---
  const seeds = mulberry32(7);
  const pbr = createBuildingPBRMaps(seeds);

  const mat = new THREE.MeshStandardMaterial({
    map: pbr.map,
    emissiveMap: pbr.emissiveMap,
    normalMap: pbr.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: pbr.roughnessMap,
    metalnessMap: pbr.metalnessMap,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0,
    roughness: 1.0,
    metalness: 0.85,
  });

  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aSize;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
      { vec3 sp = position * aSize.xyz; vec2 t;
        if (abs(normal.y) > 0.5) t = vec2(0.012);
        else if (abs(normal.x) > 0.5) t = vec2(sp.z + aSize.w*32.0, sp.y + 8.0) / 32.0;
        else t = vec2(sp.x + aSize.w*32.0, sp.y + 8.0) / 32.0;
        #ifdef USE_MAP
          vMapUv = t;
        #endif
        #ifdef USE_EMISSIVEMAP
          vEmissiveMapUv = t;
        #endif
        #ifdef USE_NORMALMAP
          vNormalMapUv = t;
        #endif
        #ifdef USE_ROUGHNESSMAP
          vRoughnessMapUv = t;
        #endif
        #ifdef USE_METALNESSMAP
          vMetalnessMapUv = t;
        #endif
      }`);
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

  // 屋上ペントハウス・機械室・航空障害灯用データ
  const roofBoxes: [number, number, number, number, number, number][] = [];
  const beacons: [number, number, number][] = [];

  list.forEach((b, i) => {
    m.compose(new THREE.Vector3(b.x, b.h / 2, b.z), new THREE.Quaternion(), new THREE.Vector3(b.w, b.h, b.d));
    mesh.setMatrixAt(i, m);
    aSize.set([b.w, b.h, b.d, rnd()], i * 4);
    col.setHSL(0.56 + rnd() * 0.1, 0.06 + rnd() * 0.16, 0.64 + rnd() * 0.28);
    mesh.setColorAt(i, col);

    // 屋上ディテール（シルエット格上げ）
    if (b.h > 35) {
      const rw = b.w * (0.35 + rnd() * 0.35);
      const rd = b.d * (0.35 + rnd() * 0.35);
      const rh = 2.5 + rnd() * 5.5;
      roofBoxes.push([b.x + (rnd() - 0.5) * (b.w - rw) * 0.4, b.h + rh / 2, b.z + (rnd() - 0.5) * (b.d - rd) * 0.4, rw, rh, rd]);
      // 110m以上の高層ビルに赤い航空障害灯
      if (b.h > 110) {
        beacons.push([b.x + b.w * 0.35, b.h + 1.5, b.z + b.d * 0.35]);
        beacons.push([b.x - b.w * 0.35, b.h + 1.5, b.z - b.d * 0.35]);
      }
    }
  });
  geo.setAttribute('aSize', new THREE.InstancedBufferAttribute(aSize, 4));
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);

  // 屋上構造物（ペントハウス・室外機）
  if (roofBoxes.length > 0) {
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x7e8794, roughness: 0.78, metalness: 0.25 });
    const roofs = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), roofMat, roofBoxes.length);
    const q = new THREE.Quaternion();
    roofBoxes.forEach((r, i) => {
      m.compose(new THREE.Vector3(r[0], r[1], r[2]), q, new THREE.Vector3(r[3], r[4], r[5]));
      roofs.setMatrixAt(i, m);
    });
    roofs.frustumCulled = false;
    roofs.castShadow = true;
    roofs.receiveShadow = true;
    g.add(roofs);
  }

  // 高層ビルの赤い航空障害灯
  if (beacons.length > 0) {
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0xff2222,
      emissive: 0xff1e1e,
      emissiveIntensity: 3.5,
      roughness: 0.2,
    });
    const beaconMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.75, 10, 8), beaconMat, beacons.length);
    beacons.forEach((p, i) => {
      m.makeTranslation(p[0], p[1], p[2]);
      beaconMesh.setMatrixAt(i, m);
    });
    beaconMesh.frustumCulled = false;
    g.add(beaconMesh);
  }

  // --- 街灯（川岸＋橋） ---
  const lampPos: [number, number, number][] = [];
  for (let x = -480; x <= 480; x += 30) for (const s of [-1, 1]) lampPos.push([x, 0, riverZ(x) + s * (RIVER_HALF_WIDTH + 4)]);
  for (const bx of BRIDGE_X) { const c = riverZ(bx); for (let dz = -70; dz <= 70; dz += 10) for (const s of [-1, 1]) lampPos.push([bx + s * 9.5, 15.2, c + dz]); }
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x555a63, roughness: 0.5, metalness: 0.6 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff2cf, emissive: 0xffc870, emissiveIntensity: 0, roughness: 0.2 });
  const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.25, 8, 8), poleMat, lampPos.length);
  const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.9, 12, 8), headMat, lampPos.length);
  lampPos.forEach((p, i) => {
    m.makeTranslation(p[0], p[1] + 4, p[2]); poles.setMatrixAt(i, m);
    m.makeTranslation(p[0], p[1] + 8.3, p[2]); heads.setMatrixAt(i, m);
  });
  poles.frustumCulled = heads.frustumCulled = false;
  g.add(poles, heads);

  return { group: g, buildingMat: mat, lampMat: headMat, count: list.length };
}
