import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatRemaining } from '@/lib/formatRemaining';
import SessionCountdown from './SessionCountdown';

const NOW = new Date('2026-12-01T08:00:00Z').getTime();

function inMs(ms: number) {
  return new Date(NOW + ms).toISOString();
}

describe('formatRemaining', () => {
  it('định dạng HH:MM:SS và làm tròn lên theo giây', () => {
    expect(formatRemaining(24 * 3600 * 1000)).toBe('24:00:00');
    expect(formatRemaining(3_661_000)).toBe('01:01:01');
    expect(formatRemaining(500)).toBe('00:00:01');
    expect(formatRemaining(-5000)).toBe('00:00:00');
  });
});

describe('SessionCountdown', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('đếm ngược mỗi giây', () => {
    render(<SessionCountdown expiresAt={inMs(2 * 3600 * 1000)} />);
    expect(screen.getByRole('timer').textContent).toContain('02:00:00');

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByRole('timer').textContent).toContain('01:59:57');
  });

  it('đổi màu cảnh báo khi còn dưới 5 phút và dưới 1 phút', () => {
    const { rerender } = render(<SessionCountdown expiresAt={inMs(10 * 60 * 1000)} />);
    expect(screen.getByRole('timer').className).toContain('slate');

    rerender(<SessionCountdown expiresAt={inMs(3 * 60 * 1000)} />);
    expect(screen.getByRole('timer').className).toContain('amber');

    rerender(<SessionCountdown expiresAt={inMs(30 * 1000)} />);
    expect(screen.getByRole('timer').className).toContain('red');
  });

  it('đếm theo giờ server khi máy ứng viên lệch giờ', () => {
    // Máy ứng viên chậm 2 phút so với server → còn lại phải ít hơn 2 phút so với giờ máy.
    render(<SessionCountdown expiresAt={inMs(15 * 60 * 1000)} clockOffsetMs={2 * 60 * 1000} />);
    expect(screen.getByRole('timer').textContent).toContain('00:13:00');
  });

  it('hết giờ thì hiện "Đã hết thời gian" và gọi onExpire đúng một lần', () => {
    const onExpire = vi.fn();
    render(<SessionCountdown expiresAt={inMs(2000)} onExpire={onExpire} />);
    expect(onExpire).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByRole('timer').textContent).toContain('Đã hết thời gian');
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('không hiện gì khi hạn không hợp lệ', () => {
    const { container } = render(<SessionCountdown expiresAt="not-a-date" />);
    expect(container.firstChild).toBeNull();
  });
});
