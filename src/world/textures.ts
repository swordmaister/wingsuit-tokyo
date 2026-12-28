import * as THREE from 'three';

/**
 * グレースケールのハイトマップ Canvas からタンジェント空間 Normal Map を生成する（Sobelフィルタ）
 */
export function heightCanvasToNormalTex(
  heightCanvas: HTMLCanvasElement,
  strength = 2.0,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number) => {
    const xx = ((x % w) + w) % w;
    const yy = ((y % h) + h) % h;
    return src[(yy * w + xx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);

      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);

  const tex = new THREE.CanvasTexture(outCanvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  return tex;
}

function makeCanvas(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  return canvas;
}

function toTex(canvas: HTMLCanvasElement, srgb: boolean, repeatX = 1, repeatY = 1) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/**
 * ウィングスーツ用のリップストップナイロン生地 PBR テクスチャセット（Normal + Roughness）
 */
export function createRipstopFabricMaps(repeatX = 10, repeatY = 10) {
  const S = 256;
  const heightCanvas = makeCanvas(S, S, (c) => {
    c.fillStyle = '#808080';
    c.fillRect(0, 0, S, S);
    // 細かい織り目
    for (let y = 0; y < S; y += 4) {
      for (let x = 0; x < S; x += 4) {
        const v = ((x + y) / 4) % 2 === 0 ? 136 : 120;
        c.fillStyle = `rgb(${v},${v},${v})`;
        c.fillRect(x, y, 4, 4);
      }
    }
    // リップストップ特有の補強格子糸
    c.fillStyle = '#b4b4b4';
    for (let i = 0; i < S; i += 32) {
      c.fillRect(i, 0, 2, S);
      c.fillRect(0, i, S, 2);
    }
    // わずかな布のシワ筋
    c.strokeStyle = 'rgba(200,200,200,0.18)';
    c.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      c.beginPath();
      c.moveTo(0, (i * 43) % S);
      c.bezierCurveTo(S * 0.3, (i * 43 + 14) % S, S * 0.7, (i * 43 - 12 + S) % S, S, (i * 43) % S);
      c.stroke();
    }
  });

  const roughCanvas = makeCanvas(S, S, (c) => {
    c.fillStyle = '#a8a8a8';
    c.fillRect(0, 0, S, S);
    c.fillStyle = '#7c7c7c';
    for (let i = 0; i < S; i += 32) {
      c.fillRect(i, 0, 2, S);
      c.fillRect(0, i, S, 2);
    }
  });

  return {
    normalMap: heightCanvasToNormalTex(heightCanvas, 1.8, repeatX, repeatY),
    roughnessMap: toTex(roughCanvas, false, repeatX, repeatY),
  };
}

/**
 * ビル外壁用 PBR テクスチャセット（Color, Emissive, Normal, Roughness, Metalness）
 */
