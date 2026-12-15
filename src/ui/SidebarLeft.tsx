import React, { useState } from "react";
import { FRAME_LAYOUTS, type FrameType, type FrameOption } from "../types/frame";
import { getCategorySelectionOutcome } from "../utils/frameChangeFlow";
import { isActivationKey } from "../canvas/keyboardShortcuts";
import { getCalendarMonthRangeLabel, getFirstCalendarPage, type CalendarMonthsOption, type CalendarPage } from "../templates/calendarCatalog";

export type SidebarLeftProps = {
  selectedFrame: FrameType | null;
  onFrameSelect: (frame: FrameType | null) => void;
  frameColor?: string;
  onFrameColorChange?: (color: string) => void;
  canvasMode: 'gallery' | 'editor';
  onCanvasModeChange: (mode: 'gallery' | 'editor') => void;
  selectedCategory: string | null;
  onCategoryChange: (category: string | null) => void;
  onCategoryPicked?: () => void;
  // 달력 메뉴도 같은 패널 구조와 공통 클래스로 그립니다(새 컴포넌트·새 CSS 클래스 없이).
  panel?: 'frames' | 'calendar';
  calendarPicker?: CalendarMonthsOption[] | null; // 아직 불러오는 중이거나 실패했으면 null
  isCalendarCatalogFailed?: boolean;
  onCalendarCatalogRetry?: () => void;
  selectedCalendarPage?: CalendarPage | null;
  onCalendarPageSelect?: (page: CalendarPage, isKeyboardFocused: boolean) => void;
};

export const FRAME_OPTIONS_BY_CATEGORY: Record<string, FrameOption[]> = {
  "1컷": [
    { value: "1l", label: "사진에 글씨새기기", image: "1l.jpg", orientation: "vertical", description: "사진에 직접 텍스트 올리기" },
    { value: "1f", label: "1컷 프레임", image: "1f.png", orientation: "vertical", description: "프레임 안에 사진 넣기" },
  ],
  "2컷": [
    { value: "2h", label: "2컷 가로", image: "2h.png", orientation: "horizontal" },
    { value: "2v_1", label: "2컷 세로 1", image: "2v.png", orientation: "vertical" },
  ],
  "3컷": [
    { value: "3v_1", label: "3컷 세로 1", image: "3v_1.png", orientation: "vertical" },
  ],
  "4컷": [
    { value: "4v_1", label: "4컷 세로 1", image: "4v_1.png", orientation: "vertical" },
    { value: "4v_2", label: "4컷 세로 2", image: "4v_2.png", orientation: "vertical" },
    { value: "4v_3", label: "4컷 세로 3", image: "4v_3.png", orientation: "vertical" },
    { value: "4v_4", label: "4컷 세로 4", image: "4v_4.png", orientation: "vertical" },
    { value: "4v_5", label: "4컷 세로 5", image: "4v_5.png", orientation: "vertical" },
    { value: "4v_6", label: "4컷 세로 6", image: "4v_6.png", orientation: "vertical" },
  ],
  "6컷": [
    { value: "6v_1", label: "6컷 세로 1", image: "6v_1.png", orientation: "vertical" },
    { value: "6v_2", label: "6컷 세로 2", image: "6v_2.png", orientation: "vertical" },
  ],
  "8컷": [
    { value: "8v_1", label: "8컷 세로 1", image: "8v_1.png", orientation: "vertical" },
    { value: "8v_2", label: "8컷 세로 2", image: "8v_2.png", orientation: "vertical" },
  ],
  "9컷": [
    { value: "9v_1", label: "9컷 세로 1", image: "9v.png", orientation: "vertical" },
  ]
};

// 고른 카드의 ✓ 표시(프레임·달력 카드 공통)
const SELECTED_BADGE_STYLE: React.CSSProperties = {
  position: 'absolute',
  top: '8px',
  right: '8px',
  backgroundColor: 'var(--linear-accent-success-bg)',
  color: 'var(--linear-neutral-50)',
  border: '2px solid var(--linear-neutral-500)',
  boxShadow: '2px 2px 0px 0px #000',
  width: '28px',
  height: '28px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontWeight: '900',
  fontSize: '16px',
  zIndex: 10
};

