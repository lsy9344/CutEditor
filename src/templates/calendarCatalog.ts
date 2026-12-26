import type { EditorLayout } from "../types/editorLayout.ts";

// 달력 카탈로그: 이미 읽은 catalog·달력 장 JSON만 받는 순수 모듈입니다(스펙 '새 모듈: 달력 카탈로그').
// 파일을 불러오는 일은 앱이 하고, 테스트는 public/의 실제 파일을 그대로 넘깁니다.

// startYear는 catalog 연도가 아닌 해에 시작하는 장(2026년 12월 시작)에만 적습니다.
type CatalogPageJson = { startYear?: number; startMonth: number; endMonth: number; template: string; preview: string };
type CatalogStyleJson = { id: string; name: string; pages: CatalogPageJson[] };
type CatalogCategoryJson = { monthsPerPage: number; label: string; styles: CatalogStyleJson[] };
type CatalogJson = { year: number; categories: CatalogCategoryJson[] };
type PageSlotJson = { id: string; x_mm: number; y_mm: number; w_mm: number; h_mm: number; rotation?: number };
type PageJson = {
  canvas: { width_mm: number; height_mm: number; background: string };
  overlay: string;
  slots: PageSlotJson[];
};

// 달력 장 하나. 디자인·개월 수·월 범위로 정해집니다.
export type CalendarPage = {
  id: string;
  // 시작 연도. 해를 넘기는 장(12–2월)은 시작한 해입니다.
  year: number;
  monthsPerPage: number;
  designId: string;
  designName: string;
  startMonth: number;
  endMonth: number;
  templatePath: string;
  previewPath: string;
  thumbnailPath: string;
};

// 지금 보여 주는 catalog. 다른 연도는 이 한 줄로 갈아 끼웁니다(결정 Q18).
export const CALENDAR_CATALOG_PATH = "/templates/calendar/2027/4x6/catalog.json";

// 지금 catalog는 4×6 달력만 담고, 형식 검사가 캔버스 크기를 4×6으로 확인합니다.
const CALENDAR_SIZE = "4x6";

// 디자인 카드 썸네일은 미리보기 옆에 같은 이름으로 둡니다(…/01-Crayon-01-03.jpg → …/01-Crayon-01-03.thumb.webp).
// catalog 형식은 그대로 두고, 자산 준비 스크립트(scripts/prepare-calendar-assets.mjs)도 이 규칙으로 파일을 씁니다.
const toCalendarThumbnailPath = (previewPath: string): string => previewPath.replace(/\.[^./]+$/, ".thumb.webp");

const padMonth = (month: number): string => String(month).padStart(2, "0");

// 장 id는 파일 경로에 기대지 않습니다. 경로를 옮겨도 같은 장은 같은 id입니다.
const makeCalendarPageId = ({ year, monthsPerPage, designId, startMonth }: { year: number; monthsPerPage: number; designId: string; startMonth: number }): string =>
  `calendar-${year}-${CALENDAR_SIZE}-${monthsPerPage}m-${designId}-${padMonth(startMonth)}`;

// 장 하나가 덮는 달 수. 끝 월이 시작 월보다 작으면 다음 해로 넘어간 장입니다(12–2월 = 3개월).
const countPageMonths = ({ startMonth, endMonth }: { startMonth: number; endMonth: number }): number =>
  ((endMonth - startMonth + 12) % 12) + 1;

// 날짜순: 시작 연도, 그다음 시작월.
const compareCalendarPages = (a: { year: number; startMonth: number }, b: { year: number; startMonth: number }): number =>
  a.year - b.year || a.startMonth - b.startMonth;

export type CalendarDesign = { id: string; name: string; pages: CalendarPage[] };

export type CalendarMonthsOption = { monthsPerPage: number; label: string; designs: CalendarDesign[] };

