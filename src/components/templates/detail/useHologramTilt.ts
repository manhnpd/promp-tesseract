'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';

interface Point {
  x: number;
  y: number;
}

interface Tilt {
  rx: number;
  ry: number;
}

const INITIAL_STATE = {
  tilt: { rx: 0, ry: 0 },
  light: { x: 50, y: 20 },
};

const clampTilt = (value: number) => Math.max(-6, Math.min(6, value));

export function useHologramTilt(
  ref: RefObject<HTMLElement | null>,
): [Tilt, Point] {
  const [state, setState] = useState(INITIAL_STATE);
  const frame = useRef<number | null>(null);
  const nextPoint = useRef<Point | null>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const update = () => {
      frame.current = null;
      const point = nextPoint.current;
      if (!point) return;
      setState({
        tilt: {
          rx: clampTilt((0.5 - point.y) * 12),
          ry: clampTilt((point.x - 0.5) * 12),
        },
        light: { x: point.x * 100, y: point.y * 100 },
      });
    };

    const onPointerMove = (event: PointerEvent) => {
      const bounds = element.getBoundingClientRect();
      nextPoint.current = {
        x: Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)),
        y: Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height)),
      };
      if (frame.current === null) frame.current = requestAnimationFrame(update);
    };

    const reset = () => {
      nextPoint.current = null;
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
      setState(INITIAL_STATE);
    };

    element.addEventListener('pointermove', onPointerMove);
    element.addEventListener('pointerleave', reset);
    element.addEventListener('pointercancel', reset);
    return () => {
      element.removeEventListener('pointermove', onPointerMove);
      element.removeEventListener('pointerleave', reset);
      element.removeEventListener('pointercancel', reset);
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    };
  }, [ref]);

  return [state.tilt, state.light];
}
