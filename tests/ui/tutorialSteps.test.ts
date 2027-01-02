import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  getNextTutorialStep,
  getQuickTutorialSteps,
  getTutorialCardScrollDelta,
  getTutorialCardTooltipRect,
  getTutorialDemoImage,
  getTutorialHighlightTargets,
  getTutorialPlacement,
  getTutorialSteps,
  getTutorialTooltipLayout,
  getTutorialTooltipTransition,
  isTutorialCardTargetShown,
  isTutorialDemoTarget,
  shouldOpenTutorialOnLoad,
  TUTORIAL_TOOLTIP_WIDTH,
} from "../../src/ui/tutorialSteps.ts";
import { CUTOUT_COPY } from "../../src/photo/cutoutCopy.ts";

const ALL_SECTIONS = { showErase: true, showAdjust: true };

test("누끼 메뉴가 있으면 튜토리얼은 열 단계이고 ① 프레임 다음 ② 달력, 왼쪽 메뉴 ③~⑤ 뒤에 오른쪽 편집 카드 ⑥~⑨(카드에 놓인 순서, ⑥ AI 얼굴 보정), 마지막이 ⑩ 저장이다", () => {
  const steps = getTutorialSteps({ hasCutoutMenu: true, photoEditSections: ALL_SECTIONS });
  assert.deepEqual(steps.map((step) => step.target), ["frames", "calendar", "text", "sticker", "cutout", "face", "erase", "color", "frameColor", "save"]);
  assert.deepEqual(steps.map((step) => step.title), [
    "① 프레임 고르기", "② 달력 만들기", "③ 글씨 넣기", "④ 스티커 붙이기", "⑤ 내 사진 스티커 만들기",
    "⑥ AI 얼굴 보정", "⑦ 바닥 얼룩 지우기", "⑧ 사진 색", "⑨ 프레임 색", "⑩ 저장",
  ]);
  assert.equal(steps[5].description, "사진 칸을 고르면 나오는 편집 카드에서 [AI 얼굴 보정]을 눌러요.\n가족 모두 한 번에, 얼굴을 누르면 그 사람만 보정해요.");
  assert.equal(steps[1].description, "몇 개월짜리를 고르고 디자인을 골라요.\n빈 칸을 누르면 사진을 넣을 수 있어요.");
  assert.equal(steps[3].description, "스티커를 누르면 사진에 붙어요.\n끌어서 옮기고 [작게]·[크게]로 크기를 바꿔요.");
  assert.equal(steps[4].description, "사진을 누르면 오려서 스티커로 붙여요.\n끌어서 옮기고 크기를 바꿔요.");
  assert.equal(steps[9].description, "다 꾸몄으면 [저장]을 눌러요.");
  assert.equal(steps[0].description.includes("\n"), true);
  // 카드 단계 글은 기기와 무관하게 '사진 칸을 고르면 나오는 편집 카드'로 어디서 찾는지 알려 줍니다.
  assert.ok(steps[6].description.includes("사진 칸을 고르면 나오는 편집 카드"));
  assert.ok(steps[6].description.includes("[바닥 얼룩 지우기]"));
  assert.ok(steps[7].description.includes("[자세히]"));
  for (const name of ["밝기", "선명하게", "색감", "따뜻함"]) assert.ok(steps[7].description.includes(name), name);
  assert.ok(steps[8].description.includes("[프레임 색 바꾸기]"));
});

test("편집 카드 단계 글은 기능마다 나타나는 조건을 밝힌다(AI 얼굴 보정·사진 색은 사진 칸을 고르면, 프레임 색은 프레임을 고르면)", () => {
  const steps = getTutorialSteps({ hasCutoutMenu: true, photoEditSections: { showErase: false, showAdjust: true } });
  // 바닥 얼룩 지우기가 꺼진 구성에서도 사진 칸을 골라야 한다는 것을 단계마다 스스로 알려 줌
  assert.equal(steps[5].target, "face");
  assert.ok(steps[5].description.startsWith("사진 칸을 고르면 나오는 편집 카드"), steps[5].description);
  assert.equal(steps[6].target, "color");
  assert.ok(steps[6].description.startsWith("사진 칸을 고르면 나오는 편집 카드"), steps[6].description);
  assert.equal(steps[7].target, "frameColor");
  assert.ok(steps[7].description.startsWith("프레임을 고르면"), steps[7].description);
});

test("색을 바꿀 수 없는 프레임(1컷 사진에 글씨새기기)에서 ⑨ 프레임 색은 단계를 그대로 두고 바꿀 수 없다고 알려 준다", () => {
  const steps = getTutorialSteps({ hasCutoutMenu: true, photoEditSections: ALL_SECTIONS, frameColorLock: "frame" });
  const usual = getTutorialSteps({ hasCutoutMenu: true, photoEditSections: ALL_SECTIONS });
  assert.deepEqual(steps.map((step) => step.title), usual.map((step) => step.title));
  assert.equal(steps[8].target, "frameColor");
  assert.equal(steps[8].description, "이 프레임은 색을 바꿀 수 없어요.\n다른 프레임에서는 [프레임 색 바꾸기]로 바꿔요.");
  assert.notEqual(steps[8].description, usual[8].description);
});

