import type { BrushStroke } from "./photoEdits.ts";

export type PhotoToolMode = "none" | "erase-photo" | "erase-cutout" | "pick-point";
export type BrushSize = "small" | "medium" | "large";

export const BRUSH_SCREEN_RADIUS: Record<BrushSize, number> = {
  small: 8,
  medium: 16,
  large: 28,
};

export const BRUSH_SIZE_OPTIONS: { size: BrushSize; label: string }[] = [
  { size: "small", label: "작게" },
  { size: "medium", label: "보통" },
  { size: "large", label: "크게" },
];

export const ERASE_PREVIEW_COLOR = "rgba(255,107,53,0.5)";
export const BRUSH_CURSOR_FILL_COLOR = "rgba(255,107,53,0.25)"; // 미리보기 획과 같은 색, 더 옅게
export const BRUSH_CURSOR_STROKE_COLOR = "#000";

export function getLocalBrushRadius(screenRadius: number, absoluteScaleX: number): number {
  return screenRadius / Math.abs(absoluteScaleX);
}

export function isBrushPointerStart(pointerType: string, isPrimary: boolean, button: number): boolean {
  if (!isPrimary) return false;
  return pointerType !== "mouse" || button === 0;
}

export function toNormalizedStroke(
  localPoints: number[],
  displayWidth: number,
  displayHeight: number,
  localRadius: number,
): BrushStroke | null {
  const points: number[] = [];
  for (let index = 0; index + 1 < localPoints.length; index += 2) {
    const x = localPoints[index] / displayWidth;
    const y = localPoints[index + 1] / displayHeight;
    if (x < 0 || x > 1 || y < 0 || y > 1) continue;
    points.push(x, y);
  }
  if (points.length === 0) return null;
  return { points, radius: localRadius / displayWidth };
}

// 사진 지우기 모드를 지킬지 정합니다(SP-1). 들어갈 때 고른 사진(소유 사진)이
// 지금도 실제로 골라져 있고 문서에 남아 있을 때만 지킵니다.
export function shouldKeepPhotoEraseMode({
  eraseOwnerImageId,
  selectedImageId,
  userImages,
}: {
  eraseOwnerImageId: string | null;
  selectedImageId: string | null;
  userImages: ReadonlyArray<{ id: string }>;
}): boolean {
  if (!eraseOwnerImageId || selectedImageId !== eraseOwnerImageId) return false;
  return userImages.some((image) => image.id === eraseOwnerImageId);
}

export type CutoutPickOwner = { sourceImageId: string; stickerId: string | null; layoutId: string | null }; // layoutId: 고른 틀(프레임 종류 또는 달력 장 id)

// 고르기 모드를 남길지(Codex 필수 5). 첫 고르기는 선택이 비어 있을 때, 다시 고르기는 그 스티커가 선택돼 있을 때만, 둘 다 주인 사진이 칸에 있을 때만 남깁니다.
// 틀(프레임·달력 장)이 바뀌었거나 캔버스가 보이지 않으면(프레임 갤러리) 끝냅니다. 프레임을 바꿔도 원본 칸과 선택 null이 그대로일 수 있어서입니다(Codex 2차 필수 7).
export function shouldKeepCutoutPickMode({
  owner,
  selection,
  userImages,
  layoutId,
  isCanvasVisible,
}: {
  owner: CutoutPickOwner | null;
  selection: string | null;
  userImages: ReadonlyArray<{ id: string }>;
  layoutId: string | null;
  isCanvasVisible: boolean;
}): boolean {
  if (!owner || !isCanvasVisible || owner.layoutId !== layoutId) return false;
  if (selection !== owner.stickerId) return false;
  return userImages.some((image) => image.id === owner.sourceImageId);
}

// components.css에서 제어판·캔버스 배치와 제어판 보통 폭을 바꾸는 미디어 조건입니다(보정표 D-13).
// 세로 휴대폰의 붙박이 캔버스, 768px 이하의 세로 쌓기·제어판 전체 폭, 낮은 가로 화면의 가로 배치입니다.
export const LAYOUT_MEDIA_QUERIES = {
  isMobilePortrait: "(max-width: 768px) and (orientation: portrait)",
  isNarrow: "(max-width: 768px)",
  isShortLandscape: "(orientation: landscape) and (max-height: 500px)",
} as const;

export type LayoutMediaMatches = Record<keyof typeof LAYOUT_MEDIA_QUERIES, boolean>;

const LAYOUT_MEDIA_KEYS = Object.keys(LAYOUT_MEDIA_QUERIES) as Array<keyof typeof LAYOUT_MEDIA_QUERIES>;

// 휴대폰·데스크톱 배치나 위 배치 미디어 조건이 바뀌면 보통 상태의 제어판 폭이 달라지므로
// 사진 지우기 모드를 끝낼지 정합니다(D-6, ST1-1, D-13). 판단 방식은 shouldCloseMobileSheet와 같습니다.
export function shouldEndPhotoEraseOnLayoutChange({
  wasMobileEditor,
  isMobileEditor,
  wasLayoutMedia,
  layoutMedia,
  isPhotoEraseMode,
}: {
  wasMobileEditor: boolean;
  isMobileEditor: boolean;
  wasLayoutMedia: LayoutMediaMatches;
  layoutMedia: LayoutMediaMatches;
  isPhotoEraseMode: boolean;
}): boolean {
  if (!isPhotoEraseMode) return false;
  if (wasMobileEditor !== isMobileEditor) return true;
  return LAYOUT_MEDIA_KEYS.some((key) => wasLayoutMedia[key] !== layoutMedia[key]);
}

export const DEFAULT_MEDIUM_BRUSH_MIN_PHOTO_WIDTH = 320;

// 지우기 모드에 들어갈 때의 붓 기본 크기(설계 9.5). 확대된 사진의 화면 폭(px)이 좁으면 작게로 시작합니다.
export function getDefaultBrushSize(visiblePhotoWidthPx: number): BrushSize {
  if (!Number.isFinite(visiblePhotoWidthPx)) return "small";
  return visiblePhotoWidthPx >= DEFAULT_MEDIUM_BRUSH_MIN_PHOTO_WIDTH ? "medium" : "small";
}

// 사진 가로 구간과 칸이 겹치는 폭(설계 9.5, SP-9). 같은 좌표계(캔버스 좌표)의 값을 받습니다. 회전은 무시합니다.
// photoWidth가 음수(좌우 뒤집힘)여도 구간으로 바꿔 셉니다.
export function getVisiblePhotoSpanWidth({
  photoLeft,
  photoWidth,
  slotLeft,
  slotWidth,
}: {
  photoLeft: number;
  photoWidth: number;
  slotLeft: number;
  slotWidth: number;
}): number {
  if ([photoLeft, photoWidth, slotLeft, slotWidth].some((value) => !Number.isFinite(value))) return Number.NaN;
  const photoStart = Math.min(photoLeft, photoLeft + photoWidth);
  const photoEnd = Math.max(photoLeft, photoLeft + photoWidth);
  return Math.max(0, Math.min(photoEnd, slotLeft + slotWidth) - Math.max(photoStart, slotLeft));
}
