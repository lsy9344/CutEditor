import type { EditorLayout } from "../types/editorLayout.ts";
import { getStickerAssetCandidates } from "./stickerAssetCandidates.ts";

export type StickerDimensions = {
  width: number;
  height: number;
};

type StickerImageLoader = (src: string) => Promise<StickerDimensions>;

type LoadStickerDimensionsOptions = {
  fallbackWidth: number;
  fallbackHeight: number;
  imageLoader?: StickerImageLoader;
};

type PlacedSticker = StickerDimensions & {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
};

type StickerPlacementOptions = {
  kind: "decor" | "cutout"; // 장식 / 내 사진 스티커
  dimensions: StickerDimensions; // 원본 크기
  layout: Pick<EditorLayout, "canvasWidth" | "canvasHeight" | "slots">;
  stickers: PlacedSticker[]; // 이미 붙어 있는 스티커(붙인 순서)
  selectedSlotId: string | null;
  photoSlotIds: string[];
  displayScale?: number | null; // 캔버스 1px이 화면에서 차지하는 px. 있으면 바깥 손잡이가 화면에 보이게 여백을 둡니다
  dropCenter?: Point | null; // 끌어 놓은 점. 있으면 구석을 찾지 않고 이 점을 가운데로 붙입니다
  isCanvasCentered?: boolean; // 칸 구석 대신 캔버스 가운데에 붙입니다. 칸은 크기를 정할 때만 봅니다
};

export type StickerPlacement = { x: number; y: number; scale: number };

type Point = { x: number; y: number };
type Box = { left: number; top: number; right: number; bottom: number };

export const DEFAULT_STICKER_WIDTH = 100;
export const DEFAULT_STICKER_HEIGHT = 100;
// 사진 칸에서 스티커가 차지하는 긴 변(캔버스 논리 px). 장식은 칸의 짧은 변, 내 사진은 칸의 높이를 봅니다.
const DECOR_SIZE = { slotRatio: 0.45, min: 64, max: 120 };
const CUTOUT_SIZE = { slotRatio: 0.6, min: 96, max: 300 };
const SLOT_INSET_RATIO = 0.03; // 칸 가장자리에서 띄우는 여백(칸의 짧은 변 기준). 작은 칸에도 장식 두 개가 나란히 들어갑니다.
const STAGGER_STEP = 16; // 구석이나 가운데가 찼을 때 비켜 놓는 간격
const HANDLE_GAP = 12; // 스티커 가장자리에서 바깥 손잡이 가운데까지(화면 px)
const HANDLE_HALF_SIZE = 13.5; // 손잡이 절반 12 + 테두리 절반 1.5
const HANDLE_REACH = HANDLE_GAP + HANDLE_HALF_SIZE; // 바깥 손잡이가 스티커 밖으로 나오는 길이
const ROTATE_HANDLE_OFFSET = 50; // 돌리기 손잡이를 모서리 손잡이보다 더 띄우는 거리(Konva 기본값)

const isValidDimension = (value: number) => Number.isFinite(value) && value > 0;

const loadImageDimensionsInBrowser: StickerImageLoader = async (src) => {
  if (typeof window === "undefined" || typeof window.Image === "undefined") {
    throw new Error("Browser image loader is unavailable.");
  }

  return new Promise<StickerDimensions>((resolve, reject) => {
    const image = new window.Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      const width = image.naturalWidth || image.width;
      const height = image.naturalHeight || image.height;

      if (!isValidDimension(width) || !isValidDimension(height)) {
        reject(new Error("Invalid sticker dimensions."));
        return;
      }

      resolve({ width, height });
    };
    image.onerror = () => reject(new Error(`Failed to load sticker image: ${src}`));
    image.src = src;
  });
};

