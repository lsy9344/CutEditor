import type { FrameType } from "../types/frame";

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

// 달력 장끼리만 사진을 모두 비웁니다. 프레임이 끼면 같은 번호 칸을 남깁니다(결정 Q11·Q15·Q22).
export const getPhotoHandling = ({ fromKind, toKind }: { fromKind: LayoutKind; toKind: LayoutKind }): PhotoHandling =>
  fromKind === "calendar" && toKind === "calendar" ? "clear-all" : "keep-same-slot";

// 틀 고르기 판단: 같은 틀이면 편집 화면으로, 내용이 있으면 확인, 없으면 바로 적용합니다.
export const getLayoutSelectionDecision = ({
  currentLayout,
  nextLayout,
  hasContent,
}: {
  currentLayout: LayoutRef | null;
  nextLayout: LayoutRef;
  hasContent: boolean;
}): LayoutSelectionDecision => {
  if (currentLayout?.id === nextLayout.id) {
    return { kind: "activate-editor" };
  }

  const photoHandling = currentLayout
    ? getPhotoHandling({ fromKind: currentLayout.kind, toKind: nextLayout.kind })
    : "keep-same-slot";
  if (currentLayout && hasContent) {
    return { kind: "confirm", photoHandling };
  }

  return { kind: "apply", photoHandling };
};

export const getFrameSelectionDecision = ({
  rawFrameType,
  currentLayout,
  hasContent,
}: {
  rawFrameType: string | null;
  currentLayout: LayoutRef | null;
  hasContent: boolean;
}): FrameSelectionDecision => {
  const frameType = normalizeFrameType(rawFrameType);
  if (!frameType) {
    return { kind: "noop" };
  }

  const decision = getLayoutSelectionDecision({ currentLayout, nextLayout: { id: frameType, kind: "frame" }, hasContent });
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
