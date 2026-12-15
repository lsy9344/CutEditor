import test from "node:test";
import assert from "node:assert/strict";
import { closeSync, existsSync, openSync, readFileSync, readSync } from "node:fs";

import { findCalendarProblems, getCalendarMonthRangeLabel, getCalendarPageNames, getCalendarPicker, getFirstCalendarPage, toCalendarEditorLayout } from "../../src/templates/calendarCatalog.ts";
import { makeSaveFilename } from "../../src/state/saveFlow.ts";

// 실제 배포되는 catalog와 달력 장을 그대로 읽어 시험합니다.
const readPublicJson = (publicPath: string): unknown => JSON.parse(readFileSync(`public${publicPath}`, "utf8"));
const CATALOG = readPublicJson("/templates/calendar/2027/4x6/catalog.json");
const ALL_PAGES = getCalendarPicker(CATALOG).flatMap((option) => option.designs.flatMap((design) => design.pages));

test("고르기 목록은 catalog 순서대로 3·6·12개월이고, 개월 수마다 디자인 8개, 디자인마다 장 4·2·1장이다", () => {
  const picker = getCalendarPicker(CATALOG);

  assert.deepEqual(picker.map((option) => option.monthsPerPage), [3, 6, 12]);
  assert.deepEqual(picker.map((option) => option.label), ["3개월", "6개월", "12개월"]);
  assert.deepEqual(picker.map((option) => option.designs.length), [8, 8, 8]);
  assert.deepEqual(
    picker.map((option) => option.designs.map((design) => design.pages.length)),
    [[4, 4, 4, 4, 4, 4, 4, 4], [2, 2, 2, 2, 2, 2, 2, 2], [1, 1, 1, 1, 1, 1, 1, 1]],
  );
  assert.deepEqual(
    picker[0].designs.map((design) => design.name),
    ["크레용", "숲속 수채화", "별빛 여행", "프렌치 피크닉", "모노크롬", "첫 사계절", "지중해 여행", "핑크 리본"],
  );
});

test("디자인을 고르면 열릴 장은 그 디자인의 첫 장(1월 시작)이다", () => {
  for (const option of getCalendarPicker(CATALOG)) {
    for (const design of option.designs) {
      const firstPage = getFirstCalendarPage(design);
      assert.equal(firstPage.startMonth, 1, design.id);
      assert.equal(firstPage.endMonth, option.monthsPerPage, design.id);
    }
  }
});

test("장 id는 연도·크기·개월 수·디자인 id·시작월로 만들고 56장 모두 다르다", () => {
  const picker = getCalendarPicker(CATALOG);
  const crayonThreeMonths = picker[0].designs[0].pages;
  assert.deepEqual(crayonThreeMonths.map((page) => page.id), [
    "calendar-2027-4x6-3m-01-Crayon-01",
    "calendar-2027-4x6-3m-01-Crayon-04",
    "calendar-2027-4x6-3m-01-Crayon-07",
    "calendar-2027-4x6-3m-01-Crayon-10",
  ]);
  assert.equal(picker[2].designs[0].pages[0].id, "calendar-2027-4x6-12m-01-Crayon-01");

  const allIds = picker.flatMap((option) => option.designs.flatMap((design) => design.pages.map((page) => page.id)));
  assert.equal(allIds.length, 56);
  assert.equal(new Set(allIds).size, 56);
});

test("고르기 목록의 장마다 미리보기 옆 같은 이름의 .thumb.webp 썸네일 경로가 있다", () => {
  const picker = getCalendarPicker(CATALOG);
  const crayonThreeMonths = picker[0].designs[0].pages[0];
  assert.equal(crayonThreeMonths.previewPath, "/templates/calendar/2027/4x6/3-month/01-Crayon-01-03.jpg");
  assert.equal(crayonThreeMonths.thumbnailPath, "/templates/calendar/2027/4x6/3-month/01-Crayon-01-03.thumb.webp");
  assert.equal(picker[2].designs[0].pages[0].thumbnailPath, "/templates/calendar/2027/4x6/01-Crayon.thumb.webp");
});

