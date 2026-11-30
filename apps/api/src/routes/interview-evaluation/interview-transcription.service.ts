import { Inject, Injectable, Logger } from '@nestjs/common';
import { isAiError, isSttError, transcribe, type AiClient } from '@hireflow/ai';
import { AnswerSource, TurnTranscriptStatus } from '../../generated/prisma/client.js';
import { AI_CLIENT } from '../../shared/ai/ai.constant.js';
import { AiQueueService } from '../../shared/ai/ai-queue.service.js';
import { AudioConverterService } from '../../shared/services/audio-converter.service.js';
import { PrismaService } from '../../shared/services/prisma.service.js';
import { StorageService } from '../../shared/services/storage.service.js';
import type {
  InterviewTranscriber,
  TranscribeSessionOptions,
  TranscribeSessionResult,
} from './interview-evaluation.adapters.js';

/** Ưu tiên nhận dạng giọng nói trong lane background (số càng lớn càng chạy trước). */
export const TRANSCRIBE_AI_QUEUE_PRIORITY = 10;

/** Câu trả lời đang ở trạng thái cần nhận dạng (lần đầu hoặc lần trước lỗi). */
const NEEDS_TRANSCRIPTION = new Set<TurnTranscriptStatus | null>([
  TurnTranscriptStatus.PENDING,
  TurnTranscriptStatus.FAILED,
  null,
]);

type TurnOutcome = { status: TurnTranscriptStatus; answerText: string | null };

/**
 * Nhận dạng giọng nói toàn phiên khi phiên kết thúc (W3-BE-02 Phần 3).
 * Được W3-BE-03 (InterviewProcessingService) gọi trước bước AI chấm.
 *
 * - Câu chữ (TEXT): giữ nguyên chữ ứng viên gõ → DONE.
 * - Câu chưa trả lời (phiên tự đóng khi hết thời gian) hoặc không có file → để trống, NO_SPEECH.
 * - Câu giọng nói PENDING / FAILED: tải file từ S3 → WAV 16kHz mono → transcribe() qua hàng đợi AI.
 *   Có lời → DONE; im lặng → NO_SPEECH; lỗi → FAILED (trả về trong failedTurnIds).
 * - Câu đã DONE / NO_SPEECH không nhận dạng lại. `retryFailedOnly` (HR đánh giá lại) chỉ xử lý câu FAILED.
 * - Một câu lỗi không chặn các câu khác. Không tự retry từng câu: client AI đã retry 429/timeout,
 *   và luồng W3-BE-03 chạy lại cả quy trình 1 lần (lần 2 chỉ còn câu FAILED).
 */
@Injectable()
export class InterviewTranscriptionService implements InterviewTranscriber {
  private readonly logger = new Logger(InterviewTranscriptionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audioConverter: AudioConverterService,
    private readonly aiQueue: AiQueueService,
    @Inject(AI_CLIENT) private readonly aiClient: AiClient,
  ) {}

  async transcribeSession(
    interviewId: string,
    options: TranscribeSessionOptions = {},
  ): Promise<TranscribeSessionResult> {
    const turns = await this.prisma.interviewTurn.findMany({
      where: { interviewId },
      orderBy: { orderIndex: 'asc' },
      select: {
        id: true,
        source: true,
        audioS3Key: true,
        answerText: true,
        answeredAt: true,
        transcriptStatus: true,
      },
    });

    let processedCount = 0;
    const failedTurnIds: string[] = [];

    for (const turn of turns) {
      if (turn.source === AnswerSource.TEXT && turn.answeredAt !== null) {
        if (turn.transcriptStatus !== TurnTranscriptStatus.DONE) {
          await this.saveOutcome(turn.id, {
            status: TurnTranscriptStatus.DONE,
            answerText: turn.answerText,
          });
        }
        continue;
      }

      const shouldProcess = options.retryFailedOnly
        ? turn.transcriptStatus === TurnTranscriptStatus.FAILED
        : NEEDS_TRANSCRIPTION.has(turn.transcriptStatus);
      if (!shouldProcess) {
        continue;
      }

      const outcome = await this.transcribeTurn(interviewId, turn);
      await this.saveOutcome(turn.id, outcome);
      processedCount += 1;
      if (outcome.status === TurnTranscriptStatus.FAILED) {
        failedTurnIds.push(turn.id);
      }
    }

    this.logger.log(
      `interview=${interviewId} nhận dạng xong: processed=${processedCount} failed=${failedTurnIds.length}`,
    );
    return { processedCount, failedTurnIds };
  }

  private async transcribeTurn(
    interviewId: string,
    turn: {
      id: string;
      audioS3Key: string | null;
      answerText: string | null;
      answeredAt: Date | null;
    },
  ): Promise<TurnOutcome> {
    // Câu chưa gửi (phiên tự đóng khi hết thời gian) hoặc không có file: coi như bỏ trống.
    if (turn.answeredAt === null || !turn.audioS3Key) {
      return { status: TurnTranscriptStatus.NO_SPEECH, answerText: null };
    }
    // Dữ liệu cũ đã có chữ (trước khi đổi luồng): giữ nguyên.
    if (turn.answerText?.trim()) {
      return { status: TurnTranscriptStatus.DONE, answerText: turn.answerText };
    }

    try {
      const original = await this.storage.getObject(turn.audioS3Key);
      const extension = turn.audioS3Key.split('.').pop() ?? 'bin';
      const wav = await this.audioConverter.toWav(original, extension);
      const text = await this.aiQueue.add(() => transcribe(this.aiClient, wav, 'audio/wav'), {
        lane: 'background',
        priority: TRANSCRIBE_AI_QUEUE_PRIORITY,
      });
      return { status: TurnTranscriptStatus.DONE, answerText: text };
    } catch (error) {
      if (isSttError(error) && error.code === 'NO_SPEECH') {
        return { status: TurnTranscriptStatus.NO_SPEECH, answerText: null };
      }
      // Chỉ log id + loại lỗi, không log nội dung câu trả lời.
      this.logger.warn(
        `interview=${interviewId} turn=${turn.id} nhận dạng lỗi: ${describeError(error)}`,
      );
      return { status: TurnTranscriptStatus.FAILED, answerText: null };
    }
  }

  private async saveOutcome(turnId: string, outcome: TurnOutcome): Promise<void> {
    await this.prisma.interviewTurn.update({
      where: { id: turnId },
      data: { transcriptStatus: outcome.status, answerText: outcome.answerText },
    });
  }
}

function describeError(error: unknown): string {
  if (isAiError(error)) return `${error.name} code=${error.code} status=${error.status ?? 'n/a'}`;
  if (isSttError(error)) return `${error.name} code=${error.code}`;
  if (error instanceof Error) return error.name;
  return 'unknown';
}
