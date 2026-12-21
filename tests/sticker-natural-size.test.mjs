import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { getCalendarPicker, toCalendarEditorLayout } from "../src/templates/calendarCatalog.ts";
import { FRAME_LAYOUTS } from "../src/types/frame.ts";

const loadModule = async () =>
  import(`../src/utils/stickerSizing.ts?ts=${Date.now()}`);

test("스티커 원본 크기를 그대로 반환한다", async () => {
  const { loadStickerDimensions } = await loadModule();

  const result = await loadStickerDimensions("/stickers/1s_7ss.svg", {
    fallbackWidth: 100,
    fallbackHeight: 100,
    imageLoader: async () => ({ width: 378, height: 567 }),
  });

  assert.deepEqual(result, { width: 378, height: 567 });
});

test("이미지 크기를 읽지 못하면 기본 크기로 되돌아간다", async () => {
  const { loadStickerDimensions } = await loadModule();

  const result = await loadStickerDimensions("/stickers/missing.svg", {
    fallbackWidth: 100,
    fallbackHeight: 100,
    imageLoader: async () => {
      throw new Error("load failed");
    },
  });

  assert.deepEqual(result, { width: 100, height: 100 });
});

// 사진 칸을 기준으로 스티커의 크기와 자리를 정한다(스티커 쉽게 설계 D2·D3).
const fourCut = FRAME_LAYOUTS["4v_1"];
const oneCut = FRAME_LAYOUTS["1l"];
const nineCut = FRAME_LAYOUTS["9v_1"];
const SQUARE = { width: 1000, height: 1000 };

const place = async (options) => {
  const { getStickerPlacement } = await loadModule();
  return getStickerPlacement({
    kind: "decor",
    dimensions: SQUARE,
    layout: fourCut,
    stickers: [],
    selectedSlotId: null,
    photoSlotIds: [],
    ...options,
  });
};

const toSticker = (placement, dimensions = SQUARE) => ({
  ...dimensions,
  x: placement.x,
  y: placement.y,
  scaleX: placement.scale,
  scaleY: placement.scale,
  rotation: 0,
});

const getSlotAt = (layout, placement, dimensions = SQUARE) => {
  const centerX = placement.x + (dimensions.width * placement.scale) / 2;
  const centerY = placement.y + (dimensions.height * placement.scale) / 2;
  return layout.slots.find((slot) => (
    centerX >= slot.x && centerX <= slot.x + slot.width && centerY >= slot.y && centerY <= slot.y + slot.height
  ))?.id;
};

for (const [label, layout, decorEdge, cutoutEdge] of [
  ["4컷", fourCut, 92, 183],
  ["1컷", oneCut, 120, 300],
  ["9컷", nineCut, 64, 108],
]) {
  test(`${label}에서 장식은 긴 변 약 ${decorEdge}px, 내 사진은 약 ${cutoutEdge}px로 붙는다`, async () => {
    const decor = await place({ layout });
    const cutout = await place({ layout, kind: "cutout", dimensions: { width: 800, height: 2000 } });

    assert.ok(Math.abs(decor.scale * 1000 - decorEdge) <= 1, `장식 ${decor.scale * 1000}px`);
    assert.ok(Math.abs(cutout.scale * 2000 - cutoutEdge) <= 1, `내 사진 ${cutout.scale * 2000}px`);
  });
}

test("원본보다 크게 붙이지 않는다", async () => {
  const placement = await place({ dimensions: { width: 40, height: 30 } });
  assert.equal(placement.scale, 1);
});

test("아무것도 고르지 않은 첫 스티커는 첫 칸의 오른쪽 아래에 붙는다", async () => {
  const [firstSlot] = fourCut.slots;
  const placement = await place({});
  const edge = placement.scale * 1000;

  assert.equal(getSlotAt(fourCut, placement), "slot-1");
  const rightGap = firstSlot.x + firstSlot.width - (placement.x + edge);
  const bottomGap = firstSlot.y + firstSlot.height - (placement.y + edge);
  assert.ok(rightGap >= 0 && rightGap < 16, `오른쪽 여백 ${rightGap}`);
  assert.ok(bottomGap >= 0 && bottomGap < 16, `아래 여백 ${bottomGap}`);
});

