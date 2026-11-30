import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AnswerSource } from '../../../generated/prisma/client.js';
import { ApplicationStatus } from '../../../shared/constants/application-status.enum.js';
import type { StorageService } from '../../../shared/services/storage.service.js';
import {
  AudioRequiredException,
  AudioUnsupportedException,
  InterviewNotFoundForAudioException,
  InterviewNotInProgressException,
  InterviewSessionExpiredException,
  TurnNotCurrentException,
  TurnNotFoundException,
} from '../interview-audio.error.js';
import { InterviewAudioService } from '../interview-audio.service.js';
import {
  INTERVIEW_ERROR_CODES,
  INTERVIEW_SESSION_GRACE_MS,
  INTERVIEW_SESSION_TTL_MS,
} from '../interviews.constant.js';
import type { InterviewSessionRecord, InterviewsRepository } from '../interviews.repository.js';
import type { InterviewsService } from '../interviews.service.js';

const INTERVIEW_ID = '550e8400-e29b-41d4-a716-446655440000';
const APP_ID = '44444444-4444-4444-8444-444444444444';
const JOB_ID = '22222222-2222-4222-8222-222222222222';
const CANDIDATE_ID = '11111111-1111-4111-8111-111111111111';
const TURN_1_ID = '660e8400-e29b-41d4-a716-446655440001';
const TURN_2_ID = '660e8400-e29b-41d4-a716-446655440002';
const OTHER_TURN_ID = '660e8400-e29b-41d4-a716-446655440099';

const WEBM_BYTES = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81]);
const MP4_BYTES = Buffer.concat([
  Buffer.from([0, 0, 0, 0x1c]),
  Buffer.from('ftypM4A isom', 'ascii'),
]);

type Turn = InterviewSessionRecord['turns'][number];

function makeTurn(id: string, orderIndex: number, overrides: Partial<Turn> = {}): Turn {
  return {
    id,
    orderIndex,
    question: `Câu hỏi ${orderIndex}`,
    questionType: 'TECHNICAL',
    targetSkill: 'NestJS',
    answerText: null,
    source: AnswerSource.VOICE,
    transcriptStatus: null,
    transcriptEdited: false,
    audioS3Key: null,
    askedAt: null,
    answeredAt: null,
    ...overrides,
  };
}

/** Phiên đang diễn ra, bắt đầu 10 phút trước, đang ở câu 1. */
function makeSession(overrides: Partial<InterviewSessionRecord> = {}): InterviewSessionRecord {
  const now = Date.now();
  return {
    id: INTERVIEW_ID,
    applicationId: APP_ID,
    recordingConsentAt: new Date(now - 10 * 60_000),
    startedAt: new Date(now - 10 * 60_000),
    completedAt: null,
    expiresAt: null,
    evaluationError: null,
    createdAt: new Date(now - 60 * 60_000),
    application: {
      id: APP_ID,
      jobId: JOB_ID,
      candidateId: CANDIDATE_ID,
      status: ApplicationStatus.INTERVIEWING,
      parsedCv: null,
      job: {
        id: JOB_ID,
        title: 'Backend NestJS',
        requiredSkills: [],
        preferredSkills: [],
        parsedJd: null,
        interviewQuestionCount: 3,
      },
      screeningResult: null,
    },
    turns: [makeTurn(TURN_1_ID, 1), makeTurn(TURN_2_ID, 2)],
    ...overrides,
  } as InterviewSessionRecord;
}

function makeFile(buffer: Buffer = WEBM_BYTES, mimetype = 'audio/webm;codecs=opus') {
  return { buffer, size: buffer.length, mimetype } as Express.Multer.File;
}

