import type { BadgeVariant } from '@/components/ui/badge';
import type { Application, ApplicationStatus } from '@/types/applications';

export type AiRecommendation = NonNullable<Application['aiRecommendation']>;

/** Detailed labels & short HR descriptions shown to HR (one per DB status). */
export const HR_STATUS: Record<
  ApplicationStatus,
  { label: string; variant: BadgeVariant; description: string }
> = {
  SUBMITTED: {
    label: 'Đã nộp',
    variant: 'secondary',
    description: 'Ứng viên vừa nộp CV, đang chờ AI tiếp nhận chấm điểm.',
  },
  SCREENING: {
    label: 'Đang chấm điểm',
    variant: 'default',
    description: 'AI đang phân tích kỹ năng và tính điểm phù hợp cho CV.',
  },
  SCREENING_FAILED: {
    label: 'Lỗi chấm điểm',
    variant: 'danger',
    description: 'Quá trình chấm CV gặp sự cố — HR có thể bấm Chấm lại.',
  },
  SCREENED: {
    label: 'Chờ duyệt',
    variant: 'secondary',
    description: 'AI đã chấm xong CV, đang chờ HR duyệt mời phỏng vấn hoặc loại.',
  },
  SHORTLISTED: {
    label: 'Đạt sàng lọc',
    variant: 'success',
    description: 'Hồ sơ đạt yêu cầu vòng lọc CV, sẵn sàng cho bước tiếp theo.',
  },
  REJECTED: {
    label: 'Đã loại',
    variant: 'secondary',
    description: 'HR đã từ chối hồ sơ ở vòng sàng lọc CV.',
  },
  INTERVIEW_INVITED: {
    label: 'Đã mời PV',
    variant: 'default',
    description: 'HR đã duyệt CV và gửi lời mời phỏng vấn AI tới ứng viên.',
  },
  INTERVIEWING: {
    label: 'Đang phỏng vấn',
    variant: 'default',
    description: 'Ứng viên đang thực hiện phiên phỏng vấn AI.',
  },
  EVALUATED: {
    label: 'Đã phỏng vấn',
    variant: 'warning',
    description: 'Đã hoàn thành phỏng vấn AI, chờ HR chốt kết quả cuối cùng.',
  },
  PASSED: {
    label: 'Đạt',
    variant: 'success',
    description: 'Ứng viên đã vượt qua vòng phỏng vấn và được chọn.',
  },
  FAILED: {
    label: 'Không đạt',
    variant: 'danger',
    description: 'Ứng viên chưa đạt yêu cầu sau vòng phỏng vấn.',
  },
};

export const AI_RECOMMENDATION: Record<AiRecommendation, { label: string; variant: BadgeVariant }> =
  {
    PASS: { label: 'Nên chọn', variant: 'success' },
    CONSIDER: { label: 'Cân nhắc', variant: 'warning' },
    REJECT: { label: 'Không phù hợp', variant: 'danger' },
  };

/** Score colour follows the job threshold: green ≥ threshold, amber within 20 below, red otherwise. */
export function scoreTone(score: number, threshold = 70): 'success' | 'warning' | 'danger' {
  if (score >= threshold) return 'success';
  if (score >= threshold - 10) return 'warning';
  return 'danger';
}
