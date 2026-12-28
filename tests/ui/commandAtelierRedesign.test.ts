import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getFontDisplayName, HIDDEN_DUPLICATE_FONT_NAMES } from "../../src/utils/fontLoader.ts";

const css = readFileSync("src/components/components.css", "utf8");
const app = readFileSync("src/App.tsx", "utf8");
const gallery = readFileSync("src/canvas/FrameGallery.tsx", "utf8");
const rail = readFileSync("src/ui/DesktopNavigationRail.tsx", "utf8");
const stickerGallery = readFileSync("src/canvas/StickerGallery.tsx", "utf8");
const canvasStage = readFileSync("src/canvas/CanvasStage.tsx", "utf8");
const editorPanel = readFileSync("src/ui/EditorPanel.tsx", "utf8");
const sidebarLeft = readFileSync("src/ui/SidebarLeft.tsx", "utf8");
const tutorialOverlay = readFileSync("src/ui/TutorialOverlay.tsx", "utf8");

test("Command Atelier(5번) 브랜드 팔레트·1px 헤어라인 토큰이 적용되고 Neo-Brutalism 잔재가 없다", () => {
  for (const hex of ["#FBF9F5", "#F3ECE1", "#E8DFD2", "#967452", "#221D19"]) {
    assert.ok(css.includes(hex), `components.css에 브랜드 컬러 ${hex}가 있어야 합니다`);
  }
  assert.match(css, /--border-width:\s*1px;/);
  assert.doesNotMatch(css, /4px 4px 0px 0px #000/);
  assert.doesNotMatch(css, /Space Grotesk/);
  assert.doesNotMatch(css, /text-transform:\s*uppercase/);
  assert.ok(!gallery.includes("🖼️"), "FrameGallery에 이모지 아이콘이 남아 있으면 안 됩니다");
  assert.ok(!stickerGallery.includes("🎨"), "StickerGallery에 이모지 아이콘이 남아 있으면 안 됩니다");
});

test("데스크톱 쉘은 시맨틱 header·nav·main·h1 랜드마크와 3단계 상호작용 코맨드 바를 제공하고, 모바일도 h1 랜드마크를 유지한다", () => {
  assert.match(app, /<header className="atelier-topbar"/);
  assert.match(app, /<h1 className="atelier-brand__title">[\s\S]*?src="\/dabi-logo-horizontal\.svg"[\s\S]*?alt="다비스튜디오"[\s\S]*?<\/h1>/);
  assert.match(app, /<nav className="atelier-steps" aria-label="작업 단계">/);
  assert.match(app, /1 고르기/);
  assert.match(app, /2 꾸미기/);
  assert.match(app, /<span[\s\S]*?atelier-step--indicator[\s\S]*?3 저장[\s\S]*?<\/span>/);
  assert.match(app, /<main className=\{`app-main/);
  assert.match(rail, /aria-label="편집 메뉴"/);
  assert.match(gallery, /<header className="atelier-home-mobile-brand">[\s\S]*?<h1 className="atelier-brand__title">/);
  assert.match(app, /<h1 className="sr-only">다비스튜디오 컷편집기<\/h1>/);
});

test("첫 화면은 비대칭 추천 카드(4컷 바로 꾸미기)와 컷 수 필터·달력 미리보기 카드·처음 화면 복귀를 제공한다", () => {
  assert.match(gallery, /이 프레임으로 바로 꾸미기/);
  assert.match(gallery, /onSelectFrame\('4v_1'/);
  assert.match(gallery, /atelier-home-subgrid/);
  assert.match(gallery, /CALENDAR_CATALOG_PATH/);
  assert.match(gallery, /02-Woodland\.thumb\.webp/);
  assert.match(gallery, /aria-label="달력 만들기"/);
  assert.match(gallery, /← 처음 화면/);
});

test("저장 화면 칩은 스티커와 모바일 인화 사진을 구분하고, 좁은 화면의 홈 카드 겹침과 캔버스 압박을 막는다", () => {
  assert.match(app, /isStickerExportPreview \? \([\s\S]*?배경 투명[\s\S]*?\) : \([\s\S]*?인화용 고화질/);
  assert.doesNotMatch(
    app.slice(app.indexOf("atelier-export-tags")),
    /1200 DPI|PNG/,
    "모바일 저장 모달 칩에는 1200 DPI나 PNG 영문 약어가 남아 있으면 안 됩니다",
  );
  assert.match(css, /@media \(max-width: 960px\)[\s\S]*?\.atelier-home\s*\{[\s\S]*?flex:\s*0 0 auto;/);
  assert.match(css, /@media \(max-width: 1240px\)[\s\S]*?\.app-desktop-center-panel \.canvas-control-panel\s*\{[\s\S]*?width:\s*312px;/);
});

test("메인 메뉴 균등 그리드·카드 오버플로 방지·달력 대형 쇼케이스 및 고화질 확대 미리보기를 제공한다", () => {
  const sidebar = readFileSync("src/ui/SidebarLeft.tsx", "utf8");
  // 메인 컷 수 필터 균등 그리드 및 홈 카드 확장 허용(높이 부족 시 자식 이탈 방지)
  assert.match(css, /\.atelier-cut-strip--home\s*\{[\s\S]*?grid-template-columns:\s*repeat\(7, minmax\(0, 1fr\)\);/);
  assert.match(css, /\.atelier-home\s*\{[\s\S]*?flex:\s*0 0 auto;[\s\S]*?min-height:\s*100%;/);
  // 달력·프레임 썸네일 찌그러짐(aspect-ratio 축소) 방지
  assert.match(css, /\.frame-gallery-image-container\s*\{[\s\S]*?aspect-ratio:\s*2\/3;[\s\S]*?flex-shrink:\s*0;/);
  assert.match(css, /\.frame-gallery-scroll\s*\{[\s\S]*?grid-auto-rows:\s*max-content;/);
  // 홈 달력 3종 미리보기 히어로 카드
  assert.match(gallery, /atelier-calendar-hero-card/);
  assert.match(gallery, /HOME_CALENDAR_SAMPLES/);
  // 데스크톱 첫 화면 달력 전체 쇼케이스 + 편집 중 대형 사이드바 + 고화질 라이트박스
  assert.match(app, /isDesktopCalendarShowcase/);
  assert.match(app, /app-desktop-side-panel--calendar-showcase/);
  assert.match(app, /backButtonLabel=\{selectedLayout \? '← 편집 화면' : '← 처음 화면'\}/);
  assert.match(sidebar, /atelier-calendar-grid--showcase/);
  assert.match(sidebar, /atelier-calendar-lightbox/);
  assert.match(sidebar, /setInertOutside\(\{ container: document\.body, keep: \[backdrop\] \}\)/);
  assert.match(sidebar, /getHistoryShortcut/);
  assert.match(sidebar, /미리보기 개월 수/);
  assert.match(sidebar, /이 달력으로 만들기/);
  assert.match(sidebar, /srcSet=\{`\$\{defaultPage\.thumbnailPath\} 320w, \$\{defaultPage\.previewPath\} 1200w`\}/);
  // 컨테이너 쿼리·카테고리 컷 수 균등 그리드·라이트박스 포커스 링 정리·모바일 가로모드 100dvh
  assert.match(css, /container-name:\s*atelier-home;/);
  assert.match(css, /@container atelier-home \(max-width: 730px\)/);
  assert.match(css, /\.atelier-cut-strip--category/);
  assert.match(css, /\.atelier-calendar-lightbox\[tabindex="-1"\]:focus/);
  assert.match(css, /grid-template-areas:\s*"stage head"/);
});

test("Boost 1회차: 데스크톱 단일 활성 패널(A3)·저장 주 CTA·시맨틱 제목 위계·웜 브론즈 선택 상태를 지킨다", () => {
  // 상단 1200 DPI 전문용어 제거 + 편집 모드 주 저장 CTA + 스킵 링크
  assert.ok(!app.includes("1200 DPI"), "상단바에 '1200 DPI' 전문용어가 남아 있으면 안 됩니다");
  assert.match(app, /인화용 고화질/);
  assert.match(app, /className="atelier-skip-link"/);
  assert.match(app, /className="linear-button linear-button--primary atelier-topbar-save"/);
  // A3: 좌측 패널 열릴 때 우측 인스펙터 자동 접기 및 수동 펼침 복귀
  assert.match(app, /isDesktopInspectorCollapsed/);
  assert.match(canvasStage, /canvas-control-panel--collapsed/);
  assert.match(canvasStage, /사진 편집 펼치기/);
  // 바닥 얼룩 지우기는 Secondary로 격하해 저장 Primary CTA와 충돌하지 않는다
  const eraseButtonStart = canvasStage.indexOf("ref={eraseStartButtonRef}");
  const eraseButtonEnd = canvasStage.indexOf("바닥 얼룩 지우기", eraseButtonStart);
  assert.ok(eraseButtonStart > -1 && eraseButtonEnd > eraseButtonStart);
  assert.match(canvasStage.slice(eraseButtonStart, eraseButtonEnd), /className="linear-button linear-button--secondary"/);
  assert.doesNotMatch(canvasStage.slice(eraseButtonStart, eraseButtonEnd), /linear-button--primary/);
  // 시맨틱 제목 위계: h1 -> h2 -> h3 (h4 건너뛰기 없음)
  assert.doesNotMatch(canvasStage, /<h4\b/);
  assert.doesNotMatch(editorPanel, /<h4\b/);
  assert.doesNotMatch(sidebarLeft, /<h4\b/);
  // 웜 브론즈 선택 상태 토큰과 Primary 분리
  assert.match(css, /\.linear-button--secondary\[aria-pressed="true"\][\s\S]*?background-color:\s*#EFE3D4;/);
});

test("Boost 1회차: 한글 글꼴 이름 매핑·중복 글꼴 숨김·틀 미선택 가드·일괄 사진 넣기·모바일 바텀시트/44px 타깃을 지킨다", () => {
  // 한글 글꼴 표시명 매핑 및 중복 NotoSansKR 숨김
  assert.equal(getFontDisplayName("Aritaburi"), "아리따 부리");
  assert.equal(getFontDisplayName("NotoSansKR-VariableFont_wght"), "본고딕");
  assert.equal(getFontDisplayName("GowunBatang-Regular"), "고운 바탕");
  assert.equal(getFontDisplayName("UnknownCustomFont"), "UnknownCustomFont");
  assert.ok(HIDDEN_DUPLICATE_FONT_NAMES.has("NotoSansKR-Thin"));
  assert.ok(HIDDEN_DUPLICATE_FONT_NAMES.has("NotoSansKR-Light"));
  // 틀 미선택 시 글씨 추가 차단 + 3개 탭 통일 빈 상태 가이드
  assert.match(app, /if \(!selectedLayout\) \{[\s\S]{0,160}SAVE_NEEDS_LAYOUT_MESSAGE/);
  assert.match(editorPanel, /renderNeedsLayoutGuide/);
  assert.match(editorPanel, /4컷 바로 시작/);
  assert.match(editorPanel, /editor-color-picker-btn/);
  // 빈 칸 2개 이상 일괄 사진 넣기
  assert.match(app, /handleBatchImageUpload/);
  assert.match(canvasStage, /사진 한 번에 넣기 \(빈 칸 \{emptySlotCount\}개\)/);
  // 모바일 바텀시트·42dvh 캔버스·프리셋 균형 그리드·정상 흐름 달력 확대 버튼·튜토리얼 topbar 여백
  assert.match(css, /\.app-mobile-sheet-backdrop\s*\{[\s\S]*?align-items:\s*flex-end;/);
  assert.match(css, /height:\s*min\(42dvh,\s*340px\);/);
  assert.match(css, /\.atelier-preset-strip\s*\{[\s\S]*?grid-template-columns:\s*repeat\(6, minmax\(0, 1fr\)\);/);
  assert.match(css, /\.canvas-control-panel--collapsed \.canvas-history-row\s*\{[\s\S]*?grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\);/);
  assert.match(rail, /linear-button--secondary atelier-rail-save/);
  assert.doesNotMatch(rail, /linear-button--primary atelier-rail-save/);
  assert.match(app, /savedPreviewBlob/);
  assert.match(sidebarLeft, /atelier-calendar-item__footer/);
  assert.match(sidebarLeft, /getCalendarMonthRangeLabel\(defaultPage\)/);
  assert.match(tutorialOverlay, /querySelector<HTMLElement>\('\.atelier-topbar'\)/);
});

test("Boost 2회차: 모바일 가로모드·라이트박스 캐스케이드·글씨 라이브 프리뷰·detect 0건·스킵 링크·Ctrl+S·Konva 레이어 정리를 지킨다", () => {
  // 1) 라이트박스 44px 규칙이 기본 .atelier-lightbox-pill(38px) 뒤에 위치해 덮어쓰이지 않는다
  const basePillIndex = css.indexOf(".atelier-lightbox-pill {\n  min-height: 38px;");
  const coarsePillIndex = css.indexOf("@media (pointer: coarse), (max-width: 768px)");
  assert.ok(basePillIndex > -1 && coarsePillIndex > basePillIndex, "44px 라이트박스 미디어쿼리가 38px 기본 선언 뒤에 있어야 합니다");

  // 2) 데스크톱 높이 압축 미디어쿼리는 .app-desktop-center-panel로 한정해 터치 가로폰(844×390) 누수를 막는다
  assert.match(css, /@media \(max-height: 780px\) and \(min-width: 769px\)[\s\S]*?\.app-desktop-center-panel \.atelier-cut-pill\s*\{/);
  assert.doesNotMatch(css, /font-size:\s*10\.5px;/, "11px 미만 undersized UI 텍스트가 남아 있으면 안 됩니다");

  // 3) 모바일 홈 브랜드는 844×390 가로모드에서도 표시되고, 가로 달력 시트는 44px 타깃·음수 마진 제거를 지킨다
  assert.match(css, /\.app-main--mobile-editor \.atelier-home-mobile-brand\s*\{[\s\S]*?display:\s*flex;/);
  assert.match(css, /\.app-mobile-sheet--calendar \.atelier-choice-btn\s*\{[\s\S]*?min-height:\s*44px;/);
  assert.match(css, /\.app-mobile-sheet \.atelier-calendar-grid--sheet \.atelier-calendar-zoom-btn\s*\{[\s\S]*?min-height:\s*44px;/);
  assert.match(css, /\.app-mobile-sheet-backdrop--live-preview\s*\{[\s\S]*?backdrop-filter:\s*none;/);
  assert.match(css, /\.editor-color-picker-btn\s*\{[\s\S]*?display:\s*grid;/);
  assert.match(css, /\.atelier-brand__title\s*\{[\s\S]*?font-size:\s*22px;/);

  // 4) 스킵 링크 복구(tutorialLayerRef가 </main> 뒤, main tabIndex=-1) · Ctrl/Cmd+S 단축키 · 누끼 취소 44px
  assert.ok(app.indexOf("</main>") < app.indexOf("ref={tutorialLayerRef}"), "tutorialLayerRef는 </main> 뒤에 위치해야 합니다");
  assert.match(app, /id="atelier-main" tabIndex=\{-1\}/);
  assert.match(app, /event\.key\.toLowerCase\(\) === 's'/);
  assert.match(app, /onClick=\{handleCutoutCancel\}\s*style=\{\{ minHeight: '44px'/);
  assert.match(app, /app-mobile-sheet-backdrop--live-preview/);

  // 5) CanvasStage: sr-only 숨김, 가로 편집기 헤더 바, 5개 이하 Konva Layer, 슬롯 로드 실패 번호+재선택 복구
  assert.match(canvasStage, /id="slot-list-title" className=/);
  assert.match(canvasStage, /atelier-mobile-editor-bar--landscape/);
  assert.match(canvasStage, /번 칸 사진 다시 고르기/);
  const layerCount = (canvasStage.match(/<Layer\b/g) ?? []).length;
  assert.ok(layerCount <= 5, `Konva Layer는 5개 이하여야 합니다 (현재 ${layerCount}개)`);

  // 6) 홈 드로어 빈 상태 4컷 버튼 Secondary 격하 + FrameGallery 잔여 외래어 순화 + 1단계 튜토리얼 제목 비겹침
  const guideStart = editorPanel.indexOf("const renderNeedsLayoutGuide =");
  const guideEnd = editorPanel.indexOf("return (", guideStart);
  assert.doesNotMatch(editorPanel.slice(guideStart, guideEnd), /linear-button--primary/);
  assert.ok(!gallery.includes("와이드 여백") && !gallery.includes("필름 스트립") && !gallery.includes("마음에 드는 레이아웃을"));
  assert.match(tutorialOverlay, /\.atelier-home-card--featured \.atelier-home-card__head/);

  // 7) Boost 2회차 재검토 보강: 320×640 썸네일 비겹침·가로 홈 1열 퀵스타트·가로 달력 인셋/월 범위 1행·모바일 편집기 h2 위계·좁은 데스크톱 회전 버튼 비잘림
  assert.match(css, /@media \(max-width: 360px\)[\s\S]*?\.atelier-home-card--featured \.atelier-home-stage\s*\{[\s\S]*?grid-row:\s*1;/);
  assert.match(css, /\.app-main--mobile-editor \.atelier-panel-title\s*\{[\s\S]*?font-size:\s*19px;/);
  assert.match(css, /\.app-mobile-sheet \.atelier-calendar-grid--sheet\s*\{[\s\S]*?scroll-padding-inline:\s*10px;/);
  assert.match(css, /\.app-mobile-sheet--calendar \.atelier-calendar-ranges\s*\{[\s\S]*?flex-wrap:\s*nowrap;/);
  assert.match(css, /@media \(max-width: 1240px\)[\s\S]*?\.atelier-position-actions\s*\{[\s\S]*?repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(css, /@media \(max-width: 1080px\)[\s\S]*?\.app-desktop-center-panel \.atelier-position-action-btn\s*\{/);
  assert.match(sidebarLeft, /atelier-calendar-ranges/);
});

test("Boost 3회차: 모바일 스티커 44px·문맥 분리·브론즈 손잡이·글씨 실시간 추천·단일 Primary·얼룩 지우기 플랫 구획·단축키·경계 뷰포트를 지킨다", () => {
  // 1) 모바일·터치 태블릿 스티커 편집 44px + 문맥 분리 + 하단 danger 삭제 + 원래 색 초기화 + 브론즈 원형 Konva 손잡이
  assert.match(canvasStage, /const isTouchStickerLayout = isTouchEditor \|\| isMobilePortraitLayout \|\| isShortLandscapeLayout \|\| isNarrowLandscapeLayout;/);
  assert.match(app, /isTouchEditor=\{isMobileEditor\}/);
  assert.match(canvasStage, /!selectedSticker && !onRequestImageImport && onBatchImageUpload/);
  assert.match(canvasStage, /!selectedLayout\.isFrameColorLocked && \(\s*!selectedSticker && \(/);
  assert.match(canvasStage, /고른 것 지우기/);
  assert.match(canvasStage, /원래 색 · 색 고르기/);
  assert.match(canvasStage, /onStickerUpdate\?\.\(selectedSticker\.id, \{ tintColor: null \}\)/);
  assert.match(canvasStage, /borderStroke="#967452"[\s\S]*?anchorCornerRadius=\{999\}/);
  assert.doesNotMatch(canvasStage, /anchorCornerRadius=\{4\}/);
  assert.match(editorPanel, /className="linear-button linear-button--danger"[\s\S]{0,650}이 스티커 지우기/);

  // 2) 글씨 실시간 추천 반영 + 선택 중 표시/해제 + 단일 Primary + 얼룩 지우기 플랫 구획 + 무지개 링 제거
  assert.match(editorPanel, /const handleDescriptionSelect = \(value: string\) => \{[\s\S]*?onTextUpdate\(selectedText\.id, \{ text: value \}\)/);
  assert.match(editorPanel, /고른 글씨를 바로 고치는 중/);
  assert.match(editorPanel, /선택 끝내기/);
  assert.match(editorPanel, /className="linear-button linear-button--secondary atelier-accent-action"[\s\S]{0,450}글씨 넣기/);
  assert.match(editorPanel, /className="linear-button linear-button--secondary atelier-accent-action"[\s\S]{0,200}\{CUTOUT_COPY\.addPhoto\}/);
  assert.match(editorPanel, /atelier-cutout-photo-card/);
  assert.doesNotMatch(css, /conic-gradient\(#ef4444/);
  assert.match(css, /\.app-mobile-sheet--text\s*\{[\s\S]*?max-height:\s*min\(48dvh,\s*390px\);/);
  assert.match(canvasStage, /className="atelier-erase-section"/);
  assert.match(canvasStage, /className="atelier-inline-status atelier-inline-status--warning"/);
  assert.match(editorPanel, /className="atelier-inline-status atelier-inline-status--success linear-flex"/);
  assert.match(editorPanel, /className="atelier-inline-status atelier-inline-status--error"/);
  assert.doesNotMatch(canvasStage, /className="linear-status--warning"[\s\S]{0,200}바닥 얼룩 지우는 중/);
  assert.match(canvasStage, /ref=\{eraseDoneButtonRef\}[\s\S]{0,160}atelier-accent-action/);

  // 3) 캔버스 상단 비겹침 패딩 차감 + 1080/960 폭 단조 감소 + 320/568/768 마감
  assert.match(css, /\.app-desktop-center-panel \.canvas-stage-area\s*\{[\s\S]*?padding:\s*56px 14px 14px;/);
  assert.match(canvasStage, /contentWidth/);
  assert.match(canvasStage, /contentHeight/);
  assert.match(css, /@media \(max-width: 1080px\)[\s\S]*?width:\s*288px;/);
  assert.match(css, /@media \(max-width: 960px\)[\s\S]*?width:\s*264px;/);
  assert.match(css, /@media \(min-width: 560px\) and \(min-height: 501px\)[\s\S]*?\.app-mobile-sheet \.atelier-calendar-grid--large/);

  // 4) 캔버스 단축키 데드코드 제거 + 지우기 모드 힌트 + 실패 배너 자동 펼침 + 혼재 파일 안내 + 용어 순화 + 2×2 이동 격자 + 사용법 점프
  assert.match(canvasStage, /if \(!selectedImage && !selectedSticker && !selectedText\) return;/);
  assert.match(canvasStage, /e\.key === "_"/);
  assert.match(canvasStage, /Esc 지우기 끝내기 · Ctrl\+Z 되돌리기/);
  assert.match(canvasStage, /photoImagesState\.kind !== 'failed'/);
  assert.match(app, /batch-upload-partial-invalid/);
  assert.ok(!sidebarLeft.includes("사진에 직접 텍스트 올리기"));
  assert.match(sidebarLeft, /사진 위에 바로 글씨 쓰기/);
  assert.match(canvasStage, /className="atelier-move-grid"/);
  assert.match(editorPanel, /className="atelier-move-grid"/);
  assert.match(tutorialOverlay, /atelier-tutorial-jump/);
  assert.match(canvasStage, /atelier-inline-undo-bar/);
});

test("아틀리에 에디토리얼 타이포그래피: 제목은 Gowun Batang, 본문·UI는 Pretendard Variable 동적 서브셋을 사용한다", () => {
  const html = readFileSync("index.html", "utf8");
  assert.match(html, /fonts\.googleapis\.com\/css2\?family=Gowun\+Batang:wght@400;700&display=swap/);
  assert.match(html, /pretendardvariable-dynamic-subset\.min\.css/);
  assert.match(css, /--atelier-font-display:\s*'Gowun Batang'/);
  assert.match(css, /--linear-font-family:\s*'Pretendard Variable'/);
  assert.match(css, /h1\s*\{[\s\S]*?font-family:\s*var\(--atelier-font-display\);/);
  assert.match(css, /h2\s*\{[\s\S]*?font-family:\s*var\(--atelier-font-display\);/);
  assert.match(css, /\.atelier-brand__title\s*\{[\s\S]*?font-family:\s*var\(--atelier-font-display\);/);
  assert.match(css, /\.atelier-panel-title\s*\{[\s\S]*?font-family:\s*var\(--atelier-font-display\);/);
  assert.match(css, /\.atelier-calendar-hero-card__title\s*\{[\s\S]*?font-family:\s*var\(--atelier-font-display\);/);
  assert.match(css, /\.atelier-mobile-editor-bar__title\s*\{[\s\S]*?font-family:\s*var\(--atelier-font-display\);/);
  assert.match(tutorialOverlay, /id=\{titleId\} style=\{\{ fontFamily: 'var\(--atelier-font-display\)'/);
});

test("다비스튜디오 검정 공식 로고를 데스크톱 상단 바·모바일 헤더·파비콘에 배치한다", () => {
  const logoSvg = readFileSync("public/dabi-logo-horizontal.svg", "utf8");
  const pwaIconSvg = readFileSync("public/pwa-icon.svg", "utf8");
  assert.match(logoSvg, /fill="#231916"/);
  assert.match(pwaIconSvg, /fill="#231916"/);
  assert.match(pwaIconSvg, /다비스튜디오 컷편집기/);
  assert.match(gallery, /<header className="atelier-home-mobile-brand">[\s\S]*?src="\/dabi-logo-horizontal\.svg"/);
  assert.match(css, /\.atelier-brand__title img\s*\{[\s\S]*?height:\s*30px;/);
});