test("달력이 열려 있으면 ⑨ 프레임 색은 단계를 그대로 두고 이 달력은 색을 바꿀 수 없다고 알려 준다", () => {
  const steps = getTutorialSteps({ hasCutoutMenu: true, photoEditSections: ALL_SECTIONS, frameColorLock: "calendar" });
  const usual = getTutorialSteps({ hasCutoutMenu: true, photoEditSections: ALL_SECTIONS });
  assert.deepEqual(steps.map((step) => step.title), usual.map((step) => step.title));
  assert.equal(steps[8].target, "frameColor");
  assert.equal(steps[8].description, "이 달력은 색을 바꿀 수 없어요.\n다른 프레임에서는 [프레임 색 바꾸기]로 바꿔요.");
  // 다른 단계 글은 그대로
  assert.deepEqual(steps.filter((step) => step.target !== "frameColor"), usual.filter((step) => step.target !== "frameColor"));
});

test("누끼 메뉴가 없으면 번호를 하나씩 당겨 아홉 단계이고 ② 달력은 그대로, 마지막이 ⑨ 저장이다", () => {
  const steps = getTutorialSteps({ hasCutoutMenu: false, photoEditSections: ALL_SECTIONS });
  assert.deepEqual(steps.map((step) => step.target), ["frames", "calendar", "text", "sticker", "face", "erase", "color", "frameColor", "save"]);
  assert.deepEqual(steps.map((step) => step.title.slice(0, 1)), ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨"]);
  assert.equal(steps[1].title, "② 달력 만들기");
  assert.equal(steps[4].title, "⑤ AI 얼굴 보정");
  assert.equal(steps[8].title, "⑨ 저장");
});

test("바닥 얼룩 지우기나 사진 색 구획이 꺼진 구성은 그 단계를 빼고 번호를 당긴다(AI 얼굴 보정은 사진 색 구획과 같이 빠진다)", () => {
  const noErase = getTutorialSteps({ hasCutoutMenu: true, photoEditSections: { showErase: false, showAdjust: true } });
  assert.deepEqual(noErase.map((step) => step.target), ["frames", "calendar", "text", "sticker", "cutout", "face", "color", "frameColor", "save"]);
  assert.equal(noErase[5].title, "⑥ AI 얼굴 보정");
  assert.equal(noErase[6].title, "⑦ 사진 색");
  const noAdjust = getTutorialSteps({ hasCutoutMenu: true, photoEditSections: { showErase: true, showAdjust: false } });
  assert.deepEqual(noAdjust.map((step) => step.target), ["frames", "calendar", "text", "sticker", "cutout", "erase", "frameColor", "save"]);
  const neither = getTutorialSteps({ hasCutoutMenu: false, photoEditSections: { showErase: false, showAdjust: false } });
  assert.deepEqual(neither.map((step) => step.target), ["frames", "calendar", "text", "sticker", "frameColor", "save"]);
  assert.deepEqual(neither.map((step) => step.title.slice(0, 1)), ["①", "②", "③", "④", "⑤", "⑥"]);
  assert.equal(neither[5].title, "⑥ 저장");
});

test("다음 단계는 마지막에서 닫힌다", () => {
  assert.equal(getNextTutorialStep({ step: 6, stepCount: 8 }), 7);
  assert.equal(getNextTutorialStep({ step: 7, stepCount: 8 }), null);
});

test("휴대폰 세로 말풍선은 버튼 위 가운데이고 자리가 모자라면 위 16px에 붙는다", () => {
  const input = { placement: "above" as const, rect: { top: 741, left: 228, width: 52, height: 52 }, tooltipHeight: 200, viewport: { width: 390, height: 844 } };
  assert.deepEqual(getTutorialTooltipLayout(input), { top: 525, left: 142, arrowOffset: 112 });
  assert.equal(getTutorialTooltipLayout({ ...input, rect: { ...input.rect, top: 100 } }).top, 16);
});

test("낮은 가로 말풍선은 툴바 버튼 왼쪽, 데스크톱은 레일 버튼·레일 바깥 오른쪽이다", () => {
  assert.deepEqual(
    getTutorialTooltipLayout({ placement: "left", rect: { top: 291, left: 775, width: 58, height: 67 }, tooltipHeight: 200, viewport: { width: 844, height: 390 } }),
    { top: 174, left: 535, arrowOffset: 150.5 },
  );
  // 데스크톱 레일 버튼(left 35, width 53 → right 88, 레일 우측 끝 99): 화살표(-11px)를 포함해도 레일 밖(left 112, 화살표 끝 104 > 99)에 배치된다
  const rightLayout = getTutorialTooltipLayout({
    placement: "right",
    rect: { top: 301, left: 35, width: 53, height: 97 },
    tooltipHeight: 200,
    viewport: { width: 1920, height: 1080 },
  });
  assert.deepEqual(rightLayout, { top: 249.5, left: 112, arrowOffset: 100 });
  assert.ok(rightLayout.left - 11 > 99, "화살표 여유(-11px)를 포함해도 레일 우측(99px)과 겹치지 않아야 합니다");

  // 좁은 창에서도 화면 우측 여백(16px) 안에 clamp된다
  const clampedRight = getTutorialTooltipLayout({
    placement: "right",
    rect: { top: 301, left: 100, width: 80, height: 97 },
    tooltipHeight: 200,
    viewport: { width: 360, height: 800 },
  });
  assert.equal(clampedRight.left, 360 - 224 - 16);

  // 대상이 화면 왼쪽 바깥이어도 왼쪽 여백(16px) 안쪽으로 유지된다
  const clampedLeft = getTutorialTooltipLayout({
    placement: "right",
    rect: { top: 301, left: -80, width: 40, height: 97 },
    tooltipHeight: 200,
    viewport: { width: 1280, height: 800 },
  });
  assert.equal(clampedLeft.left, 16);
});

test("말풍선 꼬리가 없는 가운데 자리는 화면 가운데이고 작은 창에서도 위·왼쪽 16px 여백을 지킨다", () => {
  assert.deepEqual(
    getTutorialTooltipLayout({ placement: "center", rect: null, tooltipHeight: 400, viewport: { width: 1280, height: 800 } }),
    { top: 200, left: 528, arrowOffset: 0 },
  );
  assert.deepEqual(
    getTutorialTooltipLayout({ placement: "center", rect: null, tooltipHeight: 640, viewport: { width: 240, height: 600 } }),
    { top: 16, left: 16, arrowOffset: 0 },
  );
});

test("오른쪽 편집 카드 말풍선: 데스크톱은 카드 왼쪽(꼬리가 오른쪽), 휴대폰 세로는 카드 위(꼬리가 아래)다", () => {
  // 1280×800 편집 화면의 카드(895, 320, 328×152)
  assert.deepEqual(
    getTutorialTooltipLayout({ placement: "left", rect: { top: 320, left: 895, width: 328, height: 152 }, tooltipHeight: 400, viewport: { width: 1280, height: 800 } }),
    { top: 196, left: 655, arrowOffset: 200 },
  );
  // 390×844 편집 화면의 카드(47, 431, 288×152)
  assert.deepEqual(
    getTutorialTooltipLayout({ placement: "above", rect: { top: 431, left: 47, width: 288, height: 152 }, tooltipHeight: 300, viewport: { width: 390, height: 844 } }),
    { top: 115, left: 79, arrowOffset: 112 },
  );
});

test("왼쪽 메뉴 단계(② 달력 포함)는 지금처럼 데스크톱 레일 오른쪽·휴대폰 세로 버튼 위·낮은 가로 버튼 왼쪽이다", () => {
  const menuTargets = ["frames", "calendar", "text", "sticker", "cutout", "save"] as const;
  for (const target of menuTargets) {
    assert.equal(getTutorialPlacement({ target, screen: "desktop", hasTargetElement: true }), "right", target);
    assert.equal(getTutorialPlacement({ target, screen: "phonePortrait", hasTargetElement: true }), "above", target);
    assert.equal(getTutorialPlacement({ target, screen: "shortLandscape", hasTargetElement: true }), "left", target);
  }
});

test("휴대폰 세로 카드 단계는 구획 윗변이 말풍선 바로 아래에 오게 굴린다(말풍선이 구획을 가리지 않음)", () => {
  // 말풍선 450px + 위 여백 16 + 꼬리 쪽 여백 16 = 구획 윗변 482px 자리
  assert.equal(getTutorialCardScrollDelta({ placement: "above", rect: { top: 302, height: 100 }, tooltipHeight: 450, visibleBottom: 844 }), -180);
  assert.equal(getTutorialCardScrollDelta({ placement: "above", rect: { top: 626, height: 244 }, tooltipHeight: 450, visibleBottom: 844 }), 144);
  assert.equal(getTutorialCardScrollDelta({ placement: "above", rect: { top: 482, height: 100 }, tooltipHeight: 450, visibleBottom: 844 }), 0);
  // scrollTop은 정수로 반올림될 수 있어 44px 버튼 윗변이 427px보다 위로 밀리면 말풍선이 버튼을 가립니다.
  assert.equal(getTutorialCardScrollDelta({ placement: "above", rect: { top: 586.6875, height: 44 }, tooltipHeight: 395, visibleBottom: 844 }), 159);
});

test("휴대폰 세로 카드 단계는 위에 고정된 캔버스·되돌리기 줄(visibleTop) 아래까지 구획을 내린다", () => {
  // 360×560: 말풍선 240이면 구획 윗변 272 자리지만 고정 캔버스 321 + 되돌리기 줄 64 = 385까지 가려짐
  assert.equal(getTutorialCardScrollDelta({ placement: "above", rect: { top: 272, height: 52 }, tooltipHeight: 240, visibleBottom: 560, visibleTop: 385 }), -113);
  // 말풍선이 더 높으면 말풍선 아래가 기준
  assert.equal(getTutorialCardScrollDelta({ placement: "above", rect: { top: 600, height: 52 }, tooltipHeight: 450, visibleBottom: 844, visibleTop: 385 }), 118);
});

test("카드 구획이 고정 캔버스·말풍선 아래, 툴바 위로 48px(구획이 더 낮으면 다) 보일 때만 그 구획을 가리킨다", () => {
  const shownAt = (rect: { top: number; height: number }, visibleBottom: number) =>
    isTutorialCardTargetShown({ rect, visibleTop: 385, tooltipHeight: 240, visibleBottom });
  assert.equal(shownAt({ top: 385, height: 52 }, 454), true); // 360×560: 툴바 윗변 454
  assert.equal(shownAt({ top: 385, height: 52 }, 376), false); // 360×482: 고정 캔버스 아래 남는 곳이 없음
  assert.equal(shownAt({ top: 385, height: 52 }, 420), false); // 35px만 보임
  assert.equal(shownAt({ top: 385, height: 27 }, 420), true); // ⑥ 제목 27px는 다 보임
  assert.equal(shownAt({ top: 272, height: 52 }, 454), false); // 고정 캔버스 밑(272~324)에 깔림
  assert.equal(isTutorialCardTargetShown({ rect: { top: 200, height: 52 }, visibleTop: 0, tooltipHeight: 240, visibleBottom: 800 }), false); // 말풍선 밑
});

test("옆 배치 카드 단계는 구획이 화면 밖일 때만 가장 가까운 만큼 굴린다", () => {
  assert.equal(getTutorialCardScrollDelta({ placement: "left", rect: { top: 300, height: 200 }, tooltipHeight: 450, visibleBottom: 800 }), 0);
  assert.equal(getTutorialCardScrollDelta({ placement: "left", rect: { top: -50, height: 200 }, tooltipHeight: 450, visibleBottom: 800 }), -66);
  assert.equal(getTutorialCardScrollDelta({ placement: "left", rect: { top: 700, height: 200 }, tooltipHeight: 450, visibleBottom: 800 }), 116);
  // 화면보다 큰 구획은 윗변을 맞춤
  assert.equal(getTutorialCardScrollDelta({ placement: "left", rect: { top: 300, height: 900 }, tooltipHeight: 200, visibleBottom: 800 }), 284);
});

test("옆 배치 카드 단계는 카드 안쪽이 화면에 보이는 범위(visibleTop~visibleBottom)에 구획을 맞춘다", () => {
  // 1280×482: 카드 안쪽이 y 60~423만 보이면 416~460 구획은 아래로 잘림 → 460 - 423 + 16 = 53
  assert.equal(getTutorialCardScrollDelta({ placement: "left", rect: { top: 416, height: 44 }, tooltipHeight: 200, visibleTop: 60, visibleBottom: 423 }), 53);
  assert.equal(getTutorialCardScrollDelta({ placement: "left", rect: { top: 40, height: 44 }, tooltipHeight: 200, visibleTop: 60, visibleBottom: 423 }), -36);
});

test("편집 카드 단계는 카드가 있으면 데스크톱·낮은 가로는 카드 왼쪽, 휴대폰 세로는 카드 위이고 카드가 없으면(칸 고르기 화면) 가운데다", () => {
  for (const target of ["erase", "color", "frameColor"] as const) {
    assert.equal(getTutorialPlacement({ target, screen: "desktop", hasTargetElement: true }), "left", target);
    assert.equal(getTutorialPlacement({ target, screen: "shortLandscape", hasTargetElement: true }), "left", target);
    assert.equal(getTutorialPlacement({ target, screen: "phonePortrait", hasTargetElement: true }), "above", target);
    for (const screen of ["desktop", "phonePortrait", "shortLandscape"] as const) {
      assert.equal(getTutorialPlacement({ target, screen, hasTargetElement: false }), "center", `${target} ${screen}`);
    }
  }
});

// 넉넉한 데스크톱(시연 단계 말풍선을 그림 없이 잰 높이가 모두 195px, 창 높이 1080px)
const ROOMY_DESKTOP = { demoTooltipHeights: [195, 195, 195, 195, 195, 195, 195, 195, 195], viewportHeight: 1080 };

test("시연 그림은 ①~⑨ 단계마다 각자의 움직이는 그림을 같은 크기로 그리고 ⑩ 저장에는 없다", () => {
  const steps = getTutorialSteps({ hasCutoutMenu: true, photoEditSections: ALL_SECTIONS });
  const images = steps.map((step) => getTutorialDemoImage({ target: step.target, screen: "desktop", prefersReducedMotion: false, ...ROOMY_DESKTOP }));
  assert.deepEqual(images, [
    { src: "/tutorial/frames-demo.webp", width: 186, height: 196 },
    { src: "/tutorial/calendar-demo.webp", width: 186, height: 196 },
    { src: "/tutorial/text-demo.webp", width: 186, height: 196 },
    { src: "/tutorial/sticker-demo.webp", width: 186, height: 196 },
    { src: "/tutorial/cutout-demo.webp", width: 186, height: 196 },
    { src: "/tutorial/face-demo.webp", width: 186, height: 196 },
    { src: "/tutorial/erase-demo.webp", width: 186, height: 196 },
    { src: "/tutorial/color-demo.webp", width: 186, height: 196 },
    { src: "/tutorial/frameColor-demo.webp", width: 186, height: 196 },
    null,
  ]);
  assert.equal(getTutorialDemoImage({ target: "erase", screen: "phonePortrait", prefersReducedMotion: false, ...ROOMY_DESKTOP })?.src, "/tutorial/erase-demo.webp");
});

const DEMO_TARGETS = ["frames", "calendar", "text", "sticker", "cutout", "face", "erase", "color", "frameColor"] as const;

test("낮은 가로에서는 왼쪽 메뉴·편집 카드 어느 단계도 시연 그림을 그리지 않는다", () => {
  for (const target of DEMO_TARGETS) {
    assert.equal(getTutorialDemoImage({ target, screen: "shortLandscape", prefersReducedMotion: false, ...ROOMY_DESKTOP }), null, target);
    assert.equal(getTutorialDemoImage({ target, screen: "shortLandscape", prefersReducedMotion: true, ...ROOMY_DESKTOP }), null, target);
  }
});

test("움직임 줄이기 설정이면 얼굴 보정 등 모든 시연 그림은 같은 크기 정지 PNG다", () => {
  for (const target of DEMO_TARGETS) {
    assert.deepEqual(
      getTutorialDemoImage({ target, screen: "phonePortrait", prefersReducedMotion: true, ...ROOMY_DESKTOP }),
      { src: `/tutorial/${target}-demo-still.png`, width: 186, height: 196 },
    );
  }
  assert.equal(getTutorialDemoImage({ target: "save", screen: "desktop", prefersReducedMotion: true, ...ROOMY_DESKTOP }), null);
});

test("시연 그림은 말풍선 내용 폭(224 - 테두리 3×2 - 여백 16×2 = 186px) 안에 든다", () => {
  const image = getTutorialDemoImage({ target: "cutout", screen: "desktop", prefersReducedMotion: false, ...ROOMY_DESKTOP });
  assert.equal(image?.width, 186);
});

// 손님이 그 단계에서 받는 양을 줄이려고 정한 한도(Vercel 전송량)
const ANIMATION_MAX_BYTES = 150 * 1024;
const STILL_MAX_BYTES = 80 * 1024;

test("얼굴 보정 등 모든 시연 그림은 public/tutorial에 있고 화면 크기의 정확히 2배이며 용량 한도 안이다", () => {
  for (const target of DEMO_TARGETS) {
    const image = getTutorialDemoImage({ target, screen: "desktop", prefersReducedMotion: false, ...ROOMY_DESKTOP });
    assert.ok(image);
    const still = readFileSync(`public/tutorial/${target}-demo-still.png`);
    assert.equal(still.toString("ascii", 12, 16), "IHDR");
    assert.deepEqual([still.readUInt32BE(16), still.readUInt32BE(20)], [image.width * 2, image.height * 2], target);
    assert.ok(still.length <= STILL_MAX_BYTES, `${target} 정지 PNG ${still.length} B`);
    const anim = readFileSync(`public/tutorial/${target}-demo.webp`);
    assert.equal(anim.toString("ascii", 12, 16), "VP8X");
    assert.equal(anim[20] & 0x02, 0x02, `${target}는 애니메이션 WebP여야 한다`);
    assert.deepEqual([anim.readUIntLE(24, 3) + 1, anim.readUIntLE(27, 3) + 1], [image.width * 2, image.height * 2], target);
    assert.ok(anim.length <= ANIMATION_MAX_BYTES, `${target} WebP ${anim.length} B`);
  }
});

test("⑤ 시연은 앱의 '사람' 결과(사진 속 사람 모두)와 앱의 작업 중 안내로 만든다", () => {
  assert.equal(CUTOUT_COPY.tipPerson, "사진 속 사람을 모두 오려요");
  const builder = readFileSync("scripts/build-tutorial-demos.mjs", "utf8");
  const busyText = builder.match(/busyLabel: renderLabel\('([^']+)'/)?.[1];
  assert.ok(busyText && CUTOUT_COPY.creating.endsWith(busyText), `그림 속 안내 '${busyText}'가 앱의 '${CUTOUT_COPY.creating}'와 다름`);
  const cutoutAssets = builder.match(/\n {4}cutout: \{[\s\S]*?\n {4}\},/)?.[0] ?? "";
  assert.match(cutoutAssets, /familyPath/);
  assert.doesNotMatch(cutoutAssets, /kidPath/); // 한 사람만 오린 PNG를 붙이지 않음
});

test("①~⑨ 말풍선이 그림을 넣고도 화면 안(위아래 16px 여백)에 다 들어갈 때만 그림을 그린다", () => {
  // 그림 자리는 196px + 아래 여백 14px = 210px. 그림 없는 말풍선 195px이면 195 + 210 + 16×2 = 437px 창부터 들어갑니다.
  for (const target of DEMO_TARGETS) {
    const right = { target, screen: "desktop", prefersReducedMotion: false, demoTooltipHeights: [195] } as const;
    assert.equal(getTutorialDemoImage({ ...right, viewportHeight: 437 })?.src, `/tutorial/${target}-demo.webp`);
    assert.equal(getTutorialDemoImage({ ...right, viewportHeight: 436 }), null, target);
    assert.equal(getTutorialDemoImage({ ...right, viewportHeight: 320 }), null, target);
    assert.equal(getTutorialDemoImage({ ...right, viewportHeight: 300, prefersReducedMotion: true }), null, target);
    assert.equal(getTutorialDemoImage({ ...right, screen: "phonePortrait", viewportHeight: 436 }), null, target);
  }
});

test("그림을 넣고 들어간다고 판단한 높이면 배치 계산도 말풍선을 위아래 16px 여백 안에 둔다", () => {
  // 그림 판단과 배치 계산이 같은 기준을 쓰는지: 437px 창에서 그림을 넣은 405px 말풍선은 위 16, 아래 16 여백에 딱 맞습니다.
  const image = getTutorialDemoImage({ target: "cutout", screen: "desktop", prefersReducedMotion: false, demoTooltipHeights: [195], viewportHeight: 437 });
  assert.ok(image);
  const layout = getTutorialTooltipLayout({
    placement: "right",
    rect: { top: 300, left: 35, width: 53, height: 97 },
    tooltipHeight: 405,
    viewport: { width: 1280, height: 437 },
  });
  assert.equal(layout.top, 16);
  assert.equal(437 - (layout.top + 405), 16);
});

test("①~⑨ 그림은 가장 높은 말풍선 하나로 정해 아홉 단계가 같이 보이거나 같이 숨는다(가운데 말풍선 포함, 넘길 때 출렁이지 않게)", () => {
  // 브라우저(1280·360 폭)에서 잰 그림 없는 높이(2026-11-24 빌드): 바닥 얼룩 지우기·사진 색(가운데 말풍선일 수 있음) 240px이
  // 가장 높습니다. 240 + 그림 자리 210 + 위아래 16×2 = 482px 창부터 모두 그림이 들어갑니다.
  // ③(173px)만 보면 415px 창에도 들어가지만, 카드 단계와 다르게 보였다 숨으면 단계마다 말풍선 높이가 크게 바뀝니다.
  // ⑥ AI 얼굴 보정 글은 가장 높은 사진 색 말풍선을 넘지 않는 줄 수로 맞췄습니다(2027-01-02 같은 브라우저에서 잼).
  const demoTooltipHeights = [218, 218, 173, 195, 195, 240, 240, 240, 195];
  const shownAt = (viewportHeight: number) => DEMO_TARGETS.map((target) =>
    getTutorialDemoImage({ target, screen: "phonePortrait", prefersReducedMotion: false, demoTooltipHeights, viewportHeight }) !== null);
  assert.deepEqual(shownAt(481), DEMO_TARGETS.map(() => false));
  assert.deepEqual(shownAt(425), DEMO_TARGETS.map(() => false));
  assert.deepEqual(shownAt(482), DEMO_TARGETS.map(() => true));
});

test("휴대폰 세로 편집기에서는 카드 구획이 툴바 위로 보일 자리(bottomReserve)까지 남을 때만 ①~⑨ 그림을 그린다", () => {
  // 그림 넣은 말풍선 450px + 위아래 16×2 + 아래에 남길 자리(툴바 106 + 구획 48 = 154) = 636px 창부터 그림
  const demoTooltipHeights = [218, 218, 173, 195, 195, 240, 240, 240, 195];
  const shownAt = (viewportHeight: number, bottomReserve: number) => DEMO_TARGETS.map((target) =>
    getTutorialDemoImage({ target, screen: "phonePortrait", prefersReducedMotion: false, demoTooltipHeights, viewportHeight, bottomReserve }) !== null);
  assert.deepEqual(shownAt(636, 154), DEMO_TARGETS.map(() => true));
  assert.deepEqual(shownAt(635, 154), DEMO_TARGETS.map(() => false));
  // 카드가 없는 첫 화면(가운데 말풍선)은 남길 자리가 없어 지금 기준(482px) 그대로
  assert.deepEqual(shownAt(560, 0), DEMO_TARGETS.map(() => true));
});

test("시연 그림이 있는 단계는 ①~⑨이고 ⑩ 저장은 아니다(말풍선이 그림 없는 높이를 재는 단계)", () => {
  assert.deepEqual(
    getTutorialSteps({ hasCutoutMenu: true, photoEditSections: ALL_SECTIONS }).map((step) => isTutorialDemoTarget(step.target)),
    [true, true, true, true, true, true, true, true, true, false],
  );
});

test("말풍선은 단계를 넘길 때만 0.25초 옮겨 가고, 그림이 보이거나 숨거나 자리 종류가 바뀌는 때는 바로 놓는다", () => {
  const moving = "top 0.25s cubic-bezier(0.4,0,0.2,1), left 0.25s cubic-bezier(0.4,0,0.2,1)";
  const transition = (changes: { prefersReducedMotion?: boolean; isStepChanged?: boolean; isDemoImageToggled?: boolean; isPlacementChanged?: boolean }) =>
    getTutorialTooltipTransition({ prefersReducedMotion: false, isStepChanged: true, isDemoImageToggled: false, isPlacementChanged: false, ...changes });
  assert.equal(transition({}), moving);
  assert.equal(transition({ isDemoImageToggled: true }), "none");
  assert.equal(transition({ prefersReducedMotion: true }), "none");
  // ⑤ 레일 옆 → ⑥ 가운데처럼 자리 종류가 바뀌면 높이도 달라져, 옛 자리에서 움직이는 동안 버튼이 화면 밖으로 나갈 수 있음
  assert.equal(transition({ isPlacementChanged: true }), "none");
  // 같은 단계에서 창 크기가 바뀌면(360×844 → 360×482) 옛 자리에서 움직이는 동안 버튼이 화면 밖으로 나감
  assert.equal(transition({ isStepChanged: false }), "none");
});

test("말풍선 높이를 아직 재지 않았으면 ①~⑨ 그림을 그리지 않는다(재고 나서 들어갈 때만 받음)", () => {
  for (const target of DEMO_TARGETS) {
    assert.equal(
      getTutorialDemoImage({ target, screen: "desktop", prefersReducedMotion: false, demoTooltipHeights: null, viewportHeight: 1080 }),
      null,
    );
  }
});

test("튜토리얼 말풍선은 지금 단계·배치·움직임 줄이기로 시연 그림을 고르고 크기를 고정한 장식 그림으로 그린다", () => {
  const overlaySource = readFileSync("src/ui/TutorialOverlay.tsx", "utf8");
  const callStart = overlaySource.indexOf("getTutorialDemoImage({");
  assert.notEqual(callStart, -1);
  const call = overlaySource.slice(callStart, overlaySource.indexOf("})", callStart));
  for (const part of [
    "target: currentStep.target",
    "screen,",
    "prefersReducedMotion,",
    "demoTooltipHeights,",
    "viewportHeight,",
    "bottomReserve,",
  ]) {
    assert.ok(call.includes(part), `${part}가 없다`);
  }
  const imgStart = overlaySource.indexOf("<img");
  assert.notEqual(imgStart, -1);
  const imgTag = overlaySource.slice(imgStart, overlaySource.indexOf("/>", imgStart));
  for (const part of ["src={demoImage.src}", "width={demoImage.width}", "height={demoImage.height}", 'alt=""']) {
    assert.ok(imgTag.includes(part), `${part}가 없다`);
  }
});

test("튜토리얼 말풍선은 움직임 줄이기 설정과 창 크기(가로·세로 모두)가 바뀌면 다시 고른다", () => {
  const overlaySource = readFileSync("src/ui/TutorialOverlay.tsx", "utf8");
  assert.ok(overlaySource.includes("'(prefers-reduced-motion: reduce)'"));
  for (const part of [
    "motionMedia.addEventListener?.('change', updateReducedMotion)",
    "motionMedia.removeEventListener?.('change', updateReducedMotion)",
    "window.addEventListener('resize', updateViewport)",
    "window.removeEventListener('resize', updateViewport)",
    "window.innerWidth",
    "window.innerHeight",
    "viewport.width",
    "getTutorialTooltipTransition({ prefersReducedMotion, isStepChanged, isDemoImageToggled, isPlacementChanged })",
  ]) {
    assert.ok(overlaySource.includes(part), `${part}가 없다`);
  }
});

test("사용법 안내는 매장 PC와 매장 기계(Boothy)에서만 저절로 뜨고, 휴대폰에서는 [사용법 보기]를 눌러야 뜬다", () => {
  assert.equal(shouldOpenTutorialOnLoad({ isMobileLayout: false, isBoothLaunch: false }), true);
  assert.equal(shouldOpenTutorialOnLoad({ isMobileLayout: false, isBoothLaunch: true }), true);
  assert.equal(shouldOpenTutorialOnLoad({ isMobileLayout: true, isBoothLaunch: true }), true);
  assert.equal(shouldOpenTutorialOnLoad({ isMobileLayout: true, isBoothLaunch: false }), false);

  const appSource = readFileSync("src/App.tsx", "utf8");
  assert.match(appSource, /useState<number \| null>\(\(\) => \(\s*shouldOpenTutorialOnLoad\(\{ isMobileLayout: isResponsiveMobile, isBoothLaunch: parseLaunchContextFromLocation\(\) !== null \}\) \? 0 : null\s*\)\)/);
  // 저절로 뜨지 않는 화면에는 처음 화면에 [사용법 보기]가 있습니다.
  assert.match(appSource, /onOpenTutorial=\{isMobileEditor \? handleTutorialOpen : undefined\}/);
  const gallerySource = readFileSync("src/canvas/FrameGallery.tsx", "utf8");
  assert.match(gallerySource, /\{onOpenTutorial && \([\s\S]*?onClick=\{onOpenTutorial\}[\s\S]*?사용법 보기/);
});

test("매장 PC 자동 노출 튜토리얼은 3단계 핵심 안내로 압축하고, [사용법]을 직접 누르면 전체 안내를 연다", () => {
  const quickSteps = getQuickTutorialSteps();
  assert.deepEqual(quickSteps.map((step) => step.target), ["frames", "text", "save"]);
  assert.deepEqual(quickSteps.map((step) => step.title), ["① 틀·사진 넣기", "② 글씨·보정·스티커", "③ 저장"]);
  assert.deepEqual(quickSteps.map((step) => isTutorialDemoTarget(step.target)), [true, true, false]);
  assert.deepEqual(quickSteps.map((step) => step.showDemo), [false, false, false]);
  assert.deepEqual(quickSteps.map((step) => getTutorialHighlightTargets(step)), [
    ["frames", "calendar"],
    ["text", "sticker", "cutout"],
    ["save"],
  ]);
  for (const step of quickSteps) {
    assert.ok(!step.description.includes("왼쪽"), `기기 무관 문구여야 합니다: ${step.description}`);
  }

  // PHOTO_EDIT_FEATURES 조합을 반영해 꺼진 기능은 안내 문구와 강조 대상에서 뺀다
  const noCutoutNoPhotoEdit = getQuickTutorialSteps({
    hasCutoutMenu: false,
    photoEditSections: { showAdjust: false, showErase: false },
  });
  assert.equal(noCutoutNoPhotoEdit[1].title, "② 글씨·스티커");
  assert.deepEqual(getTutorialHighlightTargets(noCutoutNoPhotoEdit[1]), ["text", "sticker"]);
  assert.ok(!noCutoutNoPhotoEdit[1].description.includes("내 사진 스티커"));
  assert.ok(!noCutoutNoPhotoEdit[1].description.includes("색 보정"));
  assert.ok(!noCutoutNoPhotoEdit[1].description.includes("얼룩 지우기"));

  const adjustOnly = getQuickTutorialSteps({
    hasCutoutMenu: true,
    photoEditSections: { showAdjust: true, showErase: false },
  });
  assert.equal(adjustOnly[1].title, "② 글씨·보정·스티커");
  assert.ok(adjustOnly[1].description.includes("색 보정"));
  assert.ok(!adjustOnly[1].description.includes("얼룩 지우기"));

  const eraseOnly = getQuickTutorialSteps({
    hasCutoutMenu: false,
    photoEditSections: { showAdjust: false, showErase: true },
  });
  assert.equal(eraseOnly[1].title, "② 글씨·보정·스티커");
  assert.ok(!eraseOnly[1].description.includes("색 보정"));
  assert.ok(eraseOnly[1].description.includes("얼룩 지우기"));

  const appSource = readFileSync("src/App.tsx", "utf8");
  assert.match(appSource, /const QUICK_TUTORIAL_STEPS = getQuickTutorialSteps\(TUTORIAL_STEP_OPTIONS\)/);
  assert.match(appSource, /const \[tutorialMode, setTutorialMode\] = useState<TutorialMode>\('quick'\);/);
  assert.match(appSource, /trackUsage\('tutorial_open', \{ tutorial_mode: 'full' \}\);/);
  assert.match(appSource, /setTutorialMode\('full'\);\s*setTutorialStep\(0\);/);
  assert.match(appSource, /const activeTutorialSteps = tutorialMode === 'face' \? FACE_TUTORIAL_STEPS\s*: tutorialMode === 'quick' \? QUICK_TUTORIAL_STEPS : fullTutorialSteps;/);
});

test("[사용법] 전체 안내의 AI 얼굴 보정 단계는 다른 단계와 같은 모양이고, 첫 사진 한 장 안내만 [닫기]·[보정해 보기]로 바뀐다", () => {
  const overlaySource = readFileSync("src/ui/TutorialOverlay.tsx", "utf8");
  // 단계 대상(face)이 아니라 한 장 안내 목록인지로 가릅니다. 대상으로 가르면 전체 안내 ⑥에서 단계 표시와 [다음 →]이 사라집니다.
  assert.match(overlaySource, /const isFaceGuide = steps === FACE_TUTORIAL_STEPS;/);
  assert.doesNotMatch(overlaySource, /currentStep\.target === 'face'/);
  // 얼굴 보정 버튼 강조는 두 안내 모두 지금 단계가 그 버튼을 가리킬 때 켭니다.
  const appSource = readFileSync("src/App.tsx", "utf8");
  assert.match(appSource, /isFaceGuideOpen: isTutorialOpen && tutorialStep !== null && activeTutorialSteps\[tutorialStep\]\?\.target === 'face',/);
});

test("데스크톱 편집 카드 내부 구획(placement=left)은 카드 외곽 left를 수평 기준으로 삼아 테두리와 3px 겹치지 않는다", () => {
  // .canvas-control-panel은 border 3px + padding 16px = 19px만큼 내부 구획(erase·color·frameColor)이 안쪽에 있습니다.
  const cases = [
    { name: "1920×1080", viewport: { width: 1920, height: 1080 }, panelLeft: 1540 },
    { name: "1280×720", viewport: { width: 1280, height: 720 }, panelLeft: 900 },
    { name: "1025×720(사이드 패널 닫힘)", viewport: { width: 1025, height: 720 }, panelLeft: 660 },
    { name: "1025×720(사이드 패널 열림)", viewport: { width: 1025, height: 720 }, panelLeft: 680 },
  ];

  for (const { name, viewport, panelLeft } of cases) {
    const cardRect = { top: 48, left: panelLeft, width: 320, height: 600 };
    const sectionRect = { top: 280, left: panelLeft + 19, width: 282, height: 84 };
    const alignedRect = getTutorialCardTooltipRect({ placement: "left", sectionRect, cardRect });
    assert.ok(alignedRect, name);
    assert.equal(alignedRect.left, panelLeft, `${name}: 가로 기준은 카드 외곽 left여야 합니다`);
    assert.equal(alignedRect.top, sectionRect.top, `${name}: 세로 위치는 구획 top을 유지해야 합니다`);
    assert.equal(alignedRect.height, sectionRect.height, `${name}: 세로 높이는 구획 height를 유지해야 합니다`);

    const tooltipHeight = 440;
    const layout = getTutorialTooltipLayout({ placement: "left", rect: alignedRect, tooltipHeight, viewport });
    const dRight = layout.left + TUTORIAL_TOOLTIP_WIDTH;
    assert.ok(dRight <= panelLeft, `${name}: dRight(${dRight}) <= panelLeft(${panelLeft})`);
    assert.ok(dRight + 8 <= panelLeft, `${name}: 오른쪽 화살표(+8px)까지 카드 외곽 바깥에 있어야 합니다`);
    assert.ok(layout.left >= 16 && layout.top >= 16 && layout.top + tooltipHeight <= viewport.height - 16, `${name}: 화면 안 여백 유지`);
  }

  // 휴대폰 세로(placement=above)에서는 내부 구획 rect를 그대로 씁니다.
  const mobileSection = { top: 431, left: 66, width: 258, height: 120 };
  const mobileCard = { top: 380, left: 47, width: 296, height: 300 };
  assert.deepEqual(
    getTutorialCardTooltipRect({ placement: "above", sectionRect: mobileSection, cardRect: mobileCard }),
    mobileSection,
  );
  assert.equal(getTutorialCardTooltipRect({ placement: "left", sectionRect: null, cardRect: mobileCard }), null);

  const overlaySource = readFileSync("src/ui/TutorialOverlay.tsx", "utf8");
  assert.match(overlaySource, /getTutorialCardTooltipRect\(\{/);
});
