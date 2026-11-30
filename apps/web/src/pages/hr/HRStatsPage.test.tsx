import * as useJobStatsModule from '@/hooks/useJobStats';
import * as useJobsModule from '@/hooks/useJobs';
import { ApiError } from '@/types/api';
import type { ApplicationStatus, JobStats, JobsOverviewStats } from '@/types/applications';
import type { Job } from '@/types/jobs';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import HRStatsPage, { HRJobStatsDetailPage } from './HRStatsPage';

// Recharts' ResponsiveContainer needs ResizeObserver, which jsdom lacks.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const baseJob: Job = {
  id: 'job-1',
  title: 'Backend Engineer',
  description: 'Test job',
  requiredSkills: ['Node.js'],
  preferredSkills: [],
  minYearsExperience: 2,
  status: 'OPEN',
  cvPassThreshold: 65,
  interviewQuestionCount: 3,
  createdById: 'hr-1',
  createdAt: '2026-11-01T00:00:00Z',
  updatedAt: '2026-11-01T00:00:00Z',
};
const closedJob: Job = { ...baseJob, id: 'job-0', title: 'Old Job', status: 'CLOSED' };

const emptyByStatus = (): Record<ApplicationStatus, number> => ({
  SUBMITTED: 0,
  SCREENING: 0,
  SCREENING_FAILED: 0,
  SCREENED: 0,
  SHORTLISTED: 0,
  REJECTED: 0,
  INTERVIEW_INVITED: 0,
  INTERVIEWING: 0,
  EVALUATED: 0,
  PASSED: 0,
  FAILED: 0,
});

const RANGES = [
  '0-9',
  '10-19',
  '20-29',
  '30-39',
  '40-49',
  '50-59',
  '60-69',
  '70-79',
  '80-89',
  '90-100',
];

function makeStats(overrides: Partial<JobStats> = {}): JobStats {
  return {
    totalApplications: 20,
    byStatus: {
      ...emptyByStatus(),
      SUBMITTED: 1,
      SCREENING: 2,
      SCREENING_FAILED: 1,
      SCREENED: 4,
      SHORTLISTED: 1,
      INTERVIEW_INVITED: 3,
      PASSED: 2,
      REJECTED: 6,
    },
    scoreDistribution: RANGES.map((range, index) => ({ range, count: index >= 4 ? 2 : 1 })),
    byRecommendation: { PASS: 8, CONSIDER: 5, REJECT: 3, unrated: 4 },
    aiPassRate: 0.5,
    hrAgreementRate: 0.75,
    ...overrides,
  };
}

type MyJobsReturn = ReturnType<typeof useJobsModule.useMyJobs>;
type JobStatsReturn = ReturnType<typeof useJobStatsModule.useJobStats>;
type OverviewStatsReturn = ReturnType<typeof useJobStatsModule.useJobsOverviewStats>;

function makeOverview(overrides: Partial<JobsOverviewStats> = {}): JobsOverviewStats {
  return {
    totalJobs: 2,
    openJobs: 1,
    closedJobs: 1,
    overall: makeStats({ totalApplications: 25 }),
    byJob: [
      {
        jobId: 'job-1',
        title: 'Backend Engineer',
        status: 'OPEN',
        cvPassThreshold: 65,
        totalApplications: 20,
        pendingReviewCount: 4,
        approvedCount: 6,
        rejectedCount: 6,
        evaluatedCount: 0,
        passedCount: 2,
        failedCount: 0,
        aiPassRate: 0.5,
        hrAgreementRate: 0.75,
      },
      {
        jobId: 'job-0',
        title: 'Old Job',
        status: 'CLOSED',
        cvPassThreshold: 65,
        totalApplications: 5,
        pendingReviewCount: 1,
        approvedCount: 2,
        rejectedCount: 2,
        evaluatedCount: 0,
        passedCount: 1,
        failedCount: 0,
        aiPassRate: 0.4,
        hrAgreementRate: 0.5,
      },
    ],
    ...overrides,
  };
}

