import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { useSpeak } from './useSpeak';

function fakeVoice(lang: string, name: string): SpeechSynthesisVoice {
  return {
    default: false,
    lang,
    localService: true,
    name,
    voiceURI: name,
  };
}

class FakeUtterance {
  text: string;
  voice: SpeechSynthesisVoice | null = null;
  lang = '';
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(text: string) {
    this.text = text;
  }
}

function SpeakHarness({ text }: { text: string }) {
  const { hasVietnameseVoice, isSpeaking, speak, stop, voice } = useSpeak();
  return (
    <div>
      <span data-testid="has-vi">{String(hasVietnameseVoice)}</span>
      <span data-testid="voice-name">{voice?.name ?? 'none'}</span>
      <span data-testid="speaking">{String(isSpeaking)}</span>
      <button type="button" onClick={() => speak(text)}>
        Đọc
      </button>
      <button type="button" onClick={stop}>
        Dừng
      </button>
    </div>
  );
}

describe('useSpeak', () => {
  const originalSpeechSynthesis = window.speechSynthesis;
  const originalUtterance = globalThis.SpeechSynthesisUtterance;
  let voices: SpeechSynthesisVoice[] = [];
  let listeners: Record<string, Array<() => void>> = {};
  let spokenUtterances: FakeUtterance[] = [];
  let cancelSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    voices = [];
    listeners = {};
    spokenUtterances = [];
    cancelSpy = vi.fn();

    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        getVoices: () => voices,
        speak: (u: FakeUtterance) => {
          spokenUtterances.push(u);
          u.onstart?.();
        },
        cancel: cancelSpy,
        addEventListener: (event: string, cb: () => void) => {
          listeners[event] = [...(listeners[event] ?? []), cb];
        },
        removeEventListener: (event: string, cb: () => void) => {
          listeners[event] = (listeners[event] ?? []).filter((fn) => fn !== cb);
        },
      },
    });
    Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', {
      configurable: true,
      value: FakeUtterance,
    });
  });

  afterEach(() => {
    cleanup();
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: originalSpeechSynthesis,
    });
    Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', {
      configurable: true,
      value: originalUtterance,
    });
    vi.restoreAllMocks();
  });

  it('đợi sự kiện voiceschanged và chọn giọng vi-VN khi trình duyệt nạp xong', async () => {
    voices = [fakeVoice('en-US', 'English US')];
    render(<SpeakHarness text="Xin chào ứng viên" />);

    expect(screen.getByTestId('has-vi').textContent).toBe('false');
    expect(screen.getByTestId('voice-name').textContent).toBe('none');

    // Khi không có giọng tiếng Việt thì không gọi speechSynthesis.speak
    act(() => {
      screen.getByText('Đọc').click();
    });
    expect(spokenUtterances).toHaveLength(0);

    // Trình duyệt bắn sự kiện voiceschanged kèm giọng vi-VN
    voices = [fakeVoice('en-US', 'English US'), fakeVoice('vi-VN', 'An (Vietnamese)')];
    act(() => {
      for (const cb of listeners['voiceschanged'] ?? []) cb();
    });

    expect(screen.getByTestId('has-vi').textContent).toBe('true');
    expect(screen.getByTestId('voice-name').textContent).toBe('An (Vietnamese)');

    act(() => {
      screen.getByText('Đọc').click();
    });
    expect(spokenUtterances).toHaveLength(1);
    expect(spokenUtterances[0]?.voice?.lang).toBe('vi-VN');
    expect(screen.getByTestId('speaking').textContent).toBe('true');

    act(() => {
      screen.getByText('Dừng').click();
    });
    expect(cancelSpy).toHaveBeenCalled();
    expect(screen.getByTestId('speaking').textContent).toBe('false');
  });
});
