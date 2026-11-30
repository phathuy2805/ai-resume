import type { Explanation, ScoreBreakdown, ScreeningTimings } from '@hireflow/ai';
import {
  AiRecommendation,
  ApplicationStatus,
} from '../../shared/constants/application-status.enum.js';
import envConfig from '../../shared/config/env.config.js';
import type { ApplicationModel } from '../../shared/models/application.model.js';
import {
  computeInterviewPhase,
  computeInviteExpiresAt,
} from '../interviews/interview-phase.util.js';
import type {
  ApplicationSummary,
  ApplyDecisionResult,
  HrApplicationDetail,
  HrApplicationListItem,
  JobStatsRow,
  MyApplicationRow,
} from './applications.repository.js';
import type {
  DecisionResType,
  GetApplicationDetailResType,
  GetJobStatsResType,
  GetJobsOverviewStatsResType,
  JobApplicationListItemType,
  MyApplicationResType,
} from './applications.schema.js';

// ==================== Candidate Mappers ====================

type CandidateApplicationRow = Omit<MyApplicationRow, 'interview'> & {
  interview?: {
    id: string;
    createdAt?: Date;
    startedAt?: Date | null;
    completedAt?: Date | null;
    expiresAt?: Date | null;
  } | null;
};

/**
 * Hồ sơ trả cho ứng viên. Chọn từng trường để không bao giờ lộ cvText, cvS3Key, parsedCv,
 * ghi chú của HR...
 */
export function toApplicationDto(app: ApplicationSummary): ApplicationModel {
  return {
    id: app.id,
    status: app.status as ApplicationStatus,
    job: { id: app.job.id, title: app.job.title },
    cvFileName: app.cvFileName,
    cvSizeBytes: app.cvSizeBytes,
    cvMimeType: app.cvMimeType,
    aiRecommendation: (app.aiRecommendation as AiRecommendation | null) ?? null,
    createdAt: app.createdAt.toISOString(),
    updatedAt: app.updatedAt.toISOString(),
  };
}

export function toMyApplicationDto(app: CandidateApplicationRow): MyApplicationResType {
  const status = app.status as ApplicationStatus;
  let interview: MyApplicationResType['interview'] = null;
  let interviewExpiresAt: string | null = null;

  if (app.interview) {
    const timing = {
      createdAt: app.interview.createdAt ?? app.updatedAt,
      startedAt: app.interview.startedAt ?? null,
      completedAt: app.interview.completedAt ?? null,
      expiresAt: app.interview.expiresAt ?? null,
    };
    const inviteExpiresAt = computeInviteExpiresAt(timing).toISOString();
    interviewExpiresAt = inviteExpiresAt;
    interview = {
      id: app.interview.id,
      phase: computeInterviewPhase(timing, status),
      inviteExpiresAt,
    };
  }

  return {
    ...toApplicationDto(app),
    interviewId: app.interview?.id ?? null,
    interviewExpiresAt,
    interview,
  };
}

// ==================== HR Application List & Detail Mappers ====================

export function toJobApplicationListItem(item: HrApplicationListItem): JobApplicationListItemType {
  return {
    id: item.id,
    candidateName: item.candidate.fullName,
    totalScore: item.screeningResult?.totalScore ?? null,
    aiRecommendation: (item.aiRecommendation as AiRecommendation | null) ?? null,
    status: item.status as ApplicationStatus,
    createdAt: item.createdAt.toISOString(),
  };
}

