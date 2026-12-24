// Konva는 누른 도형에 포인터를 묶어 두고(capturePointerEventsEnabled) 캔버스 안에서 손을 뗄 때만 풉니다.
// 마우스를 캔버스 밖에서 떼면 묶임이 남고, 그 사이 손잡이(Transformer)가 사라지면
// 다음 이동 이벤트가 사라진 손잡이로 가서 오류가 납니다(운영 오류 "Cannot read properties of null").
// 그래서 창 전체에서 '놓인 포인터'를 찾아 남은 묶임을 풉니다.

// Konva가 마우스 이벤트에 붙이는 포인터 번호(Stage.setPointersPositions)
export const KONVA_MOUSE_POINTER_ID = 999;

type PointerLikeEvent = {
  type: string;
  buttons?: number;
  pointerId?: number;
  changedTouches?: ArrayLike<{ identifier: number }>;
};

const MOVE_EVENT_TYPES = ["pointermove", "mousemove"];

// 손을 뗐거나(up·cancel·touchend) 눌린 단추 없이 움직이는 포인터의 번호.
// 누른 채 움직이는 포인터는 끌기가 이어지는 중이라 빈 목록을 돌려줍니다.
export const getFreedPointerIds = (event: PointerLikeEvent): number[] => {
  if (MOVE_EVENT_TYPES.includes(event.type) && event.buttons !== 0) return [];
  if (event.type.startsWith("touch")) return Array.from(event.changedTouches ?? [], (touch) => touch.identifier);
  if (event.type.startsWith("pointer")) return event.pointerId === undefined ? [] : [event.pointerId];
  return [KONVA_MOUSE_POINTER_ID];
};
