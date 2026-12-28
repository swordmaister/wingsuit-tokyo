import * as THREE from 'three';

export type TodMode = 'day' | 'sunset' | 'night';

interface Preset {
  top: number; horizon: number; bottom: number; fog: number; fogNear: number; fogFar: number;
  sunCol: number; sunInt: number; sunDir: [number, number, number]; sunDisc: number; skyGlow: number;
  hemiSky: number; hemiGround: number; hemiInt: number;
  windows: number; lamps: number; towerGlow: number;
  cloud: number; cloudEm: number; river: number; riverGlow: number; ground: number; exposure: number;
}

const P: Record<TodMode, Preset> = {
  day: {
    top: 0x1c74e6, horizon: 0xbfe2ff, bottom: 0xd6e6f2, fog: 0xbcdcf6, fogNear: 400, fogFar: 4800,
    sunCol: 0xfff4e0, sunInt: 3.0, sunDir: [0.35, 0.7, -0.45], sunDisc: 0.9, skyGlow: 0.8,
    hemiSky: 0xcfe8ff, hemiGround: 0x8a8f7a, hemiInt: 1.15,
    windows: 0, lamps: 0, towerGlow: 0, cloud: 0xffffff, cloudEm: 0.35, river: 0x0e5a94, riverGlow: 0, ground: 0xffffff, exposure: 0.95,
  },
  sunset: {
    top: 0x2c4fa3, horizon: 0xffa25a, bottom: 0xc46a4a, fog: 0xf0a878, fogNear: 250, fogFar: 4200,
    sunCol: 0xffa850, sunInt: 3.2, sunDir: [-0.75, 0.2, 0.62], sunDisc: 1.0, skyGlow: 1.6,
    hemiSky: 0xffb48a, hemiGround: 0x6a4a50, hemiInt: 0.95,
    windows: 0.25, lamps: 0.6, towerGlow: 0.5, cloud: 0xffb08a, cloudEm: 0.45, river: 0x8a3c3c, riverGlow: 0.35, ground: 0xe8c0a8, exposure: 0.95,
  },
  night: {
    top: 0x0d1b52, horizon: 0xd9788f, bottom: 0x2a2250, fog: 0x4a4a86, fogNear: 200, fogFar: 3800,
    sunCol: 0x9ab4ff, sunInt: 0.55, sunDir: [0.3, 0.55, -0.4], sunDisc: 0.0, skyGlow: 0.3,
    hemiSky: 0x5a6cc0, hemiGround: 0x2a2a4a, hemiInt: 0.75,
    windows: 2.4, lamps: 4, towerGlow: 1.6, cloud: 0x6a6aa8, cloudEm: 0.25, river: 0x0b2450, riverGlow: 1, ground: 0x6a6a90, exposure: 1.05,
  },
};

const colorKeys = ['top', 'horizon', 'bottom', 'fog', 'sunCol', 'hemiSky', 'hemiGround', 'cloud', 'river', 'ground'] as const;
const numKeys = ['fogNear', 'fogFar', 'sunInt', 'sunDisc', 'skyGlow', 'hemiInt', 'windows', 'lamps', 'towerGlow', 'cloudEm', 'riverGlow', 'exposure'] as const;

export interface TodTargets {
  scene: THREE.Scene; renderer: THREE.WebGLRenderer;
  skyObj: THREE.Object3D; skyMat: THREE.ShaderMaterial; sunSprite: THREE.Sprite;
  sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight;
  cityMat: THREE.MeshStandardMaterial; lampMat: THREE.MeshStandardMaterial;
  towerMats: THREE.MeshStandardMaterial[]; cloudMat: THREE.MeshStandardMaterial;
  riverMat: THREE.ShaderMaterial; groundMat: THREE.MeshStandardMaterial;
}

export class TimeOfDay {
  mode: TodMode = 'day';
  private cur: Record<string, any> = {};
  private from: Record<string, any> = {};
  private to: Preset = P.day;
  private t = 1;
  private sunDir = new THREE.Vector3();
  constructor(private T: TodTargets) {
    for (const k of colorKeys) this.cur[k] = new THREE.Color(P.day[k]);
    for (const k of numKeys) this.cur[k] = P.day[k];
    this.cur.sunDir = new THREE.Vector3(...P.day.sunDir);
    this.apply();
  }
  set(mode: TodMode, instant = false) {
    this.mode = mode; this.to = P[mode];
    this.from = {};
    for (const k of colorKeys) this.from[k] = this.cur[k].clone();
    for (const k of numKeys) this.from[k] = this.cur[k];
    this.from.sunDir = this.cur.sunDir.clone();
    this.t = instant ? 1 : 0;
    if (instant) this.step(0);
  }
  update(dt: number) { if (this.t < 1) this.step(dt); }
  private step(dt: number) {
    this.t = Math.min(1, this.t + dt / 1.4);
    const e = this.t * this.t * (3 - 2 * this.t);
    for (const k of colorKeys) this.cur[k].copy(this.from[k]).lerp(new THREE.Color(this.to[k]), e);
    for (const k of numKeys) this.cur[k] = THREE.MathUtils.lerp(this.from[k], this.to[k], e);
    this.cur.sunDir.copy(this.from.sunDir).lerp(new THREE.Vector3(...this.to.sunDir), e).normalize();
    this.apply();
  }
  /** カメラ位置に空・太陽を追従させる */
  follow(cam: THREE.Camera, time: number) {
    const T = this.T;
    T.skyObj.position.copy(cam.position);
    T.sunSprite.position.copy(cam.position).addScaledVector(this.cur.sunDir, 3500);
    (T.riverMat.uniforms.uTime as any).value = time;
  }
  private apply() {
    const c = this.cur, T = this.T;
    const u = T.skyMat.uniforms;
    u.top.value.copy(c.top); u.horizon.value.copy(c.horizon); u.bottom.value.copy(c.bottom);
    u.sunDir.value.copy(c.sunDir); u.sunCol.value.copy(c.sunCol); u.glow.value = c.skyGlow;
    const fog = T.scene.fog as THREE.Fog; fog.color.copy(c.fog); fog.near = c.fogNear; fog.far = c.fogFar;
    T.sun.color.copy(c.sunCol); T.sun.intensity = c.sunInt; T.sun.position.copy(c.sunDir).multiplyScalar(1000);
    T.hemi.color.copy(c.hemiSky); T.hemi.groundColor.copy(c.hemiGround); T.hemi.intensity = c.hemiInt;
    T.sunSprite.material.opacity = c.sunDisc; T.sunSprite.material.color.copy(c.sunCol);
    T.cityMat.emissiveIntensity = c.windows; T.lampMat.emissiveIntensity = c.lamps;
    for (const m of T.towerMats) m.emissiveIntensity = c.towerGlow;
    T.cloudMat.color.copy(c.cloud); T.cloudMat.emissive.copy(c.cloud); T.cloudMat.emissiveIntensity = c.cloudEm;
    const r = T.riverMat.uniforms;
    r.uDeep.value.copy(c.river); r.uSky.value.copy(c.horizon); r.uSunDir.value.copy(c.sunDir); r.uSunCol.value.copy(c.sunCol); r.uGlow.value = c.riverGlow;
    T.groundMat.color.copy(c.ground);
    T.renderer.toneMappingExposure = c.exposure;
  }
}
