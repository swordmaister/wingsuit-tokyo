import * as THREE from 'three';
import { beams, Seg } from './helpers';
import { TOWER_POS } from '../config';

export function buildTokyoTower() {
  const g = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({
    color: 0xe8461c,
    roughness: 0.42,
    metalness: 0.35,
    emissive: 0xff7a20,
    emissiveIntensity: 0,
  });
  const wht = new THREE.MeshStandardMaterial({
    color: 0xf6f3ee,
    roughness: 0.42,
    metalness: 0.3,
    emissive: 0xffa040,
    emissiveIntensity: 0,
  });
  const ys: number[] = [];
  for (let y = 0; y < 150; y += 15) ys.push(y);
  for (let y = 150; y <= 250; y += 12.5) ys.push(y);
  const W = (y: number) => y <= 150 ? 36 - 25 * Math.pow(y / 150, 0.85) : 11 - (y - 150) * (6.5 / 100);
  const C = (y: number, i: number) => {
    const w = W(y); const sx = i === 0 || i === 3 ? 1 : -1; const sz = i < 2 ? 1 : -1;
    return new THREE.Vector3(sx * w, y, sz * w);
  };
  const S: Record<'r' | 'w', Seg[]> = { r: [], w: [] };
  for (let k = 0; k < ys.length - 1; k++) {
    const band = Math.floor(k / 3) % 2 === 0 ? 'r' : 'w'; // 3段ごとに赤白
    const arr = band === 'r' ? S.r : S.w;
    const y0 = ys[k], y1 = ys[k + 1];
    const t = y0 < 150 ? 1.1 : 0.8;
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      arr.push([C(y0, i), C(y1, i), t]);        // 脚
      arr.push([C(y0, i), C(y0, j), 0.45]);     // 水平
      arr.push([C(y0, i), C(y1, j), 0.4]);      // 斜材X
      arr.push([C(y0, j), C(y1, i), 0.4]);
    }
  }
  const rMesh = beams(S.r, red, 8);
  const wMesh = beams(S.w, wht, 8);
  rMesh.castShadow = true;
  wMesh.castShadow = true;
  g.add(rMesh, wMesh);

  const box = (w: number, h: number, d: number, y: number, m: THREE.Material) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.y = y;
    b.castShadow = true;
    b.receiveShadow = true;
    g.add(b);
  };
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x4d6e86,
    roughness: 0.08,
    metalness: 0.85,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    emissive: 0xffc070,
    emissiveIntensity: 0,
  });
  box(27, 5, 27, 147, red); box(29, 5, 29, 152, glass); box(30, 2, 30, 155.5, wht);
  box(13, 4, 13, 248, red); box(14, 4, 14, 252, glass);
  // アンテナ（赤白交互・高セグメント）
  const ant = [[252, 280, 2.4, 1.6, red], [280, 300, 1.6, 1.1, wht], [300, 318, 1.1, 0.7, red], [318, 333, 0.7, 0.25, wht]] as const;
  for (const [y0, y1, rb, rt, m] of ant) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, y1 - y0, 18), m);
    c.position.y = (y0 + y1) / 2;
    c.castShadow = true;
    g.add(c);
  }
  // 頂上ライト
  const tip = new THREE.Mesh(
    new THREE.SphereGeometry(0.85, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xff3020, emissive: 0xff2211, emissiveIntensity: 4.0, roughness: 0.2 })
  );
  tip.position.y = 333.6;
  g.add(tip);

  g.position.copy(TOWER_POS);
  return { group: g, mats: { red, wht, glass } };
}
