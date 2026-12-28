import * as THREE from 'three';
import { createRipstopFabricMaps } from '../world/textures';

interface WingAnim {
  geo: THREE.BufferGeometry;
  baseY: Float32Array;
  uvs: Float32Array;
  side: number;
}

/**
 * 4頂点 (a, b, c, d) の間を (segU x segV) に細分化し、
 * 翼断面（キャンバー）とラムエアリブの立体膨らみを与えた曲面メッシュを生成する
 */
function buildSubdividedWing(
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3,
  d: THREE.Vector3,
  segU: number,
  segV: number,
  camber: number,
  ribs: number
) {
  const geo = new THREE.BufferGeometry();
  const count = (segU + 1) * (segV + 1);
  const pos = new Float32Array(count * 3);
  const baseY = new Float32Array(count);
  const uvs = new Float32Array(count * 2);
  const idx: number[] = [];

  const pTop = new THREE.Vector3();
  const pBot = new THREE.Vector3();
  const p = new THREE.Vector3();

  let k = 0;
  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      // 双線形補間: u=0..1 (外端→体側), v=0..1 (前縁→後縁)
      pTop.lerpVectors(a, b, u);
      pBot.lerpVectors(d, c, u);
      p.lerpVectors(pTop, pBot, v);

      // 空気をはらんだ翼断面キャンバー + リブの膨らみ（セル構造）
      const archU = Math.sin(u * Math.PI);
      const archV = Math.sin(Math.pow(v, 0.78) * Math.PI);
      const ribWave = Math.abs(Math.sin(u * Math.PI * ribs)) * 0.35 + 0.65;
      const lift = archU * archV * camber * ribWave;

      pos[k * 3] = p.x;
      pos[k * 3 + 1] = p.y + lift;
      pos[k * 3 + 2] = p.z;
      baseY[k] = p.y + lift;
      uvs[k * 2] = u;
      uvs[k * 2 + 1] = v;
      k++;
    }
  }

  const row = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const i0 = iv * row + iu;
      const i1 = i0 + 1;
      const i2 = i0 + row;
      const i3 = i2 + 1;
      idx.push(i0, i2, i1, i1, i2, i3);
    }
  }

  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return { geo, baseY, uvs };
}