const tinyCatalog = (overrides: { template?: string; styles?: unknown[] } = {}) => ({
  year: 2027,
  categories: [
    { monthsPerPage: 3, label: "3개월", styles: overrides.styles ?? [] },
    {
      monthsPerPage: 12,
      label: "12개월",
      styles: [{ id: "01-Crayon", name: "크레용", pages: [{ startMonth: 1, endMonth: 12, template: overrides.template ?? "/a.json", preview: "/a.jpg" }] }],
    },
  ],
});

test("디자인이 없는 개월 수는 고르기 목록에서 빠진다", () => {
  assert.deepEqual(getCalendarPicker(tinyCatalog()).map((option) => option.monthsPerPage), [12]);
});

test("장 id는 파일 경로가 달라도 같다", () => {
  const fromA = getCalendarPicker(tinyCatalog({ template: "/a.json" }))[0].designs[0].pages[0].id;
  const fromB = getCalendarPicker(tinyCatalog({ template: "/other/place.json" }))[0].designs[0].pages[0].id;
  assert.equal(fromA, fromB);
});

test("이름표는 사람용 이름(월 범위는 –)과 파일 이름 조각(월 범위는 -)을 돌려주고, 12개월은 월 범위를 붙이지 않는다", () => {
  const [threeMonths, sixMonths, twelveMonths] = getCalendarPicker(CATALOG);

  assert.deepEqual(getCalendarPageNames(threeMonths.designs[0].pages[0]), { label: "3개월 1–3월", fileNamePart: "3개월_1-3월" });
  assert.deepEqual(getCalendarPageNames(threeMonths.designs[0].pages[1]), { label: "3개월 4–6월", fileNamePart: "3개월_4-6월" });
  assert.deepEqual(getCalendarPageNames(sixMonths.designs[7].pages[1]), { label: "6개월 7–12월", fileNamePart: "6개월_7-12월" });
  assert.deepEqual(getCalendarPageNames(twelveMonths.designs[3].pages[0]), { label: "12개월", fileNamePart: "12개월" });
});

test("월 범위 버튼 이름은 장의 월 범위다(3개월 4장, 6개월 2장)", () => {
  const [threeMonths, sixMonths] = getCalendarPicker(CATALOG);

  assert.deepEqual(threeMonths.designs[0].pages.map(getCalendarMonthRangeLabel), ["1–3월", "4–6월", "7–9월", "10–12월"]);
  assert.deepEqual(sixMonths.designs[0].pages.map(getCalendarMonthRangeLabel), ["1–6월", "7–12월"]);
});

test("3·6개월의 어느 장을 저장해도 파일 이름에 그 장의 월 범위가 들어간다", () => {
  const date = new Date(2026, 11, 15, 14, 3, 9);
  const [threeMonths, sixMonths] = getCalendarPicker(CATALOG);
  const filenameOf = (page: (typeof ALL_PAGES)[number]) => makeSaveFilename(date, getCalendarPageNames(page).fileNamePart);

  assert.deepEqual(threeMonths.designs[2].pages.map(filenameOf), [
    "달력_3개월_1-3월_2026-12-15_140309.png",
    "달력_3개월_4-6월_2026-12-15_140309.png",
    "달력_3개월_7-9월_2026-12-15_140309.png",
    "달력_3개월_10-12월_2026-12-15_140309.png",
  ]);
  assert.deepEqual(sixMonths.designs[5].pages.map(filenameOf), [
    "달력_6개월_1-6월_2026-12-15_140309.png",
    "달력_6개월_7-12월_2026-12-15_140309.png",
  ]);
  // 모든 3·6개월 장: 시작월-끝월이 이름에 있습니다.
  for (const page of ALL_PAGES.filter((candidate) => candidate.monthsPerPage !== 12)) {
    assert.ok(filenameOf(page).startsWith(`달력_${page.monthsPerPage}개월_${page.startMonth}-${page.endMonth}월_`), page.id);
  }
});

