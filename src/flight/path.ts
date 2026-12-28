import * as THREE from 'three';
import { PATH_POINTS, FLIGHT_SECONDS } from '../config';

export interface FlightState {
  p: number; u: number;
  pos: THREE.Vector3;
  fwd: THREE.Vector3;
  right: THREE.Vector3;
  roll: number;       // rad（+で右ロール）
  speed: number;      // m/s（倍率込みは呼び出し側）
}

export class FlightPath {
  curve: THREE.CatmullRomCurve3;
  length: number;
  private table: Float32Array; // p -> u
  private N = 600;
  /** 各制御点のおおよその u */
  ctrlU: number[] = [];

  constructor() {
    const pts = PATH_POINTS.map(a => new THREE.Vector3(...a));
    this.curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    this.curve.arcLengthDivisions = 2000;
    this.length = this.curve.getLength();
    // 速度プロファイル：発進加速 → ダイブでピーク → 巡航
    const w = (p: number) => (1 - Math.exp(-p / 0.05)) * (1 + 0.35 * Math.exp(-(((p - 0.14) / 0.1) ** 2))) * (1 - 0.15 * p);
    this.table = new Float32Array(this.N + 1);
    let acc = 0;
    const cum: number[] = [0];
    for (let i = 1; i <= this.N; i++) { acc += w((i - 0.5) / this.N); cum.push(acc); }
    for (let i = 0; i <= this.N; i++) this.table[i] = cum[i] / acc;
    let tot = 0; const cd: number[] = [0];
    for (let i = 1; i < pts.length; i++) { tot += pts[i].distanceTo(pts[i - 1]); cd.push(tot); }
    this.ctrlU = cd.map(d => d / tot);
  }

  uOfP(p: number) {
    const x = THREE.MathUtils.clamp(p, 0, 1) * this.N;
    const i = Math.min(this.N - 1, Math.floor(x));
    return THREE.MathUtils.lerp(this.table[i], this.table[i + 1], x - i);
  }
  dudp(p: number) {
    const x = THREE.MathUtils.clamp(p, 0, 1) * this.N;
    const i = Math.min(this.N - 1, Math.max(0, Math.floor(x)));
    return (this.table[i + 1] - this.table[i]) * this.N;
  }

  private heading(u: number) {
    const t = this.curve.getTangentAt(THREE.MathUtils.clamp(u, 0, 1));
    return Math.atan2(t.x, t.z);
  }

  sample(p: number, out: FlightState): FlightState {
    const u = this.uOfP(p);
    out.p = p; out.u = u;
    this.curve.getPointAt(u, out.pos);
    this.curve.getTangentAt(u, out.fwd).normalize();
    out.right.crossVectors(out.fwd, new THREE.Vector3(0, 1, 0)).normalize();
    out.speed = this.length * this.dudp(p) / FLIGHT_SECONDS;
    // 曲率→ロール（複数点平均で滑らかに）
    const d = 28 / this.length;
    let dh = 0;
    for (const k of [0.6, 1, 1.6]) {
      let a = this.heading(u + d * k) - this.heading(u - d * k);
      while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI;
      dh += a / (2 * d * k * this.length);
    }
    dh /= 3;
    const a = out.speed * out.speed * dh; // 横加速度（左旋回で+）
    out.roll = -THREE.MathUtils.degToRad(55) * Math.tanh(a / 40);
    return out;
  }
}

export const newState = (): FlightState => ({
  p: 0, u: 0, pos: new THREE.Vector3(), fwd: new THREE.Vector3(0, 0, 1),
  right: new THREE.Vector3(-1, 0, 0), roll: 0, speed: 0,
});