test("기준 칸은 고른 칸, 마지막 스티커가 있는 칸, 사진이 있는 첫 칸 순서로 정한다", async () => {
  const photoSlotIds = ["slot-4", "slot-3"];
  const inPhotoSlot = await place({ photoSlotIds });
  assert.equal(getSlotAt(fourCut, inPhotoSlot), "slot-3");

  const [, secondSlot] = fourCut.slots;
  const lastSticker = toSticker({ x: secondSlot.x + 10, y: secondSlot.y + 10, scale: 0.05 });
  const inLastStickerSlot = await place({ photoSlotIds, stickers: [toSticker(inPhotoSlot), lastSticker] });
  assert.equal(getSlotAt(fourCut, inLastStickerSlot), "slot-2");

  const inSelectedSlot = await place({ photoSlotIds, stickers: [lastSticker], selectedSlotId: "slot-4" });
  assert.equal(getSlotAt(fourCut, inSelectedSlot), "slot-4");
});

test("마지막 스티커가 칸 밖에 있으면 사진이 있는 첫 칸에 붙는다", async () => {
  const outside = toSticker({ x: 200, y: 680, scale: 0.03 });
  const placement = await place({ stickers: [outside], photoSlotIds: ["slot-2"] });
  assert.equal(getSlotAt(fourCut, placement), "slot-2");
});

const placeRepeatedly = async (count, options) => {
  const stickers = [];
  for (let index = 0; index < count; index += 1) {
    stickers.push(toSticker(await place({ ...options, stickers }), options.dimensions));
  }
  return stickers;
};

test("같은 칸에 이어서 붙이면 오른쪽 아래, 왼쪽 아래, 오른쪽 위, 왼쪽 위 순서로 겹치지 않는다", async () => {
  const [bottomRight, bottomLeft, topRight, topLeft] = await placeRepeatedly(4, {});

  assert.ok(bottomLeft.x < bottomRight.x && bottomLeft.y === bottomRight.y, "둘째는 왼쪽 아래");
  assert.ok(topRight.x === bottomRight.x && topRight.y < bottomRight.y, "셋째는 오른쪽 위");
  assert.ok(topLeft.x === bottomLeft.x && topLeft.y === topRight.y, "넷째는 왼쪽 위");
});

test("돌려 놓은 스티커와도 겹치지 않는 구석을 고른다", async () => {
  const [firstSlot] = fourCut.slots;
  // 오른쪽 위에서 시작해 90도로 누운 긴 스티커. 실제로는 오른쪽 아래 구석까지 내려와 있다.
  const rotated = {
    width: 250, height: 40, scaleX: 1, scaleY: 1, rotation: 90,
    x: firstSlot.x + firstSlot.width - 5, y: firstSlot.y + 50,
  };
  const placement = await place({ stickers: [rotated], selectedSlotId: "slot-1" });
  assert.ok(placement.x < firstSlot.x + firstSlot.width / 2, "왼쪽 아래로 간다");
});

for (const [label, layout] of [["4컷", fourCut], ["1컷", oneCut], ["9컷", nineCut]]) {
  for (const [kind, dimensions] of [["decor", SQUARE], ["cutout", { width: 800, height: 2000 }]]) {
    test(`${label}에 같은 ${kind === "decor" ? "장식" : "내 사진"}을 12번 붙여도 같은 자리가 없고 모두 캔버스 안에 있다`, async () => {
      const stickers = await placeRepeatedly(12, { layout, kind, dimensions });

      const spots = new Set(stickers.map((sticker) => `${Math.round(sticker.x)},${Math.round(sticker.y)}`));
      assert.equal(spots.size, 12);
      for (const sticker of stickers) {
        assert.ok(sticker.x >= 0 && sticker.y >= 0);
        assert.ok(sticker.x + sticker.width * sticker.scaleX <= layout.canvasWidth);
        assert.ok(sticker.y + sticker.height * sticker.scaleY <= layout.canvasHeight);
      }
    });
  }
}

