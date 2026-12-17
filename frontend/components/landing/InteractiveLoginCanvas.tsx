'use client';

import React, { useEffect, useRef } from 'react';

interface InteractiveLoginCanvasProps {
  className?: string;
}

interface CapacityNode {
  x: number;
  y: number;
  baseR: number;
  util: number; // 0..1 capacity load
  energy: number; // 0..1 dynamic highlight from pointer/ripple
  phase: number;
}

interface RippleWave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
}

interface SchedulePacket {
  yRow: number;
  x: number;
  width: number;
  speed: number;
  tone: 'blue' | 'teal' | 'slate';
}

/**
 * Interactive workforce-lattice canvas for the Sign-In portal.
 * Responds to pointer proximity with dynamic capacity node connections,
 * subtle gliding schedule capsules, and click-triggered allocation waves.
 */
export const InteractiveLoginCanvas: React.FC<InteractiveLoginCanvasProps> = ({
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const spacing = 44;
    let width = 0;
    let height = 0;
    let nodes: CapacityNode[] = [];
    let packets: SchedulePacket[] = [];
    const ripples: RippleWave[] = [];

    const pointer = {
      x: -9999,
      y: -9999,
      targetX: -9999,
      targetY: -9999,
      active: false,
    };

    const buildScene = () => {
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

      const cols = Math.ceil(width / spacing) + 1;
      const rows = Math.ceil(height / spacing) + 1;
      const offsetX = ((width % spacing) / 2) | 0;
      const offsetY = ((height % spacing) / 2) | 0;

      nodes = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const seed = Math.sin(c * 19.31 + r * 43.17) * 43758.5453;
          const rand = seed - Math.floor(seed);
          nodes.push({
            x: offsetX + c * spacing,
            y: offsetY + r * spacing,
            baseR: rand > 0.72 ? 2.2 : 1.5,
            util: rand,
            energy: 0,
            phase: rand * Math.PI * 2,
          });
        }
      }

      // Horizontal schedule-capsule tracks
      packets = [];
      const trackCount = Math.max(6, Math.floor(rows * 0.45));
      for (let i = 0; i < trackCount; i++) {
        const seed = Math.sin(i * 91.7 + 7.3) * 19283.41;
        const rand = seed - Math.floor(seed);
        const row = Math.floor((i / trackCount) * rows);
        const tones: Array<'blue' | 'teal' | 'slate'> = ['blue', 'teal', 'slate'];
        packets.push({
          yRow: offsetY + row * spacing,
          x: rand * width,
          width: 28 + Math.floor(rand * 38),
          speed: (0.28 + rand * 0.36) * (i % 2 === 0 ? 1 : -1),
          tone: tones[i % tones.length],
        });
      }
    };

    buildScene();

    let visible = true;
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    observer.observe(canvas);

    const handleResize = () => buildScene();

    const handleMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.targetX = e.clientX - rect.left;
      pointer.targetY = e.clientY - rect.top;
      pointer.active = true;
    };

    const handleMouseLeave = () => {
      pointer.active = false;
    };

    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      // Ignore clicks inside the login card/forms/links
      if (target?.closest('[data-auth-surface="true"]')) return;
      const rect = canvas.getBoundingClientRect();
      ripples.push({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        radius: 6,
        maxRadius: 260,
        alpha: 0.48,
      });
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.addEventListener('mouseleave', handleMouseLeave);
    window.addEventListener('click', handleClick);

    const drawFrame = (timeMs: number) => {
      ctx.clearRect(0, 0, width, height);

      // Smooth pointer interpolation
      if (pointer.active) {
        if (pointer.x < -1000) {
          pointer.x = pointer.targetX;
          pointer.y = pointer.targetY;
        } else {
          pointer.x += (pointer.targetX - pointer.x) * 0.16;
          pointer.y += (pointer.targetY - pointer.y) * 0.16;
        }
      } else {
        pointer.x += (-9999 - pointer.x) * 0.04;
      }

      // 1. Subtle architectural hairline grid
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const offsetX = ((width % spacing) / 2) | 0;
      const offsetY = ((height % spacing) / 2) | 0;
      for (let x = offsetX; x <= width; x += spacing) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, height);
      }
      for (let y = offsetY; y <= height; y += spacing) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(width, y + 0.5);
      }
      ctx.stroke();

      // 2. Gliding schedule capsules along capacity tracks
      for (const p of packets) {
        if (!prefersReduced) {
          p.x += p.speed;
          if (p.speed > 0 && p.x > width + 60) p.x = -p.width - 20;
          if (p.speed < 0 && p.x < -p.width - 60) p.x = width + 20;
        }

        const dx = pointer.active ? p.x + p.width / 2 - pointer.x : 9999;
        const dy = pointer.active ? p.yRow - pointer.y : 9999;
        const dist = Math.hypot(dx, dy);
        const boost = dist < 170 ? (1 - dist / 170) * 0.28 : 0;

        const baseAlpha = 0.08 + boost;
        ctx.fillStyle =
          p.tone === 'blue'
            ? `rgba(37, 99, 235, ${baseAlpha.toFixed(3)})`
            : p.tone === 'teal'
            ? `rgba(13, 148, 136, ${baseAlpha.toFixed(3)})`
            : `rgba(15, 23, 42, ${(baseAlpha * 0.85).toFixed(3)})`;

        const h = 6;
        const yTop = p.yRow - h / 2;
        const r = 3;
        ctx.beginPath();
        ctx.roundRect(p.x, yTop, p.width, h, r);
        ctx.fill();
      }

      // 3. Update & render click ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.radius += 5.5;
        rp.alpha *= 0.965;

        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(37, 99, 235, ${rp.alpha.toFixed(3)})`;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        if (rp.radius >= rp.maxRadius || rp.alpha < 0.02) {
          ripples.splice(i, 1);
        }
      }

      // 4. Interactive pointer halo & vector links to nearby nodes
      const influenceRadius = 175;
      const t = timeMs * 0.0012;

      if (pointer.active) {
        const grad = ctx.createRadialGradient(
          pointer.x,
          pointer.y,
          0,
          pointer.x,
          pointer.y,
          influenceRadius
        );
        grad.addColorStop(0, 'rgba(37, 99, 235, 0.09)');
        grad.addColorStop(0.55, 'rgba(13, 148, 136, 0.04)');
        grad.addColorStop(1, 'rgba(248, 250, 252, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, influenceRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      const activeNodes: CapacityNode[] = [];

      for (const n of nodes) {
        let targetEnergy = 0;

        if (pointer.active) {
          const dist = Math.hypot(n.x - pointer.x, n.y - pointer.y);
          if (dist < influenceRadius) {
            targetEnergy = Math.max(targetEnergy, 1 - dist / influenceRadius);
          }
        }

        for (const rp of ripples) {
          const distToRing = Math.abs(Math.hypot(n.x - rp.x, n.y - rp.y) - rp.radius);
          if (distToRing < 34) {
            targetEnergy = Math.max(targetEnergy, (1 - distToRing / 34) * rp.alpha * 1.9);
          }
        }

        n.energy += (targetEnergy - n.energy) * 0.22;

        if (n.energy > 0.08) {
          activeNodes.push(n);
        }

        const ambient = prefersReduced ? 0.14 : 0.1 + 0.06 * Math.sin(t + n.phase);
        const radius = n.baseR + n.energy * 2.3;

        // Draw crisp capacity cell highlight square when energized
        if (n.energy > 0.18) {
          const boxSize = 14 + n.energy * 6;
          ctx.fillStyle =
            n.util > 0.72
              ? `rgba(13, 148, 136, ${(n.energy * 0.14).toFixed(3)})`
              : `rgba(37, 99, 235, ${(n.energy * 0.14).toFixed(3)})`;
          ctx.beginPath();
          ctx.roundRect(n.x - boxSize / 2, n.y - boxSize / 2, boxSize, boxSize, 4);
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(n.x, n.y, radius, 0, Math.PI * 2);
        if (n.energy > 0.1) {
          ctx.fillStyle =
            n.util > 0.72
              ? `rgba(13, 148, 136, ${(0.25 + n.energy * 0.65).toFixed(3)})`
              : `rgba(37, 99, 235, ${(0.25 + n.energy * 0.65).toFixed(3)})`;
        } else {
          ctx.fillStyle = `rgba(100, 116, 139, ${ambient.toFixed(3)})`;
        }
        ctx.fill();
      }

      // Connect energized neighbor nodes + cursor links
      ctx.lineWidth = 1;
      for (let i = 0; i < activeNodes.length; i++) {
        const a = activeNodes[i];
        if (pointer.active) {
          const dPtr = Math.hypot(a.x - pointer.x, a.y - pointer.y);
          if (dPtr < 115) {
            ctx.strokeStyle = `rgba(37, 99, 235, ${((1 - dPtr / 115) * 0.28).toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(pointer.x, pointer.y);
            ctx.stroke();
          }
        }

        for (let j = i + 1; j < activeNodes.length; j++) {
          const b = activeNodes[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d <= spacing * 1.48) {
            const strength = Math.min(a.energy, b.energy) * 0.28;
            ctx.strokeStyle = `rgba(15, 23, 42, ${strength.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }
    };

    if (prefersReduced) {
      drawFrame(0);
      return () => {
        observer.disconnect();
        window.removeEventListener('resize', handleResize);
        window.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseleave', handleMouseLeave);
        window.removeEventListener('click', handleClick);
      };
    }

    let frame = 0;
    let lastDraw = 0;
    const frameInterval = 1000 / 24;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      if (!visible || document.hidden || now - lastDraw < frameInterval) return;
      lastDraw = now;
      drawFrame(now);
    };

    frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
      window.removeEventListener('click', handleClick);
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
