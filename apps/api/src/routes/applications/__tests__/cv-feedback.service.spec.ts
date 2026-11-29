import {
  AiConfigError,
  AiRateLimitError,
  type AiClient,
  type CandidateFeedback,
  type FeedbackScreening,
} from '@hireflow/ai';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AiQueueService } from '../../../shared/ai/ai-queue.service.js';
import { ApplicationStatus } from '../../../shared/constants/application-status.enum.js';
import type { ApplicationsRepository, CvFeedbackContext } from '../applications.repository.js';
import { CvFeedbackService } from '../cv-feedback.service.js';
import { buildFallbackCvFeedback } from '../cv-feedback.util.js';

const APP_ID = '44444444-4444-4444-8444-444444444444';
const APP_ID_2 = '55555555-5555-4555-8555-555555555555';
const JOB_ID = '33333333-3333-4333-8333-333333333333';
const HR_ID = '11111111-1111-4111-8111-111111111111';

function makeScreening(): FeedbackScreening {
  return {
    breakdown: {
      requiredSkills: {
        score: 50,
        weight: 35,
        matched: ['TypeScript', 'Node.js'],
        missing: ['NestJS', 'PostgreSQL'],
      },
      preferredSkills: {
        score: 50,
        weight: 10,
        matched: ['Docker'],
        missing: ['Redis'],
      },
      experienceYears: {
        score: 60,
        weight: 15,
        candidateYears: 1,
        requiredYears: 3,
      },
      relevance: {
        score: 55,
        weight: 25,
        comment: 'Ứng viên mới làm dự án nhỏ với Express, chưa có hệ thống backend quy mô lớn.',
      },
      similarity: {
        score: 62,
        weight: 15,
        cosine: 0.72,
      },
      capped: false,
    },
    explanation: {
      strengths: [
        {
          point: 'Có nền tảng lập trình TypeScript và Node.js rõ ràng qua dự án cá nhân',
          quote: 'Xây dựng REST API bằng Node.js và TypeScript',
        },
        {
          point: 'Đạt 80% yêu cầu về Docker so với ngưỡng PASS',
          quote: 'Đóng gói ứng dụng với Docker Compose',
        },
      ],
      gaps: [
        {
          skill: 'NestJS',
          note: 'Chưa có kinh nghiệm thực tế với NestJS trong CV.',
        },
        {
          skill: 'PostgreSQL',
          note: 'Chưa nêu kinh nghiệm thiết kế truy vấn với PostgreSQL.',
        },
      ],
      summary: 'Chưa đạt ngưỡng 70 điểm (REJECT), thiếu NestJS và PostgreSQL.',
    },
  };
}

function makeContext(overrides: Partial<CvFeedbackContext> = {}): CvFeedbackContext {
  const screening = makeScreening();
  return {
    id: APP_ID,
    status: ApplicationStatus.REJECTED,
    candidateFeedback: null,
    screeningResult: {
      breakdown: screening.breakdown as unknown as CvFeedbackContext['screeningResult'] extends {
        breakdown: infer B;
      } | null
        ? B
        : never,
      explanation: screening.explanation as unknown as CvFeedbackContext['screeningResult'] extends {
        explanation: infer E;
      } | null
        ? E
        : never,
    },
    job: {
      title: 'Backend Engineer (NestJS)',
      requiredSkills: ['TypeScript', 'Node.js', 'NestJS', 'PostgreSQL'],
      preferredSkills: ['Docker', 'Redis'],
      minYearsExperience: 3,
      level: 'MIDDLE',
      parsedJd: {
        schemaVersion: 1,
        requiredSkills: ['TypeScript', 'Node.js', 'NestJS', 'PostgreSQL'],
        preferredSkills: ['Docker', 'Redis'],
        minYearsExperience: 3,
        level: 'middle',
        educationRequirement: null,
        responsibilities: ['Phát triển REST API bằng NestJS'],
        domain: 'Backend Engineering',
      },
    },
    ...overrides,
  };
}

