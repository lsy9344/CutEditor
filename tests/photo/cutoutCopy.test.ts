import test from "node:test";
import assert from "node:assert/strict";

import { CUTOUT_COPY } from "../../src/photo/cutoutCopy.ts";

test("흰 테두리는 켜짐/꺼짐 없이 한 이름만 쓴다", () => {
  assert.equal(CUTOUT_COPY.outline, "흰 테두리");
  assert.equal("outlineOn" in CUTOUT_COPY, false);
  assert.equal("outlineOff" in CUTOUT_COPY, false);
});

test("손님 문구에 누끼·사물과 옛 사람 전용 안내가 없고 두 칸 이름이 있다", () => {
  const copyTexts = Object.values(CUTOUT_COPY).map((value) => (typeof value === "function" ? value(2) : value));
  for (const copyText of copyTexts) {
    assert.ok(!copyText.includes("누끼"), `손님 문구에 '누끼'가 있습니다: ${copyText}`);
    assert.ok(!copyText.includes("사물"), `손님 문구에 '사물'이 있습니다: ${copyText}`);
    assert.ok(!copyText.includes("사람을 찾지 못했어요"), `옛 사람 전용 안내가 있습니다: ${copyText}`);
  }
  assert.equal(CUTOUT_COPY.subjectPerson, "사람");
  assert.equal(CUTOUT_COPY.subjectThing, "반려동물·물건");
});

test("내 사진 스티커 패널은 무엇을 오릴지, 그다음 사진을 누르라고 안내한다", () => {
  assert.equal(CUTOUT_COPY.stepSubject, "무엇을 오릴까요?");
  assert.equal(CUTOUT_COPY.stepPhoto, "사진을 누르면 스티커가 돼요");
  assert.equal(CUTOUT_COPY.cut, "오리기");
  assert.equal(CUTOUT_COPY.noPhoto, "사진을 넣으면 스티커로 만들 수 있어요");
  assert.equal(CUTOUT_COPY.addPhoto, "사진 넣기");
});

test("자동으로 가운데 것을 오렸다는 안내는 무엇을 했는지와 바꾸는 버튼 이름을 함께 알린다", () => {
  assert.match(CUTOUT_COPY.centerUsed, /사람을 찾지 못해 사진 가운데 것을 오렸어요/);
  assert.ok(CUTOUT_COPY.centerUsed.includes(`[${CUTOUT_COPY.pickOne}]`));
  assert.ok(CUTOUT_COPY.centerCheck.includes(`[${CUTOUT_COPY.pickOne}]`));
});
