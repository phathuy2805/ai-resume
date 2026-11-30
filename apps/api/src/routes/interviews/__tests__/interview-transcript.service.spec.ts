import { ForbiddenException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AnswerSource, TurnTranscriptStatus } from '../../../generated/prisma/client.js';
import { ApplicationStatus } from '../../../shared/constants/application-status.enum.js';
import {
  InterviewNotFoundForTranscriptException,
  InterviewNotSubmittedException,
} from '../interview-transcript.error.js';
import { InterviewTranscriptService } from '../interview-transcript.service.js';
import {
  INTERVIEW_ERROR_CODES,
  INTERVIEW_SESSION_GRACE_MS,
  INTERVIEW_SESSION_TTL_MS,
} from '../interviews.constant.js';
import type { InterviewSessionRecord, InterviewsRepository } from '../interviews.repository.js';
import type { InterviewsService } from '../interviews.service.js';

const INTERVIEW_ID = '550e8400-e29b-41d4-a716-446655440000';
const CANDIDATE_ID = '11111111-1111-4111-8111-111111111111';
const ANSWERED_AT = new Date();

type Turn = InterviewSessionRecord['turns'][number];

function makeTurn(orderIndex: number, overrides: Partial<Turn> = {}): Turn {
  return {
    id: `turn-${orderIndex}`,
    orderIndex,
    question: `Câu hỏi ${orderIndex}`,
    questionType: 'TECHNICAL',
    targetSkill: 'NestJS',
    answerText: null,
    source: AnswerSource.VOICE,
    transcriptStatus: TurnTranscriptStatus.PENDING,
    transcriptEdited: false,
    audioS3Key: `interviews/x/turn-${orderIndex}.webm`,
    askedAt: ANSWERED_AT,
    answeredAt: ANSWERED_AT,
    ...overrides,
  };
}

/** Phiên đã nộp 1 phút trước. */
function makeSession(turns: Turn[], overrides: Partial<InterviewSessionRecord> = {}) {
  const now = Date.now();
  return {
    id: INTERVIEW_ID,
    applicationId: 'app-1',
    recordingConsentAt: new Date(now - 20 * 60_000),
    startedAt: new Date(now - 20 * 60_000),
    completedAt: new Date(now - 60_000),
    expiresAt: null,
    evaluationError: null,
    createdAt: new Date(now - 60 * 60_000),
    application: {
      id: 'app-1',
      jobId: 'job-1',
      candidateId: CANDIDATE_ID,
      status: ApplicationStatus.INTERVIEWING,
      parsedCv: null,
      job: null,
      screeningResult: null,
    },
    turns,
    ...overrides,
  } as unknown as InterviewSessionRecord;
}

