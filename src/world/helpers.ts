import * as THREE from 'three';

export type Seg = [THREE.Vector3, THREE.Vector3, number];

/** 線分群を1つのInstancedMeshの円柱梁として生成 */
export function beams(segs: Seg[], mat: THREE.Material, sides = 5) {
  const geo = new THREE.CylinderGeometry(1, 1, 1, sides, 1, false);
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, segs.length));
  mesh.count = segs.length;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const d = new THREE.Vector3(), c = new THREE.Vector3();
  segs.forEach(([a, b, r], i) => {
    d.subVectors(b, a); const len = d.length();
    q.setFromUnitVectors(up, d.normalize());
    s.set(r, len, r);
    c.addVectors(a, b).multiplyScalar(0.5);
    m.compose(c, q, s); mesh.setMatrixAt(i, m);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
}

/** 単位ボックスのInstancedMesh。boxes: [cx,cy,cz,sx,sy,sz,ry] */
export function boxes(list: number[][], mat: THREE.Material) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, Math.max(1, list.length));
  mesh.count = list.length;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  list.forEach((b, i) => {
    q.setFromEuler(e.set(0, b[6] ?? 0, 0));
    m.compose(new THREE.Vector3(b[0], b[1], b[2]), q, new THREE.Vector3(b[3], b[4], b[5]));
    mesh.setMatrixAt(i, m);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
}

export function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
