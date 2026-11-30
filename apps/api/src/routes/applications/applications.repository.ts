import { Injectable } from '@nestjs/common';
import type { CandidateFeedback } from '@hireflow/ai';
import { Prisma } from '../../generated/prisma/client.js';
import envConfig from '../../shared/config/env.config.js';
import type { ApplicationStatusChangedPayload } from '../../shared/constants/application-event.constant.js';
import { ApplicationStatus } from '../../shared/constants/application-status.enum.js';
import { isUniqueConstraintPrismaError } from '../../shared/helper.js';
import { ApplicationStateService } from '../../shared/services/application-state.service.js';
import { PrismaService } from '../../shared/services/prisma.service.js';
import { InvalidDecisionStatusException } from './applications.error.js';
import type { GetJobApplicationsQueryType } from './applications.schema.js';

/**
 * Các trường trả cho ứng viên, kèm thông tin tối thiểu của job và interviewId.
 * Dùng select (không include) để không đọc cvText (tới 20.000 ký tự), parsedCv, embedding
 * khi chỉ cần hiển thị danh sách.
 */
export const applicationSummarySelect = {
  id: true,
  status: true,
  cvFileName: true,
  cvSizeBytes: true,
  cvMimeType: true,
  aiRecommendation: true,
  createdAt: true,
  updatedAt: true,
  job: { select: { id: true, title: true } },
} satisfies Prisma.ApplicationSelect;

export type ApplicationSummary = Prisma.ApplicationGetPayload<{
  select: typeof applicationSummarySelect;
}>;

export const myApplicationSelect = {
  ...applicationSummarySelect,
  interview: {
    select: {
      id: true,
      createdAt: true,
      startedAt: true,
      completedAt: true,
      expiresAt: true,
    },
  },
} satisfies Prisma.ApplicationSelect;

export type MyApplicationRow = Prisma.ApplicationGetPayload<{
  select: typeof myApplicationSelect;
}>;

export const hrApplicationListSelect = {
  id: true,
  status: true,
  aiRecommendation: true,
  createdAt: true,
  candidate: { select: { fullName: true } },
  screeningResult: { select: { totalScore: true } },
} satisfies Prisma.ApplicationSelect;

export type HrApplicationListItem = Prisma.ApplicationGetPayload<{
  select: typeof hrApplicationListSelect;
}>;

