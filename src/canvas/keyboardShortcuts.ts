import type { SlotPosition, UserImage } from "../types/frame";
import type { PhotoToolMode } from "../photo/photoTool";
import type { PhotoFit } from "../types/editorLayout";
import { getStickerBox } from "../utils/stickerSizing.ts";

type SelectableImage = Pick<UserImage, "id" | "slotId" | "x" | "y" | "scaleX" | "scaleY" | "rotation">;

type SelectionState<TImage extends SelectableImage = SelectableImage> = {
  selection: string | null;
  selectedSlot: string | null;
  userImages: TImage[];
};

type NextImageSelectionArgs = SelectionState & {
  slotOrder: string[];
  direction: 1 | -1;
};

type DisplaySize = {
  width: number;
  height: number;
};

type KeyboardMoveArgs = {
  image: SelectableImage;
  slot: SlotPosition;
  displaySize: DisplaySize;
  delta: {
    x: number;
    y: number;
  };
};

type NudgedPositionArgs = {
  x: number;
  y: number;
  delta: {
    x: number;
    y: number;
  };
};

type ScaledTransformArgs = {
  image: SelectableImage;
  scaleFactor: number;
};

type RotatedTransformArgs = {
  image: SelectableImage;
  deltaDegrees: number;
};

export const KEYBOARD_MOVE_STEP = 5;
export const KEYBOARD_MOVE_FAST_STEP = 20;
export const KEYBOARD_SCALE_FACTOR = 1.1;
export const KEYBOARD_ROTATE_STEP = 5;

export const getSelectedImageFromState = <TImage extends SelectableImage>({
  selection,
  selectedSlot,
  userImages,
}: SelectionState<TImage>): TImage | null => {
  if (selection) {
    const selectedById = userImages.find((image) => image.id === selection);
    if (selectedById) return selectedById;
  }

  if (selectedSlot) {
    return userImages.find((image) => image.slotId === selectedSlot) ?? null;
  }

  return null;
};

export const getNextImageSelection = ({
  selection,
  selectedSlot,
  slotOrder,
  userImages,
  direction,
}: NextImageSelectionArgs): { imageId: string; slotId: string } | null => {
  const imagesBySlot = new Map(userImages.map((image) => [image.slotId, image]));
  const occupiedImages = slotOrder
    .map((slotId) => imagesBySlot.get(slotId))
    .filter((image): image is SelectableImage => Boolean(image));

  if (occupiedImages.length === 0) return null;

  const currentImage = getSelectedImageFromState({ selection, selectedSlot, userImages });
  if (!currentImage) {
    return {
      imageId: occupiedImages[0].id,
      slotId: occupiedImages[0].slotId,
    };
  }

  const currentIndex = occupiedImages.findIndex((image) => image.id === currentImage.id);
  const baseIndex = currentIndex >= 0 ? currentIndex : 0;
  const nextIndex = (baseIndex + direction + occupiedImages.length) % occupiedImages.length;
  const nextImage = occupiedImages[nextIndex];

  return {
    imageId: nextImage.id,
    slotId: nextImage.slotId,
  };
};

export const getClampedKeyboardMove = ({
  image,
  slot,
  displaySize,
  delta,
}: KeyboardMoveArgs): { x: number; y: number } => {
  const scaleX = Number.isFinite(image.scaleX) ? image.scaleX : 1;
  const scaleY = Number.isFinite(image.scaleY) ? image.scaleY : 1;
  const currentX = Number.isFinite(image.x) ? image.x : 0;
  const currentY = Number.isFinite(image.y) ? image.y : 0;
  const scaledWidth = displaySize.width * scaleX;
  const scaledHeight = displaySize.height * scaleY;
  const centerOffsetX = (slot.width - displaySize.width) / 2;
  const centerOffsetY = (slot.height - displaySize.height) / 2;

  const minX = -scaledWidth - centerOffsetX;
  const maxX = slot.width - centerOffsetX;
  const minY = -scaledHeight - centerOffsetY;
  const maxY = slot.height - centerOffsetY;

  return {
    x: Math.max(minX, Math.min(maxX, currentX + delta.x)),
    y: Math.max(minY, Math.min(maxY, currentY + delta.y)),
  };
};

