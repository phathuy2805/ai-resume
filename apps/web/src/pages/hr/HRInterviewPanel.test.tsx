import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as interviewHooks from '@/hooks/useInterviewEvaluation';
import { ApiError } from '@/types/api';
import type { ApplicationInterview } from '@/types/interviewEvaluation';
import HRInterviewPanel from './HRInterviewPanel';

const interview: ApplicationInterview = {
  interviewId: 'interview-1',
  applicationId: 'application-1',
  status: 'EVALUATED',
  phase: 'EVALUATED',
  expiresAt: null,
  inviteExpiresAt: '2026-12-01T10:00:00Z',
  sessionExpiresAt: null,
  isExpired: false,
  recordingConsentAt: null,
  startedAt: '2026-11-29T10:00:00Z',
  completedAt: '2026-11-29T10:10:00Z',
  transcriptS3Key: null,
  evaluationError: null,
  passThreshold: 70,
  rubricWeights: {},
  turns: [
    {
      id: 'turn-1',
      orderIndex: 1,
      question: 'Hãy mô tả kinh nghiệm của bạn.',
      questionType: null,
      targetSkill: null,
      answerText: 'Tôi đã xây dựng dịch vụ tuyển dụng.',
      source: 'TEXT',
      transcriptStatus: null,
      transcriptEdited: false,
      askedAt: '2026-11-29T10:01:00Z',
      answeredAt: '2026-11-29T10:02:00Z',
      durationSec: 60,
      isEmpty: false,
      audioUrl: null,
    },
  ],
  result: {
    technicalScore: 80,
    communicationScore: 75,
    relevanceScore: 70,
    evidenceScore: 65,
    totalScore: 73,
    feedbackSummary: 'Ứng viên có nền tảng phù hợp.',
    evidenceQuotes: {
      technical: { comment: 'Nắm kiến thức tốt.', quotes: ['Tôi đã xây dựng API.'] },
      communication: { comment: 'Trình bày rõ ràng.', quotes: [] },
      relevance: { comment: 'Có kinh nghiệm liên quan.', quotes: [] },
      evidence: { comment: 'Một số ý cần thêm ví dụ.', quotes: [] },
    },
    aiRecommendation: 'REJECT',
    candidateFeedback: { strengths: [], improvements: [], suggestions: [] },
    decisionBy: null,
    decisionAt: null,
    decisionNote: null,
    candidateMessage: null,
    createdAt: '2026-11-29T10:11:00Z',
  },
};

function setupMocks(data: ApplicationInterview = interview) {
  const decide = vi.fn().mockResolvedValue(undefined);
  const reevaluate = vi.fn();
  vi.spyOn(interviewHooks, 'useApplicationInterview').mockReturnValue({
    data,
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  } as unknown as ReturnType<typeof interviewHooks.useApplicationInterview>);
  vi.spyOn(interviewHooks, 'useDecideInterview').mockReturnValue({
    mutateAsync: decide,
    isPending: false,
  } as unknown as ReturnType<typeof interviewHooks.useDecideInterview>);
  vi.spyOn(interviewHooks, 'useReEvaluateInterview').mockReturnValue({
    mutate: reevaluate,
    isPending: false,
  } as unknown as ReturnType<typeof interviewHooks.useReEvaluateInterview>);
  return { decide, reevaluate };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('HRInterviewPanel', () => {
  it('hiển thị kết quả AI, bằng chứng và chat chỉ đọc', () => {
    setupMocks();
    render(<HRInterviewPanel applicationId="application-1" jobId="job-1" />);

    expect(screen.getByText('Đánh giá AI')).toBeDefined();
    expect(screen.getByText('Ngưỡng đạt: 70')).toBeDefined();
    expect(screen.getByText('Đề xuất AI: Không đạt')).toBeDefined();
    expect(screen.getByText(/Tôi đã xây dựng API/)).toBeDefined();
    expect(screen.getByText('Hãy mô tả kinh nghiệm của bạn.')).toBeDefined();
    expect(screen.getByText('Tôi đã xây dựng dịch vụ tuyển dụng.')).toBeDefined();
    expect(screen.getByText('Chữ')).toBeDefined();
  });

  it('mở hộp thoại quyết định và gửi note cùng candidateMessage sau xác nhận', async () => {
    const { decide } = setupMocks();
    render(<HRInterviewPanel applicationId="application-1" jobId="job-1" />);

    fireEvent.click(screen.getByRole('button', { name: 'Đạt' }));
    expect(screen.getByText('Bạn đang chọn khác đề xuất của AI')).toBeDefined();
    expect(screen.getByText(/Quyết định không thể hoàn tác/)).toBeDefined();
    expect(screen.getByText(/không gửi kết quả Đạt\/Không đạt qua email/)).toBeDefined();
    const note = screen.getByLabelText('Ghi chú nội bộ') as HTMLTextAreaElement;
    const message = screen.getByLabelText(/Lời nhắn gửi ứng viên/) as HTMLTextAreaElement;
    expect(message.maxLength).toBe(500);
    fireEvent.change(note, { target: { value: 'Đạt yêu cầu' } });
    fireEvent.change(message, { target: { value: 'Cảm ơn bạn đã tham gia.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận quyết định' }));

    await waitFor(() =>
      expect(decide).toHaveBeenCalledWith({
        decision: 'PASS',
        note: 'Đạt yêu cầu',
        candidateMessage: 'Cảm ơn bạn đã tham gia.',
      }),
    );
  });

  it('hiển thị trạng thái chờ và không có quyết định trước khi đánh giá xong', () => {
    setupMocks({ ...interview, phase: 'IN_PROGRESS', result: null });
    render(<HRInterviewPanel applicationId="application-1" jobId="job-1" />);

    expect(screen.getByText('Đang phỏng vấn')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Đạt' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Không đạt' })).toBeNull();
  });

  it('hiển thị lỗi đánh giá và cho phép yêu cầu đánh giá lại', () => {
    const { reevaluate } = setupMocks({
      ...interview,
      phase: 'SUBMITTED',
      result: null,
      evaluationError: 'Không thể đánh giá phiên.',
    });
    render(<HRInterviewPanel applicationId="application-1" jobId="job-1" />);

    fireEvent.click(screen.getByRole('button', { name: 'Đánh giá lại' }));
    expect(screen.getByText('Không thể đánh giá phiên.')).toBeDefined();
    expect(reevaluate).toHaveBeenCalledWith('interview-1');
  });

  it('hiển thị "Chưa tới giai đoạn phỏng vấn" thay vì lỗi khi hồ sơ chưa có phiên phỏng vấn (404)', () => {
    vi.spyOn(interviewHooks, 'useApplicationInterview').mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      error: new ApiError('Chưa có phiên phỏng vấn', {
        kind: 'http',
        status: 404,
        code: 'INTERVIEW_NOT_FOUND',
      }),
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof interviewHooks.useApplicationInterview>);
    vi.spyOn(interviewHooks, 'useDecideInterview').mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof interviewHooks.useDecideInterview>);
    vi.spyOn(interviewHooks, 'useReEvaluateInterview').mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof interviewHooks.useReEvaluateInterview>);

    render(
      <HRInterviewPanel applicationId="application-1" jobId="job-1" applicationStatus="SCREENED" />,
    );

    expect(screen.getByText('Chưa tới giai đoạn phỏng vấn')).toBeDefined();
    expect(screen.queryByText('Không thể tải thông tin phỏng vấn')).toBeNull();
  });
});
