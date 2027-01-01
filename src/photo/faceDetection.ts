import type { FacePoint } from "./photoEdits.ts";
import { createSegmenterLoader } from "./segmentation.ts";

export type FaceRegion = { x: number; y: number; width: number; height: number };
type Candidate = { x: number; y: number; size: number; score: number };
type Inference = {
  locate: (region: FaceRegion) => Candidate[]; // 원본 픽셀 기준 중심과 크기
  landmarks: (region: FaceRegion) => FacePoint[][]; // 잘라낸 영역 기준 상대 좌표
};

const detector = createSegmenterLoader(async () => {
  const { FaceDetector, FilesetResolver } = await import("@mediapipe/tasks-vision");
  return FaceDetector.createFromOptions(await FilesetResolver.forVisionTasks("/mediapipe/wasm"), {
    baseOptions: { modelAssetPath: "/mediapipe/face/blaze_face_full_range.3698b18f063835bc.tflite" },
    minDetectionConfidence: 0.4,
  });
});

const landmarker = createSegmenterLoader(async () => {
  const { FaceLandmarker, FilesetResolver } = await import("@mediapipe/tasks-vision");
  return FaceLandmarker.createFromOptions(await FilesetResolver.forVisionTasks("/mediapipe/wasm"), {
    baseOptions: { modelAssetPath: "/mediapipe/face/face_landmarker.64184e229b263107.task" },
    numFaces: 4, // 가까이 선 가족이 함께 잡히면 후보 중심에 가장 가까운 얼굴을 고릅니다.
    minFaceDetectionConfidence: 0.35,
    minFacePresenceConfidence: 0.6,
  });
});

function scanRegions(width: number, height: number): FaceRegion[] {
  const regions = [{ x: 0, y: 0, width, height }];
  // 큰 얼굴 옆에 작은 얼굴이 있을 수 있어 첫 결과와 관계없이 사진 전체를 겹쳐 훑습니다.
  // 파노라마 사진에서도 탐색 횟수에 상한을 둡니다.
  const size = Math.round(Math.max(Math.min(width, height) * 0.62, Math.max(width, height) / 5));
  if (size < 128) return regions;
  const columns = Math.max(0, Math.ceil((width - size) / (size * 0.64)));
  const rows = Math.max(0, Math.ceil((height - size) / (size * 0.64)));
  for (let row = 0; row <= rows; row++) {
    for (let col = 0; col <= columns; col++) {
      regions.push({
        x: columns ? (width - size) * col / columns : 0,
        y: rows ? (height - size) * row / rows : 0,
        width: Math.min(size, width),
        height: Math.min(size, height),
      });
    }
  }
  return regions;
}

function sameFace(a: Candidate, b: Candidate): boolean {
  // 앞뒤로 겹쳐 선 어른과 아이는 중심이 가까워도 하나로 합치지 않습니다.
  const small = Math.min(a.size, b.size);
  const large = Math.max(a.size, b.size);
  return small >= large * 0.55 && Math.hypot(a.x - b.x, a.y - b.y) < (small + large) * 0.24;
}

export async function scanFaces(width: number, height: number, engine: Inference, signal: AbortSignal): Promise<FacePoint[][]> {
  const candidates: Candidate[] = [];
  for (const region of scanRegions(width, height)) {
    signal.throwIfAborted();
    candidates.push(...engine.locate(region).filter(({ size }) => size >= 20));
    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  const targets: Candidate[] = [];
  for (const candidate of candidates.sort((a, b) => b.score - a.score)) {
    if (!targets.some((other) => sameFace(candidate, other))) targets.push(candidate);
  }

  const faces: { center: Candidate; points: FacePoint[] }[] = [];
  // 근접 사진은 전신용 모델에서 놓칠 수 있어 전체 사진도 근접용 모델로 확인합니다.
  const regions = [{ x: 0, y: 0, width, height }, ...targets.map(({ x, y, size }) => {
    const radius = size * 1.25;
    const left = Math.max(0, x - radius);
    const top = Math.max(0, y - radius);
    return { x: left, y: top, width: Math.min(width, x + radius) - left, height: Math.min(height, y + radius) - top };
  })];
  for (const [index, region] of regions.entries()) {
    signal.throwIfAborted();
    const target = targets[index - 1];
    for (const landmarks of engine.landmarks(region)) {
      if (landmarks.length < 468) continue;
      const points = landmarks.map(({ x, y }) => ({
        x: (region.x + x * region.width) / width,
        y: (region.y + y * region.height) / height,
      }));
      const center = {
        x: (points[234].x + points[454].x) * width / 2,
        y: (points[10].y + points[152].y) * height / 2,
        size: Math.hypot((points[454].x - points[234].x) * width, (points[454].y - points[234].y) * height),
        score: target?.score ?? 0,
      };
      if (center.size < 16 || (target && !sameFace(target, center))) continue;
      const match = faces.findIndex((other) => sameFace(center, other.center));
      if (match < 0) faces.push({ center, points });
      else if (faces[match].center.score < center.score) faces[match] = { center, points };
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  signal.throwIfAborted();
  return faces.sort((a, b) => a.center.x - b.center.x).map(({ points }) => points);
}

const detected = new WeakMap<HTMLImageElement, FacePoint[][]>();

export async function detectPhotoFaces(image: HTMLImageElement, signal: AbortSignal): Promise<FacePoint[][]> {
  const cached = detected.get(image);
  if (cached) return cached;
  const [locator, mesh] = await Promise.all([detector.get(), landmarker.get()]);
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("사진을 분석할 수 없습니다");

  const crop = ({ x, y, width, height }: FaceRegion, maxSide: number) => {
    const ratio = Math.min(1, maxSide / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * ratio));
    canvas.height = Math.max(1, Math.round(height * ratio));
    context.drawImage(image, x, y, width, height, 0, 0, canvas.width, canvas.height);
    return canvas;
  };
  const faces = await scanFaces(image.naturalWidth, image.naturalHeight, {
    locate: (region) => locator.detect(crop(region, 384)).detections.flatMap(({ boundingBox: box, categories }) =>
      box ? [{
        x: region.x + (box.originX + box.width / 2) * region.width / canvas.width,
        y: region.y + (box.originY + box.height / 2) * region.height / canvas.height,
        size: box.width * region.width / canvas.width,
        score: categories[0].score,
      }] : []),
    landmarks: (region) => mesh.detect(crop(region, 640)).faceLandmarks,
  }, signal);
  detected.set(image, faces);
  return faces;
}