export const getNudgedPosition = ({
  x,
  y,
  delta,
}: NudgedPositionArgs): { x: number; y: number } => ({
  x: x + delta.x,
  y: y + delta.y,
});

export const getScaledTransform = ({
  image,
  scaleFactor,
}: ScaledTransformArgs): { scaleX: number; scaleY: number } => {
  const currentScale = Number.isFinite(image.scaleX) ? image.scaleX : 1;
  const nextScale = Math.max(0.1, currentScale * scaleFactor);

  return {
    scaleX: nextScale,
    scaleY: nextScale,
  };
};

export const getRotatedTransform = ({
  image,
  deltaDegrees,
}: RotatedTransformArgs): { rotation: number } => ({
  rotation: (Number.isFinite(image.rotation) ? image.rotation : 0) + deltaDegrees,
});

export const getContainedImageSize = (
  imageWidth: number,
  imageHeight: number,
  slotWidth: number,
  slotHeight: number,
): DisplaySize => {
  if (!imageWidth || !imageHeight || !slotWidth || !slotHeight) {
    return { width: slotWidth, height: slotHeight };
  }

  const imageAspectRatio = imageWidth / imageHeight;
  const slotAspectRatio = slotWidth / slotHeight;

  let width = slotWidth;
  let height = slotHeight;

  if (imageAspectRatio > slotAspectRatio) {
    height = slotWidth / imageAspectRatio;
  } else {
    width = slotHeight * imageAspectRatio;
  }

  return { width, height };
};

// 칸을 꽉 채우는 크기: 사진 비율을 지키며 칸보다 작지 않게 키우고, 넘치는 부분은 칸에서 잘립니다.
export const getCoveredImageSize = (
  imageWidth: number,
  imageHeight: number,
  slotWidth: number,
  slotHeight: number,
): DisplaySize => {
  if (!imageWidth || !imageHeight || !slotWidth || !slotHeight) {
    return { width: slotWidth, height: slotHeight };
  }

  const imageAspectRatio = imageWidth / imageHeight;
  const slotAspectRatio = slotWidth / slotHeight;

  if (imageAspectRatio > slotAspectRatio) {
    return { width: slotHeight * imageAspectRatio, height: slotHeight };
  }

  return { width: slotWidth, height: slotWidth / imageAspectRatio };
};

// 칸 안 사진의 기준 크기(배율 1)는 틀의 맞춤 방식을 따릅니다. 그리기·끌기·지우기·누끼가 모두 이 값을 씁니다.
export const getFittedImageSize = (
  photoFit: PhotoFit,
  imageWidth: number,
  imageHeight: number,
  slotWidth: number,
  slotHeight: number,
): DisplaySize => (
  photoFit === "cover"
    ? getCoveredImageSize(imageWidth, imageHeight, slotWidth, slotHeight)
    : getContainedImageSize(imageWidth, imageHeight, slotWidth, slotHeight)
);

// 사진과 스티커가 함께 쓰는 위치·크기·회전 값(설계 7.1)
type TransformItem = Pick<SelectableImage, "x" | "y" | "scaleX" | "scaleY" | "rotation">;

type CenterRotatedTransformArgs = {
  image: TransformItem;
  displaySize: DisplaySize;
  deltaDegrees: number;
};

type CenterScaledTransformArgs = {
  item: TransformItem;
  size: DisplaySize;
  scaleFactor: number;
  canvasSize: DisplaySize; // 키울 때 이 안에 남깁니다
};

const finiteOr = (value: number, fallback: number): number => (Number.isFinite(value) ? value : fallback);