// 고르기 목록: 개월 수를 catalog 순서대로 돌려줍니다. 디자인이 없는 개월 수는 뺍니다.
// 디자인의 장은 날짜순입니다(월 범위 버튼 순서).
export const getCalendarPicker = (catalog: unknown): CalendarMonthsOption[] => {
  const { year, categories } = catalog as CatalogJson;

  return categories
    .map((category) => ({
      monthsPerPage: category.monthsPerPage,
      label: category.label,
      designs: category.styles.map((style) => ({
        id: style.id,
        name: style.name,
        pages: style.pages
          .map((page) => {
            const startYear = page.startYear ?? year;
            return {
              id: makeCalendarPageId({ year: startYear, monthsPerPage: category.monthsPerPage, designId: style.id, startMonth: page.startMonth }),
              year: startYear,
              monthsPerPage: category.monthsPerPage,
              designId: style.id,
              designName: style.name,
              startMonth: page.startMonth,
              endMonth: page.endMonth,
              templatePath: page.template,
              previewPath: page.preview,
              thumbnailPath: toCalendarThumbnailPath(page.preview),
            };
          })
          .sort(compareCalendarPages),
      })),
    }))
    .filter((option) => option.designs.length > 0);
};

// 달력 패널을 처음 열 때 펴 둘 개월 수: 손님 넷 중 셋이 고른 12개월(2026-12 사용 기록), 없으면 첫 개월 수.
// 개월 수를 누르기 전에도 디자인 카드가 보이게 합니다(빈 패널에서 떠나는 손님이 많았음).
const DEFAULT_MONTHS_PER_PAGE = 12;
export const getDefaultMonthsPerPage = (calendarPicker: CalendarMonthsOption[]): number | null => (
  calendarPicker.find((option) => option.monthsPerPage === DEFAULT_MONTHS_PER_PAGE) ?? calendarPicker[0]
)?.monthsPerPage ?? null;

// 인기 달력 디자인 TOP 4(2026-12-24~26 사용 기록). 패널 맨 앞에 보여 굴리지 않고 고르게 합니다.
export const POPULAR_CALENDAR_DESIGN_IDS = ["01-Crayon", "02-Woodland", "05-Awaiting", "09-Winter"] as const;

export const orderPopularCalendarDesigns = (designs: CalendarDesign[]): CalendarDesign[] => {
  const popularDesigns = POPULAR_CALENDAR_DESIGN_IDS.flatMap((popularId) => designs.filter((design) => design.id === popularId));
  return [...popularDesigns, ...designs.filter((design) => !popularDesigns.includes(design))];
};

// 디자인 카드를 누르면 열릴 가장 이른 장입니다(12월 시작 장이 있으면 그 장).
export const getFirstCalendarPage = (design: CalendarDesign): CalendarPage =>
  design.pages.reduce((first, page) => (compareCalendarPages(page, first) < 0 ? page : first));

const toYearMonthNumber = (year: number, month: number): number => year * 12 + (month - 1);

const doesPageCoverYearMonth = (page: CalendarPage, targetYear: number, targetMonth: number): boolean => {
  const start = toYearMonthNumber(page.year, page.startMonth);
  const target = toYearMonthNumber(targetYear, targetMonth);
  const span = countPageMonths(page);
  return target >= start && target < start + span;
};

