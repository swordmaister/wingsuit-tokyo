import * as THREE from 'three';
import { riverZ, RIVER_HALF_WIDTH, BRIDGE_X } from '../config';
import { beams, boxes, Seg } from './helpers';

export function buildRiver() {
  const g = new THREE.Group();
  const N = 200, X0 = -1000, X1 = 1000;
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= N; i++) {
    const x = X0 + ((X1 - X0) * i) / N, z = riverZ(x);
    pos.push(x, 0.5, z - RIVER_HALF_WIDTH, x, 0.5, z + RIVER_HALF_WIDTH);
    if (i < N) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 }, uDeep: { value: new THREE.Color(0x0e4a7a) }, uSky: { value: new THREE.Color(0xbfe3ff) },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(0xffffff) }, uGlow: { value: 0 },
    }]),
    vertexShader: `varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){ vec4 wp = modelMatrix*vec4(position,1.); vW = wp.xyz; vec4 mvPosition = viewMatrix*wp; gl_Position = projectionMatrix*mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform vec3 uDeep,uSky,uSunDir,uSunCol; uniform float uTime,uGlow; varying vec3 vW;
      #include <fog_pars_fragment>
      void main(){
        vec3 V = normalize(cameraPosition - vW);
        vec2 p = vW.xz*0.05;
        vec3 n = normalize(vec3(sin(p.x*3.+uTime*1.3)*0.10+sin(p.y*7.-uTime)*0.06, 1., cos(p.y*4.+uTime*1.1)*0.10+cos(p.x*9.+uTime*0.7)*0.05));
        float fres = pow(1.-max(dot(n,V),0.),3.);
        vec3 col = mix(uDeep,uSky,clamp(fres*0.9+0.18,0.,1.));
        vec3 R = reflect(-V,n);
        col += uSunCol*pow(max(dot(R,normalize(uSunDir)),0.),120.)*6.;
        float sp = sin(vW.x*0.9+uTime*0.8)*sin(vW.z*0.7-uTime*0.6)*sin(vW.x*0.31+vW.z*0.23+uTime);
        col += vec3(1.,.95,.85)*smoothstep(0.55,1.,sp)*0.5*(0.4+uGlow);
        float streak = smoothstep(0.9,1.,sin(vW.x*0.25+sin(vW.z*0.12)*2.+uTime*0.4)*0.5+0.5);
        col += vec3(1.,.72,.35)*streak*uGlow*0.9 + vec3(.3,.6,1.)*smoothstep(0.93,1.,sin(vW.x*0.17-vW.z*0.1+uTime*0.3)*0.5+0.5)*uGlow*0.6;
        gl_FragColor = vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const river = new THREE.Mesh(geo, mat); river.frustumCulled = false; g.add(river);

  // 橋（デッキ・橋脚・主塔・ケーブル）
  const concrete = new THREE.MeshStandardMaterial({ color: 0xb9bec6, roughness: 0.7 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x3f7fc0, roughness: 0.4, metalness: 0.5 });
  const decks: number[][] = [], piers: number[][] = [], towers: number[][] = [], cables: Seg[] = [];
  BRIDGE_X.forEach((bx, bi) => {
    const c = riverZ(bx), len = RIVER_HALF_WIDTH * 2 + 40;
    decks.push([bx, 14, c, 18, 2.4, len, 0]);
    for (const dz of [-38, -13, 13, 38]) for (const dx of [-6, 6]) piers.push([bx + dx, 7, c + dz, 3, 14, 3, 0]);
    if (bi % 2 === 1) {
      for (const dz of [-35, 35]) for (const dx of [-9.5, 9.5]) towers.push([bx + dx, 36, c + dz, 2, 44, 2, 0]);
      for (const dx of [-9.5, 9.5]) {
        for (const s of [-1, 1]) for (let k = 1; k <= 5; k++) {
          cables.push([new THREE.Vector3(bx + dx, 56, c + s * 35), new THREE.Vector3(bx + dx, 15.2, c + s * (35 - k * 7)), 0.18]);
          cables.push([new THREE.Vector3(bx + dx, 56, c + s * 35), new THREE.Vector3(bx + dx, 15.2, c + s * (35 + k * 7)), 0.18]);
        }
      }
    }
  });
  g.add(boxes(decks, concrete), boxes(piers, concrete), boxes(towers, steel), beams(cables, steel, 4));
  return { group: g, mat, bridgeMats: [steel] };
}