export async function tryLoadStickerDimensions(
  src: string,
  options: { imageLoader?: StickerImageLoader } = {},
): Promise<StickerDimensions | null> {
  try {
    const imageLoader = options.imageLoader ?? loadImageDimensionsInBrowser;
    const candidates = getStickerAssetCandidates(src);

    for (const candidate of candidates) {
      try {
        const dimensions = await imageLoader(candidate);
        if (isValidDimension(dimensions.width) && isValidDimension(dimensions.height)) {
          return dimensions;
        }
      } catch {
        // 다음 대체 자산을 시도한다.
      }
    }

    return null;
  } catch {
    return null;
  }
}

export async function loadStickerDimensions(
  src: string,
  options: LoadStickerDimensionsOptions,
): Promise<StickerDimensions> {
  const dimensions = await tryLoadStickerDimensions(src, { imageLoader: options.imageLoader });
  return dimensions ?? {
    width: options.fallbackWidth,
    height: options.fallbackHeight,
  };
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

const getStickerCenter = ({ x, y, width, height, scaleX, scaleY, rotation }: PlacedSticker): Point => {
  const radians = (rotation * Math.PI) / 180;
  const halfWidth = (width * scaleX) / 2;
  const halfHeight = (height * scaleY) / 2;
  return {
    x: x + halfWidth * Math.cos(radians) - halfHeight * Math.sin(radians),
    y: y + halfWidth * Math.sin(radians) + halfHeight * Math.cos(radians),
  };
};

// 기울어진 스티커는 감싸는 사각형으로 봅니다.
export const getStickerBox = (sticker: PlacedSticker): Box => {
  const center = getStickerCenter(sticker);
  const radians = (sticker.rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));
  const width = sticker.width * sticker.scaleX;
  const height = sticker.height * sticker.scaleY;
  const halfWidth = (width * cos + height * sin) / 2;
  const halfHeight = (width * sin + height * cos) / 2;
  return { left: center.x - halfWidth, top: center.y - halfHeight, right: center.x + halfWidth, bottom: center.y + halfHeight };
};

// allowance만큼은 겹쳐도 겹치지 않은 것으로 봅니다. 다만 작은 쪽이 STAGGER_STEP만큼은 드러나야 해서, 한 장처럼 포개진 자리는 늘 겹친 것입니다.
const isOverlappingOnAxis = (aStart: number, aEnd: number, bStart: number, bEnd: number, allowance: number) => {
  const maxAllowance = Math.max(0, Math.min(aEnd - aStart, bEnd - bStart) - STAGGER_STEP);
  return Math.min(aEnd - bStart, bEnd - aStart) > Math.min(allowance, maxAllowance);
};

const isOverlapping = (a: Box, b: Box, allowance: Point) => (
  isOverlappingOnAxis(a.left, a.right, b.left, b.right, allowance.x)
  && isOverlappingOnAxis(a.top, a.bottom, b.top, b.bottom, allowance.y)
);

const isInsideBox = (point: Point, box: Box) =>
  point.x >= box.left && point.x <= box.right && point.y >= box.top && point.y <= box.bottom;

const getSlotBox = (slot: { x: number; y: number; width: number; height: number }): Box => ({
  left: slot.x,
  top: slot.y,
  right: slot.x + slot.width,
  bottom: slot.y + slot.height,
});

// 기준 칸: (끌어 놓은 칸 →) 고른 칸 → 마지막 스티커가 있는 칸 → 사진이 있는 첫 칸 → 첫 칸. 틀이 없으면 캔버스 전체입니다.
const getTargetSlotBox = ({ layout, stickers, selectedSlotId, photoSlotIds, dropCenter }: StickerPlacementOptions): Box => {
  const { slots, canvasWidth, canvasHeight } = layout;
  const lastCenter = stickers.length > 0 ? getStickerCenter(stickers[stickers.length - 1]) : null;
  const targetSlot = (dropCenter ? slots.find((slot) => isInsideBox(dropCenter, getSlotBox(slot))) : undefined)
    ?? slots.find((slot) => slot.id === selectedSlotId)
    ?? (lastCenter ? slots.find((slot) => isInsideBox(lastCenter, getSlotBox(slot))) : undefined)
    ?? slots.find((slot) => photoSlotIds.includes(slot.id))
    ?? slots[0];
  return getSlotBox(targetSlot ?? { x: 0, y: 0, width: canvasWidth, height: canvasHeight });
};

