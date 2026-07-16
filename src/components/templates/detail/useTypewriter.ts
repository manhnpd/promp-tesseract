'use client';

import { useEffect, useState } from 'react';

/** Animate text with the eased requestAnimationFrame timing used by the modal. */
export function useTypewriter(text: string, speed: number): [string, boolean] {
  const [visibleText, setVisibleText] = useState('');
  const [isDone, setIsDone] = useState(text.length === 0);

  useEffect(() => {
    if (!text) {
      setVisibleText('');
      setIsDone(true);
      return;
    }

    setVisibleText('');
    setIsDone(false);
    const duration = Math.min(1500, text.length * speed);
    const start = performance.now();
    let frame = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setVisibleText(text.slice(0, Math.floor(eased * text.length)));
      if (progress < 1) {
        frame = requestAnimationFrame(tick);
      } else {
        setVisibleText(text);
        setIsDone(true);
      }
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [speed, text]);

  return [visibleText, isDone];
}
