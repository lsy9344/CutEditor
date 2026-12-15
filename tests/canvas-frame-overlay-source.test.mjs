import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

import { getFrameEditorLayout } from "../src/types/editorLayout.ts";
import { FRAME_LAYOUTS } from "../src/types/frame.ts";

test("CanvasStage는 popover 이미지를 프레임 오버레이 후보에 포함하지 않는다", () => {
  const source = readFileSync("src/canvas/CanvasStage.tsx", "utf8");
  assert.match(source, /const sources = selectedLayout\.overlay\.sources;/);

  for (const frameType of Object.keys(FRAME_LAYOUTS)) {
    const { sources } = getFrameEditorLayout(frameType).overlay;
    assert.equal(sources[0], FRAME_LAYOUTS[frameType].imagePath, frameType);
    assert.ok(sources.includes(`/frame/${frameType}.png`), frameType);
    assert.ok(sources.every((candidate) => !candidate.startsWith("/popover/")), frameType);
  }
});

test("4컷 세로 1 프레임 오버레이 파일은 CanvasStage가 기대하는 이름으로 존재한다", () => {
  assert.ok(getFrameEditorLayout("4v_1").overlay.sources.includes("/frame/4_v_1.png"));
  assert.equal(existsSync("public/frame/4_v_1.png"), true);
});
