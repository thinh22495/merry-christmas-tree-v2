import React, { useCallback, useEffect, useState, Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { Loader } from '@react-three/drei';
import { Experience } from './components/Experience';
import { UIOverlay } from './components/UIOverlay';
import { GestureController } from './components/GestureController';
import { FireworksButton } from './components/FireworksButton';
import { BackgroundMusic } from './components/BackgroundMusic';
import { ZoomControls } from './components/ZoomControls';
import { LettersOverlay } from './components/LettersOverlay';
import { GiftBox } from './components/GiftBox';
import { WinterBackdrop } from './components/WinterBackdrop';
import { PhotoStrip } from './components/PhotoStrip';
import { PhotoLightbox } from './components/PhotoLightbox';
import { TreeMode } from './types';

// Error boundary so a missing 3D resource never leaves the page blank.
class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean }> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: any, errorInfo: any) {
    console.error('Error loading 3D scene:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#071021]/90 p-8 text-center font-serif text-[#ffe3b0] backdrop-blur-md">
          <div className="max-w-md rounded-3xl border border-[#ffe3b0]/25 bg-[#0a1428]/70 p-8">
            <h2 className="mb-2 text-2xl">Không thể tải khung cảnh 3D</h2>
            <p className="mb-5 text-sm leading-relaxed text-[#ffe3b0]/70">
              Một tài nguyên hình ảnh có thể chưa được tải. Hãy kiểm tra bảng điều khiển và thử lại.
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false })}
              className="rounded-full border border-[#ffe3b0]/50 px-5 py-2 text-sm text-[#ffe3b0] transition-colors hover:bg-[#ffe3b0] hover:text-[#2a1807]"
            >
              Thử lại
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default function App() {
  const [mode, setMode] = useState<TreeMode>(TreeMode.FORMED);
  const [handPosition, setHandPosition] = useState<{ x: number; y: number; detected: boolean }>({
    x: 0.5,
    y: 0.5,
    detected: false,
  });
  const [uploadedPhotos, setUploadedPhotos] = useState<string[]>([]);
  const [isLoadingShare, setIsLoadingShare] = useState(false);
  const [twoHandsDetected, setTwoHandsDetected] = useState(false);
  const [closestPhoto, setClosestPhoto] = useState<string | null>(null);
  const [manualPhoto, setManualPhoto] = useState<string | null>(null);
  const [zoomLevel, setZoomLevel] = useState(27);
  const [isFireworksActive, setIsFireworksActive] = useState(false);
  const [lockMode, setLockMode] = useState(false);
  const [isGiftBoxOpen, setIsGiftBoxOpen] = useState(false);

  // Load the memory album from /public/photos (photo1.jpg … photo16.jpg, with extension fallbacks).
  useEffect(() => {
    let cancelled = false;

    const loadPhotosFromDirectory = async () => {
      setIsLoadingShare(true);
      try {
        const maxPhotos = 16;
        const extensions = ['jpg', 'jpeg', 'png', 'JPG', 'JPEG', 'PNG'];

        const candidates = await Promise.all(
          Array.from({ length: maxPhotos }, async (_, index) => {
            const photoNumber = index + 1;
            for (const ext of extensions) {
              const photoPath = `/photos/photo${photoNumber}.${ext}`;
              try {
                const response = await fetch(photoPath, { method: 'HEAD' });
                if (response.ok) return photoPath;
              } catch {
                // Try the next extension.
              }
            }
            return null;
          })
        );

        const photoUrls = candidates.filter((url): url is string => Boolean(url));
        if (!cancelled) {
          if (photoUrls.length > 0) {
            console.log(`Loaded ${photoUrls.length} photos from directory`);
          } else {
            console.log('No photos found in /photos directory');
          }
          setUploadedPhotos(photoUrls);
        }
      } catch (error) {
        console.error('Error loading photos from directory:', error);
      } finally {
        if (!cancelled) setIsLoadingShare(false);
      }
    };

    loadPhotosFromDirectory();
    return () => {
      cancelled = true;
    };
  }, []);

  const toggleMode = useCallback(() => {
    setMode((prev) => (prev === TreeMode.FORMED ? TreeMode.CHAOS : TreeMode.FORMED));
  }, []);

  const handleHandPosition = useCallback((x: number, y: number, detected: boolean) => {
    setHandPosition({ x, y, detected });
  }, []);

  const handleTwoHandsDetected = useCallback((detected: boolean) => {
    setTwoHandsDetected(detected);
  }, []);

  const handleClosestPhotoChange = useCallback((photoUrl: string | null) => {
    setClosestPhoto(photoUrl);
  }, []);

  const handlePhotoSelect = useCallback((photoUrl: string) => {
    setManualPhoto(photoUrl);
  }, []);

  const handlePhotosUpload = useCallback((photos: string[]) => {
    setUploadedPhotos(photos);
  }, []);

  const handleFireworksActiveChange = useCallback((isActive: boolean) => {
    setIsFireworksActive(isActive);
    setLockMode(isActive);
  }, []);

  const handleZoomChange = useCallback((level: number) => {
    setZoomLevel(level);
  }, []);

  const handleGiftBoxToggle = useCallback((isOpen: boolean) => {
    setIsGiftBoxOpen(isOpen);
  }, []);

  const handleClosePhoto = useCallback(() => {
    setManualPhoto(null);
    setClosestPhoto(null);
  }, []);

  const handleOpenAlbum = useCallback(() => {
    if (uploadedPhotos.length > 0) setManualPhoto(uploadedPhotos[0]);
  }, [uploadedPhotos]);

  const activePhoto = manualPhoto ?? closestPhoto;

  // Cap the render resolution: the painterly scene still reads crisp, with far fewer pixels to shade.
  const canvasDpr = React.useMemo<[number, number]>(() => {
    if (typeof window === 'undefined') return [1, 1.5];
    return window.matchMedia('(max-width: 700px)').matches ? [1, 1.2] : [1, 1.5];
  }, []);

  return (
    <div className="app-shell">
      {/* Hand-painted winter night backdrop (CSS + SVG, no external asset needed) */}
      <WinterBackdrop />

      {/* Interactive 3D scene — transparent so the winter painting glows through */}
      <div className="scene-layer">
        <ErrorBoundary>
          <Canvas
            dpr={canvasDpr}
            camera={{ position: [0, 9, 24], fov: 42, near: 0.1, far: 150 }}
            gl={{ antialias: false, alpha: true, stencil: false, depth: true, powerPreference: 'high-performance' }}
            shadows="percentage"
          >
            <Suspense fallback={null}>
              <Experience
                mode={mode}
                handPosition={handPosition}
                uploadedPhotos={uploadedPhotos}
                twoHandsDetected={twoHandsDetected}
                onClosestPhotoChange={handleClosestPhotoChange}
                onPhotoSelect={handlePhotoSelect}
                zoomLevel={zoomLevel}
              />
            </Suspense>
          </Canvas>
        </ErrorBoundary>
      </div>

      <Loader
        containerStyles={{ background: 'rgba(5, 9, 22, 0.78)' }}
        innerStyles={{ width: '260px', height: '4px', background: 'rgba(255, 227, 173, 0.16)', borderRadius: '999px' }}
        barStyles={{ background: 'linear-gradient(90deg, #f3c273, #ffe7b3)', height: '4px', borderRadius: '999px' }}
        dataStyles={{ color: '#ffe3b0', fontFamily: 'Noto Serif' }}
      />

      <UIOverlay
        mode={mode}
        onToggle={toggleMode}
        onPhotosUpload={handlePhotosUpload}
        hasPhotos={uploadedPhotos.length > 0}
        uploadedPhotos={uploadedPhotos}
        isSharedView={false}
        isFireworksActive={isFireworksActive}
        isLocked={lockMode}
      />

      {isLoadingShare && (
        <div className="album-loading">
          <span className="album-loading__spinner" />
          <span>Đang tải album ảnh...</span>
        </div>
      )}

      {/* Gesture control (optional webcam) */}
      <GestureController
        currentMode={mode}
        onModeChange={setMode}
        onHandPosition={handleHandPosition}
        onTwoHandsDetected={handleTwoHandsDetected}
        lockMode={lockMode}
      />

      {/* Zoom controls */}
      <ZoomControls zoomLevel={zoomLevel} onZoomChange={handleZoomChange} />

      {/* Fireworks button — only shown in FORMED mode */}
      <FireworksButton mode={mode} durationMinutes={5} onActiveChange={handleFireworksActiveChange} />

      {/* Warm music-box carol on entry (starts after the first gesture if autoplay is blocked) */}
      <BackgroundMusic />

      {/* Gift box + letters shown while fireworks are active */}
      <GiftBox onToggle={handleGiftBoxToggle} isOpen={isGiftBoxOpen} isFireworksActive={isFireworksActive} />
      <LettersOverlay isActive={isFireworksActive} letterCount={6} isGiftBoxOpen={isGiftBoxOpen} />

      {/* Photo album strip — tap any memory to open it, or click photos on the tree */}
      <PhotoStrip photos={uploadedPhotos} hidden={isFireworksActive} onSelect={handlePhotoSelect} />

      {/* Compact album button for phones/tablets where the rail is hidden */}
      {uploadedPhotos.length > 0 && !isFireworksActive && (
        <button type="button" className="album-fab" onClick={handleOpenAlbum} aria-label="Mở album kỷ niệm">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3.5" y="5.5" width="17" height="13" rx="2.4" />
            <circle cx="8.6" cy="10.2" r="1.4" />
            <path d="M4.5 16.5l4.4-4 3.2 2.8 2.9-2.5 4.5 3.9" />
          </svg>
          Album
        </button>
      )}

      {/* Fullscreen memory lightbox (webcam two-hand gesture or manual selection) */}
      <PhotoLightbox
        photos={uploadedPhotos}
        activePhoto={activePhoto}
        onClose={handleClosePhoto}
        onSelect={handlePhotoSelect}
      />
    </div>
  );
}
