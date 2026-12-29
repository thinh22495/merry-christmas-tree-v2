import React from 'react';

interface PhotoStripProps {
  photos: string[];
  hidden?: boolean;
  onSelect: (photoUrl: string) => void;
}

const TILTS = [-3, 2.2, -1.6, 3, -2.2, 1.5, -2.6, 2.4];

export const PhotoStrip: React.FC<PhotoStripProps> = ({ photos, hidden = false, onSelect }) => {
  if (photos.length === 0) return null;

  const visiblePhotos = photos.slice(0, 8);
  const remaining = photos.length - visiblePhotos.length;

  return (
    <aside className={`photo-strip ${hidden ? 'is-hidden' : ''}`} aria-label="Album kỷ niệm">
      <div className="photo-strip__label">
        <div className="photo-strip__title">
          <span>✦</span>
          Album kỷ niệm
        </div>
        <div className="photo-strip__meta">{photos.length} khoảnh khắc · chạm để mở</div>
      </div>

      <div className="photo-strip__rail">
        {visiblePhotos.map((photo, index) => (
          <button
            key={photo}
            type="button"
            className="photo-strip__thumb"
            style={{ ['--tilt' as string]: `${TILTS[index % TILTS.length]}deg` }}
            onClick={() => onSelect(photo)}
            aria-label={`Mở ảnh kỷ niệm ${index + 1}`}
          >
            <img src={photo} alt="" loading="lazy" draggable={false} />
          </button>
        ))}

        {remaining > 0 && (
          <button
            type="button"
            className="photo-strip__more"
            onClick={() => onSelect(photos[visiblePhotos.length])}
            aria-label={`Xem thêm ${remaining} ảnh`}
          >
            +{remaining} ảnh
          </button>
        )}
      </div>
    </aside>
  );
};
