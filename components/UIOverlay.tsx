import React, { useState } from 'react';

interface UIOverlayProps {
  mode: unknown;
  onToggle: () => void;
  onPhotosUpload: (photos: string[]) => void;
  hasPhotos: boolean;
  uploadedPhotos: string[];
  isSharedView: boolean;
  isFireworksActive?: boolean;
}

export const UIOverlay: React.FC<UIOverlayProps> = ({ isFireworksActive = false }) => {
  const [isInstructionsOpen, setIsInstructionsOpen] = useState(false);

  return (
    <div className="absolute top-0 left-0 w-full h-full pointer-events-none z-10">

      {/* Header */}
      <header className="absolute top-8 left-1/2 transform -translate-x-1/2 flex flex-col items-center">
        <h1 className="text-3xl md:text-4xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#D4AF37] via-[#F5E6BF] to-[#D4AF37] font-serif drop-shadow-lg tracking-wider text-center whitespace-nowrap transition-all duration-500">
          {isFireworksActive ? 'Frohes neues Jahr, Bông!' : 'Frohe Weihnachten, Bông!'}
        </h1>
      </header>

      {/* Right Bottom Action Area - Hidden */}
      {/* Upload and share functionality disabled - photos are loaded from /public/photos directory */}

      {/* Instructions - Collapsible */}
      <div className="absolute bottom-8 left-8 pointer-events-auto">
        {/* Toggle Button */}
        <button
          onClick={() => setIsInstructionsOpen(!isInstructionsOpen)}
          className="group flex items-center gap-2 px-4 py-3 border-2 border-[#D4AF37] bg-black/70 backdrop-blur-md hover:bg-[#D4AF37]/20 transition-all duration-300 hover:shadow-[0_0_20px_#D4AF37]"
          aria-label="Tương tác bằng webcam"
        >
          <span className="text-2xl">💡</span>
          <span className="font-serif text-sm text-[#D4AF37] group-hover:text-white transition-colors">
            Hướng dẫn
          </span>
          <span className={`text-[#D4AF37] group-hover:text-white transition-all duration-300 ${isInstructionsOpen ? 'rotate-180' : ''}`}>
            ▼
          </span>
        </button>

        {/* Instructions Panel */}
        <div className={`mt-2 max-w-md bg-black/80 backdrop-blur-md border-2 border-[#D4AF37]/50 overflow-hidden transition-all duration-300 ${isInstructionsOpen ? 'max-h-96 opacity-100 p-4' : 'max-h-0 opacity-0 p-0 border-0'}`}>
          <h2 className="text-base font-serif text-[#D4AF37] mb-2 tracking-wide">Hướng dẫn tương tác webcam</h2>
          <div className="space-y-1.5 text-[#F5E6BF] font-serif text-xs leading-relaxed">
            <p className="flex items-start gap-2">
              <span className="text-[#D4AF37] shrink-0 text-sm">✦</span>
              <span>Nhận diện theo bàn tay của bạn, đưa một bàn tay vào trước webcam di chuyển lên xuống trái phải để di chuyển tương ứng</span>
            </p>
            <p className="flex items-start gap-2">
              <span className="text-[#D4AF37] shrink-0 text-sm">✦</span>
              <span>Mở tay hoặc nắm lại để chuyển chế độ: cây thông - hộp quà </span>
            </p>
            <p className="flex items-start gap-2">
              <span className="text-[#D4AF37] shrink-0 text-sm">✦</span>
              <span>Chế độ quà: đưa cả hai bàn tay trước webcam để xem ảnh gần nhất, lúc này một tay có thể di chuyển trái phải để next ảnh tiếp theo</span>
            </p>
          </div>

          <h2 className="text-base font-serif text-[#D4AF37] mb-2 mt-4 tracking-wide">Hướng dẫn thao tác xem pháo hoa</h2>
          <div className="space-y-1.5 text-[#F5E6BF] font-serif text-xs leading-relaxed">
            <p className="flex items-start gap-2">
              <span className="text-[#D4AF37] shrink-0 text-sm">✦</span>
              <span>Xem pháo hoa, nên tắt webcam để không bị nhạy hiệu ứng</span>
            </p>
            <p className="flex items-start gap-2">
              <span className="text-[#D4AF37] shrink-0 text-sm">✦</span>
              <span>Nên thu nhỏ cây thông để có không gian rộng hơn</span>
            </p>
            <p className="flex items-start gap-2">
              <span className="text-[#D4AF37] shrink-0 text-sm">✦</span>
              <span>Nhấn nút bắn pháo hoa ở góc phải dưới màn hình để xem. Khi pháo hoa bắn lên, có thể dùng chuột di chuyển cây thông lên xuống để có các góc nhìn pháo hoa từ cao ấn tượng</span>
            </p>
          </div>
        </div>

      </div>

      {/* Decorative Corners */}
      <div className="absolute top-8 left-8 w-16 h-16 border-t-2 border-l-2 border-[#D4AF37] opacity-50"></div>
      <div className="absolute top-8 right-8 w-16 h-16 border-t-2 border-r-2 border-[#D4AF37] opacity-50"></div>
      <div className="absolute bottom-8 right-8 w-16 h-16 border-b-2 border-r-2 border-[#D4AF37] opacity-50"></div>
    </div>
  );
};