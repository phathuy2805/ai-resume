import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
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
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const popoverId = useId();

  const updatePosition = useCallback(() => {
    const el = containerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const width = window.innerWidth >= 640 ? 288 : 256;
    let left =
      align === 'left'
        ? rect.left
        : align === 'center'
          ? rect.left + rect.width / 2 - width / 2
          : rect.right - width;
    left = Math.max(12, Math.min(window.innerWidth - width - 12, left));
    const top = Math.min(window.innerHeight - 12, rect.bottom + 6);
    setCoords({ top, left });
  }, [align]);

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const handleOpen = () => {
    clearCloseTimer();
    updatePosition();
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

    updatePosition();
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!containerRef.current?.contains(target) && !popoverRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [open, updatePosition]);

  useEffect(() => () => clearCloseTimer(), []);

  return (
    <div
      ref={containerRef}
      onMouseEnter={handleOpen}
      onMouseLeave={handleDelayedClose}
      onFocus={handleOpen}
      onBlur={(event) => {
        const next = event.relatedTarget as Node | null;
        if (!containerRef.current?.contains(next) && !popoverRef.current?.contains(next)) {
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
        onClick={() => {
          if (!open) updatePosition();
          setOpen((prev) => !prev);
        }}
        className={cn(
          'inline-flex h-[18px] w-[18px] items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          open && 'bg-foreground text-white hover:bg-foreground hover:text-white',
        )}
      >
        <Info className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            id={popoverId}
            role="tooltip"
            onMouseEnter={handleOpen}
            onMouseLeave={handleDelayedClose}
            style={{ top: `${coords.top}px`, left: `${coords.left}px` }}
            className="fixed z-[100] w-64 sm:w-72"
          >
            <div className="rounded-xl border border-border bg-white p-3 text-left text-xs font-normal normal-case tracking-normal leading-relaxed text-slate-600 shadow-xl shadow-slate-900/15 ring-1 ring-black/5">
              {title && (
                <p className="mb-1 font-display text-xs font-semibold text-foreground">{title}</p>
              )}
              <div className="space-y-1">{children}</div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
