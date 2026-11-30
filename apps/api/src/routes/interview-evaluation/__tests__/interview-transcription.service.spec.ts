import { AiRateLimitError, SttError, type AiClient } from '@hireflow/ai';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AnswerSource, TurnTranscriptStatus } from '../../../generated/prisma/client.js';
import type { AiQueueService } from '../../../shared/ai/ai-queue.service.js';
import type { AudioConverterService } from '../../../shared/services/audio-converter.service.js';
import type { PrismaService } from '../../../shared/services/prisma.service.js';
import type { StorageService } from '../../../shared/services/storage.service.js';
import { InterviewTranscriptionService } from '../interview-transcription.service.js';

const { transcribeMock } = vi.hoisted(() => ({ transcribeMock: vi.fn() }));
vi.mock('@hireflow/ai', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@hireflow/ai')>()),
  transcribe: transcribeMock,
}));

const INTERVIEW_ID = '11111111-1111-4111-8111-111111111111';
const ANSWERED_AT = new Date('2026-11-29T02:00:00.000Z');

interface TurnRow {
  id: string;
  source: AnswerSource;
  audioS3Key: string | null;
  answerText: string | null;
  answeredAt: Date | null;
  transcriptStatus: TurnTranscriptStatus | null;
}

function voiceTurn(id: string, overrides: Partial<TurnRow> = {}): TurnRow {
  return {
    id,
    source: AnswerSource.VOICE,
    audioS3Key: `interviews/${INTERVIEW_ID}/${id}.webm`,
    answerText: null,
    answeredAt: ANSWERED_AT,
    transcriptStatus: TurnTranscriptStatus.PENDING,
    ...overrides,
  };
}

