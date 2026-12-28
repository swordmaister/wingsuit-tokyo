import * as THREE from 'three';

export class SpeedLines {
  mesh: THREE.InstancedMesh;
  private N = 320;
  private pos: THREE.Vector3[] = [];
  private len: number[] = [];
  private mat: THREE.MeshBasicMaterial;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private s = new THREE.Vector3();
  private tmp = new THREE.Vector3();
  private basisY = new THREE.Vector3(0, 0, 1);
  constructor() {
    this.mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false, fog: false });
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), this.mat, this.N);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
    for (let i = 0; i < this.N; i++) { this.pos.push(new THREE.Vector3(0, -9999, 0)); this.len.push(1); }
    this.initialized = false;
  }
  private initialized: boolean;
  private spawn(i: number, c: THREE.Vector3, f: THREE.Vector3, r: THREE.Vector3, u: THREE.Vector3, ahead: number) {
    const a = Math.random() * Math.PI * 2, rad = 3.5 + Math.pow(Math.random(), 0.7) * 26;
    this.pos[i].copy(c).addScaledVector(f, ahead).addScaledVector(r, Math.cos(a) * rad).addScaledVector(u, Math.sin(a) * rad);
    this.len[i] = 0.6 + Math.random() * 1.2;
  }
  /** c: 機体位置, f/r/u: 前方・右・上, speed: m/s */
  update(c: THREE.Vector3, f: THREE.Vector3, speed: number, visible: boolean) {
    this.mesh.visible = visible;
    if (!visible) return;
    const r = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize();
    const u = new THREE.Vector3().crossVectors(r, f).normalize();
    if (!this.initialized) { for (let i = 0; i < this.N; i++) this.spawn(i, c, f, r, u, -40 + Math.random() * 160); this.initialized = true; }
    const k = THREE.MathUtils.smoothstep(speed, 15, 90);
    this.mat.opacity = 0.08 + 0.45 * k;
    this.q.setFromUnitVectors(this.basisY, f);
    for (let i = 0; i < this.N; i++) {
      const p = this.pos[i];
      const d = this.tmp.subVectors(p, c).dot(f);
      if (d < -40 || d > 170) this.spawn(i, c, f, r, u, 100 + Math.random() * 60);
      const L = (2 + speed * 0.35) * this.len[i] * (0.4 + k);
      this.s.set(0.05 + 0.03 * k, 0.05 + 0.03 * k, L);
      this.m.compose(p, this.q, this.s);
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  reset() { this.initialized = false; }
}
