import * as THREE from 'three';

export const SKYTREE_POS = new THREE.Vector3(0, 0, 0);
export const TOWER_POS = new THREE.Vector3(-120, 0, 1500);
export const FLIGHT_SECONDS = 28; // 1.0x での総飛行時間

/** 隅田川の中心線 Z(x) */
export const riverZ = (x: number) => 310 + 28 * Math.sin(x / 140);
export const RIVER_HALF_WIDTH = 55;
export const BRIDGE_X = [-110, 5, 130, 240];

/** 滑空パス制御点（Skytree 450m展望台 → 東京タワー旋回上昇） */
export const PATH_POINTS: [number, number, number][] = [
  [20, 451, 0], [34, 445, 22], [46, 400, 70], [52, 320, 130], [56, 220, 225],
  [52, 120, 290], [48, 48, 335], [20, 62, 420], [-25, 80, 560], [10, 88, 700],
  [48, 80, 840], [10, 74, 960], [-35, 76, 1080], [-5, 80, 1190], [-40, 88, 1300],
  [-70, 98, 1400], [-92, 110, 1476], [-135, 125, 1550], [-185, 150, 1570],
  [-220, 215, 1525], [-200, 290, 1445], [-145, 340, 1395],
];

export function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
