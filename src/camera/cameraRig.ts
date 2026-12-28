import * as THREE from 'three';
import { FlightState, FlightPath } from '../flight/path';
import { TOWER_POS } from '../config';

export type CamMode = 'third' | 'fpv' | 'cine';

export class CameraRig {
  mode: CamMode = 'third';
  private fwdS = new THREE.Vector3(0, 0, 1);
  private rollS = 0;
  private fovS = 65;
  private snapNext = true;
  private up = new THREE.Vector3(0, 1, 0);
  private look = new THREE.Vector3();
  private tmp = new THREE.Vector3();
  private tmp2 = new THREE.Vector3();
  private bodyQ = new THREE.Quaternion();
  private dummy = new THREE.Object3D();
  shot = '';
  constructor(public camera: THREE.PerspectiveCamera, private path: FlightPath) {}
  snap() { this.snapNext = true; }

  /** FPV時は頭を隠す必要があるか */
  get hideHead() { return this.mode === 'fpv'; }

  update(st: FlightState, dt: number, time: number, speedMult: number) {
    const cam = this.camera;
    const spd = st.speed * speedMult;
    const k = this.snapNext ? 1 : 1 - Math.exp(-6 * dt);
    this.fwdS.lerp(st.fwd, this.snapNext ? 1 : 1 - Math.exp(-5 * dt)).normalize();
    this.rollS += (st.roll - this.rollS) * (this.snapNext ? 1 : 1 - Math.exp(-6 * dt));
    let fovTarget = 65 + 25 * THREE.MathUtils.smoothstep(spd, 25, 105);
    let camRoll = 0;

    // 機体の姿勢（ロール込み）
    this.dummy.position.copy(st.pos);
    this.tmp.copy(st.pos).add(st.fwd);
    this.dummy.lookAt(this.tmp);
    this.dummy.rotateZ(this.rollS);
    this.bodyQ.copy(this.dummy.quaternion);

    let mode = this.mode;
    let shot = 'third';
    if (mode === 'cine') shot = this.cineShot(st.u);
    this.shot = shot;

    const pos = cam.position;
    if (shot === 'third' || shot === 'back' || shot === 'backLow') {
      const dist = shot === 'backLow' ? 7.5 : 9.5, h = shot === 'backLow' ? 1.6 : 3.2, side = shot === 'backLow' ? 1.5 : 2.6;
      const r = this.tmp2.crossVectors(this.fwdS, this.up).normalize();
      pos.copy(st.pos).addScaledVector(this.fwdS, -dist).addScaledVector(this.up, h).addScaledVector(r, side);
      this.look.copy(st.pos).addScaledVector(this.fwdS, 9);
      camRoll = this.rollS * 0.55;
      // スカイツリー内部に入らないよう展望台の上へ退避
      if (Math.hypot(pos.x, pos.z) < 30 && pos.y < 470 && pos.y > 330) pos.y = Math.max(pos.y, 462);
    } else if (shot === 'fpv') {
      this.tmp.set(0, 0.32, 1.1).multiplyScalar(1.35).applyQuaternion(this.bodyQ);
      pos.copy(st.pos).add(this.tmp);
      const sh = 0.012 * Math.min(1, spd / 80);
      pos.x += Math.sin(time * 37) * sh; pos.y += Math.sin(time * 29 + 1) * sh;
      this.tmp.set(0, -0.2, 1).applyQuaternion(this.bodyQ);
      this.look.copy(pos).add(this.tmp);
      camRoll = this.rollS;
      fovTarget += 10;
    } else if (shot === 'side') {
      const sgn = Math.sin(st.u * 40) > 0 ? 1 : -1;
      const r = this.tmp2.crossVectors(st.fwd, this.up).normalize();
      pos.copy(st.pos).addScaledVector(r, 15 * sgn).addScaledVector(this.up, 2.5).addScaledVector(st.fwd, -4);
      this.look.copy(st.pos).addScaledVector(st.fwd, 2);
      fovTarget -= 8;
    } else if (shot === 'front') {
      const ahead = Math.min(1, st.u + 55 / this.path.length);
      this.path.curve.getPointAt(ahead, pos);
      pos.y = Math.max(7, pos.y - 26);
      this.look.copy(st.pos);
      fovTarget += 4;
    } else if (shot === 'tower') {
      pos.set(TOWER_POS.x + 70, 48, TOWER_POS.z - 36);
      this.look.copy(st.pos);
      fovTarget = 62 - 0;
    } else if (shot === 'launch') {
      pos.set(-95, 330, -150);
      this.look.copy(st.pos).lerp(this.tmp.set(0, 400, 0), 0.25);
      fovTarget = 58;
    } else { // aerial
      pos.set(70, 420, 1180);
      this.look.copy(st.pos);
      fovTarget = 48;
    }

    // 上方向をロールさせる
    this.tmp.subVectors(this.look, pos).normalize();
    cam.up.copy(this.up).applyAxisAngle(this.tmp, -camRoll * -1);
    cam.lookAt(this.look);
    if (shot === 'fpv') { cam.up.set(0, 1, 0).applyQuaternion(this.bodyQ); cam.lookAt(this.look); }

    this.fovS += (fovTarget - this.fovS) * (this.snapNext || shot !== this.lastShot ? 1 : 1 - Math.exp(-4 * dt));
    this.lastShot = shot;
    if (Math.abs(cam.fov - this.fovS) > 0.01) { cam.fov = this.fovS; cam.updateProjectionMatrix(); }
    this.snapNext = false;
    void k;
  }
  private lastShot = '';

  private cineShot(u: number): string {
    const c = this.path.ctrlU;
    if (u < c[2] * 0.7) return 'launch';
    if (u < c[2]) return 'back';
    if (u < c[4]) return 'side';
    if (u < c[7]) return 'front';
    if (u < c[10]) return 'backLow';
    if (u < c[12]) return 'front';
    if (u < c[15]) return 'backLow';
    if (u < c[19]) return 'tower';
    return 'aerial';
  }
}