function setup({
  jobs = [closedJob, baseJob],
  jobsLoading = false,
  stats = makeStats(),
  statsLoading = false,
  statsError = null as unknown,
  overview = makeOverview(),
}: {
  jobs?: Job[];
  jobsLoading?: boolean;
  stats?: JobStats | undefined;
  statsLoading?: boolean;
  statsError?: unknown;
  overview?: JobsOverviewStats | undefined;
} = {}) {
  vi.spyOn(useJobsModule, 'useMyJobs').mockReturnValue({
    data: jobsLoading
      ? undefined
      : { data: jobs, meta: { page: 1, limit: 100, total: jobs.length, totalPages: 1 } },
    isLoading: jobsLoading,
    isError: false,
    refetch: vi.fn(),
  } as unknown as MyJobsReturn);

  vi.spyOn(useJobStatsModule, 'useJobsOverviewStats').mockReturnValue({
    data: overview,
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  } as unknown as OverviewStatsReturn);

  const statsSpy = vi.spyOn(useJobStatsModule, 'useJobStats').mockReturnValue({
    data: statsLoading || statsError ? undefined : stats,
    isLoading: statsLoading,
    isError: Boolean(statsError),
    error: statsError,
    isPlaceholderData: false,
    refetch: vi.fn(),
  } as unknown as JobStatsReturn);
  return { statsSpy };
}

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{location.pathname + location.search}</div>;
}

