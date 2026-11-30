import { useRef, useState } from 'react';
import { Lock, LockOpen, RotateCcw } from 'lucide-react';
import InfoPopover from '@/components/common/InfoPopover';
import {
  DEFAULT_RUBRIC_WEIGHTS,
  rebalanceRubricWeights,
  type RubricWeightKey,
} from '@/components/hr/rubricWeights.util';
import { cn } from '@/lib/utils';
import type { RubricWeights } from '@/types/jobs';

interface CriterionMeta {
  key: RubricWeightKey;
  label: string;
  color: string;
  trackColor: string;
  dotClass: string;
  barClass: string;
  description: string;
}

/** 4 tông màu rõ ràng, tách biệt trực quan cho từng tiêu chí đánh giá. */
const CRITERIA: readonly CriterionMeta[] = [
  {
    key: 'technical',
    label: 'Chuyên môn',
    color: '#10B981',
    trackColor: '#D1FAE5',
    dotClass: 'bg-emerald-500',
    barClass: 'bg-emerald-500',
    description: 'Kiến thức chuyên ngành, tư duy kỹ thuật và độ chính xác khi xử lý bài toán.',
  },
  {
    key: 'communication',
    label: 'Giao tiếp',
    color: '#3B82F6',
    trackColor: '#DBEAFE',
    dotClass: 'bg-blue-500',
    barClass: 'bg-blue-500',
    description: 'Cách trình bày mạch lạc, trọng tâm và khả năng diễn đạt rõ ràng.',
  },
  {
    key: 'relevance',
    label: 'Mức độ phù hợp',
    color: '#F59E0B',
    trackColor: '#FEF3C7',
    dotClass: 'bg-amber-500',
    barClass: 'bg-amber-500',
    description: 'Sự gắn kết giữa kinh nghiệm, câu trả lời của ứng viên với yêu cầu vị trí.',
  },
  {
    key: 'evidence',
    label: 'Bằng chứng',
    color: '#8B5CF6',
    trackColor: '#EDE9FE',
    dotClass: 'bg-violet-500',
    barClass: 'bg-violet-500',
    description: 'Mức độ cụ thể qua ví dụ dự án thực tế, vai trò cá nhân và kết quả đạt được.',
  },
];

