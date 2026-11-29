import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { useRecorder } from './useRecorder';

interface MockMediaRecorderControl {
  mimeType: string;
  state: RecordingState;
  emitData: (size?: number) => void;
  triggerStop: () => void;
}

function RecorderHarness({
  externalAnalyser,
  onBeforeStart,
}: {
  externalAnalyser?: AnalyserNode | null;
  onBeforeStart?: () => void;
}) {
  const rec = useRecorder({ externalAnalyser, onBeforeStart });
  return (
    <div>
      <span data-testid="status">{rec.status}</span>
      <span data-testid="mime">{rec.mimeType}</span>
      <span data-testid="elapsed">{rec.elapsedMs}</span>
      <span data-testid="remaining">{rec.remainingReRecords}</span>
      <span data-testid="can-rerecord">{String(rec.canReRecord)}</span>
      <span data-testid="can-submit">{String(rec.canSubmit)}</span>
      <span data-testid="warning">{rec.warningMessage ?? ''}</span>
      <span data-testid="audio-url">{rec.audioUrl ?? ''}</span>
      <span data-testid="volume">{rec.volume}</span>
      <button type="button" onClick={() => void rec.startRecording()}>
        start
      </button>
      <button type="button" onClick={rec.stopRecording}>
        stop
      </button>
      <button type="button" onClick={() => void rec.reRecord()}>
        rerecord
      </button>
    </div>
  );
}