describe('InterviewAudioService.uploadTurnAudio', () => {
  let interviewsService: {
    assertInterviewOwnerForHttp: ReturnType<typeof vi.fn>;
    autoCompleteIfSessionExpired: ReturnType<typeof vi.fn>;
  };
  let repo: { findSessionById: ReturnType<typeof vi.fn>; saveTurnAudio: ReturnType<typeof vi.fn> };
  let storage: { putObject: ReturnType<typeof vi.fn>; deleteObject: ReturnType<typeof vi.fn> };
  let service: InterviewAudioService;

  beforeEach(() => {
    interviewsService = {
      assertInterviewOwnerForHttp: vi.fn().mockResolvedValue({}),
      autoCompleteIfSessionExpired: vi.fn().mockResolvedValue(true),
    };
    repo = {
      findSessionById: vi.fn().mockResolvedValue(makeSession()),
      saveTurnAudio: vi.fn().mockResolvedValue(true),
    };
    storage = {
      putObject: vi.fn().mockResolvedValue(undefined),
      deleteObject: vi.fn().mockResolvedValue(undefined),
    };
    service = new InterviewAudioService(
      interviewsService as unknown as InterviewsService,
      repo as unknown as InterviewsRepository,
      storage as unknown as StorageService,
    );
  });

  function upload(turnId = TURN_1_ID, file: Express.Multer.File | undefined = makeFile()) {
    return service.uploadTurnAudio({
      interviewId: INTERVIEW_ID,
      turnId,
      candidateId: CANDIDATE_ID,
      file,
    });
  }

  function expectNothingSaved() {
    expect(storage.putObject).not.toHaveBeenCalled();
    expect(repo.saveTurnAudio).not.toHaveBeenCalled();
  }

  it('lưu file lên S3 theo định dạng thật, ghi key vào câu, trả audioKey', async () => {
    const result = await upload();

    const key = `interviews/${INTERVIEW_ID}/${TURN_1_ID}.webm`;
    expect(result).toEqual({ audioKey: key });
    expect(storage.putObject).toHaveBeenCalledWith(key, WEBM_BYTES, 'audio/webm');
    expect(repo.saveTurnAudio).toHaveBeenCalledWith(INTERVIEW_ID, TURN_1_ID, key);
    expect(storage.deleteObject).not.toHaveBeenCalled();
    expect(interviewsService.assertInterviewOwnerForHttp).toHaveBeenCalledWith(
      INTERVIEW_ID,
      CANDIDATE_ID,
    );
  });

  it('file Safari (mp4) → key đuôi .mp4, contentType audio/mp4', async () => {
    const result = await upload(TURN_1_ID, makeFile(MP4_BYTES, 'audio/mp4'));
    expect(result.audioKey).toBe(`interviews/${INTERVIEW_ID}/${TURN_1_ID}.mp4`);
    expect(storage.putObject).toHaveBeenCalledWith(result.audioKey, MP4_BYTES, 'audio/mp4');
  });

  it('không phải chủ phiên → lỗi 403 của assertInterviewOwnerForHttp, không lưu gì', async () => {
    interviewsService.assertInterviewOwnerForHttp.mockRejectedValue(
      new ForbiddenException({ code: INTERVIEW_ERROR_CODES.FORBIDDEN, message: 'x' }),
    );
    await expect(upload()).rejects.toBeInstanceOf(ForbiddenException);
    expect(repo.findSessionById).not.toHaveBeenCalled();
    expectNothingSaved();
  });

  it('không tìm thấy phiên → 404', async () => {
    interviewsService.assertInterviewOwnerForHttp.mockRejectedValue(new NotFoundException());
    await expect(upload()).rejects.toBeInstanceOf(NotFoundException);
    expectNothingSaved();
  });

  it('phiên bị xóa giữa 2 lần đọc → 404 INTERVIEW_NOT_FOUND', async () => {
    repo.findSessionById.mockResolvedValue(null);
    await expect(upload()).rejects.toBe(InterviewNotFoundForAudioException);
    expectNothingSaved();
  });

  it.each([
    ['chưa bắt đầu', { startedAt: null }],
    ['đã nộp', { completedAt: new Date() }],
  ])('phiên %s → 409 INVALID_STATE', async (_name, overrides) => {
    repo.findSessionById.mockResolvedValue(makeSession(overrides));
    await expect(upload()).rejects.toBe(InterviewNotInProgressException);
    expectNothingSaved();
  });

  it('hồ sơ không ở INTERVIEWING → 409 INVALID_STATE', async () => {
    const session = makeSession();
    session.application.status = ApplicationStatus.EVALUATED;
    repo.findSessionById.mockResolvedValue(session);
    await expect(upload()).rejects.toBe(InterviewNotInProgressException);
    expectNothingSaved();
  });

  it('quá thời lượng phiên + ân hạn → tự kết thúc phiên rồi 409 INTERVIEW_EXPIRED', async () => {
    repo.findSessionById.mockResolvedValue(
      makeSession({
        startedAt: new Date(
          Date.now() - INTERVIEW_SESSION_TTL_MS - INTERVIEW_SESSION_GRACE_MS - 1000,
        ),
      }),
    );
    await expect(upload()).rejects.toBe(InterviewSessionExpiredException);
    expect(interviewsService.autoCompleteIfSessionExpired).toHaveBeenCalledWith(INTERVIEW_ID);
    expectNothingSaved();
  });

  it('turnId không thuộc phiên → 404 TURN_NOT_FOUND', async () => {
    await expect(upload(OTHER_TURN_ID)).rejects.toBe(TurnNotFoundException);
    expectNothingSaved();
  });

  it('câu chưa tới → 409 TURN_NOT_CURRENT', async () => {
    await expect(upload(TURN_2_ID)).rejects.toBe(TurnNotCurrentException);
    expectNothingSaved();
  });

  it('câu đã trả lời (FE gửi lại khi mạng chập chờn) → 409 TURN_NOT_CURRENT, không ghi đè', async () => {
    repo.findSessionById.mockResolvedValue(
      makeSession({
        turns: [
          makeTurn(TURN_1_ID, 1, {
            answeredAt: new Date(),
            audioS3Key: `interviews/${INTERVIEW_ID}/${TURN_1_ID}.webm`,
          }),
          makeTurn(TURN_2_ID, 2),
        ],
      }),
    );
    await expect(upload(TURN_1_ID)).rejects.toBe(TurnNotCurrentException);
    expectNothingSaved();
  });

  it('thiếu file / file rỗng → 400 AUDIO_REQUIRED', async () => {
    await expect(
      service.uploadTurnAudio({
        interviewId: INTERVIEW_ID,
        turnId: TURN_1_ID,
        candidateId: CANDIDATE_ID,
        file: undefined,
      }),
    ).rejects.toBe(AudioRequiredException);
    await expect(upload(TURN_1_ID, makeFile(Buffer.alloc(0)))).rejects.toBe(AudioRequiredException);
    expectNothingSaved();
  });

  it.each([
    ['MIME không hỗ trợ (mp3)', makeFile(WEBM_BYTES, 'audio/mpeg')],
    [
      'đổi đuôi: khai báo webm nhưng nội dung là PDF',
      makeFile(Buffer.from('%PDF-1.7'), 'audio/webm'),
    ],
  ])('%s → 422 AUDIO_UNSUPPORTED', async (_name, file) => {
    await expect(upload(TURN_1_ID, file)).rejects.toBe(AudioUnsupportedException);
    expectNothingSaved();
  });

  it('câu vừa được trả lời trong lúc upload → 409 TURN_NOT_CURRENT', async () => {
    repo.saveTurnAudio.mockResolvedValue(false);
    await expect(upload()).rejects.toBe(TurnNotCurrentException);
  });

  it('ghi lại cùng định dạng → ghi đè cùng key, không xóa file', async () => {
    const key = `interviews/${INTERVIEW_ID}/${TURN_1_ID}.webm`;
    repo.findSessionById.mockResolvedValue(
      makeSession({ turns: [makeTurn(TURN_1_ID, 1, { audioS3Key: key }), makeTurn(TURN_2_ID, 2)] }),
    );
    await expect(upload()).resolves.toEqual({ audioKey: key });
    expect(storage.deleteObject).not.toHaveBeenCalled();
  });

  it('ghi lại bằng định dạng khác → xóa file cũ', async () => {
    const oldKey = `interviews/${INTERVIEW_ID}/${TURN_1_ID}.mp4`;
    repo.findSessionById.mockResolvedValue(
      makeSession({
        turns: [makeTurn(TURN_1_ID, 1, { audioS3Key: oldKey }), makeTurn(TURN_2_ID, 2)],
      }),
    );
    await upload();
    expect(storage.deleteObject).toHaveBeenCalledWith(oldKey);
  });

  it('xóa file cũ lỗi → vẫn trả audioKey mới', async () => {
    const oldKey = `interviews/${INTERVIEW_ID}/${TURN_1_ID}.mp4`;
    repo.findSessionById.mockResolvedValue(
      makeSession({
        turns: [makeTurn(TURN_1_ID, 1, { audioS3Key: oldKey }), makeTurn(TURN_2_ID, 2)],
      }),
    );
    storage.deleteObject.mockRejectedValue(new Error('S3 down'));
    await expect(upload()).resolves.toEqual({
      audioKey: `interviews/${INTERVIEW_ID}/${TURN_1_ID}.webm`,
    });
  });

  it('S3 lỗi → ném lỗi, không ghi key vào DB', async () => {
    storage.putObject.mockRejectedValue(new Error('S3 down'));
    await expect(upload()).rejects.toThrow('S3 down');
    expect(repo.saveTurnAudio).not.toHaveBeenCalled();
  });
});
