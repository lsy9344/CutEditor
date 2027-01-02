import test from "node:test";
import assert from "node:assert/strict";

import { getFrameEditorLayout } from "../../src/types/editorLayout.ts";
import type { FrameType } from "../../src/types/frame.ts";

const ALL_FRAME_TYPES: FrameType[] = [
  "1l", "1f", "2h", "2v_1", "3v_1",
  "4v_1", "4v_2", "4v_3", "4v_4", "4v_5", "4v_6",
  "6v_1", "6v_2", "8v_1", "8v_2", "8v_3", "9v_1",
];

test("프레임의 틀은 프레임 종류를 id로, 프레임 이름을 이름표로 가진다", () => {
  const layout = getFrameEditorLayout("4v_1");

  assert.equal(layout.id, "4v_1");
  assert.equal(layout.label, "4컷 세로 1");
});

test("프레임의 틀은 지금 칸 목록과 논리 캔버스 크기를 그대로 가진다", () => {
  const vertical = getFrameEditorLayout("4v_1");
  assert.equal(vertical.canvasWidth, 480);
  assert.equal(vertical.canvasHeight, 720);
  assert.deepEqual(vertical.slots.map((slot) => slot.id), ["slot-1", "slot-2", "slot-3", "slot-4"]);

  const horizontal = getFrameEditorLayout("2h");
  assert.equal(horizontal.canvasWidth, 720);
  assert.equal(horizontal.canvasHeight, 480);
  assert.equal(horizontal.slots.length, 2);
});

test("방향은 이름 끝 글자 h 규칙과 같다: 2컷 가로만 가로이고 나머지는 세로다", () => {
  for (const frameType of ALL_FRAME_TYPES) {
    const expected = frameType === "2h" ? "horizontal" : "vertical";
    assert.equal(getFrameEditorLayout(frameType).orientation, expected, frameType);
  }
});

test("프레임 색 잠금은 1컷 '사진에 글씨새기기'(1l)만 해당한다", () => {
  for (const frameType of ALL_FRAME_TYPES) {
    assert.equal(getFrameEditorLayout(frameType).isFrameColorLocked, frameType === "1l", frameType);
  }
});

test("프레임은 모두 사진 전체 보이기로 맞추고, 칸 밑 배경색 없이 오버레이를 사진 아래에 두고 프레임 색으로 칠한다", () => {
  for (const frameType of ALL_FRAME_TYPES) {
    const layout = getFrameEditorLayout(frameType);
    assert.equal(layout.photoFit, "contain", frameType);
    assert.equal(layout.slotBackgroundColor, null, frameType);
    assert.equal(layout.overlay.paintsFrameColor, true, frameType);
    assert.equal(layout.overlay.isAbovePhotos, false, frameType);
  }
});

test("오버레이 후보는 프레임 그림 경로, /frame/종류.png, 옛 파일 이름 순이고 팝오버 그림은 넣지 않는다", () => {
  assert.deepEqual(getFrameEditorLayout("4v_1").overlay.sources, ["/frame/4_v_1.png", "/frame/4v_1.png"]);
  assert.deepEqual(getFrameEditorLayout("1l").overlay.sources, ["/frame/4_v_1.png", "/frame/1l.png", "/frame/1_l.png"]);
  assert.deepEqual(getFrameEditorLayout("2v_1").overlay.sources, ["/frame/4_v_1.png", "/frame/2v_1.png", "/frame/2_v_1.png"]);

  for (const frameType of ALL_FRAME_TYPES) {
    for (const source of getFrameEditorLayout(frameType).overlay.sources) {
      assert.doesNotMatch(source, /\/popover\//, frameType);
    }
  }
});

test("같은 프레임은 늘 같은 틀 객체를 돌려준다(캔버스가 틀이 바뀐 줄 알고 그림을 다시 받지 않게)", () => {
  assert.equal(getFrameEditorLayout("4v_1"), getFrameEditorLayout("4v_1"));
});
