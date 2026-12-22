import { useEffect, useRef } from 'react';

/**
 * Animated low-res grayscale snow static canvas for tuning & 90s no-signal states.
 */
export function StaticNoiseCanvas({ opacity = 0.86 }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const w = 160;
    const h = 100;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const img = ctx.createImageData(w, h);
    const data = img.data;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = null;
    let lastDraw = 0;

    const draw = (now) => {
      if (!lastDraw || now - lastDraw >= 45) {
        lastDraw = now;
        for (let i = 0; i < data.length; i += 4) {
          const v = Math.floor(Math.random() * 210);
          data[i] = v;
          data[i + 1] = v;
          data[i + 2] = Math.min(255, v + 8);
          data[i + 3] = 255;
        }
        ctx.putImageData(img, 0, 0);
      }
      if (!reduced) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    draw(0);

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="tv-static-canvas"
      style={{ opacity }}
      aria-hidden="true"
    />
  );
}

/**
 * Subtle CRT/LCD scanlines and curved glass sheen layered over the TV display.
 */
export function ScreenEffects({ tvType }) {
  return (
    <div
      className={`tv-effects tv-effects--${tvType}`}
      aria-hidden="true"
    >
      <div className="tv-scanlines" />
      <div className="tv-glass-glare" />
    </div>
  );
}
