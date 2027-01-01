import { hasFaceEffect, type FaceEdit, type FacePoint } from "./photoEdits.ts";
import { retouchSkin } from "./faceSkin.ts";
import { warpFace } from "./faceWarp.ts";

export function getFaceBox(points: FacePoint[], width: number, height: number) {
  const xs = points.map((p) => p.x * width);
  const ys = points.map((p) => p.y * height);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

export function applyFaceRetouch(context: CanvasRenderingContext2D, faces: FaceEdit[]): void {
  const { width, height } = context.canvas;
  const boxes = faces.map(({ points }) => getFaceBox(points, width, height));
  for (const [index, face] of faces.entries()) {
    if (!hasFaceEffect(face)) continue;
    const box = boxes[index];
    const x = Math.max(0, Math.floor(box.x - box.width * 0.36));
    const y = Math.max(0, Math.floor(box.y - box.height * 0.14));
    const right = Math.min(width, Math.ceil(box.x + box.width * 1.36));
    const bottom = Math.min(height, Math.ceil(box.y + box.height * 1.58));
    if (right - x < 8 || bottom - y < 8) continue;
    const patch = context.getImageData(x, y, right - x, bottom - y);
    const neighbors = boxes.filter((b) => b !== box && b.x < right && b.x + b.width > x && b.y < bottom && b.y + b.height > y);
    const before = neighbors.length ? patch.data.slice() : null;
    const points = face.points.map((p) => ({ x: p.x * width - x, y: p.y * height - y }));
    if (face.settings.skin) retouchSkin(patch, points, box.width, face.settings.skin / 100);
    if (face.settings.eyes || face.settings.contour) warpFace(patch, points, face.settings);
    if (before) {
      for (const other of neighbors) protectNeighbor(patch, before, x, y, box, other);
    }
    context.putImageData(patch, x, y);
  }
}

type FaceBox = ReturnType<typeof getFaceBox>;

// 크기가 다른 얼굴이 겹치면 각 얼굴 크기를 기준으로 중심까지의 거리를 비교합니다.
function protectNeighbor(patch: ImageData, before: Uint8ClampedArray, x: number, y: number, box: FaceBox, other: FaceBox) {
  const ownX = box.x + box.width / 2;
  const ownY = box.y + box.height / 2;
  const cx = other.x + other.width / 2;
  const cy = other.y + other.height / 2;
  const left = Math.max(x, Math.floor(cx - other.width * 0.65));
  const top = Math.max(y, Math.floor(cy - other.height * 0.65));
  const right = Math.min(x + patch.width, cx + other.width * 0.65);
  const bottom = Math.min(y + patch.height, cy + other.height * 0.65);
  for (let py = top; py < bottom; py++) {
    for (let px = left; px < right; px++) {
      const neighbor = ((px - cx) / other.width) ** 2 + ((py - cy) / other.height) ** 2;
      if (neighbor >= 0.4) continue;
      const own = ((px - ownX) / box.width) ** 2 + ((py - ownY) / box.height) ** 2;
      const blend = Math.min(1, Math.max(0, (neighbor - 0.25) / 0.15, 0.5 + (neighbor - own) / 0.08));
      const offset = ((py - y) * patch.width + px - x) * 4;
      for (let i = offset; i < offset + 3; i++) patch.data[i] = before[i] + (patch.data[i] - before[i]) * blend;
    }
  }
}
