import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getWrappedFocusIndex } from '../state/modalFocus';
import {
  FACE_TUTORIAL_STEPS,
  getTutorialCardScrollDelta,
  getTutorialCardTooltipRect,
  getTutorialDemoImage,
  getTutorialPlacement,
  getTutorialTooltipLayout,
  getTutorialTooltipTransition,
  isTutorialCardTarget,
  isTutorialCardTargetShown,
  isTutorialDemoTarget,
  TUTORIAL_CARD_MIN_VISIBLE,
  TUTORIAL_DEMO_IMAGE_GAP,
  TUTORIAL_TOOLTIP_BORDER,
  TUTORIAL_TOOLTIP_MARGIN,
  TUTORIAL_TOOLTIP_PADDING,
  TUTORIAL_TOOLTIP_WIDTH,
} from './tutorialSteps';
import type { TutorialPlacement, TutorialScreen, TutorialStep, TutorialTooltipLayout } from './tutorialSteps';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

const TOOLTIP_SURFACE_BORDER = 0;
const TOOLTIP_SURFACE_PADDING = TUTORIAL_TOOLTIP_PADDING + (TUTORIAL_TOOLTIP_BORDER - TOOLTIP_SURFACE_BORDER);

// 말풍선 상자 모양. 내용 폭은 224 - 0×2 - 19×2 = 186px로 시연 그림 폭과 정확히 일치합니다.
// 경계선과 큰 그림자를 겹치지 않고 단일 플로팅 그림자로 띄웁니다.
const TOOLTIP_BOX_STYLE: React.CSSProperties = {
  width: `${TUTORIAL_TOOLTIP_WIDTH}px`,
  background: 'var(--atelier-surface)',
  border: 'none',
  borderRadius: '14px',
  boxShadow: '0 10px 24px rgba(34, 29, 25, 0.16), 0 1px 3px rgba(34, 29, 25, 0.08)',
  padding: `${TOOLTIP_SURFACE_PADDING}px`,
  fontFamily: 'var(--linear-font-family)',
};

// 가장 가까운 세로 스크롤 조상(없으면 문서). 편집 카드는 데스크톱에서는 카드 안이, 휴대폰에서는 문서가 굴러갑니다.
const getScrollParent = (element: HTMLElement): Element => {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(parent).overflowY) && parent.scrollHeight > parent.clientHeight) return parent;
  }
  return document.scrollingElement ?? document.documentElement;
};

// 스크롤 상자에서 실제로 보이는 위아래 끝(화면 좌표). 문서는 앱 CSS가 위에 고정한 캔버스·되돌리기 줄 높이를
// scroll-padding-top으로 알려 주고(휴대폰 세로), 카드 같은 상자는 그 안쪽이 화면에 보이는 범위입니다.
const getVisibleBand = (scrollParent: Element, viewportHeight: number) => {
  const paddingTop = Number.parseFloat(getComputedStyle(scrollParent).scrollPaddingTop) || 0;
  if (scrollParent === document.scrollingElement || scrollParent === document.documentElement) return { top: paddingTop, bottom: viewportHeight };
  const innerTop = scrollParent.getBoundingClientRect().top + scrollParent.clientTop;
  return { top: Math.max(0, innerTop) + paddingTop, bottom: Math.min(viewportHeight, innerTop + scrollParent.clientHeight) };
};

// 메뉴 버튼이 붙어 있는 고정 막대(휴대폰 툴바)의 윗변. 버튼 윗변은 막대 윗변보다 아래일 수 있습니다.
const getPinnedBarTop = (button: HTMLElement): number => {
  for (let element: HTMLElement | null = button; element; element = element.parentElement) {
    const { position } = getComputedStyle(element);
    if (position === 'sticky' || position === 'fixed') return element.getBoundingClientRect().top;
  }
  return button.getBoundingClientRect().top;
};

const getUnionRect = (elements: readonly HTMLElement[]) => {
  if (elements.length === 0) return null;
  const rects = elements.map((element) => element.getBoundingClientRect());
  const top = Math.min(...rects.map((rect) => rect.top));
  const left = Math.min(...rects.map((rect) => rect.left));
  const right = Math.max(...rects.map((rect) => rect.right));
  const bottom = Math.max(...rects.map((rect) => rect.bottom));
  return { top, left, width: right - left, height: bottom - top };
};

const readPrefersReducedMotion = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function'
  && window.matchMedia(REDUCED_MOTION_QUERY).matches;