type PageJsonForTest = { overlay: string; canvas: { background: string }; slots: unknown[] };

test("56장 모두 편집기 틀로 바꾸면 세로 480×720이고, 칸은 slot-1부터 이어지며 캔버스 안에 있다", () => {
  assert.equal(ALL_PAGES.length, 56);
  for (const page of ALL_PAGES) {
    const pageJson = readPublicJson(page.templatePath) as PageJsonForTest;
    const layout = toCalendarEditorLayout(pageJson, page);

    assert.equal(layout.id, page.id);
    assert.equal(layout.canvasWidth, 480, page.id);
    assert.equal(layout.canvasHeight, 720, page.id);
    assert.equal(layout.orientation, "vertical", page.id);
    assert.equal(layout.slots.length, pageJson.slots.length, page.id);
    assert.deepEqual(layout.slots.map((slot) => slot.id), pageJson.slots.map((_, index) => `slot-${index + 1}`), page.id);
    for (const slot of layout.slots) {
      assert.ok(slot.x >= 0 && slot.y >= 0 && slot.width > 0 && slot.height > 0, `${page.id} ${slot.id}`);
      assert.ok(slot.x + slot.width <= 480 + 1e-6, `${page.id} ${slot.id} 오른쪽`);
      assert.ok(slot.y + slot.height <= 720 + 1e-6, `${page.id} ${slot.id} 아래`);
    }
  }
});

test("달력 틀은 오버레이를 사진 위에 칠하지 않고 얹고, 칸 밑에 디자인 배경색을 깔며, 색 잠금·꽉 채우기다", () => {
  for (const page of ALL_PAGES) {
    const pageJson = readPublicJson(page.templatePath) as PageJsonForTest;
    const layout = toCalendarEditorLayout(pageJson, page);

    assert.deepEqual(layout.overlay, { sources: [pageJson.overlay], paintsFrameColor: false, isAbovePhotos: true }, page.id);
    assert.equal(layout.slotBackgroundColor, pageJson.canvas.background, page.id);
    assert.equal(layout.isFrameColorLocked, true, page.id);
    assert.equal(layout.photoFit, "cover", page.id);
  }
});

test("mm는 같은 배율(480/101.6)로 px가 되고, 틀 이름표는 디자인 이름과 월 범위다", () => {
  const crayonFirst = ALL_PAGES.find((page) => page.id === "calendar-2027-4x6-3m-01-Crayon-01");
  assert.ok(crayonFirst);
  const layout = toCalendarEditorLayout(readPublicJson(crayonFirst.templatePath), crayonFirst);

  // s1: x 7.9375mm, w 35.941mm
  assert.equal(layout.slots[0].x, 37.5);
  assert.ok(Math.abs(layout.slots[0].width - 169.8) < 0.01);
  assert.equal(layout.label, "크레용 3개월 1–3월");
});

const readAllPageJson = (): Record<string, unknown> =>
  Object.fromEntries(ALL_PAGES.map((page) => [page.templatePath, readPublicJson(page.templatePath)]));

test("실제 catalog와 달력 장 56개는 형식 검사 문제가 하나도 없다", () => {
  assert.deepEqual(findCalendarProblems({ catalog: CATALOG, pageJsonByTemplate: readAllPageJson() }), []);
});

