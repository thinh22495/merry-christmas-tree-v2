import React, { useState } from 'react';
import { TreeMode } from '../types';

interface UIOverlayProps {
  mode: TreeMode;
  onToggle: () => void;
  onPhotosUpload: (photos: string[]) => void;
  hasPhotos: boolean;
  uploadedPhotos: string[];
  isSharedView: boolean;
  isFireworksActive?: boolean;
  isLocked?: boolean;
}

export const UIOverlay: React.FC<UIOverlayProps> = ({
  mode,
  onToggle,
  isFireworksActive = false,
  isLocked = false,
}) => {
  const [isInstructionsOpen, setIsInstructionsOpen] = useState(false);

  const selectMode = (target: TreeMode) => {
    if (isLocked || mode === target) return;
    onToggle();
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-50">
      {/* Mode switch — mouse/touch alternative to the webcam gestures */}
      <div className="mode-dock">
        <div className="mode-switch" role="group" aria-label="Chọn chế độ hiển thị">
          <button
            type="button"
            className={`mode-switch__btn ${mode === TreeMode.FORMED ? 'is-active' : ''}`}
            onClick={() => selectMode(TreeMode.FORMED)}
            disabled={isLocked}
            aria-pressed={mode === TreeMode.FORMED}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2.5l4.2 6.4h-2.4l3.3 5.1h-2.5l3.9 5.5H5.5l3.9-5.5H6.9l3.3-5.1H7.8L12 2.5z" />
              <path d="M12 19.5v2.2" />
            </svg>
            Cây thông
          </button>
          <button
            type="button"
            className={`mode-switch__btn ${mode === TreeMode.CHAOS ? 'is-active' : ''}`}
            onClick={() => selectMode(TreeMode.CHAOS)}
            disabled={isLocked}
            aria-pressed={mode === TreeMode.CHAOS}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <rect x="4" y="10" width="16" height="10" rx="1.8" />
              <path d="M3 10h18V7.5H3V10zM12 7.5V20" />
              <path d="M12 7.5c-1.8-2-5.2-2.6-5.9-.7-.5 1.6 2.4 2 5.9.7zm0 0c1.8-2 5.2-2.6 5.9-.7.5 1.6-2.4 2-5.9.7z" />
            </svg>
            Hộp quà
          </button>
        </div>
        <div className="mode-switch__hint">
          {isLocked ? 'Đang xem pháo hoa...' : 'Hoặc dùng cử chỉ tay trước webcam'}
        </div>
      </div>

      {/* Header */}
      <header className="winter-header">
        <div className="winter-header__eyebrow">{isFireworksActive ? 'Happy New Year' : 'A Warm Winter Night'}</div>
        <h1 className="winter-header__title">
          {isFireworksActive ? 'Happy New Year, Lan!' : 'Merry Christmas, Lan!'}
        </h1>
        <p className="winter-header__subtitle">
          {isFireworksActive
            ? 'Chào năm mới an khang, rực rỡ bên những người thương'
            : 'Một mùa Giáng sinh ấm áp bên những người thương'}
        </p>
      </header>

      {/* Guide / instructions */}
      <div className="guide-dock">
        <button
          type="button"
          onClick={() => setIsInstructionsOpen((open) => !open)}
          className={`guide-toggle ${isInstructionsOpen ? 'is-open' : ''}`}
          aria-expanded={isInstructionsOpen}
          aria-label="Hướng dẫn tương tác"
        >
          <span className="guide-toggle__icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 18h6M10 21h4" />
              <path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2h5c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3z" />
              <path d="M12 7.2l.7 1.5 1.6.2-1.2 1.1.3 1.6-1.4-.8-1.4.8.3-1.6-1.2-1.1 1.6-.2L12 7.2z" fill="currentColor" stroke="none" />
            </svg>
          </span>
          <span>Hướng dẫn</span>
          <span className="guide-toggle__chevron">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 9l6 6 6-6" />
            </svg>
          </span>
        </button>

        <div className={`guide-panel ${isInstructionsOpen ? 'is-open' : ''}`} aria-hidden={!isInstructionsOpen}>
          <section className="guide-section">
            <h2 className="guide-section__title">
              <span>✦</span> Điều khiển bằng cử chỉ
            </h2>
            <ul className="guide-list">
              <li>Đưa một bàn tay trước webcam để xoay, ngắm cây thông.</li>
              <li>Mở tay để chọn <strong>Hộp quà</strong>, nắm tay để trở về cây thông.</li>
              <li>Giơ hai tay để xem ảnh gần nhất; di chuyển một tay để đổi ảnh.</li>
            </ul>
          </section>

          <section className="guide-section">
            <h2 className="guide-section__title">
              <span>✦</span> Album ảnh kỷ niệm
            </h2>
            <ul className="guide-list">
              <li>Chạm khung ảnh trên cây hoặc dải <strong>Album kỷ niệm</strong> để mở ảnh lớn.</li>
              <li>Trong ảnh lớn: dùng <kbd>←</kbd> <kbd>→</kbd> để chuyển ảnh, chạm ảnh để phóng to, <kbd>Esc</kbd> để đóng.</li>
              <li>Kéo chuột để xoay cây, cuộn để thu phóng hoặc dùng nút chuyển chế độ.</li>
            </ul>
          </section>

          <section className="guide-section">
            <h2 className="guide-section__title">
              <span>✦</span> Âm nhạc
            </h2>
            <ul className="guide-list">
              <li>Nhạc nền Giáng sinh tự phát khi vào web, hoặc sau cú chạm đầu tiên nếu bị trình duyệt chặn.</li>
              <li>Nhấn nút nốt nhạc ở góc phải dưới để bật hoặc tắt nhạc.</li>
            </ul>
          </section>

          <section className="guide-section">
            <h2 className="guide-section__title">
              <span>✦</span> Đêm giao thừa &amp; pháo hoa
            </h2>
            <ul className="guide-list">
              <li>Nhấn nút pháo hoa ở góc phải dưới để bắt đầu màn bắn pháo hoa.</li>
              <li>Cây thông thu nhỏ, webcam ẩn để bạn xem pháo hoa trọn vẹn.</li>
              <li>Chạm hộp quà giữa màn hình khi pháo hoa đang bắn để mở thư.</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
};
