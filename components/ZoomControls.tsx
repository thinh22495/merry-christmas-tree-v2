import React from 'react';
import './ZoomControls.css';

interface ZoomControlsProps {
  zoomLevel: number;
  onZoomChange: (level: number) => void;
  minZoom?: number;
  maxZoom?: number;
}

export const ZoomControls: React.FC<ZoomControlsProps> = ({
  zoomLevel,
  onZoomChange,
  minZoom = 8,
  maxZoom = 50,
}) => {
  const handleZoomIn = () => {
    const newZoom = Math.max(minZoom, zoomLevel - 3);
    onZoomChange(newZoom);
  };

  const handleZoomOut = () => {
    const newZoom = Math.min(maxZoom, zoomLevel + 3);
    onZoomChange(newZoom);
  };

  const isZoomedIn = zoomLevel <= minZoom;
  const isZoomedOut = zoomLevel >= maxZoom;

  return (
    <div className="zoom-controls">
      <button
        type="button"
        onClick={handleZoomIn}
        className="zoom-button"
        disabled={isZoomedIn}
        title="Phóng to"
        aria-label="Phóng to"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="M10.5 7.8v5.4M7.8 10.5h5.4M15.5 15.5L20 20" />
        </svg>
      </button>

      <div className="zoom-indicator" aria-hidden="true">
        <div className="zoom-level-dots">
          {[minZoom, (minZoom + maxZoom) / 2, maxZoom].map((level, index) => (
            <div
              key={index}
              className={`zoom-dot ${Math.abs(zoomLevel - level) < 5 ? 'active' : ''}`}
            />
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={handleZoomOut}
        className="zoom-button"
        disabled={isZoomedOut}
        title="Thu nhỏ"
        aria-label="Thu nhỏ"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="M7.8 10.5h5.4M15.5 15.5L20 20" />
        </svg>
      </button>
    </div>
  );
};