// 일부러 틀린 작은 예제: 12개월 장 하나짜리 catalog에 장 JSON 하나
const goodSlot = () => ({ id: "s1", x_mm: 10, y_mm: 10, w_mm: 30, h_mm: 20, rotation: 0, mode: "cover" });
const goodPageJson = () => ({
  id: "x",
  name: "x",
  canvas: { width_mm: 101.6, height_mm: 152.4, dpi: 600, bleed_mm: 0, safe_mm: 2, background: "#ffffff" },
  overlay: "/a.png",
  slots: [goodSlot()],
  texts: [],
});
const goodTinyCatalog = (pages: unknown[] = [{ startMonth: 1, endMonth: 12, template: "/a.json", preview: "/a.jpg" }]) => ({
  year: 2027,
  categories: [{ monthsPerPage: 12, label: "12개월", styles: [{ id: "01-Crayon", name: "크레용", pages }] }],
});
const problemsOf = ({ catalog = goodTinyCatalog(), pageJson = goodPageJson() as unknown } = {}) =>
  findCalendarProblems({ catalog, pageJsonByTemplate: { "/a.json": pageJson, "/b.json": pageJson } });

test("작은 바른 예제는 문제가 없다", () => {
  assert.deepEqual(problemsOf(), []);
});

test("형식 검사는 기운 칸을 잡는다", () => {
  const pageJson = { ...goodPageJson(), slots: [{ ...goodSlot(), rotation: 5 }] };
  const problems = problemsOf({ pageJson });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /기울/);
});

test("형식 검사는 캔버스 밖으로 나간 칸을 잡는다", () => {
  const pageJson = { ...goodPageJson(), slots: [{ ...goodSlot(), x_mm: 90, w_mm: 30 }] };
  const problems = problemsOf({ pageJson });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /캔버스 밖/);
});

test("형식 검사는 칸이 없는 장을 잡는다", () => {
  const problems = problemsOf({ pageJson: { ...goodPageJson(), slots: [] } });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /칸이 없/);
});

test("형식 검사는 4×6 세로가 아닌 캔버스를 잡는다", () => {
  const pageJson = { ...goodPageJson(), canvas: { ...goodPageJson().canvas, width_mm: 152.4, height_mm: 101.6 } };
  const problems = problemsOf({ pageJson });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /4×6/);
});

test("형식 검사는 빠진 필드를 잡는다", () => {
  const withoutOverlay: Record<string, unknown> = goodPageJson();
  delete withoutOverlay.overlay;
  assert.match(problemsOf({ pageJson: withoutOverlay }).join("\n"), /overlay/);

  const withoutTemplate = goodTinyCatalog([{ startMonth: 1, endMonth: 12, preview: "/a.jpg" }]);
  assert.match(problemsOf({ catalog: withoutTemplate }).join("\n"), /template/);

  const slotWithoutWidth: Record<string, unknown> = goodSlot();
  delete slotWithoutWidth.w_mm;
  assert.match(problemsOf({ pageJson: { ...goodPageJson(), slots: [slotWithoutWidth] } }).join("\n"), /w_mm/);
});

const threeMonthCatalog = (ranges: [number, number][]) => ({
  year: 2027,
  categories: [{
    monthsPerPage: 3,
    label: "3개월",
    styles: [{ id: "01-Crayon", name: "크레용", pages: ranges.map(([startMonth, endMonth]) => ({ startMonth, endMonth, template: "/a.json", preview: "/a.jpg" })) }],
  }],
});

test("형식 검사는 겹치는 월 범위를 잡는다(같은 시작월이면 장 id도 겹친다)", () => {
  const overlapping = problemsOf({ catalog: threeMonthCatalog([[1, 3], [3, 5], [6, 8], [10, 12]]) }).join("\n");
  assert.match(overlapping, /겹/);

  const duplicated = problemsOf({ catalog: threeMonthCatalog([[1, 3], [4, 6], [4, 6], [7, 9], [10, 12]]) }).join("\n");
  assert.match(duplicated, /장 id가 겹/);
});

