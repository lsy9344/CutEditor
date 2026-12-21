type GetZoomToFitArgs = {
  containerWidth: number;
  containerHeight: number;
  canvasWidth: number;
  canvasHeight: number;
  padding?: number;
  minZoom?: number;
  maxZoom?: number;
  fitMode?: "contain" | "width";
};

export function getZoomToFit({
  containerWidth,
  containerHeight,
  canvasWidth,
  canvasHeight,
  padding = 48,
  minZoom = 0.1,
  maxZoom = 2,
  fitMode = "contain",
}: GetZoomToFitArgs): number {
  if (
    !Number.isFinite(containerWidth) ||
    !Number.isFinite(containerHeight) ||
    !Number.isFinite(canvasWidth) ||
    !Number.isFinite(canvasHeight) ||
    containerWidth <= 0 ||
    containerHeight <= 0 ||
    canvasWidth <= 0 ||
    canvasHeight <= 0
  ) {
    return minZoom;
  }

  const availableWidth = Math.max(100, containerWidth - padding);
  const availableHeight = Math.max(100, containerHeight - padding);
  const ratioX = availableWidth / canvasWidth;
  const ratioY = availableHeight / canvasHeight;
  const ratio = fitMode === "width" ? ratioX : Math.min(ratioX, ratioY);

  if (!Number.isFinite(ratio) || ratio <= 0) {
    return minZoom;
  }

  return Math.max(minZoom, Math.min(maxZoom, Number(ratio.toFixed(4))));
}

const AUTO_FIT_ZOOM_TOLERANCE = 0.005;

// 컨테이너 크기에 맞춘 배율을 Stage에 적용할지 정합니다. 적용할 배율을 돌려주고, 바꾸지 않으면 null입니다.
// 저장하는 동안에는 렌더가 Stage 크기·배율을 계획 값으로 맞춰 두므로 바꾸지 않고, 끝난 뒤 최신 컨테이너 크기로 한 번 맞춥니다(UX5-1).
export function getAutoFitZoomChange({
  isSaving,
  currentZoom,
  fittedZoom,
}: {
  isSaving: boolean;
  currentZoom: number;
  fittedZoom: number;
}): number | null {
  if (isSaving) return null;
  return Math.abs(fittedZoom - currentZoom) > AUTO_FIT_ZOOM_TOLERANCE ? fittedZoom : null;
}

type EraseZoomSlot = { x: number; y: number; width: number; height: number };

type GetEraseZoomViewArgs = {
  isErasing: boolean;
  stageWidth: number;
  stageHeight: number;
  zoom: number;
  slot: EraseZoomSlot | null;
  inset?: { top: number; left: number }; // 안내가 차지해 비워 둘 자리. 주면 칸이 거기 닿지 않게 줄이기도 합니다
};

export type StageView = { scale: number; x: number; y: number };

export const ERASE_ZOOM_MAX = 4;
export const ERASE_ZOOM_MIN_GAIN = 1.25;

// 지우기 모드에서 고른 칸을 Stage 상자 안에 꽉 차게 보이는 배율과 위치(설계 9.1). 단위: slot은 캔버스 좌표, 나머지는 화면 px
export function getEraseZoomView({ isErasing, stageWidth, stageHeight, zoom, slot, inset }: GetEraseZoomViewArgs): StageView {
  const fitView = { scale: zoom, x: 0, y: 0 };
  if (!isErasing || !slot) return fitView;
  const sizes = [stageWidth, stageHeight, zoom, slot.width, slot.height];
  if (sizes.some((size) => !Number.isFinite(size) || size <= 0)) return fitView;
  if (!Number.isFinite(slot.x) || !Number.isFinite(slot.y)) return fitView;
  const edgePadding = Math.min(16, Math.round(0.05 * Math.min(stageWidth, stageHeight)));
  const topEdge = Math.max(edgePadding, inset?.top ?? 0);
  const leftEdge = Math.max(edgePadding, inset?.left ?? 0);
  const gain = Math.min(
    (stageWidth - leftEdge - edgePadding) / (slot.width * zoom),
    (stageHeight - topEdge - edgePadding) / (slot.height * zoom),
    ERASE_ZOOM_MAX,
  );
  if (gain <= 0 || (!inset && gain < ERASE_ZOOM_MIN_GAIN)) return fitView;
  const scale = zoom * gain;
  const centerX = Math.max(stageWidth / 2, leftEdge + (slot.width * scale) / 2);
  const centerY = Math.max(stageHeight / 2, topEdge + (slot.height * scale) / 2);
  return {
    scale,
    x: centerX - (slot.x + slot.width / 2) * scale,
    y: centerY - (slot.y + slot.height / 2) * scale,
  };
}

export const PICK_GUIDE_TOP_SPACE = 60; // 눌러서 고르기 안내가 위에 놓일 때 차지하는 높이(px, 두 줄과 테두리 그림자까지)
export const PICK_GUIDE_SIDE_SPACE = 118; // 왼쪽에 놓일 때 차지하는 폭
const PICK_GUIDE_SIDE_MIN_GAIN = 1.25;

// 눌러서 고를 사진이 안내에 가리지 않는 보기. 안내는 위에 두되, 가로 프레임의 납작한 캔버스처럼 왼쪽에 둘 때 사진이 훨씬 커지면 왼쪽에 둡니다.
export function getPickZoomView(args: Omit<GetEraseZoomViewArgs, "isErasing" | "inset">): { view: StageView; guideSide: "top" | "left" } {
  const topView = getEraseZoomView({ ...args, isErasing: true, inset: { top: PICK_GUIDE_TOP_SPACE, left: 0 } });
  const leftView = getEraseZoomView({ ...args, isErasing: true, inset: { top: 0, left: PICK_GUIDE_SIDE_SPACE } });
  return leftView.scale >= topView.scale * PICK_GUIDE_SIDE_MIN_GAIN ? { view: leftView, guideSide: "left" } : { view: topView, guideSide: "top" };
}
