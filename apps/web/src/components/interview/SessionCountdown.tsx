import { useEffect, useRef, useState } from 'react';
import { Timer } from 'lucide-react';
import { formatRemaining } from '@/lib/formatRemaining';
import { cn } from '@/lib/utils';

const WARNING_MS = 5 * 60 * 1000;
const CRITICAL_MS = 60 * 1000;

/**
 * Đồng hồ đếm ngược tới hạn hoàn thành phiên (sessionExpiresAt = startedAt + INTERVIEW_SESSION_MINUTES).
 * Đếm theo giờ server (clockOffsetMs = giờ server − giờ máy). Hết giờ thì gọi onExpire một lần;
 * server vẫn là bên quyết định và tự kết thúc phiên sau ân hạn.
 */
export default function SessionCountdown({
  expiresAt,
  clockOffsetMs = 0,
  onExpire,
}: {
  expiresAt: string;
  clockOffsetMs?: number;
  onExpire?: () => void;
}) {
  const deadline = Date.parse(expiresAt);
  const [now, setNow] = useState(() => Date.now());
  const remaining = deadline - (now + clockOffsetMs);
  const expired = remaining <= 0;

  const onExpireRef = useRef(onExpire);
  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    if (Number.isNaN(deadline) || expired) return;
    const intervalId = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(intervalId);
  }, [deadline, expired]);

  const firedForRef = useRef<number | null>(null);
  useEffect(() => {
    if (!expired || Number.isNaN(deadline) || firedForRef.current === deadline) return;
    firedForRef.current = deadline;
    onExpireRef.current?.();
  }, [expired, deadline]);

  if (Number.isNaN(deadline)) return null;

  const tone =
    expired || remaining <= CRITICAL_MS
      ? 'bg-red-50 text-red-700 ring-red-200'
      : remaining <= WARNING_MS
        ? 'bg-amber-50 text-amber-800 ring-amber-200'
        : 'bg-slate-100 text-slate-700 ring-transparent';
  const deadlineText = new Date(deadline).toLocaleString('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  });

  return (
    <div
      role="timer"
      aria-label={
        expired ? 'Đã hết thời gian làm bài' : `Thời gian còn lại ${formatRemaining(remaining)}`
      }
      title={`Hạn hoàn thành: ${deadlineText}`}
      className={cn(
        'flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ring-1',
        tone,
      )}
    >
      <Timer className="h-3.5 w-3.5" aria-hidden="true" />
      {expired ? (
        <span>Đã hết thời gian</span>
      ) : (
        <span>
          Còn lại <span className="font-mono tabular-nums">{formatRemaining(remaining)}</span>
        </span>
      )}
    </div>
  );
}
