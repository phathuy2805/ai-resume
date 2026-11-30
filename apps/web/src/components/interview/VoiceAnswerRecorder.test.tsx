import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AxiosError, AxiosHeaders, type AxiosAdapter } from 'axios';
import VoiceAnswerRecorder, { type VoiceAnswerRecorderProps } from './VoiceAnswerRecorder';
import { apiClient } from '@/lib/axios';
import type { RecorderStatus, RecordingIssue } from '@/types/interviews';

interface MockRecorderState {
  status: RecorderStatus;
  mimeType: string;
  elapsedMs: number;
  durationMs: number;
  volume: number;
  audioBlob: Blob | null;
  audioUrl: string | null;
  reRecordCount: number;
  remainingReRecords: number;
  maxReRecords: number;
  canReRecord: boolean;
  recordingIssue: RecordingIssue;
  warningMessage: string | null;
  canSubmit: boolean;
  error: string | null;
}

const mockStartRecording = vi.fn(async () => true);
const mockStopRecording = vi.fn();
const mockReRecord = vi.fn(async () => true);
const mockReset = vi.fn();

let recorderState: MockRecorderState;
let capturedOnBeforeStart: (() => void) | undefined;

vi.mock('@/hooks/useRecorder', () => ({
  useRecorder: (opts?: { onBeforeStart?: () => void }) => {
    capturedOnBeforeStart = opts?.onBeforeStart;
    return {
      ...recorderState,
      startRecording: mockStartRecording,
      stopRecording: mockStopRecording,
      reRecord: mockReRecord,
      reset: mockReset,
    };
  },
}));

const originalAdapter = apiClient.defaults.adapter;