test("캔버스 끝에 붙은 작은 칸에서도 스티커가 캔버스 밖으로 나가지 않는다", async () => {
  const layout = { canvasWidth: 480, canvasHeight: 720, slots: [{ id: "slot-1", x: 440, y: 0, width: 40, height: 30 }] };
  const stickers = await placeRepeatedly(3, { layout, kind: "cutout", dimensions: SQUARE });

  for (const sticker of stickers) {
    assert.ok(sticker.x >= 0 && sticker.x + sticker.width * sticker.scaleX <= 480);
    assert.ok(sticker.y >= 0 && sticker.y + sticker.height * sticker.scaleY <= 720);
  }
  assert.equal(new Set(stickers.map((sticker) => `${sticker.x},${sticker.y}`)).size, 3);
});

test("틀을 고르기 전이면 캔버스 전체를 한 칸으로 본다", async () => {
  const placement = await place({ layout: { canvasWidth: 480, canvasHeight: 720, slots: [] } });
  assert.ok(placement.x + 120 <= 480 && placement.x > 240);
  assert.ok(placement.y + 120 <= 720 && placement.y > 360);
});

test("끌어 놓은 스티커는 놓은 점이 가운데가 되고 다른 스티커가 있어도 비켜 가지 않는다", async () => {
  const secondSlot = fourCut.slots[1];
  const dropCenter = { x: secondSlot.x + 60, y: secondSlot.y + 80 };
  const already = toSticker(await place({ dropCenter }));
  const placement = await place({ dropCenter, stickers: [already], selectedSlotId: "slot-3" });
  const edge = placement.scale * 1000;

  assert.ok(Math.abs(placement.x + edge / 2 - dropCenter.x) < 1e-9);
  assert.ok(Math.abs(placement.y + edge / 2 - dropCenter.y) < 1e-9);
});

test("끌어 놓은 스티커의 크기는 놓은 칸을 기준으로 정한다", async () => {
  const layout = {
    canvasWidth: 480,
    canvasHeight: 720,
    slots: [{ id: "slot-1", x: 0, y: 0, width: 480, height: 400 }, { id: "slot-2", x: 0, y: 420, width: 200, height: 200 }],
  };
  const placement = await place({ layout, selectedSlotId: "slot-1", dropCenter: { x: 100, y: 500 } });
  assert.ok(Math.abs(placement.scale * 1000 - 90) < 1e-9); // 200 × 0.45
});

// 스티커가 캔버스 안에 다 들어오는지(계산 오차 0.001px)
const assertInsideCanvas = (sticker, layout) => {
  assert.ok(sticker.x >= -0.001 && sticker.x + sticker.width * sticker.scaleX <= layout.canvasWidth + 0.001, `가로 ${sticker.x}`);
  assert.ok(sticker.y >= -0.001 && sticker.y + sticker.height * sticker.scaleY <= layout.canvasHeight + 0.001, `세로 ${sticker.y}`);
};

for (const [label, dropCenter, corner] of [
  ["왼쪽 위 모서리 안쪽 2px", { x: 2, y: 2 }, { x: 0, y: 0 }],
  ["오른쪽 아래 모서리 안쪽 2px", { x: 478, y: 718 }, { x: 480, y: 720 }],
  ["캔버스 바깥", { x: -30, y: 900 }, { x: 0, y: 720 }],
]) {
  test(`${label}에 놓아도 스티커 전체가 캔버스 안에 들어와 그 모서리에 닿는다`, async () => {
    const sticker = toSticker(await place({ dropCenter }));
    const edge = sticker.scaleX * 1000;

    assertInsideCanvas(sticker, fourCut);
    assert.ok(Math.abs((corner.x === 0 ? sticker.x : sticker.x + edge) - corner.x) < 1e-9);
    assert.ok(Math.abs((corner.y === 0 ? sticker.y : sticker.y + edge) - corner.y) < 1e-9);
  });
}

