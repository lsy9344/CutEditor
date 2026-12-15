import type { FrameType } from "../types/frame";
import type { EditorLayout } from "../types/editorLayout";

type TextPosition = {
  x: number;
  y: number;
};

const DEFAULT_TEXT_POSITIONS: Partial<Record<FrameType, TextPosition>> = {
  "1l": { x: 241.5, y: 100 },
  "1f": { x: 241.5, y: 665 },
  "2h": { x: 620, y: 241.5 },
  "2v_1": { x: 241.5, y: 630 },
  "4v_1": { x: 241.5, y: 630 },
  "4v_2": { x: 241.5, y: 630 },
  "4v_3": { x: 241.5, y: 630 },
  "4v_4": { x: 241.5, y: 630 },
  "4v_5": { x: 241.5, y: 630 },
  "4v_6": { x: 241.5, y: 630 },
  "3v_1": { x: 241.5, y: 630 },
  "6v_1": { x: 241.5, y: 660 },
  "6v_2": { x: 241.5, y: 660 },
  "8v_1": { x: 241.5, y: 630 },
  "8v_2": { x: 241.5, y: 630 },
  "8v_3": { x: 241.5, y: 630 },
  "9v_1": { x: 241.5, y: 650 },
};

// 표에 없는 틀(달력 장)에서 글씨 가운데를 캔버스 아래 끝에서 띄우는 거리. 세로 프레임의 630–665와 비슷합니다.
const BOTTOM_TEXT_MARGIN = 60;

// 프레임은 id 표로 찾습니다. 표에 없는 틀은 틀의 논리 캔버스 크기로 가로 가운데·아래쪽에 놓아 글씨가 다 보이게 합니다.
export const getDefaultTextPosition = (
  layout: Pick<EditorLayout, "id" | "canvasWidth" | "canvasHeight"> | null,
): TextPosition => {
  if (!layout) {
    return { x: 10, y: 10 };
  }

  const positionsByLayoutId: Partial<Record<string, TextPosition>> = DEFAULT_TEXT_POSITIONS;
  return positionsByLayoutId[layout.id] ?? { x: layout.canvasWidth / 2, y: layout.canvasHeight - BOTTOM_TEXT_MARGIN };
};
