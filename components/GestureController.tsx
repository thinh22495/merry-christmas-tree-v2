
import React, { useEffect, useRef, useState } from 'react';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { TreeMode } from '../types';

interface GestureControllerProps {
  onModeChange: (mode: TreeMode) => void;
  currentMode: TreeMode;
  onHandPosition?: (x: number, y: number, detected: boolean) => void;
  onTwoHandsDetected?: (detected: boolean) => void;
  lockMode?: boolean; // Prevents mode changes when true (e.g., during fireworks)
}

export const GestureController: React.FC<GestureControllerProps> = ({ onModeChange, currentMode, onHandPosition, onTwoHandsDetected, lockMode = false }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [gestureStatus, setGestureStatus] = useState<string>("Initializing...");
  const [handPos, setHandPos] = useState<{ x: number; y: number } | null>(null);
  // On phones the preview starts as a compact pill so the greeting stays readable.
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(max-width: 700px)').matches;
  });
  const lastModeRef = useRef<TreeMode>(currentMode);
  const lockModeRef = useRef(lockMode);
  const twoHandsActiveRef = useRef(false);
  const twoHandsLostFramesRef = useRef(0);
  
  // Debounce logic refs
  const openFrames = useRef(0);
  const closedFrames = useRef(0);
  const CONFIDENCE_THRESHOLD = 5; // Number of consecutive frames to confirm gesture
  const TWO_HANDS_RELEASE_FRAMES = 6; // Grace period so a one-frame miss never closes the photo

  useEffect(() => {
    let handLandmarker: HandLandmarker | null = null;
    let animationFrameId: number;

    const setupMediaPipe = async () => {
      try {
        // Use jsDelivr CDN (accessible in China)
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm"
        );

        // Use local model file to avoid loading from Google Storage (blocked in China)
        // Model file should be downloaded using: npm run download-model or download-model.bat/.sh
        handLandmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: `/models/hand_landmarker.task`,
            delegate: "GPU"
          },
          runningMode: "VIDEO",
          numHands: 2
        });

        startWebcam();
      } catch (error) {
        console.error("Error initializing MediaPipe:", error);
        console.warn("Gesture control is unavailable. The app will still work without it.");
        setGestureStatus("Gesture control unavailable");
        // Don't block the app if gesture control fails
      }
    };

    const startWebcam = async () => {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { width: 320, height: 240, facingMode: "user" }
          });
          
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.addEventListener("loadeddata", predictWebcam);
            setIsLoaded(true);
            setGestureStatus("Waiting for hand...");
          }
        } catch (err) {
          console.error("Error accessing webcam:", err);
          setGestureStatus("Permission Denied");
        }
      }
    };

    // Draw a single hand without clearing canvas
    const drawSingleHandSkeleton = (landmarks: any[], ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement) => {
      // Hand connections (MediaPipe hand model)
      const connections = [
        // Thumb
        [0, 1], [1, 2], [2, 3], [3, 4],
        // Index finger
        [0, 5], [5, 6], [6, 7], [7, 8],
        // Middle finger
        [0, 9], [9, 10], [10, 11], [11, 12],
        // Ring finger
        [0, 13], [13, 14], [14, 15], [15, 16],
        // Pinky
        [0, 17], [17, 18], [18, 19], [19, 20],
        // Palm
        [5, 9], [9, 13], [13, 17]
      ];

      // Draw connections (lines)
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#D4AF37'; // Gold color
      connections.forEach(([start, end]) => {
        const startPoint = landmarks[start];
        const endPoint = landmarks[end];
        
        ctx.beginPath();
        ctx.moveTo(startPoint.x * canvas.width, startPoint.y * canvas.height);
        ctx.lineTo(endPoint.x * canvas.width, endPoint.y * canvas.height);
        ctx.stroke();
      });

      // Draw landmarks (points)
      landmarks.forEach((landmark, index) => {
        const x = landmark.x * canvas.width;
        const y = landmark.y * canvas.height;
        
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, 2 * Math.PI);
        
        // Use green for all points
        ctx.fillStyle = '#228B22'; // Forest green color
        ctx.fill();
        
        // Add outline
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 0.5;
        ctx.stroke();
      });
    };

    // Draw all detected hands
    const drawAllHands = (allLandmarks: any[][]) => {
      if (!canvasRef.current || !videoRef.current) return;
      
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Set canvas size to match video
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;

      // Clear canvas once
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Draw each hand
      allLandmarks.forEach(landmarks => {
        drawSingleHandSkeleton(landmarks, ctx, canvas);
      });
    };

    // Report the two-hand photo state with release hysteresis: a brief detection drop should
    // keep the lightbox open instead of flickering it closed and open every few frames.
    const updateTwoHands = (handCount: number) => {
      if (handCount >= 2) {
        twoHandsLostFramesRef.current = 0;
        if (!twoHandsActiveRef.current) {
          twoHandsActiveRef.current = true;
          onTwoHandsDetected?.(true);
        }
      } else if (twoHandsActiveRef.current) {
        twoHandsLostFramesRef.current += 1;
        if (twoHandsLostFramesRef.current > TWO_HANDS_RELEASE_FRAMES) {
          twoHandsActiveRef.current = false;
          twoHandsLostFramesRef.current = 0;
          onTwoHandsDetected?.(false);
        }
      }
    };

    const predictWebcam = () => {
      if (!handLandmarker || !videoRef.current) return;

      const startTimeMs = performance.now();
      if (videoRef.current.videoWidth > 0) { // Ensure video is ready
        const result = handLandmarker.detectForVideo(videoRef.current, startTimeMs);

        if (result.landmarks && result.landmarks.length > 0) {
          updateTwoHands(result.landmarks.length);

          // Draw all detected hands at once
          drawAllHands(result.landmarks);
          
          // Use first hand for gesture detection. While two hands are held up to browse photos,
          // keep feeding the camera position but do not let the open palms switch tree modes.
          const landmarks = result.landmarks[0];
          detectGesture(landmarks, !twoHandsActiveRef.current);
        } else {
            setGestureStatus("No hand detected");
            setHandPos(null); // Clear hand position when no hand detected
            if (onHandPosition) {
              onHandPosition(0.5, 0.5, false); // No hand detected
            }
            updateTwoHands(0);
            // Clear canvas when no hand detected
            if (canvasRef.current) {
              const ctx = canvasRef.current.getContext('2d');
              if (ctx) {
                ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
              }
            }
            // Reset counters if hand is lost? 
            // Better to keep them to prevent flickering if hand blips out for 1 frame
            openFrames.current = Math.max(0, openFrames.current - 1);
            closedFrames.current = Math.max(0, closedFrames.current - 1);
        }
      }

      animationFrameId = requestAnimationFrame(predictWebcam);
    };

    const detectGesture = (landmarks: any[], allowModeChange: boolean) => {
      // 0 is Wrist
      // Tips: 8 (Index), 12 (Middle), 16 (Ring), 20 (Pinky)
      // Bases (MCP): 5, 9, 13, 17
      
      const wrist = landmarks[0];
      
      // Calculate palm center (average of wrist and finger bases)
      // Finger bases (MCP joints): 5, 9, 13, 17
      const palmCenterX = (landmarks[0].x + landmarks[5].x + landmarks[9].x + landmarks[13].x + landmarks[17].x) / 5;
      const palmCenterY = (landmarks[0].y + landmarks[5].y + landmarks[9].y + landmarks[13].y + landmarks[17].y) / 5;
      
      // Send hand position for camera control
      // Normalize coordinates: x and y are in [0, 1], center at (0.5, 0.5)
      setHandPos({ x: palmCenterX, y: palmCenterY });
      if (onHandPosition) {
        onHandPosition(palmCenterX, palmCenterY, true);
      }

      if (!allowModeChange) {
        openFrames.current = 0;
        closedFrames.current = 0;
        setGestureStatus("Detected: TWO HANDS");
        return;
      }
      
      const fingerTips = [8, 12, 16, 20];
      const fingerBases = [5, 9, 13, 17];
      
      let extendedFingers = 0;

      for (let i = 0; i < 4; i++) {
        const tip = landmarks[fingerTips[i]];
        const base = landmarks[fingerBases[i]];
        
        // Calculate distance from wrist to tip vs wrist to base
        const distTip = Math.hypot(tip.x - wrist.x, tip.y - wrist.y);
        const distBase = Math.hypot(base.x - wrist.x, base.y - wrist.y);
        
        // Heuristic: If tip is significantly further from wrist than base, it's extended
        if (distTip > distBase * 1.5) { // 1.5 multiplier is a safe heuristic for extension
          extendedFingers++;
        }
      }
      
      // Thumb check (Tip 4 vs Base 2)
      const thumbTip = landmarks[4];
      const thumbBase = landmarks[2];
      const distThumbTip = Math.hypot(thumbTip.x - wrist.x, thumbTip.y - wrist.y);
      const distThumbBase = Math.hypot(thumbBase.x - wrist.x, thumbBase.y - wrist.y);
      if (distThumbTip > distThumbBase * 1.2) extendedFingers++;

      // DECISION
      if (extendedFingers >= 4) {
        // OPEN HAND -> UNLEASH (CHAOS)
        openFrames.current++;
        closedFrames.current = 0;
        
        setGestureStatus("Detected: OPEN (Unleash)");

        if (openFrames.current > CONFIDENCE_THRESHOLD) {
            if (lastModeRef.current !== TreeMode.CHAOS && !lockModeRef.current) {
                lastModeRef.current = TreeMode.CHAOS;
                onModeChange(TreeMode.CHAOS);
            }
        }

      } else if (extendedFingers <= 1) {
        // CLOSED FIST -> RESTORE (FORMED)
        closedFrames.current++;
        openFrames.current = 0;
        
        setGestureStatus("Detected: CLOSED (Restore)");

        if (closedFrames.current > CONFIDENCE_THRESHOLD) {
            if (lastModeRef.current !== TreeMode.FORMED && !lockModeRef.current) {
                lastModeRef.current = TreeMode.FORMED;
                onModeChange(TreeMode.FORMED);
            }
        }
      } else {
        // Ambiguous
        setGestureStatus("Detected: ...");
        openFrames.current = 0;
        closedFrames.current = 0;
      }
    };

    setupMediaPipe();

    return () => {
      cancelAnimationFrame(animationFrameId);
      twoHandsActiveRef.current = false;
      twoHandsLostFramesRef.current = 0;
      if (handLandmarker) handLandmarker.close();
    };
  }, [onModeChange]);

  // Sync refs with prop updates to prevent overriding in closure
  useEffect(() => {
    lastModeRef.current = currentMode;
  }, [currentMode]);

  useEffect(() => {
    lockModeRef.current = lockMode;
  }, [lockMode]);

  const statusLabel = (() => {
    switch (gestureStatus) {
      case 'Initializing...':
        return 'Đang khởi động camera...';
      case 'Waiting for hand...':
        return 'Đưa tay trước camera';
      case 'No hand detected':
        return 'Chưa thấy bàn tay';
      case 'Detected: OPEN (Unleash)':
        return 'Bàn tay mở • Hộp quà';
      case 'Detected: CLOSED (Restore)':
        return 'Nắm tay • Cây thông';
      case 'Detected: ...':
        return 'Đang nhận diện...';
      case 'Detected: TWO HANDS':
        return 'Hai tay • Xem ảnh';
      case 'Gesture control unavailable':
        return 'Cử chỉ không khả dụng';
      case 'Permission Denied':
        return 'Chưa cấp quyền camera';
      default:
        return gestureStatus;
    }
  })();

  return (
    <div className="camera-dock">
      <div className={`camera-card ${isCollapsed ? 'is-collapsed' : ''} ${isLoaded ? 'is-live' : ''}`}>
        <div className="camera-card__viewport">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="camera-card__video"
            style={{ opacity: isLoaded ? 1 : 0 }}
          />

          {!isLoaded && (
            <div className="camera-card__skeleton">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 8.5A2.5 2.5 0 0 1 5.5 6h2L9 4h6l1.5 2h2A2.5 2.5 0 0 1 21 8.5v8A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5v-8z" />
                <circle cx="12" cy="12.3" r="3.4" />
                <path d="M4 4l16 16" />
              </svg>
              <span>{statusLabel}</span>
            </div>
          )}

          <canvas ref={canvasRef} className="camera-card__canvas" />

          {isLoaded && handPos && (
            <div
              className="camera-card__marker"
              style={{
                left: `${(1 - handPos.x) * 100}%`,
                top: `${handPos.y * 100}%`,
              }}
            />
          )}

          {isLoaded && (
            <div className="camera-card__badge">
              <span className="camera-card__dot" />
              <span>{statusLabel}</span>
            </div>
          )}
        </div>

        <div className="camera-card__footer">
          <span className="camera-card__label">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h11A2.5 2.5 0 0 1 20 8.5v7A2.5 2.5 0 0 1 17.5 18h-11A2.5 2.5 0 0 1 4 15.5v-7z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            Cử chỉ
          </span>
          <button
            type="button"
            className="camera-card__toggle"
            onClick={() => setIsCollapsed((collapsed) => !collapsed)}
            aria-label={isCollapsed ? 'Hiện webcam' : 'Ẩn webcam'}
          >
            {isCollapsed ? 'Hiện' : 'Ẩn'}
          </button>
        </div>
      </div>
    </div>
  );
};