// 바깥 손잡이는 스티커 가장자리에서 화면 25.5px(간격 12 + 손잡이 절반 12 + 테두리 절반 1.5)까지 나온다.
const HANDLE_REACH = 25.5;
for (const [label, displayScale] of [["390×844", 0.5], ["844×390", 1 / 3]]) {
  test(`${label}에서 바로 붙은 스티커는 어느 칸이든 바깥 손잡이가 화면 안에 다 보인다`, async () => {
    for (const layout of [fourCut, nineCut]) {
      for (const slot of layout.slots) {
        const { x, y, scale } = await place({ layout, displayScale, selectedSlotId: slot.id });
        const edge = scale * 1000;
        const reach = HANDLE_REACH / displayScale;

        assert.ok(x - reach >= 0 && x + edge + reach <= layout.canvasWidth, `${slot.id} 가로 ${x}`);
        assert.ok(y + edge + reach <= layout.canvasHeight, `${slot.id} 세로 ${y}`);
        assert.equal(getSlotAt(layout, { x, y, scale }), slot.id);
      }
    }
  });

  test(`${label}에서도 같은 칸에 네 번 붙이면 네 구석으로 나뉘고, 다섯 번 붙여도 같은 자리가 없다`, async () => {
    for (const { id: selectedSlotId } of fourCut.slots) {
      const stickers = await placeRepeatedly(5, { displayScale, selectedSlotId });
      const [bottomRight, bottomLeft, topRight, topLeft] = stickers;

      assert.ok(bottomLeft.x < bottomRight.x && bottomLeft.y === bottomRight.y, "둘째는 왼쪽 아래");
      assert.ok(topRight.x === bottomRight.x && topRight.y < bottomRight.y, "셋째는 오른쪽 위");
      assert.ok(topLeft.x === bottomLeft.x && topLeft.y === topRight.y, "넷째는 왼쪽 위");
      assert.equal(new Set(stickers.map(({ x, y }) => `${Math.round(x)},${Math.round(y)}`)).size, 5);
      stickers.forEach((sticker) => assertInsideCanvas(sticker, fourCut));
    }
  });
}

const CALENDAR_ROOT = "public/templates/calendar/2027/4x6";
const CALENDAR_PAGES = getCalendarPicker(JSON.parse(readFileSync(`${CALENDAR_ROOT}/catalog.json`, "utf8")))
  .flatMap(({ designs }) => designs).flatMap(({ pages }) => pages);
const getCalendarLayout = (page) => toCalendarEditorLayout(JSON.parse(readFileSync(`public${page.templatePath}`, "utf8")), page);

// 12개월 크레용 달력: 사진 칸이 약 53×79px로 가장 작다.
const getCrayonYearLayout = () => getCalendarLayout(CALENDAR_PAGES
  .find(({ monthsPerPage, templatePath }) => monthsPerPage === 12 && templatePath.endsWith("/01-Crayon.json")));

const getCenter = ({ x, y, width, height, scaleX, scaleY }) => ({ x: x + (width * scaleX) / 2, y: y + (height * scaleY) / 2 });
const getLongerGap = (a, b) => Math.max(Math.abs(getCenter(a).x - getCenter(b).x), Math.abs(getCenter(a).y - getCenter(b).y));

test("844×390의 9컷에서 세로로 긴 장식을 이어서 누르면 자리가 모두 다르다", async () => {
  // 첫 칸의 왼쪽 자리를 손잡이 때문에 크게 밀면서, 똑같이 겹친 자리도 빈 구석으로 보던 문제
  const stickers = await placeRepeatedly(5, { layout: nineCut, dimensions: { width: 378, height: 567 }, displayScale: 1 / 3 });
  assert.equal(new Set(stickers.map(({ x, y }) => `${Math.round(x)},${Math.round(y)}`)).size, 5);
});