// 오늘 날짜에 맞춰 기본으로 열 달력 장을 고릅니다.
// 12월 25일 이후에는 새해 1월 장(예: 2027년 1월)을 우선으로 보여 연말·새해 전환 시 바로 새해 달력을 열게 합니다.
export const getDefaultCalendarPage = (design: CalendarDesign, now: Date = new Date()): CalendarPage => {
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const isLateDecember = currentMonth === 12 && now.getDate() >= 25;
  const targetYear = isLateDecember ? currentYear + 1 : currentYear;
  const targetMonth = isLateDecember ? 1 : currentMonth;
  const targetValue = toYearMonthNumber(targetYear, targetMonth);

  const sortedPages = [...design.pages].sort(compareCalendarPages);
  const lastPage = sortedPages[sortedPages.length - 1];
  const latestYearFirstPage = lastPage ? sortedPages.find((page) => page.year === lastPage.year) ?? lastPage : undefined;
  return (
    sortedPages.find((page) => page.year === targetYear && page.startMonth === targetMonth)
    ?? sortedPages.find((page) => page.year === targetYear && doesPageCoverYearMonth(page, targetYear, targetMonth))
    ?? sortedPages.find((page) => doesPageCoverYearMonth(page, targetYear, targetMonth))
    ?? sortedPages.find((page) => page.year === targetYear)
    ?? sortedPages.find((page) => toYearMonthNumber(page.year, page.startMonth) >= targetValue)
    ?? latestYearFirstPage
    ?? getFirstCalendarPage(design)
  );
};

// 월 범위 버튼 이름: "4–6월", 해를 넘기면 "12–2월"
export const getCalendarMonthRangeLabel = (page: CalendarPage): string => `${page.startMonth}–${page.endMonth}월`;

// 이름표: 사람용 이름("3개월 4–6월")과 파일 이름 조각("3개월_4-6월").
// 1–12월 한 해 전체인 12개월 장은 월 범위를 붙이지 않고, 12월에 시작하는 12개월 장은 "12개월 12–11월"입니다.
export const getCalendarPageNames = (page: CalendarPage): { label: string; fileNamePart: string } => {
  const monthsLabel = `${page.monthsPerPage}개월`;
  const isWholeYear = page.monthsPerPage === 12 && page.startMonth === 1;
  if (isWholeYear) return { label: monthsLabel, fileNamePart: monthsLabel };

  return {
    label: `${monthsLabel} ${getCalendarMonthRangeLabel(page)}`,
    fileNamePart: `${monthsLabel}_${page.startMonth}-${page.endMonth}월`,
  };
};

// 4×6인치 세로를 세로 프레임과 같은 논리 캔버스(480×720)로 옮깁니다. 가로·세로 배율이 같습니다(ADR 0001).
const CANVAS_WIDTH_MM = 101.6;
const CANVAS_HEIGHT_MM = 152.4;
const LOGICAL_CANVAS_WIDTH = 480;
const LOGICAL_CANVAS_HEIGHT = 720;
// 장 JSON의 mm를 논리 캔버스 px로 바꿉니다(저장 dpi와 무관).
const mmToLogicalPx = (mm: number): number => (mm * LOGICAL_CANVAS_WIDTH) / CANVAS_WIDTH_MM;

// 편집기 틀로 바꾸기. dpi·bleed·safe·texts·칸 rotation은 쓰지 않습니다.
// 칸은 JSON 순서대로 프레임과 같은 이름(slot-1…)을 받아 프레임↔달력 전환에서 같은 번호 칸이 맞습니다.
export const toCalendarEditorLayout = (pageJson: unknown, page: CalendarPage): EditorLayout => {
  const { canvas, overlay, slots } = pageJson as PageJson;

  return {
    id: page.id,
    label: `${page.designName} ${getCalendarPageNames(page).label}`,
    slots: slots.map((slot, index) => ({
      id: `slot-${index + 1}`,
      x: mmToLogicalPx(slot.x_mm),
      y: mmToLogicalPx(slot.y_mm),
      width: mmToLogicalPx(slot.w_mm),
      height: mmToLogicalPx(slot.h_mm),
    })),
    canvasWidth: LOGICAL_CANVAS_WIDTH,
    canvasHeight: LOGICAL_CANVAS_HEIGHT,
    orientation: "vertical",
    // 오버레이가 칸 모양(하트·원)을 정하므로 사진 위에 얹고, 프레임 색으로 칠하지 않습니다.
    overlay: { sources: [overlay], paintsFrameColor: false, isAbovePhotos: true },
    slotBackgroundColor: canvas.background,
    isFrameColorLocked: true,
    photoFit: "cover",
  };
};