describe('useRecorder', () => {
  const originalMediaDevices = navigator.mediaDevices;
  const originalMediaRecorder = globalThis.MediaRecorder;
  const originalAudioContext = window.AudioContext;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  let trackStopSpy: ReturnType<typeof vi.fn>;
  let latestRecorder: MockMediaRecorderControl | null = null;
  let supportedMime = 'audio/webm;codecs=opus';
  let analyserFillValue = 180; // Mặc định có âm thanh nói rõ
  let urlCounter = 0;
  let createObjectUrlSpy: ReturnType<typeof vi.fn>;
  let revokeObjectUrlSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-27T10:00:00.000Z'));

    supportedMime = 'audio/webm;codecs=opus';
    analyserFillValue = 180;
    urlCounter = 0;
    latestRecorder = null;
    trackStopSpy = vi.fn();

    createObjectUrlSpy = vi.fn(() => {
      urlCounter += 1;
      return `blob:mock-audio-${urlCounter}`;
    });
    revokeObjectUrlSpy = vi.fn();
    URL.createObjectURL = createObjectUrlSpy as unknown as typeof URL.createObjectURL;
    URL.revokeObjectURL = revokeObjectUrlSpy as unknown as typeof URL.revokeObjectURL;

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn(async () => ({
          getTracks: () => [{ stop: trackStopSpy }],
        })),
      },
    });

    class MockAnalyser {
      fftSize = 256;
      getByteTimeDomainData(arr: Uint8Array) {
        arr.fill(analyserFillValue);
      }
    }

    class MockAudioContext {
      createMediaStreamSource() {
        return { connect: vi.fn() };
      }
      createAnalyser() {
        return new MockAnalyser();
      }
      close = vi.fn(async () => {});
    }

    Object.defineProperty(window, 'AudioContext', {
      configurable: true,
      value: MockAudioContext,
    });

    class MockMediaRecorder {
      static isTypeSupported(mime: string) {
        return mime === supportedMime;
      }

      mimeType: string;
      state: RecordingState = 'inactive';
      ondataavailable: ((e: BlobEvent) => void) | null = null;
      onstop: (() => void) | null = null;
      onerror: (() => void) | null = null;

      constructor(_stream: MediaStream, opts?: MediaRecorderOptions) {
        this.mimeType = opts?.mimeType || supportedMime || 'audio/mp4';
        const stateValue = () => this.state;
        latestRecorder = {
          mimeType: this.mimeType,
          get state() {
            return stateValue();
          },
          emitData: (size = 128) => {
            this.ondataavailable?.({
              data: new Blob([new Uint8Array(size)], { type: this.mimeType }),
            } as BlobEvent);
          },
          triggerStop: () => {
            this.state = 'inactive';
            this.onstop?.();
          },
        };
      }

      start() {
        this.state = 'recording';
      }

      stop() {
        this.state = 'inactive';
        this.ondataavailable?.({
          data: new Blob([new Uint8Array(256)], { type: this.mimeType }),
        } as BlobEvent);
        this.onstop?.();
      }
    }

    Object.defineProperty(globalThis, 'MediaRecorder', {
      configurable: true,
      value: MockMediaRecorder,
    });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: originalMediaDevices,
    });
    Object.defineProperty(globalThis, 'MediaRecorder', {
      configurable: true,
      value: originalMediaRecorder,
    });
    Object.defineProperty(window, 'AudioContext', {
      configurable: true,
      value: originalAudioContext,
    });
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    vi.restoreAllMocks();
  });

  it('chọn audio/mp4 trên Safari và dừng đọc TTS trước khi ghi âm', async () => {
    supportedMime = 'audio/mp4';
    const onBeforeStart = vi.fn();

    render(<RecorderHarness onBeforeStart={onBeforeStart} />);
    expect(screen.getByTestId('mime').textContent).toBe('audio/mp4');

    await act(async () => {
      screen.getByText('start').click();
    });

    expect(onBeforeStart).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('status').textContent).toBe('recording');
    expect(latestRecorder?.mimeType).toBe('audio/mp4');

    await act(async () => {
      vi.advanceTimersByTime(3_000);
    });

    act(() => {
      screen.getByText('stop').click();
    });

    expect(screen.getByTestId('status').textContent).toBe('stopped');
    expect(screen.getByTestId('can-submit').textContent).toBe('true');
    expect(screen.getByTestId('audio-url').textContent).toBe('blob:mock-audio-1');
    expect(trackStopSpy).toHaveBeenCalled();
  });

  it('tự động dừng ghi âm khi chạm mốc 2 phút (120.000ms)', async () => {
    render(<RecorderHarness />);

    await act(async () => {
      screen.getByText('start').click();
    });
    expect(screen.getByTestId('status').textContent).toBe('recording');

    await act(async () => {
      vi.advanceTimersByTime(120_000);
    });

    expect(screen.getByTestId('status').textContent).toBe('stopped');
    expect(screen.getByTestId('elapsed').textContent).toBe('120000');
  });

  it('cảnh báo và chặn gửi khi bản ghi dưới 2 giây hoặc gần như im lặng', async () => {
    render(<RecorderHarness />);

    // Ca 1: Dưới 2 giây
    await act(async () => {
      screen.getByText('start').click();
    });
    await act(async () => {
      vi.advanceTimersByTime(1_000);
    });
    act(() => {
      screen.getByText('stop').click();
    });

    expect(screen.getByTestId('warning').textContent).toBe('Không nghe rõ tiếng, vui lòng ghi lại');
    expect(screen.getByTestId('can-submit').textContent).toBe('false');

    // Ca 2: Trên 2 giây nhưng hoàn toàn im lặng (sample = 128)
    analyserFillValue = 128;
    await act(async () => {
      screen.getByText('rerecord').click();
    });
    await act(async () => {
      vi.advanceTimersByTime(3_500);
    });
    act(() => {
      screen.getByText('stop').click();
    });

    expect(screen.getByTestId('warning').textContent).toBe('Không nghe rõ tiếng, vui lòng ghi lại');
    expect(screen.getByTestId('can-submit').textContent).toBe('false');
    expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:mock-audio-1');
  });

  it('giới hạn ghi âm lại tối đa 3 lần mỗi câu và dùng lại externalAnalyser nếu được truyền', async () => {
    const externalAnalyser = {
      fftSize: 128,
      getByteTimeDomainData: (arr: Uint8Array) => arr.fill(180),
    } as unknown as AnalyserNode;

    render(<RecorderHarness externalAnalyser={externalAnalyser} />);

    await act(async () => {
      screen.getByText('start').click();
    });
    await act(async () => {
      vi.advanceTimersByTime(2_500);
    });
    act(() => {
      screen.getByText('stop').click();
    });
    expect(screen.getByTestId('remaining').textContent).toBe('3');

    for (const expectedRemaining of ['2', '1', '0']) {
      await act(async () => {
        screen.getByText('rerecord').click();
      });
      await act(async () => {
        vi.advanceTimersByTime(2_500);
      });
      act(() => {
        screen.getByText('stop').click();
      });
      expect(screen.getByTestId('remaining').textContent).toBe(expectedRemaining);
    }

    expect(screen.getByTestId('can-rerecord').textContent).toBe('false');
  });
});
