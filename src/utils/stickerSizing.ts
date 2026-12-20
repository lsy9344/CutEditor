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
  dropCenter?: Point | null; // 끌어 놓은 점. 있으면 구석을 찾지 않고 이 점을 가운데로 붙입니다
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
const STAGGER_STEP = 16; // 네 구석이 모두 찼을 때 비켜 놓는 간격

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

export async function loadStickerDimensions(
  src: string,
  options: LoadStickerDimensionsOptions,
): Promise<StickerDimensions> {
  const fallback = {
    width: options.fallbackWidth,
    height: options.fallbackHeight,
  };

  try {
    const imageLoader = options.imageLoader ?? loadImageDimensionsInBrowser;
    const candidates = getStickerAssetCandidates(src);
    let dimensions: StickerDimensions | null = null;

    for (const candidate of candidates) {
      try {
        dimensions = await imageLoader(candidate);
        break;
      } catch {
        // 다음 대체 자산을 시도한다.
      }
    }

    if (!dimensions) {
      return fallback;
    }

    if (!isValidDimension(dimensions.width) || !isValidDimension(dimensions.height)) {
      return fallback;
    }

    return dimensions;
  } catch {
    return fallback;
  }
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
const getStickerBox = (sticker: PlacedSticker): Box => {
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

const isOverlapping = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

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
    const isTaken = takenCenters.some((taken) => (
      Math.abs(taken.x - center.x) < STAGGER_STEP && Math.abs(taken.y - center.y) < STAGGER_STEP
    ));
    if (!isTaken) return position;
  }
  return null;
};

// 새 스티커의 크기와 자리를 사진 칸 기준으로 정합니다. 얼굴은 보통 칸의 가운데와 위쪽에 있어 아래 구석부터 봅니다.
export function getStickerPlacement(options: StickerPlacementOptions): StickerPlacement {
  const { kind, dimensions, layout, stickers, dropCenter } = options;
  const slot = getTargetSlotBox(options);
  const slotWidth = slot.right - slot.left;
  const slotHeight = slot.bottom - slot.top;
  const slotShortEdge = Math.min(slotWidth, slotHeight);

  const { slotRatio, min, max } = kind === "cutout" ? CUTOUT_SIZE : DECOR_SIZE;
  const longestEdge = clamp((kind === "cutout" ? slotHeight : slotShortEdge) * slotRatio, min, max);
  const scale = Math.min(1, longestEdge / Math.max(dimensions.width, dimensions.height));
  const size = { width: dimensions.width * scale, height: dimensions.height * scale };

  if (dropCenter) {
    return {
      x: clamp(dropCenter.x, 0, layout.canvasWidth) - size.width / 2,
      y: clamp(dropCenter.y, 0, layout.canvasHeight) - size.height / 2,
      scale,
    };
  }

  const keepInCanvas = ({ x, y }: Point): Point => ({
    x: clamp(x, 0, Math.max(0, layout.canvasWidth - size.width)),
    y: clamp(y, 0, Math.max(0, layout.canvasHeight - size.height)),
  });
  const inset = slotShortEdge * SLOT_INSET_RATIO;
  const left = slot.left + inset;
  const top = slot.top + inset;
  const right = slot.right - inset - size.width;
  const bottom = slot.bottom - inset - size.height;
  const corners = [{ x: right, y: bottom }, { x: left, y: bottom }, { x: right, y: top }, { x: left, y: top }].map(keepInCanvas);

  const stickerBoxes = stickers.map(getStickerBox);
  const freeCorner = corners.find((corner) => {
    const cornerBox = getSlotBox({ ...corner, ...size });
    return !stickerBoxes.some((box) => isOverlapping(cornerBox, box));
  });
  if (freeCorner) return { ...freeCorner, scale };

  const [first] = corners;
  const takenCenters = stickers.map(getStickerCenter);
  const staggered = findStaggeredPosition({ first, limit: { x: left, y: top }, size, takenCenters }) // 칸 안에서 먼저 찾고
    ?? findStaggeredPosition({ first, limit: { x: 0, y: 0 }, size, takenCenters }); // 칸이 좁거나 다 찼으면 캔버스까지 넓힘
  return { ...(staggered ?? first), scale };
}