export function createBuildingPBRMaps(rnd: () => number) {
  const cell = 64;
  const tiles = 8;
  const S = cell * tiles; // 512x512

  const lit: boolean[] = [];
  const tone: number[] = [];
  const blind: number[] = [];
  for (let i = 0; i < tiles * tiles; i++) {
    lit.push(rnd() < 0.48);
    tone.push(rnd());
    blind.push(rnd());
  }

  // カラーマップ（コンクリート柱・サッシ枠・ガラス反射グラデーション・ブラインド）
  const colorCanvas = makeCanvas(S, S, (c) => {
    c.fillStyle = '#cfd4dc';
    c.fillRect(0, 0, S, S);

    // 微妙なパネル継ぎ目とコンクリート質感
    c.strokeStyle = 'rgba(60,68,80,0.22)';
    c.lineWidth = 2;
    for (let i = 0; i <= tiles; i++) {
      c.beginPath(); c.moveTo(i * cell, 0); c.lineTo(i * cell, S); c.stroke();
      c.beginPath(); c.moveTo(0, i * cell); c.lineTo(S, i * cell); c.stroke();
    }

    for (let y = 0; y < tiles; y++) {
      for (let x = 0; x < tiles; x++) {
        const idx = y * tiles + x;
        const px = x * cell;
        const py = y * cell;

        // 外枠（サッシの影）
        c.fillStyle = '#3c4552';
        c.fillRect(px + 6, py + 8, cell - 12, cell - 14);

        // ガラス本体
        const gr = c.createLinearGradient(px, py + 10, px, py + cell - 8);
        gr.addColorStop(0, '#6a96bf');
        gr.addColorStop(0.55, '#3b6289');
        gr.addColorStop(1, '#233c58');
        c.fillStyle = gr;
        c.fillRect(px + 9, py + 11, cell - 18, cell - 20);

        // ブラインドや室内の微妙な帯
        if (blind[idx] < 0.45) {
          c.fillStyle = 'rgba(215, 226, 238, 0.28)';
          const bh = Math.floor((cell - 20) * (0.25 + blind[idx]));
          c.fillRect(px + 9, py + 11, cell - 18, bh);
        }

        // 窓中央の細い方立（マリオン）
        c.fillStyle = '#4c5664';
        c.fillRect(px + cell / 2 - 1, py + 11, 2, cell - 20);

        // 下端の窓台ハイライト
        c.fillStyle = '#e2e6ec';
        c.fillRect(px + 5, py + cell - 6, cell - 10, 3);
      }
    }
  });

  // 夜間発光マップ
  const emCanvas = makeCanvas(S, S, (c) => {
    c.fillStyle = '#000000';
    c.fillRect(0, 0, S, S);
    for (let y = 0; y < tiles; y++) {
      for (let x = 0; x < tiles; x++) {
        const idx = y * tiles + x;
        if (!lit[idx]) continue;
        const px = x * cell;
        const py = y * cell;
        const col = tone[idx] < 0.55 ? '#ffcf75' : tone[idx] < 0.82 ? '#fff0cc' : '#a8d8ff';
        const gr = c.createLinearGradient(px, py + 11, px, py + cell - 9);
        gr.addColorStop(0, col);
        gr.addColorStop(1, '#ffffff');
        c.fillStyle = gr;
        c.fillRect(px + 9, py + 11, cell - 18, cell - 20);
        // マリオンの影を落とす
        c.fillStyle = '#181818';
        c.fillRect(px + cell / 2 - 1, py + 11, 2, cell - 20);
      }
    }
  });

  // ハイトマップ（壁・窓台が出っ張り、ガラス面が一段奥に凹む）
  const heightCanvas = makeCanvas(S, S, (c) => {
    c.fillStyle = '#d8d8d8';
    c.fillRect(0, 0, S, S);
    // パネル目地はわずかに凹む
    c.strokeStyle = '#909090';
    c.lineWidth = 2;
    for (let i = 0; i <= tiles; i++) {
      c.beginPath(); c.moveTo(i * cell, 0); c.lineTo(i * cell, S); c.stroke();
      c.beginPath(); c.moveTo(0, i * cell); c.lineTo(S, i * cell); c.stroke();
    }
    for (let y = 0; y < tiles; y++) {
      for (let x = 0; x < tiles; x++) {
        const px = x * cell;
        const py = y * cell;
        // サッシ
        c.fillStyle = '#888888';
        c.fillRect(px + 6, py + 8, cell - 12, cell - 14);
        // ガラス面（奥に凹む）
        c.fillStyle = '#303030';
        c.fillRect(px + 9, py + 11, cell - 18, cell - 20);
        // マリオン
        c.fillStyle = '#787878';
        c.fillRect(px + cell / 2 - 1, py + 11, 2, cell - 20);
        // 窓台（手前に出っ張る）
        c.fillStyle = '#f5f5f5';
        c.fillRect(px + 5, py + cell - 6, cell - 10, 3);
      }
    }
  });

  // ラフネスマップ（コンクリートは粗い 0.85、ガラスは滑らか 0.12）
  const roughCanvas = makeCanvas(S, S, (c) => {
    c.fillStyle = '#dcdcdc';
    c.fillRect(0, 0, S, S);
    for (let y = 0; y < tiles; y++) {
      for (let x = 0; x < tiles; x++) {
        const px = x * cell;
        const py = y * cell;
        c.fillStyle = '#6e6e6e';
        c.fillRect(px + 6, py + 8, cell - 12, cell - 14);
        c.fillStyle = '#1e1e1e';
        c.fillRect(px + 9, py + 11, cell - 18, cell - 20);
      }
    }
  });

  // メタリックマップ（ガラス＆アルミサッシに反射性、コンクリートは非金属）
  const metalCanvas = makeCanvas(S, S, (c) => {
    c.fillStyle = '#080808';
    c.fillRect(0, 0, S, S);
    for (let y = 0; y < tiles; y++) {
      for (let x = 0; x < tiles; x++) {
        const px = x * cell;
        const py = y * cell;
        c.fillStyle = '#888888';
        c.fillRect(px + 6, py + 8, cell - 12, cell - 14);
        c.fillStyle = '#a8a8a8';
        c.fillRect(px + 9, py + 11, cell - 18, cell - 20);
      }
    }
  });

  return {
    map: toTex(colorCanvas, true),
    emissiveMap: toTex(emCanvas, true),
    normalMap: heightCanvasToNormalTex(heightCanvas, 2.4),
    roughnessMap: toTex(roughCanvas, false),
    metalnessMap: toTex(metalCanvas, false),
  };
}