describe('InterviewTranscriptionService.transcribeSession', () => {
  let turns: TurnRow[];
  let prisma: {
    interviewTurn: { findMany: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> };
  };
  let storage: { getObject: ReturnType<typeof vi.fn> };
  let converter: { toWav: ReturnType<typeof vi.fn> };
  let aiQueue: { add: ReturnType<typeof vi.fn> };
  let service: InterviewTranscriptionService;

  /** Kết quả đã lưu cho từng câu: turnId → { transcriptStatus, answerText }. */
  function saved(): Record<string, { transcriptStatus: string; answerText: string | null }> {
    return Object.fromEntries(
      prisma.interviewTurn.update.mock.calls.map(([args]) => [args.where.id, args.data]),
    );
  }

  beforeEach(() => {
    turns = [];
    prisma = {
      interviewTurn: {
        findMany: vi.fn(async () => turns),
        update: vi.fn().mockResolvedValue({}),
      },
    };
    storage = { getObject: vi.fn().mockResolvedValue(Buffer.from('webm-bytes')) };
    converter = { toWav: vi.fn().mockResolvedValue(Buffer.from('wav-bytes')) };
    aiQueue = { add: vi.fn((task: () => Promise<unknown>) => task()) };
    transcribeMock.mockReset();
    transcribeMock.mockResolvedValue('Em dùng NestJS và PostgreSQL.');
    service = new InterviewTranscriptionService(
      prisma as unknown as PrismaService,
      storage as unknown as StorageService,
      converter as unknown as AudioConverterService,
      aiQueue as unknown as AiQueueService,
      {} as AiClient,
    );
  });

  it('câu giọng nói PENDING: tải S3 → đổi WAV → transcribe qua hàng đợi AI → DONE', async () => {
    turns = [voiceTurn('t1')];

    const result = await service.transcribeSession(INTERVIEW_ID);

    expect(storage.getObject).toHaveBeenCalledWith(`interviews/${INTERVIEW_ID}/t1.webm`);
    expect(converter.toWav).toHaveBeenCalledWith(Buffer.from('webm-bytes'), 'webm');
    expect(transcribeMock).toHaveBeenCalledWith({}, Buffer.from('wav-bytes'), 'audio/wav');
    expect(aiQueue.add).toHaveBeenCalledWith(expect.any(Function), {
      lane: 'background',
      priority: 10,
    });
    expect(saved().t1).toEqual({
      transcriptStatus: TurnTranscriptStatus.DONE,
      answerText: 'Em dùng NestJS và PostgreSQL.',
    });
    expect(result).toEqual({ processedCount: 1, failedTurnIds: [] });
  });

  it('câu chữ (TEXT): giữ nguyên chữ ứng viên gõ → DONE, không gọi AI', async () => {
    turns = [
      {
        id: 't1',
        source: AnswerSource.TEXT,
        audioS3Key: null,
        answerText: 'Câu trả lời gõ tay',
        answeredAt: ANSWERED_AT,
        transcriptStatus: null,
      },
    ];

    await service.transcribeSession(INTERVIEW_ID);

    expect(saved().t1).toEqual({
      transcriptStatus: TurnTranscriptStatus.DONE,
      answerText: 'Câu trả lời gõ tay',
    });
    expect(transcribeMock).not.toHaveBeenCalled();
  });

  it('câu đã DONE / NO_SPEECH: bỏ qua, không nhận dạng lại', async () => {
    turns = [
      voiceTurn('t1', { transcriptStatus: TurnTranscriptStatus.DONE, answerText: 'cũ' }),
      voiceTurn('t2', { transcriptStatus: TurnTranscriptStatus.NO_SPEECH }),
    ];

    const result = await service.transcribeSession(INTERVIEW_ID);

    expect(storage.getObject).not.toHaveBeenCalled();
    expect(prisma.interviewTurn.update).not.toHaveBeenCalled();
    expect(result).toEqual({ processedCount: 0, failedTurnIds: [] });
  });

  it('im lặng (SttError NO_SPEECH) → NO_SPEECH, answerText rỗng', async () => {
    turns = [voiceTurn('t1')];
    transcribeMock.mockRejectedValue(new SttError('NO_SPEECH'));

    const result = await service.transcribeSession(INTERVIEW_ID);

    expect(saved().t1).toEqual({
      transcriptStatus: TurnTranscriptStatus.NO_SPEECH,
      answerText: null,
    });
    expect(result.failedTurnIds).toEqual([]);
  });

  it('câu chưa trả lời (phiên tự đóng khi hết thời gian) hoặc không có file → NO_SPEECH, không gọi AI', async () => {
    turns = [
      voiceTurn('t1', { answeredAt: null, transcriptStatus: null }),
      voiceTurn('t2', { audioS3Key: null }),
    ];

    await service.transcribeSession(INTERVIEW_ID);

    expect(saved()).toEqual({
      t1: { transcriptStatus: TurnTranscriptStatus.NO_SPEECH, answerText: null },
      t2: { transcriptStatus: TurnTranscriptStatus.NO_SPEECH, answerText: null },
    });
    expect(storage.getObject).not.toHaveBeenCalled();
  });

  it('1 câu lỗi → FAILED, các câu khác vẫn xử lý, trả danh sách FAILED', async () => {
    turns = [voiceTurn('t1'), voiceTurn('t2'), voiceTurn('t3')];
    transcribeMock
      .mockResolvedValueOnce('Câu 1')
      .mockRejectedValueOnce(new AiRateLimitError())
      .mockResolvedValueOnce('Câu 3');

    const result = await service.transcribeSession(INTERVIEW_ID);

    expect(saved()).toEqual({
      t1: { transcriptStatus: TurnTranscriptStatus.DONE, answerText: 'Câu 1' },
      t2: { transcriptStatus: TurnTranscriptStatus.FAILED, answerText: null },
      t3: { transcriptStatus: TurnTranscriptStatus.DONE, answerText: 'Câu 3' },
    });
    expect(result).toEqual({ processedCount: 3, failedTurnIds: ['t2'] });
  });

  it.each([
    ['tải S3 lỗi', () => storage.getObject.mockRejectedValue(new Error('NoSuchKey'))],
    ['ffmpeg lỗi (file hỏng)', () => converter.toWav.mockRejectedValue(new Error('ffmpeg'))],
  ])('%s → FAILED', async (_name, arrange) => {
    turns = [voiceTurn('t1')];
    arrange();

    const result = await service.transcribeSession(INTERVIEW_ID);

    expect(saved().t1.transcriptStatus).toBe(TurnTranscriptStatus.FAILED);
    expect(result.failedTurnIds).toEqual(['t1']);
  });

  it('chạy lại (lần 2 của luồng chấm): chỉ nhận dạng câu FAILED / PENDING, bỏ qua câu DONE', async () => {
    turns = [
      voiceTurn('t1', { transcriptStatus: TurnTranscriptStatus.DONE, answerText: 'đã có' }),
      voiceTurn('t2', { transcriptStatus: TurnTranscriptStatus.FAILED }),
    ];

    await service.transcribeSession(INTERVIEW_ID);

    expect(storage.getObject).toHaveBeenCalledTimes(1);
    expect(storage.getObject).toHaveBeenCalledWith(`interviews/${INTERVIEW_ID}/t2.webm`);
  });

  it('retryFailedOnly (HR đánh giá lại): chỉ xử lý câu FAILED, bỏ qua PENDING', async () => {
    turns = [voiceTurn('t1'), voiceTurn('t2', { transcriptStatus: TurnTranscriptStatus.FAILED })];

    await service.transcribeSession(INTERVIEW_ID, { retryFailedOnly: true });

    expect(Object.keys(saved())).toEqual(['t2']);
  });

  it('câu giọng nói đã có chữ từ trước (dữ liệu cũ) → DONE, không gọi AI', async () => {
    turns = [voiceTurn('t1', { answerText: 'chữ cũ' })];

    await service.transcribeSession(INTERVIEW_ID);

    expect(saved().t1).toEqual({
      transcriptStatus: TurnTranscriptStatus.DONE,
      answerText: 'chữ cũ',
    });
    expect(transcribeMock).not.toHaveBeenCalled();
  });
});
