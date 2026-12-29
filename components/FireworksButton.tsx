import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { TreeMode } from '../types';
import './FireworksButton.css';

interface Rocket {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  colorIndex: number;
  accentIndex: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  colorIndex: number;
  drag: number;
  gravity: number;
  twinkle: number;
  twinkleSpeed: number;
}

interface Flash {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  size: number;
  colorIndex: number;
}

/** Festive jewel palette tuned for the warm winter night. */
const FIREWORK_COLORS = [
  '#ff5f52',
  '#ff9147',
  '#ffd25e',
  '#ffe9ad',
  '#8bf08a',
  '#55e3d1',
  '#63ccff',
  '#7b90ff',
  '#b784ff',
  '#ff74c6',
  '#ff9db6',
  '#ffffff',
];

const WHITE_INDEX = FIREWORK_COLORS.length - 1;
const SPRITE_SIZE = 64;
const ROCKET_GRAVITY = 470;
const BURST_INTERVAL = 0.62;
/** Hard cap so a long show never snowballs into thousands of sprites on slower devices. */
const MAX_PARTICLES = 1400;

const clamp01 = (value: number) => (value < 0 ? 0 : value > 1 ? 1 : value);

const withAlpha = (hex: string, alpha: number) => {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

/**
 * Pre-render one soft glow sprite per colour. Drawing these with drawImage + additive blending
 * is dramatically faster than per-particle arcs with canvas shadowBlur, which used to stall
 * the main thread while the 3D tree was also rendering.
 */
const makeSprite = (color: string) => {
  const canvas = document.createElement('canvas');
  canvas.width = SPRITE_SIZE;
  canvas.height = SPRITE_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const c = SPRITE_SIZE / 2;
  const gradient = ctx.createRadialGradient(c, c, 0, c, c, c);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
  gradient.addColorStop(0.16, withAlpha(color, 0.95));
  gradient.addColorStop(0.4, withAlpha(color, 0.5));
  gradient.addColorStop(0.72, withAlpha(color, 0.14));
  gradient.addColorStop(1, withAlpha(color, 0));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
  return canvas;
};

interface FireworksButtonProps {
  mode: TreeMode;
  durationMinutes?: number; // Thời gian bắn pháo hoa tính theo phút
  onActiveChange?: (isActive: boolean) => void; // Callback khi trạng thái thay đổi
}

export const FireworksButton: React.FC<FireworksButtonProps> = ({
  mode,
  durationMinutes = 2, // Mặc định 2 phút
  onActiveChange
}) => {
  const [isActive, setIsActive] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState(0); // Thời gian còn lại (giây)
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rocketsRef = useRef<Rocket[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const flashesRef = useRef<Flash[]>([]);
  const pendingLaunchesRef = useRef<number[]>([]);
  const activeRef = useRef(false);
  const rafRef = useRef<number | undefined>(undefined);
  const lastFrameRef = useRef(0);
  const burstClockRef = useRef(0);
  const countdownRef = useRef<number | undefined>(undefined);
  const remainingRef = useRef(0);
  const sizeRef = useRef({ w: 1440, h: 900 });

  const sprites = useMemo(() => FIREWORK_COLORS.map(makeSprite), []);

  const spawnRocket = useCallback(() => {
    const { w, h } = sizeRef.current;
    const rise = h * (0.46 + Math.random() * 0.28);
    const vy = -Math.sqrt(2 * ROCKET_GRAVITY * rise);
    const x = w * (0.12 + Math.random() * 0.76);
    const main = Math.floor(Math.random() * (FIREWORK_COLORS.length - 1));
    let accent = Math.floor(Math.random() * (FIREWORK_COLORS.length - 1));
    if (accent === main) accent = (accent + 3) % (FIREWORK_COLORS.length - 1);

    rocketsRef.current.push({
      x,
      y: h + 12,
      prevX: x,
      prevY: h + 12,
      vx: (Math.random() - 0.5) * 90,
      vy,
      colorIndex: main,
      accentIndex: accent,
    });
  }, []);

  const explodeAt = useCallback((rocket: Rocket) => {
    const { w, h } = sizeRef.current;
    const burstSpeed = Math.min(w, h) * (0.52 + Math.random() * 0.16);
    const particles = particlesRef.current;
    const room = MAX_PARTICLES - particles.length;
    if (room <= 0) return;

    // Main two-tone peony ring.
    const ringCount = Math.min(room, 72 + Math.floor(Math.random() * 18));
    for (let i = 0; i < ringCount; i++) {
      const angle = (i / ringCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
      const speed = burstSpeed * (0.78 + Math.random() * 0.22);
      const life = 1.15 + Math.random() * 0.8;
      particles.push({
        x: rocket.x,
        y: rocket.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life,
        maxLife: life,
        size: 2.3 + Math.random() * 1.9,
        colorIndex: i % 3 === 0 ? rocket.accentIndex : rocket.colorIndex,
        drag: 2.1 + Math.random() * 0.5,
        gravity: 105 + Math.random() * 25,
        twinkle: Math.random() * 6.283,
        twinkleSpeed: 9 + Math.random() * 8,
      });
    }

    // Slow inner glitter in the complementary colour and white.
    const sparkleCount = Math.min(MAX_PARTICLES - particles.length, 26);
    for (let i = 0; i < sparkleCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = burstSpeed * (0.18 + Math.random() * 0.5);
      const life = 0.75 + Math.random() * 0.75;
      particles.push({
        x: rocket.x,
        y: rocket.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life,
        maxLife: life,
        size: 1.4 + Math.random() * 1.3,
        colorIndex: Math.random() < 0.55 ? WHITE_INDEX : rocket.accentIndex,
        drag: 2.8 + Math.random() * 0.6,
        gravity: 125 + Math.random() * 25,
        twinkle: Math.random() * 6.283,
        twinkleSpeed: 16 + Math.random() * 12,
      });
    }

    flashesRef.current.push({
      x: rocket.x,
      y: rocket.y,
      life: 0.24,
      maxLife: 0.24,
      size: burstSpeed * 0.85,
      colorIndex: rocket.colorIndex,
    });
  }, []);

  const queueBurst = useCallback(() => {
    const count = 1 + Math.floor(Math.random() * 3); // 1-3 pháo hoa mỗi đợt
    for (let i = 0; i < count; i++) {
      pendingLaunchesRef.current.push(i * 0.11);
    }
  }, []);

  const animate = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) {
      rafRef.current = undefined;
      return;
    }

    const now = performance.now();
    const last = lastFrameRef.current || now;
    lastFrameRef.current = now;
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    const { w, h } = sizeRef.current;

    // 1. Launch scheduling (all timing is delta-based, so low-refresh screens stay in step).
    if (activeRef.current) {
      burstClockRef.current += dt;
      if (burstClockRef.current >= BURST_INTERVAL) {
        burstClockRef.current = 0;
        queueBurst();
      }
    }
    const pending = pendingLaunchesRef.current;
    for (let i = pending.length - 1; i >= 0; i--) {
      pending[i] -= dt;
      if (pending[i] <= 0) {
        pending.splice(i, 1);
        spawnRocket();
      }
    }

    // 2. Rockets climb and burst near their apex.
    const rockets = rocketsRef.current;
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.prevX = r.x;
      r.prevY = r.y;
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.vy += ROCKET_GRAVITY * dt;
      if (r.vy >= -70 || r.y <= h * 0.12) {
        explodeAt(r);
        rockets[i] = rockets[rockets.length - 1];
        rockets.pop();
      }
    }

    // 3. Update particles in place (swap-remove keeps the hot loop allocation-free).
    const particles = particlesRef.current;
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles[i] = particles[particles.length - 1];
        particles.pop();
        continue;
      }
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp;
      p.vy = p.vy * damp + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    const flashes = flashesRef.current;
    for (let i = flashes.length - 1; i >= 0; i--) {
      flashes[i].life -= dt;
      if (flashes[i].life <= 0) {
        flashes[i] = flashes[flashes.length - 1];
        flashes.pop();
      }
    }

    // 4. Draw: additive pre-rendered sprites only — no shadowBlur, no per-particle paths.
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';

    for (let i = 0; i < flashes.length; i++) {
      const f = flashes[i];
      const t = f.life / f.maxLife;
      const d = f.size * (1.7 - 0.7 * t);
      ctx.globalAlpha = t * t * 0.75;
      ctx.drawImage(sprites[f.colorIndex], f.x - d * 0.5, f.y - d * 0.5, d, d);
    }

    ctx.lineCap = 'round';
    for (let i = 0; i < rockets.length; i++) {
      const r = rockets[i];
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = FIREWORK_COLORS[r.colorIndex];
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(r.prevX, r.prevY - 16);
      ctx.lineTo(r.x, r.y);
      ctx.stroke();

      const glow = 22;
      ctx.globalAlpha = 0.9;
      ctx.drawImage(sprites[r.colorIndex], r.x - glow * 0.5, r.y - glow * 0.5, glow, glow);
      const core = 9;
      ctx.globalAlpha = 1;
      ctx.drawImage(sprites[WHITE_INDEX], r.x - core * 0.5, r.y - core * 0.5, core, core);
    }

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const t = p.life / p.maxLife;
      const sprite = sprites[p.colorIndex];
      const twinkle = 0.62 + 0.38 * Math.sin(p.twinkle + (p.maxLife - p.life) * p.twinkleSpeed);
      const fade = t < 0.25 ? t / 0.25 : 1;
      const alpha = clamp01(fade * twinkle);
      const d = p.size * (3.4 + 1.2 * (1 - t));

      ctx.globalAlpha = alpha;
      ctx.drawImage(sprite, p.x - d * 0.5, p.y - d * 0.5, d, d);

      // Short ghost behind fast sparks hints at motion without extra paths.
      if (p.vx * p.vx + p.vy * p.vy > 4200) {
        const ghost = d * 0.62;
        ctx.globalAlpha = alpha * 0.42;
        ctx.drawImage(
          sprite,
          p.x - p.vx * 0.045 - ghost * 0.5,
          p.y - p.vy * 0.045 - ghost * 0.5,
          ghost,
          ghost
        );
      }
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // 5. Keep the loop alive only while something is still on screen.
    if (
      activeRef.current ||
      rockets.length > 0 ||
      pending.length > 0 ||
      particles.length > 0 ||
      flashes.length > 0
    ) {
      rafRef.current = requestAnimationFrame(animate);
    } else {
      rafRef.current = undefined;
      ctx.clearRect(0, 0, w, h);
    }
  }, [explodeAt, queueBurst, spawnRocket, sprites]);

  const startLoop = useCallback(() => {
    if (rafRef.current !== undefined) return;
    lastFrameRef.current = performance.now();
    rafRef.current = requestAnimationFrame(animate);
  }, [animate]);

  const stopFireworks = useCallback(() => {
    activeRef.current = false;
    setIsActive(false);
    setTimeRemaining(0);
    remainingRef.current = 0;
    onActiveChange?.(false);

    if (countdownRef.current !== undefined) {
      clearInterval(countdownRef.current);
      countdownRef.current = undefined;
    }
    if (rafRef.current !== undefined) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = undefined;
    }

    rocketsRef.current.length = 0;
    particlesRef.current.length = 0;
    flashesRef.current.length = 0;
    pendingLaunchesRef.current.length = 0;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      const { w, h } = sizeRef.current;
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, w, h);
    }
  }, [onActiveChange]);

  const handleClick = useCallback(() => {
    if (mode !== TreeMode.FORMED) return;

    if (activeRef.current) {
      stopFireworks();
      return;
    }

    activeRef.current = true;
    setIsActive(true);
    const totalSeconds = Math.round(durationMinutes * 60);
    remainingRef.current = totalSeconds;
    setTimeRemaining(totalSeconds);
    onActiveChange?.(true);

    burstClockRef.current = BURST_INTERVAL - 0.05;
    pendingLaunchesRef.current.push(0);
    startLoop();

    countdownRef.current = window.setInterval(() => {
      remainingRef.current -= 1;
      if (remainingRef.current <= 0) {
        stopFireworks();
        return;
      }
      setTimeRemaining(remainingRef.current);
    }, 1000);
  }, [mode, durationMinutes, stopFireworks, onActiveChange, startLoop]);

  // Canvas backing store follows the viewport (capped DPR) so fireworks stay crisp and cheap.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const updateCanvasSize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      sizeRef.current = { w, h };
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    updateCanvasSize();
    window.addEventListener('resize', updateCanvasSize);
    return () => window.removeEventListener('resize', updateCanvasSize);
  }, []);

  // Leaving tree mode (e.g. gesture lock releases) ends the show cleanly.
  useEffect(() => {
    if (mode !== TreeMode.FORMED && activeRef.current) {
      stopFireworks();
    }
  }, [mode, stopFireworks]);

  // Cleanup on unmount only.
  useEffect(() => {
    return () => {
      activeRef.current = false;
      if (countdownRef.current !== undefined) clearInterval(countdownRef.current);
      if (rafRef.current !== undefined) cancelAnimationFrame(rafRef.current);
      rocketsRef.current.length = 0;
      particlesRef.current.length = 0;
      flashesRef.current.length = 0;
      pendingLaunchesRef.current.length = 0;
    };
  }, []);

  // Format time display
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Ẩn button khi không ở chế độ FORMED
  if (mode !== TreeMode.FORMED) {
    return null;
  }

  return (
    <>
      <button
        onClick={handleClick}
        className={`fireworks-button ${isActive ? 'active' : ''}`}
        title={isActive ? 'Dừng pháo hoa' : 'Bắn pháo hoa'}
      >
        {isActive ? (
          // Pause icon with countdown
          <div className="button-content">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="pause-icon"
            >
              <rect x="6" y="4" width="4" height="16" fill="currentColor" rx="1" />
              <rect x="14" y="4" width="4" height="16" fill="currentColor" rx="1" />
            </svg>
            <div className="countdown-text">{formatTime(timeRemaining)}</div>
          </div>
        ) : (
          // Play/Fireworks icon
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="fireworks-icon"
          >
            <path
              d="M12 2L12 6M12 18L12 22M2 12L6 12M18 12L22 12M5.63604 5.63604L8.46447 8.46447M15.5355 15.5355L18.364 18.364M5.63604 18.364L8.46447 15.5355M15.5355 8.46447L18.364 5.63604"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <circle cx="12" cy="12" r="2" fill="currentColor" />
          </svg>
        )}
      </button>

      {/* Canvas-based fireworks rendering */}
      <canvas ref={canvasRef} className="fireworks-canvas" />
    </>
  );
};