const isNearAnyCenter = (center: Point, takenCenters: Point[]) => takenCenters.some((taken) => (
  Math.abs(taken.x - center.x) < STAGGER_STEP && Math.abs(taken.y - center.y) < STAGGER_STEP
));

// 네 구석이 모두 찼을 때: 첫 자리에서 왼쪽 위로 조금씩 비키며, 다른 스티커와 가운데가 겹치지 않는 자리를 찾습니다.
const findStaggeredPosition = ({ first, limit, size, takenCenters }: {
  first: Point;
  limit: Point; // 비켜 갈 수 있는 왼쪽·위쪽 끝
  size: StickerDimensions;
  takenCenters: Point[];
}): Point | null => {
  const columnCount = Math.floor(Math.max(0, first.x - limit.x) / STAGGER_STEP) + 1;
  const rowCount = Math.floor(Math.max(0, first.y - limit.y) / STAGGER_STEP) + 1;

  for (let index = 1; index < columnCount * rowCount; index += 1) {
    const column = index % columnCount;
    const row = (column + Math.floor(index / columnCount)) % rowCount;
    const position = { x: first.x - column * STAGGER_STEP, y: first.y - row * STAGGER_STEP };
    const center = { x: position.x + size.width / 2, y: position.y + size.height / 2 };
    if (!isNearAnyCenter(center, takenCenters)) return position;
  }
  return null;
};

// 칸의 처음 자리와 끝 자리를 바깥 손잡이가 화면에 보일 만큼 안으로 밉니다. 칸 안에 머무는 것이 먼저라 좁은 칸에서는 덜 밉니다.
const pushInsideForHandles = ({ start, end, canvasEnd, handleMargin }: {
  start: number;
  end: number;
  canvasEnd: number; // 스티커가 캔버스 끝에 닿는 자리
  handleMargin: number;
}) => ({
  start: Math.max(start, Math.min(handleMargin, end)),
  end: Math.min(end, Math.max(canvasEnd - handleMargin, start)),
});

const getOverlapArea = (a: Box, b: Box) => (
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
);

// 가운데에서 양쪽 끝까지 STAGGER_STEP 간격으로 벗어나는 거리들. 0이 처음, 끝(room)이 마지막입니다.
const getCenterOffsets = (room: number): number[] => {
  const distances = Array.from({ length: Math.floor(room / STAGGER_STEP) }, (_, index) => (index + 1) * STAGGER_STEP);
  return [0, ...[...distances, room].flatMap((distance) => [distance, -distance])];
};

// 캔버스 가운데에 붙입니다. 다른 스티커가 있으면 덜 겹치는 자리, 그중 가운데에 가까운 자리, 그중 아래쪽(얼굴은 보통 위쪽) 순서로 고릅니다.
const findCenteredPosition = ({ size, layout, stickers, margin }: {
  size: StickerDimensions;
  layout: StickerPlacementOptions["layout"];
  stickers: PlacedSticker[];
  margin: number; // 캔버스 끝에서 띄우는 여백
}): Point | null => {
  const center = { x: (layout.canvasWidth - size.width) / 2, y: (layout.canvasHeight - size.height) / 2 };
  const stickerBoxes = stickers.map(getStickerBox);
  const takenCenters = stickers.map(getStickerCenter);
  let best: { position: Point; overlap: number; distance: number } | null = null;

  for (const offsetY of getCenterOffsets(Math.max(0, center.y - margin))) {
    for (const offsetX of getCenterOffsets(Math.max(0, center.x - margin))) {
      const position = { x: center.x + offsetX, y: center.y + offsetY };
      if (isNearAnyCenter({ x: position.x + size.width / 2, y: position.y + size.height / 2 }, takenCenters)) continue;
      const box = getSlotBox({ ...position, ...size });
      const overlap = Math.round(stickerBoxes.reduce((area, stickerBox) => area + getOverlapArea(box, stickerBox), 0));
      const distance = Math.round(Math.hypot(offsetX, offsetY));
      const isBetter = !best || overlap < best.overlap || (overlap === best.overlap && distance < best.distance); // 같으면 먼저 본 아래쪽·오른쪽
      if (isBetter) best = { position, overlap, distance };
    }
  }
  return best?.position ?? null;
};

