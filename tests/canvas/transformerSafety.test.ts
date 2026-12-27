import test from "node:test";
import assert from "node:assert/strict";
import type Konva from "konva";
import { Transformer } from "konva/lib/shapes/Transformer.js";
import { Rect } from "konva/lib/shapes/Rect.js";

import { cleanupTransformer, guardTransformerAnchors } from "../../src/canvas/transformerSafety.ts";
import { KONVA_MOUSE_POINTER_ID } from "../../src/canvas/pointerCapture.ts";

// Konva 9.3.22의 Transformer 앵커 mouseenter/mouseout null 크래시(운영 오류 :41:14400) 회귀 시험
test("가드가 없는 Konva Transformer 앵커는 Stage에서 분리된 뒤 mouseout에서 TypeError를 던지고, guardTransformerAnchors는 이를 막는다", () => {
  const unguardedTransformer = new Transformer();
  const unguardedAnchor = unguardedTransformer.findOne("._anchor");
  assert.ok(unguardedAnchor);

  assert.throws(
    () => unguardedAnchor.fire("mouseout"),
    TypeError,
    "Konva 9.3.22 기본 앵커는 Stage가 null일 때 mouseout에서 TypeError를 던집니다",
  );

  const guardedTransformer = new Transformer();
  guardTransformerAnchors(guardedTransformer);
  // 두 번 호출해도 안전하게 멱등이어야 합니다.
  guardTransformerAnchors(guardedTransformer);

  const guardedAnchor = guardedTransformer.findOne("._anchor");
  assert.ok(guardedAnchor);

  assert.doesNotThrow(() => guardedAnchor.fire("mouseout"));
  assert.doesNotThrow(() => guardedAnchor.fire("mouseenter"));
  assert.doesNotThrow(() => guardedAnchor.fire("mousedown"));
  assert.doesNotThrow(() => guardedAnchor.fire("touchstart"));
});

test("guardTransformerAnchors는 Stage가 살아 있을 때 기존 커서 변경과 초기화를 그대로 유지한다", () => {
  const cursorStyle = { cursor: "" };
  const fakeStage = { content: { style: cursorStyle } };
  const transformer = new Transformer();
  guardTransformerAnchors(transformer);

  const anchor = transformer.findOne(".bottom-right");
  assert.ok(anchor);
  // 앵커가 살아 있는 Stage에 붙어 있는 상태를 모사합니다.
  anchor.getStage = () => fakeStage as unknown as Konva.Stage;

  anchor.fire("mouseenter");
  assert.notEqual(cursorStyle.cursor, "", "Stage가 살아 있으면 mouseenter가 커서를 설정해야 합니다");
  assert.equal((transformer as unknown as { _cursorChange?: boolean })._cursorChange, true);

  anchor.fire("mouseout");
  assert.equal(cursorStyle.cursor, "", "mouseout이 커서를 빈 값으로 되돌려야 합니다");
  assert.equal((transformer as unknown as { _cursorChange?: boolean })._cursorChange, false);

  // Stage가 사라진 뒤에도 _cursorChange만 정리하고 크래시하지 않아야 합니다.
  (transformer as unknown as { _cursorChange?: boolean })._cursorChange = true;
  anchor.getStage = () => null;
  assert.doesNotThrow(() => anchor.fire("mouseout"));
  assert.equal((transformer as unknown as { _cursorChange?: boolean })._cursorChange, false);
});