test("모든 프레임과 달력 장의 어느 칸에서 시작해도, 어떤 화면 배율에서든 12번 이어서 붙인 스티커가 서로 16px 이상 비켜 있다", async () => {
  const { getStickerPlacement } = await loadModule();
  const layouts = [...Object.entries(FRAME_LAYOUTS), ...CALENDAR_PAGES.map((page) => [page.templatePath, getCalendarLayout(page)])];
  assert.ok(layouts.length > 100, `훑은 틀 ${layouts.length}개`);
  const shapes = [SQUARE, { width: 378, height: 567 }, { width: 800, height: 2000 }, { width: 1500, height: 500 }];
  const problems = [];

  for (const [name, layout] of layouts) {
    for (const displayScale of [null, 1.3, 0.5, 1 / 3, 0.2]) {
      for (const kind of ["decor", "cutout"]) {
        for (const dimensions of shapes) {
          for (const startSlotId of [null, ...layout.slots.map(({ id }) => id)]) {
            const stickers = [];
            for (let index = 0; index < 12; index += 1) {
              // 앱처럼 첫 스티커만 고른 칸에 붙고, 그다음은 마지막 스티커가 있는 칸을 따라갑니다.
              const selectedSlotId = index === 0 ? startSlotId : null;
              const sticker = toSticker(getStickerPlacement({ kind, dimensions, layout, displayScale, stickers, selectedSlotId, photoSlotIds: [] }), dimensions);
              const isTooClose = stickers.some((other) => getLongerGap(sticker, other) < 16 - 0.001);
              const isOutside = sticker.x < -0.001 || sticker.y < -0.001
                || sticker.x + dimensions.width * sticker.scaleX > layout.canvasWidth + 0.001
                || sticker.y + dimensions.height * sticker.scaleY > layout.canvasHeight + 0.001;
              if (isTooClose || isOutside) {
                problems.push(`${name} 배율 ${displayScale} ${kind} ${dimensions.width}×${dimensions.height} ${startSlotId}: ${index + 1}번째 ${isOutside ? "캔버스 밖" : "겹침"}`);
                break;
              }
              stickers.push(sticker);
            }
          }
        }
      }
    }
  }
  assert.equal(problems.length, 0, `${problems.length}가지\n${problems.slice(0, 10).join("\n")}`);
});

test("칸이 캔버스 왼쪽 위 끝에 붙어 있어 비켜 갈 곳이 없어도 이어서 붙인 자리가 모두 다르다", async () => {
  const layout = { canvasWidth: 480, canvasHeight: 720, slots: [{ id: "slot-1", x: 0, y: 0, width: 40, height: 40 }] };
  const stickers = await placeRepeatedly(30, { layout, displayScale: 1 / 3 });
  assert.equal(new Set(stickers.map(({ x, y }) => `${Math.round(x)},${Math.round(y)}`)).size, 30);
  stickers.forEach((sticker) => assertInsideCanvas(sticker, layout));
});

test("가장 작은 달력 칸에서는 장식도 내 사진도 칸보다 크게 붙지 않고 칸 안에 들어간다", async () => {
  const layout = getCrayonYearLayout();
  const smallSlots = layout.slots.filter(({ width }) => width < 64);
  assert.ok(smallSlots.length > 0);

  for (const slot of smallSlots) {
    for (const kind of ["decor", "cutout"]) {
      for (const displayScale of [undefined, 0.5]) {
        const { x, y, scale } = await place({ layout, kind, displayScale, selectedSlotId: slot.id });
        const edge = scale * 1000;
        assert.ok(x >= slot.x && x + edge <= slot.x + slot.width, `${slot.id} ${kind} 가로`);
        assert.ok(y >= slot.y && y + edge <= slot.y + slot.height, `${slot.id} ${kind} 세로`);
        assert.ok(edge >= slot.width * 0.9, `${slot.id} ${kind} 크기 ${edge}`); // 칸보다 훨씬 작아지지도 않음
      }
    }
  }
});

test("작은 칸이라도 끌어 놓으면 처음 크기를 줄이지 않는다", async () => {
  const layout = getCrayonYearLayout();
  const slot = layout.slots.find(({ width }) => width < 64);
  const placement = await place({ layout, kind: "cutout", dropCenter: { x: slot.x + 20, y: slot.y + 20 } });
  assert.ok(Math.abs(placement.scale * 1000 - 96) < 1e-9);
});

// 많이 부르는 시험은 모듈을 한 번만 읽습니다.
const loadCenteredPlace = async () => {
  const { getStickerPlacement } = await loadModule();
  return ({ layout, dimensions, displayScale, stickers = [] }) => toSticker(getStickerPlacement({
    kind: "cutout", layout, dimensions, displayScale, stickers, selectedSlotId: null, photoSlotIds: [], isCanvasCentered: true,
  }), dimensions);
};

const CUTOUT_SHAPES = [SQUARE, { width: 378, height: 567 }, { width: 800, height: 2000 }, { width: 1500, height: 500 }];