// 새 스티커의 크기와 자리를 사진 칸 기준으로 정합니다. 얼굴은 보통 칸의 가운데와 위쪽에 있어 아래 구석부터 봅니다.
export function getStickerPlacement(options: StickerPlacementOptions): StickerPlacement {
  const { kind, dimensions, layout, stickers, displayScale, dropCenter, isCanvasCentered } = options;
  const slot = getTargetSlotBox(options);
  const slotWidth = slot.right - slot.left;
  const slotHeight = slot.bottom - slot.top;
  const slotShortEdge = Math.min(slotWidth, slotHeight);
  const inset = slotShortEdge * SLOT_INSET_RATIO;

  const { slotRatio, min, max } = kind === "cutout" ? CUTOUT_SIZE : DECOR_SIZE;
  const slotSize = (kind === "cutout" ? slotHeight : slotShortEdge) * slotRatio;
  const longestEdge = clamp(slotSize, min, max);
  // 최소 크기가 작은 칸(달력)보다 커지면 옆 칸과 날짜를 덮으므로, 바로 붙일 때는 칸에 들어가는 만큼만 키웁니다.
  const slotFitScale = slotSize < min && !dropCenter
    ? Math.min((slotWidth - inset * 2) / dimensions.width, (slotHeight - inset * 2) / dimensions.height)
    : Infinity;
  const scale = Math.min(1, longestEdge / Math.max(dimensions.width, dimensions.height), slotFitScale);
  const size = { width: dimensions.width * scale, height: dimensions.height * scale };
  const keepInCanvas = ({ x, y }: Point): Point => ({
    x: clamp(x, 0, Math.max(0, layout.canvasWidth - size.width)),
    y: clamp(y, 0, Math.max(0, layout.canvasHeight - size.height)),
  });

  if (dropCenter) {
    return { ...keepInCanvas({ x: dropCenter.x - size.width / 2, y: dropCenter.y - size.height / 2 }), scale };
  }

  const handleMargin = displayScale ? HANDLE_REACH / displayScale : 0;
  if (isCanvasCentered) {
    const position = findCenteredPosition({ size, layout, stickers, margin: handleMargin })
      ?? findCenteredPosition({ size, layout, stickers, margin: 0 }) // 손잡이가 보이는 자리가 다 찼으면 캔버스 끝까지 넓힘
      ?? { x: (layout.canvasWidth - size.width) / 2, y: (layout.canvasHeight - size.height) / 2 };
    return { ...position, scale };
  }

  const left = slot.left + inset;
  const top = slot.top + inset;
  const right = slot.right - inset - size.width;
  const bottom = slot.bottom - inset - size.height;
  const columns = pushInsideForHandles({ start: left, end: right, canvasEnd: layout.canvasWidth - size.width, handleMargin });
  const rows = pushInsideForHandles({ start: top, end: bottom, canvasEnd: layout.canvasHeight - size.height, handleMargin });
  const corners = [
    { x: columns.end, y: rows.end }, { x: columns.start, y: rows.end }, { x: columns.end, y: rows.start }, { x: columns.start, y: rows.start },
  ].map(keepInCanvas);

  // 손잡이 자리를 내느라 안으로 민 만큼은 옆 구석의 스티커와 겹쳐도 빈 구석으로 봅니다.
  const allowance = {
    x: Math.max(columns.start - left, right - columns.end),
    y: Math.max(rows.start - top, bottom - rows.end),
  };
  const stickerBoxes = stickers.map(getStickerBox);
  const freeCorner = corners.find((corner) => {
    const cornerBox = getSlotBox({ ...corner, ...size });
    return !stickerBoxes.some((box) => isOverlapping(cornerBox, box, allowance));
  });
  if (freeCorner) return { ...freeCorner, scale };

  const [first] = corners;
  const takenCenters = stickers.map(getStickerCenter);
  const staggered = findStaggeredPosition({ first, limit: { x: columns.start, y: rows.start }, size, takenCenters }) // 칸 안에서 먼저 찾고
    ?? findStaggeredPosition({ first, limit: { x: 0, y: 0 }, size, takenCenters }) // 칸이 좁거나 다 찼으면 캔버스 왼쪽 위까지 넓힘
    ?? findStaggeredPosition({ // 왼쪽 위로도 갈 곳이 없으면 캔버스 전체에서 찾음
      first: keepInCanvas({ x: layout.canvasWidth, y: layout.canvasHeight }), limit: { x: 0, y: 0 }, size, takenCenters,
    });
  return { ...(staggered ?? first), scale };
}