const rotateVector = (vector: { x: number; y: number }, degrees: number) => {
  const radians = (degrees * Math.PI) / 180;
  return {
    x: vector.x * Math.cos(radians) - vector.y * Math.sin(radians),
    y: vector.x * Math.sin(radians) + vector.y * Math.cos(radians),
  };
};

// Konva는 사진·스티커를 왼쪽 위 기준으로 돌리므로, 가운데가 제자리에 있도록 x, y를 함께 옮깁니다.
export const getCenterRotatedTransform = ({
  image,
  displaySize,
  deltaDegrees,
}: CenterRotatedTransformArgs): { x: number; y: number; rotation: number } => {
  const x = finiteOr(image.x, 0);
  const y = finiteOr(image.y, 0);
  const scaleX = finiteOr(image.scaleX, 1);
  const scaleY = finiteOr(image.scaleY, 1);
  const rotation = finiteOr(image.rotation, 0);
  const halfSize = { x: (scaleX * displaySize.width) / 2, y: (scaleY * displaySize.height) / 2 };
  const before = rotateVector(halfSize, rotation);
  const nextRotation = rotation + deltaDegrees;
  const after = rotateVector(halfSize, nextRotation);

  return { x: x + before.x - after.x, y: y + before.y - after.y, rotation: nextRotation };
};

// 줄이기가 멈추는 긴 변(캔버스 논리 px). 오린 사진은 원본이 커서 배율이 아니라 보이는 크기로 봅니다.
const MIN_SCALED_LONGEST_EDGE = 20;

// 가운데와 가로세로 비율을 지키며 크기를 바꿉니다. 이미 최소보다 작으면 더 줄이지 않습니다.
// 키워서 캔버스를 벗어나면 안으로 옮기고, 옮겨도 다 들어오지 않는 크기로는 키우지 않습니다.
// 손님이 이미 밖으로 걸쳐 놓은 쪽은 걸친 만큼을 그대로 둡니다.
export const getCenterScaledTransform = ({
  item,
  size,
  scaleFactor,
  canvasSize,
}: CenterScaledTransformArgs): { x: number; y: number; scaleX: number; scaleY: number } => {
  const x = finiteOr(item.x, 0);
  const y = finiteOr(item.y, 0);
  const scaleX = finiteOr(item.scaleX, 1);
  const scaleY = finiteOr(item.scaleY, 1);
  const rotation = finiteOr(item.rotation, 0);
  const longestEdge = Math.max(scaleX * size.width, scaleY * size.height);
  const box = getStickerBox({ ...size, x, y, scaleX, scaleY, rotation });
  const bounds = {
    left: Math.min(0, box.left),
    top: Math.min(0, box.top),
    right: Math.max(canvasSize.width, box.right),
    bottom: Math.max(canvasSize.height, box.bottom),
  };
  const largestFactor = Math.min(
    (bounds.right - bounds.left) / (box.right - box.left),
    (bounds.bottom - bounds.top) / (box.bottom - box.top),
  );
  const smallestFactor = Math.min(1, MIN_SCALED_LONGEST_EDGE / longestEdge);
  const appliedFactor = Math.max(smallestFactor, Math.min(scaleFactor, largestFactor));
  if (Math.abs(appliedFactor - 1) < 1e-6) return { x, y, scaleX, scaleY }; // 더 바꿀 수 없으면 값이 그대로라 기록도 늘지 않습니다

  const nextScaleX = scaleX * appliedFactor;
  const nextScaleY = scaleY * appliedFactor;
  const before = rotateVector({ x: (scaleX * size.width) / 2, y: (scaleY * size.height) / 2 }, rotation);
  const after = rotateVector({ x: (nextScaleX * size.width) / 2, y: (nextScaleY * size.height) / 2 }, rotation);
  const centered = { x: x + before.x - after.x, y: y + before.y - after.y };
  const nextBox = getStickerBox({ ...size, ...centered, scaleX: nextScaleX, scaleY: nextScaleY, rotation });

  return {
    x: centered.x + Math.max(0, bounds.left - nextBox.left) - Math.max(0, nextBox.right - bounds.right),
    y: centered.y + Math.max(0, bounds.top - nextBox.top) - Math.max(0, nextBox.bottom - bounds.bottom),
    scaleX: nextScaleX,
    scaleY: nextScaleY,
  };
};

