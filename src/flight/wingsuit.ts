import * as THREE from 'three';

/** 前方=+Z、背面=+Y（腹が下）の腹ばい滑空姿勢 */
export function buildWingsuit() {
  const root = new THREE.Group();
  const suit = new THREE.MeshStandardMaterial({ color: 0x1b1f2a, roughness: 0.6, metalness: 0.1 });
  const accent = new THREE.MeshStandardMaterial({ color: 0xff6a1a, roughness: 0.5, emissive: 0xff4400, emissiveIntensity: 0.15 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xf0c8a0, roughness: 0.7 });
  const helm = new THREE.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 0.25, metalness: 0.3 });
  const visor = new THREE.MeshStandardMaterial({ color: 0x111a2a, roughness: 0.05, metalness: 0.9 });
  const wingMat = new THREE.MeshStandardMaterial({ color: 0xff7a1f, roughness: 0.65, side: THREE.DoubleSide });
  const wingMat2 = new THREE.MeshStandardMaterial({ color: 0x1b1f2a, roughness: 0.65, side: THREE.DoubleSide });

  const limb = (a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) => {
    const d = new THREE.Vector3().subVectors(b, a);
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, d.length(), 4, 8), m);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    root.add(mesh); return mesh;
  };
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  // 胴体
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.75, 4, 10), suit);
  torso.rotation.x = Math.PI / 2; torso.scale.set(1.3, 1, 0.8); root.add(torso);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, 0.9), accent); stripe.position.set(0, 0.17, 0.0); root.add(stripe);
  // 頭・ヘルメット
  const head = new THREE.Group(); head.position.set(0, 0.04, 0.78); root.add(head);
  const hs = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 12), helm); hs.scale.set(1, 0.95, 1.1); head.add(hs);
  const vz = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2.4), visor);
  vz.rotation.x = Math.PI / 2; vz.position.set(0, -0.02, 0.07); vz.scale.set(1.02, 1.02, 0.9); head.add(vz);
  const gopro = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.06), suit); gopro.position.set(0, 0.2, 0.1); head.add(gopro);
  // 腕・脚
  const arms: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const sh = V(s * 0.27, 0, 0.48), hand = V(s * 1.18, 0.02, 0.1);
    arms.push(limb(sh, hand, 0.075, suit));
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), skin); h.position.copy(hand); root.add(h);
    limb(V(s * 0.12, 0, -0.25), V(s * 0.36, 0, -1.12), 0.095, suit);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.26), accent); foot.position.set(s * 0.37, 0, -1.2); root.add(foot);
  }
  // 翼膜：手-肩-腰-足 の四角形（左右）＋脚間
  const tri = (pts: THREE.Vector3[], m: THREE.Material) => {
    const idx = pts.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2];
    const g = new THREE.BufferGeometry().setFromPoints(pts); g.setIndex(idx); g.computeVertexNormals();
    root.add(new THREE.Mesh(g, m));
  };
  const wings: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    tri([V(s * 1.18, 0.02, 0.1), V(s * 0.27, 0, 0.48), V(s * 0.2, 0, -0.3), V(s * 0.37, 0, -1.15)], wingMat);
    // 縁取りのダークライン（ストライプ）
    tri([V(s * 1.18, 0.021, 0.1), V(s * 0.9, 0.021, 0.14), V(s * 0.32, 0.021, -1.0), V(s * 0.37, 0.021, -1.15)], wingMat2);
  }
  tri([V(-0.37, 0, -1.15), V(-0.15, 0, -0.3), V(0.15, 0, -0.3), V(0.37, 0, -1.15)], wingMat2);
  root.scale.setScalar(1.35);
  return { root, head, arms, wings };
}
