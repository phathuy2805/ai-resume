import { cn } from '@/lib/utils';

export interface AudioLevelBarProps {
  /** Mức âm lượng chuẩn hóa trong khoảng 0..1. */
  volume: number;
  active?: boolean;
  label?: string;
  className?: string;
}

const BAR_THRESHOLDS = [0.06, 0.14, 0.22, 0.32, 0.42, 0.54, 0.66, 0.78, 0.88, 0.96];

/** Thanh hiển thị mức âm lượng trực tiếp (tái sử dụng được cho cả kiểm tra mic W3-FE-01 và ghi âm W3-FE-02). */
export function AudioLevelBar({
  volume,
  active = false,
  label = 'Mức âm lượng micro',
  className,
}: AudioLevelBarProps) {
  const clamped = Math.min(1, Math.max(0, Number.isFinite(volume) ? volume : 0));
  const percent = Math.round(clamped * 100);

  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className={cn('flex items-center gap-1.5', className)}
    >
      <div className="flex h-5 flex-1 items-end gap-1">
        {BAR_THRESHOLDS.map((threshold, index) => {
          const lit = active && clamped >= threshold;
          return (
            <span
              key={threshold}
              className={cn(
                'flex-1 rounded-sm transition-colors duration-75',
                index < 6 ? 'h-3' : index < 8 ? 'h-4' : 'h-5',
                lit ? (index >= 8 ? 'bg-amber-500' : 'bg-primary') : 'bg-slate-200',
              )}
            />
          );
        })}
      </div>
      <span className="w-10 text-right font-mono text-xs text-muted-foreground">{percent}%</span>
    </div>
  );
}
