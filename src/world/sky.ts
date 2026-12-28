import * as THREE from 'three';
import { canvasTex } from './helpers';

export function buildSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, bottom: { value: new THREE.Color() },
      sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, glow: { value: 0 },
    },
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform vec3 top,horizon,bottom,sunCol,sunDir; uniform float glow; varying vec3 vD;
      void main(){ vec3 d = normalize(vD); float h = d.y;
        vec3 c = h>0. ? mix(horizon, top, pow(clamp(h,0.,1.),0.55)) : mix(horizon, bottom, clamp(-h*4.,0.,1.));
        float s = max(dot(d, normalize(sunDir)),0.);
        c += sunCol*(pow(s,6.)*0.25 + pow(s,40.)*0.35)*glow;
        gl_FragColor = vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(6000, 32, 16), mat);
  dome.renderOrder = -2; dome.frustumCulled = false;
  const tex = canvasTex(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.12, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  });
  const sunMat = new THREE.SpriteMaterial({ map: tex, color: 0xffffff, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
  const sun = new THREE.Sprite(sunMat); sun.scale.set(700, 700, 1); sun.renderOrder = -1;
  return { dome, mat, sun };
}

export function buildGround() {
  const tex = canvasTex(512, 512, (c) => {
    c.fillStyle = '#7d8590'; c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(${90 + Math.random() * 40},${110 + Math.random() * 40},${90},.25)`; c.fillRect(Math.random() * 512, Math.random() * 512, 40 + Math.random() * 80, 30 + Math.random() * 60); }
    c.fillStyle = '#4a4f57';
    for (const p of [0, 256]) { c.fillRect(p - 6, 0, 12, 512); c.fillRect(0, p - 6, 512, 12); }
    c.fillStyle = '#d8d8c8'; for (let i = 0; i < 512; i += 32) { c.fillRect(250, i, 12, 14); c.fillRect(i, 250, 14, 12); }
  });
  tex.repeat.set(70, 70);
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), mat);
  mesh.rotation.x = -Math.PI / 2; mesh.position.set(0, 0, 900);
  return { mesh, mat };
}