test("내 사진 스티커는 어느 프레임, 어느 화면 배율에서든 캔버스 가운데에 붙는다", async () => {
  const placeCentered = await loadCenteredPlace();
  for (const [name, layout] of Object.entries(FRAME_LAYOUTS)) {
    for (const displayScale of [undefined, 1.3, 0.5, 1 / 3]) {
      for (const dimensions of CUTOUT_SHAPES) {
        const { x, y } = getCenter(placeCentered({ layout, dimensions, displayScale }));
        assert.ok(Math.abs(x - layout.canvasWidth / 2) < 0.001 && Math.abs(y - layout.canvasHeight / 2) < 0.001, `${name} ${displayScale} ${x},${y}`);
      }
    }
  }
});

test("가운데에 붙일 때도 크기는 고른 칸(오린 원본 사진의 칸)을 기준으로 정한다", async () => {
  const layout = {
    canvasWidth: 480,
    canvasHeight: 720,
    slots: [{ id: "slot-1", x: 0, y: 0, width: 480, height: 400 }, { id: "slot-2", x: 0, y: 420, width: 200, height: 200 }],
  };
  const fromSecond = await place({ layout, kind: "cutout", selectedSlotId: "slot-2", isCanvasCentered: true });
  assert.ok(Math.abs(fromSecond.scale * 1000 - 120) < 1e-9); // 200 × 0.6
});

test("가운데에 이미 스티커가 있으면 겹치지 않는 가장 가까운 자리에 붙고, 옮겨 놓았으면 다시 가운데에 붙는다", async () => {
  const [first, second] = await placeRepeatedly(2, { kind: "cutout", isCanvasCentered: true });
  const isApart = second.x + second.width * second.scaleX <= first.x || first.x + first.width * first.scaleX <= second.x
    || second.y + second.height * second.scaleY <= first.y || first.y + first.height * first.scaleY <= second.y;
  assert.ok(isApart, "겹치지 않는다");
  assert.ok(getLongerGap(first, second) < first.width * first.scaleX + 16, "멀리 가지 않는다");
  assert.ok(second.y >= first.y, "같은 거리면 얼굴이 많은 위쪽보다 아래쪽");

  const moved = { ...first, x: 0, y: 0 };
  assert.deepEqual(await place({ kind: "cutout", isCanvasCentered: true, stickers: [moved] }), await place({ kind: "cutout", isCanvasCentered: true }));
});

test("모든 프레임에서 내 사진 스티커를 12번 이어서 붙여도 서로 16px 이상 비켜 있고 캔버스 안에 있다", async () => {
  const placeCentered = await loadCenteredPlace();
  for (const [name, layout] of Object.entries(FRAME_LAYOUTS)) {
    for (const displayScale of [undefined, 1.3, 0.5, 1 / 3]) {
      for (const dimensions of CUTOUT_SHAPES) {
        const stickers = [];
        for (let index = 0; index < 12; index += 1) stickers.push(placeCentered({ layout, dimensions, displayScale, stickers }));
        stickers.forEach((sticker, index) => {
          assertInsideCanvas(sticker, layout);
          assert.ok(stickers.slice(0, index).every((other) => getLongerGap(sticker, other) >= 16 - 0.001), `${name} ${displayScale} ${dimensions.width}×${dimensions.height} ${index + 1}번째`);
        });
      }
    }
  }
});

for (const [label, displayScale] of [["390×844", 0.5], ["844×390", 1 / 3]]) {
  test(`${label}에서 가운데에 이어서 붙인 내 사진 스티커 네 장은 바깥 손잡이가 화면 안에 다 보인다`, async () => {
    const reach = HANDLE_REACH / displayScale;
    for (const layout of [fourCut, nineCut]) {
      for (const { x, y, width, height, scaleX, scaleY } of await placeRepeatedly(4, { layout, kind: "cutout", displayScale, isCanvasCentered: true })) {
        assert.ok(x - reach >= -0.001 && x + width * scaleX + reach <= layout.canvasWidth + 0.001, `가로 ${x}`);
        assert.ok(y - reach >= -0.001 && y + height * scaleY + reach <= layout.canvasHeight + 0.001, `세로 ${y}`);
      }
    }
  });
}