export const hrApplicationDetailSelect = {
  id: true,
  status: true,
  cvFileName: true,
  cvSizeBytes: true,
  cvMimeType: true,
  aiRecommendation: true,
  screeningError: true,
  hrDecisionAt: true,
  hrNote: true,
  candidateMessage: true,
  createdAt: true,
  updatedAt: true,
  candidate: { select: { id: true, fullName: true, email: true } },
  job: { select: { id: true, title: true, cvPassThreshold: true, createdById: true } },
  screeningResult: {
    select: {
      totalScore: true,
      breakdown: true,
      explanation: true,
      timings: true,
      processingDurationMs: true,
      createdAt: true,
      updatedAt: true,
    },
  },
  hrDecisionBy: { select: { id: true, fullName: true } },
  interview: { select: { id: true, expiresAt: true } },
  statusHistories: {
    orderBy: [{ changedAt: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      fromStatus: true,
      toStatus: true,
      changedById: true,
      reason: true,
      changedAt: true,
    },
  },
} satisfies Prisma.ApplicationSelect;

export type HrApplicationDetail = Prisma.ApplicationGetPayload<{
  select: typeof hrApplicationDetailSelect;
}>;

export interface CreateApplicationData {
  jobId: string;
  candidateId: string;
  cvS3Key: string;
  cvFileName: string;
  cvSizeBytes: number;
  cvMimeType: string;
  cvText: string;
}

export interface FindJobApplicationsParams extends GetJobApplicationsQueryType {
  jobId: string;
}

export interface ApplyDecisionParams {
  applicationId: string;
  hrId: string;
  decision: 'APPROVE' | 'REJECT';
  note?: string;
  candidateMessage?: string;
  interviewDeadlineDays?: number;
}

export interface ApplyDecisionResult {
  id: string;
  status: ApplicationStatus;
  interviewId: string | null;
  interviewExpiresAt: Date | null;
  hrDecisionById: string;
  hrDecisionAt: Date;
  hrNote: string | null;
  candidateMessage: string | null;
  events: ApplicationStatusChangedPayload[];
}

export const cvFeedbackContextSelect = {
  id: true,
  status: true,
  candidateFeedback: true,
  screeningResult: {
    select: {
      breakdown: true,
      explanation: true,
    },
  },
  job: {
    select: {
      title: true,
      requiredSkills: true,
      preferredSkills: true,
      minYearsExperience: true,
      level: true,
      parsedJd: true,
    },
  },
} satisfies Prisma.ApplicationSelect;

export type CvFeedbackContext = Prisma.ApplicationGetPayload<{
  select: typeof cvFeedbackContextSelect;
}>;

export interface JobStatsRow {
  status: string;
  aiRecommendation: string | null;
  hrDecisionAt: Date | null;
  screeningResult: { totalScore: number } | null;
  interview?: {
    result: {
      technicalScore: number;
      communicationScore: number;
      relevanceScore: number;
      evidenceScore: number;
    } | null;
  } | null;
}

@Injectable()
export class ApplicationsRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly applicationStateService: ApplicationStateService,
  ) {}

  /** Lấy cả job đã đóng để phân biệt 404 (không tồn tại) với 409 (đã đóng). */
  findJobForApply(jobId: string) {
    return this.prisma.job.findUnique({
      where: { id: jobId },
      select: { id: true, title: true, status: true },
    });
  }

  findJobOwner(jobId: string) {
    return this.prisma.job.findUnique({
      where: { id: jobId },
      select: { id: true, createdById: true },
    });
  }

  async existsByJobAndCandidate(jobId: string, candidateId: string): Promise<boolean> {
    const found = await this.prisma.application.findUnique({
      where: { unique_application_per_job: { jobId, candidateId } },
      select: { id: true },
    });
    return found !== null;
  }

  /** Hồ sơ của một ứng viên, mới nhất trước (kèm interviewId nếu đã có). */
  findByCandidate(candidateId: string): Promise<MyApplicationRow[]> {
    return this.prisma.application.findMany({
      where: { candidateId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: myApplicationSelect,
    });
  }

  /** Tạo hồ sơ SUBMITTED và 1 dòng lịch sử trạng thái trong cùng transaction. */
  createWithHistory(data: CreateApplicationData): Promise<ApplicationSummary> {
    return this.prisma.$transaction(async (tx) => {
      const application = await tx.application.create({
        data: { ...data, status: ApplicationStatus.SUBMITTED },
        select: applicationSummarySelect,
      });
      await this.applicationStateService.recordInitial(tx, application.id, data.candidateId);
      return application;
    });
  }

  async findByJobForHr({
    jobId,
    status,
    minScore,
    maxScore,
    sort,
    order,
    page,
    limit,
  }: FindJobApplicationsParams): Promise<{ items: HrApplicationListItem[]; total: number }> {
    const hasScoreFilter = minScore !== undefined || maxScore !== undefined;
    const where: Prisma.ApplicationWhereInput = {
      jobId,
      ...(status ? { status } : {}),
      ...(hasScoreFilter
        ? {
            screeningResult: {
              is: {
                totalScore: {
                  ...(minScore !== undefined ? { gte: minScore } : {}),
                  ...(maxScore !== undefined ? { lte: maxScore } : {}),
                },
              },
            },
          }
        : {}),
    };

    const orderBy: Prisma.ApplicationOrderByWithRelationInput[] =
      sort === 'score'
        ? [{ screeningResult: { totalScore: order } }, { createdAt: 'desc' }, { id: 'desc' }]
        : [{ createdAt: order }, { id: order }];

    const [items, total] = await this.prisma.$transaction([
      this.prisma.application.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        select: hrApplicationListSelect,
      }),
      this.prisma.application.count({ where }),
    ]);

    return { items, total };
  }

  findDetailById(id: string): Promise<HrApplicationDetail | null> {
    return this.prisma.application.findUnique({
      where: { id },
      select: hrApplicationDetailSelect,
    });
  }

  findDecisionContext(id: string) {
    return this.prisma.application.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        job: { select: { createdById: true } },
      },
    });
  }

  findCvKeyById(id: string) {
    return this.prisma.application.findUnique({
      where: { id },
      select: {
        id: true,
        cvS3Key: true,
        job: { select: { createdById: true } },
      },
    });
  }

  findCandidateCvKeyById(id: string) {
    return this.prisma.application.findUnique({
      where: { id },
      select: {
        id: true,
        candidateId: true,
        cvS3Key: true,
      },
    });
  }

  async applyDecision({
    applicationId,
    hrId,
    decision,
    note,
    candidateMessage: rawCandidateMessage,
    interviewDeadlineDays,
  }: ApplyDecisionParams): Promise<ApplyDecisionResult | null> {
    const decidedAt = new Date();
    const deadlineDays = interviewDeadlineDays ?? envConfig.INTERVIEW_INVITE_TTL_DAYS;
    const expiresAt = new Date(decidedAt.getTime() + deadlineDays * 24 * 60 * 60 * 1000);
    const hrNote = note && note.length > 0 ? note : null;
    const candidateMessage =
      rawCandidateMessage && rawCandidateMessage.length > 0 ? rawCandidateMessage : null;

    try {
      return await this.prisma.$transaction(async (tx) => {
        const claimed = await tx.application.updateMany({
          where: { id: applicationId, status: ApplicationStatus.SCREENED },
          data: {
            hrDecisionById: hrId,
            hrDecisionAt: decidedAt,
            hrNote,
            candidateMessage,
          },
        });
        if (claimed.count === 0) {
          return null;
        }

        if (decision === 'APPROVE') {
          const shortlisted = await this.applicationStateService.transition(
            applicationId,
            ApplicationStatus.SHORTLISTED,
            { actorId: hrId, reason: hrNote, tx },
          );
          const interview = await tx.interview.create({
            data: { applicationId, expiresAt },
            select: { id: true, expiresAt: true },
          });
          const invited = await this.applicationStateService.transition(
            applicationId,
            ApplicationStatus.INTERVIEW_INVITED,
            { actorId: hrId, reason: 'Tạo phiên phỏng vấn AI', tx },
          );

          return {
            id: applicationId,
            status: ApplicationStatus.INTERVIEW_INVITED,
            interviewId: interview.id,
            hrDecisionById: hrId,
            hrDecisionAt: decidedAt,
            hrNote,
            candidateMessage,
            events: [shortlisted.event, { ...invited.event, candidateMessage }],
            interviewExpiresAt: interview.expiresAt,
          };
        }

        const rejected = await this.applicationStateService.transition(
          applicationId,
          ApplicationStatus.REJECTED,
          { actorId: hrId, reason: hrNote, tx },
        );

        return {
          id: applicationId,
          status: ApplicationStatus.REJECTED,
          interviewId: null,
          hrDecisionById: hrId,
          hrDecisionAt: decidedAt,
          hrNote,
          candidateMessage,
          events: [{ ...rejected.event, candidateMessage }],
          interviewExpiresAt: null,
        };
      });
    } catch (error) {
      if (isUniqueConstraintPrismaError(error)) {
        throw InvalidDecisionStatusException;
      }
      throw error;
    }
  }

  findCvFeedbackContext(id: string): Promise<CvFeedbackContext | null> {
    return this.prisma.application.findUnique({
      where: { id },
      select: cvFeedbackContextSelect,
    });
  }

  findRejectedWithoutFeedbackIds(): Promise<Array<{ id: string }>> {
    return this.prisma.application.findMany({
      where: {
        status: ApplicationStatus.REJECTED,
        candidateFeedback: { equals: Prisma.DbNull },
      },
      select: { id: true },
      orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }],
    });
  }

  async saveCandidateFeedbackIfEmpty(
    applicationId: string,
    feedback: CandidateFeedback,
  ): Promise<boolean> {
    const updated = await this.prisma.application.updateMany({
      where: {
        id: applicationId,
        status: ApplicationStatus.REJECTED,
        candidateFeedback: { equals: Prisma.DbNull },
      },
      data: {
        candidateFeedback: feedback as unknown as Prisma.InputJsonValue,
      },
    });
    return updated.count > 0;
  }

  getJobStatsRows(jobId: string): Promise<JobStatsRow[]> {
    return this.prisma.application.findMany({
      where: { jobId },
      select: {
        status: true,
        aiRecommendation: true,
        hrDecisionAt: true,
        screeningResult: { select: { totalScore: true } },
        interview: {
          select: {
            result: {
              select: {
                technicalScore: true,
                communicationScore: true,
                relevanceScore: true,
                evidenceScore: true,
              },
            },
          },
        },
      },
    });
  }

  async getOverviewStatsDataForHr(hrId: string): Promise<{
    jobs: Array<{
      id: string;
      title: string;
      status: 'OPEN' | 'CLOSED';
      cvPassThreshold: number;
    }>;
    rows: Array<JobStatsRow & { jobId: string }>;
  }> {
    const [jobs, rows] = await Promise.all([
      this.prisma.job.findMany({
        where: { createdById: hrId },
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        select: {
          id: true,
          title: true,
          status: true,
          cvPassThreshold: true,
        },
      }),
      this.prisma.application.findMany({
        where: { job: { createdById: hrId } },
        select: {
          jobId: true,
          status: true,
          aiRecommendation: true,
          hrDecisionAt: true,
          screeningResult: { select: { totalScore: true } },
        },
      }),
    ]);

    return { jobs, rows };
  }
}
