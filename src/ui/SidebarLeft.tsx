import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FRAME_LAYOUTS, type FrameType, type FrameOption } from "../types/frame";
import { getCategorySelectionOutcome } from "../utils/frameChangeFlow";
import { isActivationKey } from "../canvas/keyboardShortcuts";
import { getWrappedFocusIndex, setInertOutside } from "../state/modalFocus";
import { getHistoryShortcut } from "../state/history";
import { getCalendarMonthRangeLabel, getDefaultCalendarPage, getDefaultMonthsPerPage, orderPopularCalendarDesigns, type CalendarDesign, type CalendarMonthsOption, type CalendarPage } from "../templates/calendarCatalog";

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
  onCalendarMonthsPick?: (monthsPerPage: number, place: 'panel' | 'lightbox') => void;
  onCalendarPreviewOpen?: (designId: string, monthsPerPage: number) => void;
  isCalendarShowcase?: boolean; // 데스크톱 첫 화면에서 달력 전체 크게 보기 모드
  isMobileSheet?: boolean; // 휴대폰 모달 시트 안에서는 이중 테두리를 벗고 대형 1열 미리보기를 기본으로 씁니다
  backButtonLabel?: string; // 쇼케이스 모드 좌측 상단 되돌아가기 버튼 라벨
  onClosePanel?: () => void; // 쇼케이스 모드에서 처음 화면 또는 편집 화면으로 돌아가기
  onExpandCalendarGallery?: () => void; // 편집 중 좁은 달력 패널에서 전체 크게 보기로 열기
};

