import type { FrameType } from "../types/frame";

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

// 고른 틀의 id로 찾습니다. 표에 없는 틀(달력 장 등)은 왼쪽 위입니다.
export const getDefaultTextPosition = (layoutId: string | null): TextPosition => {
  if (!layoutId) {
    return { x: 10, y: 10 };
  }

  const positionsByLayoutId: Partial<Record<string, TextPosition>> = DEFAULT_TEXT_POSITIONS;
  return positionsByLayoutId[layoutId] ?? { x: 10, y: 10 };
};
