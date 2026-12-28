import * as THREE from 'three';
import { mulberry32 } from '../config';
import { FlightPath } from '../flight/path';

/** 細分化された球体に3D多周波ディスプレイスメントを与えた有機的な雲ジオメトリ */
function createOrganicCloudGeo() {
  const geo = new THREE.IcosahedronGeometry(1, 3);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n1 = Math.sin(v.x * 3.1 + v.y * 2.3) * Math.cos(v.z * 2.9 - v.x * 1.7);
    const n2 = Math.sin(v.x * 6.5 - v.z * 5.2 + v.y * 4.1) * 0.35;
    const disp = 1.0 + n1 * 0.16 + n2 * 0.08;
    // 下側をやや平らにして積雲らしさを出す
    const flatBottom = v.y < 0 ? 0.72 : 1.0;
    pos.setXYZ(i, v.x * disp, v.y * disp * flatBottom, v.z * disp);
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildClouds(path: FlightPath) {
  const rnd = mulberry32(99);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.94,
    metalness: 0.0,
    emissive: 0xffffff,
    emissiveIntensity: 0.32,
    flatShading: false,
    fog: true,
  });
  const samples: THREE.Vector3[] = [];
  for (let i = 0; i <= 100; i++) samples.push(path.curve.getPointAt(i / 100));
  const list: [number, number, number, number, number][] = [];
  let tries = 0;
  while (list.length < 280 && tries++ < 400) {
    const cx = -1100 + rnd() * 2200, cy = 380 + rnd() * 380, cz = -400 + rnd() * 2600;
    if (samples.some(s => s.distanceTo(new THREE.Vector3(cx, cy, cz)) < 140)) continue;
    const n = 6 + Math.floor(rnd() * 4), sz = 22 + rnd() * 24;
    for (let i = 0; i < n; i++) {
      list.push([
        cx + (rnd() - 0.5) * sz * 3,
        cy + (rnd() - 0.5) * sz * 0.4,
        cz + (rnd() - 0.5) * sz * 2,
        sz * (0.5 + rnd() * 0.7),
        rnd() * Math.PI * 2,
      ]);
    }
  }
  const geo = createOrganicCloudGeo();
  const mesh = new THREE.InstancedMesh(geo, mat, list.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  list.forEach((c, i) => {
    q.setFromEuler(e.set(0, c[4], 0));
    m.compose(new THREE.Vector3(c[0], c[1], c[2]), q, new THREE.Vector3(c[3] * 1.45, c[3] * 0.58, c[3] * 1.1));
    mesh.setMatrixAt(i, m);
  });
  mesh.frustumCulled = false;
  return { mesh, mat };
}
