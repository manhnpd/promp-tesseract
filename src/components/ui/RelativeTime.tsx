'use client';

import { useEffect, useState } from 'react';
import { useT } from '@/lib/i18n';

/**
 * Live-updating relative time. Re-renders every 30 seconds so timestamps
 * stay fresh without page reload.
 *
 * Vietnamese labels:
 *   < 1 phút  → "vừa xong"
 *   < 1 giờ   → "N phút trước"
 *   < 1 ngày  → "N giờ trước"
 *   < 1 tuần  → "N ngày trước"
 *   ≥ 1 tuần  → dd/MM/yyyy
 */

function compute(date: Date | string, now: number): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  if (isNaN(d.getTime())) return '';
  const seconds = Math.floor((now - d.getTime()) / 1000);
  if (seconds < 5) return 'vừa xong';
  if (seconds < 60) return `${seconds} giây trước`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} ngày trước`;
  return d.toLocaleDateString('vi-VN');
}

interface Props {
  /** ISO string or Date object */
  from: string | Date;
  /** ms between re-renders (default 30s). Use lower for "vừa xong" detail. */
  intervalMs?: number;
  /** Optional className for styling */
  className?: string;
  /** Optional title for tooltip with absolute time */
  showAbsoluteTitle?: boolean;
}

export function RelativeTime({
  from,
  intervalMs = 30_000,
  className,
  showAbsoluteTitle = true,
}: Props) {
  const { t } = useT();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);

  const text = compute(from, now);
  const d = typeof from === 'string' ? new Date(from) : from;

  return (
    <time
      dateTime={!isNaN(d.getTime()) ? d.toISOString() : undefined}
      title={showAbsoluteTitle && !isNaN(d.getTime()) ? d.toLocaleString('vi-VN') : undefined}
      className={className}
    >
      {text}
    </time>
  );
}
