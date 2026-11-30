import type { CSSProperties } from 'react';
import { Award, Check, FileCheck2, FileSearch, MessagesSquare, X } from 'lucide-react';
import { CANDIDATE_STEPS, type CandidateProgress } from '@/lib/candidateStatus';
import { cn } from '@/lib/utils';

type StepState = 'done' | 'current' | 'failed' | 'upcoming';

const STEP_ICONS = [FileCheck2, FileSearch, MessagesSquare, Award] as const;

const nodeStyle: Record<StepState, string> = {
  done: 'border border-[#1E5B47] bg-[#1E5B47] text-white',
  current: 'border-2 border-[#1E5B47] bg-emerald-50/80 text-[#1E5B47] shadow-sm',
  failed: 'border border-rose-200 bg-rose-50 text-rose-600',
  upcoming: 'border border-border bg-secondary/40 text-muted-foreground/65',
};

const labelStyle: Record<StepState, string> = {
  done: 'font-medium text-emerald-900',
  current: 'font-display font-semibold text-foreground',
  failed: 'font-display font-semibold text-rose-700',
  upcoming: 'text-muted-foreground',
};

/** Thanh tiến độ 4 chặng tối giản: Đã nộp → Xét duyệt CV → Phỏng vấn → Kết quả. */
export default function ApplicationSteps({ progress }: { progress: CandidateProgress }) {
  const { step: current, tone } = progress;

  const stateOf = (index: number): StepState => {
    if (index < current) return 'done';
    if (index > current) return 'upcoming';
    if (tone === 'success') return 'done';
    if (tone === 'failed') return 'failed';
    return 'current';
  };

  return (
    <div className="relative flex items-start justify-between py-1">
      {/* Đường nối nền giữa tâm bước đầu và bước cuối */}
      <div className="absolute left-9 right-9 top-[22px] h-[2px] rounded-full bg-border/80 sm:left-11 sm:right-11" />
      {/* Đoạn đã hoàn thành */}
      <div
        className={cn(
          'absolute left-9 top-[22px] h-[2px] w-[calc((100%_-_4.5rem)*var(--progress))] rounded-full transition-all duration-300 sm:left-11 sm:w-[calc((100%_-_5.5rem)*var(--progress))]',
          tone === 'failed' ? 'bg-rose-300' : 'bg-[#1E5B47]',
        )}
        style={{ '--progress': current / (CANDIDATE_STEPS.length - 1) } as CSSProperties}
      />

      {CANDIDATE_STEPS.map((label, index) => {
        const state = stateOf(index);
        const skipped = tone === 'failed' && index > current;
        const StepIcon = STEP_ICONS[index];

        return (
          <div
            key={label}
            className={cn(
              'relative z-10 flex w-[72px] flex-col items-center gap-2 sm:w-[88px]',
              skipped && 'opacity-45',
            )}
          >
            <span
              className={cn(
                'relative flex h-9 w-9 items-center justify-center rounded-xl transition-colors',
                nodeStyle[state],
              )}
            >
              {state === 'done' ? (
                <Check className="h-4 w-4" strokeWidth={2.25} />
              ) : state === 'failed' ? (
                <X className="h-4 w-4" strokeWidth={2.25} />
              ) : (
                <StepIcon className="h-4 w-4" strokeWidth={1.9} />
              )}

              {state === 'current' && (
                <span
                  aria-hidden="true"
                  className="absolute -right-1 -top-1 flex h-2.5 w-2.5 items-center justify-center"
                >
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#1E5B47]" />
                </span>
              )}
            </span>

            <span
              className={cn('text-center text-[11px] leading-tight sm:text-xs', labelStyle[state])}
            >
              {label}
            </span>
          </div>
        );
      })}
    </div>
  );
}