// 형식 검사: catalog와 장 JSON의 문제를 사람이 읽을 문장으로 모읍니다. 문제가 없으면 빈 목록입니다.
// 운영자가 장을 잘못 넣으면 배포 전 테스트가 실패하게 하는 용도입니다(스펙 사용자 이야기 46).
type FieldKind = "string" | "number" | "array" | "object";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const hasKind = (value: unknown, kind: FieldKind): boolean => {
  if (kind === "array") return Array.isArray(value);
  if (kind === "object") return isRecord(value);
  return typeof value === kind;
};

const findMissingFields = (value: unknown, fields: [string, FieldKind][], where: string): string[] => {
  if (!isRecord(value)) return [`${where}: 객체가 아니에요.`];
  return fields
    .filter(([name, kind]) => !hasKind(value[name], kind))
    .map(([name]) => `${where}: 필드 ${name}가 없거나 형식이 달라요.`);
};

const MM_TOLERANCE = 0.01;

const findPageJsonProblems = (pageJson: unknown, where: string): string[] => {
  const missing = findMissingFields(pageJson, [["canvas", "object"], ["overlay", "string"], ["slots", "array"]], where);
  if (missing.length > 0) return missing;

  const { canvas, slots } = pageJson as { canvas: unknown; slots: unknown[] };
  const problems = findMissingFields(canvas, [["width_mm", "number"], ["height_mm", "number"], ["background", "string"]], `${where} canvas`);
  if (problems.length === 0) {
    const { width_mm: widthMm, height_mm: heightMm } = canvas as { width_mm: number; height_mm: number };
    const isFourBySixPortrait = Math.abs(widthMm - CANVAS_WIDTH_MM) <= MM_TOLERANCE && Math.abs(heightMm - CANVAS_HEIGHT_MM) <= MM_TOLERANCE;
    if (!isFourBySixPortrait) problems.push(`${where}: 캔버스가 4×6 세로(101.6×152.4mm)가 아니에요(${widthMm}×${heightMm}mm).`);
  }

  if (slots.length === 0) problems.push(`${where}: 칸이 없어요.`);
  slots.forEach((slot, index) => {
    const slotWhere = `${where} 칸 ${index + 1}`;
    const slotMissing = findMissingFields(slot, [["id", "string"], ["x_mm", "number"], ["y_mm", "number"], ["w_mm", "number"], ["h_mm", "number"]], slotWhere);
    if (slotMissing.length > 0) {
      problems.push(...slotMissing);
      return;
    }
    const { x_mm: x, y_mm: y, w_mm: w, h_mm: h, rotation } = slot as PageSlotJson;
    if ((rotation ?? 0) !== 0) problems.push(`${slotWhere}: 칸이 기울어 있어요(rotation ${rotation}). 칸은 기울지 않은 직사각형이어야 해요.`);
    const isInside = x >= 0 && y >= 0 && w > 0 && h > 0
      && x + w <= CANVAS_WIDTH_MM + MM_TOLERANCE && y + h <= CANVAS_HEIGHT_MM + MM_TOLERANCE;
    if (!isInside) problems.push(`${slotWhere}: 칸이 캔버스 밖에 있어요.`);
  });
  return problems;
};

// 디자인 안에서 같은 해에 시작하는 장끼리 달이 겹치지 않는지 봅니다. 해를 넘기는 12월 시작 장은 다음 해 장과 겹쳐도 되고,
// 한 해를 다 채우지 않아도 됩니다(받은 장만 있는 계절 디자인).
const findMonthOverlapProblems = (ranges: { year: number; startMonth: number; endMonth: number }[], where: string): string[] => {
  const problems: string[] = [];
  let currentYear: number | null = null;
  let nextMonth = 1;
  for (const range of [...ranges].sort(compareCalendarPages)) {
    if (range.year !== currentYear) {
      currentYear = range.year;
      nextMonth = 1;
    }
    if (range.startMonth < nextMonth) problems.push(`${where}: ${range.startMonth}–${range.endMonth}월이 앞 장과 겹쳐요.`);
    nextMonth = Math.max(nextMonth, range.startMonth + countPageMonths(range));
  }
  return problems;
};

