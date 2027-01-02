import React, { useEffect, useRef } from 'react';
import { getWrappedFocusIndex } from '../state/modalFocus';
import { FEATURE_INTRO_CONTENT, type FeatureIntroCloseMethod } from './featureIntro';

type Props = {
  onClose: (closeMethod: FeatureIntroCloseMethod) => void;
};

const PICTURE_LAYER_STYLE: React.CSSProperties = { position: 'absolute', inset: 0 };
const PICTURE_IMAGE_STYLE: React.CSSProperties = { display: 'block', width: '100%', height: 'auto', userSelect: 'none' };

// 새 기능 소개 팝업. 확인창과 같은 흐린 배경·카드·버튼을 쓰고, 그림은 얼굴 보정 창의 전후 비교와 같은 모양입니다.
// 경계가 저절로 오가는 움직임(세 번)과 낮은 화면에서 그림을 줄이는 일은 components.css가 맡습니다.
// 움직임이 끝났거나 움직임을 줄인 손님에게는 경계가 아래 인라인 값(가운데)에 멈춰 있습니다.
export const FeatureIntroPopup: React.FC<Props> = ({ onClose }) => {
  const cardRef = useRef<HTMLDivElement>(null);

  // 열리면 초점을 창 안으로 들입니다. 버튼이 아니라 카드에 줘서 미리 고른 버튼이 없게 합니다.
  useEffect(() => {
    cardRef.current?.focus();
  }, []);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose('escape');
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

  return (
    <div
      className="linear-fade-in"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'var(--linear-backdrop)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        zIndex: 9999,
      }}
      onClick={() => onClose('backdrop')}
    >
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="feature-intro-title"
        aria-describedby="feature-intro-body"
        data-analytics-area="새 기능 소개"
        tabIndex={-1}
        className="linear-card linear-card--static"
        style={{
          width: 'min(420px, 100%)',
          maxHeight: '100%',
          overflowY: 'auto',
          boxShadow: 'var(--shadow-lg)',
          borderRadius: '20px',
          padding: '22px',
          border: '0',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8, minWidth: 0 }}>
            <span className="atelier-chip atelier-chip--bronze">{FEATURE_INTRO_CONTENT.badge}</span>
            <h2 id="feature-intro-title" style={{ margin: 0, fontSize: '26px' }}>{FEATURE_INTRO_CONTENT.title}</h2>
          </div>
          <button
            type="button"
            className="linear-button linear-button--secondary linear-button--pill"
            aria-label={FEATURE_INTRO_CONTENT.closeLabel}
            onClick={() => onClose('close-button')}
            style={{ minHeight: '44px', minWidth: '44px', padding: 0, fontSize: '22px', lineHeight: 1, flexShrink: 0, margin: '-6px -6px 0 0' }}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>

        <div data-feature-intro="picture-block" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div
            role="img"
            aria-label={FEATURE_INTRO_CONTENT.imageLabel}
            data-feature-intro="picture"
            style={{ position: 'relative', margin: '0 auto', borderRadius: '12px', overflow: 'hidden', background: 'var(--atelier-beige)' }}
          >
            <img src={FEATURE_INTRO_CONTENT.afterImage} alt="" width={640} height={548} decoding="async" draggable={false} style={PICTURE_IMAGE_STYLE} />
            <span className="atelier-chip" style={{ position: 'absolute', right: 10, top: 10 }}>{FEATURE_INTRO_CONTENT.afterLabel}</span>
            <div data-feature-intro="before" style={{ ...PICTURE_LAYER_STYLE, clipPath: 'inset(0 50% 0 0)' }}>
              <img src={FEATURE_INTRO_CONTENT.beforeImage} alt="" width={640} height={548} decoding="async" draggable={false} style={PICTURE_IMAGE_STYLE} />
              <span className="atelier-chip" style={{ position: 'absolute', left: 10, top: 10 }}>{FEATURE_INTRO_CONTENT.beforeLabel}</span>
            </div>
            <div data-feature-intro="divider" style={{ ...PICTURE_LAYER_STYLE, transform: 'translateX(50%)', pointerEvents: 'none' }}>
              <div style={{ position: 'absolute', insetBlock: 0, left: '-1px', width: '2px', background: 'white', boxShadow: '0 0 5px #0006' }} />
            </div>
          </div>
          <p style={{ margin: 0, fontSize: '12px', lineHeight: 1.4, color: 'var(--atelier-muted)', textAlign: 'center' }}>{FEATURE_INTRO_CONTENT.imageNote}</p>
        </div>

        <div id="feature-intro-body">
          {FEATURE_INTRO_CONTENT.lines.map((line) => (
            <p key={line} style={{ margin: 0, fontSize: '15.5px', lineHeight: 1.6, color: 'var(--atelier-ink)' }}>{line}</p>
          ))}
        </div>

        <button
          type="button"
          className="linear-button linear-button--primary"
          onClick={() => onClose('start')}
          style={{ minHeight: '48px', width: '100%', fontSize: '16px', flexShrink: 0 }}
        >
          {FEATURE_INTRO_CONTENT.startLabel}
        </button>
      </div>
    </div>
  );
};
