import { Injectable, Logger } from '@nestjs/common';
import { ApplicationStatus } from '../../shared/constants/application-status.enum.js';
import { StorageService } from '../../shared/services/storage.service.js';
import {
  InterviewNotFoundForAudioException,
  InterviewNotInProgressException,
  InterviewSessionExpiredException,
  TurnNotCurrentException,
  TurnNotFoundException,
} from './interview-audio.error.js';
import { assertValidAudioFile } from './interview-audio.validator.js';
import { isSessionDeadlinePassed } from './interview-phase.util.js';
import { buildTurnAudioKey } from './interviews.constant.js';
import { InterviewsRepository } from './interviews.repository.js';
import { InterviewsService } from './interviews.service.js';

export interface UploadTurnAudioParams {
  interviewId: string;
  turnId: string;
  candidateId: string;
  file: Express.Multer.File | undefined;
}

/**
 * Nhận file ghi âm của câu đang hỏi (W3-BE-02 Phần 2): lưu lên S3 và ghi audioS3Key vào câu.
 * KHÔNG nhận dạng giọng nói ở đây (nhận dạng 1 lần khi hết phiên). Việc đặt transcriptStatus = PENDING
 * và chuyển sang câu tiếp do gateway làm khi nhận interview:answer { source: "VOICE" }.
 */
@Injectable()
export class InterviewAudioService {
  private readonly logger = new Logger(InterviewAudioService.name);

  constructor(
    private readonly interviewsService: InterviewsService,
    private readonly interviewsRepo: InterviewsRepository,
    private readonly storage: StorageService,
  ) {}

  async uploadTurnAudio({
    interviewId,
    turnId,
    candidateId,
    file,
  }: UploadTurnAudioParams): Promise<{ audioKey: string }> {
    // 1–2. Phiên tồn tại và thuộc ứng viên (404 / 403).
    await this.interviewsService.assertInterviewOwnerForHttp(interviewId, candidateId);
    const session = await this.interviewsRepo.findSessionById(interviewId);
    if (!session) {
      throw InterviewNotFoundForAudioException;
    }

    // 3. Phiên đang diễn ra: đã bắt đầu, chưa nộp.
    if (
      !session.startedAt ||
      session.completedAt !== null ||
      session.application.status !== ApplicationStatus.INTERVIEWING
    ) {
      throw InterviewNotInProgressException;
    }

    // 4. Chưa quá thời lượng phiên + ân hạn (câu gửi ở giây cuối vẫn được nhận).
    //    Quá hạn thì tự kết thúc phiên như gateway (phát interview.completed).
    if (isSessionDeadlinePassed(session)) {
      await this.interviewsService.autoCompleteIfSessionExpired(interviewId);
      throw InterviewSessionExpiredException;
    }

    // 5–6. Câu thuộc phiên và là câu đang hỏi (câu đầu tiên chưa trả lời).
    const turn = session.turns.find((item) => item.id === turnId);
    if (!turn) {
      throw TurnNotFoundException;
    }
    const currentTurn = session.turns.find((item) => item.answeredAt === null);
    if (currentTurn?.id !== turn.id) {
      throw TurnNotCurrentException;
    }

    // 7–9. File có, đúng định dạng (dung lượng đã chặn ở interceptor).
    const format = assertValidAudioFile(file);

    const audioKey = buildTurnAudioKey(interviewId, turnId, format.extension);
    await this.storage.putObject(audioKey, file!.buffer, format.mimeType);

    const saved = await this.interviewsRepo.saveTurnAudio(interviewId, turnId, audioKey);
    if (!saved) {
      // Câu vừa được trả lời / phiên vừa kết thúc trong lúc upload.
      throw TurnNotCurrentException;
    }

    // Ghi lại bằng định dạng khác (vd. webm → mp4): xóa file cũ để không để rác trên S3.
    if (turn.audioS3Key && turn.audioS3Key !== audioKey) {
      await this.deleteQuietly(turn.audioS3Key);
    }

    return { audioKey };
  }

  /** Xóa file cũ; lỗi chỉ ghi log, không làm hỏng lần upload đã thành công. */
  private async deleteQuietly(key: string): Promise<void> {
    try {
      await this.storage.deleteObject(key);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Không xóa được file ghi âm cũ ${key}: ${reason}`);
    }
  }
}
