import React, { useCallback, useEffect, useRef, useState } from 'react';

interface PhotoLightboxProps {
  photos: string[];
  activePhoto: string | null;
  onClose: () => void;
  onSelect: (photoUrl: string) => void;
}

export const PhotoLightbox: React.FC<PhotoLightboxProps> = ({ photos, activePhoto, onClose, onSelect }) => {
  const [zoomed, setZoomed] = useState(false);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const thumbsRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);

  const total = photos.length;
  const index = activePhoto ? photos.indexOf(activePhoto) : -1;
  const isOpen = Boolean(activePhoto) && index >= 0;

  useEffect(() => {
    setZoomed(false);
  }, [activePhoto]);

  // Track loading by URL instead of clearing a boolean in an effect: a cached photo can finish
  // loading before the effect runs, and resetting afterwards would leave it invisible forever.
  useEffect(() => {
    if (!isOpen) return;
    const img = imageRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setLoadedSrc(activePhoto);
    }
  }, [activePhoto, isOpen]);

  const goTo = useCallback(
    (direction: number) => {
      if (total < 2 || index < 0) return;
      const nextIndex = (index + direction + total) % total;
      onSelect(photos[nextIndex]);
    },
    [index, onSelect, photos, total]
  );

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        goTo(1);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        goTo(-1);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [goTo, isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const activeThumb = thumbsRef.current?.querySelector<HTMLElement>('.is-active');
    activeThumb?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }, [activePhoto, isOpen]);

  if (!isOpen) return null;

  const paddedIndex = String(index + 1).padStart(2, '0');
  const paddedTotal = String(total).padStart(2, '0');
  const isLoaded = loadedSrc !== null && loadedSrc === activePhoto;
  const hasFailed = failedSrc !== null && failedSrc === activePhoto;

  return (
    <div
      className="lightbox"
      role="dialog"
      aria-modal="true"
      aria-label="Khoảnh khắc Giáng sinh"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="lightbox__panel" onClick={(event) => event.stopPropagation()}>
        <div className="lightbox__topbar">
          <div className="lightbox__title">
            <strong>Khoảnh khắc Giáng sinh</strong>
            <span>Album kỷ niệm</span>
          </div>
          <div className="lightbox__count">
            {paddedIndex} / {paddedTotal}
          </div>
        </div>

        <div className="lightbox__stage">
          {total > 1 && (
            <button
              type="button"
              className="lightbox__nav lightbox__nav--prev"
              onClick={() => goTo(-1)}
              aria-label="Ảnh trước"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 5l-7 7 7 7" />
              </svg>
            </button>
          )}

          <div className="lightbox__frame">
            <div
              className={`lightbox__image-wrap ${zoomed ? 'is-zoomed' : ''}`}
              onClick={() => setZoomed((current) => !current)}
              title={zoomed ? 'Thu nhỏ ảnh' : 'Phóng to ảnh'}
            >
              {hasFailed ? (
                <div className="lightbox__error" role="status">
                  Không thể hiển thị ảnh này
                </div>
              ) : (
                <img
                  key={activePhoto}
                  ref={imageRef}
                  className={`lightbox__image ${isLoaded ? 'is-loaded' : ''}`}
                  src={activePhoto ?? undefined}
                  alt={`Khoảnh khắc Giáng sinh ${index + 1}`}
                  onLoad={() => {
                    if (activePhoto) setLoadedSrc(activePhoto);
                  }}
                  onError={() => {
                    if (activePhoto) setFailedSrc(activePhoto);
                  }}
                  draggable={false}
                />
              )}
            </div>
            <div className="lightbox__caption">Khoảnh khắc hạnh phúc</div>
          </div>

          {total > 1 && (
            <button
              type="button"
              className="lightbox__nav lightbox__nav--next"
              onClick={() => goTo(1)}
              aria-label="Ảnh tiếp theo"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 5l7 7-7 7" />
              </svg>
            </button>
          )}

          <button type="button" className="lightbox__close" onClick={onClose} aria-label="Đóng ảnh">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {total > 1 && (
          <div className="lightbox__thumbs" ref={thumbsRef}>
            {photos.map((photo, photoIndex) => (
              <button
                key={photo}
                type="button"
                className={`lightbox__thumb ${photoIndex === index ? 'is-active' : ''}`}
                onClick={() => onSelect(photo)}
                aria-label={`Xem ảnh ${photoIndex + 1}`}
              >
                <img src={photo} alt="" loading="lazy" draggable={false} />
              </button>
            ))}
          </div>
        )}

        <div className="lightbox__hint">← → chuyển ảnh · chạm ảnh để phóng to · Esc để đóng</div>
      </div>
    </div>
  );
};
