import React, { useState } from 'react';
import { FRAME_LAYOUTS, type FrameType, type FrameOption } from '../types/frame';
import { isActivationKey } from './keyboardShortcuts';

interface FrameGalleryProps {
    selectedCategory: string | null;
    categories: string[];
    options: FrameOption[];
    onSelectFrame: (frame: FrameType, isKeyboardFocused: boolean) => void;
    onSelectCategory: (category: string, isKeyboardFocused: boolean) => void;
}

export const FrameGallery: React.FC<FrameGalleryProps> = ({
    selectedCategory,
    categories,
    options,
    onSelectFrame,
    onSelectCategory,
}) => {
    const [loadedImages, setLoadedImages] = useState<Record<string, boolean>>({});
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

    if (!selectedCategory) {
        return (
            <div className="linear-fade-in" style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                height: '100%',
                width: '100%',
                padding: '24px',
                textAlign: 'center',
                backgroundColor: 'var(--linear-neutral-700)',
            }}>
                <div style={{ fontSize: '48px', marginBottom: '16px' }}>🖼️</div>
                <h2 style={{
                    fontSize: 'var(--linear-text-xl)',
                    fontWeight: 'var(--linear-font-bold)',
                    color: 'var(--linear-text-primary)',
                    marginBottom: '24px'
                }}>
                    먼저 사진 몇 장으로 만들지 골라 주세요
                </h2>
                <div
                    className="linear-flex"
                    style={{ flexWrap: 'wrap', justifyContent: 'center', gap: '12px' }}
                >
                    {categories.map((category, categoryIndex) => (
                        <button
                            key={category}
                            type="button"
                            data-focus-return={categoryIndex === 0 ? "first-frame-card" : undefined}
                            className="linear-button linear-button--secondary"
                            onClick={(event) => onSelectCategory(category, event.currentTarget.matches(':focus-visible'))}
                            style={{ minHeight: '48px', minWidth: '88px', fontSize: '16px' }}
                        >
                            {category}
                        </button>
                    ))}
                </div>
            </div>
        );
    }

    return (
        <div className="linear-fade-in" style={{
            padding: '24px',
            overflowY: 'auto',
            height: '100%',
            width: '100%',
            backgroundColor: 'var(--linear-neutral-700)',
        }}>
            <h2 style={{
                fontSize: 'var(--linear-text-xl)',
                fontWeight: 'var(--linear-font-bold)',
                marginBottom: '24px',
                color: 'var(--linear-text-primary)'
            }}>
                {selectedCategory} 모양을 골라 주세요
            </h2>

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
