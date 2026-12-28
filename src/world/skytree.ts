import * as THREE from 'three';
import { beams, Seg } from './helpers';

export function buildSkytree() {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xe6f0fa, roughness: 0.45, metalness: 0.35, emissive: 0x6fb2ff, emissiveIntensity: 0 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x5f8fb8, roughness: 0.15, metalness: 0.6, emissive: 0x9ad0ff, emissiveIntensity: 0 });
  const legs: Seg[] = [], braces: Seg[] = [];
  const levels = 14, H = 350;
  const R = (y: number) => 9 + 31 * Math.pow(1 - y / H, 1.6);
  const V = (k: number, j: number) => {
    const y = (k / levels) * H, r = R(y), a = Math.PI / 2 + (j * 2 * Math.PI) / 3;
    return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
  };
  for (let k = 0; k < levels; k++) for (let j = 0; j < 3; j++) {
    const a = V(k, j), b = V(k + 1, j), c = V(k, (j + 1) % 3), d1 = V(k + 1, (j + 1) % 3);
    legs.push([a, b, 1.5 - k * 0.05]);
    braces.push([a, c, 0.55], [a, d1, 0.5], [b, c, 0.5]);
  }
  for (let j = 0; j < 3; j++) braces.push([V(levels, j), V(levels, (j + 1) % 3), 0.7]);
  g.add(beams(legs, white, 6), beams(braces, white, 4));
  const cyl = (rt: number, rb: number, y0: number, y1: number, m: THREE.Material, seg = 24) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, y1 - y0, seg), m);
    c.position.y = (y0 + y1) / 2; g.add(c); return c;
  };
  cyl(5, 7.5, 0, 350, white);                 // 心柱
  cyl(8, 8, 350, 452, white);                 // 心柱(上)
  cyl(3.2, 7, 452, 560, white);               // 上部
  cyl(0.8, 3.2, 560, 634, white, 12);         // アンテナ
  // 展望台（2段）
  cyl(26, 12, 334, 346, white); cyl(26, 26, 346, 356, glass, 32); cyl(27, 27, 356, 360, white, 32);
  cyl(19, 9, 436, 444, white); cyl(19, 19, 444, 452, glass, 32); cyl(20, 20, 452, 455, white, 32);
  // 450m展望台の張り出しフライトデッキ
  const deck = new THREE.Mesh(new THREE.BoxGeometry(12, 1, 6), new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.6 }));
  deck.position.set(19, 449.5, 0); g.add(deck);
  return { group: g, mats: { white, glass } };
}
