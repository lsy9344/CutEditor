// 스티커 목록에서 캔버스로 끌어 놓을 때 스티커 이름(목록의 key)을 담는 전용 형식.
// 브라우저가 그림을 파일로도 넘길 수 있어, 캔버스는 파일보다 이 형식을 먼저 봅니다.
export const STICKER_DRAG_TYPE = "application/x-cuteditor-sticker";

export type CanvasPoint = { x: number; y: number };

// 놓은 화면 위치를 캔버스 논리 좌표로 바꿉니다.
export const getCanvasDropPoint = ({ clientX, clientY, stageRect, stageView }: {
  clientX: number;
  clientY: number;
  stageRect: { left: number; top: number };
  stageView: { scale: number; x: number; y: number };
}): CanvasPoint => ({
  x: (clientX - stageRect.left - stageView.x) / stageView.scale,
  y: (clientY - stageRect.top - stageView.y) / stageView.scale,
});
