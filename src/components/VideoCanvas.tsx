import { useEffect, useRef } from 'react';
import type { Project } from '../types';
import { renderVideoFrame } from '../lib/video';

interface VideoCanvasProps {
  project: Project;
  time?: number;
  width?: number;
  showSafeArea?: boolean;
  className?: string;
  label?: string;
}

export default function VideoCanvas({
  project,
  time = 0.8,
  width = 540,
  showSafeArea = false,
  className = '',
  label,
}: VideoCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let active = true;
    const draw = () => {
      if (!active || !canvasRef.current) return;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d', { alpha: false });
      if (ctx) renderVideoFrame(ctx, project, time, canvas.width, canvas.height, showSafeArea);
    };
    draw();
    document.fonts.ready.then(draw);
    return () => { active = false; };
  }, [project, time, width, showSafeArea]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={Math.round(width * 16 / 9)}
      className={`video-canvas ${className}`}
      role="img"
      aria-label={label ?? `${project.title} dikey video önizlemesi`}
    />
  );
}
