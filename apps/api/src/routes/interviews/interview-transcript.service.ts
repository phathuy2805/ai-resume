import { Injectable } from '@nestjs/common';
import { AnswerSource, TurnTranscriptStatus } from '../../generated/prisma/client.js';
import type { CandidateTranscriptRes } from './interview-transcript.dto.js';
import {
  InterviewNotFoundForTranscriptException,
  InterviewNotSubmittedException,
} from './interview-transcript.error.js';
import { isSessionDeadlinePassed } from './interview-phase.util.js';
import { InterviewsRepository, type InterviewSessionRecord } from './interviews.repository.js';
import { InterviewsService } from './interviews.service.js';

type Turn = InterviewSessionRecord['turns'][number];

/**
 * Ứng viên xem lại câu hỏi + câu trả lời của mình sau khi nộp (W3-BE-02 Phần 4). Chỉ đọc:
 * không trả điểm, nhận xét, đề xuất AI, link audio; không có API sửa transcript.
 */
@Injectable()
export class InterviewTranscriptService {
  constructor(
    private readonly interviewsService: InterviewsService,
    private readonly interviewsRepo: InterviewsRepository,
  ) {}

  async getCandidateTranscript(
    interviewId: string,
    candidateId: string,
  ): Promise<CandidateTranscriptRes> {
    await this.interviewsService.assertInterviewOwnerForHttp(interviewId, candidateId);
    let session = await this.interviewsRepo.findSessionById(interviewId);
    if (!session) {
      throw InterviewNotFoundForTranscriptException;
    }

    // Quá thời lượng phiên (kể cả ân hạn) mà chưa đóng: đóng phiên (như gateway) rồi coi như đã nộp.
    if (session.completedAt === null && isSessionDeadlinePassed(session)) {
      await this.interviewsService.autoCompleteIfSessionExpired(interviewId);
      session = (await this.interviewsRepo.findSessionById(interviewId)) ?? session;
    }
    if (session.completedAt === null) {
      throw InterviewNotSubmittedException;
    }

    const turns = session.turns.map((turn) => ({
      order: turn.orderIndex,
      question: turn.question,
      source: turn.source,
      answerText:
        isTextAnswer(turn) || turn.transcriptStatus === TurnTranscriptStatus.DONE
          ? (turn.answerText ?? null)
          : null,
      transcriptStatus: isTextAnswer(turn) ? TurnTranscriptStatus.DONE : turn.transcriptStatus,
    }));

    return {
      status: session.turns.some(isWaitingForTranscript) ? 'PROCESSING' : 'READY',
      turns,
    };
  }
}

function isTextAnswer(turn: Turn): boolean {
  return turn.source === AnswerSource.TEXT && turn.answeredAt !== null;
}

/**
 * Câu còn chờ chuyển thành chữ: PENDING, hoặc chưa được bước nhận dạng xử lý (null).
 * FAILED tính là xong để FE dừng gọi lại (hiện "Chưa nhận dạng được câu trả lời").
 */
function isWaitingForTranscript(turn: Turn): boolean {
  if (isTextAnswer(turn)) return false;
  return turn.transcriptStatus === null || turn.transcriptStatus === TurnTranscriptStatus.PENDING;
}
