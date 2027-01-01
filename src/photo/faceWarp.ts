import type { FacePoint, FaceSettings } from "./photoEdits.ts";

const distance = (a: FacePoint, b: FacePoint) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v: number) => Math.min(1, Math.max(0, v));

function eye(points: FacePoint[], left: number, right: number, top: number, bottom: number, iris: number) {
  const a = points[left];
  const b = points[right];
  const width = Math.max(1, distance(a, b));
  const height = distance(points[top], points[bottom]);
  const centerX = (a.x + b.x) / 2;
  const centerY = (points[top].y + points[bottom].y) / 2;
  return {
    x: centerX * 0.75 + (points[iris]?.x ?? centerX) * 0.25,
    y: centerY * 0.75 + (points[iris]?.y ?? centerY) * 0.25,
    cos: (b.x - a.x) / width,
    sin: (b.y - a.y) / width,
    rx: width * 0.81,
    ry: Math.min(width * 0.72, Math.max(width * 0.51, height * 1.38)),
    openness: clamp(height / width * 5), // 웃어서 눈이 가늘거나 감긴 경우 변형을 줄입니다.
  };
}

// 좌우 턱선을 따라 이동량을 부드럽게 섞습니다. 한쪽으로 고개를 돌리면 좁아진 쪽은 덜 옮깁니다.
function jawControls(p: FacePoint[], width: number, strength: number) {
  const controls = [];
  for (const side of [[93, 132, 58, 172, 136, 150], [323, 361, 288, 397, 365, 379]]) {
    const scale = clamp(distance(p[side[0]], p[1]) / (width * 0.5));
    for (const [index, id] of side.entries()) {
      const target = index === 0 ? p[1] : p[17];
      const source = p[id];
      const amount = [0.32, 0.71, 1, 0.98, 0.77, 0.42][index] * width * 0.05 * strength * scale;
      const ratio = amount / Math.max(1, distance(source, target));
      controls.push({
        ...source, dx: (target.x - source.x) * ratio, dy: (target.y - source.y) * ratio,
        radius: width * [0.22, 0.28, 0.32, 0.32, 0.28, 0.23][index],
      });
    }
  }
  return controls;
}

function cubic(a: number, b: number, c: number, d: number, t: number): number {
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}

// 눈과 턱의 변위를 합친 뒤 한 번만 보간해 가는 선과 피부결을 보존합니다.
function resample(image: ImageData, source: Uint8ClampedArray, offset: number, x: number, y: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  if (ix < 1 || iy < 1 || ix >= image.width - 2 || iy >= image.height - 2) return;
  const stride = image.width * 4;
  const tx = x - ix;
  const row = (i: number) => cubic(source[i - 4], source[i], source[i + 4], source[i + 8], tx);
  for (let channel = 0; channel < 3; channel++) {
    const i = iy * stride + ix * 4 + channel;
    image.data[offset + channel] = cubic(row(i - stride), row(i), row(i + stride), row(i + stride * 2), y - iy);
  }
}

export function warpFace(image: ImageData, points: FacePoint[], settings: FaceSettings) {
  const { width, height, data } = image;
  const eyes = settings.eyes ? [eye(points, 33, 133, 159, 145, 468), eye(points, 362, 263, 386, 374, 473)] : [];
  const jaw = settings.contour ? jawControls(points, distance(points[234], points[454]), settings.contour / 100) : [];
  const source = data.slice();
  // 변위는 연속적이므로 큰 사진에서는 작은 격자에 계산하고 실제 픽셀 위치에서 보간합니다.
  const step = Math.max(1, Math.round(distance(points[234], points[454]) / 128));
  const w = Math.ceil(width / step) + 1;
  const h = Math.ceil(height / step) + 1;
  const dx = new Float32Array(w * h);
  const dy = new Float32Array(w * h);
  for (let row = 0; row < h; row++) {
    const y = row * step;
    for (let col = 0; col < w; col++) {
      const x = col * step;
      const i = row * w + col;
      let total = 0;
      let peak = 0;
      for (const p of jaw) {
        const d = ((x - p.x) ** 2 + (y - p.y) ** 2) / (p.radius * p.radius);
        if (d >= 1) continue;
        const weight = (1 - d) ** 2;
        total += weight;
        peak = Math.max(peak, weight);
        dx[i] += weight * p.dx;
        dy[i] += weight * p.dy;
      }
      if (total > 0) {
        dx[i] *= peak / total;
        dy[i] *= peak / total;
      }
      for (const e of eyes) {
        const u = (x - e.x) * e.cos + (y - e.y) * e.sin;
        const v = (y - e.y) * e.cos - (x - e.x) * e.sin;
        // 안경테와 눈썹 쪽으로는 더 일찍 변형을 멈춥니다.
        const r = (u / e.rx) ** 2 + (v / (e.ry * (v < 0 ? 0.82 : 1))) ** 2;
        if (r >= 1) continue;
        const gain = (1 - r) ** 2 * e.openness * settings.eyes / 100;
        dx[i] += (0.18 * u * e.cos - 0.26 * v * e.sin) * gain;
        dy[i] += (0.18 * u * e.sin + 0.26 * v * e.cos) * gain;
      }
    }
  }
  const sample = (field: Float32Array, i: number, tx: number, ty: number) =>
    (field[i] * (1 - tx) + field[i + 1] * tx) * (1 - ty)
    + (field[i + w] * (1 - tx) + field[i + w + 1] * tx) * ty;
  for (let y = 0; y < height; y++) {
    const row = Math.floor(y / step) * w;
    const ty = y % step / step;
    for (let x = 0; x < width; x++) {
      const i = row + Math.floor(x / step);
      const tx = x % step / step;
      const u = sample(dx, i, tx, ty);
      const v = sample(dy, i, tx, ty);
      if (Math.abs(u) + Math.abs(v) < 0.005) continue;
      resample(image, source, (y * width + x) * 4, x - u, y - v);
    }
  }
}
