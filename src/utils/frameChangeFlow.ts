import type { FrameType } from "../types/frame";
import type { LayoutOrientation } from "../types/editorLayout";

// 틀은 프레임 하나 또는 달력 장 하나입니다.
export type LayoutKind = "frame" | "calendar";
// 틀을 바꿀 때 사진 처리: 같은 번호 칸의 사진을 남기거나 모두 비웁니다(스펙 '틀 바꾸기 규칙').
export type PhotoHandling = "keep-same-slot" | "clear-all";
export type LayoutRef = { id: string; kind: LayoutKind }; // id: 프레임 종류 또는 달력 장 id

type LayoutSelectionDecision =
  | { kind: "activate-editor" }
  | { kind: "confirm"; photoHandling: PhotoHandling }
  | { kind: "apply"; photoHandling: PhotoHandling };

type FrameSelectionDecision =
  | { kind: "noop" }
  | { kind: "activate-editor" }
  | { kind: "confirm"; frameType: FrameType; photoHandling: PhotoHandling }
  | { kind: "apply"; frameType: FrameType; photoHandling: PhotoHandling };

type CategorySelectionOutcome = {
  nextCategory: string | null;
  nextCanvasMode: "gallery";
  autoSelectFrame: null;
};

const LEGACY_FRAME_MAP: Record<string, FrameType> = {
  "2": "2v_1",
  "2v": "2v_1",
  "4": "4v_1",
  "4v": "4v_1",
  "6": "6v_1",
  "6v": "6v_1",
  "9": "9v_1",
  "9v": "9v_1",
};

export const normalizeFrameType = (rawFrameType: string | null): FrameType | null => {
  if (!rawFrameType) return null;
  return (LEGACY_FRAME_MAP[rawFrameType] || rawFrameType) as FrameType;
};

const CALENDAR_PAGE_ID_PATTERN = /^calendar-(\d+)-([^-]+)-(\d+m)-(.+)-(\d{2})$/;

// 같은 연도·크기·개월 수·시작월의 달력 디자인끼리 바꾸는 경우인지 확인합니다(예: 2027 12개월 크레용 → 숲속 수채화).
export const isSamePeriodCalendarDesignSwap = (fromId?: string, toId?: string): boolean => {
  if (!fromId || !toId || fromId === toId) return false;
  const fromMatch = fromId.match(CALENDAR_PAGE_ID_PATTERN);
  const toMatch = toId.match(CALENDAR_PAGE_ID_PATTERN);
  if (!fromMatch || !toMatch) return false;
  return fromMatch[1] === toMatch[1]
    && fromMatch[2] === toMatch[2]
    && fromMatch[3] === toMatch[3]
    && fromMatch[5] === toMatch[5]
    && fromMatch[4] !== toMatch[4];
};

// 같은 기간·같은 칸 수의 달력 디자인 교체와 프레임이 낀 전환은 같은 번호 칸 사진을 남깁니다.
// 다른 월 범위(예: 1–3월 → 4–6월)나 다른 개월 수(예: 3개월 → 12개월) 달력으로 바꿀 때만 사진을 모두 비웁니다.
export const getPhotoHandling = ({
  fromKind,
  toKind,
  fromId,
  toId,
  fromSlotCount,
  toSlotCount,
}: {
  fromKind: LayoutKind;
  toKind: LayoutKind;
  fromId?: string;
  toId?: string;
  fromSlotCount?: number;
  toSlotCount?: number;
}): PhotoHandling => {
  if (fromKind === "calendar" && toKind === "calendar") {
    const isSameSlotCount = fromSlotCount === undefined || toSlotCount === undefined || fromSlotCount === toSlotCount;
    if (isSameSlotCount && isSamePeriodCalendarDesignSwap(fromId, toId)) {
      return "keep-same-slot";
    }
    return "clear-all";
  }
  return "keep-same-slot";
};

// 틀 고르기 판단: 같은 틀이면 편집 화면으로, 빠지는 사진이 없고 캔버스 방향 전환으로 글씨·스티커가
// 벗어날 위험이 없는 같은 종류 틀 전환은 확인 없이 바로 적용합니다.
// 사진이 빠지거나, 틀 종류(프레임↔달력)가 바뀌거나, 글씨·스티커가 있는 채 가로↔세로 방향이 바뀌면 확인창을 띄웁니다.
export const getLayoutSelectionDecision = ({
  currentLayout,
  nextLayout,
  hasContent,
  droppedPhotoCount,
  fromSlotCount,
  toSlotCount,
  fromOrientation,
  toOrientation,
  hasOverlayItems = false,
}: {
  currentLayout: LayoutRef | null;
  nextLayout: LayoutRef;
  hasContent: boolean;
  droppedPhotoCount?: number;
  fromSlotCount?: number;
  toSlotCount?: number;
  fromOrientation?: LayoutOrientation;
  toOrientation?: LayoutOrientation;
  hasOverlayItems?: boolean;
}): LayoutSelectionDecision => {
  if (currentLayout?.id === nextLayout.id) {
    return { kind: "activate-editor" };
  }

  const photoHandling = currentLayout
    ? getPhotoHandling({
      fromKind: currentLayout.kind,
      toKind: nextLayout.kind,
      fromId: currentLayout.id,
      toId: nextLayout.id,
      fromSlotCount,
      toSlotCount,
    })
    : "keep-same-slot";
  const hasOrientationSwapWithOverlay = Boolean(
    hasOverlayItems && fromOrientation && toOrientation && fromOrientation !== toOrientation,
  );
  if (currentLayout && hasContent) {
    if (
      droppedPhotoCount === 0
      && photoHandling === "keep-same-slot"
      && currentLayout.kind === nextLayout.kind
      && !hasOrientationSwapWithOverlay
    ) {
      return { kind: "apply", photoHandling };
    }
    return { kind: "confirm", photoHandling };
  }

  return { kind: "apply", photoHandling };
};

export const getFrameSelectionDecision = ({
  rawFrameType,
  currentLayout,
  hasContent,
  droppedPhotoCount,
  fromOrientation,
  toOrientation,
  hasOverlayItems,
}: {
  rawFrameType: string | null;
  currentLayout: LayoutRef | null;
  hasContent: boolean;
  droppedPhotoCount?: number;
  fromOrientation?: LayoutOrientation;
  toOrientation?: LayoutOrientation;
  hasOverlayItems?: boolean;
}): FrameSelectionDecision => {
  const frameType = normalizeFrameType(rawFrameType);
  if (!frameType) {
    return { kind: "noop" };
  }

  const decision = getLayoutSelectionDecision({
    currentLayout,
    nextLayout: { id: frameType, kind: "frame" },
    hasContent,
    droppedPhotoCount,
    fromOrientation,
    toOrientation,
    hasOverlayItems,
  });
  if (decision.kind === "activate-editor") return decision;
  return { ...decision, frameType };
};

export const hasLayoutContent = ({
  textCount,
  stickerCount,
  userImageCount,
}: {
  textCount: number;
  stickerCount: number;
  userImageCount: number;
}): boolean => textCount > 0 || stickerCount > 0 || userImageCount > 0;

export const getCategorySelectionOutcome = ({
  selectedCategory,
  category,
}: {
  selectedCategory: string | null;
  category: string;
}): CategorySelectionOutcome => {
  if (selectedCategory === category) {
    return {
      nextCategory: null,
      nextCanvasMode: "gallery",
      autoSelectFrame: null,
    };
  }

  return {
    nextCategory: category,
    nextCanvasMode: "gallery",
    autoSelectFrame: null,
  };
};
