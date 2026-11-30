import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as interviewHooks from '@/hooks/useInterviewEvaluation';
import type { CandidateFeedback } from '@/types/interviewEvaluation';
import CandidateFeedbackPage from './CandidateFeedbackPage';

function setup(data: CandidateFeedback) {
  vi.spyOn(interviewHooks, 'useCandidateFeedback').mockReturnValue({
    data,
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  } as unknown as ReturnType<typeof interviewHooks.useCandidateFeedback>);
}

function renderPage() {
  return render(
    <MemoryRouter>
      <CandidateFeedbackPage />
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('CandidateFeedbackPage', () => {
  it('renders the interview result and candidate-safe feedback without internal data', () => {
    setup({
      status: 'PASSED',
      stage: 'INTERVIEW',
      result: 'PASSED',
      candidateMessage: 'Chúc mừng bạn, chúng tôi sẽ liên hệ.',
      feedback: {
        strengths: ['Tư duy giải quyết vấn đề'],
        improvements: ['Nên bổ sung ví dụ cụ thể'],
        suggestions: ['Luyện tập trình bày dự án'],
      },
    });
    const { container } = renderPage();

    expect(screen.getByText('Đạt vòng phỏng vấn sơ bộ')).toBeDefined();
    expect(screen.getByText(/Bạn đã đạt vòng phỏng vấn sơ bộ/)).toBeDefined();
    expect(screen.getByText('Chúc mừng bạn, chúng tôi sẽ liên hệ.')).toBeDefined();
    expect(screen.getByText('Tư duy giải quyết vấn đề')).toBeDefined();
    expect(screen.getByText('Nên bổ sung ví dụ cụ thể')).toBeDefined();
    expect(screen.getByText('Luyện tập trình bày dự án')).toBeDefined();
    expect(container.textContent).not.toMatch(/điểm số|ngưỡng|ghi chú nội bộ|PASS|REJECT/i);
  });

  it('renders the CV rejection feedback and HR message', () => {
    setup({
      status: 'REJECTED',
      stage: 'CV',
      result: 'REJECTED',
      candidateMessage: 'Cảm ơn bạn đã ứng tuyển.',
      feedback: {
        strengths: ['Kinh nghiệm frontend'],
        improvements: ['Bổ sung thành quả định lượng'],
        suggestions: ['Cập nhật CV theo từng vị trí'],
      },
    });
    renderPage();

    expect(screen.getByText('Hồ sơ chưa phù hợp với vị trí này')).toBeDefined();
    expect(screen.getByText('Cảm ơn bạn đã ứng tuyển.')).toBeDefined();
    expect(screen.getByText('Kinh nghiệm frontend')).toBeDefined();
  });

  it('renders the CV approval result, HR message, prep highlights, and interview CTA', () => {
    setup({
      status: 'INTERVIEW_INVITED',
      stage: 'CV',
      result: 'APPROVED',
      candidateMessage: 'Chào bạn, hẹn gặp ở vòng phỏng vấn AI!',
      interviewId: 'iv-123',
      interviewExpiresAt: '2099-12-01T10:00:00Z',
      feedback: {
        strengths: ['Kinh nghiệm vững với NestJS'],
        improvements: ['Chuẩn bị thêm ví dụ về Redis'],
        suggestions: ['Ôn tập dự án theo cấu trúc STAR'],
      },
    });
    const { container } = renderPage();

    expect(screen.getByText('Hồ sơ đạt vòng xét duyệt CV')).toBeDefined();
    expect(screen.getByText('Chào bạn, hẹn gặp ở vòng phỏng vấn AI!')).toBeDefined();
    expect(screen.getByText('Kinh nghiệm vững với NestJS')).toBeDefined();
    expect(screen.getByRole('link', { name: /Vào phỏng vấn/ }).getAttribute('href')).toBe(
      '/candidate/interviews/iv-123',
    );
    expect(container.textContent).not.toMatch(/điểm số|ngưỡng|ghi chú nội bộ|PASS|REJECT/i);
  });

  it('shows a friendly waiting state when the HR decision is not available', () => {
    setup({ status: 'EVALUATED' });
    renderPage();

    expect(screen.getByText('Đang chờ kết quả')).toBeDefined();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows pending feedback without exposing internal decision details', () => {
    setup({ status: 'FAILED', stage: 'INTERVIEW', result: 'FAILED', feedback: null });
    const { container } = renderPage();

    expect(screen.getByText('Đang chuẩn bị phản hồi…')).toBeDefined();
    expect(container.textContent).not.toMatch(/điểm số|ngưỡng|ghi chú nội bộ|PASS|REJECT/i);
  });
});