const VALID_AI_FEEDBACK: CandidateFeedback = {
  strengths: [
    'Bạn đã xây dựng được nền tảng tốt với TypeScript và Node.js qua các dự án thực hành.',
    'Bạn có tư duy tiếp cận công cụ đóng gói triển khai như Docker.',
  ],
  improvements: [
    'Bạn cần tích lũy thêm kinh nghiệm thực tế với NestJS cho các hệ thống backend có cấu trúc.',
    'Bạn nên rèn luyện thêm kỹ năng thiết kế cơ sở dữ liệu và tối ưu truy vấn với PostgreSQL.',
  ],
  suggestions: [
    'Hãy xây dựng một dự án backend hoàn chỉnh sử dụng NestJS kết hợp PostgreSQL và Prisma.',
    'Bổ sung mô tả cụ thể về vai trò, quy mô dữ liệu và bài toán kỹ thuật bạn đã xử lý vào CV.',
  ],
};

function assertNoInternalLeak(feedback: CandidateFeedback): void {
  const combined = [
    ...feedback.strengths,
    ...feedback.improvements,
    ...feedback.suggestions,
  ].join(' ');
  expect(combined).not.toMatch(/\d+(?:[.,]\d+)?\s*\/\s*10{1,2}(?!\d)/u);
  expect(combined).not.toMatch(/\d+(?:[.,]\d+)?\s*%/u);
  expect(combined).not.toMatch(/\d+(?:[.,]\d+)?\s*điểm(?!\s*(?:mạnh|yếu|cần|nổi|chưa|đáng))/iu);
  expect(combined).not.toMatch(/ngưỡng/iu);
  expect(combined).not.toMatch(/\b(?:PASS|REJECT|CONSIDER)\b/u);
}

