import * as THREE from 'three';
import { mulberry32 } from '../config';
import { FlightPath } from '../flight/path';

export function buildClouds(path: FlightPath) {
  const rnd = mulberry32(99);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0xffffff, emissiveIntensity: 0.35, flatShading: true, fog: true });
  const samples: THREE.Vector3[] = []; for (let i = 0; i <= 100; i++) samples.push(path.curve.getPointAt(i / 100));
  const list: [number, number, number, number][] = [];
  let tries = 0;
  while (list.length < 280 && tries++ < 400) {
    const cx = -1100 + rnd() * 2200, cy = 380 + rnd() * 380, cz = -400 + rnd() * 2600;
    if (samples.some(s => s.distanceTo(new THREE.Vector3(cx, cy, cz)) < 140)) continue;
    const n = 6 + Math.floor(rnd() * 4), sz = 22 + rnd() * 24;
    for (let i = 0; i < n; i++) list.push([cx + (rnd() - 0.5) * sz * 3, cy + (rnd() - 0.5) * sz * 0.4, cz + (rnd() - 0.5) * sz * 2, sz * (0.5 + rnd() * 0.7)]);
  }
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), mat, list.length);
  const m = new THREE.Matrix4();
  list.forEach((c, i) => { m.compose(new THREE.Vector3(c[0], c[1], c[2]), new THREE.Quaternion(), new THREE.Vector3(c[3] * 1.4, c[3] * 0.55, c[3])); mesh.setMatrixAt(i, m); });
  mesh.frustumCulled = false;
  return { mesh, mat };
}