export const FRAME_OPTIONS_BY_CATEGORY: Record<string, FrameOption[]> = {
  "1컷": [
    { value: "1l", label: "사진에 글씨새기기", image: "1l.jpg", orientation: "vertical", description: "사진 위에 바로 글씨 쓰기" },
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
  backgroundColor: 'var(--atelier-ink)',
  color: 'var(--linear-accent-white)',
  border: '1px solid rgba(255, 255, 255, 0.8)',
  borderRadius: '999px',
  boxShadow: '0 2px 8px rgba(34, 29, 25, 0.24)',
  width: '24px',
  height: '24px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontWeight: 700,
  fontSize: '13px',
  zIndex: 10
};

// 개월 수·컷 수·월 범위 버튼의 공통 클래스(선택 상태는 aria-pressed와 components.css 웜 브론즈 규칙으로 표현해 Primary 저장 버튼과 구분합니다).
const getChoiceButtonClassName = ({ isCompact = false }: { isActive?: boolean; isCompact?: boolean }): string =>
  `linear-button linear-button--secondary atelier-choice-btn${isCompact ? " atelier-choice-btn--compact" : ""}`;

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
  onCalendarMonthsPick,
  onCalendarPreviewOpen,
  isCalendarShowcase = false,
  isMobileSheet = false,
  backButtonLabel = '← 처음 화면',
  onClosePanel,
  onExpandCalendarGallery,
}) => {
  const [loadedImages, setLoadedImages] = useState<Record<string, boolean>>({});
  const [chosenMonthsPerPage, setChosenMonthsPerPage] = useState<number | null>(null);
  const [previewSources, setPreviewSources] = useState<Record<string, string>>({});
  const [calendarCardDensity, setCalendarCardDensity] = useState<'large' | 'compact'>('large');
  const [previewedDesignId, setPreviewedDesignId] = useState<string | null>(null);
  const [previewedPageId, setPreviewedPageId] = useState<string | null>(null);
  const lightboxBackdropRef = useRef<HTMLDivElement>(null);
  const lightboxCardRef = useRef<HTMLDivElement>(null);
  const lightboxOpenerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (panel !== 'calendar') {
      setPreviewedDesignId(null);
      setPreviewedPageId(null);
    }
  }, [panel]);

  const isCalendarLightboxOpen = panel === 'calendar' && previewedDesignId !== null;
  useEffect(() => {
    if (!isCalendarLightboxOpen) return;
    const backdrop = lightboxBackdropRef.current;
    const restoreInert = backdrop ? setInertOutside({ container: document.body, keep: [backdrop] }) : () => {};
    const blockHistoryShortcut = (event: KeyboardEvent) => {
      const command = getHistoryShortcut({
        key: event.key,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        shiftKey: event.shiftKey,
        isEditableTarget: false,
      });
      if (!command) return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener('keydown', blockHistoryShortcut, true);
    lightboxCardRef.current?.focus();
    return () => {
      window.removeEventListener('keydown', blockHistoryShortcut, true);
      restoreInert();
      const opener = lightboxOpenerRef.current;
      lightboxOpenerRef.current = null;
      if (opener?.isConnected && opener.closest('[inert]') === null) {
        opener.focus();
      } else if (document.activeElement === document.body || document.activeElement === null) {
        document.querySelector<HTMLElement>('[data-focus-return="canvas"]')?.focus();
      }
    };
  }, [isCalendarLightboxOpen]);

  const handleImageLoad = (value: string) => {
    setLoadedImages((prev) => (prev[value] ? prev : { ...prev, [value]: true }));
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

  // 달력: 쇼케이스(데스크톱 첫 화면 전체) · 1열 대형 사이드바(편집 중) · 1열/2열 전환 시트(모바일) + 고화질 확대 미리보기.
  if (panel === 'calendar') {
    // 다시 열면 지금 고른 달력 장의 개월 수, 디자인, 월 범위가 골라진 채로 보입니다.
    // 아직 고른 것이 없으면 가장 많이 고르는 개월 수를 펴 두어 디자인 카드가 바로 보입니다.
    const activeMonthsPerPage = chosenMonthsPerPage ?? selectedCalendarPage?.monthsPerPage ?? getDefaultMonthsPerPage(calendarPicker ?? []);
    const activeMonthsOption = calendarPicker?.find((option) => option.monthsPerPage === activeMonthsPerPage) ?? null;
    const orderedDesigns: CalendarDesign[] = activeMonthsOption ? orderPopularCalendarDesigns(activeMonthsOption.designs) : [];
    // 월 범위 버튼은 지금 디자인의 장들(날짜순, 12월 시작 장이 맨 앞)입니다. 장이 하나뿐인 디자인에는 없습니다.
    const selectedDesign = activeMonthsOption?.monthsPerPage === selectedCalendarPage?.monthsPerPage
      ? activeMonthsOption?.designs.find((design) => design.id === selectedCalendarPage?.designId) ?? null
      : null;
    const monthRangePages = selectedDesign && selectedDesign.pages.length > 1 ? selectedDesign.pages : [];

    const previewedDesignIndex = previewedDesignId ? orderedDesigns.findIndex((design) => design.id === previewedDesignId) : -1;
    const previewedDesign = previewedDesignIndex >= 0 ? orderedDesigns[previewedDesignIndex] : null;
    const previewedPage = previewedDesign
      ? previewedDesign.pages.find((page) => page.id === previewedPageId)
        ?? (selectedCalendarPage?.monthsPerPage === activeMonthsOption?.monthsPerPage && selectedCalendarPage?.designId === previewedDesign.id
          ? selectedCalendarPage
          : getDefaultCalendarPage(previewedDesign))
      : null;

    const openCalendarLightbox = (design: CalendarDesign, opener: HTMLElement | null) => {
      lightboxOpenerRef.current = opener;
      const initialPage = selectedCalendarPage?.monthsPerPage === activeMonthsOption?.monthsPerPage && selectedCalendarPage?.designId === design.id
        ? selectedCalendarPage
        : getDefaultCalendarPage(design);
      onCalendarPreviewOpen?.(design.id, initialPage.monthsPerPage);
      setPreviewedDesignId(design.id);
      setPreviewedPageId(initialPage.id);
    };

    const closeCalendarLightbox = () => {
      setPreviewedDesignId(null);
      setPreviewedPageId(null);
    };

    const stepCalendarLightbox = (delta: -1 | 1) => {
      if (orderedDesigns.length === 0 || previewedDesignIndex < 0) return;
      const nextDesign = orderedDesigns[(previewedDesignIndex + delta + orderedDesigns.length) % orderedDesigns.length];
      setPreviewedDesignId(nextDesign.id);
      setPreviewedPageId(getDefaultCalendarPage(nextDesign).id);
    };

    const switchLightboxMonths = (monthsPerPage: number) => {
      if (monthsPerPage !== activeMonthsOption?.monthsPerPage) onCalendarMonthsPick?.(monthsPerPage, 'lightbox');
      setChosenMonthsPerPage(monthsPerPage);
      const nextOption = calendarPicker?.find((option) => option.monthsPerPage === monthsPerPage);
      if (!nextOption) return;
      const nextOrdered = orderPopularCalendarDesigns(nextOption.designs);
      const matched = nextOrdered.find((design) => design.id === previewedDesignId) ?? nextOrdered[0];
      if (!matched) {
        setPreviewedDesignId(null);
        setPreviewedPageId(null);
        return;
      }
      setPreviewedDesignId(matched.id);
      setPreviewedPageId(getDefaultCalendarPage(matched).id);
    };

    const handleLightboxKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeCalendarLightbox();
        return;
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        stepCalendarLightbox(-1);
        return;
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        stepCalendarLightbox(1);
        return;
      }
      if (event.key !== 'Tab') return;
      const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not([disabled])'));
      const focusMove = getWrappedFocusIndex({
        focusableCount: buttons.length,
        activeIndex: buttons.findIndex((button) => button === document.activeElement),
        isShiftKey: event.shiftKey,
      });
      if (focusMove.kind === 'native') return;
      event.preventDefault();
      if (focusMove.kind === 'move') buttons[focusMove.index].focus();
    };

    const calendarGridClassName = isCalendarShowcase
      ? 'frame-gallery-scroll atelier-calendar-grid atelier-calendar-grid--showcase'
      : `frame-gallery-scroll atelier-calendar-grid ${calendarCardDensity === 'large' ? 'atelier-calendar-grid--large' : 'atelier-calendar-grid--compact'}${isMobileSheet ? ' atelier-calendar-grid--sheet' : ''}`;

    const monthsPicker = calendarPicker === null ? (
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
      <div
        className={`atelier-calendar-months${isCalendarShowcase ? ' atelier-calendar-months--showcase' : ''}`}
        style={isCalendarShowcase ? undefined : { gridTemplateColumns: `repeat(${Math.min(4, Math.max(1, calendarPicker.length))}, 1fr)`, marginBottom: "10px" }}
      >
        {calendarPicker.map((option) => {
          const isActiveMonths = activeMonthsOption?.monthsPerPage === option.monthsPerPage;
          return (
            <button
              key={option.monthsPerPage}
              type="button"
              className={getChoiceButtonClassName({ isActive: isActiveMonths })}
              onClick={() => {
                if (!isActiveMonths) onCalendarMonthsPick?.(option.monthsPerPage, 'panel');
                setChosenMonthsPerPage(option.monthsPerPage);
                setPreviewedDesignId(null);
                setPreviewedPageId(null);
              }}
              aria-pressed={isActiveMonths}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    );

    return (
      <aside
        className={`linear-card atelier-calendar-panel${isCalendarShowcase ? ' atelier-calendar-panel--showcase' : ''}${monthRangePages.length > 0 ? ' atelier-calendar-panel--has-ranges' : ''}`}
        aria-label="달력 고르기 패널"
        data-analytics-area="틀 고르기 패널"
      >
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, gap: isCalendarShowcase ? '14px' : '0' }}>
          {isCalendarShowcase ? (
            <div className="atelier-calendar-header atelier-calendar-header--showcase">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                {onClosePanel && (
                  <button
                    type="button"
                    className="linear-button linear-button--secondary linear-button--pill"
                    onClick={onClosePanel}
                    style={{ minHeight: '40px', padding: '0 14px', fontSize: '13.5px' }}
                  >
                    {backButtonLabel}
                  </button>
                )}
                <div>
                  <h2>어떤 달력을 만들까요?</h2>
                  <p style={{ marginTop: '3px' }}>마음에 드는 일러스트 달력을 누르면 바로 사진을 넣을 수 있어요.</p>
                </div>
              </div>
              {calendarPicker !== null && monthsPicker}
            </div>
          ) : (
            <>
              {!isMobileSheet && (
                <div className="atelier-calendar-header atelier-calendar-header--sidebar" style={{ marginBottom: '10px' }}>
                  <h2 className="atelier-panel-title">달력 고르기</h2>
                  {onExpandCalendarGallery && (
                    <button
                      type="button"
                      className="linear-button linear-button--secondary linear-button--pill"
                      onClick={onExpandCalendarGallery}
                      style={{ minHeight: '34px', padding: '0 12px', fontSize: '12.5px', whiteSpace: 'nowrap' }}
                    >
                      전체 크게 보기
                    </button>
                  )}
                </div>
              )}
              {monthsPicker}
            </>
          )}

          {isCalendarShowcase && calendarPicker === null && monthsPicker}

          {monthRangePages.length > 0 && (
            // 카드 위에 둡니다(결정 Q14). 휴대폰에서 카드 목록을 내리지 않아도 보입니다.
            // 좁은 패널에서 "10–12월"이 접히지 않게 2열로 둡니다(3개월 5개는 3줄, 6개월 3개는 2줄, 12개월 2개는 1줄).
            <div
              role="group"
              aria-label="월 범위"
              className={isCalendarShowcase ? "atelier-calendar-ranges atelier-calendar-ranges--showcase" : "atelier-calendar-ranges"}
            >
              {monthRangePages.map((page) => {
                const isCurrentPage = selectedCalendarPage?.id === page.id;
                return (
                  <button
                    key={page.id}
                    type="button"
                    className={getChoiceButtonClassName({ isActive: isCurrentPage, isCompact: true })}
                    style={isCalendarShowcase ? { width: 'auto', padding: '0 14px', borderRadius: '999px' } : undefined}
                    onClick={(event) => onCalendarPageSelect?.(page, event.detail === 0)}
                    aria-pressed={isCurrentPage}
                  >
                    {getCalendarMonthRangeLabel(page)}
                  </button>
                );
              })}
            </div>
          )}

          {activeMonthsOption && (
            <div className="linear-fade-in atelier-calendar-well atelier-calendar-well--flush">
              {!isCalendarShowcase && (
                <div className="atelier-calendar-toolbar">
                  <p style={{ color: "var(--atelier-muted)", fontSize: "12.5px", whiteSpace: "nowrap" }}>
                    디자인 고르기
                  </p>
                  <div className="atelier-calendar-view-toggle" role="group" aria-label="미리보기 크기">
                    <button
                      type="button"
                      className={`atelier-calendar-view-btn${calendarCardDensity === 'large' ? ' is-active' : ''}`}
                      aria-pressed={calendarCardDensity === 'large'}
                      onClick={() => setCalendarCardDensity('large')}
                    >
                      크게
                    </button>
                    <button
                      type="button"
                      className={`atelier-calendar-view-btn${calendarCardDensity === 'compact' ? ' is-active' : ''}`}
                      aria-pressed={calendarCardDensity === 'compact'}
                      onClick={() => setCalendarCardDensity('compact')}
                    >
                      2열
                    </button>
                  </div>
                </div>
              )}

              <div className={calendarGridClassName}>
                {orderedDesigns.map((design) => {
                  const defaultPage = getDefaultCalendarPage(design);
                  const isSelectedDesign = selectedCalendarPage?.monthsPerPage === activeMonthsOption.monthsPerPage
                    && selectedCalendarPage.designId === design.id;
                  return (
                    <div key={design.id} className={`atelier-calendar-item${isSelectedDesign ? ' atelier-calendar-item--selected' : ''}`}>
                      <div
                        className={`frame-gallery-card ${isSelectedDesign ? 'frame-gallery-card--selected' : ''}`}
                        onClick={() => onCalendarPageSelect?.(defaultPage, false)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(event) => {
                          if (!isActivationKey(event.key)) return;
                          event.preventDefault();
                          onCalendarPageSelect?.(defaultPage, true);
                        }}
                        aria-pressed={isSelectedDesign}
                      >
                        {/* 기본 src는 썸네일 경로를 유지하고, 크게 보일 때는 srcSet으로 고화질 미리보기를 선명하게 불러옵니다. */}
                        <div className={`frame-gallery-image-container ${loadedImages[defaultPage.id] ? 'loaded' : 'loading'}`}>
                          <img
                            ref={(element) => {
                              if (element?.complete && element.naturalWidth > 0 && !loadedImages[defaultPage.id]) {
                                handleImageLoad(defaultPage.id);
                              }
                            }}
                            src={defaultPage.thumbnailPath}
                            srcSet={`${defaultPage.thumbnailPath} 320w, ${defaultPage.previewPath} 1200w`}
                            sizes={isCalendarShowcase ? '(max-width: 860px) 44vw, (max-width: 1120px) 30vw, 24vw' : isMobileSheet ? '(max-width: 500px) 84vw, 320px' : '300px'}
                            alt=""
                            loading="lazy"
                            onLoad={() => handleImageLoad(defaultPage.id)}
                          />
                          {isSelectedDesign && (
                            <div aria-hidden="true" style={SELECTED_BADGE_STYLE}>
                              ✓
                            </div>
                          )}
                        </div>
                        <div className="frame-gallery-label">
                          <span className="label-text">
                            {design.name}
                          </span>
                          <span className="label-desc">{getCalendarMonthRangeLabel(defaultPage)}</span>
                        </div>
                      </div>
                      <div className="atelier-calendar-item__footer">
                        <button
                          type="button"
                          className="atelier-calendar-zoom-btn"
                          aria-label={`${design.name} 크게 미리보기`}
                          onClick={(event) => {
                            event.stopPropagation();
                            openCalendarLightbox(design, event.currentTarget);
                          }}
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <circle cx="11" cy="11" r="7" />
                            <line x1="21" y1="21" x2="16.65" y2="16.65" />
                            <line x1="11" y1="8" x2="11" y2="14" />
                            <line x1="8" y1="11" x2="14" y2="11" />
                          </svg>
                          <span className="atelier-calendar-zoom-btn__text">크게 보기</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {previewedDesign && previewedPage && typeof document !== 'undefined' && createPortal(
          <div
            ref={lightboxBackdropRef}
            className="atelier-calendar-lightbox-backdrop linear-fade-in"
            role="dialog"
            aria-modal="true"
            aria-labelledby="calendar-lightbox-title"
            onClick={closeCalendarLightbox}
          >
            <div
              ref={lightboxCardRef}
              className="atelier-calendar-lightbox"
              tabIndex={-1}
              onKeyDown={handleLightboxKeyDown}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="atelier-calendar-lightbox__head">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', minWidth: 0 }}>
                  <h2 id="calendar-lightbox-title">{previewedDesign.name}</h2>
                  {activeMonthsOption && (
                    <span className="atelier-chip atelier-chip--bronze">{activeMonthsOption.label}</span>
                  )}
                  {orderedDesigns.length > 1 && (
                    <span className="atelier-chip">{previewedDesignIndex + 1} / {orderedDesigns.length}</span>
                  )}
                </div>
                <button
                  type="button"
                  className="linear-button linear-button--secondary"
                  onClick={closeCalendarLightbox}
                  style={{ minHeight: '44px', minWidth: '44px', flexShrink: 0 }}
                >
                  닫기
                </button>
              </div>

              <div className="atelier-calendar-lightbox__stage">
                {orderedDesigns.length > 1 && (
                  <button
                    type="button"
                    className="linear-button linear-button--secondary atelier-calendar-lightbox__nav atelier-calendar-lightbox__nav--prev"
                    aria-label="이전 달력 보기"
                    onClick={() => stepCalendarLightbox(-1)}
                  >
                    ‹
                  </button>
                )}
                <img
                  src={previewedPage.previewPath}
                  alt={`${previewedDesign.name} ${getCalendarMonthRangeLabel(previewedPage)} 달력 미리보기`}
                />
                {orderedDesigns.length > 1 && (
                  <button
                    type="button"
                    className="linear-button linear-button--secondary atelier-calendar-lightbox__nav atelier-calendar-lightbox__nav--next"
                    aria-label="다음 달력 보기"
                    onClick={() => stepCalendarLightbox(1)}
                  >
                    ›
                  </button>
                )}
              </div>

              {((calendarPicker && calendarPicker.length > 1) || previewedDesign.pages.length > 1) && (
                <div className="atelier-calendar-lightbox__meta">
                  {calendarPicker && calendarPicker.length > 1 && (
                    <div className="atelier-calendar-lightbox__months" role="group" aria-label="미리보기 개월 수">
                      {calendarPicker.map((option) => {
                        const isActiveMonths = activeMonthsOption?.monthsPerPage === option.monthsPerPage;
                        return (
                          <button
                            key={option.monthsPerPage}
                            type="button"
                            className="linear-button linear-button--secondary linear-button--pill atelier-lightbox-pill"
                            aria-pressed={isActiveMonths}
                            onClick={() => switchLightboxMonths(option.monthsPerPage)}
                          >
                            {option.label}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {previewedDesign.pages.length > 1 && (
                    <div className="atelier-calendar-lightbox__ranges" role="group" aria-label="미리보기 월 범위">
                      {previewedDesign.pages.map((page) => {
                        const isActivePreviewPage = page.id === previewedPage.id;
                        return (
                          <button
                            key={page.id}
                            type="button"
                            className="linear-button linear-button--secondary linear-button--pill atelier-lightbox-pill"
                            aria-pressed={isActivePreviewPage}
                            onClick={() => setPreviewedPageId(page.id)}
                          >
                            {getCalendarMonthRangeLabel(page)}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <div className="atelier-calendar-lightbox__actions">
                <button
                  type="button"
                  className="linear-button linear-button--primary"
                  style={{ minHeight: '44px', padding: '0 22px' }}
                  onClick={(event) => {
                    const targetPage = previewedPage;
                    const isKeyboardFocused = event.detail === 0 || event.currentTarget.matches(':focus-visible');
                    closeCalendarLightbox();
                    onCalendarPageSelect?.(targetPage, isKeyboardFocused);
                  }}
                >
                  이 달력으로 만들기
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
      </aside>
    );
  }

  return (
    <aside className="linear-card" aria-label="프레임 고르기 패널" data-analytics-area="틀 고르기 패널" style={{ display: 'flex', flexDirection: 'column', gap: '12px', height: '100%', overflow: 'hidden' }}>
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
        {!isMobileSheet && (
          <h2 className="atelier-panel-title" style={{ flexShrink: 0, marginBottom: "10px" }}>사진 몇 장으로 만들까요?</h2>
        )}
        <div style={{ flexShrink: 0, display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "6px", marginBottom: "12px" }}>
          {Object.keys(FRAME_OPTIONS_BY_CATEGORY).map((category) => (
            <button
              key={category}
              type="button"
              className={getChoiceButtonClassName({ isActive: activeCategory === category })}
              aria-pressed={activeCategory === category}
              onClick={() => handleCategoryClick(category)}
            >
              {category.replace('컷', '')}컷
            </button>
          ))}
        </div>

        {activeCategory && canvasMode !== 'gallery' && (
          <div className="linear-fade-in" style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0, borderTop: "1px solid var(--atelier-line)", paddingTop: "10px" }}>
            <p style={{ flexShrink: 0, marginBottom: "10px", color: "var(--atelier-muted)", fontSize: "12.5px", textAlign: "center" }}>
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
                      ref={(element) => {
                        if (element?.complete && element.naturalWidth > 0 && !loadedImages[option.value]) {
                          handleImageLoad(option.value);
                        }
                      }}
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
