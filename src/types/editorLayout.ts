import { FRAME_LAYOUTS, type FrameType, type SlotPosition } from "./frame.ts";
import type { CalendarPage } from "../templates/calendarCatalog.ts";

// 편집기가 고른 틀(프레임 하나 또는 달력 장 하나)의 성질입니다(ADR 0001).
// 캔버스·저장·글씨·튜토리얼은 프레임 이름 대신 이 성질을 봅니다.

export type LayoutOrientation = "horizontal" | "vertical";

// contain: 사진 전체가 보이게, cover: 칸을 꽉 채우게
export type PhotoFit = "contain" | "cover";

export type EditorLayout = {
  id: string; // 프레임은 프레임 종류, 달력 장은 장 id
  label: string;
  slots: SlotPosition[];
  canvasWidth: number;
  canvasHeight: number;
  orientation: LayoutOrientation;
  overlay: {
    sources: string[]; // 앞에서부터 읽어 보고 처음 읽힌 그림을 씁니다
    paintsFrameColor: boolean; // 흰색에 가까운 화소를 프레임 색으로 칠하는지
    isAbovePhotos: boolean; // 사진 위에 얹는지(달력). 프레임 그림은 사진 아래에 그립니다.
  };
  slotBackgroundColor: string | null; // 칸 밑에 까는 색. 없으면 null
  isFrameColorLocked: boolean; // 손님이 프레임 색을 바꿀 수 없는 틀
  photoFit: PhotoFit;
};

const toLegacyFrameFileName = (frameType: FrameType): string | null => {
  if (frameType === "1l") return "1_l";
  if (frameType === "1f") return "1_v";

  const parsed = frameType.match(/^(\d+)([a-z])(?:_(\d+))?$/i);
  if (!parsed) return null;

  const [, cutCount, orientation, variant] = parsed;
  const suffix = variant ? `_${variant}` : "";
  return `${cutCount}_${orientation.toLowerCase()}${suffix}`;
};

const buildFrameImageCandidates = (frameType: FrameType, primaryPath: string): string[] => {
  const candidates = new Set<string>([
    primaryPath,
    `/frame/${frameType}.png`,
  ]);

  const legacyFileName = toLegacyFrameFileName(frameType);
  if (legacyFileName) {
    candidates.add(`/frame/${legacyFileName}.png`);
  }

  return Array.from(candidates);
};

const toFrameEditorLayout = (frameType: FrameType): EditorLayout => {
  const frameLayout = FRAME_LAYOUTS[frameType];

  return {
    id: frameType,
    label: frameLayout.name,
    slots: frameLayout.slots,
    canvasWidth: frameLayout.canvasWidth,
    canvasHeight: frameLayout.canvasHeight,
    // 프레임 이름 끝 글자 h가 가로입니다.
    orientation: /h$/i.test(frameType) ? "horizontal" : "vertical",
    overlay: {
      sources: buildFrameImageCandidates(frameType, frameLayout.imagePath),
      paintsFrameColor: true,
      isAbovePhotos: false,
    },
    slotBackgroundColor: null,
    // 1컷 '사진에 글씨새기기'만 프레임 색을 바꿀 수 없습니다.
    isFrameColorLocked: frameType === "1l",
    photoFit: "contain",
  };
};

// 캔버스가 틀이 바뀐 줄 알고 그림을 다시 받지 않도록 프레임마다 한 번만 만듭니다.
const FRAME_EDITOR_LAYOUTS = Object.fromEntries(
  (Object.keys(FRAME_LAYOUTS) as FrameType[]).map((frameType) => [frameType, toFrameEditorLayout(frameType)]),
) as Record<FrameType, EditorLayout>;

export const getFrameEditorLayout = (frameType: FrameType): EditorLayout => FRAME_EDITOR_LAYOUTS[frameType];

// 불러온 달력 장: 고르기 목록의 장과 그 장 JSON을 바꾼 틀입니다. 틀은 한 번 만든 객체를 그대로 씁니다.
export type CalendarPageChoice = { kind: "calendar"; page: CalendarPage; layout: EditorLayout };

// 손님이 고르려는 틀: 프레임 종류 하나 또는 불러온 달력 장 하나
export type LayoutTarget = { kind: "frame"; frameType: FrameType } | CalendarPageChoice;

export const getLayoutTargetLayout = (target: LayoutTarget): EditorLayout =>
  target.kind === "frame" ? getFrameEditorLayout(target.frameType) : target.layout;