// 돌리기 손잡이를 모서리 손잡이보다 얼마나 더 띄울지(화면 px). 캔버스 끝에 자리가 모자라면 잘리지 않게 스티커 쪽으로 당기고,
// 스티커가 캔버스 끝에 붙어 있으면 스티커 가장자리 안쪽까지 당깁니다.
export function getRotateHandleOffset({ sticker, layout, displayScale }: {
  sticker: PlacedSticker & { flipX?: boolean };
  layout: Pick<EditorLayout, "canvasWidth" | "canvasHeight">;
  displayScale: number;
}): number {
  const radians = (sticker.rotation * Math.PI) / 180;
  const side = sticker.flipX ? -1 : 1; // Konva는 좌우 뒤집기를 180도 돌린 것으로 보아 손잡이를 아래쪽에 붙입니다
  const direction = { x: Math.sin(radians) * side, y: -Math.cos(radians) * side };
  const center = getStickerCenter(sticker);
  const halfHandle = HANDLE_HALF_SIZE * (Math.abs(direction.x) + Math.abs(direction.y));
  const getRoom = (position: number, size: number, step: number) => (
    Math.abs(step) < 1e-6 ? Infinity : ((step > 0 ? size - position : position) * displayScale - halfHandle) / Math.abs(step)
  );
  const room = Math.min(getRoom(center.x, layout.canvasWidth, direction.x), getRoom(center.y, layout.canvasHeight, direction.y));
  const edge = (sticker.height * sticker.scaleY * displayScale) / 2 + HANDLE_GAP;
  return clamp(room - edge, -HANDLE_REACH, ROTATE_HANDLE_OFFSET);
}

// 고른 스티커를 다른 스티커로 바로 바꿀 때, 중심 위치와 화면상 긴 변 크기를 그대로 지킵니다.
export function getReplacedStickerPlacement(
  previous: PlacedSticker,
  nextDimensions: StickerDimensions,
): Pick<PlacedSticker, "x" | "y" | "width" | "height" | "scaleX" | "scaleY"> {
  const center = getStickerCenter(previous);
  const previousLongestEdge = Math.max(previous.width * Math.abs(previous.scaleX), previous.height * Math.abs(previous.scaleY));
  const nextLongestEdge = Math.max(nextDimensions.width, nextDimensions.height);
  const nextScale = nextLongestEdge > 0 && previousLongestEdge > 0 ? previousLongestEdge / nextLongestEdge : 1;
  const radians = (previous.rotation * Math.PI) / 180;
  const halfWidth = (nextDimensions.width * nextScale) / 2;
  const halfHeight = (nextDimensions.height * nextScale) / 2;
  return {
    width: nextDimensions.width,
    height: nextDimensions.height,
    scaleX: nextScale,
    scaleY: nextScale,
    x: center.x - (halfWidth * Math.cos(radians) - halfHeight * Math.sin(radians)),
    y: center.y - (halfWidth * Math.sin(radians) + halfHeight * Math.cos(radians)),
  };
}
