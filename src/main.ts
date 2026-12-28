import './style.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { FlightPath, newState } from './flight/path';
import { FLIGHT_SECONDS } from './config';
import { buildSkytree } from './world/skytree';
import { buildTokyoTower } from './world/tokyotower';
import { buildRiver } from './world/river';
import { buildCity } from './world/city';
import { buildClouds } from './world/clouds';
import { buildSky, buildGround } from './world/sky';
import { TimeOfDay, TodMode } from './world/timeOfDay';
import { buildWingsuit } from './flight/wingsuit';
import { SpeedLines } from './flight/speedlines';
import { CameraRig, CamMode } from './camera/cameraRig';
import { Recorder } from './record/recorder';

const $ = <T extends HTMLElement>(s: string) => document.querySelector(s) as T;
const canvas = $<HTMLCanvasElement>('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xbcdcf6, 400, 4800);
const camera = new THREE.PerspectiveCamera(65, 1, 0.3, 9000);
scene.add(camera);

// --- Post-processing (HDR Render + UnrealBloom + ToneMapping Output) ---
const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, camera);
const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.25, 0.55, 0.9);
const outputPass = new OutputPass();
composer.addPass(renderPass);
composer.addPass(bloomPass);
composer.addPass(outputPass);

// --- World ---
const path = new FlightPath();
const sky = buildSky(); const skyHolder = new THREE.Group(); skyHolder.add(sky.dome); scene.add(skyHolder, sky.sun);
const ground = buildGround(); scene.add(ground.mesh);
const skytree = buildSkytree(); scene.add(skytree.group);
const tower = buildTokyoTower(); scene.add(tower.group);
const river = buildRiver(); scene.add(river.group);
const city = buildCity(path); scene.add(city.group);
const clouds = buildClouds(path); scene.add(clouds.mesh);
const hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 20;
sun.shadow.camera.far = 900;
const sd = 220;
sun.shadow.camera.left = -sd;
sun.shadow.camera.right = sd;
sun.shadow.camera.top = sd;
sun.shadow.camera.bottom = -sd;
sun.shadow.bias = -0.0005;
scene.add(sun, sun.target);

const tod = new TimeOfDay({
  scene, renderer, skyObj: skyHolder, skyMat: sky.mat, sunSprite: sky.sun, sun, hemi,
  cityMat: city.buildingMat, lampMat: city.lampMat,
  towerMats: [skytree.mats.white, skytree.mats.glass, tower.mats.red, tower.mats.wht, tower.mats.glass],
  cloudMat: clouds.mat, riverMat: river.mat, groundMat: ground.mat,
  bloomPass,
});

// --- Wingsuit / effects ---
const suit = buildWingsuit(); scene.add(suit.root);
const lines = new SpeedLines(); scene.add(lines.mesh);
const rig = new CameraRig(camera, path);

// --- State ---
const st = newState();
let p = 0, playing = true, mult = 1, time = 0;
let hudHidden = false;
const recorder = new Recorder();
type FR = 'idle' | 'running' | 'tail';
let flightRec: FR = 'idle', tailT = 0;

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  bloomPass.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize); resize();

// --- UI ---
const hud = $('#hud'), toast = $('#toast'), seek = $<HTMLInputElement>('#seek');
let toastTimer = 0;
function showToast(msg: string, ms = 3500) {
  toast.textContent = msg; toast.hidden = false;
  clearTimeout(toastTimer); toastTimer = window.setTimeout(() => (toast.hidden = true), ms);
}
function group(attr: string, cb: (v: string) => void) {
  const btns = document.querySelectorAll<HTMLButtonElement>(`[data-${attr}]`);
  btns.forEach(b => b.addEventListener('click', () => {
    btns.forEach(x => x.classList.toggle('on', x === b)); cb(b.dataset[attr]!);
  }));
  return (v: string) => btns.forEach(x => x.classList.toggle('on', x.dataset[attr] === v));
}
group('cam', v => { rig.mode = v as CamMode; rig.snap(); });
group('tod', v => tod.set(v as TodMode));
const setSpeedUI = group('speed', v => (mult = parseFloat(v)));
const playBtn = $('#btn-play');
const setPlaying = (v: boolean) => { playing = v; playBtn.textContent = v ? '⏸' : '▶'; };
playBtn.addEventListener('click', () => { if (p >= 1) restart(); else setPlaying(!playing); });
function restart() { p = 0; rig.snap(); lines.reset(); setPlaying(true); }
$('#btn-restart').addEventListener('click', restart);
seek.addEventListener('input', () => { p = seek.valueAsNumber / 1000; rig.snap(); lines.reset(); });
function setHud(visible: boolean, allowRestore = true) {
  hud.classList.toggle('hidden', !visible);
  $('#hud-restore').hidden = visible || !allowRestore;
}
$('#btn-hud').addEventListener('click', () => { hudHidden = true; setHud(false); });
$('#hud-restore').addEventListener('click', () => { hudHidden = false; setHud(true); });