export const SidebarLeft: React.FC<SidebarLeftProps> = ({
  selectedFrame,
  onFrameSelect,
  canvasMode,
  onCanvasModeChange,
  selectedCategory,
  onCategoryChange,
  onCategoryPicked,
  panel = 'frames',
  calendarPicker = null,
  isCalendarCatalogFailed = false,
  onCalendarCatalogRetry,
  selectedCalendarPage = null,
  onCalendarPageSelect,
}) => {
  const [loadedImages, setLoadedImages] = useState<Record<string, boolean>>({});
  const [chosenMonthsPerPage, setChosenMonthsPerPage] = useState<number | null>(null);
  const [previewSources, setPreviewSources] = useState<Record<string, string>>({});

  const handleImageLoad = (value: string) => {
    setLoadedImages((prev) => ({ ...prev, [value]: true }));
  };

  const getPreviewSource = (option: FrameOption): string => {
    return previewSources[option.value] ?? `/popover/${option.image}`;
  };

  const handleImageError = (option: FrameOption) => {
    const fallbackSource = FRAME_LAYOUTS[option.value]?.imagePath;
    if (!fallbackSource) return;

    setPreviewSources((prev) => {
      if (prev[option.value] === fallbackSource) {
        return prev;
      }
      return { ...prev, [option.value]: fallbackSource };
    });
    setLoadedImages((prev) => ({ ...prev, [option.value]: false }));
  };

  const handleCategoryClick = (category: string) => {
    const outcome = getCategorySelectionOutcome({
      selectedCategory,
      category,
    });

    onCategoryChange(outcome.nextCategory);
    onCanvasModeChange(outcome.nextCanvasMode);
    onCategoryPicked?.();
  };

  const handleFrameSelect = (frame: FrameType) => {
    onFrameSelect(frame);
  };

  const activeCategory = selectedCategory || Object.keys(FRAME_OPTIONS_BY_CATEGORY).find(cat =>
    FRAME_OPTIONS_BY_CATEGORY[cat].some(opt => opt.value === selectedFrame)
  ) || null;

  const panelHeader = (
    <>
      <div style={{ flexShrink: 0, textAlign: "center" }}>
        <h2 style={{ margin: "0", fontSize: "var(--linear-text-lg)", fontWeight: "var(--linear-font-medium)" }}>
          다비스튜디오 컷편집기
        </h2>
        <p style={{ margin: "4px 0 0 0", fontSize: "var(--linear-text-sm)", color: "var(--linear-secondary-400)" }}>
          2/4/6/9컷 편집, 레터링
        </p>
      </div>

      <hr style={{ flexShrink: 0, border: 'none', borderTop: 'var(--border-width) solid var(--linear-neutral-500)', margin: '0' }} />
    </>
  );

  // 달력: 질문 제목 → 개월 수 버튼 줄 → 월 범위 버튼 줄 → 디자인 카드 2열. 프레임 패널과 같은 구조·클래스입니다(스펙 '메뉴와 패널').
  if (panel === 'calendar') {
    // 다시 열면 지금 고른 달력 장의 개월 수, 디자인, 월 범위가 골라진 채로 보입니다.
    const activeMonthsPerPage = chosenMonthsPerPage ?? selectedCalendarPage?.monthsPerPage ?? null;
    const activeMonthsOption = calendarPicker?.find((option) => option.monthsPerPage === activeMonthsPerPage) ?? null;
    // 월 범위 버튼은 지금 디자인의 장들입니다. 장이 하나뿐인 12개월에는 없습니다.
    const selectedDesign = activeMonthsOption?.monthsPerPage === selectedCalendarPage?.monthsPerPage
      ? activeMonthsOption?.designs.find((design) => design.id === selectedCalendarPage?.designId) ?? null
      : null;
    const monthRangePages = selectedDesign && selectedDesign.pages.length > 1 ? selectedDesign.pages : [];

    return (
      <aside className="linear-card" style={{ display: 'flex', flexDirection: 'column', gap: '24px', height: '100%', overflow: 'hidden' }}>
        {panelHeader}

        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
          <h3 style={{ flexShrink: 0, marginBottom: "12px" }}>어떤 달력을 만들까요?</h3>
          {calendarPicker === null ? (
            isCalendarCatalogFailed ? (
              <div role="status" style={{ flexShrink: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: "12px", color: "var(--linear-secondary-400)", fontSize: "var(--linear-text-sm)", textAlign: "center" }}>
                <p style={{ margin: 0 }}>달력을 불러오지 못했어요.<br />[다시 불러오기]를 눌러 주세요.<br />계속 안 되면 직원을 불러 주세요.</p>
                <button type="button" className="linear-button linear-button--primary" onClick={onCalendarCatalogRetry}>
                  다시 불러오기
                </button>
              </div>
            ) : (
              <p role="status" style={{ flexShrink: 0, color: "var(--linear-secondary-400)", fontSize: "var(--linear-text-sm)", textAlign: "center" }}>
                달력을 불러오는 중이에요
              </p>
            )
          ) : (
            <div style={{ flexShrink: 0, display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "8px", marginBottom: "16px" }}>
              {calendarPicker.map((option) => {
                const isActiveMonths = activeMonthsOption?.monthsPerPage === option.monthsPerPage;
                return (
                  <button
                    key={option.monthsPerPage}
                    type="button"
                    className={`linear-button ${isActiveMonths ? "linear-button--primary" : "linear-button--secondary"}`}
                    onClick={() => setChosenMonthsPerPage(option.monthsPerPage)}
                    aria-pressed={isActiveMonths}
                    style={{
                      width: "100%",
                      height: "48px",
                      padding: "0",
                      fontSize: "15px",
                      border: "var(--border-width) solid var(--linear-neutral-500)",
                      backgroundColor: isActiveMonths ? "var(--linear-primary-500)" : "var(--linear-neutral-600)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          )}

          {monthRangePages.length > 0 && (
            // 카드 위에 둡니다(결정 Q14). 휴대폰에서 카드 목록을 내리지 않아도 보입니다.
            // 좁은 패널에서 "10–12월"이 접히지 않게 2열로 둡니다(3개월 2×2, 6개월 1×2).
            <div role="group" aria-label="월 범위" style={{ flexShrink: 0, display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: "8px", marginBottom: "16px" }}>
              {monthRangePages.map((page) => {
                const isCurrentPage = selectedCalendarPage?.id === page.id;
                return (
                  <button
                    key={page.id}
                    type="button"
                    className={`linear-button ${isCurrentPage ? "linear-button--primary" : "linear-button--secondary"}`}
                    onClick={(event) => onCalendarPageSelect?.(page, event.detail === 0)}
                    aria-pressed={isCurrentPage}
                    style={{
                      width: "100%",
                      height: "40px",
                      padding: "0",
                      fontSize: "14px",
                      border: "var(--border-width) solid var(--linear-neutral-500)",
                      backgroundColor: isCurrentPage ? "var(--linear-primary-500)" : "var(--linear-neutral-700)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {getCalendarMonthRangeLabel(page)}
                  </button>
                );
              })}
            </div>
          )}

          {activeMonthsOption && (
            <div className="linear-fade-in" style={{ backgroundColor: "var(--linear-neutral-600)", borderRadius: "var(--radius-base)", border: "var(--border-width) solid var(--linear-neutral-500)", padding: "16px", display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
              <p style={{ flexShrink: 0, marginBottom: "12px", color: "var(--linear-secondary-400)", fontSize: "var(--linear-text-sm)", textAlign: "center" }}>
                마음에 드는 디자인을 골라 주세요
              </p>

              <div className="frame-gallery-scroll" style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: "8px", flex: 1, minHeight: 0, alignContent: "start" }}>
                {activeMonthsOption.designs.map((design) => {
                  const firstPage = getFirstCalendarPage(design);
                  const isSelectedDesign = selectedCalendarPage?.monthsPerPage === activeMonthsOption.monthsPerPage
                    && selectedCalendarPage.designId === design.id;
                  return (
                    <div
                      key={design.id}
                      className={`frame-gallery-card ${isSelectedDesign ? 'frame-gallery-card--selected' : ''}`}
                      onClick={() => onCalendarPageSelect?.(firstPage, false)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(event) => {
                        if (!isActivationKey(event.key)) return;
                        event.preventDefault();
                        onCalendarPageSelect?.(firstPage, true);
                      }}
                      aria-pressed={isSelectedDesign}
                    >
                      {/* 원본 미리보기 대신 작은 썸네일(320×480 WebP)을 늦게 불러옵니다(첫 방문 전송량). */}
                      <div className={`frame-gallery-image-container ${loadedImages[firstPage.id] ? 'loaded' : 'loading'}`}>
                        <img
                          src={firstPage.thumbnailPath}
                          alt=""
                          loading="lazy"
                          onLoad={() => handleImageLoad(firstPage.id)}
                        />
                        {isSelectedDesign && (
                          <div aria-hidden="true" style={SELECTED_BADGE_STYLE}>
                            ✓
                          </div>
                        )}
                      </div>
                      <div className="frame-gallery-label" style={{ padding: '8px' }}>
                        <span className="label-text" style={{ fontSize: '12px', color: 'var(--linear-neutral-50)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
                          {design.name}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </aside>
    );
  }

  return (
    <aside className="linear-card" style={{ display: 'flex', flexDirection: 'column', gap: '24px', height: '100%', overflow: 'hidden' }}>
      {panelHeader}

      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
        <h3 style={{ flexShrink: 0, marginBottom: "12px" }}>사진 몇 장으로 만들까요?</h3>
        <div style={{ flexShrink: 0, display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "8px", marginBottom: "16px" }}>
          {Object.keys(FRAME_OPTIONS_BY_CATEGORY).map((category) => (
            <button
              key={category}
              className={`linear-button ${activeCategory === category ? "linear-button--primary" : "linear-button--secondary"}`}
              onClick={() => handleCategoryClick(category)}
              style={{
                width: "100%",
                height: "48px",
                padding: "0",
                fontSize: "15px",
                border: activeCategory === category
                  ? "var(--border-width) solid var(--linear-neutral-500)"
                  : "var(--border-width) solid var(--linear-neutral-500)",
                backgroundColor: activeCategory === category
                  ? "var(--linear-primary-500)"
                  : "var(--linear-neutral-600)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {category.replace('컷', '')}컷
            </button>
          ))}
        </div>

        {activeCategory && canvasMode !== 'gallery' && (
          <div className="linear-fade-in" style={{ backgroundColor: "var(--linear-neutral-600)", borderRadius: "var(--radius-base)", border: "var(--border-width) solid var(--linear-neutral-500)", padding: "16px", display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
            <p style={{ flexShrink: 0, marginBottom: "12px", color: "var(--linear-secondary-400)", fontSize: "var(--linear-text-sm)", textAlign: "center" }}>
              마음에 드는 모양을 골라 주세요
            </p>

<div className="frame-gallery-scroll" style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: "8px", flex: 1, minHeight: 0, alignContent: "start" }}>
              {FRAME_OPTIONS_BY_CATEGORY[activeCategory].map((option) => (
                <div
                  key={option.value}
                  className={`frame-gallery-card ${option.orientation === 'horizontal' ? 'span-2' : ''} ${selectedFrame === option.value ? 'frame-gallery-card--selected' : ''}`}
                  onClick={() => handleFrameSelect(option.value)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (!isActivationKey(event.key)) return;
                    event.preventDefault();
                    handleFrameSelect(option.value);
                  }}
                  aria-pressed={selectedFrame === option.value}
                >
                  <div className={`frame-gallery-image-container ${loadedImages[option.value] ? 'loaded' : 'loading'}`}>
                    <img
                      src={getPreviewSource(option)}
                      alt=""
                      loading="lazy"
                      onLoad={() => handleImageLoad(option.value)}
                      onError={() => handleImageError(option)}
                    />
                    {selectedFrame === option.value && (
                      <div aria-hidden="true" style={SELECTED_BADGE_STYLE}>
                        ✓
                      </div>
                    )}
                  </div>
                  <div className="frame-gallery-label" style={{ padding: '8px' }}>
                    <span className="label-text" style={{
                      fontSize: '12px',
                      color: 'var(--linear-neutral-50)',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '4px'
                    }}>
                      {option.label}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