test("cleanupTransformer는 커서·포인터 묶임·호버 대상·연결 노드를 정리하고 앵커 Stage null 가드를 보장한다", () => {
  const cursorStyle = { cursor: "nwse-resize" };
  const transformer = new Transformer();
  const targetRect = new Rect({ width: 100, height: 100 });
  transformer.nodes([targetRect]);

  const anchor = transformer.findOne(".bottom-right") as Konva.Shape;
  assert.ok(anchor);

  const releasedPointerIds: number[] = [];
  anchor.hasPointerCapture = (pointerId: number) => pointerId === KONVA_MOUSE_POINTER_ID || pointerId === 7;
  anchor.releaseCapture = (pointerId: number) => {
    releasedPointerIds.push(pointerId);
  };

  const fakeStage = {
    content: { style: cursorStyle },
    mousetargetShape: anchor as Konva.Node | null,
    pointertargetShape: anchor as Konva.Node | null,
    touchtargetShape: anchor as Konva.Node | null,
  };
  transformer.getStage = () => fakeStage as unknown as Konva.Stage;
  (transformer as unknown as { _cursorChange?: boolean })._cursorChange = true;

  cleanupTransformer(transformer, [7]);

  assert.equal(cursorStyle.cursor, "", "남은 커서를 초기화해야 합니다");
  assert.equal((transformer as unknown as { _cursorChange?: boolean })._cursorChange, false);
  assert.equal(fakeStage.mousetargetShape, null, "mousetargetShape에서 앵커를 비워야 합니다");
  assert.equal(fakeStage.pointertargetShape, null, "pointertargetShape에서 앵커를 비워야 합니다");
  assert.equal(fakeStage.touchtargetShape, null, "touchtargetShape에서 앵커를 비워야 합니다");
  assert.deepEqual(releasedPointerIds.sort((a, b) => a - b), [7, KONVA_MOUSE_POINTER_ID]);
  assert.deepEqual(transformer.nodes(), []);

  // guardTransformerAnchors로 Stage null 가드가 보장되어 분리된 뒤 mouseout/mouseenter를 직접 호출해도 안전해야 합니다.
  transformer.getStage = () => null;
  anchor.getStage = () => null;
  assert.doesNotThrow(() => anchor.fire("mouseout"));
  assert.doesNotThrow(() => anchor.fire("mouseenter"));
});

test("guardTransformerAnchors는 Stage의 pointerPosition이 null인 mousedown/touchstart에서도 크래시하지 않는다", () => {
  const transformer = new Transformer();
  guardTransformerAnchors(transformer);
  const anchor = transformer.findOne(".bottom-right");
  assert.ok(anchor);
  anchor.getStage = () => ({ content: { style: { cursor: "" } }, getPointerPosition: () => null }) as unknown as Konva.Stage;

  assert.doesNotThrow(() => anchor.fire("mousedown"));
  assert.doesNotThrow(() => anchor.fire("touchstart"));
});

test("cleanupTransformer는 transformer.getStage()가 이미 null이어도 fallbackStage와 back 도형까지 정리한다", () => {
  const cursorStyle = { cursor: "nwse-resize" };
  const transformer = new Transformer();
  const backShape = transformer.findOne(".back") as Konva.Shape;
  assert.ok(backShape);

  const releasedPointerIds: number[] = [];
  backShape.hasPointerCapture = (pointerId: number) => pointerId === 11;
  backShape.releaseCapture = (pointerId: number) => {
    releasedPointerIds.push(pointerId);
  };

  const fallbackStage = {
    content: { style: cursorStyle },
    mousetargetShape: backShape as Konva.Node | null,
    pointertargetShape: null as Konva.Node | null,
    touchtargetShape: null as Konva.Node | null,
  };
  transformer.getStage = () => null;
  (transformer as unknown as { _cursorChange?: boolean })._cursorChange = true;

  cleanupTransformer(transformer, [11], fallbackStage as unknown as Konva.Stage);

  assert.equal(cursorStyle.cursor, "");
  assert.equal(fallbackStage.mousetargetShape, null);
  assert.deepEqual(releasedPointerIds, [11]);
});

test("React.StrictMode 재부착(guard → cleanup → 재연결) 뒤에도 살아 있는 Stage 앵커의 호버 커서와 분리 가드가 함께 유지된다", () => {
  const cursorStyle = { cursor: "" };
  const fakeStage = { content: { style: cursorStyle } };
  const transformer = new Transformer();
  guardTransformerAnchors(transformer);

  const anchor = transformer.findOne(".bottom-right");
  assert.ok(anchor);
  transformer.getStage = () => fakeStage as unknown as Konva.Stage;
  anchor.getStage = () => fakeStage as unknown as Konva.Stage;

  // StrictMode의 ref(node) → ref(null) → ref(node) 시뮬레이션
  cleanupTransformer(transformer, []);
  guardTransformerAnchors(transformer);

  anchor.fire("mouseenter");
  assert.notEqual(cursorStyle.cursor, "", "재부착 뒤에도 앵커 호버 커서가 살아 있어야 합니다");
  anchor.fire("mouseout");
  assert.equal(cursorStyle.cursor, "", "mouseout 시 커서가 복원되어야 합니다");

  // 실제 분리 후 유령 mouseout에도 크래시하지 않아야 합니다.
  transformer.getStage = () => null;
  anchor.getStage = () => null;
  assert.doesNotThrow(() => anchor.fire("mouseout"));
  assert.doesNotThrow(() => anchor.fire("mouseenter"));
});
