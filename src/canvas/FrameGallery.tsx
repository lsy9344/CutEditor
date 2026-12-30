import React, { useState } from 'react';
import { FRAME_LAYOUTS, type FrameType, type FrameOption } from '../types/frame';
import { CALENDAR_CATALOG_PATH } from '../templates/calendarCatalog';
import { isActivationKey } from './keyboardShortcuts';

interface FrameGalleryProps {
    selectedCategory: string | null;
    categories: string[];
    options: FrameOption[];
    onSelectFrame: (frame: FrameType, isKeyboardFocused: boolean) => void;
    onSelectCategory: (category: string, isKeyboardFocused: boolean) => void;
    onResetCategory?: () => void; // 카테고리 화면에서 처음 홈 화면으로 돌아가기
    onOpenCalendar: () => void; // 처음 화면에서 달력 메뉴 열기
    onOpenTutorial?: () => void; // 사용법 안내가 저절로 뜨지 않는 화면(휴대폰)에서만 넘깁니다
    onHomeQuickPickClick?: (slotRole: 'hero' | 'quick_1' | 'quick_2' | 'quick_3', layoutId: FrameType) => void;
    browserNotice?: string; // 저장이 어려운 브라우저(앱 안 화면)에서 미리 알릴 말
    isMobileLayout?: boolean; // 모바일에서는 상단 바 대신 홈 헤더에 h1 랜드마크를 둡니다
    calendarThumbnailSrc?: string; // 카탈로그에서 읽은 대표 달력 썸네일(불러오기 전에는 기본 경로 사용)
}

const FEATURED_FRAME_PREVIEW = {
    value: '4v_1' as FrameType,
    image: '/popover/4v_1.webp',
    fallbackImage: '/popover/4v_1.png',
};

const QUICK_PICK_FRAMES: ReadonlyArray<{
    value: FrameType;
    slotRole: 'quick_1' | 'quick_2' | 'quick_3';
    label: string;
    desc: string;
    image: string;
    fallbackImage: string;
    isTopPick?: boolean;
}> = [
    { value: '1l', slotRole: 'quick_1', label: '사진에 글씨새기기', desc: '전체 1위 · 바로 글씨', image: '/popover/1l.webp', fallbackImage: '/popover/1l.jpg', isTopPick: true },
    { value: '2h', slotRole: 'quick_2', label: '2컷 가로', desc: '넓은 여백 · 2장', image: '/popover/2h.webp', fallbackImage: '/popover/2h.png' },
    { value: '4v_2', slotRole: 'quick_3', label: '4컷 세로 2', desc: '세로 4장 길게', image: '/popover/4v_2.webp', fallbackImage: '/popover/4v_2.png' },
];

const HOME_FALLBACK_IMAGES: Partial<Record<FrameType, string>> = {
    [FEATURED_FRAME_PREVIEW.value]: FEATURED_FRAME_PREVIEW.fallbackImage,
    ...Object.fromEntries(QUICK_PICK_FRAMES.map((item) => [item.value, item.fallbackImage])),
};

const CALENDAR_ASSET_DIR = CALENDAR_CATALOG_PATH.replace(/[^/]+$/, '');
const DEFAULT_CALENDAR_THUMB = `${CALENDAR_ASSET_DIR}02-Woodland.thumb.webp`;
const HOME_CALENDAR_SAMPLES: ReadonlyArray<{ id: string; name: string; thumb: string }> = [
    { id: '01-Crayon', name: '크레용', thumb: `${CALENDAR_ASSET_DIR}01-Crayon.thumb.webp` },
    { id: '02-Woodland', name: '숲속 수채화', thumb: DEFAULT_CALENDAR_THUMB },
    { id: '05-Awaiting', name: '모노크롬', thumb: `${CALENDAR_ASSET_DIR}05-Awaiting.thumb.webp` },
];

