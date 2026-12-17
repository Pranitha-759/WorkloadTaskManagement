'use client';

import React, { useEffect, useRef } from 'react';

interface TelemetryGridCanvasProps {
  className?: string;
}

/**
 * Calm, technical capacity-grid canvas at 8 FPS.
 * Renders muted allocation blocks and subtle data ticks inspired by workforce scheduling ledgers.
 */
export const TelemetryGridCanvas: React.FC<TelemetryGridCanvasProps> = ({ className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cell = 24;
    let width = 0;
    let height = 0;
    let cols = 0;
    let rows = 0;

    interface GridCell {
      x: number;
      y: number;
      phase: number;
      speed: number;
      weight: number;
      isAccent: boolean;
    }

    let cells: GridCell[] = [];

    const setup = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = 1;
      width = parent.clientWidth;
      height = parent.clientHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      cols = Math.ceil(width / cell);
      rows = Math.ceil(height / cell);
      cells = [];
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const seed = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
          const rand = seed - Math.floor(seed);
          if (rand > 0.42) {
            cells.push({
              x,
              y,
              phase: rand * Math.PI * 2,
              speed: 0.15 + (rand * 0.25),
              weight: rand,
              isAccent: rand > 0.93,
            });
          }
        }
      }
    };

    setup();

    let visible = true;
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    observer.observe(canvas);

    const handleResize = () => setup();
    window.addEventListener('resize', handleResize);

    const draw = (step: number) => {
      ctx.clearRect(0, 0, width, height);

      // Subtle hairline matrix grid
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.10)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= width; x += cell) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, height);
      }
      for (let y = 0; y <= height; y += cell) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(width, y + 0.5);
      }
      ctx.stroke();

      // Capacity slot pulses
      for (const c of cells) {
        const wave = 0.5 + 0.5 * Math.sin(c.phase + step * c.speed);
        if (wave < 0.35) continue;

        const px = c.x * cell + 5;
        const py = c.y * cell + 5;
        const size = cell - 10;

        if (c.isAccent) {
          ctx.fillStyle = `rgba(37, 99, 235, ${(wave * 0.11).toFixed(3)})`;
        } else {
          ctx.fillStyle = `rgba(100, 116, 139, ${(wave * 0.08).toFixed(3)})`;
        }
        ctx.fillRect(px, py, size, size);
      }
    };

    draw(0);
    if (prefersReduced) {
      return () => {
        observer.disconnect();
        window.removeEventListener('resize', handleResize);
      };
    }

    let frame = 0;
    let last = 0;
    let step = 0;
    const fps = 8;

    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      if (!visible || now - last < 1000 / fps) return;
      last = now;
      draw(step++);
    };

    frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    />
  );
};