export function toApplicationDetailDto(app: HrApplicationDetail): GetApplicationDetailResType {
  return {
    id: app.id,
    status: app.status as ApplicationStatus,
    cvFileName: app.cvFileName,
    cvSizeBytes: app.cvSizeBytes,
    cvMimeType: app.cvMimeType,
    aiRecommendation: (app.aiRecommendation as AiRecommendation | null) ?? null,
    screeningError: app.screeningError ?? null,
    candidate: app.candidate,
    job: {
      id: app.job.id,
      title: app.job.title,
      cvPassThreshold: app.job.cvPassThreshold,
    },
    screeningResult: app.screeningResult
      ? (() => {
          const rawTimings = app.screeningResult.timings as unknown as Partial<ScreeningTimings> | null;
          return {
            totalScore: app.screeningResult.totalScore,
            breakdown: app.screeningResult.breakdown as unknown as ScoreBreakdown,
            explanation: app.screeningResult.explanation as unknown as Explanation,
            timings: {
              parseCvMs: rawTimings?.parseCvMs ?? 0,
              embedMs: rawTimings?.embedMs ?? 0,
              scoreMs: rawTimings?.scoreMs ?? 0,
              explainMs: rawTimings?.explainMs ?? 0,
              totalMs: rawTimings?.totalMs ?? app.screeningResult.processingDurationMs ?? 0,
            },
            processingDurationMs: app.screeningResult.processingDurationMs,
            createdAt: app.screeningResult.createdAt.toISOString(),
            updatedAt: app.screeningResult.updatedAt.toISOString(),
          };
        })()
      : null,
    hrDecisionBy: app.hrDecisionBy ?? null,
    hrDecisionAt: app.hrDecisionAt ? app.hrDecisionAt.toISOString() : null,
    hrNote: app.hrNote ?? null,
    candidateMessage: app.candidateMessage ?? null,
    interviewId: app.interview?.id ?? null,
    interviewExpiresAt: app.interview?.expiresAt?.toISOString() ?? null,
    statusHistories: app.statusHistories.map((history) => ({
      id: history.id,
      fromStatus: (history.fromStatus as ApplicationStatus | null) ?? null,
      toStatus: history.toStatus as ApplicationStatus,
      changedById: history.changedById ?? null,
      reason: history.reason ?? null,
      changedAt: history.changedAt.toISOString(),
    })),
    createdAt: app.createdAt.toISOString(),
    updatedAt: app.updatedAt.toISOString(),
  };
}

// ==================== HR Decision Mapper ====================

export function toDecisionDto(result: ApplyDecisionResult): DecisionResType {
  return {
    id: result.id,
    status: result.status,
    interviewId: result.interviewId,
    hrDecisionById: result.hrDecisionById,
    hrDecisionAt: result.hrDecisionAt.toISOString(),
    hrNote: result.hrNote,
    candidateMessage: result.candidateMessage,
    interviewExpiresAt: result.interviewExpiresAt?.toISOString() ?? null,
  };
}

// ==================== HR Job Stats Mapper ====================

const SCORE_RANGES: ReadonlyArray<{ range: string; min: number; max: number }> = [
  { range: '0-9', min: 0, max: 9 },
  { range: '10-19', min: 10, max: 19 },
  { range: '20-29', min: 20, max: 29 },
  { range: '30-39', min: 30, max: 39 },
  { range: '40-49', min: 40, max: 49 },
  { range: '50-59', min: 50, max: 59 },
  { range: '60-69', min: 60, max: 69 },
  { range: '70-79', min: 70, max: 79 },
  { range: '80-89', min: 80, max: 89 },
  { range: '90-100', min: 90, max: 100 },
];

const APPROVED_POST_SCREENING_STATUSES = new Set<string>([
  ApplicationStatus.SHORTLISTED,
  ApplicationStatus.INTERVIEW_INVITED,
  ApplicationStatus.INTERVIEWING,
  ApplicationStatus.EVALUATED,
  ApplicationStatus.PASSED,
  ApplicationStatus.FAILED,
]);