/** 前方=+Z、背面=+Y（腹が下）の腹ばい滑空姿勢（細分化・PBR強化版） */
export function buildWingsuit() {
  const root = new THREE.Group();
  const fabric = createRipstopFabricMaps(6, 6);
  const wingFabric = createRipstopFabricMaps(8, 8);

  const suit = new THREE.MeshStandardMaterial({
    color: 0x1b202c,
    roughness: 0.72,
    metalness: 0.08,
    normalMap: fabric.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: fabric.roughnessMap,
  });
  const accent = new THREE.MeshStandardMaterial({
    color: 0xff6418,
    roughness: 0.55,
    metalness: 0.12,
    emissive: 0xff3c00,
    emissiveIntensity: 0.12,
    normalMap: fabric.normalMap,
    normalScale: new THREE.Vector2(0.6, 0.6),
  });
  const rigMat = new THREE.MeshStandardMaterial({
    color: 0x141720,
    roughness: 0.8,
    metalness: 0.15,
    normalMap: fabric.normalMap,
    normalScale: new THREE.Vector2(1.0, 1.0),
  });
  const strapMat = new THREE.MeshStandardMaterial({ color: 0x2c3240, roughness: 0.85, metalness: 0.25 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x222630, roughness: 0.65, metalness: 0.1 });
  const helm = new THREE.MeshPhysicalMaterial({
    color: 0xf4f6f9,
    roughness: 0.16,
    metalness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const visor = new THREE.MeshPhysicalMaterial({
    color: 0x0d1b30,
    roughness: 0.04,
    metalness: 0.92,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    iridescence: 0.65,
    iridescenceIOR: 1.4,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: 0xff741c,
    roughness: 0.62,
    metalness: 0.06,
    normalMap: wingFabric.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: wingFabric.roughnessMap,
    side: THREE.DoubleSide,
  });
  const wingMat2 = new THREE.MeshStandardMaterial({
    color: 0x1a1f2b,
    roughness: 0.65,
    metalness: 0.08,
    normalMap: wingFabric.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: wingFabric.roughnessMap,
    side: THREE.DoubleSide,
  });

  const addMesh = (mesh: THREE.Mesh, parent: THREE.Object3D = root) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const limb = (a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) => {
    const d = new THREE.Vector3().subVectors(b, a);
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, d.length(), 10, 20), m);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    return addMesh(mesh);
  };
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  // 胴体（高細分化カプセル）
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.76, 12, 24), suit);
  torso.rotation.x = Math.PI / 2;
  torso.scale.set(1.28, 1, 0.82);
  addMesh(torso);

  // 背面パラシュートリグ（コンテナ）＋センターアクセント＋ハーネス
  const rig = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.44, 10, 18), rigMat);
  rig.rotation.x = Math.PI / 2;
  rig.scale.set(1.15, 1, 0.55);
  rig.position.set(0, 0.16, 0.05);
  addMesh(rig);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.025, 0.68), accent);
  stripe.position.set(0, 0.24, 0.04);
  addMesh(stripe);

  for (const s of [-1, 1]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.025, 0.56), strapMat);
    strap.position.set(s * 0.13, 0.18, 0.12);
    strap.rotation.y = s * 0.1;
    addMesh(strap);
  }

  // 頭・エアロヘルメット・イリジウムバイザー・アクションカメラ
  const head = new THREE.Group();
  head.position.set(0, 0.05, 0.78);
  root.add(head);

  const hs = new THREE.Mesh(new THREE.SphereGeometry(0.19, 32, 24), helm);
  hs.scale.set(0.98, 0.94, 1.18);
  addMesh(hs, head);

  // ヘルメット後部のエアロスポイラー
  const spoiler = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.18, 16), accent);
  spoiler.rotation.x = -Math.PI / 2;
  spoiler.scale.set(1.1, 1, 0.45);
  spoiler.position.set(0, 0.06, -0.2);
  addMesh(spoiler, head);

  const vz = new THREE.Mesh(new THREE.SphereGeometry(0.178, 28, 18, 0, Math.PI * 2, 0, Math.PI / 2.3), visor);
  vz.rotation.x = Math.PI / 2;
  vz.position.set(0, -0.015, 0.08);
  vz.scale.set(1.01, 1.01, 0.92);
  addMesh(vz, head);

  const gopro = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.048, 0.05), rigMat);
  gopro.position.set(0, 0.2, 0.1);
  addMesh(gopro, head);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.02, 16), visor);
  lens.rotation.x = Math.PI / 2;
  lens.position.set(0, 0.2, 0.13);
  addMesh(lens, head);

  // 腕・グローブ・脚・ブーツ
  const arms: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const sh = V(s * 0.27, 0, 0.48);
    const elbow = V(s * 0.72, 0.03, 0.32);
    const hand = V(s * 1.18, 0.02, 0.1);
    arms.push(limb(sh, elbow, 0.082, suit));
    arms.push(limb(elbow, hand, 0.068, suit));
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.072, 16, 12), gloveMat);
    glove.scale.set(1.15, 0.75, 1.2);
    glove.position.copy(hand);
    addMesh(glove);

    // 脚（太もも＋すね）
    const hip = V(s * 0.13, 0, -0.24);
    const knee = V(s * 0.25, 0.02, -0.68);
    const ankle = V(s * 0.36, 0, -1.12);
    limb(hip, knee, 0.105, suit);
    limb(knee, ankle, 0.085, suit);

    // ブーツ
    const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.16, 8, 14), accent);
    foot.rotation.x = Math.PI / 2;
    foot.scale.set(1.1, 1, 0.75);
    foot.position.set(s * 0.37, -0.01, -1.2);
    addMesh(foot);

    // ラムエア・インテーク（翼前縁の空気取り入れ口）
    const intake = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.24, 8, 12), rigMat);
    intake.rotation.z = s * 1.18;
    intake.position.set(s * 0.54, -0.02, 0.34);
    addMesh(intake);
  }

  // 細分化された曲面翼膜（左右アームウィング＋脚間テールウィング）
  const wings: THREE.Mesh[] = [];
  const wingAnims: WingAnim[] = [];

  for (const s of [-1, 1]) {
    // メイン翼（14x10 細分化・キャンバー＋4本リブ）
    const mainW = buildSubdividedWing(
      V(s * 1.18, 0.02, 0.1),
      V(s * 0.27, 0.0, 0.48),
      V(s * 0.2, 0.0, -0.3),
      V(s * 0.37, 0.0, -1.15),
      14,
      10,
      0.085,
      4
    );
    const wm = addMesh(new THREE.Mesh(mainW.geo, wingMat));
    wings.push(wm);
    wingAnims.push({ geo: mainW.geo, baseY: mainW.baseY, uvs: mainW.uvs, side: s });

    // 外縁のダークアクセントパネル（曲面に沿うよう細分化）
    const edgeW = buildSubdividedWing(
      V(s * 1.18, 0.024, 0.1),
      V(s * 0.9, 0.024, 0.2),
      V(s * 0.31, 0.024, -0.96),
      V(s * 0.37, 0.024, -1.15),
      6,
      8,
      0.035,
      2
    );
    const em = addMesh(new THREE.Mesh(edgeW.geo, wingMat2));
    wings.push(em);
    wingAnims.push({ geo: edgeW.geo, baseY: edgeW.baseY, uvs: edgeW.uvs, side: s });
  }

  // 脚間テールウィング
  const tailW = buildSubdividedWing(
    V(-0.37, 0.0, -1.15),
    V(-0.15, 0.0, -0.3),
    V(0.15, 0.0, -0.3),
    V(0.37, 0.0, -1.15),
    10,
    8,
    0.05,
    3
  );
  const tm = addMesh(new THREE.Mesh(tailW.geo, wingMat2));
  wings.push(tm);
  wingAnims.push({ geo: tailW.geo, baseY: tailW.baseY, uvs: tailW.uvs, side: 0 });

  /** 飛行速度に応じた翼膜のリアルなフラッター（後縁の波打ち） */
  function update(time: number, speed: number) {
    const amp = 0.016 * Math.min(1.2, speed / 55);
    for (const w of wingAnims) {
      const pos = w.geo.getAttribute('position') as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      for (let i = 0; i < w.baseY.length; i++) {
        const u = w.uvs[i * 2];
        const v = w.uvs[i * 2 + 1];
        // 後縁(v→1)ほど大きく波打つ
        const wave = Math.sin(time * 26 - v * 9 + u * 5 + w.side) * amp * v * v;
        arr[i * 3 + 1] = w.baseY[i] + wave;
      }
      pos.needsUpdate = true;
    }
  }

  root.scale.setScalar(1.35);
  return { root, head, arms, wings, update };
}