export const isActivationKey = (key: string): boolean => key === "Enter" || key === " ";

// 마지막 사진에서 앞으로, 첫 사진(또는 선택 없음)에서 뒤로 가면 캔버스 밖으로 포커스를 넘깁니다.
export const isTabLeavingImages = ({
  selection,
  selectedSlot,
  slotOrder,
  userImages,
  direction,
}: NextImageSelectionArgs): boolean => {
  const imagesBySlot = new Map(userImages.map((image) => [image.slotId, image]));
  const occupiedImages = slotOrder
    .map((slotId) => imagesBySlot.get(slotId))
    .filter((image): image is SelectableImage => Boolean(image));

  if (occupiedImages.length === 0) return true;

  const currentImage = getSelectedImageFromState({ selection, selectedSlot, userImages });
  if (!currentImage) return direction === -1;

  const currentIndex = occupiedImages.findIndex((image) => image.id === currentImage.id);
  if (currentIndex < 0) return direction === -1;

  return direction === 1 ? currentIndex === occupiedImages.length - 1 : currentIndex === 0;
};

export const getScalePercent = (scaleX: number): number => (Number.isFinite(scaleX) ? Math.round(scaleX * 100) : 100);

export const getScaleFromPercent = (percent: number): number | null => {
  if (!Number.isFinite(percent) || percent <= 0) return null;
  return Math.max(0.1, percent / 100);
};

// 각도 숫자 입력의 값(valueAsNumber)을 적용할 정수 각도로 바꿉니다. 빈 칸이나 숫자가 아닌 입력은 null이라 무시합니다(설계 8.2, UP-6).
export const getAngleInputDegrees = (value: number): number | null => (Number.isFinite(value) ? Math.round(value) : null);

// 각도 칸에 쓰는 중인 글자는 어느 대상(스티커·글씨)에 쓴 것인지와 함께 들고 있습니다.
export type AngleDraft = { targetId: string; text: string };

// 각도 칸에 보일 값. 임시값은 같은 대상에 쓴 것일 때만 쓰고, 대상이 바뀌었으면 버리고 새 대상의 각도를 보입니다(UX5-6).
export const getAngleInputValue = ({
  draft,
  targetId,
  rotation,
}: {
  draft: AngleDraft | null;
  targetId: string | null;
  rotation: number;
}): string => (draft !== null && draft.targetId === targetId ? draft.text : String(Math.round(rotation)));

export type CanvasEscapeAction = "end-erase-mode" | "end-pick-mode" | "clear-selection";

// 고르기 모드의 첫 고르기는 선택이 이미 비어 있어 선택 해제로는 끝나지 않으므로 고르기를 끝냅니다(2단계 1.6 다름 12).
export const getCanvasEscapeAction = (toolMode: PhotoToolMode): CanvasEscapeAction => {
  if (toolMode === "erase-photo") return "end-erase-mode";
  if (toolMode === "pick-point") return "end-pick-mode";
  return "clear-selection";
};

export type ControlPanelEscapeAction = "end-erase-mode" | "end-pick-mode" | "none";

// 제어판(예: [취소]에 포커스)에서 누른 Esc. 캔버스 처리기가 받지 못하므로 따로 정합니다(Codex 필수 6).
export const getControlPanelEscapeAction = (toolMode: PhotoToolMode): ControlPanelEscapeAction => {
  if (toolMode === "erase-photo") return "end-erase-mode";
  if (toolMode === "pick-point") return "end-pick-mode";
  return "none";
};