describe('CvFeedbackService (W3-BE-04)', () => {
  let repo: {
    findCvFeedbackContext: ReturnType<typeof vi.fn>;
    findRejectedWithoutFeedbackIds: ReturnType<typeof vi.fn>;
    saveCandidateFeedbackIfEmpty: ReturnType<typeof vi.fn>;
  };
  let aiClient: {
    generateStructured: ReturnType<typeof vi.fn>;
    generateText: ReturnType<typeof vi.fn>;
    embed: ReturnType<typeof vi.fn>;
  };
  let aiQueue: AiQueueService;
  let service: CvFeedbackService;

  beforeEach(() => {
    repo = {
      findCvFeedbackContext: vi.fn(),
      findRejectedWithoutFeedbackIds: vi.fn().mockResolvedValue([]),
      saveCandidateFeedbackIfEmpty: vi.fn().mockResolvedValue(true),
    };
    aiClient = {
      generateStructured: vi.fn().mockResolvedValue(VALID_AI_FEEDBACK),
      generateText: vi.fn(),
      embed: vi.fn(),
    };
    aiQueue = new AiQueueService();
    service = new CvFeedbackService(
      repo as unknown as ApplicationsRepository,
      aiClient as unknown as AiClient,
      aiQueue,
      { retryDelayMs: 0 },
    );
  });

  describe('handleApplicationStatusChanged', () => {
    it.each([
      ApplicationStatus.SCREENED,
      ApplicationStatus.SHORTLISTED,
      ApplicationStatus.INTERVIEW_INVITED,
      ApplicationStatus.PASSED,
      ApplicationStatus.FAILED,
    ])('ignores non-REJECTED transition to %s', async (toStatus) => {
      service.handleApplicationStatusChanged({
        applicationId: APP_ID,
        jobId: JOB_ID,
        fromStatus: ApplicationStatus.SCREENED,
        toStatus,
        actorId: HR_ID,
      });

      await service.whenIdle(APP_ID);
      expect(repo.findCvFeedbackContext).not.toHaveBeenCalled();
      expect(aiClient.generateStructured).not.toHaveBeenCalled();
    });

    it('enqueues CV-only feedback generation on REJECTED and saves AI feedback', async () => {
      repo.findCvFeedbackContext.mockResolvedValueOnce(makeContext());

      service.handleApplicationStatusChanged({
        applicationId: APP_ID,
        jobId: JOB_ID,
        fromStatus: ApplicationStatus.SCREENED,
        toStatus: ApplicationStatus.REJECTED,
        actorId: HR_ID,
      });

      await service.whenIdle(APP_ID);

      expect(aiClient.generateStructured).toHaveBeenCalledTimes(1);
      const [prompt] = aiClient.generateStructured.mock.calls[0] as [string];
      expect(prompt).toContain('No interview. The candidate was not selected after the CV round');
      expect(prompt).toContain('Backend Engineer (NestJS)');
      expect(prompt).toContain('NestJS, PostgreSQL');

      expect(repo.saveCandidateFeedbackIfEmpty).toHaveBeenCalledTimes(1);
      expect(repo.saveCandidateFeedbackIfEmpty).toHaveBeenCalledWith(APP_ID, VALID_AI_FEEDBACK);
    });
  });

  describe('retry & fallback behavior', () => {
    it('retries once when first AI attempt fails and saves AI feedback on second attempt', async () => {
      repo.findCvFeedbackContext.mockResolvedValueOnce(makeContext());
      aiClient.generateStructured
        .mockRejectedValueOnce(new AiRateLimitError('429 rate limit'))
        .mockResolvedValueOnce(VALID_AI_FEEDBACK);

      service.enqueue(APP_ID);
      await service.whenIdle(APP_ID);

      expect(aiClient.generateStructured).toHaveBeenCalledTimes(2);
      expect(repo.saveCandidateFeedbackIfEmpty).toHaveBeenCalledWith(APP_ID, VALID_AI_FEEDBACK);
    });

    it('saves leak-free fallback feedback after retry also fails (e.g. invalid GEMINI_API_KEY)', async () => {
      repo.findCvFeedbackContext.mockResolvedValueOnce(makeContext());
      aiClient.generateStructured
        .mockRejectedValueOnce(new AiConfigError('Invalid API key'))
        .mockRejectedValueOnce(new AiConfigError('Invalid API key'));

      service.enqueue(APP_ID);
      await service.whenIdle(APP_ID);

      expect(aiClient.generateStructured).toHaveBeenCalledTimes(2);
      expect(repo.saveCandidateFeedbackIfEmpty).toHaveBeenCalledTimes(1);

      const [, saved] = repo.saveCandidateFeedbackIfEmpty.mock.calls[0] as [
        string,
        CandidateFeedback,
      ];
      expect(saved.strengths).toContain(
        'Có nền tảng lập trình TypeScript và Node.js rõ ràng qua dự án cá nhân',
      );
      expect(saved.improvements.join(' ')).toContain('NestJS');
      expect(saved.improvements.join(' ')).toContain('PostgreSQL');
      expect(saved.suggestions.join(' ')).toMatch(/kinh nghiệm|dự án/iu);
      assertNoInternalLeak(saved);
    });

    it('saves safe fallback without calling Gemini when screeningResult is missing', async () => {
      repo.findCvFeedbackContext.mockResolvedValueOnce(makeContext({ screeningResult: null }));

      service.enqueue(APP_ID);
      await service.whenIdle(APP_ID);

      expect(aiClient.generateStructured).not.toHaveBeenCalled();
      expect(repo.saveCandidateFeedbackIfEmpty).toHaveBeenCalledTimes(1);
      const [, saved] = repo.saveCandidateFeedbackIfEmpty.mock.calls[0] as [
        string,
        CandidateFeedback,
      ];
      expect(saved.strengths.length).toBeGreaterThan(0);
      expect(saved.improvements.length).toBeGreaterThan(0);
      expect(saved.suggestions.length).toBeGreaterThan(0);
      assertNoInternalLeak(saved);
    });
  });

  describe('idempotency, deduplication & startup recovery', () => {
    it('skips when application already has candidateFeedback or is not REJECTED', async () => {
      repo.findCvFeedbackContext.mockResolvedValueOnce(
        makeContext({ candidateFeedback: VALID_AI_FEEDBACK }),
      );
      service.enqueue(APP_ID);
      await service.whenIdle(APP_ID);

      repo.findCvFeedbackContext.mockResolvedValueOnce(
        makeContext({ status: ApplicationStatus.SCREENED }),
      );
      service.enqueue(APP_ID_2);
      await service.whenIdle(APP_ID_2);

      expect(aiClient.generateStructured).not.toHaveBeenCalled();
      expect(repo.saveCandidateFeedbackIfEmpty).not.toHaveBeenCalled();
    });

    it('deduplicates concurrent enqueue calls for the same application', async () => {
      let resolveContext!: (ctx: CvFeedbackContext) => void;
      repo.findCvFeedbackContext.mockReturnValueOnce(
        new Promise<CvFeedbackContext>((resolve) => {
          resolveContext = resolve;
        }),
      );

      service.enqueue(APP_ID);
      service.enqueue(APP_ID);
      resolveContext(makeContext());

      await service.whenIdle(APP_ID);
      expect(repo.findCvFeedbackContext).toHaveBeenCalledTimes(1);
      expect(aiClient.generateStructured).toHaveBeenCalledTimes(1);
    });

    it('re-enqueues all REJECTED applications missing feedback on bootstrap', async () => {
      repo.findRejectedWithoutFeedbackIds.mockResolvedValueOnce([
        { id: APP_ID },
        { id: APP_ID_2 },
      ]);
      repo.findCvFeedbackContext
        .mockResolvedValueOnce(makeContext({ id: APP_ID }))
        .mockResolvedValueOnce(makeContext({ id: APP_ID_2 }));

      await service.onApplicationBootstrap();
      await Promise.all([service.whenIdle(APP_ID), service.whenIdle(APP_ID_2)]);

      expect(repo.saveCandidateFeedbackIfEmpty).toHaveBeenCalledTimes(2);
      expect(repo.saveCandidateFeedbackIfEmpty).toHaveBeenCalledWith(APP_ID, VALID_AI_FEEDBACK);
      expect(repo.saveCandidateFeedbackIfEmpty).toHaveBeenCalledWith(APP_ID_2, VALID_AI_FEEDBACK);
    });

    it('handles DB failure during bootstrap gracefully without throwing', async () => {
      repo.findRejectedWithoutFeedbackIds.mockRejectedValueOnce(new Error('DB offline'));
      await expect(service.onApplicationBootstrap()).resolves.toBeUndefined();
    });
  });

  describe('buildFallbackCvFeedback', () => {
    it('filters leaking strength points and caps improvements cleanly when > 3 skills missing', () => {
      const screening = makeScreening();
      screening.breakdown.requiredSkills.missing = ['NestJS', 'PostgreSQL', 'GraphQL', 'Kafka'];
      screening.explanation.strengths = [
        { point: 'Đạt 85 điểm và vượt ngưỡng PASS', quote: null },
        { point: 'Kinh nghiệm làm việc nhóm tốt trong dự án web', quote: 'Team 5 người' },
      ];

      const feedback = buildFallbackCvFeedback(screening, 'Backend Engineer');

      expect(feedback.strengths).toEqual(['Kinh nghiệm làm việc nhóm tốt trong dự án web']);
      expect(feedback.improvements).toHaveLength(3);
      expect(feedback.improvements.join(' ')).toContain('NestJS');
      expect(feedback.improvements.join(' ')).toContain('PostgreSQL');
      expect(feedback.improvements.join(' ')).toContain('GraphQL, Kafka');
      assertNoInternalLeak(feedback);
    });
  });
});