test("App은 내 사진 스티커를 원본 사진 칸 크기로 캔버스 가운데에 붙이고, 날짜를 가리는 달력에서는 칸 안에 붙인다", () => {
  const source = readFileSync("src/App.tsx", "utf8");

  assert.match(source, /const isCanvasCentered = Boolean\(sticker\.cutout\) && !selectedCalendarPage;/);
  assert.match(source, /selectedSlotId: isCanvasCentered \? sourceSlotId : editorState\.selectedSlot,/);
});

test("App은 화면 배율을 넘겨 붙는 자리에 바깥 손잡이 여백을 둔다", () => {
  const source = readFileSync("src/App.tsx", "utf8");

  assert.match(source, /displayScale: stageDisplay \? stageDisplay\.size\.width \/ selectedLayout\.canvasWidth : null,/);
});

// 돌리기 손잡이: 스티커 가장자리에서 12px + offset 떨어진 곳에 한 변 27px로 그려진다.
const HANDLE_LAYOUT = { canvasWidth: 600, canvasHeight: 400 };
const getHandleBox = (sticker, displayScale, offset) => {
  const radians = (sticker.rotation * Math.PI) / 180;
  const halfWidth = (sticker.width * sticker.scaleX) / 2;
  const halfHeight = (sticker.height * sticker.scaleY) / 2;
  const centerX = (sticker.x + halfWidth * Math.cos(radians) - halfHeight * Math.sin(radians)) * displayScale;
  const centerY = (sticker.y + halfWidth * Math.sin(radians) + halfHeight * Math.cos(radians)) * displayScale;
  const distance = (halfHeight * displayScale + 12 + offset) * (sticker.flipX ? -1 : 1);
  const half = 13.5 * (Math.abs(Math.cos(radians)) + Math.abs(Math.sin(radians)));
  const x = centerX + Math.sin(radians) * distance;
  const y = centerY - Math.cos(radians) * distance;
  return { left: x - half, top: y - half, right: x + half, bottom: y + half };
};

test("돌리기 손잡이는 자리가 있으면 50px 띄우고, 모자라면 캔버스 안에 들어올 만큼만 스티커 쪽으로 당긴다", async () => {
  const { getRotateHandleOffset } = await loadModule();
  const base = { x: 200, y: 100, width: 200, height: 200, scaleX: 1, scaleY: 1, rotation: 0 };

  assert.equal(getRotateHandleOffset({ sticker: base, layout: HANDLE_LAYOUT, displayScale: 1 }), 50);
  for (const displayScale of [0.4, 1]) {
    for (const rotation of [0, 33, 90, -120, 180]) {
      for (const flipX of [false, true]) {
        for (const top of [8, 40, 100, 190]) {
          // 기울여도 가운데가 (300, top + 100)이 되게 놓는다.
          const radians = (rotation * Math.PI) / 180;
          const sticker = {
            ...base, rotation, flipX,
            x: 300 - 100 * Math.cos(radians) + 100 * Math.sin(radians),
            y: top + 100 - 100 * Math.sin(radians) - 100 * Math.cos(radians),
          };
          const box = getHandleBox(sticker, displayScale, getRotateHandleOffset({ sticker, layout: HANDLE_LAYOUT, displayScale }));
          const isInside = box.left > -0.01 && box.top > -0.01 && box.right < 600 * displayScale + 0.01 && box.bottom < 400 * displayScale + 0.01;
          assert.ok(isInside, `손잡이가 잘립니다: ${JSON.stringify({ displayScale, rotation, flipX, top, box })}`);
        }
      }
    }
  }
});

test("스티커를 캔버스 밖으로 밀어도 돌리기 손잡이는 스티커 가장자리 안쪽까지만 들어온다", async () => {
  const { getRotateHandleOffset } = await loadModule();
  const sticker = { x: 200, y: -150, width: 200, height: 200, scaleX: 1, scaleY: 1, rotation: 0 };

  assert.equal(getRotateHandleOffset({ sticker, layout: HANDLE_LAYOUT, displayScale: 1 }), -25.5);
});
