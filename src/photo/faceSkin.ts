import type { FacePoint } from "./photoEdits.ts";

// MediaPipe의 얼굴 외곽, 눈, 눈썹, 입술을 따라 피부만 남깁니다.
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377,
  152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const FEATURES = [
  [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246],
  [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466],
  [46, 53, 52, 65, 55, 107, 66, 105, 63, 70],
  [276, 283, 282, 295, 285, 336, 296, 334, 293, 300],
  [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185],
];

function fillPolygon(mask: Float32Array, width: number, points: FacePoint[], value: number) {
  const start = Math.max(0, Math.ceil(Math.min(...points.map((p) => p.y))));
  const end = Math.min(mask.length / width, Math.ceil(Math.max(...points.map((p) => p.y))));
  for (let y = start; y < end; y++) {
    const cuts = [];
    let a = points[points.length - 1];
    for (const b of points) {
      if ((a.y > y) !== (b.y > y)) cuts.push(a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y));
      a = b;
    }
    cuts.sort((a, b) => a - b);
    for (let i = 1; i < cuts.length; i += 2) {
      const left = Math.max(0, Math.ceil(cuts[i - 1]));
      const right = Math.min(width, Math.ceil(cuts[i]));
      if (left < right) mask.fill(value, y * width + left, y * width + right);
    }
  }
}

// 가로·세로 이동 합으로 반경과 무관하게 픽셀 수에 비례하는 시간에 평균을 냅니다.
function blur(values: Float32Array, temp: Float32Array, width: number, radius: number) {
  const height = values.length / width;
  const span = radius * 2 + 1;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    let sum = values[row] * radius;
    for (let x = 0; x < radius; x++) sum += values[row + Math.min(x, width - 1)];
    for (let x = 0; x < width; x++) {
      sum += values[row + Math.min(width - 1, x + radius)];
      temp[row + x] = sum / span;
      sum -= values[row + Math.max(0, x - radius)];
    }
  }
  for (let x = 0; x < width; x++) {
    let sum = temp[x] * radius;
    for (let y = 0; y < radius; y++) sum += temp[Math.min(y, height - 1) * width + x];
    for (let y = 0; y < height; y++) {
      sum += temp[Math.min(height - 1, y + radius) * width + x];
      values[y * width + x] = sum / span;
      sum -= temp[Math.max(0, y - radius) * width + x];
    }
  }
}

function skinReference({ data, width, height }: ImageData, points: FacePoint[]) {
  // 광원과 피부색이 달라도 사람마다 이마와 양 볼의 중앙값을 기준으로 잡습니다.
  const samples = [151, 9, 108, 337, 69, 299, 101, 50, 205, 187, 123, 147, 330, 280, 425, 411, 352, 376, 197, 199, 175]
    .map((i) => points[i]).filter(({ x, y }) => x >= 0 && y >= 0 && x < width && y < height)
    .map(({ x, y }) => {
      const offset = (Math.floor(y) * width + Math.floor(x)) * 4;
      const luma = data[offset] * 0.299 + data[offset + 1] * 0.587 + data[offset + 2] * 0.114;
      return [luma, data[offset] - luma, data[offset + 2] - luma];
    });
  return [0, 1, 2].map((i) => samples.map((pixel) => pixel[i]).sort((a, b) => a - b)[samples.length >> 1] ?? 0);
}

export function retouchSkin(image: ImageData, points: FacePoint[], faceWidth: number, strength: number) {
  const { width, height, data } = image;
  const [reference, red, blue] = skinReference(image, points);
  // 근접 사진도 보조 버퍼 4개의 크기를 제한합니다. 색상과 피부결은 원래 픽셀에서 읽습니다.
  const step = Math.ceil(Math.max(width, height) / 640);
  const w = Math.ceil(width / step);
  const h = Math.ceil(height / step);
  const mean = new Float32Array(w * h);
  const square = new Float32Array(w * h);
  const mask = new Float32Array(w * h);
  const temp = new Float32Array(w * h);
  const scaled = points.map(({ x, y }) => ({ x: x / step, y: y / step }));
  const chin = scaled[152];
  const neck = [scaled[136], scaled[365]];
  const drop = { x: (chin.x - scaled[10].x) * 0.48, y: (chin.y - scaled[10].y) * 0.48 };
  fillPolygon(mask, w, [...neck, ...neck.slice().reverse().map((p) => ({ x: p.x + drop.x, y: p.y + drop.y }))], 0.48);
  fillPolygon(mask, w, OVAL.map((idx) => scaled[idx]), 1);
  for (const feature of FEATURES) {
    const polygon = feature.map((idx) => scaled[idx]);
    const cx = polygon.reduce((sum, p) => sum + p.x, 0) / polygon.length;
    const cy = polygon.reduce((sum, p) => sum + p.y, 0) / polygon.length;
    fillPolygon(mask, w, polygon.map(({ x, y }) => ({ x: x + (x - cx) * 0.18, y: y + (y - cy) * 0.42 })), 0);
  }
  const radius = Math.max(1, Math.round(faceWidth * 0.032 / step));
  blur(mask, temp, w, radius);
  blur(mask, temp, w, radius);
  for (let i = 0; i < mean.length; i++) {
    const offset = (Math.floor(i / w) * width + i % w) * step * 4;
    const luma = data[offset] * 0.299 + data[offset + 1] * 0.587 + data[offset + 2] * 0.114;
    mean[i] = luma;
    square[i] = luma * luma;
  }
  blur(mean, temp, w, radius);
  blur(square, temp, w, radius);

  // 명암 분산이 큰 부분(안경테, 머리카락)은 평활화를 억제하고 밝은 하이라이트는 보존합니다.
  for (let i = 0; i < mean.length; i++) {
    const variance = Math.max(0, square[i] - mean[i] * mean[i]);
    square[i] = 360 / (variance + 360);
  }
  const interpolate = (field: Float32Array, i: number, j: number, fx: number, fy: number) =>
    (field[i] * (1 - fx) + field[i + 1] * fx) * (1 - fy) + (field[j] * (1 - fx) + field[j + 1] * fx) * fy;

  for (let y = 0; y < height; y++) {
    const row = Math.floor(y / step) * w;
    const fy = y % step / step;
    for (let x = 0; x < width; x++) {
      const gx = Math.min(x / step, w - 1);
      const col = Math.min(Math.floor(gx), w - 2);
      const i = row + col;
      const j = Math.min(row + w, (h - 1) * w) + col;
      const fx = gx - col;
      const coverage = step === 1 ? mask[row + x] : interpolate(mask, i, j, fx, fy);
      if (coverage <= 0.001) continue;
      const off = (y * width + x) * 4;
      const luma = data[off] * 0.299 + data[off + 1] * 0.587 + data[off + 2] * 0.114;
      const dr = (data[off] - luma - red) / 30;
      const db = (data[off + 2] - luma - blue) / 36;
      const shadow = Math.max(0, reference - luma - 46) / 38;
      const match = Math.max(0, 1 - (dr * dr + db * db + shadow * shadow) * 0.42);
      if (match <= 0) continue;
      const weight = coverage * strength * match;
      const low = step === 1 ? mean[row + x] : interpolate(mean, i, j, fx, fy);
      const smooth = step === 1 ? square[row + x] : interpolate(square, i, j, fx, fy);
      const detail = (low - luma) * smooth * (low > luma ? 0.76 : 0.56);
      for (let c = 0; c < 3; c++) {
        const v = data[off + c];
        const light = v * (1 - v / 255) * (c === 2 ? 0.52 : 0.44);
        data[off + c] = v + weight * (detail + light);
      }
    }
  }
}