describe('VoiceAnswerRecorder', () => {
  beforeEach(() => {
    mockStartRecording.mockClear();
    mockStopRecording.mockClear();
    mockReRecord.mockClear();
    mockReset.mockClear();

    recorderState = {
      status: 'idle',
      mimeType: 'audio/webm;codecs=opus',
      elapsedMs: 0,
      durationMs: 0,
      volume: 0,
      audioBlob: null,
      audioUrl: null,
      reRecordCount: 0,
      remainingReRecords: 3,
      maxReRecords: 3,
      canReRecord: false,
      recordingIssue: null,
      warningMessage: null,
      canSubmit: false,
      error: null,
    };
  });

  afterEach(() => {
    cleanup();
    apiClient.defaults.adapter = originalAdapter;
    vi.restoreAllMocks();
  });

  it('gọi onBeforeRecord khi bắt đầu ghi và không render ô nhập/sửa transcript', () => {
    const onBeforeRecord = vi.fn();
    render(
      <VoiceAnswerRecorder
        interviewId="iv-1"
        turnId="t-1"
        onBeforeRecord={onBeforeRecord}
        onAnswerSubmitted={vi.fn()}
        onSwitchToText={vi.fn()}
      />,
    );

    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByRole('button', { name: /Bắt đầu ghi âm/ })).toBeDefined();

    capturedOnBeforeStart?.();
    expect(onBeforeRecord).toHaveBeenCalledTimes(1);
  });

  it('cho nghe lại blob và khóa nút gửi khi bản ghi dưới 2 giây hoặc gần như im lặng', () => {
    recorderState = {
      ...recorderState,
      status: 'stopped',
      durationMs: 1_200,
      audioBlob: new Blob(['abc'], { type: 'audio/webm' }),
      audioUrl: 'blob:short-1',
      canReRecord: true,
      recordingIssue: 'TOO_SHORT',
      warningMessage: 'Không nghe rõ tiếng, vui lòng ghi lại',
      canSubmit: false,
    };

    render(
      <VoiceAnswerRecorder
        interviewId="iv-1"
        turnId="t-1"
        onAnswerSubmitted={vi.fn()}
        onSwitchToText={vi.fn()}
      />,
    );

    expect(screen.getByLabelText('Nghe lại bản ghi âm').getAttribute('src')).toBe('blob:short-1');
    expect(screen.getByText('Không nghe rõ tiếng, vui lòng ghi lại')).toBeDefined();
    expect(screen.getByRole('button', { name: /Ghi âm lại \(3\/3\)/ })).toBeDefined();
    const submitBtn = screen.getByRole('button', { name: /Gửi câu trả lời/ }) as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(true);
  });

  it('upload audio lên API W3-BE-02, hiện "Đang gửi…", rồi gọi onAnswerSubmitted { turnId, source: VOICE } không có text', async () => {
    const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/webm;codecs=opus' });
    recorderState = {
      ...recorderState,
      status: 'stopped',
      durationMs: 5_000,
      audioBlob: blob,
      audioUrl: 'blob:valid-1',
      canReRecord: true,
      canSubmit: true,
    };

    let resolveRequest!: () => void;
    const adapterSpy = vi.fn<AxiosAdapter>(
      (config) =>
        new Promise((resolve) => {
          resolveRequest = () =>
            resolve({
              data: { data: { audioKey: 'interviews/iv-99/turn-1.webm' } },
              status: 201,
              statusText: 'Created',
              headers: new AxiosHeaders(),
              config,
            });
        }),
    );
    apiClient.defaults.adapter = adapterSpy;

    const onSubmitted = vi.fn<VoiceAnswerRecorderProps['onAnswerSubmitted']>(() => true);
    render(
      <VoiceAnswerRecorder
        interviewId="iv-99"
        turnId="turn-1"
        onAnswerSubmitted={onSubmitted}
        onSwitchToText={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Gửi câu trả lời/ }));

    expect(screen.getByText('Đang gửi…')).toBeDefined();
    await waitFor(() => {
      expect(adapterSpy).toHaveBeenCalledTimes(1);
    });
    const reqConfig = adapterSpy.mock.calls[0]?.[0];
    expect(reqConfig?.url).toBe('/interviews/iv-99/turns/turn-1/audio');
    expect(reqConfig?.data).toBeInstanceOf(FormData);
    expect((reqConfig?.data as FormData).get('audio')).toBeTruthy();

    await act(async () => {
      resolveRequest();
    });

    await waitFor(() => {
      expect(onSubmitted).toHaveBeenCalledTimes(1);
    });
    expect(onSubmitted).toHaveBeenCalledWith(
      { turnId: 'turn-1', source: 'VOICE' },
      { audioKey: 'interviews/iv-99/turn-1.webm' },
    );
    expect('text' in onSubmitted.mock.calls[0][0]).toBe(false);
  });

  it('hết giờ khi đang ghi âm thì tự dừng, rồi tự gửi bản ghi một lần', async () => {
    recorderState = { ...recorderState, status: 'recording', elapsedMs: 30_000 };
    const adapterSpy = vi.fn<AxiosAdapter>(async (config) => ({
      data: { data: { audioKey: 'interviews/iv-99/turn-1.webm' } },
      status: 201,
      statusText: 'Created',
      headers: new AxiosHeaders(),
      config,
    }));
    apiClient.defaults.adapter = adapterSpy;
    const onSubmitted = vi.fn<VoiceAnswerRecorderProps['onAnswerSubmitted']>(() => true);
    const props: VoiceAnswerRecorderProps = {
      interviewId: 'iv-99',
      turnId: 'turn-1',
      onAnswerSubmitted: onSubmitted,
      onSwitchToText: vi.fn(),
    };

    const { rerender } = render(<VoiceAnswerRecorder {...props} />);
    expect(mockStopRecording).not.toHaveBeenCalled();

    rerender(<VoiceAnswerRecorder {...props} timeUp />);
    expect(mockStopRecording).toHaveBeenCalledTimes(1);
    expect(adapterSpy).not.toHaveBeenCalled();

    // Recorder dừng xong → có blob hợp lệ → tự gửi.
    recorderState = {
      ...recorderState,
      status: 'stopped',
      durationMs: 30_000,
      audioBlob: new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/webm;codecs=opus' }),
      audioUrl: 'blob:valid-2',
      canReRecord: true,
      canSubmit: true,
    };
    rerender(<VoiceAnswerRecorder {...props} timeUp />);

    await waitFor(() => {
      expect(onSubmitted).toHaveBeenCalledTimes(1);
    });
    expect(adapterSpy).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole('button', { name: /Ghi âm lại/ }).hasAttribute('disabled'),
    ).toBe(true);
  });

  it('hết giờ khi chưa ghi âm thì khóa nút bắt đầu ghi âm', () => {
    render(
      <VoiceAnswerRecorder
        interviewId="iv-99"
        turnId="turn-1"
        onAnswerSubmitted={vi.fn()}
        onSwitchToText={vi.fn()}
        timeUp
      />,
    );
    expect(
      screen.getByRole('button', { name: /Bắt đầu ghi âm/ }).hasAttribute('disabled'),
    ).toBe(true);
  });

  it('lỗi 2 lần liên tiếp gợi ý chuyển sang chữ; lỗi 429 gợi ý ngay; 409 TURN_NOT_CURRENT đồng bộ lại state', async () => {
    const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/mp4' });
    recorderState = {
      ...recorderState,
      status: 'stopped',
      durationMs: 4_000,
      audioBlob: blob,
      audioUrl: 'blob:retry-1',
      canReRecord: true,
      canSubmit: true,
    };

    let attempt = 0;
    const adapterSpy = vi.fn<AxiosAdapter>(async (config) => {
      attempt += 1;
      if (attempt <= 2) {
        throw new AxiosError('Network Error', 'ERR_NETWORK', config);
      }
      if (attempt === 3) {
        throw new AxiosError('Conflict', 'ERR_BAD_REQUEST', config, undefined, {
          status: 409,
          statusText: 'Conflict',
          headers: new AxiosHeaders(),
          config,
          data: { code: 'TURN_NOT_CURRENT', message: 'Chỉ được gửi ghi âm cho câu hỏi hiện tại' },
        });
      }
      throw new AxiosError('Too Many Requests', 'ERR_BAD_REQUEST', config, undefined, {
        status: 429,
        statusText: 'Too Many Requests',
        headers: new AxiosHeaders(),
        config,
        data: { message: 'Vượt quá giới hạn' },
      });
    });
    apiClient.defaults.adapter = adapterSpy;

    const onSwitchToText = vi.fn();
    const onSyncState = vi.fn();
    render(
      <VoiceAnswerRecorder
        interviewId="iv-1"
        turnId="turn-1"
        onAnswerSubmitted={vi.fn()}
        onSwitchToText={onSwitchToText}
        onSyncState={onSyncState}
      />,
    );

    // Lỗi mạng lần 1: cho gửi lại
    fireEvent.click(screen.getByRole('button', { name: /Gửi câu trả lời/ }));
    await waitFor(() => expect(screen.getByText(/Lỗi kết nối mạng/)).toBeDefined());
    expect(screen.queryByText(/nhiều lần liên tiếp/)).toBeNull();

    // Lỗi mạng lần 2: gợi ý chuyển sang chữ
    fireEvent.click(screen.getByRole('button', { name: /Gửi lại câu trả lời/ }));
    await waitFor(() => expect(screen.getByText(/nhiều lần liên tiếp/)).toBeDefined());

    // Lần 3: 409 TURN_NOT_CURRENT → đồng bộ lại state
    fireEvent.click(screen.getByRole('button', { name: /Gửi lại câu trả lời/ }));
    await waitFor(() => expect(onSyncState).toHaveBeenCalledTimes(1));

    // Lần 4: 429 → thông báo lỗi 429 và gợi ý trả lời bằng chữ
    fireEvent.click(screen.getByRole('button', { name: /Gửi lại câu trả lời/ }));
    await waitFor(() => expect(screen.getByText(/lỗi 429/)).toBeDefined());

    fireEvent.click(screen.getByRole('button', { name: /Chuyển sang trả lời bằng chữ/ }));
    expect(onSwitchToText).toHaveBeenCalledTimes(1);
  });
});