export const FrameGallery: React.FC<FrameGalleryProps> = ({
    selectedCategory,
    categories,
    options,
    onSelectFrame,
    onSelectCategory,
    onResetCategory,
    onOpenCalendar,
    onOpenTutorial,
    onHomeQuickPickClick,
    browserNotice,
    isMobileLayout = false,
    calendarThumbnailSrc,
}) => {
    const [loadedImages, setLoadedImages] = useState<Record<string, boolean>>({});
    const [previewSources, setPreviewSources] = useState<Record<string, string>>({});

    const handleImageLoad = (value: string) => {
        setLoadedImages((prev) => ({ ...prev, [value]: true }));
    };

    const getPreviewSource = (option: FrameOption): string => {
        return previewSources[option.value] ?? `/popover/${option.image}`;
    };

    const handleFrameImageError = (frameType: FrameType) => {
        const popoverFallback = HOME_FALLBACK_IMAGES[frameType];
        const layoutFallback = FRAME_LAYOUTS[frameType]?.imagePath;

        setPreviewSources((prev) => {
            const current = prev[frameType];
            const nextFallback = !current && popoverFallback ? popoverFallback : layoutFallback;
            if (!nextFallback || current === nextFallback) {
                return prev;
            }
            return { ...prev, [frameType]: nextFallback };
        });
        setLoadedImages((prev) => ({ ...prev, [frameType]: false }));
    };

    const handleImageError = (option: FrameOption) => {
        handleFrameImageError(option.value);
    };

    if (!selectedCategory) {
        const featuredSrc = previewSources['4v_1'] ?? FEATURED_FRAME_PREVIEW.image;
        const calendarThumb = calendarThumbnailSrc ?? DEFAULT_CALENDAR_THUMB;
        return (
            <div className="atelier-home-wrap">
                {isMobileLayout && (
                    <header className="atelier-home-mobile-brand">
                        <div className="atelier-brand">
                            <h1 className="atelier-brand__title">
                                <img
                                    src="/dabi-logo-horizontal.svg"
                                    alt="다비스튜디오 컷편집기"
                                    width={134}
                                    height={28}
                                    decoding="async"
                                />
                            </h1>
                        </div>
                        {onOpenTutorial && (
                            <button
                                type="button"
                                className="linear-button linear-button--secondary linear-button--pill atelier-home-tutorial-btn"
                                onClick={onOpenTutorial}
                                style={{ minHeight: '44px', padding: '0 14px', fontSize: '13.5px' }}
                            >
                                사용법 보기
                            </button>
                        )}
                    </header>
                )}

                {browserNotice && (
                    <p className="linear-status--warning" style={{ fontSize: 'var(--linear-text-sm)' }}>
                        {browserNotice}
                    </p>
                )}

                <section className="atelier-home" aria-label="프레임 추천과 선택">
                    {/* 좌측: 가장 인기 있는 4컷 클래식 세로 바로 시작 카드 */}
                    <div className="atelier-home-card atelier-home-card--featured">
                        <div className="atelier-home-card__head">
                            <div>
                                <h2>4컷 세로 1</h2>
                                <p style={{ marginTop: '4px' }}>가장 많이 고르는 기본 4×6 인화</p>
                            </div>
                            <span className="atelier-chip atelier-chip--bronze">가장 인기</span>
                        </div>

                        <div className="atelier-home-stage">
                            <img
                                src={featuredSrc}
                                alt=""
                                fetchPriority="high"
                                decoding="async"
                                onError={() => handleFrameImageError('4v_1')}
                            />
                        </div>

                        <button
                            type="button"
                            className="linear-button linear-button--primary"
                            onClick={(event) => {
                                onHomeQuickPickClick?.('hero', '4v_1');
                                onSelectFrame('4v_1', event.currentTarget.matches(':focus-visible'));
                            }}
                            style={{ width: '100%', minHeight: '46px', fontSize: '14.5px' }}
                        >
                            이 프레임으로 바로 꾸미기
                        </button>
                    </div>

                    {/* 우측: 컷 수 선택 + 인기 모양 & 달력 바로가기 */}
                    <div className="atelier-home-card atelier-home-card--picker">
                        <div>
                            <h2>먼저 사진 몇 장으로 만들지 골라 주세요</h2>
                            <p style={{ marginTop: '4px' }}>원하는 장수를 누르면 모든 모양을 한눈에 볼 수 있어요.</p>
                        </div>

                        <div className="atelier-cut-strip atelier-cut-strip--home" role="group" aria-label="사진 장수 고르기">
                            {categories.map((category, categoryIndex) => (
                                <button
                                    key={category}
                                    type="button"
                                    data-focus-return={categoryIndex === 0 ? "first-frame-card" : undefined}
                                    className="linear-button linear-button--secondary atelier-cut-pill"
                                    onClick={(event) => onSelectCategory(category, event.currentTarget.matches(':focus-visible'))}
                                >
                                    {category}
                                </button>
                            ))}
                        </div>

                        <div className="atelier-home-subgrid">
                            {QUICK_PICK_FRAMES.map((item) => (
                                <button
                                    key={item.value}
                                    type="button"
                                    className={`atelier-mini-card${item.isTopPick ? ' atelier-mini-card--top' : ''}`}
                                    onClick={(event) => {
                                        onHomeQuickPickClick?.(item.slotRole, item.value);
                                        onSelectFrame(item.value, event.currentTarget.matches(':focus-visible'));
                                    }}
                                >
                                    <div className="atelier-mini-card__img">
                                        <img
                                            src={previewSources[item.value] ?? item.image}
                                            alt=""
                                            loading="lazy"
                                            decoding="async"
                                            onError={() => handleFrameImageError(item.value)}
                                        />
                                    </div>
                                    <div className="atelier-mini-card__meta">
                                        <div className="atelier-mini-card__title-row">
                                            <span className="atelier-mini-card__title">{item.label}</span>
                                            {item.isTopPick && (
                                                <span className="atelier-mini-card__badge">1위</span>
                                            )}
                                        </div>
                                        <div className="atelier-mini-card__desc">{item.desc}</div>
                                    </div>
                                </button>
                            ))}

                            <button
                                type="button"
                                className="atelier-calendar-hero-card"
                                aria-label="달력 만들기"
                                onClick={onOpenCalendar}
                            >
                                <div className="atelier-calendar-hero-card__head">
                                    <div className="atelier-calendar-hero-card__title-row">
                                        <span className="atelier-calendar-hero-card__title">달력 만들기</span>
                                        <span className="atelier-chip atelier-chip--bronze">2027 일러스트 9종</span>
                                    </div>
                                    <span className="atelier-calendar-hero-card__cta" aria-hidden="true">크게 보기 →</span>
                                </div>
                                <div className="atelier-calendar-hero-card__desc">3·6·12개월 포토 달력을 크게 보고 골라 보세요</div>
                                <div className="atelier-calendar-hero-card__strip" aria-hidden="true">
                                    {HOME_CALENDAR_SAMPLES.map((sample) => {
                                        const thumbSrc = sample.id === '02-Woodland' ? calendarThumb : sample.thumb;
                                        return (
                                            <div key={sample.id} className="atelier-calendar-hero-card__sample">
                                                <div className="atelier-calendar-hero-card__thumb">
                                                    <img
                                                        src={thumbSrc}
                                                        alt=""
                                                        loading="lazy"
                                                        decoding="async"
                                                    />
                                                </div>
                                                <span className="atelier-calendar-hero-card__name">{sample.name}</span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </button>
                        </div>
                    </div>
                </section>
            </div>
        );
    }

    return (
        <div className="atelier-category-view linear-fade-in">
            <div className="atelier-category-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    {onResetCategory && (
                        <button
                            type="button"
                            className="linear-button linear-button--secondary linear-button--pill atelier-category-back-btn"
                            onClick={onResetCategory}
                        >
                            ← 처음 화면
                        </button>
                    )}
                    <div>
                        <h2>{selectedCategory} 모양을 골라 주세요</h2>
                        <p style={{ marginTop: '4px' }}>마음에 드는 모양을 누르면 바로 편집이 시작돼요.</p>
                    </div>
                </div>

                <div className="atelier-cut-strip atelier-cut-strip--category" role="group" aria-label="다른 장수로 바꾸기">
                    {categories.map((category) => (
                        <button
                            key={category}
                            type="button"
                            className="linear-button linear-button--secondary linear-button--pill atelier-category-pill"
                            aria-pressed={selectedCategory === category}
                            onClick={(event) => onSelectCategory(category, event.currentTarget.matches(':focus-visible'))}
                        >
                            {category}
                        </button>
                    ))}
                </div>
            </div>

            <div className="frame-gallery-grid">
                {options.map((option, optionIndex) => (
                    <div
                        key={option.value}
                        className={`frame-gallery-card ${option.orientation === 'horizontal' ? 'span-2' : ''}`}
                        data-focus-return={optionIndex === 0 ? "first-frame-card" : undefined}
                        onClick={(event) => onSelectFrame(option.value, event.currentTarget.matches(':focus-visible'))}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(event) => {
                            if (!isActivationKey(event.key)) return;
                            event.preventDefault();
                            onSelectFrame(option.value, event.currentTarget.matches(':focus-visible'));
                        }}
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
                        </div>
                        <div className="frame-gallery-label">
                            <span className="label-text">{option.label}</span>
                            {option.description && (
                                <span className="label-desc">{option.description}</span>
                            )}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};