type Props = {
  step: number;
  // 단계마다 가리킬 곳의 후보. 화면에 있는 첫 후보를 가리킵니다(예: 편집 카드의 그 구획, 없으면 카드 전체). 다 없으면 가운데입니다.
  targetRefs: React.RefObject<HTMLElement | null>[][];
  onNext: () => void;
  onSkip: () => void;
  onStepSelect?: (nextStep: number) => void;
  screen: TutorialScreen;
  steps: TutorialStep[];
};

type PlacedLayout = TutorialTooltipLayout & { placement: TutorialPlacement };

export const TutorialOverlay: React.FC<Props> = ({ step, targetRefs, onNext, onSkip, onStepSelect, screen, steps }) => {
  const [layout, setLayout] = useState<PlacedLayout>({ top: TUTORIAL_TOOLTIP_MARGIN, left: TUTORIAL_TOOLTIP_MARGIN, arrowOffset: 80, placement: 'center' });
  const tooltipRef = useRef<HTMLDivElement>(null);
  // 화살표는 테두리 안쪽(padding box)에서부터 놓이므로 바깥 모서리 기준 arrowOffset에서 테두리 폭을 뺍니다.
  const arrowPosition = layout.arrowOffset - TOOLTIP_SURFACE_BORDER;
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(readPrefersReducedMotion);
  const [viewport, setViewport] = useState(() => (typeof window === 'undefined'
    ? { width: 0, height: 0 }
    : { width: window.innerWidth, height: window.innerHeight }));
  const viewportHeight = viewport.height;
  // 시연 단계 말풍선을 그림 없이 잰 높이(숨은 사본에서 잼). 재기 전에는 그림을 그리지 않아 들어가지 않는 창에서는 그림을 받지도 않습니다.
  const [demoTooltipHeights, setDemoTooltipHeights] = useState<number[] | null>(null);
  const demoMeasureRefs = useRef<(HTMLDivElement | null)[]>([]);
  // 바로 앞 자리 잡기 때 그림이 보였는지. 이번에 달라졌으면 말풍선을 옮기는 동안 버튼이 잘리지 않게 바로 놓습니다.
  const wasDemoImageShownRef = useRef(false);
  const [isDemoImageToggled, setIsDemoImageToggled] = useState(false);
  // 바로 앞 자리 잡기의 단계. 같은 단계에서 다시 잡으면(창 크기 변경 등) 옮기지 않고 바로 놓습니다.
  const stepRef = useRef<number | null>(null);
  const [isStepChanged, setIsStepChanged] = useState(false);
  // 튜토리얼이 굴린 스크롤 상자와 굴리기 전 위치. 닫히면(완료·건너뛰기·Esc) 손님이 보던 자리로 되돌립니다.
  const scrolledParentsRef = useRef(new Map<Element, number>());
  // 바로 앞 자리 잡기의 자리 종류. 바뀌었으면(레일 옆 ↔ 가운데 ↔ 카드 옆) 말풍선을 옮기지 않고 바로 놓습니다.
  const placementRef = useRef<TutorialPlacement | null>(null);
  const [isPlacementChanged, setIsPlacementChanged] = useState(false);
  // 휴대폰 세로 편집기(카드가 있음)에서 말풍선 아래에 남길 높이: 툴바 + 툴바 위로 보일 카드 구획. 그 밖에는 0입니다.
  const [bottomReserve, setBottomReserve] = useState(0);

  // 시연 그림을 보는 중에 바뀐 움직임 줄이기 설정도 그 자리에서 반영합니다.
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const motionMedia = window.matchMedia(REDUCED_MOTION_QUERY);
    const updateReducedMotion = () => setPrefersReducedMotion(motionMedia.matches);
    updateReducedMotion();
    motionMedia.addEventListener?.('change', updateReducedMotion);
    return () => motionMedia.removeEventListener?.('change', updateReducedMotion);
  }, []);

  useEffect(() => {
    const scrolledParents = scrolledParentsRef.current;
    return () => {
      scrolledParents.forEach((scrollTop, scrollParent) => { scrollParent.scrollTop = scrollTop; });
      scrolledParents.clear();
    };
  }, []);

  // 창 폭이나 높이가 바뀌면 그림을 넣을지와 말풍선 자리를 다시 정합니다.
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const updateViewport = () => {
      const nextWidth = window.innerWidth;
      const nextHeight = window.innerHeight;
      setViewport((previous) => (
        previous.width === nextWidth && previous.height === nextHeight
          ? previous
          : { width: nextWidth, height: nextHeight }
      ));
    };
    updateViewport();
    window.addEventListener('resize', updateViewport);
    return () => window.removeEventListener('resize', updateViewport);
  }, []);

  const currentStep = steps[step];
  // 첫 사진을 넣었을 때의 한 장 안내만 [닫기]·[보정해 보기]로 바뀝니다. [사용법] 전체 안내의 AI 얼굴 보정 단계는 다른 단계와 같습니다.
  const isFaceGuide = steps === FACE_TUTORIAL_STEPS;
  const demoStepIndexes = steps.flatMap((tutorialStep, index) => (
    tutorialStep.showDemo !== false && isTutorialDemoTarget(tutorialStep.target) ? [index] : []
  ));
  const demoImage = currentStep.showDemo === false ? null : getTutorialDemoImage({
    target: currentStep.target,
    screen,
    prefersReducedMotion,
    demoTooltipHeights,
    viewportHeight,
    bottomReserve,
  });
  const isDemoImageShown = demoImage !== null;
  const demoStepIndexCount = demoStepIndexes.length;

  // 튜토리얼 상자 안에서만 Tab이 돌고, Esc로 건너뜁니다(설계 6.5, 4.8)
  const handleTooltipKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onSkip();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusables = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]), select:not([disabled])'),
    );
    const focusMove = getWrappedFocusIndex({
      focusableCount: focusables.length,
      activeIndex: focusables.findIndex((element) => element === document.activeElement),
      isShiftKey: event.shiftKey,
    });
    if (focusMove.kind === 'native') return;
    event.preventDefault();
    if (focusMove.kind === 'move') focusables[focusMove.index].focus();
  };

  // 그리기 전에 재서 그림을 넣을지 정하고 자리를 잡습니다(그림이 생겼다 사라지며 깜박이지 않게).
  useLayoutEffect(() => {
    const target = currentStep.target;
    const targetElements = (targetRefs[step] ?? []).map((ref) => ref.current).filter((candidate): candidate is HTMLElement => candidate !== null);
    const element = targetElements[0] ?? null;
    let placement = getTutorialPlacement({ target, screen, hasTargetElement: element !== null });
    const tooltipHeight = tooltipRef.current?.offsetHeight ?? 200;
    // 툴바 윗변은 메뉴 단계가 가리키는 툴바 버튼이 붙은 고정 막대로 잽니다(휴대폰 세로에서 카드 구획이 보일 아래 끝).
    const hasCard = steps.some((tutorialStep, index) => isTutorialCardTarget(tutorialStep.target) && targetRefs[index]?.some((ref) => ref.current !== null));
    const toolbarTops = steps.flatMap((tutorialStep, index) => (isTutorialCardTarget(tutorialStep.target)
      ? []
      : (targetRefs[index] ?? []).flatMap((ref) => (ref.current ? [getPinnedBarTop(ref.current)] : []))));
    // 아래 툴바는 휴대폰 세로에만 있습니다(데스크톱 레일·낮은 가로 툴바는 옆).
    const toolbarTop = screen === 'phonePortrait' && toolbarTops.length > 0 ? Math.min(...toolbarTops) : viewportHeight;
    // 편집 카드 단계는 가리킬 구획이 보이게 카드를 굴립니다(휴대폰 세로는 구획이 말풍선과 위에 고정된 캔버스·되돌리기 줄 바로
    // 아래에 오게). 휴대폰 세로에서 그래도 툴바 위로 보이지 않으면(낮은 창) 가려진 곳 대신 가운데에서 설명합니다.
    if (element && isTutorialCardTarget(target)) {
      const scrollParent = getScrollParent(element);
      const band = getVisibleBand(scrollParent, viewportHeight);
      const visibleBottom = Math.min(band.bottom, toolbarTop);
      const scrollDelta = getTutorialCardScrollDelta({ placement, rect: element.getBoundingClientRect(), tooltipHeight, visibleTop: band.top, visibleBottom });
      if (scrollDelta !== 0) {
        if (!scrolledParentsRef.current.has(scrollParent)) scrolledParentsRef.current.set(scrollParent, scrollParent.scrollTop);
        scrollParent.scrollTop += scrollDelta;
      }
      if (placement === 'above' && !isTutorialCardTargetShown({ rect: element.getBoundingClientRect(), visibleTop: band.top, tooltipHeight, visibleBottom })) {
        placement = 'center';
      }
    }
    const measuredHeights = demoMeasureRefs.current.slice(0, demoStepIndexCount).map((copy) => copy?.offsetHeight ?? 0);
    setDemoTooltipHeights((previous) => (previous && previous.join() === measuredHeights.join() ? previous : measuredHeights));
    setIsDemoImageToggled(wasDemoImageShownRef.current !== isDemoImageShown);
    wasDemoImageShownRef.current = isDemoImageShown;
    const nextBottomReserve = screen === 'phonePortrait' && hasCard && toolbarTops.length > 0
      ? Math.max(0, viewportHeight - toolbarTop) + TUTORIAL_CARD_MIN_VISIBLE
      : 0;
    setBottomReserve((previous) => (Math.abs(previous - nextBottomReserve) < 1 ? previous : nextBottomReserve));
    setIsStepChanged(stepRef.current !== step);
    stepRef.current = step;
    setIsPlacementChanged(placementRef.current !== placement);
    placementRef.current = placement;
    const cardElement = isTutorialCardTarget(target) ? targetElements[targetElements.length - 1] ?? null : null;
    const rect = placement === 'center'
      ? null
      : isTutorialCardTarget(target)
        ? getTutorialCardTooltipRect({
          placement,
          sectionRect: element ? element.getBoundingClientRect() : null,
          cardRect: cardElement ? cardElement.getBoundingClientRect() : null,
        })
        : getUnionRect(targetElements);
    const topbarRect = screen === 'desktop' ? document.querySelector<HTMLElement>('.atelier-topbar')?.getBoundingClientRect() : null;
    const homeHeadRect = screen === 'desktop' && placement === 'right'
      ? document.querySelector<HTMLElement>('.atelier-home-card--featured .atelier-home-card__head')?.getBoundingClientRect()
      : null;
    let topReserve = topbarRect ? Math.max(76, Math.ceil(topbarRect.bottom + 14)) : TUTORIAL_TOOLTIP_MARGIN;
    // 데스크톱 홈 첫 단계(프레임+달력 묶음 강조)에서 말풍선이 '4컷 세로 1' 제목을 덮지 않도록
    // 화살표가 강조 영역 안에 머무는 범위에서 제목 아래로 내려 배치합니다.
    if (homeHeadRect && rect && !isTutorialCardTarget(target)) {
      const belowHomeHeadTop = Math.ceil(homeHeadRect.bottom + 12);
      const targetBottom = rect.top + rect.height;
      if (belowHomeHeadTop > topReserve && belowHomeHeadTop + 20 <= targetBottom - 8) {
        topReserve = belowHomeHeadTop;
      }
    }
    setLayout({
      ...getTutorialTooltipLayout({
        placement,
        rect: rect && { top: rect.top, left: rect.left, width: rect.width, height: rect.height },
        tooltipHeight,
        viewport: { width: viewport.width || window.innerWidth, height: viewportHeight },
        topReserve,
      }),
      placement,
    });
  }, [step, currentStep.target, steps, targetRefs, screen, viewport.width, viewportHeight, isDemoImageShown, demoStepIndexCount]);

  // 단계 표시·제목·설명. 숨은 사본은 같은 글로 높이만 재므로 제목 id를 두지 않습니다.
  const showStepJump = steps.length > 3 && Boolean(onStepSelect);
  const renderStepText = (stepIndex: number, titleId?: string, isMeasureCopy = false) => (
    <>
      {!isFaceGuide && <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '6px' }}>
        <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--atelier-bronze-text)', letterSpacing: '0.02em', fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>
          {stepIndex + 1} / {steps.length}
        </div>
        {showStepJump && (
          <select
            className="linear-select atelier-tutorial-jump"
            aria-label="사용법 단계 바로가기"
            value={stepIndex}
            disabled={isMeasureCopy}
            tabIndex={isMeasureCopy ? -1 : undefined}
            onChange={isMeasureCopy ? undefined : (event) => onStepSelect?.(Number(event.target.value))}
          >
            {steps.map((tutorialStep, index) => (
              <option key={tutorialStep.target} value={index}>
                {tutorialStep.title}
              </option>
            ))}
          </select>
        )}
      </div>}
      <div id={titleId} style={{ fontFamily: 'var(--atelier-font-display)', fontSize: '15px', fontWeight: 700, color: 'var(--atelier-ink)', lineHeight: 1.35, marginBottom: '6px', letterSpacing: '-0.015em' }}>
        {steps[stepIndex].title}
      </div>
      <p style={{ fontSize: '13.5px', color: 'var(--atelier-muted)', lineHeight: 1.55, marginBottom: '14px', whiteSpace: 'pre-line' }}>
        {steps[stepIndex].description}
      </p>
    </>
  );

  // [건너뛰기]·[다음]. 숨은 사본의 버튼은 누를 수도 고를 수도 없습니다(visibility: hidden, tabIndex -1).
  const renderButtons = (stepIndex: number, isMeasureCopy: boolean) => (
    <div style={{ display: 'flex', gap: '8px' }}>
      <button
        type="button"
        className="linear-button linear-button--secondary"
        onClick={isMeasureCopy ? undefined : onSkip}
        tabIndex={isMeasureCopy ? -1 : undefined}
        style={{ flex: 1, minHeight: '44px', fontSize: '14px', padding: 0 }}
      >
        {isFaceGuide ? '닫기' : '건너뛰기'}
      </button>
      <button
        type="button"
        className="linear-button linear-button--primary"
        onClick={isMeasureCopy ? undefined : onNext}
        tabIndex={isMeasureCopy ? -1 : undefined}
        autoFocus={!isMeasureCopy}
        style={{ flex: 1, minHeight: '44px', fontSize: '14px', padding: 0 }}
      >
        {isFaceGuide ? '보정해 보기' : stepIndex === steps.length - 1 ? '시작하기' : '다음 →'}
      </button>
    </div>
  );

  return (
    <>
      {/* 앱 전체 차단 오버레이 */}
      <div
        onClick={isFaceGuide ? onSkip : undefined}
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(34, 29, 25, 0.36)',
          zIndex: 998,
          cursor: 'default',
        }}
      />

      {/* 툴팁 박스 */}
      <div
        ref={tooltipRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tutorial-title"
        onKeyDown={handleTooltipKeyDown}
        style={{
          ...TOOLTIP_BOX_STYLE,
          position: 'fixed',
          left: `${layout.left}px`,
          top: `${layout.top}px`,
          zIndex: 1000,
          transition: getTutorialTooltipTransition({ prefersReducedMotion, isStepChanged, isDemoImageToggled, isPlacementChanged }),
        }}
      >
        {/* 화살표 — 레일 오른쪽: 왼쪽, 대상 위: 아래쪽, 대상 왼쪽: 오른쪽, 가운데: 없음 */}
        {layout.placement === 'center' ? null : (
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              width: '10px',
              height: '10px',
              background: 'var(--atelier-surface)',
              ...(layout.placement === 'above'
                ? {
                    bottom: '-5px',
                    left: `${arrowPosition}px`,
                    transform: 'translateX(-50%) rotate(45deg)',
                  }
                : layout.placement === 'right'
                  ? {
                      left: '-5px',
                      top: `${arrowPosition}px`,
                      transform: 'translateY(-50%) rotate(45deg)',
                    }
                  : {
                      right: '-5px',
                      top: `${arrowPosition}px`,
                      transform: 'translateY(-50%) rotate(45deg)',
                    }),
            }}
          />
        )}

        {renderStepText(step, 'tutorial-title')}

        {/* 시연 그림(저장을 뺀 단계). 설명 글이 같은 내용을 말하므로 장식 그림입니다. */}
        {demoImage && (
          <img
            src={demoImage.src}
            width={demoImage.width}
            height={demoImage.height}
            alt=""
            style={{ display: 'block', width: `${demoImage.width}px`, height: `${demoImage.height}px`, marginBottom: `${TUTORIAL_DEMO_IMAGE_GAP}px`, borderRadius: '8px', border: '1px solid var(--atelier-line)' }}
          />
        )}

        {renderButtons(step, false)}
      </div>

      {/* 시연 단계 말풍선을 그림 없이 그린 숨은 사본. 가장 높은 것으로 그림을 넣을지 한 번에 정합니다. */}
      {demoStepIndexes.map((demoStepIndex, order) => (
        <div
          key={demoStepIndex}
          ref={(copy) => { demoMeasureRefs.current[order] = copy; }}
          aria-hidden="true"
          style={{ ...TOOLTIP_BOX_STYLE, position: 'fixed', left: 0, top: 0, visibility: 'hidden', pointerEvents: 'none' }}
        >
          {renderStepText(demoStepIndex, undefined, true)}
          {renderButtons(demoStepIndex, true)}
        </div>
      ))}
    </>
  );
};