test("형식 검사는 월 범위의 빈틈, 개월 수와 맞지 않는 범위, 1–12월 밖 범위를 잡는다", () => {
  assert.match(problemsOf({ catalog: threeMonthCatalog([[1, 3], [4, 6], [10, 12]]) }).join("\n"), /빈/);
  assert.match(problemsOf({ catalog: threeMonthCatalog([[1, 3], [4, 6], [7, 10], [11, 12]]) }).join("\n"), /개월 수와 맞지/);
  assert.match(problemsOf({ catalog: threeMonthCatalog([[1, 3], [4, 6], [7, 9], [10, 12], [12, 14]]) }).join("\n"), /1–12월/);
});

test("형식 검사는 catalog가 가리키는 장 JSON이 없으면 잡는다", () => {
  const catalog = goodTinyCatalog([{ startMonth: 1, endMonth: 12, template: "/missing.json", preview: "/a.jpg" }]);
  assert.match(problemsOf({ catalog }).join("\n"), /missing\.json/);
});

test("56장 모두 미리보기와 틀의 오버레이 파일이 public/에 있다", () => {
  for (const page of ALL_PAGES) {
    assert.ok(existsSync(`public${page.previewPath}`), `${page.id} 미리보기 ${page.previewPath}`);
    const layout = toCalendarEditorLayout(readPublicJson(page.templatePath), page);
    for (const source of layout.overlay.sources) {
      assert.ok(existsSync(`public${source}`), `${page.id} 오버레이 ${source}`);
    }
  }
});

// 카드는 개월 수 하나에 8장씩 받으므로 장당 한도를 둡니다(Vercel 전송량). 320px는 휴대폰 카드 폭(81~116px)의 2~3배,
// 태블릿 카드 폭(약 300px)과 비슷합니다(데스크톱 카드는 74px).
const THUMBNAIL_MAX_BYTES = 40 * 1024;

test("56장 모두 썸네일이 320×480 손실 WebP이고 40KB 이하다", () => {
  for (const page of ALL_PAGES) {
    assert.ok(existsSync(`public${page.thumbnailPath}`), `${page.id} 썸네일 ${page.thumbnailPath}`);
    const thumbnail = readFileSync(`public${page.thumbnailPath}`);
    assert.equal(thumbnail.toString("ascii", 0, 4), "RIFF", page.id);
    assert.equal(thumbnail.toString("ascii", 8, 16), "WEBPVP8 ", page.id);
    assert.deepEqual([thumbnail.readUInt16LE(26) & 0x3fff, thumbnail.readUInt16LE(28) & 0x3fff], [320, 480], page.id);
    assert.ok(thumbnail.length <= THUMBNAIL_MAX_BYTES, `${page.id} 썸네일 ${thumbnail.length} B`);
  }
});

// 오버레이는 장당 최대 2.3MB라 PNG 머리(서명 8B + IHDR)만 읽습니다. 투명 영역 검사는 scripts/prepare-calendar-assets.mjs가 합니다.
const readPngHeader = (path: string): Buffer => {
  const header = Buffer.alloc(26);
  const file = openSync(path, "r");
  try {
    readSync(file, header, 0, header.length, 0);
  } finally {
    closeSync(file);
  }
  return header;
};

test("56장 모두 오버레이가 PNG 머리 정보상 2400×3600 8비트 RGBA다", () => {
  for (const page of ALL_PAGES) {
    const [overlayPath] = toCalendarEditorLayout(readPublicJson(page.templatePath), page).overlay.sources;
    const header = readPngHeader(`public${overlayPath}`);
    assert.equal(header.toString("hex", 0, 8), "89504e470d0a1a0a", `${page.id} PNG 서명`);
    assert.equal(header.toString("ascii", 12, 16), "IHDR", page.id);
    assert.deepEqual([header.readUInt32BE(16), header.readUInt32BE(20)], [2400, 3600], `${page.id} 크기`);
    assert.deepEqual([header[24], header[25]], [8, 6], `${page.id} 비트 깊이·색 형식(6 = RGBA)`);
  }
});
