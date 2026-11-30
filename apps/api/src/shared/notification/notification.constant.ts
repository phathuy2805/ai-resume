import { ApplicationStatus } from '../constants/application-status.enum.js';

export const DEMO_EMAIL_DOMAIN = '@example.com';
export const DEFAULT_MAIL_RETRY_DELAY_MS = 1000;
export const DEFAULT_INTERVIEW_DEADLINE_DAYS = 7;
export const INTERVIEW_COMPLETED_EVENT = 'interview.completed';

export const MAIL_SERVICE_OPTIONS = Symbol('MAIL_SERVICE_OPTIONS');

/**
 * Chỉ gửi email kết quả Đậu/Rớt ở vòng xét duyệt CV (`INTERVIEW_INVITED`, `REJECTED`).
 * Kết quả cuối vòng phỏng vấn (`PASSED`, `FAILED`) hiển thị trực tiếp trên web để ứng viên
 * quay lại tương tác và xem phản hồi chi tiết.
 */
export const NOTIFIABLE_APPLICATION_STATUSES: ReadonlySet<ApplicationStatus> = new Set([
  ApplicationStatus.INTERVIEW_INVITED,
  ApplicationStatus.REJECTED,
]);