// 手動録画
const recBtn = $('#btn-rec'), recInd = $('#rec-ind');
async function stopAndSave(): Promise<string | null> {
  try {
    const { blob, ext } = await recorder.stop();
    const name = Recorder.download(blob, ext);
    showToast(`保存しました: ${name} (${(blob.size / 1e6).toFixed(1)}MB)`, 5000);
    return name;
  } catch (e) { showToast('録画の保存に失敗: ' + (e as Error).message); return null; }
  finally { updateRecUI(); }
}
function updateRecUI() {
  const on = recorder.active;
  recBtn.textContent = on ? '■ 録画停止' : '● 録画開始';
  recBtn.classList.toggle('live', on);
  recInd.hidden = !on;
  $<HTMLButtonElement>('#btn-flightrec').disabled = on && flightRec === 'idle';
}
recBtn.addEventListener('click', async () => {
  if (flightRec !== 'idle') return;
  if (recorder.active) { await stopAndSave(); return; }
  try { recorder.start(canvas); showToast('録画開始: ' + recorder.mimeLabel); } catch (e) { showToast((e as Error).message, 5000); }
  updateRecUI();
});

// フライト録画（ワンクリック）
async function startFlightRecording() {
  if (flightRec !== 'idle' || recorder.active) return;
  try {
    mult = 1; setSpeedUI('1');
    restart(); setPlaying(false);
    setHud(false, false);
    // 描画を1〜2フレーム確定させてから録画開始
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    recorder.start(canvas);
    flightRec = 'running';
    setPlaying(true);
    updateRecUI();
  } catch (e) {
    flightRec = 'idle'; setHud(!hudHidden); if (hudHidden) $('#hud-restore').hidden = false;
    showToast((e as Error).message, 5000); updateRecUI();
  }
}
async function finishFlightRecording(save = true) {
  flightRec = 'idle';
  try { if (recorder.active) { if (save) await stopAndSave(); else { await recorder.stop(); } } }
  finally { setHud(!hudHidden); if (hudHidden) $('#hud-restore').hidden = false; updateRecUI(); }
}
$('#btn-flightrec').addEventListener('click', startFlightRecording);
const cancel = () => { if (flightRec !== 'idle') finishFlightRecording(true); };
window.addEventListener('keydown', e => { if (e.key === 'Escape') cancel(); });
canvas.addEventListener('dblclick', cancel);

// 開発用フック（検証用）
(window as any).__app = { renderer, scene, camera, startFlightRecording, get p() { return p; }, set p(v: number) { p = v; rig.snap(); }, rig, tod };

// --- Loop ---
tod.set('day', true);
const clock = new THREE.Clock();
const q = new THREE.Quaternion();
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 1 / 20);
  time += dt;
  if (playing) {
    p += (dt * mult) / FLIGHT_SECONDS;
    if (p >= 1) {
      p = 1;
      if (flightRec === 'running') { flightRec = 'tail'; tailT = 0.6; }
      setPlaying(false);
    }
  }
  if (flightRec === 'tail') { tailT -= dt; if (tailT <= 0) finishFlightRecording(true); }

  path.sample(p, st);
  suit.root.position.copy(st.pos);
  suit.root.lookAt(st.pos.clone().add(st.fwd));
  suit.root.rotateZ(st.roll);
  // 翼のはためき（全体ロール＋細分化翼膜の頂点フラッター）
  const flutter = Math.sin(time * 24) * 0.01 * Math.min(1, st.speed / 60);
  suit.root.rotateZ(flutter);
  suit.update(time, st.speed * mult);
  suit.head.visible = !rig.hideHead;

  rig.update(st, dt, time, mult);
  tod.update(dt);
  tod.follow(camera, time, st.pos);
  lines.update(st.pos, st.fwd, st.speed * mult, playing || true);
  composer.render();

  if (!hud.classList.contains('hidden')) {
    seek.value = String(Math.round(p * 1000));
    $('#time').textContent = (p * FLIGHT_SECONDS).toFixed(1) + 's';
    $('#rd-speed').textContent = String(Math.round(st.speed * mult * 3.6));
    $('#rd-alt').textContent = String(Math.round(st.pos.y));
    if (recorder.active) { const s = Math.floor(recorder.elapsed); $('#rec-time').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
  }
}
frame();
void q;
