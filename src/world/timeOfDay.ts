import * as THREE from 'three';
import type { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

export type TodMode = 'day' | 'sunset' | 'night';

interface Preset {
  top: number; horizon: number; bottom: number; fog: number; fogNear: number; fogFar: number;
  sunCol: number; sunInt: number; sunDir: [number, number, number]; sunDisc: number; skyGlow: number;
  hemiSky: number; hemiGround: number; hemiInt: number;
  windows: number; lamps: number; towerGlow: number;
  cloud: number; cloudEm: number; river: number; riverGlow: number; ground: number; exposure: number;
  envInt: number; bloomStrength: number; bloomThreshold: number;
}

const P: Record<TodMode, Preset> = {
  day: {
    top: 0x1c74e6, horizon: 0xbfe2ff, bottom: 0xd6e6f2, fog: 0xbcdcf6, fogNear: 400, fogFar: 4800,
    sunCol: 0xfff4e0, sunInt: 3.1, sunDir: [0.35, 0.7, -0.45], sunDisc: 0.9, skyGlow: 0.8,
    hemiSky: 0xcfe8ff, hemiGround: 0x8a8f7a, hemiInt: 1.05,
    windows: 0, lamps: 0, towerGlow: 0, cloud: 0xffffff, cloudEm: 0.28, river: 0x0e5a94, riverGlow: 0, ground: 0xffffff, exposure: 0.95,
    envInt: 0.85, bloomStrength: 0.2, bloomThreshold: 0.94,
  },
  sunset: {
    top: 0x2c4fa3, horizon: 0xffa25a, bottom: 0xc46a4a, fog: 0xf0a878, fogNear: 250, fogFar: 4200,
    sunCol: 0xffa850, sunInt: 3.3, sunDir: [-0.75, 0.2, 0.62], sunDisc: 1.0, skyGlow: 1.6,
    hemiSky: 0xffb48a, hemiGround: 0x6a4a50, hemiInt: 0.85,
    windows: 0.3, lamps: 0.7, towerGlow: 0.6, cloud: 0xffb08a, cloudEm: 0.38, river: 0x8a3c3c, riverGlow: 0.35, ground: 0xe8c0a8, exposure: 0.95,
    envInt: 0.95, bloomStrength: 0.34, bloomThreshold: 0.84,
  },
  night: {
    top: 0x0d1b52, horizon: 0xd9788f, bottom: 0x2a2250, fog: 0x4a4a86, fogNear: 200, fogFar: 3800,
    sunCol: 0x9ab4ff, sunInt: 0.55, sunDir: [0.3, 0.55, -0.4], sunDisc: 0.0, skyGlow: 0.3,
    hemiSky: 0x5a6cc0, hemiGround: 0x2a2a4a, hemiInt: 0.65,
    windows: 2.3, lamps: 3.8, towerGlow: 1.5, cloud: 0x6a6aa8, cloudEm: 0.2, river: 0x0b2450, riverGlow: 1, ground: 0x6a6a90, exposure: 1.05,
    envInt: 0.55, bloomStrength: 0.48, bloomThreshold: 0.72,
  },
};

const colorKeys = ['top', 'horizon', 'bottom', 'fog', 'sunCol', 'hemiSky', 'hemiGround', 'cloud', 'river', 'ground'] as const;
const numKeys = [
  'fogNear', 'fogFar', 'sunInt', 'sunDisc', 'skyGlow', 'hemiInt',
  'windows', 'lamps', 'towerGlow', 'cloudEm', 'riverGlow', 'exposure',
  'envInt', 'bloomStrength', 'bloomThreshold',
] as const;

export interface TodTargets {
  scene: THREE.Scene; renderer: THREE.WebGLRenderer;
  skyObj: THREE.Object3D; skyMat: THREE.ShaderMaterial; sunSprite: THREE.Sprite;
  sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight;
  cityMat: THREE.MeshStandardMaterial; lampMat: THREE.MeshStandardMaterial;
  towerMats: THREE.MeshStandardMaterial[]; cloudMat: THREE.MeshStandardMaterial;
  riverMat: THREE.ShaderMaterial; groundMat: THREE.MeshStandardMaterial;
  bloomPass?: UnrealBloomPass;
}

/** 空シェーダーから PMREM 環境マップ（IBL）を焼き出す */
function bakeSkyEnvMap(renderer: THREE.WebGLRenderer, preset: Preset): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new THREE.Scene();
  const sunDir = new THREE.Vector3(...preset.sunDir).normalize();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      top: { value: new THREE.Color(preset.top) },
      horizon: { value: new THREE.Color(preset.horizon) },
      bottom: { value: new THREE.Color(preset.bottom) },
      sunDir: { value: sunDir },
      sunCol: { value: new THREE.Color(preset.sunCol) },
      glow: { value: preset.skyGlow },
    },
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform vec3 top,horizon,bottom,sunCol,sunDir; uniform float glow; varying vec3 vD;
      void main(){ vec3 d = normalize(vD); float h = d.y;
        vec3 c = h>0. ? mix(horizon, top, pow(clamp(h,0.,1.),0.55)) : mix(horizon, bottom, clamp(-h*3.,0.,1.));
        float s = max(dot(d, normalize(sunDir)),0.);
        c += sunCol*(pow(s,8.)*0.4 + pow(s,64.)*1.8)*glow;
        gl_FragColor = vec4(c,1.);
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), mat);
  envScene.add(dome);
  const rt = pmrem.fromScene(envScene, 0.04);
  mat.dispose();
  dome.geometry.dispose();
  pmrem.dispose();
  return rt.texture;
}