describe('InterviewTranscriptService.getCandidateTranscript', () => {
  let interviewsService: {
    assertInterviewOwnerForHttp: ReturnType<typeof vi.fn>;
    autoCompleteIfSessionExpired: ReturnType<typeof vi.fn>;
  };
  let repo: { findSessionById: ReturnType<typeof vi.fn> };
  let service: InterviewTranscriptService;

  beforeEach(() => {
    interviewsService = {
      assertInterviewOwnerForHttp: vi.fn().mockResolvedValue({}),
      autoCompleteIfSessionExpired: vi.fn().mockResolvedValue(true),
    };
    repo = { findSessionById: vi.fn() };
    service = new InterviewTranscriptService(
      interviewsService as unknown as InterviewsService,
      repo as unknown as InterviewsRepository,
    );
  });

  const get = () => service.getCandidateTranscript(INTERVIEW_ID, CANDIDATE_ID);

  it('không phải chủ phiên → 403 của assertInterviewOwnerForHttp', async () => {
    interviewsService.assertInterviewOwnerForHttp.mockRejectedValue(
      new ForbiddenException({ code: INTERVIEW_ERROR_CODES.FORBIDDEN, message: 'x' }),
    );
    await expect(get()).rejects.toBeInstanceOf(ForbiddenException);
    expect(repo.findSessionById).not.toHaveBeenCalled();
  });

  it('không tìm thấy phiên → 404', async () => {
    repo.findSessionById.mockResolvedValue(null);
    await expect(get()).rejects.toBe(InterviewNotFoundForTranscriptException);
  });

  it.each([
    ['chưa bắt đầu', { startedAt: null, completedAt: null }],
    ['đang phỏng vấn', { completedAt: null }],
  ])('phiên %s → 409 INVALID_STATE', async (_name, overrides) => {
    repo.findSessionById.mockResolvedValue(makeSession([makeTurn(1)], overrides));
    await expect(get()).rejects.toBe(InterviewNotSubmittedException);
  });

  it('quá thời lượng phiên + ân hạn mà chưa đóng → tự đóng phiên rồi trả transcript', async () => {
    const expired = makeSession([makeTurn(1)], {
      startedAt: new Date(Date.now() - INTERVIEW_SESSION_TTL_MS - INTERVIEW_SESSION_GRACE_MS - 1000),
      completedAt: null,
    });
    const closed = makeSession([makeTurn(1)], { completedAt: new Date() });
    repo.findSessionById.mockResolvedValueOnce(expired).mockResolvedValueOnce(closed);

    const result = await get();

    expect(interviewsService.autoCompleteIfSessionExpired).toHaveBeenCalledWith(INTERVIEW_ID);
    expect(result.status).toBe('PROCESSING');
  });

  it('còn câu PENDING hoặc chưa xử lý → PROCESSING; câu chưa có chữ trả answerText null', async () => {
    repo.findSessionById.mockResolvedValue(
      makeSession([
        makeTurn(1, { transcriptStatus: TurnTranscriptStatus.DONE, answerText: 'Câu 1' }),
        makeTurn(2, { transcriptStatus: TurnTranscriptStatus.PENDING }),
        makeTurn(3, { answeredAt: null, audioS3Key: null, transcriptStatus: null }),
      ]),
    );

    const result = await get();

    expect(result.status).toBe('PROCESSING');
    expect(result.turns.map((t) => t.answerText)).toEqual(['Câu 1', null, null]);
  });

  it('xong hết (kể cả câu FAILED) → READY; TEXT trả nguyên văn, DONE', async () => {
    repo.findSessionById.mockResolvedValue(
      makeSession([
        makeTurn(1, { transcriptStatus: TurnTranscriptStatus.DONE, answerText: 'Câu 1' }),
        makeTurn(2, { transcriptStatus: TurnTranscriptStatus.NO_SPEECH }),
        makeTurn(3, { transcriptStatus: TurnTranscriptStatus.FAILED }),
        makeTurn(4, {
          source: AnswerSource.TEXT,
          transcriptStatus: null,
          audioS3Key: null,
          answerText: 'Gõ tay',
        }),
      ]),
    );

    const result = await get();

    expect(result).toEqual({
      status: 'READY',
      turns: [
        {
          order: 1,
          question: 'Câu hỏi 1',
          source: 'VOICE',
          answerText: 'Câu 1',
          transcriptStatus: 'DONE',
        },
        {
          order: 2,
          question: 'Câu hỏi 2',
          source: 'VOICE',
          answerText: null,
          transcriptStatus: 'NO_SPEECH',
        },
        {
          order: 3,
          question: 'Câu hỏi 3',
          source: 'VOICE',
          answerText: null,
          transcriptStatus: 'FAILED',
        },
        {
          order: 4,
          question: 'Câu hỏi 4',
          source: 'TEXT',
          answerText: 'Gõ tay',
          transcriptStatus: 'DONE',
        },
      ],
    });
  });

  it('không lộ điểm, nhận xét, link audio hay key S3', async () => {
    repo.findSessionById.mockResolvedValue(
      makeSession([makeTurn(1, { transcriptStatus: TurnTranscriptStatus.DONE, answerText: 'x' })], {
        application: { status: ApplicationStatus.PASSED } as never,
      }),
    );

    const result = await get();

    const json = JSON.stringify(result);
    expect(json).not.toMatch(/score|audio|s3|recommend|feedback/i);
    expect(Object.keys(result.turns[0]!)).toEqual([
      'order',
      'question',
      'source',
      'answerText',
      'transcriptStatus',
    ]);
  });
});
