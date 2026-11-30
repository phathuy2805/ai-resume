import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Info } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Nút icon chữ "i": hover hoặc focus vào là hiện ngay popover giải thích,
 * đồng thời vẫn hỗ trợ bấm (mobile) và đóng bằng phím Escape.
 */
export default function InfoPopover({
  label,
  title,
  children,
  align = 'right',
  className,
}: {
  label: string;
  title?: string;
  children: ReactNode;
  align?: 'left' | 'right' | 'center';
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const popoverId = useId();

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const handleOpen = () => {
    clearCloseTimer();
    setOpen(true);
  };

  const handleDelayedClose = () => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
    }, 100);
  };

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  useEffect(() => () => clearCloseTimer(), []);

  const alignClass =
    align === 'left'
      ? 'left-0'
      : align === 'center'
        ? 'left-1/2 -translate-x-1/2'
        : 'right-0';

  return (
    <div
      ref={containerRef}
      onMouseEnter={handleOpen}
      onMouseLeave={handleDelayedClose}
      onFocus={handleOpen}
      onBlur={(event) => {
        if (!containerRef.current?.contains(event.relatedTarget as Node | null)) {
          setOpen(false);
        }
      }}
      className={cn('relative inline-flex items-center', className)}
    >
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          'inline-flex h-[18px] w-[18px] items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          open && 'bg-foreground text-white hover:bg-foreground hover:text-white',
        )}
      >
        <Info className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      {open && (
        <div
          id={popoverId}
          role="tooltip"
          className={cn('absolute top-full z-40 w-64 pt-1.5 sm:w-72', alignClass)}
        >
          <div className="rounded-xl border border-border bg-white p-3 text-left text-xs leading-relaxed text-slate-600 shadow-lg shadow-slate-900/10">
            {title && (
              <p className="mb-1 font-display text-xs font-semibold text-foreground">{title}</p>
            )}
            <div className="space-y-1">{children}</div>
          </div>
        </div>
      )}
    </div>
  );
}