// Cung tròn 270° (-135° đến +135°).
const KNOB_SIZE = 96;
const CENTER = KNOB_SIZE / 2;
const RADIUS = 37;
const START_ANGLE = -135;
const SWEEP_ANGLE = 270;

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const clampedEnd = Math.max(startAngle + 0.01, endAngle);
  const start = polarToCartesian(cx, cy, r, clampedEnd);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = clampedEnd - startAngle <= 180 ? '0' : '1';
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x} ${end.y}`;
}

function RotaryDial({
  meta,
  value,
  maxAllowed,
  locked,
  canToggleLock,
  error,
  onToggleLock,
  onChange,
}: {
  meta: CriterionMeta;
  value: number;
  maxAllowed: number;
  locked: boolean;
  canToggleLock: boolean;
  error?: string;
  onToggleLock: () => void;
  onChange: (nextValue: number) => void;
}) {
  const [dragging, setDragging] = useState(false);
  const dragStateRef = useRef<{ startY: number; startX: number; startVal: number } | null>(null);

  const safeValue = Number.isFinite(value) ? Math.max(0, Math.min(100, Math.round(value))) : 0;
  const angle = START_ANGLE + (safeValue / 100) * SWEEP_ANGLE;
  const trackPath = describeArc(CENTER, CENTER, RADIUS, START_ANGLE, START_ANGLE + SWEEP_ANGLE);
  const activePath =
    safeValue > 0 ? describeArc(CENTER, CENTER, RADIUS, START_ANGLE, angle) : null;
  const dotPos = polarToCartesian(CENTER, CENTER, RADIUS, angle);
  const inputId = `rubricWeights.${meta.key}`;
  const isDisabled = locked || maxAllowed === 0;

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (locked || (event.target as HTMLElement).tagName === 'INPUT') return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStateRef.current = {
      startY: event.clientY,
      startX: event.clientX,
      startVal: safeValue,
    };
    setDragging(true);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state || locked) return;
    const delta = state.startY - event.clientY + (event.clientX - state.startX) * 0.5;
    const next = Math.max(0, Math.min(maxAllowed, Math.round(state.startVal + delta * 0.55)));
    if (next !== safeValue) {
      onChange(next);
    }
  };

  const handlePointerEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current) {
      dragStateRef.current = null;
      setDragging(false);
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (locked || (event.target as HTMLElement).tagName === 'INPUT') return;
    const step = event.shiftKey ? 5 : 1;
    if (event.key === 'ArrowUp' || event.key === 'ArrowRight') {
      event.preventDefault();
      onChange(Math.min(maxAllowed, safeValue + step));
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowLeft') {
      event.preventDefault();
      onChange(Math.max(0, safeValue - step));
    }
  };

  return (
    <div
      className={cn(
        'relative flex flex-col items-center gap-2 rounded-xl border bg-white px-3 py-3.5 transition-colors',
        locked ? 'border-foreground/25 bg-secondary/35' : 'border-border/80',
        dragging && 'border-foreground/40 shadow-sm',
        error && 'border-destructive',
      )}
    >
      {/* Nút khoá / mở khoá góc trên phải */}
      <button
        type="button"
        onClick={onToggleLock}
        disabled={!locked && !canToggleLock}
        aria-pressed={locked}
        aria-label={locked ? `Mở khoá ${meta.label}` : `Khoá ${meta.label}`}
        title={
          locked
            ? 'Bấm để mở khoá tiêu chí này'
            : canToggleLock
              ? 'Khoá giữ cố định mức này khi xoay các tiêu chí khác'
              : 'Cần giữ ít nhất 1 tiêu chí mở khoá để tự cân bằng 100%'
        }
        className={cn(
          'absolute right-2 top-2 inline-flex h-6 w-6 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-35',
          locked
            ? 'bg-foreground text-white hover:bg-foreground/90'
            : 'text-muted-foreground hover:bg-muted hover:text-foreground',
        )}
      >
        {locked ? (
          <Lock className="h-3 w-3" aria-hidden="true" />
        ) : (
          <LockOpen className="h-3 w-3" aria-hidden="true" />
        )}
      </button>

      {/* Núm xoay tối giản với số nhập trực tiếp ngay tâm */}
      <div
        role="slider"
        tabIndex={locked ? -1 : 0}
        aria-label={`Núm xoay trọng số ${meta.label}`}
        aria-valuemin={0}
        aria-valuemax={maxAllowed}
        aria-valuenow={safeValue}
        aria-valuetext={`${safeValue}%`}
        aria-disabled={locked}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onKeyDown={handleKeyDown}
        title={
          locked
            ? 'Đã khoá — mở khoá để điều chỉnh'
            : 'Kéo xoay hoặc bấm vào số ở giữa để nhập'
        }
        className={cn(
          'relative mt-1 flex h-[96px] w-[96px] select-none items-center justify-center rounded-full touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          locked ? 'cursor-not-allowed opacity-80' : dragging ? 'cursor-grabbing' : 'cursor-grab',
        )}
      >
        <svg viewBox={`0 0 ${KNOB_SIZE} ${KNOB_SIZE}`} className="h-full w-full overflow-visible">
          <path
            d={trackPath}
            fill="none"
            stroke={meta.trackColor}
            strokeWidth="7"
            strokeLinecap="round"
          />
          {activePath && (
            <path
              d={activePath}
              fill="none"
              stroke={meta.color}
              strokeWidth="7"
              strokeLinecap="round"
            />
          )}
          <circle
            cx={dotPos.x}
            cy={dotPos.y}
            r="5"
            fill={locked ? meta.color : '#FFFFFF'}
            stroke={meta.color}
            strokeWidth="2.5"
          />
        </svg>

        <div className="absolute inset-0 flex items-center justify-center">
          <div className="flex items-baseline">
            <input
              id={inputId}
              type="number"
              min={0}
              max={maxAllowed}
              readOnly={isDisabled}
              value={safeValue}
              onChange={(event) => {
                if (locked) return;
                const parsed = event.target.valueAsNumber;
                onChange(Number.isNaN(parsed) ? 0 : parsed);
              }}
              className={cn(
                'w-9 appearance-none bg-transparent text-right font-display text-lg font-semibold leading-none tabular-nums text-foreground focus:outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none',
                locked && 'cursor-not-allowed',
              )}
            />
            <span className="text-xs font-medium text-muted-foreground">%</span>
          </div>
        </div>
      </div>

      {/* Nhãn tiêu chí + icon i hover */}
      <div className="flex items-center gap-1">
        <span aria-hidden="true" className={cn('h-2 w-2 shrink-0 rounded-full', meta.dotClass)} />
        <label htmlFor={inputId} className="text-xs font-medium text-foreground">
          {meta.label}
        </label>
        <InfoPopover label={`Giải thích ${meta.label}`} title={meta.label} align="center">
          <p>{meta.description}</p>
        </InfoPopover>
      </div>

      {error && <p className="text-center text-[11px] text-destructive">{error}</p>}
    </div>
  );
}

export default function RubricWeightDials({
  value,
  onChange,
  fieldErrors,
}: {
  value: RubricWeights;
  onChange: (next: RubricWeights) => void;
  fieldErrors?: Partial<Record<RubricWeightKey, string>>;
}) {
  const [lockedKeys, setLockedKeys] = useState<Set<RubricWeightKey>>(() => new Set());

  const total =
    (value?.technical ?? 0) +
    (value?.communication ?? 0) +
    (value?.relevance ?? 0) +
    (value?.evidence ?? 0);

  const isDefault =
    value.technical === DEFAULT_RUBRIC_WEIGHTS.technical &&
    value.communication === DEFAULT_RUBRIC_WEIGHTS.communication &&
    value.relevance === DEFAULT_RUBRIC_WEIGHTS.relevance &&
    value.evidence === DEFAULT_RUBRIC_WEIGHTS.evidence &&
    lockedKeys.size === 0;

  const toggleLock = (key: RubricWeightKey) => {
    setLockedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else if (next.size < CRITERIA.length - 1) {
        next.add(key);
      }
      return next;
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-sm font-medium text-foreground">Trọng số đánh giá</span>
          <InfoPopover
            label="Cách hoạt động trọng số 4 tiêu chí"
            title="Tự động cân bằng & khoá tiêu chí"
            align="left"
          >
            <p>
              Kéo xoay núm hoặc bấm vào con số ở tâm để nhập. Các tiêu chí chưa khoá sẽ tự cân bằng
              để tổng luôn đủ <strong>100%</strong>.
            </p>
            <p className="text-muted-foreground">
              Bấm biểu tượng ổ khoá ở góc thẻ để giữ cố định tiêu chí đã ưng ý.
            </p>
          </InfoPopover>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <span
            className={cn(
              'font-medium tabular-nums',
              total === 100 ? 'text-emerald-700' : 'text-destructive',
            )}
          >
            Tổng {total}%
          </span>
          {!isDefault && (
            <button
              type="button"
              onClick={() => {
                setLockedKeys(new Set());
                onChange({ ...DEFAULT_RUBRIC_WEIGHTS });
              }}
              className="inline-flex items-center gap-1 text-muted-foreground transition-colors hover:text-foreground"
            >
              <RotateCcw className="h-3 w-3" />
              Đặt lại
            </button>
          )}
        </div>
      </div>

      {/* Thanh phân bổ 4 màu rõ ràng */}
      <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
        {CRITERIA.map((meta) => {
          const pct = Math.max(0, value[meta.key] ?? 0);
          if (pct === 0) return null;
          return (
            <div
              key={meta.key}
              className={cn('h-full transition-all duration-150', meta.barClass)}
              style={{ width: `${pct}%` }}
              title={`${meta.label}: ${pct}%`}
            />
          );
        })}
      </div>

      {/* 4 núm xoay */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {CRITERIA.map((meta) => {
          const isLocked = lockedKeys.has(meta.key);
          const otherLockedSum = CRITERIA.reduce(
            (sum, item) =>
              item.key !== meta.key && lockedKeys.has(item.key)
                ? sum + Math.max(0, value[item.key] ?? 0)
                : sum,
            0,
          );
          const maxAllowed = Math.max(0, 100 - otherLockedSum);

          return (
            <RotaryDial
              key={meta.key}
              meta={meta}
              value={value[meta.key]}
              maxAllowed={maxAllowed}
              locked={isLocked}
              canToggleLock={lockedKeys.size < CRITERIA.length - 1}
              error={fieldErrors?.[meta.key]}
              onToggleLock={() => toggleLock(meta.key)}
              onChange={(nextVal) =>
                onChange(rebalanceRubricWeights(value, meta.key, nextVal, lockedKeys))
              }
            />
          );
        })}
      </div>
    </div>
  );
}