function renderPage(url = '/hr/stats/job-1') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route
          path="/hr/stats"
          element={
            <>
              <HRStatsPage />
              <LocationProbe />
            </>
          }
        />
        <Route
          path="/hr/stats/:jobId"
          element={
            <>
              <HRJobStatsDetailPage />
              <LocationProbe />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

const cardValue = (label: string) =>
  within(screen.getByText(label).closest('div.p-5') as HTMLElement).getByText(
    (_, el) => el?.classList.contains('text-page-title') ?? false,
  ).textContent;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('HRStatsPage (Tổng quan) & HRJobStatsDetailPage (Chi tiết)', () => {
  it('trang /hr/stats hiển thị biểu đồ tổng quan toàn hệ thống và click vào 1 job sẽ chuyển sang /hr/stats/:jobId', () => {
    const { statsSpy } = setup();
    renderPage('/hr/stats');

    expect(screen.getByText('Tiến độ tuyển dụng qua từng vòng')).toBeDefined();
    expect(screen.getByText('Phân bố điểm CV (toàn hệ thống)')).toBeDefined();
    expect(screen.queryByText('So sánh kết quả theo từng vị trí')).toBeNull();
    expect(screen.queryByText('Hồ sơ theo trạng thái')).toBeNull();

    fireEvent.click(screen.getByText('Old Job'));
    expect(screen.getByTestId('location').textContent).toBe('/hr/stats/job-0');
    expect(statsSpy).toHaveBeenCalledWith('job-0');
  });

  it('hiện nhánh cây chi tiết khi hover vào từng ô tổng quan (Tổng hồ sơ, Chờ HR xử lý)', () => {
    setup();
    renderPage('/hr/stats');

    fireEvent.mouseEnter(screen.getAllByText('Tổng hồ sơ')[0]);
    expect(screen.getByText('Tổng đậu')).toBeDefined();
    expect(screen.getByText('Tổng rớt')).toBeDefined();

    fireEvent.mouseEnter(screen.getAllByText('Chờ HR xử lý')[0]);
    expect(screen.getByText('Chờ duyệt V1')).toBeDefined();
    expect(screen.getByText('Chờ chốt V2')).toBeDefined();
  });

  it('hiện InfoPopover giải thích nghiệp vụ khi hover/click vào icon thông tin', () => {
    setup();
    renderPage('/hr/stats');

    const infoBtn = screen.getByRole('button', { name: 'Giải thích AI đề xuất đạt' });
    fireEvent.mouseEnter(infoBtn);
    expect(screen.getByText('AI đề xuất đạt & HR đồng ý')).toBeDefined();
  });

  it('tính 4 thẻ số liệu dạng cây và hiển thị biểu đồ radar 4 tiêu chí trên trang chi tiết /hr/stats/:jobId', () => {
    setup({
      stats: makeStats({
        interviewRubricAverage: {
          evaluatedCount: 3,
          benchmark: 60,
          technical: 82,
          communication: 54,
          relevance: 76,
          evidence: 68,
        },
      }),
    });
    renderPage('/hr/stats/job-1');

    expect(cardValue('Tổng hồ sơ')).toBe('20');
    expect(cardValue('Chờ HR xử lý')).toBe('4'); // SCREENED (4) + EVALUATED (0)
    expect(cardValue('Đang phỏng vấn')).toBe('4'); // SHORTLISTED (1) + INTERVIEW_INVITED (3) + INTERVIEWING (0)
    expect(cardValue('AI đề xuất đạt')).toBe('50%');
    expect(screen.getByText('trên 16 hồ sơ đã chấm')).toBeDefined();

    fireEvent.mouseEnter(screen.getByText('Tổng hồ sơ'));
    expect(screen.getByText('Tổng đậu')).toBeDefined();
    expect(screen.getByText('Tổng rớt')).toBeDefined();

    expect(screen.getByText('Năng lực ứng viên theo 4 tiêu chí')).toBeDefined();
    expect(
      screen.getByText('Trung bình 3 ứng viên đã chấm PV so với chuẩn JD (60đ)'),
    ).toBeDefined();
    expect(screen.getByText('Chuyên môn')).toBeDefined();
    expect(screen.getByText('Giao tiếp')).toBeDefined();
  });

  it('hiển thị trạng thái rỗng cho radar 4 tiêu chí khi chưa có ứng viên hoàn tất phỏng vấn', () => {
    setup({ stats: makeStats({ interviewRubricAverage: null }) });
    renderPage('/hr/stats/job-1');

    expect(
      screen.getByText(
        'Chưa có ứng viên hoàn tất phỏng vấn AI để tổng hợp năng lực 4 tiêu chí.',
      ),
    ).toBeDefined();
  });

  it('hiện ngưỡng đạt theo cấu hình của job, không cố định 70', () => {
    setup();
    renderPage('/hr/stats/job-1');

    expect(screen.getByText('Ngưỡng đạt ≥ 65')).toBeDefined();
    expect(screen.getByText('65 điểm')).toBeDefined();
  });

  it('chia đề xuất AI 3 mức, ghi riêng hồ sơ chưa đánh giá và tỷ lệ HR đồng ý', () => {
    setup();
    renderPage('/hr/stats/job-1');

    const pass = screen.getByTestId('recommendation-PASS');
    expect(within(pass).getByText('Nên chọn')).toBeDefined();
    expect(within(pass).getByText('8')).toBeDefined();
    expect(within(pass).getByText('50%')).toBeDefined(); // 8 / (8 + 5 + 3)
    expect(screen.getByText('Chưa đánh giá: 4 hồ sơ')).toBeDefined();
    expect(screen.getByText('75%')).toBeDefined();
  });

  it('hiện "—" khi chưa có dữ liệu tỷ lệ HR đồng ý với AI', () => {
    setup({ stats: makeStats({ hrAgreementRate: null }) });
    renderPage('/hr/stats/job-1');

    expect(screen.getByText('HR đồng ý với AI:', { exact: false }).textContent).toContain('—');
  });

  it('chuyển hướng ?jobId=job-1 sang /hr/stats/job-1', () => {
    setup();
    renderPage('/hr/stats?jobId=job-1');

    expect(screen.getByTestId('location').textContent).toBe('/hr/stats/job-1');
  });

  it('jobId không hợp lệ trên URL thì quay về job mặc định', () => {
    setup();
    renderPage('/hr/stats/not-mine');

    expect(screen.getByTestId('location').textContent).toBe('/hr/stats/job-1');
  });

  it('hiện trạng thái rỗng khi job chưa có hồ sơ', () => {
    setup({
      stats: makeStats({
        totalApplications: 0,
        byStatus: emptyByStatus(),
        scoreDistribution: RANGES.map((range) => ({ range, count: 0 })),
        byRecommendation: { PASS: 0, CONSIDER: 0, REJECT: 0, unrated: 0 },
        aiPassRate: 0,
        hrAgreementRate: null,
      }),
    });
    renderPage('/hr/stats/job-1');

    expect(screen.getByText('Job này chưa có hồ sơ nào')).toBeDefined();
    expect(screen.queryByText('Tổng hồ sơ')).toBeNull();
  });

  it('hiện EmptyState khi HR chưa có tin tuyển dụng', () => {
    setup({ jobs: [] });
    renderPage('/hr/stats');

    expect(screen.getByText('Chưa có tin tuyển dụng nào')).toBeDefined();
  });

  it('hiện skeleton khi đang tải stats', () => {
    setup({ statsLoading: true });
    renderPage('/hr/stats/job-1');

    expect(screen.getByLabelText('Đang tải thống kê')).toBeDefined();
    expect(screen.queryByText('Tổng hồ sơ')).toBeNull();
  });

  it('hiện lỗi kèm nút thử lại khi API stats lỗi', () => {
    setup({
      statsError: new ApiError('Bạn không có quyền xem tin tuyển dụng này', {
        kind: 'http',
        status: 403,
      }),
    });
    renderPage('/hr/stats/job-1');

    expect(screen.getByRole('alert').textContent).toContain(
      'Bạn không có quyền xem tin tuyển dụng này',
    );
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeDefined();
  });
});