export const findCalendarProblems = ({
  catalog,
  pageJsonByTemplate,
}: {
  catalog: unknown;
  pageJsonByTemplate: Record<string, unknown>;
}): string[] => {
  const catalogMissing = findMissingFields(catalog, [["year", "number"], ["categories", "array"]], "catalog");
  if (catalogMissing.length > 0) return catalogMissing;

  const { year, categories } = catalog as { year: number; categories: unknown[] };
  const problems: string[] = [];
  const seenPageIds = new Set<string>();

  categories.forEach((category, categoryIndex) => {
    const categoryWhere = `catalog 개월 수 ${categoryIndex + 1}`;
    const categoryMissing = findMissingFields(category, [["monthsPerPage", "number"], ["label", "string"], ["styles", "array"]], categoryWhere);
    if (categoryMissing.length > 0) {
      problems.push(...categoryMissing);
      return;
    }
    const { monthsPerPage, styles } = category as { monthsPerPage: number; styles: unknown[] };

    styles.forEach((style, styleIndex) => {
      const styleWhere = `${monthsPerPage}개월 디자인 ${styleIndex + 1}`;
      const styleMissing = findMissingFields(style, [["id", "string"], ["name", "string"], ["pages", "array"]], styleWhere);
      if (styleMissing.length > 0) {
        problems.push(...styleMissing);
        return;
      }
      const { id: designId, pages } = style as { id: string; pages: unknown[] };
      const designWhere = `${monthsPerPage}개월 ${designId}`;
      const validRanges: { year: number; startMonth: number; endMonth: number }[] = [];

      pages.forEach((page, pageIndex) => {
        const pageWhere = `${designWhere} 장 ${pageIndex + 1}`;
        const pageMissing = findMissingFields(page, [["startMonth", "number"], ["endMonth", "number"], ["template", "string"], ["preview", "string"]], pageWhere);
        if (pageMissing.length > 0) {
          problems.push(...pageMissing);
          return;
        }
        const { startYear, startMonth, endMonth, template } = page as CatalogPageJson;
        if (startYear !== undefined && typeof startYear !== "number") problems.push(`${pageWhere}: 필드 startYear의 형식이 달라요.`);
        const pageYear = typeof startYear === "number" ? startYear : year;
        validRanges.push({ year: pageYear, startMonth, endMonth });

        if (countPageMonths({ startMonth, endMonth }) !== monthsPerPage) problems.push(`${pageWhere}: ${startMonth}–${endMonth}월이 개월 수와 맞지 않아요.`);
        const isMonthInYear = (month: number): boolean => month >= 1 && month <= 12;
        if (!isMonthInYear(startMonth) || !isMonthInYear(endMonth)) problems.push(`${pageWhere}: ${startMonth}–${endMonth}월이 1–12월 밖이에요.`);

        const pageId = makeCalendarPageId({ year: pageYear, monthsPerPage, designId, startMonth });
        if (seenPageIds.has(pageId)) problems.push(`${pageWhere}: 장 id가 겹쳐요(${pageId}).`);
        seenPageIds.add(pageId);

        if (!(template in pageJsonByTemplate)) {
          problems.push(`${pageWhere}: 장 JSON ${template}이 없어요.`);
          return;
        }
        problems.push(...findPageJsonProblems(pageJsonByTemplate[template], template));
      });

      problems.push(...findMonthOverlapProblems(validRanges, designWhere));
    });
  });
  return problems;
};
