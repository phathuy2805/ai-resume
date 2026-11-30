import { act, cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import InterviewRoomPage from './InterviewRoomPage';

const pageMocks = vi.hoisted(() => ({ socketResult: {} as Record<string, unknown> }));

vi.mock('@/hooks/useInterviewSocket', () => ({
  useInterviewSocket: () => pageMocks.socketResult,
}));
vi.mock('@/hooks/useInterviewTranscript', () => ({
  useInterviewTranscript: () => pageMocks.socketResult.transcriptResult,
}));
vi.mock('@/hooks/useCurrentUser', () => ({
  useCurrentUser: () => ({
    user: { id: 'candidate-1', role: 'CANDIDATE' },
    isLoading: false,
    error: null,
  }),
}));
vi.mock('@/hooks/useMyApplications', () => ({
  useMyApplications: () => ({
    data: [
      {
        id: 'application-1',
        interviewId: 'interview-1',
        job: { id: 'job-1', title: 'Backend Engineer' },
      },
    ],
  }),
}));
vi.mock('@/hooks/useJobs', () => ({
  useJob: () => ({ data: { title: 'Backend Engineer', interviewQuestionCount: 2 } }),
}));

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/candidate/interviews/interview-1']}>
      <Routes>
        <Route path="/candidate/interviews/:interviewId" element={<InterviewRoomPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

function makeState(
  phase: 'NOT_STARTED' | 'IN_PROGRESS' | 'SUBMITTED' | 'EXPIRED',
  extra: Record<string, unknown> = {},
) {
  return {
    interviewId: 'interview-1',
    status:
      phase === 'IN_PROGRESS'
        ? 'INTERVIEWING'
        : phase === 'SUBMITTED'
          ? 'EVALUATED'
          : 'INTERVIEW_INVITED',
    phase,
    inviteExpiresAt: '2026-12-05T10:00:00Z',
    sessionExpiresAt: null,
    expiresAt: '2026-12-05T10:00:00Z',
    isExpired: phase === 'EXPIRED',
    recordingConsentAt: null,
    startedAt: null,
    completedAt: null,
    transcriptStatus: 'NONE',
    processingDelayed: false,
    totalQuestions: 2,
    currentQuestion: null,
    answeredTurns: [],
    ...extra,
  };
}

const originalMediaRecorder = globalThis.MediaRecorder;
const originalMediaDevices = navigator.mediaDevices;
const originalSpeechSynthesis = window.speechSynthesis;
const originalUtterance = globalThis.SpeechSynthesisUtterance;

beforeEach(() => {
  pageMocks.socketResult = {
    state: makeState('NOT_STARTED'),
    error: null,
    isConnected: true,
    isReconnecting: false,
    isPreparing: false,
    isSubmitting: false,
    requestState: vi.fn(),
    startInterview: vi.fn(),
    submitTextAnswer: vi.fn(() => true),
    submitVoiceAnswer: vi.fn(() => true),
    transcriptResult: {
      data: undefined,
      isPending: true,
      isError: false,
      isNotFound: false,
    },
  };
});

afterEach(() => {
  cleanup();
  Object.defineProperty(globalThis, 'MediaRecorder', {
    configurable: true,
    value: originalMediaRecorder,
  });
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: originalMediaDevices,
  });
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

describe('InterviewRoomPage', () => {
  it('renders the introduction and moves to consent and microphone preparation', () => {
    renderPage();
    expect(screen.getByText('Backend Engineer')).toBeDefined();
    expect(screen.getByText('Hạn tham gia (7 ngày từ khi mời)')).toBeDefined();
    expect(screen.getByText('15 phút (nên dành khoảng 7 phút mỗi câu)')).toBeDefined();
    expect(screen.getByText('Tính từ câu hỏi đầu tiên; mất kết nối đồng hồ vẫn chạy')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }));
    expect(screen.getByLabelText(/Tôi đồng ý cho AI/)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Bắt đầu phỏng vấn' }).hasAttribute('disabled')).toBe(
      true,
    );
    fireEvent.click(screen.getByLabelText(/Tôi đồng ý cho AI/));
    expect(screen.getByRole('button', { name: 'Bắt đầu phỏng vấn' }).hasAttribute('disabled')).toBe(
      false,
    );
  });

  it('shows the active question and submits text without allowing paste', () => {
    const submitTextAnswer = vi.fn(() => true);
    pageMocks.socketResult = {
      ...pageMocks.socketResult,
      state: makeState('IN_PROGRESS', {
        currentQuestion: { turnId: 'turn-1', order: 1, total: 2, text: 'Mô tả một dự án.' },
      }),
      submitTextAnswer,
    };
    renderPage();
    expect(screen.queryByRole('timer')).toBeNull();
    const textarea = screen.getByLabelText('Câu trả lời của bạn');
    const pasteEvent = createEvent.paste(textarea, {
      clipboardData: { getData: () => 'pasted' },
    });
    expect(fireEvent(textarea, pasteEvent)).toBe(false);

    fireEvent.change(textarea, { target: { value: 'Tôi đã xây dựng dịch vụ.' } });
    fireEvent.click(screen.getByRole('button', { name: /Gửi câu trả lời/ }));
    expect(submitTextAnswer).toHaveBeenCalledWith('Tôi đã xây dựng dịch vụ.');
  });

  it('hiện đồng hồ đếm ngược tới hạn hoàn thành phiên khi đang phỏng vấn', () => {
    pageMocks.socketResult = {
      ...pageMocks.socketResult,
      state: makeState('IN_PROGRESS', {
        sessionExpiresAt: new Date(Date.now() + 3 * 3600 * 1000).toISOString(),
        currentQuestion: { turnId: 'turn-1', order: 1, total: 2, text: 'Mô tả một dự án.' },
      }),
    };
    renderPage();
    expect(screen.getByRole('timer').textContent).toMatch(/Còn lại\s*0[23]:\d{2}:\d{2}/);
  });

  it('gợi ý thời gian mỗi câu theo thời lượng phiên và số câu', () => {
    pageMocks.socketResult = {
      ...pageMocks.socketResult,
      state: makeState('IN_PROGRESS', {
        sessionDurationMinutes: 15,
        totalQuestions: 5,
        sessionExpiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
        currentQuestion: { turnId: 'turn-1', order: 1, total: 5, text: 'Mô tả một dự án.' },
      }),
    };
    renderPage();
    expect(screen.getByText(/nên dành khoảng 3 phút cho mỗi câu/)).toBeTruthy();
  });

  it('hết giờ khi đang gõ chữ thì tự gửi phần đã gõ và khóa ô nhập', () => {
    vi.useFakeTimers();
    try {
      const submitTextAnswer = vi.fn(() => true);
      const requestState = vi.fn();
      pageMocks.socketResult = {
        ...pageMocks.socketResult,
        state: makeState('IN_PROGRESS', {
          sessionDurationMinutes: 15,
          sessionExpiresAt: new Date(Date.now() + 2000).toISOString(),
          currentQuestion: { turnId: 'turn-1', order: 1, total: 2, text: 'Mô tả một dự án.' },
        }),
        submitTextAnswer,
        requestState,
      };
      renderPage();
      const textarea = screen.getByLabelText('Câu trả lời của bạn');
      fireEvent.change(textarea, { target: { value: 'Câu trả lời còn dở' } });
      expect(submitTextAnswer).not.toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(3000);
      });

      expect(submitTextAnswer).toHaveBeenCalledTimes(1);
      expect(submitTextAnswer).toHaveBeenCalledWith('Câu trả lời còn dở');
      expect(requestState).toHaveBeenCalled();
      expect(screen.getByText(/Đã hết thời gian làm bài/)).toBeTruthy();
      expect(screen.getByLabelText('Câu trả lời của bạn').hasAttribute('disabled')).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('tự đọc câu hỏi vi-VN, hỗ trợ chế độ giọng nói, và chuyển qua lại với chữ trong cùng một phiên', () => {
    const speakSpy = vi.fn();
    const cancelSpy = vi.fn();
    Object.defineProperty(globalThis, 'MediaRecorder', {
      configurable: true,
      value: class {
        static isTypeSupported = () => true;
      },
    });
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn() },
    });
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        getVoices: () => [
          {
            default: false,
            lang: 'vi-VN',
            localService: true,
            name: 'Linh',
            voiceURI: 'Linh',
          },
        ],
        speak: speakSpy,
        cancel: cancelSpy,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
    });
    Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', {
      configurable: true,
      value: class {
        text: string;
        constructor(text: string) {
          this.text = text;
        }
      },
    });

    pageMocks.socketResult = {
      ...pageMocks.socketResult,
      state: makeState('IN_PROGRESS', {
        currentQuestion: { turnId: 'turn-1', order: 1, total: 2, text: 'Hãy giới thiệu bản thân.' },
      }),
    };

    renderPage();

    // Đọc câu hỏi vi-VN + có nút Nghe lại + mặc định vào chế độ giọng nói
    expect(speakSpy).toHaveBeenCalledTimes(1);
    const replayBtn = screen.getByRole('button', { name: /Nghe lại/ });
    expect(screen.getByRole('button', { name: /Bắt đầu ghi âm/ })).toBeDefined();
    expect(screen.queryByRole('textbox')).toBeNull();

    fireEvent.click(replayBtn);
    expect(speakSpy).toHaveBeenCalledTimes(2);

    // Chuyển sang trả lời bằng chữ rồi chuyển ngược lại giọng nói (trộn 2 chế độ)
    fireEvent.click(screen.getByRole('button', { name: /Chuyển sang trả lời bằng chữ/ }));
    expect(cancelSpy).toHaveBeenCalled();
    expect(screen.getByLabelText('Câu trả lời của bạn')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /Trả lời bằng giọng nói/ }));
    expect(screen.getByRole('button', { name: /Bắt đầu ghi âm/ })).toBeDefined();
  });

  it('ẩn nút Nghe lại và chỉ hiện chữ khi trình duyệt không có giọng tiếng Việt', () => {
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        getVoices: () => [
          {
            default: true,
            lang: 'en-US',
            localService: true,
            name: 'Samantha',
            voiceURI: 'Samantha',
          },
        ],
        speak: vi.fn(),
        cancel: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
    });

    pageMocks.socketResult = {
      ...pageMocks.socketResult,
      state: makeState('IN_PROGRESS', {
        currentQuestion: { turnId: 'turn-1', order: 1, total: 2, text: 'Câu hỏi mẫu?' },
      }),
    };

    renderPage();
    expect(screen.getByText('Câu hỏi mẫu?')).toBeDefined();
    expect(screen.queryByRole('button', { name: /Nghe lại/ })).toBeNull();
  });

  it('renders submitted interview transcript and no-speech fallback', () => {
    pageMocks.socketResult = {
      ...pageMocks.socketResult,
      state: makeState('SUBMITTED'),
      transcriptResult: {
        data: {
          status: 'READY',
          turns: [
            {
              order: 1,
              question: 'Bạn hãy giới thiệu.',
              source: 'VOICE',
              answerText: null,
              transcriptStatus: 'NO_SPEECH',
            },
          ],
        },
        isPending: false,
        isError: false,
        isNotFound: false,
      },
    };
    renderPage();
    expect(screen.getByText('Bạn đã hoàn thành phỏng vấn')).toBeDefined();
    expect(screen.getByText('Không nghe thấy lời nói')).toBeDefined();
  });

  it('falls back to the socket state when transcript endpoint fails', () => {
    pageMocks.socketResult = {
      ...pageMocks.socketResult,
      state: makeState('SUBMITTED', {
        answeredTurns: [
          {
            turnId: 'turn-1',
            order: 1,
            question: 'Bạn hãy giới thiệu.',
            answerText: 'Tôi là ứng viên.',
            source: 'TEXT',
            transcriptStatus: null,
            askedAt: null,
            answeredAt: '2026-11-28T10:00:00Z',
          },
        ],
      }),
      transcriptResult: {
        data: undefined,
        isPending: false,
        isError: true,
        isNotFound: true,
      },
    };
    renderPage();
    expect(screen.getByText(/Không tải được transcript từ API/)).toBeDefined();
    expect(screen.getByText('Tôi là ứng viên.')).toBeDefined();
  });

  it('shows when a voice answer could not be recognized', () => {
    pageMocks.socketResult = {
      ...pageMocks.socketResult,
      state: makeState('SUBMITTED'),
      transcriptResult: {
        data: {
          status: 'READY',
          turns: [
            {
              order: 1,
              question: 'Bạn hãy giới thiệu.',
              source: 'VOICE',
              answerText: null,
              transcriptStatus: 'FAILED',
            },
          ],
        },
        isPending: false,
        isError: false,
        isNotFound: false,
      },
    };
    renderPage();
    expect(screen.getByText('Chưa nhận dạng được câu trả lời')).toBeDefined();
  });

  it('shows a clear expired state', () => {
    pageMocks.socketResult = { ...pageMocks.socketResult, state: makeState('EXPIRED') };
    renderPage();
    expect(screen.getByText('Đã quá hạn phỏng vấn')).toBeDefined();
  });
});