/**
 * 地面・街路用 PBR テクスチャセット（Color, Normal, Roughness）
 */
export function createGroundPBRMaps(repeat = 70) {
  const S = 512;
  const colorCanvas = makeCanvas(S, S, (c) => {
    c.fillStyle = '#6f7782';
    c.fillRect(0, 0, S, S);
    // 街区ブロック・公園・アスファルトのトーン差
    for (let i = 0; i < 48; i++) {
      const rx = ((i * 73) % 460);
      const ry = ((i * 137) % 460);
      const rw = 36 + ((i * 29) % 70);
      const rh = 30 + ((i * 41) % 60);
      c.fillStyle = i % 5 === 0 ? 'rgba(78, 114, 84, 0.35)' : 'rgba(92, 98, 108, 0.28)';
      c.fillRect(rx, ry, rw, rh);
    }
    // 幹線道路
    c.fillStyle = '#3c4149';
    for (const p of [0, 256]) {
      c.fillRect(p - 10, 0, 20, S);
      c.fillRect(0, p - 10, S, 20);
    }
    // 歩道縁石
    c.fillStyle = '#9aa1aa';
    for (const p of [0, 256]) {
      c.fillRect(p - 12, 0, 2, S); c.fillRect(p + 10, 0, 2, S);
      c.fillRect(0, p - 12, S, 2); c.fillRect(0, p + 10, S, 2);
    }
    // 白線・横断歩道
    c.fillStyle = '#dcdcd0';
    for (let i = 0; i < S; i += 28) {
      c.fillRect(255, i, 2, 12);
      c.fillRect(i, 255, 12, 2);
    }
  });

  const heightCanvas = makeCanvas(S, S, (c) => {
    c.fillStyle = '#9a9a9a';
    c.fillRect(0, 0, S, S);
    // 道路はわずかに低い
    c.fillStyle = '#505050';
    for (const p of [0, 256]) {
      c.fillRect(p - 10, 0, 20, S);
      c.fillRect(0, p - 10, S, 20);
    }
    // 縁石の段差
    c.fillStyle = '#d0d0d0';
    for (const p of [0, 256]) {
      c.fillRect(p - 12, 0, 2, S); c.fillRect(p + 10, 0, 2, S);
      c.fillRect(0, p - 12, S, 2); c.fillRect(0, p + 10, S, 2);
    }
  });

  const roughCanvas = makeCanvas(S, S, (c) => {
    c.fillStyle = '#e6e6e6';
    c.fillRect(0, 0, S, S);
    // 道路はわずかに光沢がある
    c.fillStyle = '#b4b4b4';
    for (const p of [0, 256]) {
      c.fillRect(p - 10, 0, 20, S);
      c.fillRect(0, p - 10, S, 20);
    }
  });

  return {
    map: toTex(colorCanvas, true, repeat, repeat),
    normalMap: heightCanvasToNormalTex(heightCanvas, 1.5, repeat, repeat),
    roughnessMap: toTex(roughCanvas, false, repeat, repeat),
  };
}