export function toJobStatsDto(rows: JobStatsRow[]): GetJobStatsResType {
  const byStatus = Object.fromEntries(
    Object.values(ApplicationStatus).map((status) => [status, 0]),
  ) as Record<ApplicationStatus, number>;

  const bucketCounts = SCORE_RANGES.map((bucket) => ({
    range: bucket.range,
    count: 0,
  }));

  const byRecommendation = {
    PASS: 0,
    CONSIDER: 0,
    REJECT: 0,
    unrated: 0,
  };

  let screenedCount = 0;
  // Chỉ đếm các hồ sơ HR đã chốt và AI đề xuất rõ PASS/REJECT (bỏ qua CONSIDER)
  let hrAndAiDecidedCount = 0;
  let hrAgreedCount = 0;
  let rubricCount = 0;
  let techSum = 0;
  let commSum = 0;
  let relSum = 0;
  let evSum = 0;

  for (const row of rows) {
    if (row.status in byStatus) {
      byStatus[row.status as ApplicationStatus] += 1;
    }

    const score = row.screeningResult?.totalScore;
    if (typeof score === 'number') {
      screenedCount += 1;
      const bucketIdx = Math.min(Math.floor(score / 10), SCORE_RANGES.length - 1);
      if (bucketIdx >= 0) {
        bucketCounts[bucketIdx].count += 1;
      }
    }

    if (row.aiRecommendation === AiRecommendation.PASS) {
      byRecommendation.PASS += 1;
    } else if (row.aiRecommendation === AiRecommendation.CONSIDER) {
      byRecommendation.CONSIDER += 1;
    } else if (row.aiRecommendation === AiRecommendation.REJECT) {
      byRecommendation.REJECT += 1;
    } else {
      byRecommendation.unrated += 1;
    }

    if (
      row.hrDecisionAt &&
      (row.aiRecommendation === AiRecommendation.PASS ||
        row.aiRecommendation === AiRecommendation.REJECT)
    ) {
      hrAndAiDecidedCount += 1;
      const hrApproved = APPROVED_POST_SCREENING_STATUSES.has(row.status);
      const hrRejected = row.status === ApplicationStatus.REJECTED;
      if (
        (row.aiRecommendation === AiRecommendation.PASS && hrApproved) ||
        (row.aiRecommendation === AiRecommendation.REJECT && hrRejected)
      ) {
        hrAgreedCount += 1;
      }
    }

    const ivRes = row.interview?.result;
    if (ivRes) {
      rubricCount += 1;
      techSum += ivRes.technicalScore;
      commSum += ivRes.communicationScore;
      relSum += ivRes.relevanceScore;
      evSum += ivRes.evidenceScore;
    }
  }

  const avg = (sum: number) =>
    rubricCount > 0 ? Math.round((sum / rubricCount) * 10) / 10 : 0;

  return {
    totalApplications: rows.length,
    byStatus,
    scoreDistribution: bucketCounts,
    byRecommendation,
    aiPassRate: screenedCount > 0 ? Number((byRecommendation.PASS / screenedCount).toFixed(4)) : 0,
    hrAgreementRate:
      hrAndAiDecidedCount > 0 ? Number((hrAgreedCount / hrAndAiDecidedCount).toFixed(4)) : null,
    interviewRubricAverage:
      rubricCount > 0
        ? {
            evaluatedCount: rubricCount,
            benchmark: envConfig.INTERVIEW_PASS_THRESHOLD,
            technical: avg(techSum),
            communication: avg(commSum),
            relevance: avg(relSum),
            evidence: avg(evSum),
          }
        : null,
  };
}

export function toJobsOverviewStatsDto(
  jobs: Array<{ id: string; title: string; status: 'OPEN' | 'CLOSED'; cvPassThreshold: number }>,
  rows: Array<JobStatsRow & { jobId: string }>,
): GetJobsOverviewStatsResType {
  const rowsByJob = new Map<string, JobStatsRow[]>();
  for (const row of rows) {
    const list = rowsByJob.get(row.jobId);
    if (list) list.push(row);
    else rowsByJob.set(row.jobId, [row]);
  }

  let openJobs = 0;
  let closedJobs = 0;

  const byJob = jobs.map((job) => {
    if (job.status === 'OPEN') openJobs += 1;
    else closedJobs += 1;

    const jobStats = toJobStatsDto(rowsByJob.get(job.id) ?? []);
    const s = jobStats.byStatus;
    const approvedCount = Array.from(APPROVED_POST_SCREENING_STATUSES).reduce(
      (sum, key) => sum + (s[key as ApplicationStatus] ?? 0),
      0,
    );

    return {
      jobId: job.id,
      title: job.title,
      status: job.status,
      cvPassThreshold: job.cvPassThreshold,
      totalApplications: jobStats.totalApplications,
      pendingReviewCount: s.SCREENED + s.EVALUATED,
      approvedCount,
      rejectedCount: s.REJECTED,
      evaluatedCount: s.EVALUATED,
      passedCount: s.PASSED,
      failedCount: s.FAILED,
      aiPassRate: jobStats.aiPassRate,
      hrAgreementRate: jobStats.hrAgreementRate,
    };
  });

  return {
    totalJobs: jobs.length,
    openJobs,
    closedJobs,
    overall: toJobStatsDto(rows),
    byJob,
  };
}
