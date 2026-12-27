import React from 'react'
import { PHOTO_EDIT_FEATURES } from '../photo/photoEditFeatures'
import { CUTOUT_COPY } from '../photo/cutoutCopy'
import type { EditorMenu } from './editorMenu'
import type { TutorialTarget } from './tutorialSteps'

export type DesktopPanel = EditorMenu | null;

export type DesktopNavigationRailProps = {
  activePanel: DesktopPanel;
  onTogglePanel: (panel: Exclude<DesktopPanel, null>) => void;
  onExport: () => void;
  onOpenTutorial: () => void;
  isSaveDisabled: boolean;
  saveDisabledReason?: string;
  tutorialTargets: readonly TutorialTarget[];
  frameButtonRef: React.Ref<HTMLButtonElement>;
  calendarButtonRef: React.Ref<HTMLButtonElement>;
  textButtonRef: React.Ref<HTMLButtonElement>;
  stickerButtonRef: React.Ref<HTMLButtonElement>;
  cutoutButtonRef: React.Ref<HTMLButtonElement>;
  saveButtonRef: React.Ref<HTMLButtonElement>;
};

const railButtonClassName = (isActive: boolean, isHighlighted: boolean): string =>
  ['atelier-rail-btn', isActive ? 'is-active' : '', isHighlighted ? 'tutorial-highlight' : ''].filter(Boolean).join(' ');

export const DesktopNavigationRail: React.FC<DesktopNavigationRailProps> = ({
  activePanel,
  onTogglePanel,
  onExport,
  onOpenTutorial,
  isSaveDisabled,
  saveDisabledReason,
  tutorialTargets,
  frameButtonRef,
  calendarButtonRef,
  textButtonRef,
  stickerButtonRef,
  cutoutButtonRef,
  saveButtonRef,
}) => {
  return (
    <aside
      className="atelier-rail"
      aria-label="편집 메뉴"
      data-analytics-area="왼쪽 메뉴"
    >
      <button
        ref={frameButtonRef}
        type="button"
        onClick={() => onTogglePanel('frames')}
        aria-expanded={activePanel === 'frames'}
        className={railButtonClassName(activePanel === 'frames', tutorialTargets.includes('frames'))}
      >
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
        </svg>
        <span className="atelier-rail-btn__label">프레임</span>
      </button>

      <button
        ref={calendarButtonRef}
        type="button"
        onClick={() => onTogglePanel('calendar')}
        aria-expanded={activePanel === 'calendar'}
        className={railButtonClassName(activePanel === 'calendar', tutorialTargets.includes('calendar'))}
      >
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
        </svg>
        <span className="atelier-rail-btn__label">달력</span>
      </button>

      <button
        ref={textButtonRef}
        type="button"
        onClick={() => onTogglePanel('text')}
        aria-expanded={activePanel === 'text'}
        className={railButtonClassName(activePanel === 'text', tutorialTargets.includes('text'))}
      >
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="4 7 4 4 20 4 20 7" />
          <line x1="9" y1="20" x2="15" y2="20" />
          <line x1="12" y1="4" x2="12" y2="20" />
        </svg>
        <span className="atelier-rail-btn__label">글씨</span>
      </button>

      <button
        ref={stickerButtonRef}
        type="button"
        onClick={() => onTogglePanel('sticker')}
        aria-expanded={activePanel === 'sticker'}
        className={railButtonClassName(activePanel === 'sticker', tutorialTargets.includes('sticker'))}
      >
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M8.5 14.5s1.5 2 3.5 2 3.5-2 3.5-2" />
          <line x1="9" y1="9.5" x2="9.01" y2="9.5" />
          <line x1="15" y1="9.5" x2="15.01" y2="9.5" />
        </svg>
        <span className="atelier-rail-btn__label">스티커</span>
      </button>

      {PHOTO_EDIT_FEATURES.cutout && (
        <button
          ref={cutoutButtonRef}
          type="button"
          onClick={() => onTogglePanel('cutout')}
          aria-expanded={activePanel === 'cutout'}
          className={railButtonClassName(activePanel === 'cutout', tutorialTargets.includes('cutout'))}
        >
          <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21v-1a8 8 0 0 1 16 0v1" />
          </svg>
          <span className="atelier-rail-btn__label atelier-rail-btn__label--wrap">{CUTOUT_COPY.sectionTitle}</span>
        </button>
      )}

      <button
        type="button"
        onClick={onOpenTutorial}
        className="atelier-rail-btn"
        title="사용법 다시 보기"
      >
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
          <line x1="12" y1="17" x2="12.01" y2="17" />
        </svg>
        <span className="atelier-rail-btn__label">사용법</span>
      </button>

      <div style={{ flex: 1 }} />

      <button
        ref={saveButtonRef}
        type="button"
        className={`linear-button linear-button--secondary atelier-rail-save${tutorialTargets.includes('save') ? ' tutorial-highlight' : ''}`}
        onClick={onExport}
        disabled={isSaveDisabled}
        title={saveDisabledReason}
        aria-describedby={isSaveDisabled && saveDisabledReason ? 'rail-save-disabled-reason' : undefined}
        data-focus-return="save"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
        <span className="atelier-rail-btn__label">저장</span>
      </button>
      {isSaveDisabled && saveDisabledReason && (
        <span id="rail-save-disabled-reason" className="sr-only">{saveDisabledReason}</span>
      )}
    </aside>
  );
};