export class TimeOfDay {
  mode: TodMode = 'day';
  private cur: Record<string, any> = {};
  private from: Record<string, any> = {};
  private to: Preset = P.day;
  private t = 1;
  private envMaps: Partial<Record<TodMode, THREE.Texture>> = {};

  constructor(private T: TodTargets) {
    for (const k of colorKeys) this.cur[k] = new THREE.Color(P.day[k]);
    for (const k of numKeys) this.cur[k] = P.day[k];
    this.cur.sunDir = new THREE.Vector3(...P.day.sunDir).normalize();
    this.applyEnv('day');
    this.apply();
  }

  private applyEnv(mode: TodMode) {
    if (!this.envMaps[mode]) {
      this.envMaps[mode] = bakeSkyEnvMap(this.T.renderer, P[mode]);
    }
    this.T.scene.environment = this.envMaps[mode]!;
  }

  set(mode: TodMode, instant = false) {
    this.mode = mode; this.to = P[mode];
    this.from = {};
    for (const k of colorKeys) this.from[k] = this.cur[k].clone();
    for (const k of numKeys) this.from[k] = this.cur[k];
    this.from.sunDir = this.cur.sunDir.clone();
    this.t = instant ? 1 : 0;
    this.applyEnv(mode);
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
  /** カメラ位置に空・太陽を追従させ、シャドウカメラもプレイヤー付近へ追従 */
  follow(cam: THREE.Camera, time: number, focusPos?: THREE.Vector3) {
    const T = this.T;
    T.skyObj.position.copy(cam.position);
    T.sunSprite.position.copy(cam.position).addScaledVector(this.cur.sunDir, 3500);
    (T.riverMat.uniforms.uTime as any).value = time;
    if (focusPos) {
      T.sun.target.position.copy(focusPos);
      T.sun.position.copy(focusPos).addScaledVector(this.cur.sunDir, 380);
      T.sun.target.updateMatrixWorld();
    }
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
    T.scene.environmentIntensity = c.envInt;
    if (T.bloomPass) {
      T.bloomPass.strength = c.bloomStrength;
      T.bloomPass.threshold = c.bloomThreshold;
    }
  }
}
